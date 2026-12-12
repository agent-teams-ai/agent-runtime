import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdir, readdir, writeFile} from "node:fs/promises";
import {join} from "node:path";
import test from "node:test";
import {Pool, type PoolClient} from "pg";
import {FIXTURE_PROFILE} from "@custody-fixture/contract";
import type {OriginalDevelopmentObservation} from "@custody-fixture/client/development-support";
import {createOrdinaryTurnFeature} from "../../../dist/features/contained-agent-turn/composition/ordinary-feature-factory.js";
import {applyOrdinaryPostgresSchema, PostgresOrdinaryOperationStore} from "../../../dist/features/contained-agent-turn/adapters/outbound/postgres/ordinary-postgres-store.js";
import type {OrdinaryProcessPort} from "../../../dist/features/contained-agent-turn/application/ordinary-ports.js";
import type {OrdinaryOperation} from "../../../dist/features/contained-agent-turn/domain/ordinary-model.js";
import {createKeeperFaultProcess, type KeeperTestInputs, type KeeperTestTrace} from "./ordinary-keeper-native-test-process.ts";
import {faultOnlyDependencies, keeperAttemptKey, lostClaimAcknowledgement} from "./ordinary-keeper-test-support.ts";

const required = (name: string): string => {const value = process.env[name]; assert.ok(value, name + " required; this integration cannot skip"); return value;};
const scope = {tenantId: "keeper-development-TEST", projectId: "ordinary-postgres-native"};
const nativeInputs = (evidenceRoot: string): KeeperTestInputs => ({
  evidenceRoot,
  artifact: {kind: "native-development-fixture", protocolVersion: 1, profile: FIXTURE_PROFILE,
    imageId: required("CUSTODY_RUNTIME_IMAGE_ID"),
    keeper: {path: join(required("CUSTODY_RUNTIME_NATIVE_ROOT"), "keeper"), sha256: required("CUSTODY_RUNTIME_KEEPER_SHA256")},
    init: {path: join(required("CUSTODY_RUNTIME_NATIVE_ROOT"), "init"), sha256: required("CUSTODY_RUNTIME_INIT_SHA256")}},
  docker: required("NATIVE_KEEPER_DOCKER"), curl: required("NATIVE_KEEPER_CURL"), endpoint: "unix:///var/run/docker.sock",
});

interface SaturationTrace {
  backendPids: number[];
  facts: {phase: string; elapsedMs: number; heldClients: number; totalClients: number; idleClients: number; waitingClients: number; stopRequests: number}[];
  acquisitionTimeout?: string;
  originalCloseBeforeStop?: boolean;
  releaseReason?: "after_original_close" | "failure_cleanup";
}
const assertPhysicalClosure = (observed: OriginalDevelopmentObservation): void => {
  assert.ok(observed.finalInit);
  assert.equal(observed.finalInit.rootReaped, true);
  assert.equal(observed.finalInit.groupGone, true);
  assert.equal(observed.finalInit.cleanupDebt, false);
  assert.equal(observed.release.cleanupDebt, false);
  assert.equal(observed.release.exactRemovalAcknowledged, true);
  assert.equal(observed.release.originalAbsentFromExactIdListing, true);
  assert.equal(observed.release.attachCliJoined, true);
  assert.equal(observed.release.initSettled, true);
  assert.equal(observed.terminalJournalAcknowledged, true);
  assert.equal(observed.close.exitCode, 0);
  assert.equal(observed.close.spawnError, null);
  assert.equal(observed.close.stdoutEof, true);
  assert.equal(observed.close.stderrEof, true);
};
const assertOriginalNativeExecution = async (trace: KeeperTestTrace, durable: OrdinaryOperation, evidence: string): Promise<void> => {
  const observed = trace.observation;
  assert.ok(durable.preparation && observed?.finalInit && trace.originalStart && trace.permit && trace.prepared);
  assert.equal(observed.schema, "keeper-development-observation-v1");
  assert.equal(observed.attempt, durable.preparation.reservationId);
  assert.equal(observed.containerId, trace.prepared.binding.container_id);
  assert.equal(observed.finalInit.childPid, trace.originalStart.child_pid);
  assert.equal(observed.finalInit.launches, 1);
  assert.equal(observed.startFramesQueued, 1);
  assertPhysicalClosure(observed);
  assert.deepEqual(observed.finalInit.absoluteDeadline, trace.permit.deadline);
  assert.deepEqual(observed.acceptedDeadline, trace.permit.deadline);
  assert.deepEqual(await readdir(evidence), [durable.preparation.reservationId]);
  assert.equal(trace.acquisitionRequests, 1);
};
const assertSaturatedOriginalClose = (saturation: SaturationTrace, trace: KeeperTestTrace): void => {
  assert.equal(saturation.acquisitionTimeout, "ordinary database acquisition timed out");
  assert.equal(saturation.originalCloseBeforeStop, true);
  assert.equal(saturation.releaseReason, "after_original_close");
  assert.equal(trace.originalCloseSettledBeforePassiveObservation, false);
  assert.equal(trace.passiveCloseRuntimeSignal?.abortedBefore, false);
  assert.equal(trace.passiveCloseRuntimeSignal?.abortedAfter, false);
  const phases = saturation.facts.map(item => item.phase);
  assert.equal(new Set(phases).size, 6); assert.equal(phases.length, 6);
  assert.deepEqual(phases.slice(0, 2), ["original_start_observed", "pool_fully_held"]);
  assert.deepEqual(new Set(phases.slice(2, 4)), new Set(["original_acquisition_timeout", "original_close_observed"]));
  assert.deepEqual(phases.slice(4), ["runtime_close_after_original_observation", "pool_released"]);
  for (const item of saturation.facts.slice(1, 5)) {
    assert.equal(item.heldClients, 4); assert.equal(item.totalClients, 4); assert.equal(item.idleClients, 0);
    assert.equal(item.stopRequests, 0);
  }
  assert.equal(saturation.facts[5]?.heldClients, 0); assert.equal(saturation.facts[5]?.stopRequests, 1);
};

for (const scenario of ["lost-start-ack", "lost-claim-ack", "lost-start-ack-with-pool-saturation"] as const) {
  test("ordinary real PostgreSQL/native fixture: " + scenario, {timeout: 60_000}, async t => {
    assert.equal(process.platform, "linux");
    assert.equal(process.version, "v24.22.3", "original native consumer runtime");
    const evidence = join(required("CUSTODY_RUNTIME_EVIDENCE"), scenario);
    await mkdir(evidence, {mode: 0o700});
    const schema = "ordinary_keeper_" + randomUUID().replaceAll("-", "");
    const connectionString = required("ORDINARY_TEST_POSTGRES_URL");
    const admin = new Pool({connectionString, max: 1, connectionTimeoutMillis: 5000, query_timeout: 5000});
    const pool = new Pool({connectionString, options: "-c search_path=" + schema, max: 4,
      connectionTimeoutMillis: 5000, query_timeout: 10000});
    const held: PoolClient[] = [];
    const saturation: SaturationTrace = {backendPids: [], facts: []};
    const releaseHeld = (): void => {for (const client of held.splice(0)) {client.release();}};
    let feature: ReturnType<typeof createOrdinaryTurnFeature> | undefined;
    let disposed = false;
    t.after(async () => {
      try {
        if (held.length !== 0) {saturation.releaseReason = "failure_cleanup"; releaseHeld();}
        if (feature && !disposed) {
          if (scenario !== "lost-claim-ack") {await assert.rejects(feature.dispose(), /ordinary disposal incomplete/u);}
          else {await feature.dispose();}
        }
      } finally {
        await pool.end();
        try {await admin.query("DROP SCHEMA IF EXISTS " + schema + " CASCADE");}
        finally {await admin.end();}
      }
    });
    await admin.query("CREATE SCHEMA " + schema);
    await applyOrdinaryPostgresSchema(pool);
    const original = new PostgresOrdinaryOperationStore({pool});
    const lost = scenario === "lost-claim-ack" ? lostClaimAcknowledgement(pool) : undefined;
    const beganAt = performance.now();
    const fact = (phase: string): void => {
      saturation.facts.push({phase, elapsedMs: performance.now() - beganAt, heldClients: held.length,
        totalClients: pool.totalCount, idleClients: pool.idleCount, waitingClients: pool.waitingCount,
        stopRequests: native.trace.stopRequests});
    };
    const native = createKeeperFaultProcess(nativeInputs(evidence), original, scope,
      scenario !== "lost-start-ack-with-pool-saturation" ? undefined : async observeClosed => {
        assert.ok(native.trace.originalStart && native.trace.prepared && native.trace.permit && native.trace.durableBeforeAcquisition);
        assert.equal(native.trace.stopRequests, 0);
        fact("original_start_observed");
        for (let index = 0; index < 4; index += 1) {
          const client = await pool.connect(); held.push(client);
          const result = await client.query<{pid: number}>("SELECT pg_backend_pid() AS pid");
          const pid = result.rows[0]?.pid; assert.ok(typeof pid === "number" && Number.isSafeInteger(pid) && pid > 0);
          saturation.backendPids.push(pid);
        }
        assert.equal(new Set(saturation.backendPids).size, 4, "four distinct real PostgreSQL backends held");
        assert.equal(pool.totalCount, 4); assert.equal(pool.idleCount, 0);
        fact("pool_fully_held");
        const reference = {operationId: native.trace.durableBeforeAcquisition.operationId, scope};
        const acquisition = original.read(reference).then(() => assert.fail("saturated original store unexpectedly acquired a client"), (error: unknown) => {
          assert.ok(error instanceof Error);
          assert.equal(error.message, "ordinary database acquisition timed out");
          saturation.acquisitionTimeout = error.message;
          assert.equal(held.length, 4); assert.equal(pool.idleCount, 0);
          fact("original_acquisition_timeout");
        });
        const closed = (async () => {
          const observed = await observeClosed();
          assertPhysicalClosure(observed);
          assert.equal(observed.attempt, native.trace.reservationId);
          assert.equal(observed.containerId, native.trace.prepared?.binding.container_id);
          assert.deepEqual(observed.acceptedDeadline, native.trace.permit?.deadline);
          assert.equal(held.length, 4); assert.equal(pool.idleCount, 0);
          assert.equal(native.trace.stopRequests, 0, "original full close is observed before every Runtime Stop request");
          saturation.originalCloseBeforeStop = true;
          fact("original_close_observed");
        })();
        // Neither promise releases the pool; the original five-second native deadline is unchanged.
        await Promise.all([acquisition, closed]);
      });
    const processPort: OrdinaryProcessPort = scenario !== "lost-start-ack-with-pool-saturation" ? native.process : {
      async reserve(request) {
        const reservation = await native.process.reserve(request);
        return {...reservation, async close(finalSequence) {
          if (held.length !== 0) {fact("runtime_close_after_original_observation");}
          try {return await reservation.close(finalSequence);}
          finally {
            if (held.length !== 0) {
              saturation.releaseReason = saturation.originalCloseBeforeStop ? "after_original_close" : "failure_cleanup";
              releaseHeld(); fact("pool_released");
            }
          }
        }};
      },
    };
    const fixture = faultOnlyDependencies(lost?.store ?? original, processPort, evidence);
    feature = createOrdinaryTurnFeature(fixture.dependencies);
    const input = {commandId: "TEST:" + scenario, expectedProvider: "codex", scope,
      intent: {mode: "workspace-write", prompt: "Disposable fault-only test; no provider execution"}} as const;
    const submitted = await feature.submit.execute(input);
    assert.ok(submitted.status === "observed");
    assert.equal(submitted.turn.status, "reconcile_required");
    const reference = {operationId: submitted.turn.operationId, scope};
    const freshStore = new PostgresOrdinaryOperationStore({pool});
    const durable = await freshStore.read(reference);
    assert.ok(durable?.preparation);
    assert.equal(durable.preparation.reservationId, keeperAttemptKey(durable.attemptId));
    assert.equal(durable.preparation.reservationId, native.trace.reservationId);
    assert.ok(durable.receipts.some(receipt => receipt.kind === "dispatch_claim"), "real claim survived its lost acknowledgement");
    assert.deepEqual(fixture.counts, {providerCalls: 0, workspaceCloses: 0, snapshots: 0, publications: 0});
    assert.equal(durable.receipts.some(receipt => ["provider_terminal", "output_drain", "process_group_closed"].includes(receipt.kind)), false);

    if (scenario !== "lost-claim-ack") {
      await assertOriginalNativeExecution(native.trace, durable, evidence);
    } else {
      assert.equal(lost?.fault.droppedReplies, 1);
      assert.equal(native.trace.acquisitionRequests, 0);
      assert.equal(native.trace.prepared, undefined);
      assert.equal(native.trace.originalStart, undefined);
      assert.equal(native.trace.originalClose, undefined);
      assert.equal(native.trace.observation, undefined);
      assert.deepEqual(await readdir(evidence), [], "no native configuration or attempt namespace");
    }
    if (scenario === "lost-start-ack-with-pool-saturation") {
      assertSaturatedOriginalClose(saturation, native.trace);
    }

    const nativeBeforeReplay = JSON.stringify(native.trace.observation);
    const restarted = createOrdinaryTurnFeature({...fixture.dependencies, operationStore: freshStore});
    try {
      const repeated = await Promise.all([feature.submit.execute(input), restarted.submit.execute(input), restarted.observe.execute(reference)]);
      for (const outcome of repeated) {
        assert.ok(outcome.status === "observed");
        assert.equal(outcome.turn.operationId, reference.operationId);
        assert.equal(outcome.turn.status, "reconcile_required");
      }
    } finally {await restarted.dispose();}
    assert.equal(native.trace.reservations, 1, "replay never reserves or starts another native attempt");
    if (scenario !== "lost-claim-ack") {
      await assert.rejects(feature.dispose(), /ordinary disposal incomplete/u);
      assert.equal(native.trace.stopRequests, 1, "logical cleanup retry joins the original stop/observe promise");
    } else {await feature.dispose(); assert.equal(native.trace.stopRequests, 0);}
    disposed = true;
    const afterDispose = await freshStore.read(reference);
    assert.ok(afterDispose?.preparation);
    assert.equal(afterDispose.status, "reconcile_required");
    assert.equal(afterDispose.operationId, durable.operationId);
    assert.equal(afterDispose.attemptId, durable.attemptId);
    assert.equal(afterDispose.preparation.reservationId, durable.preparation.reservationId);
    assert.deepEqual(fixture.counts, {providerCalls: 0, workspaceCloses: 0, snapshots: 0, publications: 0});
    assert.equal(afterDispose.receipts.some(receipt => ["provider_terminal", "output_drain", "process_group_closed"].includes(receipt.kind)), false);
    assert.equal(JSON.stringify(native.trace.observation), nativeBeforeReplay, "replay/disposal preserves the original reference, PID, deadline and resource observation");
    assert.deepEqual(await readdir(evidence), scenario !== "lost-claim-ack" ? [durable.preparation.reservationId] : []);
    assert.equal((await pool.query("SELECT count(*) AS n FROM ordinary_turn_operations_v3")).rows[0].n, "1");
    await writeFile(join(evidence, "runtime-result.json"), JSON.stringify({scenario, durableBeforeReplay: durable,
      afterDispose, trace: native.trace, counts: fixture.counts, droppedClaimReplies: lost?.fault.droppedReplies ?? 0,
      poolSaturation: scenario === "lost-start-ack-with-pool-saturation" ? saturation : null,
      productionRuntimeAdoption: false, logicalClosure: "reconcile_required"}, null, 2) + "\n", {flag: "wx", mode: 0o600});
  });
}
