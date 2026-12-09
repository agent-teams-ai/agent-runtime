import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdir, readdir, writeFile} from "node:fs/promises";
import {join} from "node:path";
import test from "node:test";
import {Pool} from "pg";
import {FIXTURE_PROFILE} from "@custody-fixture/contract";
import {createOrdinaryTurnFeature} from "../../../dist/features/contained-agent-turn/composition/ordinary-feature-factory.js";
import {applyOrdinaryPostgresSchema, PostgresOrdinaryOperationStore} from "../../../dist/features/contained-agent-turn/adapters/outbound/postgres/ordinary-postgres-store.js";
import {createKeeperFaultProcess, type KeeperTestInputs} from "./ordinary-keeper-native-test-process.ts";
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

for (const scenario of ["lost-start-ack", "lost-claim-ack"] as const) {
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
    let feature: ReturnType<typeof createOrdinaryTurnFeature> | undefined;
    let disposed = false;
    t.after(async () => {
      try {
        if (feature && !disposed) {
          if (scenario === "lost-start-ack") {await assert.rejects(feature.dispose(), /ordinary disposal incomplete/u);}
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
    const native = createKeeperFaultProcess(nativeInputs(evidence), original, scope);
    const fixture = faultOnlyDependencies(lost?.store ?? original, native.process, evidence);
    feature = createOrdinaryTurnFeature(fixture.dependencies);
    const input = {commandId: "TEST:" + scenario, expectedProvider: "codex", scope,
      intent: {mode: "workspace-write", prompt: "Disposable fault-only test; no provider execution"}} as const;
    const submitted = await feature.submit.execute(input);
    assert.equal(submitted.status, "observed");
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

    if (scenario === "lost-start-ack") {
      const observed = native.trace.observation;
      assert.ok(observed?.finalInit && native.trace.originalStart && native.trace.permit && native.trace.prepared);
      assert.equal(observed.schema, "keeper-development-observation-v1");
      assert.equal(observed.attempt, durable.preparation.reservationId);
      assert.equal(observed.containerId, native.trace.prepared.binding.container_id);
      assert.equal(observed.finalInit.childPid, native.trace.originalStart.child_pid);
      assert.equal(observed.finalInit.launches, 1);
      assert.equal(observed.startFramesQueued, 1);
      assert.equal(observed.finalInit.rootReaped, true);
      assert.equal(observed.finalInit.groupGone, true);
      assert.equal(observed.finalInit.cleanupDebt, false);
      assert.deepEqual(observed.finalInit.absoluteDeadline, native.trace.permit.deadline);
      assert.deepEqual(observed.acceptedDeadline, native.trace.permit.deadline);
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
      assert.deepEqual(await readdir(evidence), [durable.preparation.reservationId]);
      assert.equal(native.trace.acquisitionRequests, 1);
    } else {
      assert.equal(lost?.fault.droppedReplies, 1);
      assert.equal(native.trace.acquisitionRequests, 0);
      assert.equal(native.trace.prepared, undefined);
      assert.equal(native.trace.originalStart, undefined);
      assert.equal(native.trace.originalClose, undefined);
      assert.equal(native.trace.observation, undefined);
      assert.deepEqual(await readdir(evidence), [], "no native configuration or attempt namespace");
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
    if (scenario === "lost-start-ack") {
      await assert.rejects(feature.dispose(), /ordinary disposal incomplete/u);
      assert.equal(native.trace.stopRequests, 1, "logical cleanup retry joins the original stop/observe promise");
    } else {await feature.dispose(); assert.equal(native.trace.stopRequests, 0);}
    disposed = true;
    const afterDispose = await freshStore.read(reference);
    assert.equal(afterDispose?.status, "reconcile_required");
    assert.equal(afterDispose?.preparation?.reservationId, durable.preparation.reservationId);
    assert.deepEqual(fixture.counts, {providerCalls: 0, workspaceCloses: 0, snapshots: 0, publications: 0});
    assert.equal(afterDispose?.receipts.some(receipt => ["provider_terminal", "output_drain", "process_group_closed"].includes(receipt.kind)), false);
    assert.equal(JSON.stringify(native.trace.observation), nativeBeforeReplay, "replay/disposal preserves the original reference, PID, deadline and resource observation");
    assert.deepEqual(await readdir(evidence), scenario === "lost-start-ack" ? [durable.preparation.reservationId] : []);
    assert.equal((await pool.query("SELECT count(*) AS n FROM ordinary_turn_operations_v3")).rows[0].n, "1");
    await writeFile(join(evidence, "runtime-result.json"), JSON.stringify({scenario, durableBeforeReplay: durable,
      afterDispose, trace: native.trace, counts: fixture.counts, droppedClaimReplies: lost?.fault.droppedReplies ?? 0,
      productionRuntimeAdoption: false, logicalClosure: "reconcile_required"}, null, 2) + "\n", {flag: "wx", mode: 0o600});
  });
}
