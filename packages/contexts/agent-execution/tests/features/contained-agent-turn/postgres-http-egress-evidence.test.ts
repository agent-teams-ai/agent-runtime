import assert from "node:assert/strict";
import {createHash, randomBytes} from "node:crypto";
import {fork} from "node:child_process";
import {test} from "node:test";
import type {Pool} from "pg";
import {PostgresHttpEgressEvidence, initializePostgresHttpEgressEvidence} from "../../../dist/features/contained-agent-turn/adapters/outbound/host-custody/egress/postgres-http-egress-evidence.js";
import {HTTP_EVIDENCE_FENCE} from "../../../dist/features/contained-agent-turn/adapters/outbound/host-custody/egress/postgres-http-egress-evidence-transactions.js";
import {initialHttpEgressState} from "../../../dist/features/contained-agent-turn/adapters/outbound/host-custody/egress/http-egress-settlement.js";
import {createStrictHttpEgressBroker} from "../../../dist/features/contained-agent-turn/adapters/outbound/host-custody/egress/strict-http-egress-broker.js";
import {openAuthenticatedHostHttpEgressSession} from "../../../dist/features/contained-agent-turn/adapters/outbound/host-custody/egress/host-http-egress-session.js";
import {NodeHttpEgressBoundaryIds} from "../../../dist/features/contained-agent-turn/adapters/outbound/host-custody/egress/node-http-egress-boundary-ids.js";
import {NodeHttpEgressTrustedResolver} from "../../../dist/features/contained-agent-turn/adapters/outbound/host-custody/egress/node-http-egress-trusted-resolver.js";
import {chunks, createEgressFixture} from "./http-egress-test-fixture.ts";
import {proveDisposablePostgresAdmissionSpike} from "./host-http-admission-postgres-spike.ts";
import type {DispatchClaimResearchClaim} from "./dispatch-claim-cross-boot-research-worker.ts";
import {applyContainedTurnPostgresSchema} from "../../../dist/features/contained-agent-turn/adapters/outbound/postgres/contained-turn-postgres-schema.js";
import {preparePostgresClaim} from "./support/postgres-committed-dispatch-fixture.ts";

const canonical = (value: unknown) => JSON.stringify(Object.fromEntries(Object.entries(value as object).toSorted(
  ([left], [right]) => left < right ? -1 : left > right ? 1 : 0)));

const scope = {tenantId: "tenant-1", projectId: "project-1", deploymentId: "deployment-1"};
const receipt = () => ({schema: "agent-runtime.host-http-egress-receipt/v1" as const,
  operationId: "operation-1", attemptId: "attempt-1", requestId: "request-1", ...initialHttpEgressState()});
const fakePool = () => {
  const rows = new Map<string, unknown>();
  const calls: string[] = []; const releases: boolean[] = [];
  let loseCommit = false; let failRead = false; let unique = true; let format = HTTP_EVIDENCE_FENCE;
  const pool = {connect: async () => ({query: async (sql: string, values: unknown[] = []) => {
    calls.push(sql);
    if (sql.includes("FROM pg_index")) {return {rows: unique ? [{"?column?": 1}] : []};}
    if (sql.includes("SELECT version")) {return {rows: [{version: 1, format}]};}
    const key = JSON.stringify(values.slice(0, 6));
    if (sql.includes("INSERT INTO host_http_egress.receipt") && !rows.has(key)) {rows.set(key, values[6] as string);}
    if (sql.includes("SELECT canonical_receipt")) {
      if (failRead) {throw new Error("read unavailable");}
      return {rows: rows.has(key) ? [{canonical_receipt: rows.get(key)}] : []};
    }
    if (sql === "COMMIT" && loseCommit) {loseCommit = false; throw new Error("ack lost after commit");}
    return {rows: []};
  }, release: (destroy: boolean) => releases.push(destroy)})} as unknown as Pool;
  return {pool, rows, calls, releases, loseCommit: () => {loseCommit = true;},
    failRead: () => {failRead = true;}, missingUniqueness: () => {unique = false;}, wrongFence: () => {format = "other";}};
};

test("initialization rejects missing usable uniqueness without repair", async () => {
  const fake = fakePool();
  await initializePostgresHttpEgressEvidence(fake.pool);
  fake.missingUniqueness(); fake.calls.length = 0;
  // Model an existing schema so initialization must only inspect it.
  const pool = {connect: async () => {
    const client = await fake.pool.connect();
    return {release: (destroy: boolean) => client.release(destroy), query: (sql: string, values?: unknown[]) =>
      sql.includes("FROM pg_namespace") ? Promise.resolve({rows: [{exists: 1}]}) : client.query(sql, values)};
  }} as unknown as Pool;
  await assert.rejects(initializePostgresHttpEgressEvidence(pool), /receipt_key uniqueness mismatch/);
  assert.equal(fake.calls.some(sql => /CREATE|ALTER|INSERT|UPDATE|DELETE/.test(sql)), false);
});

test("constructor is inert, snapshots scope, and digest hashes concatenated bytes without framing", async () => {
  const fake = fakePool(); const mutable = {...scope}; const owner = new PostgresHttpEgressEvidence(fake.pool, mutable);
  mutable.tenantId = "changed";
  assert.equal(fake.calls.length, 0);
  const parts = [new Uint8Array([0, 255]), new Uint8Array([128, 10])];
  assert.equal(owner.digest(parts), `sha256:${createHash("sha256").update(Buffer.concat(parts)).digest("hex")}`);
  assert.equal(owner.digest([]), `sha256:${createHash("sha256").digest("hex")}`);
  assert.equal(await owner.record(receipt()), "recorded");
  assert.equal(JSON.parse([...fake.rows.keys()][0]!)[0], scope.tenantId);
});

test("complete canonical replay ignores field order and conflicts on changed evidence", async () => {
  const fake = fakePool(); const owner = new PostgresHttpEgressEvidence(fake.pool, scope); const original = receipt();
  assert.equal(await owner.record(original), "recorded");
  assert.equal(await owner.record(Object.fromEntries(Object.entries(original).toReversed()) as typeof original), "recorded");
  for (const change of [{anomalyCode: "evidence_ack_lost"}, {inboundRequestBytes: 1}, {requestDigest: "another-digest"},
    {outboundResponseWriteUncertain: true}, {upstreamClosure: "unknown"}]) {
    assert.equal(await owner.record({...original, ...change} as typeof original), "conflict");
  }
  assert.equal(fake.rows.size, 1);
  const inserts = fake.calls.filter(sql => sql.includes("INSERT INTO host_http_egress.receipt"));
  assert.ok(inserts.length > 0);
  for (const sql of inserts) {assert.match(sql, /ON CONFLICT \(receipt_key\) DO NOTHING/);}
});

test("invalid retained winners remain unchanged and cannot establish a conflict", async t => {
  const original = receipt(); const valid = canonical(original);
  const cases: [string, unknown][] = [
    ["null", null], ["undefined", undefined], ["number", 42], ["object", original],
    ["empty", ""], ["malformed", "{invalid}"], ["truncated", valid.slice(0, -1)],
    ["JSON null", "null"], ["array", "[]"],
    ["invalid field", canonical({...original, attemptCount: 2})],
    ["missing field", valid.replace(/"attemptCount":0,/, "")],
    ["extra field", canonical({...original, extra: "synthetic"})],
    ["wrong operation", canonical({...original, operationId: "other-operation"})],
    ["wrong attempt", canonical({...original, attemptId: "other-attempt"})],
    ["wrong request", canonical({...original, requestId: "other-request"})],
    ["whitespace", ` ${valid}`], ["field order", JSON.stringify(original)],
    ["duplicate field", valid.replace("{", '{"attemptCount":0,')],
    ["oversized ASCII", " ".repeat(32_769) + valid],
    ["oversized UTF8", JSON.stringify({...original, requestDigest: "é".repeat(16_384)})],
  ];
  assert.ok((cases.at(-1)![1] as string).length < 32_768);
  assert.ok(Buffer.byteLength(cases.at(-1)![1] as string, "utf8") > 32_768);
  for (const [name, retained] of cases) {
    await t.test(name, async () => {
      const fake = fakePool(); const owner = new PostgresHttpEgressEvidence(fake.pool, scope);
      const key = JSON.stringify([...Object.values(scope), original.operationId, original.attemptId, original.requestId]);
      fake.rows.set(key, retained);
      assert.equal(await owner.record(original), "unknown");
      assert.equal(await owner.record({...original, inboundRequestBytes: 1}), "unknown");
      assert.equal(fake.rows.size, 1); assert.strictEqual(fake.rows.get(key), retained);
      assert.equal(fake.calls.filter(sql => sql.includes("INSERT INTO host_http_egress.receipt")).length, 2);
      assert.equal(fake.calls.some(sql => /UPDATE|DELETE/.test(sql)), false);
      assert.ok(fake.calls.filter(sql => sql.includes("INSERT INTO host_http_egress.receipt"))
        .every(sql => sql.includes("ON CONFLICT (receipt_key) DO NOTHING")));
    });
  }
});

test("rejects accessors, proxies, unknown fields, raw payload and unsafe values before I/O", async () => {
  const fake = fakePool(); const owner = new PostgresHttpEgressEvidence(fake.pool, scope);
  let touched = false;
  const accessor = Object.defineProperty(receipt(), "requestDigest", {get: () => {touched = true; return "secret";}});
  const proxy = new Proxy(receipt(), {ownKeys: () => {touched = true; throw new Error("trap");}});
  const revoked = Proxy.revocable(receipt(), {}); revoked.revoke();
  for (const invalid of [accessor, proxy, revoked.proxy, {...receipt(), body: "secret"},
    {...receipt(), [Symbol("raw")]: "secret"}, {...receipt(), operationId: "bad\nidentity"},
    {...receipt(), requestDigest: "x".repeat(513)}, {...receipt(), requestDigest: "\ud800"},
    {...receipt(), selectedPeer: "https://user:password@example.org/body"},
    {...receipt(), inboundRequestBytes: NaN}, {...receipt(), upstreamRequestBytes: -1},
    {...receipt(), attemptCount: 2}, {...receipt(), anomalyCode: "unknown"}, {...receipt(), schema: "v2"}]) {
    await assert.rejects(owner.record(invalid as typeof accessor), TypeError);
  }
  assert.equal(touched, false); assert.equal(fake.calls.length, 0);
  assert.throws(() => new PostgresHttpEgressEvidence(fake.pool, {...scope, tenantId: ""}), TypeError);
});

test("ambiguous commit preserves original; replay is storage-only and read/fence uncertainty fails closed", async () => {
  const fake = fakePool(); const owner = new PostgresHttpEgressEvidence(fake.pool, scope);
  fake.loseCommit(); assert.equal(await owner.record(receipt()), "unknown");
  const saved = [...fake.rows.values()][0];
  assert.equal(fake.releases.at(-1), true);
  assert.equal(await owner.record(receipt()), "recorded");
  assert.equal(await owner.record({...receipt(), anomalyCode: "evidence_ack_lost"}), "conflict");
  assert.equal([...fake.rows.values()][0], saved);
  fake.failRead(); assert.equal(await owner.record(receipt()), "unknown");
  const fenced = fakePool(); fenced.wrongFence();
  assert.equal(await new PostgresHttpEgressEvidence(fenced.pool, scope).record(receipt()), "unknown");
  assert.equal(fenced.rows.size, 0);
});

test("broker acknowledgement loss does not rewrite original or retry provider", async () => {
  const fixture = createEgressFixture(); const fake = fakePool();
  const owner = new PostgresHttpEgressEvidence(fake.pool, scope); fake.loseCommit();
  const result = await createStrictHttpEgressBroker({...fixture.ports, evidence: owner}).execute(fixture.operation);
  assert.equal(result.anomalyCode, "evidence_ack_lost");
  assert.equal(result.outcome, "reconcile_required");
  assert.equal(fixture.observations.dispatches, 1);
  const original = JSON.parse([...fake.rows.values()][0] as string);
  assert.equal(original.anomalyCode, "none");
  assert.equal(await owner.record(original), "recorded");
  assert.equal(await owner.record(result), "conflict");
  assert.equal(fixture.observations.dispatches, 1);
});

// S2.0/M08 intentionally RED qualification oracle: an independent Host boot
// with a freshly minted valid bearer must not re-dispatch the UNKNOWN intent.
// The production cross-process admission owner is not wired in this fixture.
// Keep this test on a separate Draft stack until a real durable owner exists.
type CrossBootReport = Readonly<{
  ok: boolean; pid?: number; originalKind?: string; dispatches?: number;
  outcome?: string; materializationInputs?: number; credentialRenders?: number;
  retainedSame?: boolean; replayReceiptKind?: string;
}>;

// Each replay uses a separate OS process, boot identity and PostgreSQL Pool.
// Changing either a request handle or an attempt identity cannot escape a
// captured UNKNOWN operation and acquire fresh Provider Access or dispatch.
const launchCrossBoot = async (databaseUrl: string, originalAttemptId: string, originalRequestId: string,
  variant: Readonly<{attemptId: string; requestId: string}>): Promise<CrossBootReport> => {
  const worker = fork(new URL("./host-http-cross-boot-worker.ts", import.meta.url), [],
    {execArgv: [], stdio: ["ignore", "ignore", "ignore", "ipc"]});
  return await new Promise<CrossBootReport>((resolve, reject) => {
    let message: CrossBootReport | undefined;
    const timeout = setTimeout(() => {worker.kill(); reject(new Error("cross-boot replay worker timed out"));}, 20_000);
    worker.once("message", (reply: CrossBootReport) => {message = reply;});
    worker.once("error", error => {clearTimeout(timeout); reject(error);});
    worker.once("exit", (code, signal) => {
      clearTimeout(timeout);
      if (code !== 0 || message === undefined) {
        reject(new Error("cross-boot worker exited " + String(code ?? signal) + " without evidence"));
      } else {resolve(message);}
    });
    worker.send({databaseUrl, originalAttemptId, originalRequestId,
      attemptId: variant.attemptId, requestId: variant.requestId}, error => {
      if (error) {clearTimeout(timeout); worker.kill(); reject(error);}
    });
  });
};

const requireCrossBootUnknownNoReplay = async (databaseUrl: string, originalAttemptId: string,
  originalRequestId: string): Promise<void> => {
  const observed: Array<Readonly<{
    variant: string; duplicateDispatches?: number | undefined; duplicateMaterializations?: number | undefined;
    duplicateCredentialRenders?: number | undefined; completedAgain: boolean; replayReceiptKind?: string | undefined;
  }>> = [];
  // Race three independent Host boots against the same retained UNKNOWN
  // operation; changing a request handle OR attempt must not bypass admission.
  const variants = [
    {name: "same-request", attemptId: originalAttemptId, requestId: originalRequestId},
    {name: "changed-request", attemptId: originalAttemptId,
      requestId: originalRequestId + "-new-host-handle"},
    {name: "changed-attempt", attemptId: originalAttemptId + "-new-host-attempt",
      requestId: originalRequestId},
  ] as const;
  // Wait for all OS processes even if one fails: a sibling's effects
  // must remain visible in diagnostics, never hidden by fail-fast Promise.all.
  const settled = await Promise.allSettled(variants.map(variant =>
    launchCrossBoot(databaseUrl, originalAttemptId, originalRequestId, variant)));
  const reports = settled.map(result => result.status === "fulfilled" ? result.value : undefined);
  const failures = settled.flatMap((result, index) =>
    result.status === "rejected" ? [variants[index]!.name + ": " + String(result.reason)]
      : result.value.ok ? [] : [variants[index]!.name + ": no worker evidence"]);
  assert.deepEqual(failures, [],
    "all replay worker outcomes: " + JSON.stringify(reports.map((report, index) =>
      ({variant: variants[index]!.name, report}))));
  assert.equal(new Set(reports.map(report => report?.pid)).size, variants.length,
    "simultaneous replay attempts must use distinct Host OS processes");
  for (const [index, variant] of variants.entries()) {
    const result = reports[index]!;
    assert.equal(result.ok, true, "independent Host process must return its actual observations");
    assert.notEqual(result.pid, process.pid, "Host B must run in a distinct OS process");
    assert.equal(result.originalKind, "found", "UNKNOWN in A left a committed receipt for B to reconcile");
    assert.equal(result.retainedSame, true, "original PostgreSQL receipt must stay immutable");
    observed.push({
      variant: variant.name,
      duplicateDispatches: result.dispatches,
      duplicateMaterializations: result.materializationInputs,
      duplicateCredentialRenders: result.credentialRenders,
      completedAgain: result.outcome === "completed",
      replayReceiptKind: result.replayReceiptKind,
    });
  }
  // All runs complete before the deliberate RED assertion so neither a
  // changed handle, changed attempt nor early failure can conceal effects.
  assert.deepEqual(observed, [
    {variant: "same-request", duplicateDispatches: 0, duplicateMaterializations: 0,
      duplicateCredentialRenders: 0, completedAgain: false, replayReceiptKind: "found"},
    {variant: "changed-request", duplicateDispatches: 0, duplicateMaterializations: 0,
      duplicateCredentialRenders: 0, completedAgain: false, replayReceiptKind: "missing"},
    {variant: "changed-attempt", duplicateDispatches: 0, duplicateMaterializations: 0,
      duplicateCredentialRenders: 0, completedAgain: false, replayReceiptKind: "missing"},
  ], "M08 RED: no cross-Host UNKNOWN replay, including changed request and attempt identities");
};

const assertForeignScopeReadIsolation = async (pool: Pool, selector: {operationId: string; attemptId: string; requestId: string}) => {
  for (const dimension of ["tenantId", "projectId", "deploymentId"] as const) {
    const foreign = new PostgresHttpEgressEvidence(pool, {...scope, [dimension]: "foreign"});
    assert.deepEqual(await foreign.read(selector), {kind: "missing"}, dimension);
  }
};

// Explicit opt-in only. The root creates a new dedicated database; this test
// never creates/drops databases or resets schemas and refuses any nonempty DB.
const longId = () => randomBytes(256).toString("hex");
const url = process.env.HOST_HTTP_EVIDENCE_TEST_DATABASE_URL;
test("real PostgreSQL race, ambiguous COMMIT and fresh-pool reload", {skip: !url}, async () => {
  assert.equal(process.env.HOST_HTTP_EVIDENCE_TEST_FRESH_DATABASE, "yes");
  const target = new URL(url!);
  const databaseName = decodeURIComponent(target.pathname.slice(1));
  assert.match(databaseName, /^http_evidence_test_[a-z0-9_]+$/);
  const {Pool: PgPool} = await import("pg");
  const config = {connectionString: url, connectionTimeoutMillis: 5_000,
    query_timeout: 5_000, statement_timeout: 4_000, max: 6};
  const pool = new PgPool(config);
  let poolEnded = false;
  try {
    // Verify the connected target as well as URL spelling before any owner DDL.
    const connected = await pool.query("SELECT current_database() AS name");
    assert.equal(connected.rows[0]?.name, databaseName, "connection must match the explicitly disposable target");
    const existing = await pool.query(`SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND n.nspname NOT LIKE 'pg_toast%'
      AND c.relkind IN ('r','p','v','m','S','f')`);
    assert.equal(existing.rows.length, 0, "requires a fresh disposable database");
    const schemas = await pool.query("SELECT 1 FROM pg_namespace WHERE nspname = 'host_http_egress'");
    assert.equal(schemas.rows.length, 0);
    const owner = new PostgresHttpEgressEvidence(pool, scope);
    let capturedBrokerReceipt: {selector: {operationId: string; attemptId: string; requestId: string}; receipt: unknown}
      | undefined;
    assert.equal(await owner.record(receipt()), "unknown", "no automatic initialization");
    await initializePostgresHttpEgressEvidence(pool);
    await initializePostgresHttpEgressEvidence(pool);
    // Disposable private Host HTTP composition: all three real owned port
    // implementations, authenticated ingress and a PostgreSQL receipt readback.
    // DNS answers and provider transport remain deterministic TEST boundaries.
    const fixture = createEgressFixture();
    let dnsCancelled = 0;
    const ids = new NodeHttpEgressBoundaryIds(() => "12345678-1234-4123-8123-123456789abc");
    const resolver = new NodeHttpEgressTrustedResolver(
      {resolverIdentity: "pg-test-dns", resolverEpoch: "pg-test-epoch", timeoutMs: 100},
      fixture.ports.clock, () => ({
        resolve4: async host => {
          assert.equal(host, "provider.example");
          return ["93.184.216.34"];
        },
        resolve6: async () => {throw Object.assign(new Error("no AAAA"), {code: "ENODATA"});},
        cancel: () => {dnsCancelled += 1;},
      }));
    const session = openAuthenticatedHostHttpEgressSession({...fixture.ports, ids, resolver, evidence: owner});
    try {
      const token = session.nativeBearerToken();
      const wire = `POST /invoke HTTP/1.1\r\nHost: broker.invalid\r\nContent-Type: application/json\r\nContent-Length: 2\r\nAuthorization: Bearer ${token}\r\n\r\n{}`;
      const executed = await session.execute({...fixture.operation,
        connection: {...fixture.operation.connection, request: chunks([wire])}});
      assert.equal(executed.outcome, "completed");
      assert.equal(fixture.observations.dispatches, 1);
      assert.equal(dnsCancelled, 1);
      const selector = {operationId: executed.operationId, attemptId: executed.attemptId,
        requestId: executed.requestId};
      assert.deepEqual(await owner.read(selector), {kind: "found", receipt: executed});
      capturedBrokerReceipt = {selector, receipt: executed};
      // The first Host is still live: its bearer must never authorize a
      // different Host boot, even when both use the same real PostgreSQL owner.
      const otherHost = openAuthenticatedHostHttpEgressSession({...fixture.ports, ids, resolver, evidence: owner,
        identity: {...fixture.ports.identity, hostBootId: "boot-2", liveProcessSessionIdentity: {}}});
      try {
        const materializations = fixture.observations.materializationInputs.length;
        const renders = fixture.observations.renders;
        const rejected = await otherHost.execute({...fixture.operation,
          expectedRequest: {...fixture.operation.expectedRequest, requestId: "other-host-request"},
          connection: {...fixture.operation.connection, request: chunks([wire])}});
        assert.equal(rejected.outcome, "denied", "a bearer cannot cross Host boot ownership");
        assert.equal(rejected.anomalyCode, "inbound_authentication_denied");
        assert.equal(fixture.observations.dispatches, 1, "foreign Host must not dispatch");
        assert.equal(fixture.observations.materializationInputs.length, materializations,
          "foreign Host must not request provider authority");
        assert.equal(fixture.observations.renders, renders,
          "foreign Host must not materialize credentials");
        assert.deepEqual(await owner.read(selector), {kind: "found", receipt: executed},
          "the original Host receipt remains immutable");
      } finally {otherHost.close();}
      // These are real PostgreSQL reads through independently scoped owners,
      // not just synthetic map-key checks. No foreign scope can read the receipt.
      await assertForeignScopeReadIsolation(pool, selector);
    } finally {session.close();}
    assert.deepEqual(await Promise.all(Array.from({length: 6}, () => owner.record(receipt()))), Array(6).fill("recorded"));
    const longScope = {tenantId: longId(), projectId: longId(), deploymentId: longId()};
    const longReceipt = {...receipt(), operationId: longId(), attemptId: longId(), requestId: longId()};
    const longOwner = new PostgresHttpEgressEvidence(pool, longScope);
    assert.equal(await longOwner.record(longReceipt), "recorded", "bounded IDs must fit the fixed-size index");
    assert.equal(await longOwner.record(longReceipt), "recorded");
    const raced = {...receipt(), requestId: "race"};
    const outcomes = await Promise.all([owner.record(raced), owner.record({...raced, inboundRequestBytes: 1})]);
    assert.deepEqual(outcomes.toSorted(), ["conflict", "recorded"]);
    for (const changedScope of [{...scope, tenantId: "tenant-2"}, {...scope, projectId: "project-2"},
      {...scope, deploymentId: "deployment-2"}]) {
      assert.equal(await new PostgresHttpEgressEvidence(pool, changedScope).record({...receipt(), inboundRequestBytes: 2}), "recorded");
    }
    let lost = false;
    const ambiguousPool = {connect: async () => {
      const client = await pool.connect();
      return {release: (destroy: boolean) => client.release(destroy), query: async (sql: string, values?: unknown[]) => {
        const result = await client.query(sql, values);
        if (sql === "COMMIT" && !lost) {lost = true; throw new Error("ack lost after actual COMMIT");}
        return result;
      }};
    }} as unknown as Pool;
    const ambiguous = {...receipt(), requestId: "ambiguous"};
    assert.equal(await new PostgresHttpEgressEvidence(ambiguousPool, scope).record(ambiguous), "unknown");
    // Prove the same post-COMMIT acknowledgement loss through the actual
    // broker: provider dispatch happens once, the caller gets UNKNOWN, and
    // PostgreSQL retains the original completed receipt (not a replay).
    lost = false;
    const uncertainFixture = createEgressFixture();
    const uncertainRequestId = "broker-ambiguous";
    const uncertainOperation = {...uncertainFixture.operation, expectedRequest:
      {...uncertainFixture.operation.expectedRequest, requestId: uncertainRequestId}};
    // Exercise lost-COMMIT acknowledgement through the actual authenticated
    // Host session, not only the lower-level unbound broker facade.
    const uncertainSession = openAuthenticatedHostHttpEgressSession({...uncertainFixture.ports,
      evidence: new PostgresHttpEgressEvidence(ambiguousPool, scope)});
    const uncertainBearer = uncertainSession.nativeBearerToken();
    const uncertainWire = `POST /invoke HTTP/1.1\r\nHost: broker.invalid\r\nContent-Type: application/json\r\nContent-Length: 2\r\nAuthorization: Bearer ${uncertainBearer}\r\n\r\n{}`;
    const uncertainResult = await uncertainSession.execute({...uncertainOperation,
      connection: {...uncertainOperation.connection, request: chunks([uncertainWire])},
    });
    try {
      assert.equal(uncertainResult.outcome, "reconcile_required");
      assert.equal(uncertainResult.anomalyCode, "evidence_ack_lost");
      assert.equal(lost, true, "the actual PostgreSQL COMMIT succeeded before its ACK was lost");
      assert.equal(uncertainFixture.observations.dispatches, 1, "never redispatch after ambiguous commit");
      // No caller cleanup yet: the ambiguous result itself must revoke the
      // private bearer. Otherwise the old test's explicit close masked a gap.
      assert.throws(() => uncertainSession.nativeBearerToken(), /inbound_authentication_denied/u,
        "UNKNOWN must revoke ingress without relying on caller close");
      const materializations = uncertainFixture.observations.materializationInputs.length;
      const renders = uncertainFixture.observations.renders;
      const deniedReplay = await uncertainSession.execute({...uncertainOperation,
        connection: {...uncertainOperation.connection, request: chunks([uncertainWire])}});
      assert.notEqual(deniedReplay.outcome, "completed", "UNKNOWN must not become a second success");
      assert.equal(uncertainFixture.observations.dispatches, 1, "uncertain Host cannot replay provider work");
      assert.equal(uncertainFixture.observations.materializationInputs.length, materializations,
        "uncertain Host cannot rematerialize provider authority");
      // After UNKNOWN, a distinct Host boot must also refuse the old bearer.
      // This does not claim that a fresh bearer is authorized to replay the intent.
      const foreignHost = openAuthenticatedHostHttpEgressSession({...uncertainFixture.ports,
        evidence: new PostgresHttpEgressEvidence(ambiguousPool, scope),
        identity: {...uncertainFixture.ports.identity, hostBootId: "boot-after-unknown",
          liveProcessSessionIdentity: {}}});
      try {
        const foreignAttempt = await foreignHost.execute({...uncertainOperation,
          expectedRequest: {...uncertainOperation.expectedRequest, requestId: "foreign-after-unknown"},
          connection: {...uncertainOperation.connection, request: chunks([uncertainWire])}});
        assert.equal(foreignAttempt.outcome, "denied", "old bearer cannot authorize a new Host boot");
        assert.equal(foreignAttempt.anomalyCode, "inbound_authentication_denied");
        assert.equal(uncertainFixture.observations.dispatches, 1, "new Host must not replay provider work");
        assert.equal(uncertainFixture.observations.materializationInputs.length, materializations,
          "foreign Host must not request provider authority");
        assert.equal(uncertainFixture.observations.renders, renders,
          "foreign Host must not rematerialize credentials");
      } finally {foreignHost.close();}
      // Fresh foreign bearer cannot act for A; same-ID cross-boot replay is NOT qualified.
      const foreignOwner = openAuthenticatedHostHttpEgressSession({...uncertainFixture.ports,
        evidence: new PostgresHttpEgressEvidence(ambiguousPool, scope),
        identity: {...uncertainFixture.ports.identity, operationId: "foreign-operation-after-unknown",
          hostBootId: "foreign-owner-after-unknown", liveProcessSessionIdentity: {}}});
      try {
        const ownWire = `POST /invoke HTTP/1.1\r\nHost: broker.invalid\r\nContent-Type: application/json\r\nContent-Length: 2\r\nAuthorization: Bearer ${foreignOwner.nativeBearerToken()}\r\n\r\n{}`;
        const attempted = await foreignOwner.execute({...uncertainOperation,
          expectedRequest: {...uncertainOperation.expectedRequest, requestId: "foreign-owner-replay"},
          connection: {...uncertainOperation.connection, request: chunks([ownWire])}});
        assert.notEqual(attempted.outcome, "completed", "valid foreign bearer cannot execute captured operation");
        assert.equal(uncertainFixture.observations.dispatches, 1, "foreign owner cannot redispatch");
        assert.equal(uncertainFixture.observations.materializationInputs.length, materializations,
          "foreign owner cannot request Provider Access for a captured operation");
        assert.equal(uncertainFixture.observations.renders, renders,
          "foreign owner cannot render credentials for a captured operation");
      } finally {foreignOwner.close();}
    } finally {uncertainSession.close();}
    const retainedUncertain = await owner.read({operationId: uncertainResult.operationId,
      attemptId: uncertainResult.attemptId, requestId: uncertainRequestId});
    assert.equal(retainedUncertain.kind, "found");
    if (retainedUncertain.kind === "found") {
      assert.equal(retainedUncertain.receipt.outcome, "completed");
      assert.equal(retainedUncertain.receipt.anomalyCode, "none");
    }
    assert.equal(uncertainFixture.observations.dispatches, 1, "readback is storage-only");
    await pool.end(); poolEnded = true;
    const fresh = new PgPool(config);
    try {
      const reloaded = new PostgresHttpEgressEvidence(fresh, scope);
      assert.ok(capturedBrokerReceipt);
      // Read the actual authenticated broker receipt through a new SQL pool;
      // its durability and tenant/project/deployment custody cannot rely on a live client.
      assert.deepEqual(await reloaded.read(capturedBrokerReceipt.selector),
        {kind: "found", receipt: capturedBrokerReceipt.receipt});
      // A lost acknowledgement is still storage-only uncertainty after pool
      // turnover: reopening must see the original COMMITTED broker outcome,
      // and an idempotent evidence write cannot authorize provider replay.
      const uncertainSelector = {operationId: uncertainResult.operationId,
        attemptId: uncertainResult.attemptId, requestId: uncertainRequestId};
      const retainedAfterReopen = await reloaded.read(uncertainSelector);
      assert.equal(retainedAfterReopen.kind, "found");
      if (retainedAfterReopen.kind === "found") {
        assert.equal(retainedAfterReopen.receipt.outcome, "completed");
        assert.equal(retainedAfterReopen.receipt.anomalyCode, "none");
        assert.equal(await reloaded.record(retainedAfterReopen.receipt), "recorded");
      }
      assert.equal(uncertainFixture.observations.dispatches, 1, "readback and evidence replay never dispatch");
      await assertForeignScopeReadIsolation(fresh, capturedBrokerReceipt.selector);
      assert.equal(await reloaded.record(ambiguous), "recorded");
      assert.equal(await reloaded.record({...ambiguous, anomalyCode: "evidence_ack_lost"}), "conflict");
      // A damaged retained winner is UNKNOWN on real SQL readback, never
      // missing/success or eligible for automatic write-side repair.
      const damaged = {...receipt(), requestId: "damaged-retained"};
      assert.equal(await reloaded.record(damaged), "recorded");
      await fresh.query("UPDATE host_http_egress.receipt SET canonical_receipt=$1 WHERE request_id=$2",
        ["{truncated", damaged.requestId]);
      assert.deepEqual(await reloaded.read({operationId: damaged.operationId, attemptId: damaged.attemptId,
        requestId: damaged.requestId}), {kind: "unknown"});
      assert.equal(await reloaded.record(damaged), "unknown", "never overwrite retained evidence");
      const damagedRows = await fresh.query("SELECT canonical_receipt FROM host_http_egress.receipt WHERE request_id=$1",
        [damaged.requestId]);
      assert.deepEqual(damagedRows.rows.map(row => row.canonical_receipt), ["{truncated"]);
      // A mismatched physical format fence cannot authorize a read, a new
      // durable receipt, or implicit repair; only the isolated TEST restores it.
      assert.equal((await fresh.query("SELECT format FROM host_http_egress.version_fence")).rows[0]?.format,
        HTTP_EVIDENCE_FENCE);
      await fresh.query("UPDATE host_http_egress.version_fence SET format=$1 WHERE singleton=true",
        ["unqualified-http-format"]);
      const fencedNew = {...receipt(), requestId: "fenced-new"};
      try {
        assert.deepEqual(await reloaded.read(capturedBrokerReceipt.selector), {kind: "unknown"});
        assert.equal(await reloaded.record(fencedNew), "unknown");
        const notCommitted = await fresh.query("SELECT 1 FROM host_http_egress.receipt WHERE request_id=$1",
          [fencedNew.requestId]);
        assert.equal(notCommitted.rows.length, 0, "wrong fence cannot persist new evidence");
      } finally {
        await fresh.query("UPDATE host_http_egress.version_fence SET format=$1 WHERE singleton=true",
          [HTTP_EVIDENCE_FENCE]);
      }
      assert.deepEqual(await reloaded.read(capturedBrokerReceipt.selector),
        {kind: "found", receipt: capturedBrokerReceipt.receipt});
      const stored = await fresh.query("SELECT canonical_receipt FROM host_http_egress.receipt WHERE request_id='ambiguous'");
      assert.deepEqual(JSON.parse(stored.rows[0].canonical_receipt), ambiguous);
      const before = await fresh.query("SELECT * FROM host_http_egress.receipt ORDER BY receipt_key");
      const fenceBefore = await fresh.query("SELECT * FROM host_http_egress.version_fence");
      await fresh.query("ALTER TABLE host_http_egress.receipt DROP CONSTRAINT receipt_pkey");
      await assert.rejects(initializePostgresHttpEgressEvidence(fresh), /receipt_key uniqueness mismatch/);
      const unfenced = {...receipt(), requestId: "missing-uniqueness"};
      assert.deepEqual(await Promise.all(Array.from({length: 6}, (_, inboundRequestBytes) =>
        reloaded.record({...unfenced, inboundRequestBytes}))), Array(6).fill("unknown"));
      assert.equal(await reloaded.record(ambiguous), "unknown", "existing data cannot bypass the missing arbiter");
      assert.deepEqual((await fresh.query("SELECT * FROM host_http_egress.receipt ORDER BY receipt_key")).rows, before.rows);
      assert.deepEqual((await fresh.query("SELECT * FROM host_http_egress.version_fence")).rows, fenceBefore.rows);
      // Only this disposable test performs DDL. Initialization must reject indexes
      // that cannot arbitrate the exact target, and accept independent INCLUDE indexes.
      for (const definition of ["(receipt_key) WHERE request_id = 'partial'", "(lower(receipt_key))",
        "(receipt_key, request_id)"]) {
        await fresh.query(`CREATE UNIQUE INDEX receipt_test_unique ON host_http_egress.receipt ${definition}`);
        await assert.rejects(initializePostgresHttpEgressEvidence(fresh), /receipt_key uniqueness mismatch/);
        await fresh.query("DROP INDEX host_http_egress.receipt_test_unique");
      }
      await fresh.query("CREATE UNIQUE INDEX receipt_test_unique ON host_http_egress.receipt (receipt_key) INCLUDE (request_id)");
      await initializePostgresHttpEgressEvidence(fresh);
      assert.equal(await reloaded.record(ambiguous), "recorded");
      await fresh.query("ALTER TABLE host_http_egress.receipt ADD CONSTRAINT receipt_deferred UNIQUE (receipt_key) DEFERRABLE");
      await assert.rejects(initializePostgresHttpEgressEvidence(fresh), /receipt_key uniqueness mismatch/);
      assert.equal(await reloaded.record(unfenced), "unknown");
      await fresh.query("ALTER TABLE host_http_egress.receipt DROP CONSTRAINT receipt_deferred");
      await initializePostgresHttpEgressEvidence(fresh);
      assert.deepEqual((await fresh.query("SELECT * FROM host_http_egress.receipt ORDER BY receipt_key")).rows, before.rows);
      await fresh.query("UPDATE host_http_egress.version_fence SET version=2");
      try {
        assert.equal(await reloaded.record(receipt()), "unknown");
        await assert.rejects(initializePostgresHttpEgressEvidence(fresh), /fence mismatch/);
      } finally {await fresh.query("UPDATE host_http_egress.version_fence SET version=1 WHERE singleton=true");}
    } finally {await fresh.end();}
    // Native SQL-only CAS feasibility SPIKE runs before the still-RED Host replay oracle.
    // This neither wires nor qualifies a production pre-effect admission owner.
    await proveDisposablePostgresAdmissionSpike(url!);
    // RED oracle runs last, preserving the preceding native SQL regressions.
    await requireCrossBootUnknownNoReplay(url!, uncertainResult.attemptId, uncertainRequestId);
  } finally {if (!poolEnded) {await pool.end();}}
});

const identity = () => ({operationId: "operation-1", attemptId: "attempt-1", requestId: "request-1"});

test("exact HTTP readback returns immutable owner receipt without writing or consuming", async () => {
  const fake = fakePool(); const owner = new PostgresHttpEgressEvidence(fake.pool, scope);
  const original = {...receipt(), routeGeneration: "route-generation-1", routeReceiptDigest: "route-digest-1",
    inboundClosure: "closed" as const, upstreamClosure: "closed" as const};
  assert.equal(await owner.record(original), "recorded");
  fake.calls.length = 0;
  const result = await owner.read(identity());
  assert.deepEqual(result, {kind: "found", receipt: original});
  assert.ok(Object.isFrozen(result));
  assert.ok(result.kind === "found" && Object.isFrozen(result.receipt));
  assert.equal(fake.calls.some(sql => /INSERT|UPDATE|DELETE|CREATE|ALTER/.test(sql)), false);
  assert.ok(fake.calls.some(sql => /receipt_key=\$7 LIMIT 2/.test(sql)));
  assert.deepEqual(await owner.read(identity()), result);
  assert.equal(fake.rows.size, 1);
});

test("exact HTTP readback isolates every owner/key dimension and missing never proves closure", async () => {
  const fake = fakePool(); const owner = new PostgresHttpEgressEvidence(fake.pool, scope);
  await owner.record(receipt());
  for (const field of ["operationId", "attemptId", "requestId"]) {
    assert.deepEqual(await owner.read({...identity(), [field]: "other"}), {kind: "missing"});
  }
  for (const field of ["tenantId", "projectId", "deploymentId"]) {
    const other = new PostgresHttpEgressEvidence(fake.pool, {...scope, [field]: "other"});
    assert.deepEqual(await other.read(identity()), {kind: "missing"});
  }
});

test("exact HTTP readback rejects malformed selectors before IO and snapshots before await", async () => {
  const fake = fakePool(); const owner = new PostgresHttpEgressEvidence(fake.pool, scope);
  let getterCalls = 0;
  for (const invalid of [new Proxy(identity(), {}), {...identity(), extra: "field"}, {...identity(), requestId: ""},
    {...identity(), get operationId() {getterCalls++; return "operation-1";}}]) {
    await assert.rejects(owner.read(invalid), TypeError);
  }
  assert.equal(getterCalls, 0); assert.equal(fake.calls.length, 0);
  await owner.record(receipt());
  const mutable = identity(); const pending = owner.read(mutable); mutable.operationId = "mutated";
  assert.equal((await pending).kind, "found");
});

test("exact HTTP readback fails closed on corrupt, noncanonical or cross-key retained data", async () => {
  const fake = fakePool(); const owner = new PostgresHttpEgressEvidence(fake.pool, scope);
  await owner.record(receipt());
  const key = [...fake.rows.keys()][0]!;
  for (const value of [null, "x".repeat(32_769), "{broken", JSON.stringify(receipt()),
    canonical({...receipt(), operationId: "other"}), canonical({...receipt(), attemptId: "other"}),
    canonical({...receipt(), requestId: "other"}), canonical({...receipt(), inboundClosure: "invented"})]) {
    fake.rows.set(key, value);
    assert.deepEqual(await owner.read(identity()), {kind: "unknown"});
    assert.equal(fake.rows.get(key), value);
  }
});

test("exact HTTP readback never returns proof after fence, read or commit uncertainty", async () => {
  for (const failure of ["wrongFence", "failRead", "loseCommit"] as const) {
    const fake = fakePool(); const owner = new PostgresHttpEgressEvidence(fake.pool, scope);
    await owner.record(receipt()); fake[failure]();
    assert.deepEqual(await owner.read(identity()), {kind: "unknown"});
    assert.equal(fake.releases.at(-1), true);
  }
});

test("exact HTTP readback rejects duplicate rows instead of selecting a winner", async () => {
  const fake = fakePool();
  const pool = {connect: async () => {
    const client = await fake.pool.connect();
    return {release: (destroy: boolean) => client.release(destroy), query: (sql: string, values?: unknown[]) =>
      sql.includes("SELECT canonical_receipt")
        ? Promise.resolve({rows: [{canonical_receipt: canonical(receipt())}, {canonical_receipt: canonical(receipt())}]})
        : client.query(sql, values)};
  }} as unknown as Pool;
  assert.deepEqual(await new PostgresHttpEgressEvidence(pool, scope).read(identity()), {kind: "unknown"});
});

// RESEARCH ONLY, not the S2.0/M08 oracle above. Host A claims a separate
// operation through the existing ADR-0010 durable dispatch claim, and independent
// Host B processes ask the same PostgreSQL store for it. This records that the
// claim store and the proof's Host-boot binding refuse B. It does not exercise
// the UNKNOWN egress operation, the real Host composition or any M08 requirement,
// and a pass here never turns the M08 oracle green.
type DispatchClaimResearchReport = Readonly<{ok: boolean; error?: string; pid?: number; claimKind?: string;
  proofIssued?: boolean; stolenProofBinds?: boolean; ownerProofBinds?: boolean}>;

const launchDispatchClaimResearch = async (databaseUrl: string, changedAttempt: boolean,
  claim: DispatchClaimResearchClaim): Promise<DispatchClaimResearchReport> => {
  const worker = fork(new URL("./dispatch-claim-cross-boot-research-worker.ts", import.meta.url), [],
    {execArgv: [], stdio: ["ignore", "ignore", "ignore", "ipc"]});
  return await new Promise<DispatchClaimResearchReport>((resolve, reject) => {
    let message: DispatchClaimResearchReport | undefined;
    const timeout = setTimeout(() => {worker.kill(); reject(new Error("dispatch-claim research worker timed out"));}, 20_000);
    worker.once("message", (reply: DispatchClaimResearchReport) => {message = reply;});
    worker.once("error", error => {clearTimeout(timeout); reject(error);});
    worker.once("exit", (code, signal) => {
      clearTimeout(timeout);
      if (code !== 0 || message === undefined) {
        reject(new Error("dispatch-claim research worker exited " + String(code ?? signal) + " without evidence"));
      } else {resolve(message);}
    });
    worker.send({databaseUrl, changedAttempt, claim}, error => {
      if (error) {clearTimeout(timeout); worker.kill(); reject(error);}
    });
  });
};

test("research: durable dispatch claim refuses a second Host boot (not M08)", {skip: !url}, async () => {
  const {Pool: PgPool} = await import("pg");
  const pool = new PgPool({connectionString: url!, connectionTimeoutMillis: 5_000, max: 4});
  try {
    await applyContainedTurnPostgresSchema(pool);
    const fixture = await preparePostgresClaim(pool, "dispatch-claim-research");
    const claimed = await fixture.store.claimPreparedDispatch(fixture.claim.claimInput);
    assert.equal(claimed.kind, "claimed", "Host A must hold the committed dispatch claim");
    assert.ok("committedDispatchProof" in claimed);
    const {subject} = fixture.claim;
    const claim: DispatchClaimResearchClaim = {operationId: fixture.bound.operationId, scope: fixture.bound.scope,
      workspaceId: subject.workspaceId, reservation: {attemptId: subject.attemptId, custodyId: subject.custodyId,
        executionGenerationId: subject.executionGenerationId}, proof: claimed.committedDispatchProof};
    const readDurableClaim = async () => {
      const durable = await fixture.store.read({operationId: fixture.bound.operationId, scope: fixture.bound.scope});
      return durable?.dispatch.kind === "claimed"
        ? {attemptId: durable.dispatch.attemptId, hostBootId: durable.hostBootId, revision: durable.revision}
        : undefined;
    };
    const before = await readDurableClaim();
    assert.deepEqual(before, {attemptId: claim.proof.attemptId, hostBootId: claim.proof.hostBootId,
      revision: claim.proof.committedOperationRevision});
    const variants = [{name: "same-attempt", changedAttempt: false}, {name: "changed-attempt", changedAttempt: true}];
    const settled = await Promise.allSettled(variants.map(variant =>
      launchDispatchClaimResearch(url!, variant.changedAttempt, claim)));
    const failures = settled.flatMap((result, index) => result.status === "rejected"
      ? [variants[index]!.name + ": " + String(result.reason)]
      : result.value.ok ? [] : [variants[index]!.name + ": " + String(result.value.error)]);
    assert.deepEqual(failures, [], "every Host B research process must report evidence");
    assert.deepEqual(settled.map((result, index) => {
      const report = result.status === "fulfilled" ? result.value : undefined;
      return {variant: variants[index]!.name, claimKind: report?.claimKind, proofIssued: report?.proofIssued,
        stolenProofBinds: report?.stolenProofBinds, ownerProofBinds: report?.ownerProofBinds};
    }), variants.map(variant => ({variant: variant.name, claimKind: variant.changedAttempt ? "stale" : "observed_claim",
      proofIssued: false, stolenProofBinds: false, ownerProofBinds: true})),
    "Host B obtains no committed dispatch proof and cannot bind Host A's");
    assert.deepEqual(await readDurableClaim(), before, "Host A's durable dispatch claim is unchanged");
  } finally {await pool.end();}
});
