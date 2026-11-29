/** Compiled public owner with deterministic storage/SPI barriers; not native provider qualification. */
import assert from "node:assert/strict";
import test, {type TestContext} from "node:test";
import {setImmediate} from "node:timers/promises";
import {createInteractiveSessionFeature, type InteractiveSessionStore} from "../../../dist/composition.js";
import {deferred, fixture, MemorySessionStore, ref} from "./support.ts";

type RecordState = Parameters<InteractiveSessionStore["create"]>[0];
type RefusalFault = "none" | "unknown" | "throw-before" | "throw-after";
function gatedStore(matches: (record: RecordState) => boolean) {
  const memory = new MemorySessionStore(); const entered = deferred<void>(); const release = deferred<void>();
  const control = {armed: false, refusalFault: "none" as RefusalFault, storeFault: "none" as "none" | "read" | "write"};
  const afterWrite = async (next: RecordState): Promise<void> => {
    if (control.armed && matches(next)) {control.armed = false; entered.resolve(); await release.promise;}
  };
  const store: InteractiveSessionStore = {
    read: target => {if (control.storeFault === "read") {throw new Error("TEST persistent store read failure");} return memory.read(target);},
    create: async record => {const result = await memory.create(record); await afterWrite(record); return result;},
    compareAndSwap: async (previous, next) => {
      if (control.storeFault === "write") {throw new Error("TEST persistent store write failure");}
      const refusal = next.inputs.some(input => input.delivery === "known_not_sent") || next.commands.some(command => command.disposition === "denied");
      const fault = refusal ? control.refusalFault : "none";
      if (refusal) {control.refusalFault = "none";}
      if (fault === "throw-before") {throw new Error("TEST refusal write failed before commit");}
      const result = await memory.compareAndSwap(previous, next); await afterWrite(next);
      if (fault === "throw-after") {throw new Error("TEST refusal acknowledgement lost after commit");}
      return fault === "unknown" ? "unknown" : result;
    },
  };
  return {store, memory, control, entered, release};
}
function subject(context: TestContext, action: "open" | "restore" | "dispatch" | "reply" | "interrupt", matches: (record: RecordState) => boolean, blockFactory = false) {
  const gate = gatedStore(matches); const authority = {allowed: true, unavailable: false};
  const factoryEntered = deferred<void>(); const factoryRelease = deferred<void>();
  const authorizationBindings: {action: string; keys: string[]; generation: number}[] = [];
  const f = fixture(gate.store, {authorize: async (selected, target) => {
    authorizationBindings.push({action: selected, keys: Object.keys(target).toSorted(), generation: target.generation});
    if (selected !== action) {return true;}
    if (authority.unavailable) {throw new Error("TEST current authority unavailable");}
    return authority.allowed;
  }});
  const feature = createInteractiveSessionFeature({...f.deps, drivers: blockFactory ? {open: async config => {
    factoryEntered.resolve(); await factoryRelease.promise; return f.deps.drivers.open(config);
  }} : f.deps.drivers});
  context.after(async () => {gate.control.storeFault = "none"; gate.release.resolve(); factoryRelease.resolve(); await feature.control.cleanup(ref);});
  return {...f, gate, authority, feature, authorizationBindings, factoryEntered, factoryRelease};
}
async function admit(f: ReturnType<typeof subject>) {
  assert.equal((await f.feature.session.open(ref, "open", "config-1", ["mcp"])).status, "accepted");
  const accepted = await f.feature.session.submit(ref, {commandId: "input-command", inputId: "input-1", content: "TEST useful input"});
  assert.ok(accepted.receipt); return accepted.receipt;
}
async function interaction(f: ReturnType<typeof subject>, input: {inputId: string; operationId: string}) {
  await f.feature.control.dispatch(ref);
  f.driver.observe = async function* () {
    yield {sessionRef: f.driver.sessionRef, inputId: input.inputId, operationRef: input.operationId, kind: "interaction",
      interactionRef: "approval", request: {kind: "permission", tool: "TEST-read-document", input: {path: "document"}}};
  };
  assert.equal((await f.feature.control.pumpOutput(ref)).status, "accepted");
}
const reply = (f: ReturnType<typeof subject>) => f.feature.session.reply(ref, "answer", "approval", {kind: "permission", decision: "allow"});

for (const action of ["dispatch", "reply"] as const) {
  test(`initial ${action} denial creates no claim and does not cache refusal against a later authorized request`, async context => {
    const f = subject(context, action, () => false); const input = await admit(f);
    if (action === "reply") {await interaction(f, input);}
    const before = await f.store.read(ref); f.authority.allowed = false;
    const invoke = () => action === "dispatch" ? f.feature.control.dispatch(ref) : reply(f);
    assert.equal((await invoke()).status, "denied"); assert.deepEqual(await f.store.read(ref), before);
    assert.deepEqual(action === "dispatch" ? f.calls.handoffs : f.calls.replies, []);
    f.authority.allowed = true; assert.equal((await invoke()).status, "accepted");
    assert.equal((action === "dispatch" ? f.calls.handoffs : f.calls.replies).length, 1);
  });
}

test("dispatch rechecks authority after its committed claim; denial preserves the exact queued input", async context => {
  const f = subject(context, "dispatch", record => record.inputs.some(input => input.status === "dispatching"));
  const input = await admit(f);
  await f.feature.session.submit(ref, {commandId: "later-command", inputId: "later-input", content: "independent queued input"});
  f.gate.control.armed = true; const pending = f.feature.control.dispatch(ref); await f.gate.entered.promise;
  f.authority.allowed = false; f.gate.release.resolve();
  const refused = await pending;
  assert.deepEqual(f.calls.handoffs, [], "h1.dispatch.current-authority"); assert.equal(refused.status, "denied");
  const stored = (await f.store.read(ref))!;
  assert.deepEqual(stored.inputs.map(item => [item.inputId, item.operationId, item.status, item.delivery]), [
    [input.inputId, input.operationId, "admitted", "known_not_sent"], ["later-input", "operation-2", "admitted", "admitted"],
  ]);
  f.driver.observe = async function* () {
    yield {sessionRef: f.driver.sessionRef, inputId: input.inputId, operationRef: input.operationId, kind: "result", outcome: "succeeded"};
    yield {sessionRef: f.driver.sessionRef, inputId: input.inputId, operationRef: input.operationId, kind: "interaction", interactionRef: "forged-approval",
      request: {kind: "permission", tool: "TEST-read-document", input: {path: "document"}}};
  };
  assert.equal((await f.feature.control.pumpOutput(ref)).status, "stale");
  assert.equal((await f.feature.control.pumpOutput(ref)).status, "stale");
  assert.deepEqual(await f.store.read(ref), stored, "unsent input cannot be consumed by attributed late output");
  f.authority.allowed = true; assert.deepEqual(f.calls.handoffs, [], "restoring a grant is not a dispatch");
  assert.equal((await f.feature.control.dispatch(ref)).status, "accepted");
  assert.deepEqual(f.calls.handoffs, [input.operationId]);
});

test("reply revoked after committed replying never invokes its callback and replays the original refusal", async context => {
  const f = subject(context, "reply", record => record.interactions.some(item => item.state === "replying"));
  await interaction(f, await admit(f));
  f.gate.control.armed = true; const pending = reply(f); await f.gate.entered.promise;
  f.authority.allowed = false; f.gate.release.resolve();
  assert.equal((await pending).status, "denied"); assert.deepEqual(f.calls.replies, []);
  const stored = (await f.store.read(ref))!;
  assert.equal(stored.commands.find(command => command.commandId === "answer")!.disposition, "denied");
  assert.equal(stored.interactions[0]!.state, "cancelled");
  f.authority.allowed = true;
  assert.equal((await reply(f)).status, "denied");
  assert.equal((await f.feature.session.reply(ref, "answer", "approval", {kind: "permission", decision: "deny"})).status, "conflict");
  assert.equal((await f.feature.session.reply(ref, "new-answer", "approval", {kind: "permission", decision: "allow"})).status, "stale");
  assert.deepEqual(f.calls.replies, []);
});

test("known non-dispatch can close its queued input and restore a compatible checkpoint without fabricated active debt", async context => {
  const f = subject(context, "dispatch", record => record.inputs.some(input => input.status === "dispatching"));
  const input = await admit(f); assert.equal((await f.feature.control.checkpoint(ref)).status, "accepted");
  f.gate.control.armed = true; const pending = f.feature.control.dispatch(ref); await f.gate.entered.promise;
  f.authority.allowed = false; f.gate.release.resolve(); assert.equal((await pending).status, "denied");
  assert.equal((await f.feature.session.close(ref)).status, "accepted");
  const stored = (await f.store.read(ref))!;
  assert.equal(stored.inputs[0]!.operationId, input.operationId); assert.equal(stored.inputs[0]!.status, "cancelled");
  assert.equal(stored.inputs[0]!.delivery, "known_not_sent");
  assert.equal((await f.feature.session.restore(ref, "restore", "config-1")).status, "accepted");
  assert.deepEqual(f.calls.handoffs, []); assert.equal(f.calls.opened, 2);
  assert.equal((await f.feature.control.cleanup({...ref, generation: 2})).status, "accepted");
});

for (const action of ["dispatch", "reply"] as const) {
  for (const fault of ["unknown", "throw-before", "throw-after"] as const) {
    test(`${action} refusal ${fault} retains uncertainty without another provider effect`, async context => {
      const f = subject(context, action, record => action === "dispatch" ? record.inputs.some(input => input.status === "dispatching")
        : record.interactions.some(item => item.state === "replying"));
      const input = await admit(f); if (action === "reply") {await interaction(f, input);}
      f.gate.control.armed = true; const pending = action === "dispatch" ? f.feature.control.dispatch(ref) : reply(f);
      await f.gate.entered.promise; f.authority.allowed = false; f.gate.control.refusalFault = fault; f.gate.release.resolve();
      assert.equal((await pending).status, "unknown", "an unconfirmed refusal is not a durable denied result");
      f.authority.allowed = true;
      assert.equal((await f.feature.control.dispatch(ref)).status, "unavailable");
      if (action === "reply") {assert.equal((await reply(f)).status, "unavailable");}
      assert.deepEqual(action === "dispatch" ? f.calls.handoffs : f.calls.replies, []);
      const successor = createInteractiveSessionFeature(f.deps);
      assert.equal((await successor.control.recover(ref)).status, "unknown");
      assert.equal((await successor.control.dispatch(ref)).status, "unavailable");
      assert.equal(f.calls.opened, 1, "recovery never reconstructs a provider from the uncertain record");
    });
  }
}

test("unavailable current authorization after the dispatch claim preserves known non-dispatch and fences admission", async context => {
  const f = subject(context, "dispatch", record => record.inputs.some(input => input.status === "dispatching"));
  await admit(f); f.gate.control.armed = true;
  const pending = f.feature.control.dispatch(ref); await f.gate.entered.promise;
  f.authority.unavailable = true; f.gate.release.resolve();
  assert.equal((await pending).status, "unknown"); assert.deepEqual(f.calls.handoffs, []);
  const stored = (await f.store.read(ref))!;
  assert.equal(stored.status, "reconcile_required"); assert.equal(stored.inputs[0]!.delivery, "known_not_sent");
  f.authority.unavailable = false;
  assert.equal((await f.feature.control.dispatch(ref)).status, "unavailable");
});

test("opening revoked after create commit never constructs a provider and preserves original command identity", async context => {
  const f = subject(context, "open", record => record.status === "opening");
  f.gate.control.armed = true; const pending = f.feature.session.open(ref, "open", "config-1", ["mcp"]);
  await f.gate.entered.promise; f.authority.allowed = false; f.gate.release.resolve();
  assert.equal((await pending).status, "denied"); assert.equal(f.calls.opened, 0);
  const stored = (await f.store.read(ref))!;
  assert.equal(stored.status, "closed"); assert.equal(stored.commands[0]!.disposition, "denied");
  assert.deepEqual(f.authorizationBindings.map(binding => binding.keys), [
    ["generation", "projectId", "sessionId", "tenantId"], ["generation", "projectId", "sessionId", "tenantId"],
  ], "reauthorization receives only the scoped reference, not private owner records");
  f.authority.allowed = true;
  assert.equal((await f.feature.session.open(ref, "open", "config-1", ["mcp"])).status, "denied");
  assert.equal((await f.feature.session.open(ref, "open", "changed-config", ["mcp"])).status, "conflict");
  assert.equal(f.calls.opened, 0);
});

test("restore revoked after its generation commit refuses that original attempt without another acquisition", async context => {
  const f = subject(context, "restore", record => record.generation === 2 && record.status === "opening");
  await f.feature.session.open(ref, "open", "config-1", ["mcp"]);
  assert.equal((await f.feature.control.checkpoint(ref)).status, "accepted");
  assert.equal((await f.feature.session.close(ref)).status, "accepted");
  f.gate.control.armed = true; const pending = f.feature.session.restore(ref, "restore", "config-1");
  await f.gate.entered.promise; f.authority.allowed = false; f.gate.release.resolve();
  assert.equal((await pending).status, "denied"); assert.equal(f.calls.opened, 1);
  const stored = (await f.store.read(ref))!;
  assert.equal(stored.generation, 2); assert.equal(stored.status, "closed");
  assert.equal(stored.commands.find(command => command.commandId === "restore")!.disposition, "denied");
  assert.equal(stored.commands.find(command => command.commandId === "open")!.disposition, "accepted");
  assert.deepEqual(f.authorizationBindings.filter(binding => binding.action === "restore").map(binding => binding.generation), [1, 2]);
  f.authority.allowed = true;
  assert.equal((await f.feature.session.restore({...ref, generation: 2}, "restore", "config-1")).status, "denied");
  assert.equal(f.calls.opened, 1);
});

test("revocation during native factory completion denies readiness and retains original cleanup until custody settles", async context => {
  const f = subject(context, "open", () => false);
  const opened = deferred<{driver: typeof f.driver; capabilities: string[]}>(); const openingEntered = deferred<void>();
  const closed = deferred<{logicallyClosed: true; cleanup: "confirmed"}>(); const closingEntered = deferred<void>();
  let readinessCalls = 0; let stopped = false;
  f.driver.checkReadiness = async () => {readinessCalls++; return {ok: true, value: undefined};};
  f.driver.close = () => {f.calls.closes++; closingEntered.resolve(); return closed.promise;};
  f.deps.custody.close = async () => {f.calls.custody++; return {outputDrained: true, resourcesStopped: stopped};};
  const feature = createInteractiveSessionFeature({...f.deps, drivers: {open: async () => {f.calls.opened++; openingEntered.resolve(); return opened.promise;}}});
  context.after(async () => {stopped = true; opened.resolve({driver: f.driver, capabilities: ["mcp"]}); closed.resolve({logicallyClosed: true, cleanup: "confirmed"}); await feature.control.cleanup(ref);});
  let settled = false; const pending = feature.session.open(ref, "open", "config-1", ["mcp"]).then(result => {settled = true; return result;});
  await openingEntered.promise; f.authority.allowed = false; opened.resolve({driver: f.driver, capabilities: ["mcp"]});
  await closingEntered.promise; assert.equal(settled, false); assert.equal(readinessCalls, 0);
  closed.resolve({logicallyClosed: true, cleanup: "confirmed"});
  assert.equal((await pending).status, "unknown", "denied authority does not manufacture native closure");
  assert.equal((await f.store.read(ref))!.status, "reconcile_required");
  assert.equal((await f.store.read(ref))!.commands[0]!.disposition, "denied");
  stopped = true; assert.equal((await feature.control.cleanup(ref)).status, "accepted");
  assert.equal((await pending).status, "unknown", "the original incomplete result remains unchanged");
  assert.equal(f.calls.closes, 1); assert.equal(f.calls.custody, 2); assert.equal(readinessCalls, 0);
});

for (const phase of ["construction", "readiness"] as const) {
  for (const fault of ["throw-before", "throw-after"] as const) {
    test(`${phase} refusal ${fault} retains the original opening result through cleanup and replay`, async context => {
      const f = subject(context, "open", record => record.status === "opening", phase === "readiness");
      let readinessCalls = 0;
      f.driver.checkReadiness = async () => {readinessCalls++; return {ok: true, value: undefined};};
      f.gate.control.armed = phase === "construction";
      const pending = f.feature.session.open(ref, "open", "config-1", ["mcp"]);
      await (phase === "construction" ? f.gate.entered.promise : f.factoryEntered.promise);
      f.authority.allowed = false; f.gate.control.refusalFault = fault;
      f.gate.release.resolve(); f.factoryRelease.resolve();
      assert.equal((await pending).status, "unknown");
      const stored = (await f.store.read(ref))!;
      assert.equal(stored.status, "closed");
      assert.equal(stored.commands[0]!.disposition, fault === "throw-before" ? "unknown" : "denied");
      assert.equal(f.calls.opened, phase === "construction" ? 0 : 1);
      assert.equal(f.calls.closes, phase === "construction" ? 0 : 1); assert.equal(readinessCalls, 0);
      f.authority.allowed = true;
      const successor = createInteractiveSessionFeature(f.deps);
      assert.equal((await successor.session.open(ref, "open", "config-1", ["mcp"])).status, stored.commands[0]!.disposition);
      assert.equal((await successor.session.open(ref, "open", "changed-config", ["mcp"])).status, "conflict");
      assert.equal(f.calls.opened, phase === "construction" ? 0 : 1, "original replay never repeats the factory");
    });
  }
}

for (const fault of ["read", "write"] as const) {
  test(`persistent store ${fault} failure after acquisition still joins original close and custody before returning unknown`, async context => {
    const closeEntered = deferred<void>(); const closeRelease = deferred<void>();
    const custodyEntered = deferred<void>(); const custodyRelease = deferred<void>();
    context.after(() => {closeRelease.resolve(); custodyRelease.resolve();});
    const f = subject(context, "open", () => false, true); let readinessCalls = 0;
    f.driver.checkReadiness = async () => {readinessCalls++; return {ok: true, value: undefined};};
    f.driver.close = async () => {
      f.calls.closes++;
      if (f.calls.closes === 1) {
        closeEntered.resolve(); await closeRelease.promise;
        if (fault === "read") {throw new Error("TEST original close remains uncertain");}
      }
      return {logicallyClosed: true, cleanup: "confirmed"};
    };
    f.deps.custody.close = async () => {f.calls.custody++; custodyEntered.resolve(); await custodyRelease.promise; return {outputDrained: true, resourcesStopped: true};};
    let settled = false;
    const pending = f.feature.session.open(ref, "open", "config-1", ["mcp"]).then(result => {settled = true; return result;});
    await f.factoryEntered.promise; f.authority.allowed = false; f.gate.control.storeFault = fault; f.factoryRelease.resolve();
    await closeEntered.promise;
    const joined = f.feature.control.cleanup(ref); assert.equal(joined, f.feature.control.cleanup(ref));
    assert.equal(settled, false); assert.equal(f.calls.custody, 0); closeRelease.resolve();
    await custodyEntered.promise; assert.equal(settled, false); custodyRelease.resolve();
    assert.equal((await pending).status, "unknown"); assert.equal((await joined).status, "unknown");
    const unconfirmed = (await f.gate.memory.read(ref))!;
    assert.equal(unconfirmed.status, "opening"); assert.equal(unconfirmed.commands[0]!.disposition, "accepted", "no durable refusal or closure is invented");
    assert.equal(f.calls.opened, 1); assert.equal(f.calls.closes, 1); assert.equal(readinessCalls, 0);
    f.gate.control.storeFault = "none"; f.authority.allowed = true;
    assert.equal((await f.feature.control.cleanup(ref)).status, "accepted");
    assert.equal(f.calls.closes, fault === "read" ? 2 : 1, "retained handle retries only an unconfirmed logical close");
    assert.equal(f.calls.custody, 2); assert.equal((await pending).status, "unknown");
    const successor = createInteractiveSessionFeature(f.deps);
    assert.equal((await successor.session.open(ref, "open", "config-1", ["mcp"])).status, "unknown");
    assert.equal((await successor.session.read(ref))!.status, "closed"); assert.equal(f.calls.opened, 1);
  });
}

test("lost final cleanup acknowledgement retains original logical closure without reissuing close", async context => {
  const f = subject(context, "open", () => false, true);
  f.deps.custody.close = async () => {f.calls.custody++; f.gate.control.refusalFault = "throw-after"; return {outputDrained: true, resourcesStopped: true};};
  const pending = f.feature.session.open(ref, "open", "config-1", ["mcp"]);
  await f.factoryEntered.promise; f.authority.allowed = false; f.factoryRelease.resolve();
  assert.equal((await pending).status, "unknown"); assert.equal(f.calls.closes, 1);
  assert.equal((await f.store.read(ref))!.status, "closed");
  assert.equal((await f.feature.control.cleanup(ref)).status, "duplicate");
  assert.equal(f.calls.closes, 1); assert.equal(f.calls.custody, 1);
  f.authority.allowed = true;
  assert.equal((await f.feature.session.open(ref, "open", "config-1", ["mcp"])).status, "denied");
  assert.equal(f.calls.opened, 1);
});

for (const arrival of ["during", "after"] as const) {
  test(`a factory handle arriving ${arrival} earlier custody cleanup requires its own physical custody proof`, async context => {
    const custodyEntered = deferred<void>(); const custodyRelease = deferred<void>(); let stopped = false;
    context.after(() => {stopped = true; custodyRelease.resolve();});
    const f = subject(context, "open", () => false, true); let readinessCalls = 0;
    f.driver.checkReadiness = async () => {readinessCalls++; return {ok: true, value: undefined};};
    f.deps.custody.close = async () => {
      f.calls.custody++;
      if (f.calls.custody === 1) {custodyEntered.resolve(); await custodyRelease.promise;
        return {outputDrained: true, resourcesStopped: true, ownerClosure: {session: ref, logicalClosed: true, grantsClosed: true}};}
      if (f.calls.custody === 2 && arrival === "after") {f.gate.control.storeFault = "write";}
      return {outputDrained: true, resourcesStopped: stopped};
    };
    const opening = f.feature.session.open(ref, "open", "config-1", ["mcp"]); await f.factoryEntered.promise;
    const closing = f.feature.control.cleanup(ref); await custodyEntered.promise;
    if (arrival === "after") {custodyRelease.resolve(); assert.equal((await closing).status, "unknown"); assert.equal((await f.feature.session.read(ref))!.status, "reconcile_required");}
    f.factoryRelease.resolve(); await setImmediate(); // Drain the factory's promise callbacks at the selected custody boundary.
    assert.equal(f.calls.opened, 1);
    if (arrival === "during") {assert.equal(f.calls.closes, 0); custodyRelease.resolve(); assert.equal((await closing).status, "unknown");}
    assert.equal((await opening).status, "unknown", "a prior proof cannot discharge the new handle's incomplete custody");
    assert.equal(f.calls.closes, 1); assert.equal(f.calls.custody, 2, "unknown cleanup is not automatically retried by opening");
    assert.equal(readinessCalls, 0);
    // The after variant commits its closing seal before the injected failure of the final cleanup write.
    assert.equal((await f.gate.memory.read(ref))!.status, arrival === "after" ? "closing" : "reconcile_required", "failed writes preserve only the earlier durable facts");
    f.gate.control.storeFault = "none";
    assert.equal((await f.feature.control.cleanup(ref)).status, "unknown", "an earlier no-handle proof cannot erase retained physical cleanup debt");
    assert.equal((await f.feature.session.read(ref))!.status, "reconcile_required");
    stopped = true; assert.equal((await f.feature.control.cleanup(ref)).status, "accepted");
    assert.equal(f.calls.closes, 1); assert.equal(f.calls.custody, 4); assert.equal((await opening).status, "unknown");
    assert.equal((await f.feature.session.read(ref))!.status, "closed");
    const successor = createInteractiveSessionFeature(f.deps);
    assert.equal((await successor.session.open(ref, "open", "config-1", ["mcp"])).status, "unknown"); assert.equal(f.calls.opened, 1);
  });
}

test("a pending original factory prevents quiescent restore until its late handle has fresh custody", async context => {
  const f = fixture(); const secondEntered = deferred<void>(); const secondRelease = deferred<void>();
  const trace = {opened: [] as number[], readiness: [] as number[], closes: [] as number[], custody: [] as number[], handoffs: [] as number[]};
  const drivers = new Map<number, typeof f.driver>(); let secondStopped = false;
  const feature = createInteractiveSessionFeature({...f.deps, drivers: {open: async config => {
    const generation = config.generation; trace.opened.push(generation);
    const driver: typeof f.driver = {...f.driver, sessionRef: `TEST-original-generation-${generation}`,
      checkReadiness: async () => {trace.readiness.push(generation); return {ok: true, value: undefined};},
      close: async () => {trace.closes.push(generation); return {logicallyClosed: true, cleanup: "confirmed"};},
      submit: async input => {trace.handoffs.push(generation);
        return {ok: true, value: {...input, delivery: "client-consumed", providerAcceptance: "unknown"}};}};
    drivers.set(generation, driver);
    if (generation === 2) {secondEntered.resolve(); await secondRelease.promise;}
    return {driver, capabilities: ["mcp"]};
  }}, custody: {close: async target => {
    trace.custody.push(target.generation);
    if (target.generation === 2 && trace.custody.filter(generation => generation === 2).length > 1 && !secondStopped) {
      return {outputDrained: true, resourcesStopped: false};
    }
    return {outputDrained: true, resourcesStopped: true, ownerClosure: {session: target, logicalClosed: true, grantsClosed: true}};
  }}});
  let original: ReturnType<typeof feature.session.restore> | undefined;
  context.after(async () => {
    secondStopped = true; secondRelease.resolve(); if (original) {await original;}
    const current = await f.store.read(ref); if (current) {await feature.control.cleanup({...ref, generation: current.generation});}
    // Fault controls must also retire their controlled handles if the owner failed the asserted invariant.
    for (const [generation, driver] of drivers) {if (!trace.closes.includes(generation)) {await driver.close();}}
  });
  assert.equal((await feature.session.open(ref, "open", "config-1", ["mcp"])).status, "accepted");
  assert.equal((await feature.control.checkpoint(ref)).status, "accepted");
  assert.equal((await feature.control.cleanup(ref)).status, "accepted");
  const secondRef = {...ref, generation: 2}; const thirdRef = {...ref, generation: 3};
  original = feature.session.restore(ref, "restore-2", "config-1"); await secondEntered.promise;
  const earlyCleanup = await feature.control.cleanup(secondRef);
  const premature = await feature.session.restore(secondRef, "restore-3", "config-1");
  assert.deepEqual(trace.opened, [1, 2], "h1.opening.quiescence");
  assert.equal(earlyCleanup.status, "unknown"); assert.equal(premature.status, "unsupported");
  const pending = (await f.store.read(ref))!;
  assert.equal(pending.generation, 2); assert.equal(pending.status, "reconcile_required");
  assert.equal(pending.commands.find(item => item.commandId === "restore-2")!.disposition, "unknown");
  assert.equal(pending.commands.some(item => item.commandId === "restore-3"), false);
  secondRelease.resolve(); assert.equal((await original).status, "unknown");
  assert.deepEqual(trace.closes, [1, 2]); assert.deepEqual(trace.readiness, [1]); assert.deepEqual(trace.custody, [1, 2, 2]);
  assert.equal((await feature.session.restore(secondRef, "restore-3", "config-1")).status, "unsupported");
  secondStopped = true; assert.equal((await feature.control.cleanup(secondRef)).status, "accepted");
  assert.equal((await feature.session.restore(secondRef, "restore-2", "config-1")).status, "unknown");
  assert.equal((await feature.session.restore(secondRef, "restore-2", "changed-config")).status, "conflict");
  assert.deepEqual(trace.opened, [1, 2]); assert.equal((await original).status, "unknown");
  assert.equal((await feature.session.restore(secondRef, "restore-3", "config-1")).status, "accepted");
  const successor = await f.store.read(ref); const cleanupTrace = {closes: [...trace.closes], custody: [...trace.custody]};
  assert.equal((await feature.control.cleanup(secondRef)).status, "stale");
  assert.equal((await feature.control.cleanup({...thirdRef, tenantId: "foreign"})).status, "denied");
  assert.deepEqual(await f.store.read(ref), successor); assert.deepEqual({closes: trace.closes, custody: trace.custody}, cleanupTrace);
  assert.equal((await feature.session.submit(thirdRef, {commandId: "third-input", inputId: "third-input", content: "TEST useful successor"})).status, "accepted");
  assert.equal((await feature.control.dispatch(thirdRef)).status, "accepted"); assert.deepEqual(trace.handoffs, [3]);
});

test("a factory rejection cannot reuse custody proof begun before its original acquisition settled", async context => {
  const f = fixture(); const entered = deferred<void>(); const custodyEntered = deferred<void>(); const custodyRelease = deferred<void>();
  const acquisition = Promise.withResolvers<{driver: typeof f.driver; capabilities: string[]}>(); let stopped = false;
  const feature = createInteractiveSessionFeature({...f.deps, drivers: {open: () => {f.calls.opened++; entered.resolve(); return acquisition.promise;}},
    custody: {close: async target => {
      f.calls.custody++;
      if (f.calls.custody === 1) {custodyEntered.resolve(); await custodyRelease.promise;
        return {outputDrained: true, resourcesStopped: true, ownerClosure: {session: target, logicalClosed: true, grantsClosed: true}};}
      return {outputDrained: true, resourcesStopped: true,
        ...(stopped ? {ownerClosure: {session: target, logicalClosed: true as const, grantsClosed: true as const}} : {})};
    }}});
  const opening = feature.session.open(ref, "open", "config-1", ["mcp"]);
  context.after(async () => {stopped = true; acquisition.reject(new Error("TEST teardown rejection")); custodyRelease.resolve(); await opening; await feature.control.cleanup(ref);});
  await entered.promise; const closing = feature.control.cleanup(ref); await custodyEntered.promise;
  acquisition.reject(new Error("TEST original factory failure")); await setImmediate(); custodyRelease.resolve();
  assert.equal((await closing).status, "unknown", "h1.opening.settled-custody");
  assert.equal((await opening).status, "unknown"); assert.equal(f.calls.closes, 0); assert.equal(f.calls.custody, 1);
  assert.equal((await f.store.read(ref))!.status, "reconcile_required");
  assert.equal((await feature.control.cleanup(ref)).status, "unknown", "h1.opening.fresh-logical-custody"); assert.equal(f.calls.custody, 2);
  stopped = true; assert.equal((await feature.control.cleanup(ref)).status, "accepted"); assert.equal(f.calls.custody, 3);
  assert.equal((await feature.session.open(ref, "open", "config-1", ["mcp"])).status, "unknown"); assert.equal(f.calls.opened, 1);
});

for (const failure of ["synchronous", "rejected-promise"] as const) {
  test(`a ${failure} factory failure keeps original uncertainty and permits explicit custody recovery`, async context => {
    const f = fixture(); let stopped = false;
    const feature = createInteractiveSessionFeature({...f.deps, drivers: {open: () => {
      f.calls.opened++; const error = new Error(`TEST ${failure} factory failure`);
      if (failure === "synchronous") {throw error;}
      return Promise.reject(error);
    }}, custody: {close: async target => {
      f.calls.custody++;
      return {outputDrained: true, resourcesStopped: stopped,
        ...(stopped ? {ownerClosure: {session: target, logicalClosed: true as const, grantsClosed: true as const}} : {})};
    }}});
    context.after(async () => {stopped = true; await feature.control.cleanup(ref);});
    assert.equal((await feature.session.open(ref, "open", "config-1", ["mcp"])).status, "unknown");
    assert.equal(f.calls.opened, 1); assert.equal(f.calls.closes, 0); assert.equal(f.calls.custody, 1);
    assert.equal((await f.store.read(ref))!.commands[0]!.disposition, "unknown");
    assert.equal((await feature.session.open(ref, "open", "config-1", ["mcp"])).status, "unknown");
    stopped = true; assert.equal((await feature.control.cleanup(ref)).status, "accepted");
    assert.equal((await f.store.read(ref))!.status, "closed");
    assert.equal((await feature.session.open(ref, "open", "config-1", ["mcp"])).status, "unknown");
    assert.equal(f.calls.opened, 1); assert.equal(f.calls.closes, 0); assert.equal(f.calls.custody, 2);
  });
}

test("an already accepted targeted interruption keeps its safety-control obligation after later revocation", async context => {
  const f = subject(context, "interrupt", record => record.controlPending);
  const input = await admit(f); await f.feature.control.dispatch(ref);
  f.gate.control.armed = true; const pending = f.feature.session.interrupt(ref, "interrupt", input.operationId);
  await f.gate.entered.promise; f.authority.allowed = false; f.gate.release.resolve();
  assert.equal((await pending).status, "accepted"); assert.deepEqual(f.calls.interrupts, [input.operationId]);
  assert.equal((await f.store.read(ref))!.inputs[0]!.cancellationRequested, true);
  assert.equal((await f.feature.control.cleanup(ref)).status, "accepted");
});
