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
[Orchestrator OD-033](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/53d658426110efafa7580db648c1dc2e63c5ff36/docs/open-decisions/OD-033-ooda-convergence-and-context-activation.md#workload-classification-acceptance).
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

## C0 current-source inventory, 2026-12-09

This inventory records the existing owners and uncovered joins at
[Runtime source `fd4c9b7`](https://github.com/agent-teams-ai/agent-runtime/tree/fd4c9b7d16a9363303c6f32fe188970d61c8cd6a),
tree `6bdd59cdda382cd5a45a7a988cab002ebcf35047`. It does not admit a capacity
implementation or complete C0's policy selection. [PR #177](https://github.com/agent-teams-ai/agent-runtime/pull/177)
delivered this plan at `3579351f837a9f262b0983a6b1b8df61fc464e7d`;
[PR #264](https://github.com/agent-teams-ai/agent-runtime/pull/264) added the fleet
acceptance refinement at `e7fa39a169277089fc10dbe6f679d49f537c9539`.
Neither delivered an allocator. The accepted Stage K results above remain
single-host PostgreSQL model evidence without real worker execution.

### Source and profile checkpoint

| Input at the reviewed source | Exact retained identity or scope |
| --- | --- |
| FMS [active profile](../../architecture/feature-module-standard/candidate-profile.json) | Binds `.github`'s immutable v1 authority document `docs/architecture/feature-module-standard/v1.md`: Git blob `d0bfff2033faf544fe65268c1dcdfd524d093015`, SHA-256 `851653f96643cf0466b67ab22963661976b00de44840fa3144a48a8c054f95fa`. Existing scoped adoption does not admit a capacity feature. |
| CMS [consumer profile](../../architecture/get-modular/consumer-profile.json) | Binds `get-modular`'s standard document `docs/architecture/common-assembly.md` at `b70ba39304ac71964175c42a77309406a7c30ca2`, document SHA-256 `11a389b223506dc303fa986a7a37350b847013d85beb2de9d74cb8c97363e824`. The profile's owner/scope remains authoritative. |
| [Workspace catalogue](../../pnpm-workspace.yaml) | Core/Assembly `0.6.0`, resources `0.2.0`, development conformance `0.4.0`, TypeScript `7.0.2`. No package or standard migration is part of this inventory. |
| [Repository tooling](../../package.json) | Foundation `1.7.2`, Docs Protocol `0.6.2`, organization Docs adapter `0.3.2`, pnpm `11.18.0`; default Node `26.11.1` in `.node-version`. These are observed consumer pins, not a freshness or qualification claim. |

The [capacity readiness record](readiness.md#capacity-and-control-plane-scaling)
still leaves the production allocator and lease monitor unqualified. At this
source, production `packages/` contains no `ExecutionCapacityPort` or
`CapacityLeaseMonitor` implementation. The [ordinary dependency contract](https://github.com/agent-teams-ai/agent-runtime/blob/fd4c9b7d16a9363303c6f32fe188970d61c8cd6a/packages/contexts/agent-execution/src/features/contained-agent-turn/application/ordinary-ports.ts)
still enumerates seven dependencies. Its provider tuple is
`ordinary-codex-macos-arm64-0.153.4-v1`; a separate Linux/native fixture cannot
silently widen that tuple. The [interactive session model](https://github.com/agent-teams-ai/agent-runtime/blob/fd4c9b7d16a9363303c6f32fe188970d61c8cd6a/packages/contexts/agent-execution/src/features/interactive-agent-session/domain/session.ts)
has finite per-session input, event, interaction and command limits. Those
limits are useful existing owner behavior, not tenant-wide resource admission.

### Quota, debit and release inventory

The rows distinguish reusable current mechanisms from the missing capacity
join. A timeout or an absent row supplies none of the release evidence below.

| Resource / authoritative owner | Current unit, scope and transaction | Debit and release evidence | Remaining C0 / implementation input |
| --- | --- | --- | --- |
| Pending intent / Agent Execution | Interactive `SessionLimits` bounds queued inputs, input/event bytes, events, interactions and commands per session; the session store owns revision CAS. | Existing session records retain their own identities and outcomes. They are not a global/tenant capacity debit. | Name aggregate pending count/bytes, bounded ingress and payload references, and atomic cancellation/expiry accounting with the original admission receipt. |
| Active resource vector / capacity adapter, bound by Agent Execution | ADR-0001 assigns pool truth and reservation lease to the adapter; no production allocator is materialized at this source. | Pending-to-active grant must retain the original reservation/fence; `reclaim_pending` remains charged until exact fencing acknowledgement or qualified quarantine. | Select the first actual pool/vector and policy revision; identify the existing worker/custody join before claiming active limits. |
| Process, output and workspace / existing execution and custody owners | Ordinary `reserve/start/close`, output drain and process-group closure are distinct from logical operation admission. | Original process/custody receipts establish their own disposition; queue deletion, lease expiry and a capacity counter do not establish physical release. | Map each selected resource to its actual release receipt and retained uncertain obligation; no second process or native custody owner. |
| Operation receipts and terminal guards / existing operation owner | The [ordinary PostgreSQL store](https://github.com/agent-teams-ai/agent-runtime/blob/fd4c9b7d16a9363303c6f32fe188970d61c8cd6a/packages/contexts/agent-execution/src/features/contained-agent-turn/adapters/outbound/postgres/ordinary-postgres-store.ts) provides scoped command uniqueness, semantic fingerprint checks, revision CAS and unknown-commit readback. | Exact duplicate/conflict/unknown semantics are reusable; they do not implement capacity accounting or a capacity receipt GC horizon. | Bind admission receipts, terminal guards and their storage debit to the accepted retry/restore/provider-replay horizon. Unknown outcome remains charged where release is unproved. |
| Provider allowance / existing Provider Access and receiving policy owners | [ADR-0099](../decisions/0099-published-provider-allowance-window-observation.md) is a proposed read-only observation, not a reservation mechanism. | An observation of unused allowance grants no reservation; a reset time is not a release receipt or permission to retry. | Identify any actually shared hard allowance and its single accounting authority; commercial reservations remain with Consumption Governance. |
| Durable control time / capacity owner under ADR-0001 | Stage K qualifies its model's authoritative monotonic view and restart persistence. Existing operation deadlines are not that production capacity clock. | Renewal uses the original reservation, generation, fence and expected expiry; ambiguity does not extend authority. | Name the production time/clock-recovery binding and stale/future rejection evidence for the selected profile. |

Receipt retention remains an uncovered production input. This inventory sets no
new TTL: the plan's existing rule retains a compact terminal guard unless the
owner can still reject every retired identity after delayed delivery and restore.
Pending payload pruning and transport deduplication retention remain separate.

### Actual control capacity checkpoint

| Stage | Existing source fact | Missing saturation witness in the selected capacity composition |
| --- | --- | --- |
| Ingress and Host dispatch | The [interactive Host](https://github.com/agent-teams-ai/agent-runtime/blob/fd4c9b7d16a9363303c6f32fe188970d61c8cd6a/packages/apps/embedded-runtime/src/features/interactive-session-runtime/application/use-cases/create-session-host.ts) seals admission and joins retained attempts during disposal. Per-session limits do not cap the Host's entire pending-attempt set. | Explicit ordinary/control count and byte bounds, authenticated control admission and cancel progress while ordinary ingress is full. |
| PostgreSQL | Ordinary acquisition/query limits are 5 seconds, transaction lock timeout 3 seconds and idle transaction timeout 10 seconds. | These deadlines are not reserved connections or transactions. Name actual control allocation and show cancel/renew/reclaim progress when ordinary DB work saturates or storage is unavailable. |
| Disk, receipts and journal | Operation/receipt persistence and native custody retain their existing owners. | Bound pending bytes, compact guards and cleanup debt while preserving the control/journal capacity needed to settle original obligations. |
| Transport and physical receiver | Native integration remains with the existing keeper/client/init owner; [ADR-0098](../decisions/0098-host-resource-containment-for-concurrent-agent-processes.md) is only a proposed resource-envelope refinement. | Tie each protected mutation to its actual receiver fence and original disposition; prove control progress and the declared enforcement scope without treating stop intent as physical stop. |

### Existing acceptance mapped to the remaining slices

| Slice | Reused evidence / source | Still uncovered by this checkpoint |
| --- | --- | --- |
| C0 | Accepted ADR-0001 owners, scoped Stage K results and the source inventory above. | Concrete first pool/vector, applicable quota rows, receipt horizon, control reservations and the finite eligible-grant bound. |
| C1 | Existing operation/session identity and PostgreSQL CAS/unknown semantics. | Atomic pending count/byte admission and accounting, full-queue replay, cancel/expiry/GC races and restart under the actual capacity schema. |
| C2 | Stage K bounded priority burst/FIFO escape and fenced reclaim model; existing process/custody contracts. | Complete tenant rotation and resource-fit policy, persistent fairness state, mixed-vector progress, actual lease monitoring, concurrent controllers and original worker containment/reclaim. |
| C3 | Separate scoped runtime, PostgreSQL and native receipts. | Joined disposable worker execution, typed waiting/unknown observations, saturated control/store-outage recovery and bounded soak with original cleanup evidence. |

The existing first-profile recommendation remains an owner-local queue in one
selected pool, backed by PostgreSQL transactions, without automatic movement of
active work. It is not promoted to an accepted adapter by this inventory.

The [native join execution packet](agent-runtime-architecture-program-plan.md#follow-up-original-native-close-while-postgresql-is-saturated)
selects a separate P=0 TEST discriminator: observe original native physical close
while all four real PostgreSQL clients remain held, before any Runtime Stop.
Its current-source qualification remains distinct from the initial two-case join.
It does not select C0 policy or establish reserved control capacity or store-outage recovery.

Stage K's burst of three plus FIFO escape remains a policy candidate:
actual tenant rotation, resource-fit/bypass and persistent counters still need
the finite grant-opportunity argument required above. This checkpoint selects
no production quota, class enum, broader deployment envelope or wall-clock SLA.

Independent engineering can complete the C0 record and prepare the existing
owner's bounded contract/conformance candidate without waiting for all products.
The affected production join still needs the accepted Orchestrator workload
mapping revision, original-command recovery/retention contract and actual
worker/custody profile. [Storage ownership #245](https://github.com/agent-teams-ai/agent-runtime/issues/245)
and [Fully Local handoff #246](https://github.com/agent-teams-ai/agent-runtime/issues/246)
identify concrete integration work; native PostgreSQL is already selected, so
its engine choice is not reopened. [V3 persistence scope #285](https://github.com/agent-teams-ai/agent-runtime/issues/285)
requires the qualified MikroORM family at the admitted v3 boundary, without a
legacy storage rewrite or a second Runtime implementation.

Issue #257 is closed in the tracker, but its [December 2 owner direction](https://github.com/agent-teams-ai/agent-runtime/issues/257#issuecomment-7352045602)
defers the remaining real-Host obligation to v3 S2/S4 and preserves #260's
retained oracle. Tracker closure does not qualify that join or authorize a new
legacy mechanism. Module-count growth, queued identities and model campaigns
also remain distinct from measured active-worker capacity.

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
