---
id: runtime.architecture.capacity-admission-delivery-plan
type: architecture
status: active
owner: architecture
summary: Defines bounded admission, fair scheduling and recovery acceptance for the follow-up capacity slice.
---

# Capacity Admission Delivery Plan

## Purpose

Turn the accepted capacity contract and Stage K experimental evidence into a
bounded production follow-up. This plan is active planning guidance, not a
claim that the allocator or its production qualification exists. It does not
extend the current contained-turn V1 seven-port delivery or block PR #69.

Apply the organization-owned
[early product advantage priority](https://github.com/agent-teams-ai/.github/blob/main/docs/engineering-quality-standard.md#early-product-advantage)
through the capacity acceptance cases below.

Authority remains [ADR-0001](../decisions/0001-runtime-profile-and-activation-boundaries.md).
[Stage K](../spikes/stage-k-capacity-fairness-results.md) already covers bounded
admission, a priority burst of three followed by a FIFO escape, equal-tenant
fairness, replay, lease loss and fenced reclaim in a single-host PostgreSQL
model. It did not launch real workers. The remaining work is integration,
complete bounds, policy precision and qualification under real contention.

## Ownership boundary

- Agent Execution owns admission intent, reservation binding, lease monitoring,
  execution cutoff and reconciliation through its `ExecutionCapacityPort`.
- The capacity adapter owns resource-pool truth and the allocator lease.
  Runtime Security owns authorized workspace and capability scope.
- Orchestrator owns business priority, teams, dependencies and continuation.
  AR receives an authorized technical workload class and cannot infer product
  priority from prompt text or accept arbitrary caller escalation.
- Get Modular owns composition checks. Extension Foundation owns extension
  contracts, not scheduling product work. Engineering Foundation owns shared
  architectural checks. None becomes a second capacity authority.

The shared-first choice is a narrow owner contract plus portable conformance
fixtures. Keep tenant policy, storage, worker supervision and orchestration in
their owners. Extract a shared deterministic policy kernel only when actual
scopes demonstrate identical semantics; no universal queue manager or lease.

Before production implementation, reconcile this follow-up with the latest
accepted delivery scope and pinned FMS/CMS profiles. Materialize the capacity
port only in an explicitly accepted next slice; do not silently add an eighth
V1 port or an unclassified composition boundary. Accepted ADR bytes stay intact.

## Selected C1 increment: interactive command capacity

Selected on 2026-11-28 against Runtime
`9655a4d5ccd97f1dee823fe7bc1660f72a58648c`. This is a bounded admission
increment inside the existing [ADR-0091 interactive session owner](../decisions/0091-interactive-agent-session-synthetic-vertical-slice.md),
not completion of C1 or activation of a worker allocator. Its private policy
belongs to `interactive-agent-session/application/use-cases`; the existing
session store and public composition factory remain the only owners.

At the selected baseline, the owner could admit ordinary commands up to
`limits.commands`, leaving an active input with no journal slot for its first
targeted interrupt. A source
probe with three command slots admitted open, input A and queued input B; A's
interrupt then returned `backpressure` without invoking the driver. Existing
close still worked. This is a command-capacity discriminator, not evidence of a
physical-stop failure or a new native qualification.

For each fresh session CAS, let `used` be the retained command count and `held`
the count of nonterminal inputs whose `cancellationRequested` is false. Admitted,
dispatching, client-consumed and reconciliation-required inputs retain that
obligation. Before accepting a new submit, require
`used + 1 + held + 1 <= limits.commands`; before a new interaction reply,
require `used + 1 + held <= limits.commands`. Compute both from the actual
current durable record on every CAS attempt. These are reservations within the
existing command limit, not additional storage or a second counter.

The first accepted interrupt converts its target's reservation into the
existing durable command receipt and sets `cancellationRequested`. A new command
ID cannot issue that interrupt again. Check original command replay/conflict
first, then refuse an already cancelled or terminal target as `stale`, then
apply the command-capacity refusal to an actually new interrupt. Unknown commit
or control outcome retains the original identity, command and input facts; it
does not grant another effect, erase history or claim terminal provider work.
Only an actual terminal input releases an unused interruption obligation.

The record format, public API, configured limits and PostgreSQL schema stay
unchanged. Previously stored records remain readable even when the older
admission policy did not reserve this capacity. New data admission against such
a record must satisfy the same equation; a legacy full journal still cannot
manufacture room for a new interrupt. Original replay and existing close/recover
remain available under their current authority rules. No history trimming,
silent limit increase, automatic retry or migration discards that debt.

Two alternatives fit this owner and unchanged record/API scope:

| Choice | Incremental P / T LOC; engineer-days | Fitness U / reliability R / complexity C | Tradeoff |
| --- | --- | --- | --- |
| Reserve from each current input obligation; selected | 45–85 / 180–300; 1–2 | 9 / 9 / 3 | Uses actual current obligations and the existing CAS; retries must recompute the reservation |
| Always reserve a fixed band sized to `queuedInputs` | 30–60 / 160–260; 1–2 | 6 / 8 / 2 | Simple but withholds unused capacity and can refuse useful input/reply work under small journal limits |

Estimates exclude docs, generated output and native/provider deployment; scores
are engineering judgments for this narrow guarantee. A separate control journal
or public budget would require another persistence/API contract and is outside
this increment. The strongest remaining limitation is shared execution capacity:
reserving durable command slots does not reserve Host ingress, PostgreSQL
connections, provider transport or CPU. Consequently this increment claims no
bounded cancellation latency, physical reclaim, C2 fairness or C3 native custody.
Frozen contained and the pending interactive Host CMS adoption stay unchanged.

Qualification must exercise the public composition factory and the real owner
CAS: saturate data admission while first interrupts remain admissible; preserve
all queued-input obligations while replying; reject a fresh duplicate interrupt;
replay original/conflicting/unknown commands at the limit; retain unresolved
handoff debt; and make a conflicting CAS retry see a concurrently added input
reservation. The rejecting witness removes the reservation check from the actual
owner and must fail the saturation assertion. Synthetic store/driver evidence
qualifies this decision boundary only; it cannot replace the separately owned
PostgreSQL restart, provider or native-custody gates.

The implementation adds nine cases through the package's public `./composition`
entrypoint. On the exact Node 24.21.0 compatibility runtime, the composed suite
passed 19 cases; the combined owner/composition/store suite passed 58 and skipped
its one explicitly native PostgreSQL case. Strict TypeScript 7.0.2 compilation
and the selected stock lint passed. Removing reservation accounting from the
actual emitted owner made the public saturation case fail with `accepted`
instead of `backpressure`; the original emitted bytes were restored and the
positive suite rerun. These are source-bound synthetic results. Full repository
and deployment-specific gates remain distinct and are not credited by them.

### Native PostgreSQL qualification, 2026-11-29

The [candidate source `6e1d5d5`](https://github.com/agent-teams-ai/agent-runtime/commit/6e1d5d5778679fb4ab233b29630bb7b65811c5c4)
extends the existing interactive PostgreSQL case through the public composition
factory and two real session stores. Both owners complete a read of the same
revision before competing for a five-command budget. One CAS wins; the loser
observes the real conflict, rereads the added interruption obligation and refuses
data admission. Two first interrupts consume their reserved slots, and exact
replay still returns the original receipt at the full journal limit. The fixture
uses `commands: 5` and `queuedInputs: 8` so an unrelated queue limit cannot make
the capacity assertion pass. Original calls and owners are joined during cleanup.

The [original hosted run `46208825431/1`](https://github.com/agent-teams-ai/agent-runtime/actions/runs/46208825431/attempts/1)
passed frozen installation, all six package builds, the unchanged root
`pnpm typecheck` projects and the complete existing Agent Execution PostgreSQL
runner on Node 26.11.1, pnpm 11.18.0, TypeScript 7.0.2 and PostgreSQL 18.4.
The runner reported 117 passes, zero failures and one existing HTTP-evidence
fresh-database opt-in skip out of 118 tests; the interactive native case passed.
Artifact `15288373460` retains the exact source, original exits and logs.
The subsequent metadata guard observed Foundation 1.7.2 -> API Extractor 7.58.12
-> TypeScript 5.9.3 and refused before initializing that compiler.
`check:changed`, `check:fast` and `check` were skipped. This is scoped native
database and strict compilation evidence; repository delivery remains pending
the owned toolchain migration and unchanged complete gates.

### C0 continuation boundary

Reuse the session record's command/input limits, original receipts and revision
CAS; its PostgreSQL adapter borrows the pool. Existing PA and RS grants remain
separate authorities. The same session cleanup owner retains the original
factory flight and returned handle until its exact closure obligations settle.
These facts reserve no CPU, worker, database connection or provider I/O.
The selected continuation supersedes a standalone SQL grant/release fixture
that would duplicate Stage K without an actual admitted consumer.

Use one placement and one pool within the selected ordinary Codex/Linux+Docker
direction as the proposed first physical integration scope, with no automatic
movement. The enforceable resource vector, quota values and native release facts
remain unselected. C0 can choose bounded fixture constants, tenant cases, claim
batches and a candidate ordering policy and qualify their laws now; it cannot
infer physical capacity or a replay-retention horizon from the Stage K model.

Three existing owners supply the remaining integration facts:

- The native integration and protocol owners provide the versioned executable
  fixture and exact client, keeper, init, image/artifact and OS/profile identities
  required by [NATIVE-INTEGRATION](agent-runtime-architecture-program-plan.md#native-team-coordination-contract-native-integration).
  Its existing seven-part contract covers transport/errors; stable attempt and
  child-purpose identity with lost-ACK query; validated launch/mount/descriptor
  facts; autonomous deadlines; bounded readiness/stdio/write/exit outcomes;
  exclusive cleanup-only recovery; and identity-bound resource ownership.
  Runtime consumes that contract; it does not create another wire schema,
  custodian, journal or eighth frozen V1 port.
- Runtime AE/PA/RS/Host owners bind the accepted Linux profile, closed receipt
  set, current authority, resource costs and exact release receipt, including
  actual control reserves at ingress, DB, disk, RPC and provider enforcement.
  No SQL transaction spans provider work or draining.
- Run Orchestration supplies its accepted OD-033 mapping revision, authorized
  caller, deadline, replay identity, successor/retry budget, stop behavior and
  retention horizon. At observed source `2034493`, OD-033 remains open;
  Interactive/Scheduled/Maintenance is a candidate taxonomy, not a Runtime enum.
  This blocks the dependent product journey, not pure policy work or the
  current PostgreSQL command witness.

C0 still requires the actual pool/unit/scope/authority, accounting transaction,
policy revision, original receipt, release fact, retention rule and FMS/CMS
adoption. C1 must integrate that accounting with its real consumer; this selected
journal increment is only part of it. C2 still needs fair dispatch, downstream
control capacity and native cutoff/reclaim. C3 still needs the accepted product
mapping and disposable worker journey. Keep those completion claims separate
from the scoped result above and the existing delivery matrix.

## Execution shape

Prefer an asynchronous owner-local queue backed by the existing PostgreSQL
transaction boundary, with a bounded dispatcher and explicit reservation CAS.
The receipt distinguishes `queued`, `granted`, `rejected`, `expired`, `released`
and `reconcile_required`. Acknowledging admission does not mean execution began.

Commands request state changes. Events report committed facts through existing
outbox/inbox boundaries. A wake-up event is a delivery hint, not queue truth;
after lost or duplicate notifications, bounded polling recovers durable work.
This is the AR capacity admission store, not the system-wide integration bus.
Orchestrator already selects NATS JetStream as its production event-bus adapter
for its event-driven modular monolith. Its owner-local outbox commits with
domain state; an adapter publishes to JetStream and consumers apply their own
inbox/idempotency rules. This plan neither replaces that broker with PostgreSQL
nor places NATS inside AR domain code. See the
[Orchestrator eventing contract](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/42337ca2e427e2e3ec3282b02ecbe2b3046cb7a9/docs/architecture/eventing-and-reliability.md).

Delivery and scheduling are separate responsibilities. A broker can durably
route/redeliver a message; the capacity owner decides whether its intent is
still authorized, eligible and admitted. Broker ACK does not mean the process
started or its business effect completed. A redelivery cannot consume a second
reservation, bypass a cancellation or increase priority.

A separate allocator or broker-fed AR dispatcher is a later deployment choice
justified by measured load, independent scaling or a separate failure boundary.
It preserves the same admission, fairness and reclaim contract. Keep a bounded
claim batch, suitable indexes and explicit storage/connection budgets; measure
claim latency, lock contention, outbox lag and backlog before choosing extraction
or partitioning. PostgreSQL is not an unlimited queue, and adding broker depth
limits does not bound ingress buffers or establish tenant fairness.

## Workload classification acceptance

Keep product importance, scheduling class, resource cost and delivery durability
separate. Run Orchestration owns the authorized product-to-technical mapping;
Work Coordination owns Work priority and Agent Attention owns orientation intent.
The product taxonomy candidate lives in
[Orchestrator OD-033](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/2034493ec6d294e267b7bb3e7fa4d5d5d32ec4d2/docs/open-decisions/OD-033-ooda-convergence-and-context-activation.md#workload-classification-acceptance).
This link tracks a proposed decision, not a pinned runtime contract or an
accepted shared enum. Before production, review the accepted mapping revision
and update this consumer acceptance with it; do not copy business policy here.

AR validates the requested technical class against authorized caller scope and
its configured capacity policy. A cron trigger, agent-to-agent message,
transport subject or UI label cannot grant a class. Control work such as cancel,
renewal, authority cutoff and reclaim uses separate bounded capacity, not a
user-selectable business priority.

Exact replay/redelivery of the same accepted command preserves its identity,
waiting age, class, policy snapshot and existing debit. A product retry or
reauthorization creates the owner-required successor activation/attempt with a
new admission identity and fresh classification/capacity/budget checks. Keep only
explicitly stable business/effect correlation; do not erase the owner's consumed
retry budget. Legitimate reclassification of queued work is an explicit owner
command with applicable concurrency and authority checks; redelivery cannot
mint capacity or reset waiting age.
Delegation carries accountable correlation without multiplying tenant quota or
blindly inheriting permissions. AR must qualify rejection of forged escalation,
correct replay of an accepted policy snapshot, and restart-safe accounting.

Conformance includes a parent awaiting an authorized child, a scheduled deadline
with explicit expiry behavior, deferrable work under continuous interactive
load, and saturated cancellation. Assert typed class, policy revision, queue
reason and actual bounded-service behavior under the fairness assumptions below.

## Invariants

### Admission and whole-path bounds

1. Atomically decide capacity and persist the queue entry, quota accounting,
   immutable policy revision and idempotent receipt. Concurrent controllers
   cannot each observe spare quota and over-admit. Reject before retaining an
   unbounded payload; ingress has bounded request size and concurrency too.
2. Name separate limits for pending count and bytes, active resource vectors,
   global and tenant scopes, and applicable provider/pool budgets. Record
   payload references rather than closures retaining large object graphs.
   Staging, retries, event delivery and output buffering also need explicit
   bounds; moving a backlog elsewhere is not backpressure.
3. Exact retry uses the same command identity and semantic fingerprint. Return
   its original current-meaning receipt before consuming a new queue slot.
   Changed meaning under the same identity is a conflict, not another attempt.
4. Cancellation and expiry release pending accounting exactly once. Accepted
   active work still follows containment/reclaim; deleting a queue row cannot
   prove a process stopped. Expired work is pruned before admission accounting.
5. Overload returns a typed reason and bounded retry guidance. New admission
   must not proceed from a stale in-memory quota snapshot during store failure.
   Unknown commit is reconciled by original identity before resubmission.

Grant is an affected-row-checked `queued -> granted` transition against the
current revision, cancellation guard, expiry and applicable fence in the same
transaction as pending-to-active accounting. If cancel/expiry wins, no grant,
lease or active debit is created. If grant wins, cancellation follows the
active cutoff/containment/reclaim path; it cannot delete pending accounting as
if work were still queued. Reconcile an unknown commit under the original
identity. Tests assert the reservation state, lease and resource vector as
well as counters.

Prunable queue/payload rows are distinct from command receipts and lifecycle
tombstones. Terminalize receipts on release, expiry or fencing; replay cannot
restore authority. C0 must name the full retry, restore, provider-replay and
resurrection-prevention horizon from the communication contract, using the
authoritative time view. GC is allowed only when a durable admission rule can
still reject every retired identity, including after restore. A missing row or
caller-supplied timestamp is not proof that an old identity is new. Otherwise
retain the compact terminal guard and apply storage quota/backpressure to new
admission rather than deleting that guard. Define bounds and reserved cleanup
capacity for the journal too; an ordinary transport deduplication TTL is not
the retention policy for semantic effects.

### Fair scheduling

Use Stage K's bounded-priority-burst plus FIFO escape as the initial policy
candidate. Specify the actual tenant rotation, resource-fit selection and
burst counters together before promoting that policy to production.

- Persist scheduler policy revision and the fairness state needed across
  restart. Define quota-update behavior explicitly; repeated policy edits or
  reconnects cannot reset a waiting operation's age to gain or deny service.
- Separate eligibility from priority. A queued operation may be ineligible
  because of quota, resource fit, authorization or deadline. Every skip has a
  typed reason; priority does not bypass those checks.
- Specify a finite bound in eligible grant opportunities under a fixed finite
  tenant set, persistent eligibility, finite older set and eventual release of
  required capacity. Do not promise a wall-clock bound under an unbounded
  stream, unavailable resource or indefinitely running holder.
- Mixed resource vectors need a policy against perpetual bypass of large
  requests, such as bounded bypass followed by reserving the required free
  vector for the oldest eligible request. Prove the chosen policy without
  blocking unrelated pools; impossible requests are rejected explicitly.
- Database lock availability is not fairness. Concurrent `SKIP LOCKED` consumers
  must not silently defeat the chosen ordering or duplicate a grant. Serialize
  the minimum scheduler state per pool or prove an equivalent fenced algorithm.

### Control, time and recovery

- Cancellation, renewal and reclaim run on a separate bounded control budget;
  they cannot wait behind ordinary user work. Saturating admission must leave
  a tested path to stop work and protect lease deadlines. Control traffic itself
  is authenticated, rate bounded and observable.
- Capacity expiry and fairness use the injected authoritative monotonic
  control-time view from ADR-0001. Process-local uptime or caller timestamps
  cannot be reused as durable time after restart. Qualify clock recovery and
  stale/future observations against the existing time contract.
- Ambiguous renewal never extends local authority. At expiry, reject new
  dispatch, effects and canonical output; trigger containment/reconciliation.
  `reclaim_pending` consumes capacity until an exact fence acknowledgement or
  enforcement-backed quarantine disposition makes reuse safe.
- If the store fails while stopping, preserve the local cutoff and containment
  path; do not claim a durable cancellation receipt until committed. Recovery
  records the observed outcome under its original identity. A database outage
  is not permission to continue with expired authority.
- When parent/child execution becomes supported, a waiting parent cannot retain
  all permits needed by its child. Separate durable coordination from physical
  resource occupancy. Do not release a still-running process slot to solve a
  scheduling deadlock. This is future acceptance, not added V1 functionality.
- Shutdown stops admission, drains or fences owned activity, and leaves durable
  queued work recoverable. Startup reconciles old ownership before granting
  successors. Never blindly repeat an effect whose outcome remains unknown.

## Observability and product acceptance

Expose pending count/bytes, active utilization, oldest eligible wait by class
and tenant, rejected admission reasons, fairness skips, renewal lag, quarantine
and reclaim duration. Bound metric cardinality; per-operation detail belongs in
owner-controlled diagnostics rather than unlimited metric labels.

Publish technical wait reasons and evidence freshness separately from lifecycle.
Orchestrator combines these with product dependency or approval state. Frontend
renders that projection; age alone must not diagnose a stuck task. Unknown
observation stays unknown. Do not promise an estimated start time without an
explicit model and uncertainty. Runtime acceptance, execution completion,
result delivery and parent continuation remain different owner facts.

## Delivery and evidence

| Slice | Deliverable | Required proof |
| --- | --- | --- |
| C0: reconcile and specify | Review current production owners, pinned profiles, reusable persistence primitives and first pool/resource scope; settle policy knobs and grant-opportunity bound | Reviewed delta from Stage K; no duplicate lifecycle, eighth V1 port or empty production scaffold |
| C1: durable admission | Owner-local port implementation, transaction/accounting, receipts and bounded pending storage | Concurrent limit/byte races, identity conflict/replay, expiry/cancel races, unknown commit and store restart |
| C2: dispatch and lease | Fair allocator, bounded workers, isolated control budget and production cutoff/reclaim integration | Constant higher-preference arrivals with lower-preference progress, mixed vectors, cross-tenant isolation, concurrent schedulers, restart of fairness state, ambiguous renewal and stale host fencing |
| C3: product and qualification | Typed observations, operator recovery and disposable hosted worker integration | Honest waiting/unknown status, stop under saturation/store outage, crash matrix and bounded soak with cleanup |

Keep each coherent slice independently reviewable and reversible. Production
estimates follow C0's inventory; Stage K model LOC are not the cost of worker
integration. No new runtime package is authorized by this document alone.

The conformance matrix must include:

- queue-full and byte-full rejection before excess payload retention, with
  exact global/tenant counters after every cancellation/expiry race;
- replay of a previously accepted command when the queue is now full;
- replay after expiry, payload pruning and restart, including both sides of
  the receipt GC boundary; retired identities never allocate again;
- continuous higher-preference arrivals plus persistent lower-preference demand
  and bounded tenant rotation, with a strict-priority negative fixture that starves;
- large feasible resource requests amid small ones, impossible vectors,
  quota shrink without preemption, and scheduler lock contention;
- crash before/after admission commit, grant commit, process start, renewal,
  cutoff, containment acknowledgement, reclaim and result publication;
- identical recovery after lost/duplicate wake-ups; no second launch on an
  unknown launch/effect result; stale release cannot free a successor slot;
- saturation plus cancel/renew/reclaim traffic, unavailable storage and bounded
  output consumers; observed limits must cover memory as well as row counts;
- owner loss, healthy progress, waiting for an external actor and stale
  observation as distinct cases; fake time cannot turn age into failure;
- future nested parent/child admission without permit deadlock, gated on that
  capability actually entering scope.

Use deterministic policy/model tests and real PostgreSQL concurrency/fault
tests before disposable hosted worker qualification. Retain exact code, policy,
schema and environment identities with each result. Never use user projects or
live customer work. Existing Stage K evidence is reused only within its scope;
passing model tests does not certify multi-host worker behavior.

Rollback first closes new admission and drains or reconciles current owners;
queued intents retain identity. Preserve compatible durable rows and receipts,
or require an explicit migration/recovery path. A feature flag cannot bypass
fencing or make an old binary safe to consume a new state shape.

## Fleet acceptance refinement, 2026-11-27

The [consolidated research](https://github.com/agent-teams-ai/engineering-research/blob/e2a5f6c47e008f93094dc88ed39ea9618722f28d/docs/lessons/preimplementation-decisions.md)
routes these details into C0-C3's existing admission and recovery acceptance.
C0 records one row per applicable quota: authoritative owner, unit and scope,
transaction or finite share, policy revision, charged resource, and the exact
release receipt. Include unresolved effects and compact terminal guards in the
accounting and retention inventory. Preserve the first selected pool and no
automatic movement; separately selected independent pools must prove that two
partitions cannot spend the last shared allowance. Commercial reservations
remain with Consumption Governance.

For cancel, renew and reclaim, name actual reserved capacity at ingress,
dispatcher, PostgreSQL connections/transactions, disk/journal, transport/RPC
and the provider enforcement boundary. Record count, byte and deadline bounds,
the saturation outcome, and the witness that control still progresses when
ordinary work exhausts its allocation. Reuse the existing control and fairness
scenarios; a separate queue alone does not establish downstream capacity.

For the selected provider profile, link each protected mutation to its actual
receiver fence and physical disposition receipt. Extend existing
[generation conformance](execution-generation-model.md#concurrency-and-crash-tests)
only where coverage is missing: lost acknowledgement after dispatch, restore
with an old receipt, a late old-owner release after successor admission, and
lease expiry while the original process remains alive. Reconcile the original
operation identity before retry or quota reuse; retain unresolved obligations.
A provider offering only leases cannot claim receiver-enforced side-effect
safety without the separately qualified enforcement boundary.

Reuse existing owner fixtures and exact capability evidence. These refinements
do not add a port, allocator, package, production capacity claim or independent
S1-S5 prerequisite. C0's scope inventory remains the basis for implementation
sizing; C1-C3 and ordinary runtime work are counted once.

## Sources and limits

OpenClaw source review at `ed5937fbd9819634bf9a315daa5996c86a5c712f` found an
unbounded pending storage in the generic command queue and strict priority order
without aging in that primitive. This is not a claim that every external entry
point lacks limits. Its native priority mapping puts user/manual work in
foreground and cron/heartbeat/memory/overflow work in background; inter-session
input is also background. These examples motivate acceptance, not copied
product class names or evidence that our production implementation already wins.

- [OpenClaw command queue](https://github.com/openclaw/openclaw/blob/ed5937fbd9819634bf9a315daa5996c86a5c712f/src/process/command-queue.ts)
- [OpenClaw lane priority](https://github.com/openclaw/openclaw/blob/ed5937fbd9819634bf9a315daa5996c86a5c712f/src/agents/embedded-agent-runner/run/lane-runtime.ts)
- [Google SRE: handling overload](https://sre.google/sre-book/handling-overload/)
- [PostgreSQL SELECT and SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html)
- [AWS: idempotent retries](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/)

The owner-local PostgreSQL design is our recommendation based on existing
boundaries, not a technology requirement imposed by these external sources.
