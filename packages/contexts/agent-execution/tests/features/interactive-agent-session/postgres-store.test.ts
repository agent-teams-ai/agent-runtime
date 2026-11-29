import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import test from "node:test";
import {Pool} from "pg";
import {createInteractiveSessionFeature, migrateInteractiveSessionStore, verifyInteractiveSessionStore, PostgresInteractiveSessionStore,
  type InteractivePostgresClient, type InteractiveSessionFeature, type InteractiveSessionStore, type StoreWrite} from "../../../dist/composition.js";
import {fixture, open, ref} from "./support.ts";

type ErrorListener = (error: Error) => void;
function observable(operations: Pick<InteractivePostgresClient, "query" | "release">, listeners = new Set<ErrorListener>()) {
  return {...operations, listeners,
    on: (_event: "error", listener: ErrorListener) => {listeners.add(listener);},
    removeListener: (_event: "error", listener: ErrorListener) => {listeners.delete(listener);},
  };
}

async function record() {const f = fixture(); await open(f); const current = (await f.store.read(ref))!; return {...current, status: "opening" as const, revision: 0};}

test("construction does not migrate; migration is explicit and borrows its pool", async () => {
  const calls: string[] = []; let releases = 0;
  const client = observable({query: async config => {calls.push(config.text); return {rows: [], rowCount: 0};}, release: () => {releases++;}});
  const pool = {connect: async () => client}; const store = new PostgresInteractiveSessionStore(pool);
  assert.ok(store);
  assert.equal(calls.length, 0);
  await migrateInteractiveSessionStore(pool);
  assert.match(calls[0]!, /CREATE TABLE IF NOT EXISTS interactive_session_v1/u); assert.equal(releases, 1);
});

test("original acquisition rejection and successful ownership transfer replenish the per-store bound", async () => {
  const pending: ReturnType<typeof Promise.withResolvers<InteractivePostgresClient>>[] = [];
  let available = false; let connects = 0; let releases = 0;
  const store = new PostgresInteractiveSessionStore({connect: () => {
    connects++;
    if (available) {return Promise.resolve(observable({query: async () => ({rows: [], rowCount: 0}), release: () => {releases++;}}));}
    const original = Promise.withResolvers<InteractivePostgresClient>(); pending.push(original); return original.promise;
  }});
  const reads = Array.from({length: 32}, async () => assert.rejects(store.read(ref), /interactive_store_acquisition_failed/u));
  for (const flight of reads) {void flight.catch(() => {});}
  try {
    await Promise.resolve(); assert.equal(connects, 32);
    const refused = assert.rejects(store.read(ref), /interactive_store_acquisition_failed/u);
    reads.push(refused); void refused.catch(() => {});
    await Promise.resolve(); assert.equal(connects, 32, "the refused call must not acquire another client");
    await refused;
    for (const original of pending) {original.reject(new Error("TEST native connection refused"));}
    await Promise.all(reads);
    available = true;
    for (let index = 0; index < 64; index++) {assert.equal(await store.read(ref), undefined);}
    assert.equal(releases, 64, "transferred clients return through the existing owner");
  } finally {
    for (const original of pending) {original.reject(new Error("TEST acquisition cleanup"));}
    await Promise.allSettled(reads);
  }
});

test("late acquisitions release their debit only after confirmed native transfer", async context => {
  context.mock.timers.enable({apis: ["setTimeout"]});
  const pending: ReturnType<typeof Promise.withResolvers<InteractivePostgresClient>>[] = [];
  const store = new PostgresInteractiveSessionStore({connect: () => {
    const original = Promise.withResolvers<InteractivePostgresClient>(); pending.push(original); return original.promise;
  }});
  const reads = Array.from({length: 32}, async () => assert.rejects(store.read(ref), /interactive_store_acquisition_timeout/u));
  for (const flight of reads) {void flight.catch(() => {});}
  const fresh: Promise<unknown>[] = [];
  try {
    await Promise.resolve(); assert.equal(pending.length, 32);
    context.mock.timers.tick(5000); await Promise.all(reads);
    const returned = Promise.withResolvers<void>(); let releases = 0;
    const uncertainListeners = new Set<ErrorListener>();
    const transferredListeners = new Set<ErrorListener>();
    pending.forEach((original, index) => original.resolve(observable({
      query: async () => {throw new Error("TEST expired acquisition issued SQL");},
      release: () => {
        releases++; if (releases === 32) {returned.resolve();}
        if (index === 0) {throw new Error("TEST release outcome unknown");}
        if (index === 1) {for (const listener of transferredListeners) {listener(new Error("TEST socket failed during successful release"));}}
      },
    }, index === 0 ? uncertainListeners : index === 1 ? transferredListeners : new Set<ErrorListener>())));
    await returned.promise;
    assert.equal(uncertainListeners.size, 1, "uncertain transfer retains its existing error guard");
    assert.equal(transferredListeners.size, 0, "successful native transfer precedes health-error reporting");
    for (let index = 0; index < 31; index++) {const flight = store.read(ref); fresh.push(flight); void flight.catch(() => {});}
    await Promise.resolve(); assert.equal(pending.length, 63);
    const refused = assert.rejects(store.read(ref), /interactive_store_acquisition_failed/u);
    fresh.push(refused); void refused.catch(() => {});
    await Promise.resolve(); assert.equal(pending.length, 63, "the unresolved late release still consumes one debit");
    await refused;
    for (const original of pending.slice(32)) {
      original.resolve(observable({query: async () => ({rows: [], rowCount: 0}), release: () => {}}));
    }
    assert.deepEqual(await Promise.all(fresh), Array.from({length: 32}, () => undefined));
  } finally {
    for (const original of pending) {original.reject(new Error("TEST acquisition cleanup"));}
    await Promise.allSettled([...reads, ...fresh]);
    context.mock.timers.reset();
  }
});

test("existing schema missing, weakened or unvalidated CHECK constraints is held before adoption", async () => {
  const columns = ["tenant_id", "project_id", "session_id", "generation", "revision", "state"]
    .map((name, index) => ({name, type: index === 3 || index === 4 ? "bigint" : index === 5 ? "jsonb" : "text", required: true}));
  const healthy = [{expression: "(generation > 0)", definition: "CHECK ((generation > 0))", validated: true}, {expression: "(revision >= 0)", definition: "CHECK ((revision >= 0))", validated: true}];
  const cases = [
    [],
    [healthy[0]!],
    [{...healthy[0]!, expression: "(generation >= 0)"}, healthy[1]!],
    [{...healthy[0]!, validated: false}, healthy[1]!],
    [{...healthy[0]!, definition: "CHECK ((generation > 0)) NOT ENFORCED"}, healthy[1]!],
    [healthy[0]!, healthy[0]!],
    [...healthy, {expression: "(revision < 10)", validated: true}],
  ];
  for (const checks of cases) {
    const calls: string[] = []; let releases = 0;
    const client = observable({query: async config => {
      calls.push(config.text);
      const rows = config.text.includes("FROM pg_attribute") ? columns
        : config.text.includes("contype='p'") ? [{definition: "PRIMARY KEY (tenant_id, project_id, session_id)"}]
        : config.text.includes("contype='c'") ? checks : [];
      return {rows, rowCount: rows.length};
    }, release: () => {releases++;}});
    await assert.rejects(verifyInteractiveSessionStore({connect: async () => client}), /interactive_schema_checks_invalid/u);
    assert.equal(calls.length, 3, "verification is read-only and bounded");
    assert.equal(releases, 1);
  }
});

test("lost COMMIT response returns unknown without readback or retry and discards uncertain connection", async () => {
  const calls: string[] = []; const releases: (boolean | undefined)[] = [];
  const client = observable({query: async config => {
    calls.push(config.text); if (config.text === "COMMIT") {throw new Error("TEST response lost");}
    return {rows: [], rowCount: 1};
  }, release: discard => {releases.push(discard);}});
  const store = new PostgresInteractiveSessionStore({connect: async () => client});
  assert.equal(await store.create(await record()), "unknown");
  assert.equal(calls.filter(sql => sql.startsWith("INSERT")).length, 1);
  assert.equal(calls.at(-1), "COMMIT"); assert.deepEqual(releases, [true]);
});

test("failure before commit rolls back; failed rollback discards the connection and preserves the original failure", async () => {
  const calls: string[] = []; const original = new Error("TEST write failed"); let discarded = false;
  const client = observable({query: async config => {
    calls.push(config.text);
    if (config.text.startsWith("INSERT")) {throw original;}
    if (config.text === "ROLLBACK") {throw new Error("TEST rollback failed");}
    return {rows: [], rowCount: 0};
  }, release: discard => {discarded = discard === true;}});
  const store = new PostgresInteractiveSessionStore({connect: async () => client});
  await assert.rejects(store.create(await record()), error => error === original);
  assert.equal(calls.at(-1), "ROLLBACK"); assert.equal(discarded, true); assert.ok(!calls.includes("COMMIT"));
});

test("CAS rejects a cross-scope record or a resurrection before issuing SQL", async () => {
  let connections = 0;
  const store = new PostgresInteractiveSessionStore({connect: async () => {connections++; throw new Error("must not connect");}});
  const before = await record();
  assert.throws(() => store.compareAndSwap(before, {...before, tenantId: "foreign", revision: 1}));
  assert.throws(() => store.compareAndSwap(before, {...before, generation: 2, revision: 1}));
  assert.equal(connections, 0);
});

test("private denied command disposition round-trips through the real store codec without a schema migration", async () => {
  const previous = await record(); const next = {...previous, revision: 1, status: "closed" as const,
    commands: previous.commands.map(command => ({...command, disposition: "denied" as const}))};
  let encoded = ""; const statements: string[] = [];
  const client = observable({query: async config => {
    statements.push(config.text);
    if (config.text.startsWith("UPDATE")) {encoded = String(config.values?.[3]);}
    if (config.text.startsWith("SELECT")) {
      const state: unknown = JSON.parse(encoded);
      return {rows: [{state, generation: "1", revision: "1"}], rowCount: 1};
    }
    return {rows: [], rowCount: 1};
  }, release: () => {}});
  const store = new PostgresInteractiveSessionStore({connect: async () => client});
  assert.equal(await store.compareAndSwap(previous, next), "written");
  assert.deepEqual(await store.read(ref), next);
  assert.ok(statements.every(statement => !/CREATE|ALTER|DROP/u.test(statement)));
});

for (const missing of ["on", "removeListener"]) {
  test(`missing required checked-out error registration fails closed: ${missing}`, async () => {
    let queries = 0; const releases: (boolean | undefined)[] = [];
    const client = observable({query: async () => {queries++; return {rows: [], rowCount: 0};}, release: discard => {releases.push(discard);}});
    Reflect.deleteProperty(client, missing);
    await assert.rejects(migrateInteractiveSessionStore({connect: async () => client}), /interactive_store_acquisition_failed/u);
    assert.equal(queries, 0); assert.deepEqual(releases, [true]);
  });
}

test("checked-out error after a query rejects safely, discards and removes only its listener", async () => {
  const listeners = new Set<ErrorListener>(); const external = () => {assert.ok(listeners.size > 0);}; listeners.add(external);
  const releases: (boolean | undefined)[] = []; const calls: string[] = [];
  const client = observable({query: async config => {
    calls.push(config.text); for (const listener of listeners) {listener(new Error("TEST checked-out failure"));}
    return {rows: [], rowCount: 0};
  }, release: discard => {assert.equal(listeners.size, 2, "guard owns errors through release"); releases.push(discard);}}, listeners);
  await assert.rejects(new PostgresInteractiveSessionStore({connect: async () => client}).read(ref), /interactive_store_connection_failed/u);
  assert.equal(calls.length, 1); assert.deepEqual(releases, [true]); assert.deepEqual([...listeners], [external]);
});

test("checked-out failure during COMMIT remains unknown without replay and cleans registration", async () => {
  const listeners = new Set<ErrorListener>(); const calls: string[] = []; const releases: (boolean | undefined)[] = [];
  const client = observable({query: async config => {
    calls.push(config.text); if (config.text === "COMMIT") {for (const listener of listeners) {listener(new Error("TEST commit socket lost"));}}
    return {rows: [], rowCount: 1};
  }, release: discard => {releases.push(discard);}}, listeners);
  assert.equal(await new PostgresInteractiveSessionStore({connect: async () => client}).create(await record()), "unknown");
  assert.equal(calls.filter(sql => sql.startsWith("INSERT")).length, 1); assert.equal(calls.at(-1), "COMMIT");
  assert.deepEqual(releases, [true]); assert.equal(listeners.size, 0);
});

for (const phase of ["read", "migration"] as const) {
  test(`socket fault during release fails closed after a successful ${phase} query`, async () => {
    const listeners = new Set<ErrorListener>(); let releases = 0;
    const client = observable({query: async () => ({rows: [], rowCount: 0}), release: () => {
      releases++;
      for (const listener of listeners) {listener(new Error("TEST release socket fault"));}
    }}, listeners);
    const pool = {connect: async () => client};
    const action = phase === "read" ? new PostgresInteractiveSessionStore(pool).read(ref) : migrateInteractiveSessionStore(pool);
    await assert.rejects(action, /interactive_store_connection_failed/u);
    assert.equal(releases, 1, "custody must transfer once");
    assert.equal(listeners.size, 0, "the adapter's listener is removed after transfer");
  });
}

test("release-time socket fault after COMMIT yields unknown and never replays the write", async () => {
  const listeners = new Set<ErrorListener>(); const queries: string[] = []; let releases = 0;
  const client = observable({query: async config => {
    queries.push(config.text); return {rows: [], rowCount: 1};
  }, release: () => {
    releases++;
    for (const listener of listeners) {listener(new Error("TEST late COMMIT socket fault"));}
  }}, listeners);
  const store = new PostgresInteractiveSessionStore({connect: async () => client});
  assert.equal(await store.create(await record()), "unknown");
  assert.equal(queries.filter(sql => sql.startsWith("INSERT")).length, 1);
  assert.equal(queries.filter(sql => sql === "COMMIT").length, 1);
  assert.equal(releases, 1); assert.equal(listeners.size, 0);
});

test("throwing release after COMMIT preserves unknown and the error guard", async () => {
  const listeners = new Set<ErrorListener>(); const queries: string[] = []; let releases = 0;
  const client = observable({query: async config => {
    queries.push(config.text); return {rows: [], rowCount: 1};
  }, release: () => {releases++; throw new Error("TEST ownership transfer unproved");}}, listeners);
  const store = new PostgresInteractiveSessionStore({connect: async () => client});
  assert.equal(await store.create(await record()), "unknown");
  assert.equal(queries.filter(sql => sql === "COMMIT").length, 1);
  assert.equal(releases, 1); assert.equal(listeners.size, 1, "guard stays when transfer is unproved");
});

test("failed write preserves its original error when release also throws before COMMIT", async () => {
  const original = new Error("TEST insert rejected");
  const listeners = new Set<ErrorListener>(); const queries: string[] = [];
  const client = observable({query: async config => {
    queries.push(config.text);
    if (config.text.startsWith("INSERT")) {throw original;}
    return {rows: [], rowCount: 1};
  }, release: () => {throw new Error("TEST release failed");}}, listeners);
  const store = new PostgresInteractiveSessionStore({connect: async () => client});
  await assert.rejects(store.create(await record()), error => error === original);
  assert.equal(queries.filter(sql => sql === "ROLLBACK").length, 1);
  assert.equal(queries.filter(sql => sql === "COMMIT").length, 0);
  assert.equal(listeners.size, 1, "guard stays when transfer is unproved");
});

test("a throwing release does not remove the guard before client custody is transferred", async () => {
  const listeners = new Set<ErrorListener>();
  const client = observable({query: async () => ({rows: [], rowCount: 0}), release: () => {throw new Error("TEST release failed");}}, listeners);
  await assert.rejects(migrateInteractiveSessionStore({connect: async () => client}), /TEST release failed/u);
  assert.equal(listeners.size, 1); assert.doesNotThrow(() => {for (const listener of listeners) {listener(new Error("TEST late failure"));}});
});

async function verifyNativeAcquisitionBound(observer: Pool, databaseUrl: string, schema: string): Promise<void> {
  // No native acquisition timer may remove the original waiters before the
  // adapter's five-second observer deadline is exercised.
  const pool = new Pool({connectionString: databaseUrl, max: 1, connectionTimeoutMillis: 0, options: `-c search_path=${schema}`});
  const originals: Promise<unknown>[] = []; const reads: Promise<void>[] = []; const failures: unknown[] = [];
  const queued = Promise.withResolvers<void>(); const returned = Promise.withResolvers<void>();
  let releaseBlocker: (() => void) | undefined;
  let connects = 0; let releases = 0; let queries = 0;
  const store = new PostgresInteractiveSessionStore({connect: async (): Promise<InteractivePostgresClient> => {
    connects++;
    const original = pool.connect(); originals.push(original);
    if (connects === 32) {queued.resolve();}
    const physical = await original;
    return {
      query: async config => {queries++; return physical.query(config);},
      release: discard => {physical.release(discard); releases++; if (releases === 32) {returned.resolve();}},
      on: (event, listener) => {physical.on(event, listener);},
      removeListener: (event, listener) => {physical.removeListener(event, listener);},
    };
  }});
  try {
    const before = await new PostgresInteractiveSessionStore(observer).read(ref); assert.ok(before);
    const rowsBefore = await observer.query("SELECT tenant_id, project_id, session_id, state FROM interactive_session_v1 ORDER BY tenant_id, project_id, session_id");
    const blocker = await pool.connect(); releaseBlocker = () => {blocker.release();};
    for (let index = 0; index < 32; index++) {
      const flight = assert.rejects(store.read(ref), /interactive_store_acquisition_timeout/u);
      reads.push(flight); void flight.catch(() => {});
    }
    await Promise.race([queued.promise, Promise.all(reads)]);
    assert.equal(connects, 32); assert.equal(pool.waitingCount, 32);
    const refusedRead = assert.rejects(store.read(ref), /interactive_store_acquisition_failed/u);
    reads.push(refusedRead); void refusedRead.catch(() => {});
    await Promise.resolve();
    assert.equal(connects, 32, "interactive.pg.acquisition-limit");
    await refusedRead;
    assert.equal(queries, 0);
    await Promise.all(reads);
    assert.equal(pool.waitingCount, 32, "native requests survive observer timeout");
    const refusedWrite = assert.rejects(store.compareAndSwap(before, {...before, revision: before.revision + 1}), /interactive_store_acquisition_failed/u);
    reads.push(refusedWrite); void refusedWrite.catch(() => {});
    await Promise.resolve();
    assert.equal(connects, 32, "interactive.pg.acquisition-timeout-retains-debit");
    await refusedWrite; assert.equal(queries, 0, "refused write issues no SQL");
    const release = releaseBlocker; releaseBlocker = undefined; release();
    await returned.promise;
    assert.equal(pool.waitingCount, 0); assert.equal(releases, 32);
    assert.equal(queries, 0, "late clients are returned without executing expired reads");
    assert.deepEqual(await store.read(ref), before, "fresh read works after actual late-client return");
    assert.equal(connects, 33); assert.equal(releases, 33); assert.equal(queries, 1);
    const rowsAfter = await observer.query("SELECT tenant_id, project_id, session_id, state FROM interactive_session_v1 ORDER BY tenant_id, project_id, session_id");
    assert.deepEqual(rowsAfter.rows, rowsBefore.rows, "saturation and refused mutation preserve every original row");
  } catch (error) {failures.push(error);}
  finally {
    const release = releaseBlocker; releaseBlocker = undefined;
    try {release?.();} catch (error) {failures.push(error);}
    for (const result of await Promise.allSettled([...reads, ...originals])) {
      if (result.status === "rejected" && !failures.includes(result.reason)) {failures.push(result.reason);}
    }
    try {await pool.end();} catch (error) {failures.push(error);}
  }
  if (failures.length === 1) {throw failures[0];}
  if (failures.length > 1) {throw new AggregateError(failures, "TEST native acquisition capacity and cleanup failed");}
}

// Actual PostgreSQL admission and receipts; the driver and custody remain controlled TEST fixtures.
async function verifyNativeCommandCapacity(pool: Pool): Promise<void> {
  const capacityRef = {...ref, sessionId: "session-TEST-capacity"};
  const leftNative = new PostgresInteractiveSessionStore(pool); const rightNative = new PostgresInteractiveSessionStore(pool);
  const gate = Promise.withResolvers<void>(); const firstReads = new Set<string>();
  const reads: {side: string; generation: number; revision: number}[] = [];
  const writes: {side: string; revision: number; result: StoreWrite}[] = [];
  let armed = false; let basis = -1; let timedOut = false;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const racingStore = (native: PostgresInteractiveSessionStore, side: string): InteractiveSessionStore => ({
    create: record => native.create(record),
    read: async target => {
      const current = await native.read(target); // The actual query and original client.release have both completed.
      if (armed && current) {
        reads.push({side, generation: current.generation, revision: current.revision});
        if (current.revision === basis && !firstReads.has(side)) {
          firstReads.add(side); if (firstReads.size === 2) {gate.resolve();}
          await gate.promise;
          if (timedOut) {throw new Error("TEST PostgreSQL read coordination timed out");}
        }
      }
      return current;
    },
    compareAndSwap: async (previous, next) => {
      const result = await native.compareAndSwap(previous, next);
      if (armed) {writes.push({side, revision: previous.revision, result});}
      return result;
    },
  });
  const f = fixture(racingStore(leftNative, "left"));
  const deps = {...f.deps, limits: {...f.deps.limits, queuedInputs: 8, commands: 5}};
  const primary = createInteractiveSessionFeature(deps);
  const secondary = createInteractiveSessionFeature({...deps, store: racingStore(rightNative, "right"), newOperationId: () => "other-operation:C"});
  let reconnected: InteractiveSessionFeature | undefined;
  const flights: ReturnType<InteractiveSessionFeature["session"]["submit"]>[] = [];
  const failures: unknown[] = [];
  const input = (id: string) => ({commandId: `command:${id}`, inputId: `input:${id}`, content: `TEST native capacity ${id}`});
  try {
    assert.equal((await primary.session.open(capacityRef, "open", "config-1", ["mcp"])).status, "accepted");
    assert.equal((await primary.session.submit(capacityRef, input("A"))).status, "accepted");
    const before = await leftNative.read(capacityRef); assert.ok(before); basis = before.revision;
    armed = true;
    timeout = setTimeout(() => {timedOut = true; gate.resolve();}, 10_000);
    flights.push(primary.session.submit(capacityRef, input("B")), secondary.session.submit(capacityRef, input("C")));
    const [left, right] = await Promise.all(flights); assert.ok(left); assert.ok(right);
    clearTimeout(timeout); armed = false;
    assert.equal(timedOut, false, "native read coordination must complete, not qualify by timeout");
    assert.deepEqual(reads.slice(0, 2).map(read => [read.generation, read.revision]), [[1, basis], [1, basis]]);
    assert.equal(firstReads.size, 2, "both public owners read the same real revision before either CAS");
    const conflict = writes.find(write => write.result === "conflict"); assert.ok(conflict, "one actual PostgreSQL CAS must conflict");
    assert.equal(conflict.revision, basis);
    assert.ok(reads.some(read => read.side === conflict.side && read.revision > basis), "the actual CAS loser rereads the committed winner");
    assert.deepEqual([left.status, right.status].toSorted(), ["accepted", "backpressure"], "interactive.pg.capacity-reservation");
    assert.deepEqual(writes.map(write => write.result).toSorted(), ["conflict", "written"]);
    const current = await leftNative.read(capacityRef); assert.ok(current);
    assert.equal(current.inputs.length, 2); assert.equal(current.commands.length, 3);
    const winner = left.status === "accepted" ? {result: left, input: input("B")} : {result: right, input: input("C")};
    assert.ok(winner.result.receipt);
    for (const queued of current.inputs) {
      assert.equal((await primary.session.interrupt(capacityRef, `cancel:${queued.inputId}`, queued.operationId)).status, "accepted");
    }
    const full = await leftNative.read(capacityRef); assert.ok(full);
    assert.deepEqual(full.commands.map(command => command.commandId), ["open", "command:A", winner.input.commandId, "cancel:input:A", `cancel:${winner.input.inputId}`]);
    assert.deepEqual(full.inputs.map(queued => queued.status), ["cancelled", "cancelled"]);
    const fresh = new PostgresInteractiveSessionStore(pool);
    assert.deepEqual(await fresh.read(capacityRef), full, "a fresh real store sees the original full journal");
    reconnected = createInteractiveSessionFeature({...deps, store: fresh});
    const replay = await reconnected.session.submit(capacityRef, winner.input);
    assert.equal(replay.status, "duplicate"); assert.deepEqual(replay.receipt, winner.result.receipt);
    assert.equal((await reconnected.session.submit(capacityRef, {...winner.input, content: "changed meaning"})).status, "conflict");
    for (const queued of current.inputs) {
      assert.equal((await reconnected.session.interrupt(capacityRef, `cancel:${queued.inputId}`, queued.operationId)).status, "duplicate");
      assert.equal((await reconnected.session.interrupt(capacityRef, `cancel:${queued.inputId}`, "different-operation")).status, "conflict");
    }
    assert.deepEqual(await fresh.read(capacityRef), full, "replay and conflict do not append or replace original receipts");
    assert.equal(f.calls.opened, 1); assert.deepEqual(f.calls.handoffs, []); assert.deepEqual(f.calls.interrupts, []);
  } catch (error) {failures.push(error);}
  finally {
    armed = false; clearTimeout(timeout); gate.resolve();
    for (const settled of await Promise.allSettled(flights)) {
      if (settled.status === "rejected" && !failures.includes(settled.reason)) {failures.push(settled.reason);}
    }
    // The feature that owns the original driver closes before admission-only/reconnected owners.
    for (const feature of [primary, secondary, reconnected]) {
      if (!feature) {continue;}
      try {assert.ok(["accepted", "duplicate"].includes((await feature.control.cleanup(capacityRef)).status), "native capacity cleanup remains incomplete");}
      catch (error) {failures.push(error);}
    }
  }
  if (failures.length === 1) {throw failures[0];}
  if (failures.length > 1) {throw new AggregateError(failures, "TEST native command capacity and cleanup failed");}
}

test("CI disposable PostgreSQL checks actual interactive session constraints", {
  skip: process.env.POSTGRES_DURABILITY_URL === undefined,
}, async () => {
  // The existing isolated PostgreSQL qualification runner passes only an explicit
  // disposable target URL into its child; never use ambient or a user database.
  const databaseUrl = process.env.POSTGRES_DURABILITY_URL;
  assert.ok(databaseUrl);
  const target = new URL(databaseUrl);
  assert.equal(target.protocol, "postgresql:");
  assert.equal(target.hostname, "127.0.0.1");
  assert.equal(target.port, "5432");
  assert.equal(target.pathname, "/contained_turn_test");

  const admin = new Pool({connectionString: databaseUrl});
  const schema = `test_interactive_schema_${randomUUID().replaceAll("-", "")}`;
  let created = false;
  try {
    const observed = await admin.query("SELECT current_database() AS name");
    assert.equal(observed.rows[0]?.name, "contained_turn_test");
    await admin.query(`CREATE SCHEMA ${schema}`);
    created = true;
    const pool = new Pool({connectionString: databaseUrl, options: `-c search_path=${schema}`});
    try {
      await assert.rejects(verifyInteractiveSessionStore(pool), /interactive_schema_columns_invalid/u);
      await migrateInteractiveSessionStore(pool);
      await verifyInteractiveSessionStore(pool);
      await pool.query("ALTER TABLE interactive_session_v1 DROP CONSTRAINT interactive_session_v1_generation_check");
      await assert.rejects(verifyInteractiveSessionStore(pool), /interactive_schema_checks_invalid/u);
      await pool.query("ALTER TABLE interactive_session_v1 ADD CONSTRAINT interactive_session_v1_generation_check CHECK (generation >= 0)");
      await assert.rejects(verifyInteractiveSessionStore(pool), /interactive_schema_checks_invalid/u);
      await pool.query("ALTER TABLE interactive_session_v1 DROP CONSTRAINT interactive_session_v1_generation_check");
      await pool.query("ALTER TABLE interactive_session_v1 ADD CONSTRAINT interactive_session_v1_generation_check CHECK (generation > 0)");
      await pool.query("ALTER TABLE interactive_session_v1 DROP CONSTRAINT interactive_session_v1_revision_check");
      await pool.query("ALTER TABLE interactive_session_v1 ADD CONSTRAINT interactive_session_v1_revision_check CHECK (revision >= 0) NOT VALID");
      await assert.rejects(verifyInteractiveSessionStore(pool), /interactive_schema_checks_invalid/u);
      await pool.query("ALTER TABLE interactive_session_v1 VALIDATE CONSTRAINT interactive_session_v1_revision_check");
      await verifyInteractiveSessionStore(pool);
      await pool.query("ALTER TABLE interactive_session_v1 DROP CONSTRAINT interactive_session_v1_generation_check");
      await pool.query("ALTER TABLE interactive_session_v1 ADD CONSTRAINT interactive_session_v1_generation_check CHECK (generation > 0) NOT ENFORCED");
      await assert.rejects(verifyInteractiveSessionStore(pool), /interactive_schema_checks_invalid/u);
      await pool.query("ALTER TABLE interactive_session_v1 DROP CONSTRAINT interactive_session_v1_generation_check");
      await pool.query("ALTER TABLE interactive_session_v1 ADD CONSTRAINT interactive_session_v1_generation_check CHECK (generation > 0)");
      await verifyInteractiveSessionStore(pool);

      // Run the ambiguous-ack oracle against the actual disposable PostgreSQL
      // transaction. The wrapper drops only the response *after* COMMIT has
      // completed on the server; it never retries or creates another writer.
      const candidate = await record();
      let inserts = 0; let commits = 0; let releases = 0;
      const lostCommitAckPool = {connect: async (): Promise<InteractivePostgresClient> => {
        const physical = await pool.connect();
        return {
          query: async config => {
            if (config.text.startsWith("INSERT")) {inserts++;}
            const result = await physical.query(config);
            if (config.text === "COMMIT") {
              commits++;
              throw new Error("TEST acknowledged PostgreSQL COMMIT but lost client response");
            }
            return result;
          },
          release: discard => {releases++; physical.release(discard);},
          on: (event, listener) => {physical.on(event, listener);},
          removeListener: (event, listener) => {physical.removeListener(event, listener);},
        };
      }};
      assert.equal(await new PostgresInteractiveSessionStore(lostCommitAckPool).create(candidate), "unknown");
      assert.equal(inserts, 1, "one physical insertion, no replay on ambiguous receipt");
      assert.equal(commits, 1, "exactly one durable COMMIT");
      assert.equal(releases, 1, "one owned connection release");
      const physicalCount = await pool.query("SELECT COUNT(*)::int AS total FROM interactive_session_v1");
      assert.equal(physicalCount.rows[0]?.total, 1, "the unknown receipt may hide a durable side effect");
      const recovered = await new PostgresInteractiveSessionStore(pool).read(ref);
      assert.equal(recovered?.sessionId, candidate.sessionId, "fresh physical read sees the original owner state");
      assert.equal(recovered?.generation, candidate.generation);
      assert.equal(recovered?.revision, candidate.revision);
      await verifyNativeCommandCapacity(pool);
      await verifyNativeAcquisitionBound(pool, databaseUrl, schema);
    } finally {await pool.end();}
  } finally {
    try {if (created) {await admin.query(`DROP SCHEMA ${schema} CASCADE`);}}
    finally {await admin.end();}
  }
});
