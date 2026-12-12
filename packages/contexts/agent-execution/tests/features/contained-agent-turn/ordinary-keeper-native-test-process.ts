import assert from "node:assert/strict";
import {openFixtureClient} from "@custody-fixture/client";
import {prepareDevelopmentFixture, awaitOriginalDevelopmentClose, observeOriginalDevelopmentFixture, type DevelopmentFixture, type OriginalDevelopmentObservation, type PrepareDevelopmentFixtureOptions} from "@custody-fixture/client/development-support";
import type {BootstrapClose, DispatchPermit, FixtureController, JsonObject, JsonValue, NativeMessage, Prepared} from "@custody-fixture/contract";
import type {OrdinaryOperationStore, OrdinaryProcessPort} from "../../../dist/features/contained-agent-turn/application/ordinary-ports.js";
import type {OrdinaryOperation, OrdinaryOperationRef} from "../../../dist/features/contained-agent-turn/domain/ordinary-model.js";
import {ordinaryPreparationDigest} from "../../../dist/features/contained-agent-turn/domain/ordinary-validation.js";
import {keeperAttemptKey} from "./ordinary-keeper-test-support.ts";

export type KeeperTestInputs = Pick<PrepareDevelopmentFixtureOptions, "evidenceRoot" | "artifact" | "docker" | "curl" | "endpoint">;
export interface KeeperTestTrace {
  reservations: number;
  acquisitionRequests: number;
  stopRequests: number;
  reservationId?: string;
  durableBeforeAcquisition?: OrdinaryOperation;
  prepared?: Prepared;
  permit?: DispatchPermit;
  originalStart?: JsonObject;
  originalClose?: BootstrapClose;
  observation?: OriginalDevelopmentObservation;
  originalCloseSettledBeforePassiveObservation?: boolean;
  passiveCloseRuntimeSignal?: {abortedBefore: boolean; abortedAfter: boolean | null; remainingBeforeMs: number; remainingAfterMs: number | null};
  events: NativeMessage[];
}

/** Consumes the original public event stream; this is not a native report reader or a launch owner. */
const isJsonObject = (value: JsonValue | undefined): value is JsonObject =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const originalStart = async (client: FixtureController, permit: DispatchPermit, trace: KeeperTestTrace): Promise<JsonObject> => {
  const deadline = performance.now() + 5000;
  let bytes = 0;
  for (let count = 0; count < 128; count += 1) {
    const remaining = Math.ceil(deadline - performance.now());
    assert.ok(remaining > 0, "original Start observation budget");
    const event = await client.nextEvent(remaining);
    bytes += Buffer.byteLength(JSON.stringify(event));
    assert.ok(bytes <= 1024 * 1024, "bounded original event evidence");
    trace.events.push(event);
    assert.notEqual(event.kind, "refused", "original native Start refused");
    if (event.kind !== "init_result" || event.result.request_id !== "original-start") {continue;}
    assert.equal(event.result.result, "ok");
    const observation = event.result.observation;
    assert.ok(isJsonObject(observation));
    assert.equal(observation.launches, 1);
    assert.ok(typeof observation.child_pid === "number" && Number.isSafeInteger(observation.child_pid) && observation.child_pid > 0);
    assert.deepEqual(observation.absolute_deadline, permit.deadline);
    return observation;
  }
  throw new Error("TEST_original_start_event_limit");
};

export const createKeeperFaultProcess = (inputs: KeeperTestInputs, originalStore: OrdinaryOperationStore, scope: OrdinaryOperationRef["scope"],
  afterOriginalStart?: (observeClosed: () => Promise<OriginalDevelopmentObservation>) => Promise<void>) => {
  const trace: KeeperTestTrace = {reservations: 0, acquisitionRequests: 0, stopRequests: 0, events: []};
  const process: OrdinaryProcessPort = {
    async reserve(request) {
      trace.reservations += 1;
      assert.equal(trace.reservations, 1, "one inert reservation for the original operation");
      const reservationId = keeperAttemptKey(request.binding.attemptId);
      trace.reservationId = reservationId;
      let acquisitionAttempted = false;
      let fixture: DevelopmentFixture | undefined;
      let client: FixtureController | undefined;
      let originalCloseSettled = false;
      let joined: Promise<OriginalDevelopmentObservation> | undefined;
      let observation: Promise<OriginalDevelopmentObservation> | undefined;
      const observeClosed = async (): Promise<OriginalDevelopmentObservation> => {
        const prepared = trace.prepared, permit = trace.permit;
        assert.ok(fixture && client && prepared, "original Prepared required for passive close observation");
        observation ??= observeOriginalDevelopmentFixture({fixture, client, prepared, ...(permit ? {permit} : {})});
        trace.observation = await observation;
        trace.originalClose = trace.observation.close;
        return trace.observation;
      };
      return {
        reservationId,
        async start(claim, signal) {
          assert.equal(acquisitionAttempted, false, "no second native acquisition");
          signal.throwIfAborted();
          const durable = await originalStore.read({operationId: request.binding.operationId, scope});
          assert.ok(durable?.preparation, "real durable preparation must precede every native effect");
          assert.equal(durable.status, "running");
          assert.equal(durable.attemptId, request.binding.attemptId);
          assert.equal(durable.preparation.reservationId, reservationId);
          assert.equal(claim.reservationId, reservationId);
          assert.equal(claim.preparationDigest, ordinaryPreparationDigest(durable.preparation));
          assert.deepEqual(durable.receipts.find(receipt => receipt.kind === "dispatch_claim"), claim);
          trace.durableBeforeAcquisition = durable;
          signal.throwIfAborted();
          assert.ok(request.deadline > performance.now());
          acquisitionAttempted = true;
          fixture = await prepareDevelopmentFixture({...inputs, selection: "development-fixture", name: reservationId, mode: "echo"});
          trace.acquisitionRequests += 1;
          client = await openFixtureClient({...fixture.options, signal});
          void client.closed.then(() => {originalCloseSettled = true; return;}, () => {originalCloseSettled = true; return;});
          trace.prepared = await client.prepared;
          signal.throwIfAborted();
          assert.ok(request.deadline - performance.now() >= 5000, "native TEST budget must fit the remaining Runtime budget");
          const dispatched = await client.dispatch(5000);
          trace.permit = dispatched.permit;
          trace.originalStart = await originalStart(client, dispatched.permit, trace);
          if (afterOriginalStart) {await afterOriginalStart(async () => {
            trace.originalCloseSettledBeforePassiveObservation = originalCloseSettled;
            assert.equal(originalCloseSettled, false, "saturation must precede full original close");
            const signalFacts: NonNullable<KeeperTestTrace["passiveCloseRuntimeSignal"]> = {
              abortedBefore: signal.aborted, abortedAfter: null,
              remainingBeforeMs: request.deadline - performance.now(), remainingAfterMs: null,
            };
            trace.passiveCloseRuntimeSignal = signalFacts;
            assert.equal(signalFacts.abortedBefore, false, "same Runtime signal passed to native acquisition");
            const observed = await observeClosed().finally(() => {
              signalFacts.abortedAfter = signal.aborted;
              signalFacts.remainingAfterMs = request.deadline - performance.now();
            });
            assert.equal(signalFacts.abortedAfter, false, "Runtime abort did not cause original close");
            assert.ok(signalFacts.remainingAfterMs !== null && signalFacts.remainingAfterMs > 0);
            return observed;
          });}
          // Native has really started. Only the Runtime adapter's acknowledgement is lost.
          throw new Error("TEST_acknowledgement_lost_after_original_native_start");
        },
        async close() {
          if (!acquisitionAttempted) {return {kind: "not_started", reservationId};}
          if (!client || !fixture) {throw new Error("TEST_native_acquisition_closure_unresolved");}
          const ownedClient = client, prepared = trace.prepared;
          joined ??= (async () => {
            trace.stopRequests += 1;
            try {await ownedClient.stop();}
            finally {
              if (prepared) {
                await observeClosed();
              } else {
                trace.originalClose = await awaitOriginalDevelopmentClose(ownedClient);
              }
            }
            assert.ok(trace.observation, "original bootstrap joined; native resource correlation remains unknown without Prepared");
            return trace.observation;
          })();
          await joined;
          // Physical cleanup cannot issue the frozen product's output/group receipts.
          throw new Error("TEST_product_closure_mapping_unavailable");
        },
      };
    },
  };
  return {process, trace};
};
