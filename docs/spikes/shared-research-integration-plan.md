---
id: qualification.shared-research-integration
type: qualification-plan
status: proposed
owner: architecture/qualification
summary: Proposed evidence and qualification mapping for shared research into ordinary runtime and capacity delivery.
related:
  - runtime.architecture.architecture-program-plan
  - runtime.architecture.capacity-admission-delivery-plan
---

# Shared Research Integration Plan

## Target tuple

Proposed qualification mapping dated 2026-11-03. Ordinary runtime v3
[S1-S5](../architecture/agent-runtime-architecture-program-plan.md) and the
[capacity C0-C3 delivery](../architecture/capacity-admission-delivery-plan.md)
remain separate. Assume each approved design is implemented correctly when
comparing its intended guarantees. Completion of ordinary execution does not
qualify thousands of simultaneously active agents.

The shared [Paperclip source dossier](https://github.com/agent-teams-ai/engineering-research/blob/12c40892e805944719d6fbec14d2c26874803b2c/docs/competitors/paperclip.md)
was published in [Engineering Research PR #1](https://github.com/agent-teams-ai/engineering-research/pull/1) at commit
`12c40892e805944719d6fbec14d2c26874803b2c`. Its [evaluation method](https://github.com/agent-teams-ai/engineering-research/blob/12c40892e805944719d6fbec14d2c26874803b2c/docs/methodology/evaluation-methodology.md)
and [decision cards](https://github.com/agent-teams-ai/engineering-research/blob/12c40892e805944719d6fbec14d2c26874803b2c/docs/lessons/preimplementation-decisions.md)
retain shared evidence and proposed alternatives. The [shared research index](https://github.com/agent-teams-ai/engineering-research/blob/main/docs/README.md)
is the maintained discovery route. This document owns only proposed Runtime
applicability and routes to existing acceptance owners. The central corpus
merged to `main` on 2026-11-05; publication does not accept product policy or
qualify a deployment.

The source review inspected Paperclip at
[`61e8d5c7eb097664958e00c30ccd88bb51359043`](https://github.com/paperclipai/paperclip/tree/61e8d5c7eb097664958e00c30ccd88bb51359043).
No Paperclip tests, live providers or active-worker benchmark were executed in
this documentation change. The review retains Paperclip's durable identities,
uncertain-outcome handling, control reserve, cleanup fences and bounded viewer
delivery as counterevidence against blanket scalability criticism.

## Required evidence

Use these rows to refine existing task acceptance. They introduce no parallel
release gate, new port, scheduler, storage authority or production package.
If the current owner already covers a row, record that coverage once.

| Priority and question | Existing owner or delivery | Proposed acceptance refinement |
| --- | --- | --- |
| Before implementation: what is an active agent? | C0 workload and resource inventory | Record simultaneous executions, active sessions, pending count and bytes, tenants, pools, hosts, provider connections, output rate/size, retention and cleanup debt. Compare one large tenant with the same population spread across tenants. |
| Before implementation: which mutation is shared? | C0/C1 capacity transactions and current S2 persistence | Inventory every shared counter and lock writer. Measure admission, usage receipt and settlement work separately; do not serialize unrelated per-receipt writes behind a tenant aggregate by accident. Usage pricing and product budget decisions stay with their consumer. |
| Before implementation: what does the feed acknowledge? | Existing S2 operations/store and feed contract | Preserve its declared sequence/gap semantics. Benchmark append and replay against increasing retained history; measure database work as well as response bytes. Use incremental cursor work only where the selected contract needs it, with gap and conflicting-replay tests. Do not add a gap-tolerant protocol merely because another system has one. |
| During delivery: does eligible work progress? | C1/C2 bounded admission and persisted fairness | Reuse pending count/byte limits, finite claim batches and the existing grant-opportunity bound. Add blocked-prefix, mixed-vector and constant higher-preference arrivals to the actual allocator tests. Product dependency eligibility remains an authorized consumer input. |
| During delivery: can several pools preserve one global allowance? | C0 scope definition, C1 atomic admission and C2 allocation | Name the single authority for each global, tenant and provider allowance. Independent pools must not each spend the whole shared allowance. If subdivision is selected, prove grant conservation, expiry, unknown outcomes and safe reclaim. Do not add a global scheduler without this concrete need. |
| During delivery: can safety work proceed under pressure? | C2 control reserve and native-team integration | Bound count, bytes, database connections and other material resources used by cancellation and renewal. Saturate ordinary traffic, pause storage during stop, lose the receipt and keep a descendant alive. Preserve cutoff and honest pending/unknown state. |
| Before qualification: is reclaimed capacity safe? | C2/C3 and existing physical-custody owner | Keep capacity charged until physical fencing/containment or an enforcement-backed quarantine permits reuse. A lease expiry, task result, cancellation acknowledgement and physical cleanup are distinct observations. |
| Before qualification: does the complete profile work? | C3 existing worker/soak qualification | Run the smallest useful fully local, self-hosted and managed profiles with their actual worker/process topology. Exercise overlapping controllers beyond rollout windows, notification loss, reconnect, recovery and bounded cleanup. Publish only the measured envelope. |

The [Stage K evidence](stage-k-capacity-fairness-results.md) is a bounded model
and PostgreSQL experiment. It is useful evidence for admission/fairness/reclaim;
it is not an active-worker fleet qualification. Inspect its exact scope before
adding a redundant model test. Runtime supplies technical receipt and execution
truth; Orchestrator and Platform own authorized views, business continuation
and commercial policy.

## Negative gates

The following are rejecting scenarios within existing acceptance, not a new
set of repository tooling gates:

- An ambiguous grant, commit or provider outcome must not authorize duplicate
  dispatch or erase the original identity guard.
- A blocked queue prefix must not indefinitely hide eligible work. State the
  finite progress assumptions; permanently occupied capacity cannot support an
  unconditional wall-clock guarantee.
- A full telemetry or output queue must not consume the declared safety reserve.
  An exhausted reserve must produce an honest failure/recovery state.
- Cancel versus grant and lease loss versus reclaim must retain the existing
  owner-local atomicity and physical-custody obligations.
- A source-cursor optimization must preserve exact replay, conflict rejection,
  terminal ordering and durable acknowledgement. A maximum sequence alone is
  insufficient for a contract that admits gaps.
- Provider-pool limits and per-worker caps must not silently replace global or
  tenant accounting. Cross-pool movement must not duplicate admission.

Keep the native-team coordination boundary in the
[architecture program](../architecture/agent-runtime-architecture-program-plan.md).
Do not add another supervisor, native journal, custody receipt or TypeScript
process manager to satisfy these scenarios. Get Modular composition and current
owner contracts remain the relevant reuse mechanisms.

## Research custody and delivery scope

The five local reports retain their complete historical bodies and heading
anchors, with notices linking to their published central studies. The
[central import provenance manifest](https://github.com/agent-teams-ai/engineering-research/blob/12c40892e805944719d6fbec14d2c26874803b2c/data/import-provenance.json)
records each original source hash and unchanged raw snapshot:
[industry](agent-runtime-industry-architecture-research.md),
[frameworks](agent-runtime-framework-research.md),
[libraries](agent-runtime-library-research.md),
[durability](agent-runtime-durability-research.md) and
[lessons](agent-runtime-antipattern-register.md).
The [modular synthesis](../architecture/agent-runtime-modular-research.md),
[experiments](agent-runtime-modular-architecture-spikes.md) and
[review record](agent-runtime-modular-research-review.md) retain Runtime ownership.
Historical source pins, review identities and qualified evidence are not rewritten
as a new campaign. These reciprocal routes preserve the original local metadata,
IDs and every original heading anchor. Future shortening requires a verified
inbound-reference inventory and retained redirects or anchors; no source body is
removed by this change.

This delivery adds documentation only: zero production implementation lines.
Future estimates belong to the reviewed seam inventory. Capacity work is counted
inside C0-C3; existing S1-S5/feed/native work is not charged a second time as a
research integration delta. Count production integration, tests, configuration
and platform/release work separately before accepting an implementation estimate.

## Promotion rule

Accepted ADRs, exact adoption profiles and the existing readiness/qualification
process own promotion. This proposal qualifies no profile and accepts no new
contract. Central research cannot change those owners by publication. Resolve a
real semantic conflict through the owning successor process; retain independent
ordinary-runtime delivery while the separate fleet envelope is qualified.

## AgentField follow-through (2026-11-30)

The [pinned AgentField audit](https://github.com/agent-teams-ai/engineering-research/blob/253e4308d916064d91f8651b07cfda46c43653c6/docs/competitors/competitor-watchlist.md#agentfield-targeted-source-audit-2026-11-30)
retains twelve positive patterns, twelve antipatterns and ten counterexamples
with exact upstream source references. This maps only technical Runtime
applicability to ordinary v3 S1-S5 and separate capacity C0-C3. The current
donor implementation is historical evidence, not the rewrite baseline;
retain the existing native-team custody split and owner admission gates.
The initial linked audit is source-only; the later pinned refinements below
retain the separately executed competitor experiments and their limits.
This documentation change runs no new upstream experiment and qualifies
no Runtime capability or active-worker fleet.

| Finding and priority | Existing owner / delivery | Proposed rejecting evidence |
| --- | --- | --- |
| P0, AF-A03/A04/E01 | Ordinary operation, dispatch, persistence and [execution generation](../architecture/execution-generation-model.md) | AgentField's inspected TS harness retries the entire prompt on error text; restart from first line reuses equal input/context outputs, not stack state. Kill after provider acceptance or external effect but before receipt; reconcile original identity without resend. Distinguish partial output, terminal result, cancellation, cleanup and unknown acceptance. |
| P0, AF-A01/A02/A05/E02 | C0-C3 and native custody | Upstream in-memory admission/Hub state and recommended single replica per node ID/version are counterexamples. Two workers under one profile/version, worker partition, reboot, re-registration, lost lease and late output must not duplicate dispatch or release capacity before physical fencing. No new supervisor or copied process manager. |
| P0, AF-P04/E03 | [Capacity admission](../architecture/capacity-admission-delivery-plan.md), C1/C2 | Separate pending/active count and bytes, technical lease and global budget authority. Test same-tenant load, blocked prefix, nested parent waiting for child, independent control reserve and cross-pool quota conservation. Product descendant/depth/cost policy is Orchestrator-owned input, not AR business policy. |
| P0, AF-P06/A08/E04 | Existing ordinary session/permission and observation contracts | Python pending pause futures are in memory alongside server-persisted metadata. Durable approval does not prove durable continuation. Test crash while parked, duplicate/late answer, cutoff, wrong scope and release of scarce permits. Provider-native reply acceptance remains technical; product questions/continuation remain with Orchestrator. |
| P0, AF-A06/A07/A10/E05 | Runtime Security, Provider Access, native custody | Explicit no-match denial, grant generations, secret references and containment stay authoritative. Upstream provider auto flags and process-local signature cache do not replace these. Reject bypass, cross-tenant, stale/expired grant and replay after reboot; no real credentials. |
| P1, AF-P07/A09/E08 | Ordinary provider capability/adapter, public SDK | Investigate concise harness DX, doctor/availability, native structured output and common error result. Inspected upstream schema helper returns raw parsed data for schemas lacking a parse method; validate against versioned schema explicitly. Bound artifacts, isolate paths, reject stale/symlink output, unknown option and partial exit. Do not copy native process lifecycle, auto-install/hidden fallback or blindly use provider flags. |
| P1, AF-P05/E02/E07 | [Communication boundaries](../architecture/communication-boundaries.md) and existing connectivity owner | Outbound node connector is a reference, not transport selection. Prove authenticated enrollment, protocol negotiation, durable feed cursor/replay, boot/generation fence and safe reconnect. Separate output/telemetry from authoritative observations; graph belongs to consumer. |
| P2, AF-P08/P10/E09/E10 | Runtime configuration/operation evidence owners | Preserve pinned activation/provider binding across ordinary execution; changed profile requires explicit authorized transition. Optional signed receipts must bind the correct technical facts without changing authority or duplicating native custody receipts. |

Keep the [accepted foundation](../architecture/architecture-foundation.md),
the [readiness register](../architecture/readiness.md) and the separate
capacity program. Reconcile existing tests before adding one new fixture.
Benchmark claims on registration or synthetic function overhead cannot
qualify simultaneous real agent sessions, custody, or fleet recovery.
Investigate additional SDK/adapter paths before generalizing observed
limitations across languages or providers. The central record contains
conditional comparative scores, production/test LOC ranges and research
stop criteria; estimate only uncovered owner-local work and keep the
ordinary and capacity estimates separate. No AgentField dependency,
parallel allocator, new provider ABI or release gate is admitted here.
Zero production lines in this documentation change.

### Deeper verification and owner follow-through

The [second pinned source review](https://github.com/agent-teams-ai/engineering-research/blob/3b8f8648a78e68292bf5cff64ace0373f69083f4/docs/competitors/competitor-watchlist.md#agentfield-deeper-verification-2026-11-30)
contains AF-R01-R08, thirty immutable source references, eight executed
isolated algorithm probes, counterevidence, alternatives and remaining
real-system E2E experiments. The extracted Go probe is not an upstream
server run or product qualification.

AF-R01 confirms the isolated canonicalizer collapses distinct large integers and duplicate keys; reject
lossy digest inputs before the owner receipt, distinguish equal payload from effect identity and
reconcile unknown acceptance. AF-R03 confirms two independent limiter instances can each grant the same
node and independent signature caches do not share state. Keep durable capacity conservation, technical
generations and scoped receiver enforcement. AF-R04 inspected all three SDK waiters: persistence of
answer and polling while a waiter survives do not prove process-death recovery. AF-R02/R06 require pinned
activation, explicit disabled eligibility, boot-specific enrollment and durable outstanding-intent
reconstruction. AF-R05/R07/R08 reinforce trusted key identity, strict result schema and bounds, scoped
verified principal, no permissive fallback. Map only uncovered scenarios to S1-S5 or separate C0-C3; no
AgentField dependency, native custody replacement or new release gate.

Reconcile against current owner tests before any implementation. The
central record explicitly keeps unverified deployment behavior open.
Zero production changes; no adopted ADR, dependency or qualification.

### Retained evidence and owner gap reconciliation

The [third pinned review](https://github.com/agent-teams-ai/engineering-research/blob/d55ef151e3d0f12840764ee6e07041f24e43c7a2/docs/competitors/competitor-watchlist.md#agentfield-evidence-reconciliation-and-owner-gap-review-2026-11-30)
retains the previous eight and eight further executed isolated cases,
exact source/log Git blobs and the current owner evidence inventory.
All 16 cases passed their observation or control assertions, not an
upstream server or product E2E. No existing qualification is promoted.

The new source-extract approval probes reproduce stale explicit round
fallback and request/execution mismatch; the callback transport must not
reinterpret a conflicting request identity as a current native permission.
Preserve exact provider operation and generation, the original receipt,
and current cutoff; do not create a product-question owner in AR. The
inspected TS harness can report successful parsed output despite a raw
provider error, and accepts plain JSON without schema validation; the Go
runner has additional schema enforcement. Keep output validity, provider
terminal status, effects and artifact custody independent. Existing
PostgreSQL fresh-process recovery, egress adversarial tests and Stage K
scoped capacity evidence cover important owner-local cases. The residual
work is actual cross-host allocation, re-registration/activation fencing
and provider-native continuation qualification inside S1-S5/C0-C3, not
a new scheduler, custody owner or runtime implementation.

Use the existing owner slices and negative tests for remaining real-system
qualification. No new dependency, production change or accepted decision.

### Structured-output evidence refinement

The [cross-SDK source verification](https://github.com/agent-teams-ai/engineering-research/blob/7995274a249ec21abddf05b9b088e3641cd5a1e9/docs/competitors/competitor-watchlist.md#agentfield-cross-sdk-structured-output-contract-verification-2026-11-30)
retains 14 additional isolated cases and exact source/log identities.
Plain JSON Schema objects bypass validation in the inspected TypeScript
and Python paths, and malformed JSON repair can change quoted string
content. The TypeScript runner can report parsed success despite a raw
provider failure. The inspected Go path has additional schema enforcement
when a destination is provided. Preserve provider terminal outcome,
artifact bytes/provenance and schema validation, and effect reconciliation
as separate facts. A repaired artifact is a derivation, not the original
receipt. Optional model-based formatting requires its own current egress
and usage authority; no implicit full execution replay or promotion of
partial output to successful completion. Reuse existing Runtime, Provider
Access and artifact owners. These are source-extract observations, not
product E2E or adoption of the research toolchain. No new production
subsystem or release gate is introduced.

### Delivery and observation evidence refinement

The [relay and delivery verification](https://github.com/agent-teams-ai/engineering-research/blob/62f578ed254c5211659e8fc9f12a3b0a1e9aad57/docs/competitors/competitor-watchlist.md#agentfield-durable-relay-and-webhook-delivery-verification-2026-11-30)
contains seven additional isolated SQL assertions and a retained
child-process claim-exit experiment. The complete shared dossier has
53 isolated cases; it is not a full upstream server or product E2E.

The upstream remote transport also has a separate SQL transcript relay
and durable first-owner record; the command Hub and producer pending
buffer are not equivalent to that relay. Keep this positive distinction.
The SQLite fixture confirms retained ordered data and exact resend
deduplication, but conflicting sequence payloads are ignored and a
deleted acknowledged entry can be inserted again after loss of the
in-memory watermark. Preserve the existing observation feed with
explicit stream identity, exact payload, cursor and gap semantics.
A transcript retention policy and transport acknowledgement cannot
erase or establish authoritative operation, effect or custody receipts.
No parallel observation engine is proposed.

Use the existing owner qualification for the remaining real-system
experiments. No production change or new release gate is introduced.

### Released-server evidence refinement

The [released-server verification](https://github.com/agent-teams-ai/engineering-research/blob/ea134a9cf6916080edecde8a0f388d740c058edf/docs/competitors/competitor-watchlist.md#agentfield-released-server-verification-2026-11-30)
retains the hash-verified AgentField v0.1.147 binary identity, three
successful local HTTP experiment scripts and five real-server scenario
groups, separately from the 53 isolated cases. The earlier inability
to acquire the binary is resolved. The control plane and SQLite were
real; worker and receiver were synthetic loopback fixtures.

The actual released-server test confirms relay retention across a
controller process kill and restart, first-write behavior for conflicting
sequence data, a 403 for a different named owner, and acceptance of
an already acknowledged sequence after the in-memory watermark is
lost. This is the documented subscriber-deduplication tradeoff, not
proof of physical custody or shared-tenant authorization. The actual
delivery test also distinguishes a received HTTP callback from its
persisted delivery receipt. Preserve existing technical operation,
observation, effect and provider continuation owners. No new feed,
scheduler or native custody replacement is proposed.

The initial released-server profile did not cover multi-controller
PostgreSQL, real provider continuation or shared-tenant qualification.
Later sections refine the PostgreSQL evidence. This document
promotes only the competitor evidence class for the tested scenarios;
no qualification of our product, new decision or release gate follows.

### Released replay and Memory evidence refinement

The [nested replay experiment](https://github.com/agent-teams-ai/engineering-research/blob/0db211120c59078fdcca68de82ec971925084192/docs/competitors/competitor-watchlist.md#af-l06--actual-nested-replay-and-occurrence-identity)
confirms distinct equal-input child occurrences can reuse the first
original result in the released controller. Preserve distinct
technical operation/effect identity and existing reconciliation.
Do not treat equal inputs as proof that an external effect is a retry.

The [Memory authority experiment](https://github.com/agent-teams-ai/engineering-research/blob/0db211120c59078fdcca68de82ec971925084192/docs/competitors/competitor-watchlist.md#af-l07--actual-memory-scope-and-caller-identity-boundaries)
adds 32 HTTP assertions on two local authorization profiles.
Actor-scope ownership and wildcard history checks are useful
controls, but explicit session/workflow reads and history retain
shared selector semantics. Unsigned API-key clients may assert
identity even with DID request authentication enabled. Preserve
verified scoped grants and tenant/session/Run bindings at existing
Runtime observation and Agent Context boundaries; a locator, event
cursor or historical participation does not confer current authority.
No independently authenticated tenant, provider continuation or
multi-host qualification is implied. No new dependency or gate.

### Released signed DID evidence refinement

The [signed DID experiment](https://github.com/agent-teams-ai/engineering-research/blob/8311cc73702c94458e8a2483956d78dae7b03c2d/docs/competitors/competitor-watchlist.md#af-l08--actual-signed-did-request-and-memory-scope-boundaries)
adds 14 passing HTTP assertions on the verified release. Verified
DID precedence, body tampering rejection, timestamp checks and
same-process signature replay rejection are positive controls.
Two separately signed synthetic agent identities using one shared
API key still share session-scoped access. This is not an
independently credentialed tenant test or a signature bypass.

At existing Runtime and Agent Context boundaries, bind verified
principal and current scoped authority to the intended operation;
a session selector or historic proof is not a grant.
Cross-process replay, resource-selector binding and DID revocation
are open qualification questions. No new dependency, adopted
architecture decision, product qualification or gate follows.

### Released worker replacement and crash evidence refinement

The [worker replacement experiment](https://github.com/agent-teams-ai/engineering-research/blob/35c858927d075a4a3c3db371a13f98d2e5d36c59/docs/competitors/competitor-watchlist.md#af-l09--live-worker-replacement-and-terminal-state-divergence)
reproduced a stale worker's late completion changing an orphaned
execution from failed to succeeded. The workflow state machine
rejected that transition and both persisted rows diverged.
The [timer](https://github.com/agent-teams-ai/engineering-research/blob/35c858927d075a4a3c3db371a13f98d2e5d36c59/docs/competitors/competitor-watchlist.md#af-l10--controller-crash-during-deferred-orphan-reap)
and [queue](https://github.com/agent-teams-ai/engineering-research/blob/35c858927d075a4a3c3db371a13f98d2e5d36c59/docs/competitors/competitor-watchlist.md#af-l11--accepted-queue-after-hard-controller-crash)
experiments show additional lost dispatch or recovery progress
in the tested single-controller SQLite profile.

Preserve the existing custody, execution-generation and
effect-receipt invariants: replacement registration does not
prove old-process death. Require current fencing at terminal
receipt commit, never overwrite authoritative terminal state
with stale results, and distinguish a late observation from
an accepted result. Verify the persisted receipt and derived
projection as well as the API status. Test crash windows before
and after dispatch and the exact unknown-effect reconciliation.
No new custody owner, dependency or product qualification.

### Released automatic recovery and shared capacity evidence

The [automatic handoff experiment](https://github.com/agent-teams-ai/engineering-research/blob/c7e3bdb8b8abb480a8dd419688abac789b166a3c/docs/competitors/competitor-watchlist.md#af-l12--automatic-handoff-before-old-worker-completion)
observed a new Run succeeding before the old worker settled.
The old execution then reported success while its workflow stayed
failed. Early completion before the grace deadline correctly
prevented automatic restart.

The [shared PostgreSQL admission experiment](https://github.com/agent-teams-ai/engineering-research/blob/c7e3bdb8b8abb480a8dd419688abac789b166a3c/docs/competitors/competitor-watchlist.md#af-l13--shared-postgresql-and-per-controller-admission)
confirmed two real controllers each accepting one held invocation
of the same agent, despite each local limit being one. Both
rejected further local admissions and restored capacity after
completion. The knob is process-local, not a fleet-wide budget.

The [concurrent automatic handoff experiment](https://github.com/agent-teams-ai/engineering-research/blob/c7e3bdb8b8abb480a8dd419688abac789b166a3c/docs/competitors/competitor-watchlist.md#af-l14--concurrent-automatic-handoff-on-shared-postgresql)
used an intentional SQL timing barrier in a disposable database.
Both controllers dispatched successors before the source forward
pointer was committed. Both successors succeeded with distinct
Run IDs and the same source and attempt number; only one source
pointer remained visible. This reproduces the documented upstream
limitation, not an uninstrumented race frequency or actual duplicate
external provider effect.

Preserve the existing execution-generation, custody and effect
receipt contracts. Require a unique durable recovery claim before
dispatch, fence late completion, and reconcile uncertain effect
acceptance instead of repeating the operation. Test concurrent
recovery with shared PostgreSQL, delayed pointer persistence,
both lineage directions and real worker invocation counts.
Separate process-local throttles from shared reservation at its owner.
The two-controller tests ran on one hosted Linux runner with real
PostgreSQL 16.16 and a hash-verified v0.1.147 binary. Network
partitions, independent tenants and native provider continuation
remain separate qualifications. No production change, dependency,
new architecture decision or release gate is introduced.

## Paradev implementation reference (2026-12-02; advisory)

[Central source-pinned research dossier](https://github.com/agent-teams-ai/engineering-research/blob/bac02d07ee3bce3a0b4b2efd318ce0510c9597e7/docs/competitors/competitor-watchlist.md#paradev-targeted-source-audit-2026-12-02) (PD-01–05/07/09/10/12–15/18). Temporal session workflow, host/PTY supervision, journal/replay, remote placement and sandbox wake/recovery, provider adapters and context continuity. Preserve ordinary S1–S5 versus C0–C3, runtime execution authority and containment; compare existing conformance evidence before any transfer. Upstream workflow retries and worktrees do not prove exactly-once effects, physical isolation or fleet capacity.

Reference only: inspected source and documented claims, no executed competitor benchmark or adoption. First reconcile current owner evidence; preserve accepted decisions, existing gates, and smallest real consumer scope. Review counterexamples and independent evidence before changing any contract. No new implementation is authorized by this link.

## Native harness calibration review (2026-12-09)

**AI-assisted advisory source review for owner/local follow-through.** Inspected
Runtime main `7960ced3c4bd3d7d367ea42e311045c677c01ba4`; compared
Orchestrator main `e53033ba354cb7d312a15e2d409695b46f641e01`.
Source: Lance Martin, [Unhobbling agent harnesses](https://claude.dev/blog/unhobbling-agent-harnesses/),
2026-12-08. The vendor's cost comparisons use deliberately injected cognitive
restrictions and a narrow support-ticket workload on particular Claude models.
Different models and partially reused proof artifacts confound the larger
mathematical-work example. Do not extrapolate the percentages to coding,
different providers, or Agent Teams. The article explicitly preserves hard
limits and useful narrow tools. No live comparison or new qualification was
executed here. Scores below are conditional impact (0-10), not production
incident severity; confidence describes applicability of the evidence.

### NH-01: native capabilities and product authority (8/10, medium confidence)

**Observed:** the [TEST-only Claude configuration](https://github.com/agent-teams-ai/agent-runtime/blob/7960ced3c4bd3d7d367ea42e311045c677c01ba4/experiments/interactive-provider-contract/src/claude/config.ts#L32-L48)
rejects tool prefixes Team, Task, TodoWrite, Agent, Cron and Schedule; it
selects exposed native tools explicitly. The experiment README and ADR-0091
describe a deliberately bounded profile, not an arbitrary production ban.
Claude's Agent tool (also known as Task in older SDK versions) is a real
delegation mechanism, distinct from a canonical Orchestrator Task:
[SDK subagent documentation](https://platform.claude.com/cookbook/claude-agent-sdk-01-the-chief-of-staff-agent).
Native scratch planning can also be different from durable product workflow
state. But these distinctions alone do not qualify permission, persistence,
or execution behavior.

**Counterevidence:** our retained [parallel child evidence](macos-claude-subagent-parallel-results.md)
observed forwarded child tool-use blocks without handler execution and a
parent abort followed by a late handler effect. The [stdio/roster evidence](macos-claude-subagent-stdio-results.md)
observed an extra built-in child despite programmatic roster configuration,
and duplicated effects for the same synthetic key. These findings are scoped
to their exact SDK/CLI/host fixtures; a new version is neither automatically
unsafe nor automatically safe. The current restriction is justified. Removing
it today is not recommended.

**Question:** in S3/S4 or a separately admitted ordinary provider profile, can
we preserve native scratch/planning tools and internal technical delegation
without exposing a second product Team/Task/Run writer or losing scope,
receipt, attribution, child-resource accounting and cancellation custody?
Review explicit per-capability semantics rather than globally reusing
vendor-specific prefix matching. Distinguish read-only analysis, scratch
state, background work, effectful native children, scheduling and product
coordination. Unknown or unsupported behavior remains unavailable.

**Proposed falsifiers:** same model and task, native vs wrapped with allowed
scratch/child capability; count useful completions, token/cost, duplicate
coordination and runtime overhead. Reject cross-tenant/cross-principal
delegation, built-in child escaping allowed scope, duplicate child effect,
late effect after parent abort, budget exhaustion with children and incomplete
child-tree restore. A faster run with weaker effect guarantees is not a pass.
Retain the existing technical-child owner and do not unfreeze contained-turn.

### NH-02: resource signals and model effort (7/10, medium confidence)

**Observed:** the [interactive provider port](https://github.com/agent-teams-ai/agent-runtime/blob/7960ced3c4bd3d7d367ea42e311045c677c01ba4/packages/contexts/agent-execution/src/features/interactive-agent-session/application/ports/outbound/interactive-provider-driver.ts)
has string Input, technical queue/byte/event/timeout Limits and partial or
cumulative usage. It does not itself describe a model-facing remaining-budget
signal. This is not proof that native providers, profile parameters or the
consumer never supply such information. The current SPI deliberately avoids
product accounting and vendor DTOs.

**Question:** inspect the effective provider configuration and prompt/skills
path first. Where supported, prefer native effort/model controls; compare
a scoped on-demand resource read and compact advisory updates, only if needed.
Keep output generation limit, context window, wall/elapsed deadline, technical
capacity, monetary allowance and quota distinct. Estimate and freshness must
be explicit; unknown is not zero, an estimate is not a hard cap, and a model's
guess grants nothing. Delayed cumulative usage, subscription quota visibility,
child reservations and replay/corrections can invalidate a countdown. Do not
create a second spend ledger, clock service or generic resource SPI by default.
Orchestrator OD-024 and Consumption Governance own business allowance;
Run Orchestration owns business continuation/deadline; Runtime owns technical
limits/provider materialization. Avoid leaking account/tenant information.

**Proposed falsifiers:** identical tasks with no advisory signal, accurate
signal and intentionally stale/undersized signal, under equal actual limits;
compare useful completion, premature stops, cost and handoff. Include hard
quota exhaustion, deadline expiry, late usage and cancellation while child
work exists. An advisory hint cannot bypass any enforcement or force a fake
terminal success. No universal effort enum is selected.

### NH-03: mid-turn guidance (7/10, medium confidence)

**Observed:** the scoped [interactive API](https://github.com/agent-teams-ai/agent-runtime/blob/7960ced3c4bd3d7d367ea42e311045c677c01ba4/packages/contexts/agent-execution/src/features/interactive-agent-session/contracts/interactive-session.ts)
has submit, interaction reply, interrupt and lifecycle methods, no explicit
steer method. The experiment's [input generator](https://github.com/agent-teams-ai/agent-runtime/blob/7960ced3c4bd3d7d367ea42e311045c677c01ba4/experiments/interactive-provider-contract/src/claude/session.ts#L138-L149)
waits for the active/control boundary. [ADR-0091](../decisions/0091-interactive-agent-session-synthetic-vertical-slice.md)
intentionally selects one active operation per session with durable identity
and sequential handoff. Independent replies already bypass that queue.
This is a truthful limitation of that profile, not a defect in it or proof
that every provider has the same limitation.

**Question:** for a later interactive profile, compare qualified native
steering, explicit safe-point delivery and durable next-turn delivery.
Negotiate the actual semantics; do not call queued text mid-turn steering
or interpret acknowledgement as proof of model consumption. Keep current
authority, stable message/operation identities, generation fencing,
tool/result pairing and unknown handoff reconciliation. Never interrupt an
in-flight side effect just to deliver a note. An unsupported provider
remains supported through honest fallback. Use existing provider SPI and
session ownership; no second scheduler or generic event queue is selected.

**Proposed falsifiers:** a meaningful correction while A is active, duplicate
and stale guidance, concurrent interrupt/result, pending permission reply,
restart after uncertain acceptance, and B on a separate session. Measure
time to actual delivery/observable incorporation where evidence exists,
rework, latency and retained effects. Verify no stale control reaches B,
no duplicate dispatch, no forged consumption claim and bounded fallback.

### NH-05/NH-12/NH-13: effectiveness, instructions and harness feedback

**NH-05 (8/10, high confidence for inspected scope):** scoped conformance
and provider/Host readiness are not evidence that orchestration improves
agent task success. Inventory existing evaluation data first; no matched
native-vs-wrapped comparison was located in the reviewed plans. Use existing
Engineering Research and consumer qualification, not a second benchmark
service. Compare native provider, same provider via Runtime, minimal admitted
Orchestrator, agent-selected delegation and explicit workflows. Match
model/release/effort, workspace, actual effective tools/grants, limits,
task and independent result oracle; disclose missing comparable guarantees.
Measure success/false acceptance, cost/tokens, useful progress, latency,
wake/handoff overhead and failures; retain variance and exact evidence tuples.
Test solo, complex, naturally parallel and interrupted tasks. Run changed
optional scaffolds as controlled ablations. Unsafe baselines are not winners
simply because they are faster; do not weaken mandatory validation.

**NH-12 (6/10, low confidence):** inspect actual contributed instructions,
skills and tool descriptions for redundant model-specific reasoning rituals,
force-delegation, blanket boosters, fixed step lists and repeated verification.
The repository's AGENTS/architecture authoring rules are not evidence that
the product injects them at runtime. Keep explicit user goals, rationale,
completion criteria, safety and configured process requirements; test
provider-native effort before adding more cognitive instructions. Do not
request private reasoning traces. Strong models can need less scaffolding,
but weaker models and selected workflows may benefit from it.

**NH-13 (6/10, low confidence):** investigate whether existing typed
diagnostics and the consumer's Work/Attention/failure paths let an unattended
agent report a missing tool, invalid environment, ambiguous goal or repeated
no-progress condition with redaction and durable correlation. An agent report
is not proof of failure, approval or completion. Compare existing advisory
routes before proposing a new tool; no automatic self-grant, unbounded retry
or new diagnostic service.

### Scope and disposition

Orchestrator owns semantic context selection/provenance, business coordination,
completion policy and OODA. The selected execution backend owns its native
transcript, compaction and prompt-cache policy. Runtime owns qualified
provider-specific translation, technical execution/enforcement and bounded
observations. Backend support must be qualified through the selected adapter;
a Runtime output journal is not the model input window.
No observed current production context-overhead defect is established.
Foundation-first is explicitly appropriate to the owner's large, reusable
ecosystem: separate generic libraries, qualified profiles, independent
open-source consumers and later product adoption are not cognitive overhead.
The open risk is delayed empirical feedback on model behavior; pair existing
representative fixtures and the earliest admitted real consumer in parallel.
Preserve all accepted safety and architecture boundaries, stable contracts,
provider qualification and frozen evidence. No implementation, live
credentialed run, new contract, release gate or new repository is authorized.

## Ten-pass critical follow-up (2026-12-09)

Advisory follow-up to the initial NH review; companion to
[Orchestrator PR #171](https://github.com/agent-teams-ai/agent-teams-orchestrator/pull/171).
The Orchestrator integration plan contains the full thirteen-risk matrix,
ten source/architecture/evidence passes and common evaluation protocol.
The Runtime-specific application of those passes is below. These are
ten analytical passes by one AI-assisted reviewer, not ten independent
reviewers, provider experiments or implemented conformance tests.
Inspected Runtime main `7960ced3c4bd3d7d367ea42e311045c677c01ba4` and
Orchestrator main `e53033ba354cb7d312a15e2d409695b46f641e01`; external
documentation read 2026-12-09. Current public protocol descriptions do
not qualify a pinned installed adapter. No live account or expenditure
was used.

### R1/R2 — Verify the external claim and opposing evidence

The [Unhobbling article](https://claude.dev/blog/unhobbling-agent-harnesses/)
and [underlying large team experiment](https://claude.dev/blog/safely-scaling-multi-agent-teams-with-fable-5-2/)
do not compare security-equivalent production runtimes. Their larger Lean
run retained a lead/helper hierarchy, an independently checked proof,
separate sandboxes, restricted database access, external monitoring and
prior proof fragments; an earlier structured harness helped. Preserve
hard boundaries and distinguish cognitive assistance from authority.

[Freehand](https://arxiv.org/abs/2612.02442v1) is a valuable candidate
minimal-harness comparison (shell, model-managed context and meter);
its [public implementation](https://github.com/microsoft/FreeHand)
explicitly does not sandbox commands by default. Reported performance
benefit depends on model tier. It is not a replacement for our custody,
permissions, durable operations, SDK or provider-specific harness.
The [external exploratory reproduction](https://news.sulat.com/2026/12/09/anthropic-unhobbling-agent-harnesses/)
uses 16 mock tickets and one run per cell, finds repetitive lookup costs
but little booster effect; it lacks the refund-history tool behind the
original effect and the author discloses vendor ambassador affiliations.
[Harness Sensitivity Audit](https://arxiv.org/abs/2612.06911v1)
reports benefits from targeted retry guidance on empty data as well as
harms from decoy tools. [Scaling Agent Systems](https://arxiv.org/abs/2512.08296v3)
and [MAST](https://papers.nips.cc/paper_files/paper/2025/hash/b1041e52d3be19f0a9bc491657488e4a-Abstract-Datasets_and_Benchmarks_Track.html)
support testing task-dependent specialization, coordination and verification.
The former's revision 3 covers 260 configurations across six benchmarks;
its cross-validated fit is modest, not a universal team-sizing rule.
[Harness Squared](https://arxiv.org/abs/2610.14224v1) reports improvements
from task-specific harness edits with fixed model weights, but its
[reference implementation](https://github.com/google-research/harness2)
warns about unrestricted executor networking, disabled Codex sandboxing
and possible benchmark-rubric exposure. It motivates a controlled comparison
of optional guidance, not automatic production self-modification.
None supplies our model/profile release admission or production capacity.
The strongest common conclusion is calibration, not a universal
"less structure is always better" rule.

### R3 — Inventory the exact paths, not just the public API

| Source at inspected main | Observed restriction / mechanism | Disposition |
| --- | --- | --- |
| [Interactive TEST config](https://github.com/agent-teams-ai/agent-runtime/blob/7960ced3c4bd3d7d367ea42e311045c677c01ba4/experiments/interactive-provider-contract/src/claude/config.ts#L32-L48) | Prefix deny on Team/Task/TodoWrite/Agent/Cron/Schedule, explicit tool lists, empty setting sources, strict MCP | Keep bounded experiment; investigate explicit, authorized native skills/settings and tool semantics in a different admitted profile. No unrestricted host config or credentials. |
| [Contained launch plan](https://github.com/agent-teams-ai/agent-runtime/blob/7960ced3c4bd3d7d367ea42e311045c677c01ba4/packages/contexts/agent-execution/src/features/contained-agent-turn/adapters/outbound/claude-agent-sdk/claude-agent-sdk-launch-plan.ts#L168-L209) | Read/write allowlists, one maximum turn, no session persistence, fail-closed sandbox | Frozen contained-turn guarantee. Do not edit or generalize to ordinary execution. Confirm active ordinary reachability/defaults do not inherit contained-only restrictions as accidental cognitive policy. |
| [Interactive owner](https://github.com/agent-teams-ai/agent-runtime/blob/7960ced3c4bd3d7d367ea42e311045c677c01ba4/packages/contexts/agent-execution/src/features/interactive-agent-session/application/use-cases/interactive-session-owner.ts#L142-L180) | Owner pump claims one input, commits identity before handoff; submit receives input/operation identity and content; classifies uncertain handoff rather than redispatching | This is intentional, not redundant LLM orchestration. A successor steering capability needs its own precise admission and reconciliation mapping, not another unkeyed submit. |
| [OpenCode integration](../architecture/opencode-integration.md#capability-authority) | ACP owns input/cancel when negotiated; native for history/children/reconciliation; no two mutation authorities | Existing design prevents double dispatch. A richer protocol changes capability mapping only via existing owners; do not route an unknown ACP mutation to native as fallback. |
| [Capacity plan](../architecture/capacity-admission-delivery-plan.md) | Technical control budget, durable time, fairness, parent/child permit deadlock protection | Existing resource safety mechanisms are counterevidence to "budget blind runtime"; the remaining question is model-visible advisory facts and measured completion, not a new allocator. |

Inventory the real installed launch arguments, effective config source,
native capability discovery, supported effort and context defaults, operation
route and ownership. Search-index misses do not prove no alternate path.
Compare current active ordinary path, interactive slice and frozen contained
as different guarantees; never modify frozen evidence to make a baseline
match. The actual product path must be observed before labeling a universal
limitation.

### R4 — Provider capability semantics, especially steering

| Interface / evidence | Documented or observed semantics | Required exact-profile probe (proposed) |
| --- | --- | --- |
| Codex App Server [turn/steer](https://learn.chatgpt.com/docs/app-server) | Appends input to expected active turn, not a new turn or config override; no active turn rejects | Long tool, changed/stale expected turn, interrupt racing result, lost RPC ACK; correlate the product generation and native turn; measure incorporation separately from ACK. |
| Claude SDK [retained streaming/interrupt result](macos-claude-agent-sdk-conformance-results.md#interrupt-and-abort-observations) | In the tested tuple interrupt stopped current turn but a queued second message still executed; no public cancel-queued argument | Distinguish queue insert, turn delivery, interrupt current, stop all and physical cleanup; ensure a stopped product Run cannot wake from an already queued input. |
| Claude Managed Agents [events](https://platform.claude.com/docs/en/managed-agents/events-and-streaming) | Different session API; interrupt processing can wait for tool completion; open workflow runs have distinct behavior | Not a claim about local Agent SDK. If separately selected, qualify workflow/thread closure and processed-event identity; do not infer full stop from idle or interrupt acknowledgement. |
| [ACP v1](https://github.com/agentclientprotocol/agent-client-protocol/blob/main/docs/protocol/v1/prompt-turn.mdx) | Prompt turn is a full interaction, next prompt after turn; cancel is a notification with eventual cancelled outcome | Test supported extensions and fallback separately; cancel receipt is not physical cleanup. |
| [ACP v2 migration](https://github.com/agentclientprotocol/agent-client-protocol/blob/main/docs/protocol/v2/migration.mdx) | Prompt insertion acknowledgement/message ID and foreground state separate; background work may continue after idle; inserted prompt and cancel semantics differ | Pin protocol negotiation and actual adapter support; race insert/cancel/reconnect, replay idempotency, stale generation and background work. No automatic upgrade. |
| OpenCode native vs ACP | Our ownership plan is explicit; native exact history may aid reconciliation | Probe actual selected binary/adapter; do not assume ACP v2 or third-party extension support from product name. No second mutation route. |

Do not force a common lowest-denominator agent loop or introduce a second
steering SPI. Distinguish unsupported, accepted/inserted, queued, applied
where actually observed, not delivered, unknown and stopped. These are
possible semantics to compare in the existing owner contract, not a
new agreed enum. Preserve principal provenance and receiver authorization.
Prior child/roster/abort evidence remains a hard counterexample to a
blanket "enable native subagents" recommendation.

### R5 — Resource accuracy, time and continuation

[Claude task budgets](https://platform.claude.com/docs/en/build-with-claude/task-budgets)
are native task-level pacing; provider countdown can be distorted by
decrementing remaining while resending history. [Effort](https://platform.claude.com/docs/en/build-with-claude/effort)
is a model-specific control, not a common exact token count.
[Managed session budgets](https://platform.claude.com/docs/en/managed-agents/budgets)
have a session-level budget stop and allow settlement events; thread stop
and session stop need not match. None is assumed available on subscription
or CLI providers. Avoid mirroring a vendor countdown without evidence.

Inspect runtime input/usage mapping, native config, model-specific
context size, measured vs estimated spend, cached/reasoning tokens,
queue/active/wait time, deadlines and the ownership of allowance.
A child must not independently spend the parent's entire reserved allowance;
a waiting parent must not deadlock the only permit required for its child
(existing C0-C3 obligations). A local monotonic timer after restart is not
the previous elapsed time, and provider usage may arrive after a stop.
No exposure of commercial credentials or foreign balance.

Test same enforced deadline/cost envelope with native meter, no advisory
meter, accurate advisory signal, stale/undersized signal and double-debit
negative. Record actual Work progress and whether a durable eligible
continuation exists, not whether the model says it will resume. Distinguish
turn completion, budget stop, context exhaustion, human stop, refusal,
tool failure, approval wait, unknown effect, and technical cleanup.
A human stop is never overridden to improve success statistics.
Do not introduce a global timer, quota store, mandatory clock prompt or
generic effort abstraction without demonstrated need.

### R6/R7 — Context, tool discovery and isolation

[Native context mechanisms](https://platform.claude.com/docs/en/agents-and-tools/tool-use/manage-tool-context)
address different pressures: initial tool schemas, tool-result roundtrips,
cache reuse and old tool-result blocks. Inspect actual injected segments,
required content and native compaction/skills instead of inferring from
AGENTS or docs. The experiment's empty settings sources intentionally
exclude ambient host settings; review admitted consumer-owned contributions,
not automatic exposure to personal filesystem configuration. Measure
model-visible context and token/cache effects without leaking raw prompt,
secrets or private reasoning. Do not replace native session history with
a second transcript or count provider cache as reusable memory. Preserve
Orchestrator semantic context, current scope, provenance and deletion.

The [AgentDojo study](https://arxiv.org/abs/2406.13352) and our scoped
Claude child-effect evidence justify keeping genuine boundaries for
general tools. Compare native scratch/analysis, narrow typed tools,
native discovery, and a scoped catalog with decoys; determine overlap
by semantics rather than names. Qualify tool selection and capability
visibility separately from effective authorization, receiver enforcement,
egress/custody and actual effect. Test stale tool descriptors during hot
update, missing required tool, invalid args, explicit error vs empty
success, revoked scope, duplicated effect and untrusted returned content.
No arbitrary shell/SQL access to canonical product or runtime state;
a generic script must still cross each owning effect boundary.

### R8/R9 — Product coordination and fleet/reuse trade-offs

NH-04/09/10/11 are mainly Orchestrator-owned, not provider SPI policy.
Preserve configurable user workflow, valid independent review, deterministic
tests, technical child authority and Run occupancy. Compare naturally
independent tasks and dependency-heavy sequential tasks at the same
aggregate budget. Count duplicate parent work, correlated findings,
handoff and join cost. Distinguish agent-created scratch plans from
approved product plan revisions. Runtime technical success remains
distinct from Work completion. No fixed delegation or reviewer count.

Foundation-first and standalone reusable libraries are deliberate.
[NH-07](../architecture/agent-runtime-greenfield-foundation-plan.md)
concerns time to empirical feedback, not a need to shrink the foundation.
Measure cold installation, Host boot, session attach, handoff, provider
inference, tool duration, event/receipt overhead, stop/cleanup and idle
resource cost separately. Include actual local/server role profiles and
bounded concurrent workloads, not identity count or synthetic-only
capacity as deployment evidence. Compare with the same model, release,
effective security envelope, hardware, context and task. Reuse existing
fixtures and earliest admitted real consumers. Avoid duplicate harness
implementations to run benchmarks; retain S1-S5 and C0-C3 scope separation.
No new dependency or release gate.

### R10 — Evidence plan and updated dispositions

The [shared research evaluation method](https://github.com/agent-teams-ai/engineering-research/blob/7817b6bb1383bf7b6ae0809d13a2777ef069b0b7/docs/methodology/evaluation-methodology.md)
and [agent eval methodology](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)
support separating observed environment state from transcript claims.
Begin with model-free inventory and adversarial conformance; use existing
provider/consumer tests. Then propose a paired bounded pilot using
disposable task snapshots, independent oracles, unchanged-harness repeats
and same model/version/effort/tools/grants/limits. Compare native,
Runtime and minimal admitted Orchestrator; only then ablate individual
cognitive interventions. Whole-profile comparison if guarantees differ.
Include weaker and frontier profiles where authorized; don't average
over provider-specific behavior. Include all failed, timeout, unsupported,
stopped and unknown cases in denominators. Retain negative safety outcomes,
success and cost/time per successful task, provider usage, latency and
uncertainty; report paired differences clustered by task, not each retry
as independent. Decide minimum meaningful effect before confirmation,
size follow-up from pilot and approved budget, and avoid using holdout
results to tune the harness. Do not demand universal "native parity" as
a gate: stronger security/durability can justify measured overhead.

| Risk | Latest conditional severity / confidence | Runtime action for later review, not implementation |
| --- | --- | --- |
| NH-01 | 8/10 / medium | Confirm profile reachability and per-capability semantics; retain TEST and contained restrictions; qualify allowed child/scratch behavior. |
| NH-02 | 7/10 / medium | Inspect actual native resource mapping, freshness, double-counting and safe stop/continuation. |
| NH-03 | 7/10 / medium-high scoped evidence | Exact-version steering/insertion/cancel probes; no assumption a provider implements the latest ACP version. |
| NH-04 | 7/10 / medium | Trace external activation vs native turn; optimize redundant work only at existing owner seams. |
| NH-05 | 8/10 / high within reviewed scope | Find existing matched evidence; propose pilot with independent outcomes, not another evaluator service. |
| NH-06 | 6/10 / medium-low | Inspect effective context; avoid repeated native summary, retain required semantic provenance and disclosure. |
| NH-07 | 4/10 / medium | Preserve foundation and reusable SDKs; measure feedback cycle and use admitted consumers in parallel. |
| NH-08 | 6/10 / medium-low | Inventory overlapping tool definitions, test authorized discovery and scratch tooling; no product DB bypass. |
| NH-09 | 6/10 / medium | Distinguish mandatory authority and verification from optional quality review; test targeted retry vs redundant unchanged checks. |
| NH-10 | 5/10 / medium | Preserve native planning and explicit selected product workflow; no second plan engine. |
| NH-11 | 2/10 / high counterevidence | No forced hierarchy established; preserve technical child distinction and user-selected Teams. |
| NH-12 | 6/10 / low | Audit actual prompt/skills/effort and default instructions for each exact model/profile; remove only demonstrably redundant cognitive rules. |
| NH-13 | 6/10 / low | Test native diagnostics, missing dependency, empty success, and no-progress reports reaching owning Work; no fake terminal truth or automatic loops. |

The follow-up supersedes only the earlier severity estimates, not an
accepted ADR or delivery scope. Native capability restrictions in scoped
profiles are confirmed; harm to general ordinary execution is conditional.
We have not established a current production anti-pattern requiring a
behavior change. Retain exact negative evidence, accepted safety and
durability boundaries, frozen contained-turn, public SPI ownership,
Foundation-first and release qualification. No live experiment executed,
implementation assigned, new SDK/service selected or acceptance gate added.

### Local follow-through: exact-profile evidence first

Use the existing S1-S5, interactive and C0-C3 owning plans; the matching
Orchestrator research matrix is the cross-product disposition list. Before
proposing any code, read the actual selected composition and identify the
exact installed provider tuple. Record launch argv and effective config
without credentials, provider capability evidence, actual exposed tools,
enforced permission profile, observed handoff/control semantics, and
which owner persists each result. Compare the ordinary path separately
from TEST and frozen contained-turn. Absence of a field in one SPI is not
proof of a missing provider-native behavior. Mark a missing route as
unsupported or unobserved, never simulated success.

The first model-free evidence should identify exact selected defaults
(NH-01/02/03), actual context/tool contributions and diagnostics
(NH-06/08/12/13), and a trace of lifecycle boundaries and control costs
(NH-04/07). Reuse the existing negative fixtures for stale generations,
unknown handoffs, scope, child effects and cancellation. Only then consider
the paired task corpus from NH-05 and the Orchestrator plan to determine
whether optional cognitive changes help or harm (NH-09/10/11). No new
release gate, live provider run or automatic upgrade is implied.

The vendor prompt/harness audit commands described in the original article
can serve as optional advisory source inspection on disposable sanitized
input, with reviewed exact tool versions and authorized account. They were
not executed here; a tool-generated suggestion is not proof of regression.
In particular, never apply edits to frozen contained-turn, accepted ADRs,
effective authorization, custody, resource enforcement or executing release
identities automatically. For adaptive guidance, compare a reviewed static
change and a proposed change using existing module/extension and consumer
qualification routes; include the cost of the proposing and probing models,
retain rejected edits and independently verify the selected result. Do not
build an agent-controlled activation path, another policy engine or a new
harness owner. Keep Foundation-first, native capabilities and the independent
SDK/lifecycle boundaries intact.

## Deeper ordinary execution and coding evidence (2026-12-09)

This follow-up refines NH-01 through NH-13 where the inspected ordinary
execution path supplies more direct evidence. It is an advisory review of
main `7960ced3c4bd3d7d367ea42e311045c677c01ba4`, not an executed provider comparison or a change to
the delivery scope. Preserve ADR-0090 and the frozen contained-turn path.

### Exact ordinary path, not the experiment alone

The [ordinary Host](https://github.com/agent-teams-ai/agent-runtime/blob/7960ced3c4bd3d7d367ea42e311045c677c01ba4/packages/apps/embedded-runtime/src/features/ordinary-session-runtime/composition/ordinary-agent-runtime-host.ts#L16-L87)
selects Codex, a specific authority profile and the actual ordinary adapter.
The [release recipe](https://github.com/agent-teams-ai/agent-runtime/blob/7960ced3c4bd3d7d367ea42e311045c677c01ba4/packages/contexts/agent-execution/src/features/contained-agent-turn/adapters/outbound/ordinary-codex/ordinary-codex-config.ts#L8-L42)
pins the model, disables the listed native features (including multi-agent,
plugins, hooks and memory), excludes project instruction loading and turns
off history persistence. Its [launch and readback checks](https://github.com/agent-teams-ai/agent-runtime/blob/7960ced3c4bd3d7d367ea42e311045c677c01ba4/packages/contexts/agent-execution/src/features/contained-agent-turn/adapters/outbound/ordinary-codex/ordinary-codex-config.ts#L71-L123)
bind the actual binary and effective configuration. The
[provider](https://github.com/agent-teams-ai/agent-runtime/blob/7960ced3c4bd3d7d367ea42e311045c677c01ba4/packages/contexts/agent-execution/src/features/contained-agent-turn/adapters/outbound/ordinary-codex/ordinary-codex-provider.ts#L71-L124)
starts a fresh ephemeral thread, sends one start request and drains the
transport. One protocol turn can contain many model and tool exchanges;
it is not a one-call inference budget. The ordinary adapter is active
ordinary code despite its enclosing directory name.

These are confirmed limits of the named ordinary route, not a defect in
[ADR-0090](../decisions/0090-ordinary-user-session-codex-execution-profile.md).
The separate interactive Host binds an injected provider driver; that
contract does not prove any particular native adapter has been deployed.
The risk is carrying all narrow first-profile exclusions into later
ordinary or interactive profiles as a universal feature policy (NH-01:
8/10, high confidence in the scoped source facts, medium confidence in
the conditional product risk). S5-RELEASE already plans an exact release
record and per-consumer configuration. Do not invent another registry.

Separate exact executable/protocol compatibility from selected model and
effort, allowed product capabilities, workspace access, provider account,
session persistence and optional cognitive features. A verified release
may support a capability that a particular profile forbids. A setting
observed in a file may still be ineffective or unavailable at runtime.
Do not enable ambient host settings, allow arbitrary feature switches or
silently promote an unknown profile. Compare an exact supported native
feature in a separately admitted profile only when its actual authority,
child ownership and effect evidence are qualified.

Additional static readback checked ten source assertions at the pinned
main: Host selection; fixed model and thirteen disabled keys; project
document and history settings; one start with an ephemeral thread;
accepted multi-exchange turn semantics; deadline arithmetic; passive
event and terminal output mapping; existing rate-limit and unknown-RPC
test definitions; planned release fields; and proposed status of
ADR-0094/0099/0102. All ten matched the inspected text. This is a source
assertion result only, not a compiled test or evidence of actual provider
behavior. The [ordinary provider suite](https://github.com/agent-teams-ai/agent-runtime/blob/7960ced3c4bd3d7d367ea42e311045c677c01ba4/packages/contexts/agent-execution/tests/features/contained-agent-turn/ordinary-codex.test.ts)
already defines negative cases for foreign scope, unknown replies, retry
intent, unclosed items and rate-limit notices. The
[ordinary assembly suite](https://github.com/agent-teams-ai/agent-runtime/blob/7960ced3c4bd3d7d367ea42e311045c677c01ba4/packages/apps/embedded-runtime/tests/package/ordinary-runtime-assembly.test.ts)
also checks the selected seven ports and no provider launch or auth
capture at Host construction. Reuse them rather than introduce another
harness test layer. Their existence is not a timing or live qualification
claim.

### Deadlines, observation and failure

The [ordinary engine](https://github.com/agent-teams-ai/agent-runtime/blob/7960ced3c4bd3d7d367ea42e311045c677c01ba4/packages/contexts/agent-execution/src/features/contained-agent-turn/application/ordinary-engine.ts#L26-L79)
rejects grants with less than the required closing margin, limits them to
60 seconds in this route, and selects a monotonic execution deadline at
most 45 seconds away, further bounded by remaining grant time minus the
10-second margin. Workspace and credential preparation precede deadline
selection, and process reservation/start consumes part of that time. This
does not establish the deadline seen by a model, physical stop time, or
a general limit for all V3 operations. It makes NH-02 a concrete question
for longer work, not a reason to increase grant TTL without an authority
and cleanup review. An expired grant is not a normal task-budget hint.

A [protocol handler](https://github.com/agent-teams-ai/agent-runtime/blob/7960ced3c4bd3d7d367ea42e311045c677c01ba4/packages/contexts/agent-execution/src/features/contained-agent-turn/adapters/outbound/ordinary-codex/ordinary-codex-protocol.ts#L223-L230)
accepts a token-usage notification as passive and does not publish a usage
fact from that branch. The provider emits selected assistant and diagnostic
outputs after transport drain. Do not infer model spend from those outputs
or assert that other observation paths are absent. Inspect the authorized
usage path and native meter before adding a contract. The existing proposed
[ADR-0099](../decisions/0099-published-provider-allowance-window-observation.md)
already describes a read-only provider allowance window with binding and
freshness, explicitly not a reservation. Proposed
[ADR-0094](../decisions/0094-published-person-actionable-failure-classification.md)
already addresses failure and verification without a model turn. Proposed
[ADR-0102](../decisions/0102-provider-permission-option-mapping.md)
addresses provider-specific permission scope, including persistent grants.
They are relevant existing decision routes, not accepted implementation
or qualification. NH-02 and NH-13 should refine these routes rather than
create another quota or failure service.

In a model-free fixture, vary preparation delay, grant expiry, wall-clock
change, expired/stale allowance, pending child work and transport timeout.
Check no late launch, no fabricated remaining allowance, explicit uncertain
effect, unchanged stop intent and correct resource cleanup. In a separately
authorized live comparison, include a task that requires longer work.
Distinguish time waiting for admission, actual agent time, time until
authority cutoff and closing time. Compare advice versus no advice under
the same hard limits; no arbitrary increase in time or cost is selected.

### Coding-specific external evidence

The [coding harness cost study](https://arxiv.org/abs/2612.05657v1)
(3 December 2026) compares eight models and three widely used harnesses
on four public task sets. It reports material costs from repeated input
context, unused tool schemas and optional delegation; earlier compaction
also sometimes worsens outcomes. Its methods bypass some native permission
checks and do not measure security or real interactive sessions. Thus it
supports cost attribution for NH-05/06/08/09/11/12, not replacing native
harnesses with a shell loop or removing runtime authority checks.
Use the exact selected model and actual API route; native versus translated
model APIs may differ. No statistically detectable difference is not proof
of equivalence.

The [coding harness component study](https://arxiv.org/abs/2609.20804v1)
(17 September 2026) compares 176 matched settings. Planning may save
cost for stronger models and help weaker models finish; small context
windows benefit from active context management, and specialized tools
help models with weaker shell skills. It contradicts universal removal
of planning and context handling. The appropriate optional guidance is
model, task and budget dependent. Reuse existing profile capabilities,
rather than adding another mandatory planner or context engine.

The cost study's [full text and appendices](https://arxiv.org/html/2612.05657v1)
also distinguish short-task prefix cost from long-task accumulated
context and output, and report differences introduced by API translation.
Record native API format, account route and observed model/configuration
in the comparison, not just the selected display name. The organization's
Account Gateway already owns inference adaptation, account usage and
durable execution effects; its
[qualification reference](https://github.com/agent-teams-ai/account-gateway/blob/9e69cc135106f272b1b78be5ba430d28ad07d920/docs/reference/scalable-native-inference-implementation-and-qualification.md)
records scoped native-process, transport and requested-model evidence.
For consumers that actually select that gateway, reuse its existing
qualification and inspect capability preservation for the selected route.
Do not infer behavioral parity from model attribution or transport success,
assume that every Runtime path uses the gateway, or create a second
provider adaptation layer. No gateway change is proposed here.

The existing [ordinary protocol tests](https://github.com/agent-teams-ai/agent-runtime/blob/7960ced3c4bd3d7d367ea42e311045c677c01ba4/packages/contexts/agent-execution/tests/features/contained-agent-turn/ordinary-codex.test.ts)
cover passive account limits, item closure, framing and unknown RPC replies.
The [interactive owner tests](https://github.com/agent-teams-ai/agent-runtime/blob/7960ced3c4bd3d7d367ea42e311045c677c01ba4/packages/contexts/agent-execution/tests/features/interactive-agent-session/owner.test.ts)
cover unknown handoff, independent replies, interrupt/result races and
late effects. Reuse these as negative controls before proposing a broader
profile. They are inspected test definitions, not fresh execution evidence.
Verify whether provider-reported failure details survive the selected
normalization and readback path before claiming actionable diagnostics.
The proposed ADR-0094 remains the relevant owner decision.

For a complete operational comparison, note that the coding harness cost
study excludes infrastructure failures from valid runs and sandbox cost
from its model-token price. Our operational task denominator should retain
all assigned attempts, with a separate comparable diagnostic subset.
The [leaderboard audit](https://arxiv.org/abs/2612.00693) also requires
both models under both matched configurations before attributing a
harness effect to the model. Match provider routes and exact settings,
and avoid interpreting provider-refusal replay as reliability.
The [interactive session study](https://arxiv.org/abs/2606.29957)
suggests measuring corrective user input as well as repository outcomes,
but its turn-based simulation does not demonstrate native steering.
Test delivery and control races with the existing fixtures first;
the product comparison must also observe a changed requirement, user
stop, authorized continuation and actual artifact. No separate test
service or new mandatory workflow follows.

### Actual guidance and skill availability

The [companion Desktop and skill review](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/b1f00c7ef6925865fe9720b64911bb73da88db03/docs/research/shared-research-integration-plan.md#actual-desktop-guidance-and-skill-selection)
pins the existing Desktop source and distinguishes persistent lead
delegation rules, explicit action modes and historical bootstrap context.
The legacy prompt is not the V3 specification. Preserve actual
coordination and recovery guarantees without carrying forward every
cognitive restriction as a universal runtime rule.

For NH-01/06/08/12, distinguish a skill's installed bytes and scope from
provider discovery, eligibility, selection, delivered instructions and
executed tools. The [installer documentation](https://github.com/777genius/universal-agent-plugins/blob/005cf5e8a5ba46fa1af7978f160ecfea03d4cf8e/docs/AGENT_SKILLS_INSTALLER.md)
already records installation custody and reproducible source versions.
Runtime effective configuration, not installation alone, determines
whether a selected native harness sees a skill. The scoped Claude TEST
adapter's empty setting sources and the ordinary Codex profile's
configuration restrictions remain deliberate. Do not weaken them or
implicitly load ambient settings to obtain a benchmark result.

The [instruction following study](https://arxiv.org/abs/2608.11727)
motivates measuring actual actions when guidance conflicts with the
model's usual behavior. [Coding skill evidence](https://arxiv.org/abs/2603.15401)
and [executable skill reuse](https://arxiv.org/abs/2603.00718) also separate
relevant procedural knowledge from redundant prompt text and repeated
planning. Compare optional, scope-matched guidance and existing native
discovery before adding a new adaptation layer. Reuse deterministic
libraries and tools with qualified authority; do not treat a skill as
permission or a tool receipt as proof of correct task completion.
This adds no skill compiler, installer, prompt engine or new contract.

A separate static inspection of Runtime main
`7960ced3c4bd3d7d367ea42e311045c677c01ba4` checked ten source predicates:
ordinary Host selection, exact model and thirteen disabled flags,
project-document and history settings, one turn start and ephemeral
thread, accepted multi-exchange turn semantics, deadline arithmetic,
passive usage/plan observations and terminal output, existing unknown-RPC
and rate-limit test definitions, planned S5 release fields, and proposed
status of ADR-0094/0099/0102. All matched. This is a source readback,
not ten executed behavior tests, a live provider run or evidence of
general V3 limitations. The earlier risk scores and existing accepted
profile and qualification scope remain unchanged.

### Context recovery and instruction evidence

The [legacy delivery trace](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/38695cfdb18468b20306c2a285f739e512f0fa1a/docs/research/shared-research-integration-plan.md#instruction-delivery-compaction-and-process-compliance)
confirms a separate user-role reminder submitted by Desktop after
compaction. It carries a rebuilt standing context and board snapshot,
marks the lead active and hides ordinary status text. That is evidence
of an extra submitted turn, not a measured bill or a claim that V3
already repeats the same work. The legacy tests cover delivery guards
and cleanup, not model recall or cost. Current mode and roster changes
also need to be observed separately from the generated instruction text.

For NH-04/06/12, read the current native
[Claude instruction guide](https://claude.com/resources/articles/steering-claude-code-skills-hooks-rules-subagents-and-more)
and [Codex discovery guide](https://learn.chatgpt.com/docs/agent-configuration/agents-md)
as capability candidates, not proof of support in our installed tuples.
Persistent files, scoped rules, skills, native compaction and injected
user messages have different loading and retention semantics. A native
cache or summary is not proof that current required product context
survived. The existing
[ADR-0104](../decisions/0104-portable-continuation-context-application-design.md)
requires a separately qualified context-application route without a
model turn for its particular portable continuation profile. Do not
generalize that decision to every compaction event or imply support
where only ordinary prompt submission exists.

Compare a bounded reminder, qualified native context application and
necessary contributions at the next eligible turn only where each
option can preserve required freshness, current authority, provenance,
stop and effect guarantees. Keep product semantic context with its
existing owner and native formatting and materialization in Runtime.
Record context update versus inference request, actual delivery versus
model understanding, and unavailable versus valid empty state.
No general compaction engine or second context store is selected.

The [December 8 process study](https://arxiv.org/html/2612.12229v1)
evaluates only 14 selected mandatory rules despite a larger extracted
catalog, and its judge credits non-triggered rules. It supports
measuring applicable process requirements separately from patch success,
not trusting natural language enforcement or requiring a new model
reviewer for every action. The [January Codex study](https://arxiv.org/abs/2601.20404v1)
finds efficiency benefits from project guidance under its selected
conditions; this is contrary evidence to blanket context deletion.
Test native instruction retention and actual task actions on matched
inputs rather than assuming short prompts are better. Use current
provider and consumer fixtures first, including repeated compaction,
changed instructions, user stop and unknown delivery; no live runs
or new release gate are authorized by this note.

### Smallest useful evidence before changing behavior

- Inventory the actual selected release/profile and configuration readback,
  allowed tools, unavailable optional features, input/operation identity,
  supported session/control paths and technical output. Reuse existing
  deterministic provider doubles and installed consumer fixtures. A static
  declaration of a feature is not evidence it runs.
- Count per-call instruction, tool-schema and history input separately from
  model output, reasoning usage when reported, cache reads/writes, child
  calls, tool duration and infrastructure costs. Separate model retries
  from durable command replay and explicitly prohibited unknown-effect
  resubmission. Do not record credentials, raw private reasoning or
  sensitive prompt text. If a provider does not expose a metric, report
  it as unknown; do not fabricate token counts from byte counts.
- Compare an already admitted native baseline with the equivalent wrapped
  path first. Different safety guarantees or unavailable native features
  require a labeled whole-profile comparison. For long work, measure
  progress through several dependent changes and recovery, not just the
  final response. Keep deterministic checks and exact completion evidence.
- Inspect model-free input/output and failure traces before spending on
  behavior evaluations. Use existing Engineering Research and owner plans.
  If the actual selected profile has no issue, record that negative result.
  No new release gate, service, public contract or live run is authorized.

This refines the previous observations rather than adding a new list of
risks. Current profile limitations and future product impact remain
separate, and Foundation-first remains the ecosystem baseline.

## Context-engineering source review (2026-12-12)

The owner's [linked context-engineering article](https://x.com/xiangnong111/status/2131323608366764503)
motivates a bounded review of tool-result clearing, semantic summaries, external
exact memory and asynchronous context replacement. These are workload-dependent
techniques; the article does not establish measured benefits for Agent Teams.
This source review changes no implementation or qualification. The separately
accepted [ADR-0100](../decisions/0100-published-native-compaction-observation.md)
records only native observation semantics and transcript ownership; the Runtime
development pause otherwise remains in force.

| Technique | Applicable owner and disposition |
| --- | --- |
| Clear large tool results from model input | Selected backend, or caller-owned bounded tool responses/artifact references. Do not delete Runtime journal records to imitate native clearing. |
| Summarize while preserving semantic anchors | Backend for its private transcript; Agent Context for an explicitly managed portable basis. No universal cross-backend compactor is selected. |
| Retrieve exact external memory | Existing authorized source/artifact owner; Agent Context selects references and required coverage. A summary, cache or checkpoint is not an authoritative task ledger. |
| Replace context asynchronously | The owner that controls the actual input representation. Defer the mechanism until one qualified receiver and workload justify it; no competing background writer. |
| Optimize prompt-cache reuse | Provider-native behavior with qualified observations. Compare quality, latency and actual token/cost semantics before choosing a policy. |

At Runtime main `fa88c15e58525f6e0043e24b9c279cc6ae287450`, the
[interactive public contract](https://github.com/agent-teams-ai/agent-runtime/blob/fa88c15e58525f6e0043e24b9c279cc6ae287450/packages/contexts/agent-execution/src/features/interactive-agent-session/contracts/interactive-session.ts)
and [provider SPI](https://github.com/agent-teams-ai/agent-runtime/blob/fa88c15e58525f6e0043e24b9c279cc6ae287450/packages/contexts/agent-execution/src/features/interactive-agent-session/application/ports/outbound/interactive-provider-driver.ts)
have neither a typed compaction event nor separate no-turn context application.
The current implementations wrap Claude Agent SDK, Codex app-server and OpenCode
sessions; they do not establish a caller-owned model transcript. ADR-0104 remains
accepted design with implementation/adoption/actual receiver qualification
pending. A provider checkpoint or ordinary submit receipt is not its application
receipt, and a missing signal is not evidence that no compaction occurred.

The [Codex native mapper](https://github.com/agent-teams-ai/agent-runtime/blob/fa88c15e58525f6e0043e24b9c279cc6ae287450/packages/platform/provider-implementations/src/features/provider-session-implementation/adapters/codex-protocol/notification-mapper.ts)
reads `cachedInputTokens`, while the
[canonical usage projection](https://github.com/agent-teams-ai/agent-runtime/blob/fa88c15e58525f6e0043e24b9c279cc6ae287450/packages/platform/provider-implementations/src/features/provider-session-implementation/adapters/codex-protocol/driver-output.ts)
exposes input/output counts only. This limits observation; it does not prove
broken caching. Any future usage extension preserves reported source, scope and
counter meaning: cached tokens may already be included in total input. Do not
add overlapping counters or equate cache reads/writes, context occupancy,
billing and generation. Missing values remain unknown. Reuse existing usage
ownership rather than creating another accounting service.

If an admitted future consumer controls the actual context representation,
evaluate replacement against a fixed source revision and cutoff, preserve the
newer tail and reject stale completion. One pending summary must not overwrite
later input, source revocation or changed required instructions. Failed or timed
out preparation retains a usable prior basis or an explicit refusal. These are
candidate falsifiers for that owner, not new Runtime APIs or permission to edit
a provider-owned transcript. Product obligation recovery remains with Agent
Context/Orchestrator; a fluent summary is not proof of retained obligations.

The next assigned owner slice should qualify one actual backend path with
summary/truncation/unknown signals, missing attribution, replay and unchanged
effect evidence, then assess required-context retention in its consumer. It
must not manufacture missing provider support or turn a summary event into an
automatic inference turn. Native signals and eventual source coverage each
retain their own evidence class; no new benchmark service or release gate is
introduced by this review.
