import assert from "node:assert/strict";
import {join} from "node:path";
import type {Pool} from "pg";
import {PostgresOrdinaryOperationStore, type OrdinaryPostgresPool} from "../../../dist/features/contained-agent-turn/adapters/outbound/postgres/ordinary-postgres-store.js";
import {ORDINARY_PROFILE, type OrdinaryAuthoritySnapshot, type OrdinaryOperation} from "../../../dist/features/contained-agent-turn/domain/ordinary-model.js";
import type {OrdinaryOperationStore, OrdinaryProcessPort, OrdinaryTurnDependencies} from "../../../dist/features/contained-agent-turn/application/ordinary-ports.js";

/** TEST identity only. Its exact value is persisted by the original preparation before acquisition. */
export const keeperAttemptKey = (attemptId: string): string => {
  const match = /^attempt:([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/u.exec(attemptId);
  assert.ok(match?.[1], "original PostgreSQL attempt UUID required");
  return `rt-${match[1]}`;
};

/**
 * Fault injection wraps the real driver's reply, never the store's outcome.
 * The original store catches the post-COMMIT error and decides unknown itself.
 */
export const lostClaimAcknowledgement = (pool: Pool) => {
  const fault = {armed: false, droppedReplies: 0};
  const intercepted: OrdinaryPostgresPool = {
    async connect() {
      const client = await pool.connect();
      return {
        async query(sql, values) {
          const result = await client.query(sql, values);
          if (fault.armed && (typeof sql === "string" ? sql : sql.text) === "COMMIT") {
            fault.armed = false;
            fault.droppedReplies += 1;
            throw new Error("TEST_original_claim_commit_reply_lost");
          }
          return result;
        },
        release: discard => client.release(discard),
      };
    },
  };
  const original = new PostgresOrdinaryOperationStore({pool: intercepted});
  const store: OrdinaryOperationStore = {
    accept: input => original.accept(input),
    prepare: (operation, preparation) => original.prepare(operation, preparation),
    read: reference => original.read(reference),
    async claim(operation) {
      assert.equal(fault.armed, false);
      assert.equal(fault.droppedReplies, 0, "only the first real claim may lose its reply");
      fault.armed = true;
      try {return await original.claim(operation);}
      finally {fault.armed = false;}
    },
    cancel: reference => original.cancel(reference),
    append: (operation, output) => original.append(operation, output),
    finish: (operation, receipts) => original.finish(operation, receipts),
    reconcile: (operation, receipts) => original.reconcile(operation, receipts),
  };
  return {store, fault};
};

const authority = (operation: OrdinaryOperation, owner: OrdinaryAuthoritySnapshot["owner"]): OrdinaryAuthoritySnapshot => ({
  operationId: operation.operationId, attemptId: operation.attemptId,
  executionProfile: operation.executionProfile, capabilityManifestRevision: operation.capabilityManifestRevision,
  owner, grantId: `TEST:${owner}:${operation.attemptId}`, ownerReceiptId: `TEST:receipt:${owner}:${operation.attemptId}`,
  consumptionDigest: "a".repeat(64), consumptionRevision: 1, authorityDigest: "b".repeat(64),
  expiresAt: Date.now() + 55_000, scope: operation.scope, provider: "codex",
});
const binding = (operation: OrdinaryOperation) => ({operationId: operation.operationId, attemptId: operation.attemptId,
  executionProfile: operation.executionProfile, capabilityManifestRevision: operation.capabilityManifestRevision});

/**
 * These synthetic authority/workspace fixtures exercise engine/store fault handling.
 * They do not construct the public Host, qualify Linux ordinary execution or call Codex.
 */
export const faultOnlyDependencies = (operationStore: OrdinaryOperationStore, process: OrdinaryProcessPort, evidenceRoot: string) => {
  const counts = {providerCalls: 0, workspaceCloses: 0, snapshots: 0, publications: 0};
  const dependencies: OrdinaryTurnDependencies = {
    operationStore, process,
    security: {
      async resolveAndConsume(operation) {
        const snapshot = authority(operation, "runtime_security");
        return {
          grantId: snapshot.grantId, expiresAt: snapshot.expiresAt, authority: snapshot,
          admitOutput: async () => false, admitArtifact: async () => false,
          settle: async disposition => ({...binding(operation), kind: "security_grant_settled", grantId: snapshot.grantId,
            ownerReceiptId: snapshot.ownerReceiptId, settlementReceiptId: `TEST:security-settlement:${operation.attemptId}`, disposition}),
        };
      },
    },
    providerAccess: {
      async resolveAndConsume(operation) {
        const snapshot = authority(operation, "provider_access");
        const materializationId = `TEST:materialization:${operation.attemptId}`;
        const retiredAt = new Date().toISOString();
        return {
          grantId: snapshot.grantId, expiresAt: snapshot.expiresAt, authority: snapshot,
          materialize: async () => ({brokerEndpoint: "http://127.0.0.1:1", materializationId, generation: 1,
            environment: {CUSTODY_DEVELOPMENT_TEST: "no-provider-credential"}}),
          retire: async () => ({...binding(operation), kind: "credential_retired", materializationId, generation: 1, retiredAt}),
          settle: async disposition => ({...binding(operation), kind: "provider_grant_settled", grantId: snapshot.grantId,
            ownerReceiptId: snapshot.ownerReceiptId, settlementReceiptId: `TEST:provider-settlement:${operation.attemptId}`, disposition}),
        };
      },
    },
    workspace: {
      prepare: async operation => ({workspaceId: `TEST:workspace:${operation.attemptId}`,
        cwd: join(evidenceRoot, "logical-workspace"), homeDirectory: join(evidenceRoot, "logical-home")}),
      async snapshot() {counts.snapshots += 1; throw new Error("TEST_fault_path_must_not_snapshot");},
      async close() {counts.workspaceCloses += 1;},
    },
    artifacts: {async publish() {counts.publications += 1; throw new Error("TEST_fault_path_must_not_publish");}},
    provider: {
      // Existing model metadata only; this TEST must never reach provider execution.
      supported: {provider: "codex", mode: "workspace-write", executionProfile: ORDINARY_PROFILE.executionProfile,
        capabilityManifestRevision: ORDINARY_PROFILE.capabilityManifestRevision},
      async execute() {counts.providerCalls += 1; throw new Error("TEST_fault_path_must_not_call_provider");},
    },
  };
  return {dependencies, counts};
};
