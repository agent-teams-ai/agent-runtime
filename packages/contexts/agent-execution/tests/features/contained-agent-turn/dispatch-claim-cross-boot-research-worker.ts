// Disposable TEST-only second Host process for the dispatch-claim research test.
// RESEARCH ONLY: it never opens an egress session and is not the S2.0/M08 oracle.
// It asks the real PostgreSQL operation store for a claim that Host A already
// holds, and checks whether Host A's committed proof binds this Host boot.
import {Pool} from "pg";
import {createHostHttpLocalCutOwner} from "../../../dist/features/contained-agent-turn/adapters/outbound/host-custody/egress/host-http-local-cut-owner.js";
import {PostgresContainedTurnOperationStore} from "../../../dist/features/contained-agent-turn/adapters/outbound/postgres/postgres-contained-turn-operation-store.js";
import type {CommittedDispatchProofV1} from "../../../dist/features/contained-agent-turn/domain/committed-dispatch-proof-v1.js";
import {containedTurnIdentity} from "../../../dist/features/contained-agent-turn/domain/contained-turn-identities.js";
import {intentAuthority} from "./support/intent-guard-fixture.ts";
import {postgresClaimInput} from "./support/postgres-committed-dispatch-fixture.ts";

/** Durable claim committed by Host A, as plain data from the parent process. */
export type DispatchClaimResearchClaim = Readonly<{
  operationId: string; scope: Readonly<{tenantId: string; projectId: string}>; workspaceId: string;
  reservation: Readonly<{attemptId: string; custodyId: string; executionGenerationId: string}>;
  proof: CommittedDispatchProofV1;
}>;
type ResearchCommand = Readonly<{databaseUrl: string; changedAttempt: boolean; claim: DispatchClaimResearchClaim}>;
type Store = PostgresContainedTurnOperationStore;
type Reservation = Parameters<typeof postgresClaimInput>[2];

// B asks the durable owner for a claim under its own Host boot. A changed attempt
// is a new preparation token; the same attempt replays A's token under B's boot.
const claimAsHostB = async (store: Store, claim: DispatchClaimResearchClaim, changedAttempt: boolean) => {
  const current = await store.read({operationId: claim.operationId as never, scope: claim.scope as never});
  if (current === undefined) {throw new Error("Host A's durable operation is missing");}
  const reservation = {...claim.reservation, ...(changedAttempt
    ? {attemptId: containedTurnIdentity("attempt", `attempt:claim-research-B:${process.pid}`)} : {})} as unknown as Reservation;
  const input = postgresClaimInput(current, claim.workspaceId as never, reservation, `claim-research-B-${process.pid}`);
  const outcome = await store.claimPreparedDispatch(input.claimInput);
  return {kind: outcome.kind, proofIssued: "committedDispatchProof" in outcome, hostBootId: input.subject.hostBootId};
};

// A committed proof is data. Holding A's proof must not let B's Host bind a local
// cut; the control call with A's own boot shows the refusal is the boot binding only.
const bindsLocalCut = (proof: CommittedDispatchProofV1, hostBootId: string): boolean => {
  const clock = {read: () => ({authorityId: "clock-authority", epoch: "epoch-1", controlTime: 0}),
    within: <T>(_deadline: number, action: () => Promise<T>): Promise<T> => action()};
  try {
    createHostHttpLocalCutOwner({
      claimed: {committedDispatchProof: Object.freeze({...proof}), signal: new AbortController().signal,
        underlyingCustodyRef: "host:claim-research"},
      identity: {operationId: proof.operationId, attemptId: proof.attemptId, custodyId: proof.custodyId,
        hostBootId, liveProcessSessionIdentity: {}},
      expectedClock: {authorityId: "clock-authority", epoch: "epoch-1"}, clock, operationDeadline: 60_000,
    } as never);
    return true;
  } catch {return false;}
};

const research = async ({databaseUrl, changedAttempt, claim}: ResearchCommand) => {
  const pool = new Pool({connectionString: databaseUrl, connectionTimeoutMillis: 5_000, max: 2});
  try {
    const store = new PostgresContainedTurnOperationStore({intentAuthority, pool});
    const claimed = await claimAsHostB(store, claim, changedAttempt);
    return {ok: true, pid: process.pid, claimKind: claimed.kind, proofIssued: claimed.proofIssued,
      stolenProofBinds: bindsLocalCut(claim.proof, claimed.hostBootId),
      ownerProofBinds: bindsLocalCut(claim.proof, claim.proof.hostBootId)};
  } finally {await pool.end();}
};

process.once("message", (command: ResearchCommand) => {
  void research(command).then(
    report => process.send?.(report, () => {process.disconnect?.();}),
    (error: unknown) => process.send?.({ok: false, error: String(error)}, () => {process.disconnect?.();}),
  );
});
