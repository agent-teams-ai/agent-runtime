import assert from "node:assert/strict";
import test, {type TestContext} from "node:test";
import type {Event, Reply} from "../../../dist/interactive-contracts.js";
import {createInteractiveSessionFeature, type InteractiveSessionStore} from "../../../dist/composition.js";
import {deferred, fixture, MemorySessionStore, ref} from "./support.ts";

test("scope-bound factory drives multiple inputs, snapshot identities and independent interaction replies through canonical SPI", async () => {
  const f = fixture(); const feature = createInteractiveSessionFeature(f.deps);
  assert.equal((await feature.session.open(ref, "open", "config-1", ["mcp"])).status, "accepted");
  const first = await feature.session.submit(ref, {commandId: "first", inputId: "first", content: "TEST first"});
  const second = await feature.session.submit(ref, {commandId: "second", inputId: "second", content: "TEST second"});
  await feature.control.dispatch(ref);
  const events: Event[] = [
    {sessionRef: f.driver.sessionRef, operationRef: first.receipt!.operationId, inputId: "first", kind: "text", messageRef: "message-1", block: 0, text: "partial", phase: "snapshot"},
    {sessionRef: f.driver.sessionRef, operationRef: first.receipt!.operationId, inputId: "first", kind: "interaction", interactionRef: "approval", request: {kind: "permission", tool: "TEST-mcp", input: {value: 1}}},
    {sessionRef: f.driver.sessionRef, operationRef: first.receipt!.operationId, inputId: "first", kind: "result", outcome: "succeeded"},
  ];
  f.driver.observe = async function* () {yield* events;};
  await feature.control.pumpOutput(ref); await feature.control.pumpOutput(ref);
  assert.equal((await feature.session.reply(ref, "answer", "approval", {kind: "permission", decision: "allow"})).status, "accepted");
  await feature.control.pumpOutput(ref); await feature.control.dispatch(ref);
  assert.deepEqual(f.calls.handoffs, [first.receipt!.operationId, second.receipt!.operationId]);
  const snapshot = (await feature.session.read(ref))!;
  assert.deepEqual(snapshot.events[0]!.data, {kind: "text", messageRef: "message-1", block: 0, text: "partial", phase: "snapshot"});
  assert.equal(JSON.stringify(snapshot).includes("TEST first"), false);
  assert.equal(JSON.stringify(snapshot).includes(f.driver.sessionRef), false);
  assert.equal((await feature.session.open({...ref, tenantId: "foreign"}, "open", "config-1", [])).status, "denied");
  await feature.session.close(ref);
});

test("canonical handoff mismatched CID is uncertain; explicit known-not-sent remains distinguishable", async () => {
  const f = fixture(); const feature = createInteractiveSessionFeature(f.deps);
  await feature.session.open(ref, "open", "config", []);
  const admitted = await feature.session.submit(ref, {commandId: "first", inputId: "first", content: "TEST"});
  f.driver.submit = async () => ({ok: false, code: "backpressure", delivery: "known-not-sent"});
  assert.equal((await feature.control.dispatch(ref)).status, "accepted");
  assert.equal((await feature.session.read(ref))!.inputs[0]!.delivery, "known_not_sent");
  f.driver.submit = async () => ({ok: true, value: {inputId: "foreign", operationRef: admitted.receipt!.operationId, delivery: "client-consumed", providerAcceptance: "unknown"}});
  assert.equal((await feature.control.dispatch(ref)).status, "unknown");
  assert.equal((await feature.session.read(ref))!.status, "reconcile_required");
});

test("factory result arriving after close remains owned for bounded cleanup reconciliation", async () => {
  const f = fixture(); const opened = deferred<{driver: typeof f.driver; capabilities: string[]}>(); const entered = deferred<void>();
  const feature = createInteractiveSessionFeature({...f.deps, drivers: {open: async () => {entered.resolve(); return opened.promise;}}});
  const opening = feature.session.open(ref, "open", "config", []); await entered.promise;
  assert.equal((await feature.session.close(ref)).status, "unknown");
  opened.resolve({driver: f.driver, capabilities: []}); await opening;
  assert.equal((await feature.session.close(ref)).status, "duplicate"); assert.equal(f.calls.closes, 1);
});

test("unsupported capability closes the concrete session instead of admitting a partial runtime", async () => {
  const f = fixture(); const feature = createInteractiveSessionFeature(f.deps);
  assert.equal((await feature.session.open(ref, "open", "config", ["not-supported"])).status, "unsupported");
  assert.equal((await feature.session.read(ref))!.status, "closed"); assert.equal(f.calls.closes, 1);
});

test("failed construction has owner teardown authority even when public close is denied", async () => {
  for (const failure of ["capability", "readiness", "readiness-throw"] as const) {
    const f = fixture(undefined, {authorize: async action => action !== "close"});
    if (failure === "readiness") {f.driver.checkReadiness = async () => ({ok: false, code: "unavailable"});}
    if (failure === "readiness-throw") {f.driver.checkReadiness = async () => {throw new Error("TEST construction failure");};}
    const feature = createInteractiveSessionFeature(f.deps);
    const opened = await feature.session.open(ref, "open", "config", failure === "capability" ? ["missing-mcp"] : []);
    assert.notEqual(opened.status, "accepted");
    assert.equal(f.calls.closes, 1, failure); assert.equal(f.calls.custody, 1, failure);
    assert.equal((await feature.session.read(ref))!.status, "closed", failure);
    assert.equal((await feature.session.close(ref)).status, "denied");
  }
});

test("timed-out construction retains and tears down a late handle without requiring caller close permission", async () => {
  const f = fixture(); const pending = deferred<{driver: typeof f.driver; capabilities: string[]}>();
  const factoryEntered = deferred<void>(); const cleanupEntered = deferred<void>();
  const feature = createInteractiveSessionFeature({...f.deps,
    authorize: async action => action !== "close",
    drivers: {open: async () => {factoryEntered.resolve(); return pending.promise;}},
    withinDeadline: async (phase, work) => {if (phase === "handoff") {throw new Error("TEST deadline");} return work();},
    custody: {close: async () => {cleanupEntered.resolve(); return {outputDrained: true, resourcesStopped: true};}},
  });
  const opening = feature.session.open(ref, "open", "config", []); await factoryEntered.promise;
  assert.equal((await opening).status, "unknown"); await cleanupEntered.promise;
  const closed = deferred<void>(); f.driver.close = async () => {f.calls.closes++; closed.resolve(); return {logicallyClosed: true, cleanup: "confirmed"};};
  pending.resolve({driver: f.driver, capabilities: []}); await closed.promise;
  // The provider handle is closed by the owner independently from a public denied close.
  assert.equal(f.calls.closes, 1); assert.equal((await feature.session.close(ref)).status, "denied");
});

test("an asynchronous interaction response stays pending independently of the full prompt queue", async () => {
  const f = fixture(); const feature = createInteractiveSessionFeature(f.deps);
  await feature.session.open(ref, "open", "config", []);
  const input = await feature.session.submit(ref, {commandId: "first", inputId: "first", content: "TEST"});
  await feature.session.submit(ref, {commandId: "second", inputId: "second", content: "TEST queued"}); await feature.control.dispatch(ref);
  f.driver.observe = async function* () {yield {sessionRef: f.driver.sessionRef, operationRef: input.receipt!.operationId, inputId: "first",
    kind: "interaction", interactionRef: "async-permission", request: {kind: "permission", tool: "TEST", input: {}}};};
  await feature.control.pumpOutput(ref);
  const response = deferred<Reply<void>>(); const entered = deferred<void>();
  f.driver.respondToInteraction = async id => {f.calls.replies.push(id); entered.resolve(); return response.promise;};
  const replying = feature.session.reply(ref, "async-answer", "async-permission", {kind: "permission", decision: "allow"});
  await entered.promise; assert.equal((await f.store.read(ref))!.interactions[0]!.state, "replying");
  response.resolve({ok: true, value: undefined}); assert.equal((await replying).status, "accepted");
  assert.equal((await f.store.read(ref))!.interactions[0]!.state, "replied");
  assert.deepEqual(f.calls.replies, ["async-permission"]); await feature.session.close(ref);
});

for (const result of ["rejected", "unknown"] as const) {
  test(`asynchronous ${result} interaction response stays uncertain and is never replayed`, async () => {
    const f = fixture(); const feature = createInteractiveSessionFeature(f.deps); await feature.session.open(ref, "open", "config", []);
    f.driver.observe = async function* () {yield {sessionRef: f.driver.sessionRef, kind: "interaction", interactionRef: "async-permission",
      request: {kind: "permission", tool: "TEST", input: {}}};}; await feature.control.pumpOutput(ref);
    f.driver.respondToInteraction = async id => {f.calls.replies.push(id);
      if (result === "rejected") {throw new Error("TEST uncertain HTTP response");} return {ok: false, code: "unknown"};};
    const answer = {kind: "permission" as const, decision: "allow" as const};
    assert.equal((await feature.session.reply(ref, "async-answer", "async-permission", answer)).status, "unknown");
    assert.equal((await feature.session.reply(ref, "async-answer", "async-permission", answer)).status, "unknown");
    const stored = (await f.store.read(ref))!; assert.equal(stored.status, "reconcile_required");
    assert.equal(stored.interactions[0]!.state, "unknown"); assert.deepEqual(f.calls.replies, ["async-permission"]);
    await feature.session.close(ref);
  });
}

test("native cancelled result is terminal only after output normalization and admits the next sequential input", async () => {
  const f = fixture(); const feature = createInteractiveSessionFeature(f.deps); await feature.session.open(ref, "open", "config", []);
  const first = await feature.session.submit(ref, {commandId: "first", inputId: "first", content: "TEST"});
  const second = await feature.session.submit(ref, {commandId: "second", inputId: "second", content: "TEST queued"});
  await feature.control.dispatch(ref);
  assert.equal((await feature.session.read(ref))!.inputs[0]!.delivery, "client_consumed");
  assert.equal((await feature.session.interrupt(ref, "cancel-first", first.receipt!.operationId)).status, "accepted");
  assert.equal((await feature.control.dispatch(ref)).status, "unavailable"); // ACK alone is not terminal.
  f.driver.observe = async function* () {yield {sessionRef: f.driver.sessionRef, operationRef: first.receipt!.operationId, inputId: "first", kind: "result", outcome: "cancelled"};};
  assert.equal((await feature.control.pumpOutput(ref)).status, "accepted");
  const terminal = (await feature.session.read(ref))!;
  assert.equal(terminal.inputs[0]!.status, "cancelled"); assert.deepEqual(terminal.events.at(-1)!.data, {outcome: "cancelled"});
  assert.equal((await feature.control.dispatch(ref)).status, "accepted");
  assert.deepEqual(f.calls.handoffs, [first.receipt!.operationId, second.receipt!.operationId]); await feature.session.close(ref);
});

const capacityInput = (id: string) => ({commandId: `command:${id}`, inputId: `input:${id}`, content: `TEST input ${id}`});
async function capacityFixture(context: TestContext, commands: number, store: InteractiveSessionStore = new MemorySessionStore()) {
  const f = fixture(store, {limits: {queuedInputs: 8, inputBytes: 1024, events: 20, eventBytes: 2048, interactions: 4, commands}});
  const feature = createInteractiveSessionFeature(f.deps);
  context.after(async () => {await feature.control.cleanup(ref);});
  assert.equal((await feature.session.open(ref, "open", "config", [])).status, "accepted");
  return {...f, feature};
}

test("command capacity refuses data before spending the first active interrupt's slot", async context => {
  const f = await capacityFixture(context, 3);
  const first = await f.feature.session.submit(ref, capacityInput("A"));
  assert.equal(first.status, "accepted"); assert.ok(first.receipt);
  await f.feature.control.dispatch(ref);
  assert.equal((await f.feature.session.submit(ref, capacityInput("B"))).status, "backpressure");
  assert.equal((await f.store.read(ref))!.commands.length, 2);
  assert.equal((await f.feature.session.interrupt(ref, "cancel:A", first.receipt.operationId)).status, "accepted");
  const stopped = (await f.feature.session.read(ref))!;
  assert.equal(stopped.inputs[0]!.status, "client_consumed", "interrupt ACK does not prove a terminal input");
  assert.equal(stopped.inputs[0]!.cancellationRequested, true);
  assert.equal((await f.feature.session.interrupt(ref, "cancel:A:again", first.receipt.operationId)).status, "stale");
  assert.equal((await f.feature.session.interrupt(ref, "cancel:A", first.receipt.operationId)).status, "duplicate");
  assert.equal((await f.feature.session.interrupt(ref, "cancel:A", "another-operation")).status, "conflict");
  const replay = await f.feature.session.submit(ref, capacityInput("A"));
  assert.equal(replay.status, "duplicate"); assert.deepEqual(replay.receipt, first.receipt);
  assert.equal((await f.feature.session.submit(ref, {...capacityInput("A"), content: "changed"})).status, "conflict");
  assert.equal((await f.store.read(ref))!.commands.length, 3);
  assert.deepEqual(f.calls.interrupts, [first.receipt.operationId]);
});

test("small command capacity refuses an input without a durable interruption slot", async context => {
  const f = await capacityFixture(context, 2);
  assert.equal((await f.feature.session.submit(ref, capacityInput("A"))).status, "backpressure");
  const stored = (await f.store.read(ref))!;
  assert.equal(stored.commands.length, 1); assert.deepEqual(stored.inputs, []);
  assert.deepEqual(f.calls.handoffs, []); assert.deepEqual(f.calls.interrupts, []);
  assert.equal((await f.feature.session.close(ref)).status, "accepted");
});

test("interaction replies preserve every queued and active input's interruption slot", async context => {
  const f = await capacityFixture(context, 6);
  const first = await f.feature.session.submit(ref, capacityInput("A"));
  const second = await f.feature.session.submit(ref, capacityInput("B"));
  assert.ok(first.receipt); assert.ok(second.receipt);
  await f.feature.control.dispatch(ref);
  f.driver.observe = async function* () {
    for (const interactionRef of ["permission-1", "permission-2"]) {
      yield {sessionRef: f.driver.sessionRef, operationRef: first.receipt!.operationId, inputId: "input:A", kind: "interaction",
        interactionRef, request: {kind: "permission", tool: "TEST", input: {}}};
    }
  };
  const answer = {kind: "permission" as const, decision: "allow" as const};
  await f.feature.control.pumpOutput(ref);
  assert.equal((await f.feature.session.reply(ref, "reply:1", "permission-1", answer)).status, "accepted");
  await f.feature.control.pumpOutput(ref);
  assert.equal((await f.feature.session.reply(ref, "reply:2", "permission-2", answer)).status, "backpressure");
  assert.equal((await f.store.read(ref))!.interactions[1]!.state, "pending");
  assert.equal((await f.feature.session.interrupt(ref, "cancel:A", first.receipt.operationId)).status, "accepted");
  assert.equal((await f.feature.session.interrupt(ref, "cancel:B", second.receipt.operationId)).status, "accepted");
  assert.equal((await f.feature.session.reply(ref, "reply:1", "permission-1", answer)).status, "duplicate");
  assert.equal((await f.store.read(ref))!.commands.length, 6);
  assert.equal((await f.feature.session.read(ref))!.inputs[1]!.status, "cancelled");
  assert.deepEqual(f.calls.replies, ["permission-1"]); assert.deepEqual(f.calls.interrupts, [first.receipt.operationId]);
});

test("only a terminal input releases an unused interruption obligation, without removing receipts", async context => {
  const f = await capacityFixture(context, 4);
  const first = await f.feature.session.submit(ref, capacityInput("A")); assert.ok(first.receipt);
  assert.equal((await f.feature.session.submit(ref, capacityInput("B"))).status, "backpressure");
  await f.feature.control.dispatch(ref);
  f.driver.observe = async function* () {
    yield {sessionRef: f.driver.sessionRef, operationRef: first.receipt!.operationId, inputId: "input:A", kind: "result", outcome: "succeeded"};
  };
  await f.feature.control.pumpOutput(ref);
  const second = await f.feature.session.submit(ref, capacityInput("B")); assert.equal(second.status, "accepted"); assert.ok(second.receipt);
  assert.equal((await f.feature.session.interrupt(ref, "cancel:B", second.receipt.operationId)).status, "accepted");
  assert.deepEqual((await f.store.read(ref))!.commands.map(command => command.commandId), ["open", "command:A", "command:B", "cancel:B"]);
  const replay = await f.feature.session.submit(ref, capacityInput("A"));
  assert.equal(replay.status, "duplicate"); assert.deepEqual(replay.receipt, first.receipt);
  assert.deepEqual(f.calls.interrupts, [], "queued cancellation requires no driver interrupt");
});

test("unknown handoff retains its interruption obligation and original admission receipt", async context => {
  const f = await capacityFixture(context, 3);
  const first = await f.feature.session.submit(ref, capacityInput("A")); assert.ok(first.receipt);
  f.driver.submit = async input => {f.calls.handoffs.push(input.operationRef); return {ok: false, code: "unknown"};};
  assert.equal((await f.feature.control.dispatch(ref)).status, "unknown");
  assert.equal((await f.feature.session.submit(ref, capacityInput("B"))).status, "backpressure");
  const stored = (await f.store.read(ref))!;
  assert.equal(stored.inputs[0]!.status, "reconcile_required"); assert.equal(stored.inputs[0]!.cancellationRequested, false);
  assert.equal(stored.commands.length, 2);
  const replay = await f.feature.session.submit(ref, capacityInput("A"));
  assert.equal(replay.status, "duplicate"); assert.deepEqual(replay.receipt, first.receipt);
  assert.deepEqual(f.calls.handoffs, [first.receipt.operationId]);
});

test("unknown interrupt keeps its original receipt at full capacity without another control effect", async context => {
  const f = await capacityFixture(context, 3);
  const first = await f.feature.session.submit(ref, capacityInput("A")); assert.ok(first.receipt);
  await f.feature.control.dispatch(ref);
  f.driver.interrupt = async operation => {f.calls.interrupts.push(operation); return {ok: false, code: "unknown"};};
  assert.equal((await f.feature.session.interrupt(ref, "cancel:A", first.receipt.operationId)).status, "unknown");
  assert.equal((await f.feature.session.interrupt(ref, "cancel:A", first.receipt.operationId)).status, "unknown");
  assert.equal((await f.feature.session.interrupt(ref, "cancel:A:new", first.receipt.operationId)).status, "stale");
  assert.equal((await f.feature.session.interrupt(ref, "cancel:A", "other-operation")).status, "conflict");
  const stored = (await f.store.read(ref))!;
  assert.equal(stored.status, "reconcile_required"); assert.equal(stored.controlPending, true);
  assert.equal(stored.commands.length, 3); assert.equal(stored.commands.at(-1)!.disposition, "unknown");
  assert.deepEqual(f.calls.interrupts, [first.receipt.operationId]);
});

test("lost admission ACK retains the accepted input's reserved slot before original readback", async context => {
  const store = new MemorySessionStore(); const f = await capacityFixture(context, 3, store);
  store.unknownNext = true;
  assert.equal((await f.feature.session.submit(ref, capacityInput("A"))).status, "unknown");
  assert.equal((await f.feature.session.submit(ref, capacityInput("B"))).status, "backpressure");
  const replay = await f.feature.session.submit(ref, capacityInput("A")); assert.equal(replay.status, "duplicate");
  assert.deepEqual(replay.receipt, {inputId: "input:A", operationId: (await store.read(ref))!.inputs[0]!.operationId});
  assert.equal((await store.read(ref))!.commands.length, 2); assert.deepEqual(f.calls.handoffs, []);
});

test("a conflicting public submit CAS recomputes reservations before accepting another input", async context => {
  const memory = new MemorySessionStore(); const bothEntered = deferred<void>();
  let competing = 0; const writes: string[] = [];
  const store: InteractiveSessionStore = {create: record => memory.create(record), read: target => memory.read(target),
    compareAndSwap: async (previous, next) => {
      if (previous.inputs.length === 1 && next.inputs.length === 2) {
        competing++; if (competing === 2) {bothEntered.resolve();} await bothEntered.promise;
      }
      const result = await memory.compareAndSwap(previous, next); writes.push(result); return result;
    }};
  const f = await capacityFixture(context, 5, store);
  const first = await f.feature.session.submit(ref, capacityInput("A")); assert.ok(first.receipt);
  const other = createInteractiveSessionFeature({...f.deps, newOperationId: () => "other-operation:C"});
  context.after(async () => {await other.control.cleanup(ref);});
  const [left, right] = await Promise.all([
    f.feature.session.submit(ref, capacityInput("B")), other.session.submit(ref, capacityInput("C")),
  ]);
  assert.deepEqual([left.status, right.status].toSorted(), ["accepted", "backpressure"]);
  assert.equal(competing, 2); assert.ok(writes.includes("conflict"));
  const current = (await store.read(ref))!;
  assert.equal(current.inputs.length, 2); assert.equal(current.commands.length, 3);
  const winner = left.status === "accepted" ? {result: left, input: capacityInput("B")} : {result: right, input: capacityInput("C")};
  assert.ok(winner.result.receipt);
  for (const input of current.inputs) {
    assert.equal((await f.feature.session.interrupt(ref, `cancel:${input.inputId}`, input.operationId)).status, "accepted");
  }
  assert.equal((await store.read(ref))!.commands.length, 5);
  assert.equal((await f.feature.session.submit(ref, winner.input)).status, "duplicate");
  assert.equal((await f.feature.session.submit(ref, {...winner.input, content: "conflict"})).status, "conflict");
  assert.equal(f.calls.opened, 1); assert.deepEqual(f.calls.interrupts, []); assert.deepEqual(f.calls.handoffs, []);
});

test("legacy full command history stays readable and retains its existing close path", async context => {
  const f = await capacityFixture(context, 3);
  const first = await f.feature.session.submit(ref, capacityInput("A")); assert.ok(first.receipt);
  const current = (await f.store.read(ref))!;
  const legacy = capacityInput("B");
  // A valid predecessor-policy row: the older owner admitted B without reserving either interruption slot.
  assert.equal(await f.store.compareAndSwap(current, {...current, revision: current.revision + 1,
    inputs: [...current.inputs, {inputId: legacy.inputId, operationId: "legacy-operation:B", content: legacy.content,
      status: "admitted", delivery: "admitted", cancellationRequested: false}],
    commands: [...current.commands, {commandId: legacy.commandId, fingerprint: JSON.stringify(["submit", legacy.inputId, legacy.content]), disposition: "accepted"}]}), "written");
  assert.equal((await f.feature.session.read(ref))!.inputs.length, 2);
  assert.equal((await f.feature.session.submit(ref, capacityInput("C"))).status, "backpressure");
  assert.equal((await f.feature.session.interrupt(ref, "cancel:A", first.receipt.operationId)).status, "backpressure");
  assert.equal((await f.feature.session.submit(ref, legacy)).status, "duplicate");
  assert.equal((await f.feature.session.close(ref)).status, "accepted");
  assert.deepEqual((await f.store.read(ref))!.commands.map(command => command.commandId), ["open", "command:A", "command:B"]);
  assert.deepEqual(f.calls.interrupts, []);
});
