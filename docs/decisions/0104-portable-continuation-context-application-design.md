---
id: ADR-0104
type: adr
status: accepted
owner: architecture
summary: Accepts bounded no-turn context application semantics for manual portable continuation; API implementation and qualification remain unadmitted.
related:
  - ADR-0003
  - ADR-0004
  - ADR-0008
  - ADR-0009
  - ADR-0010
  - ADR-0090
  - ADR-0091
---

# ADR-0104: Portable Continuation Context Application Design

Status: accepted design; implementation, adoption and qualification remain pending.

Date: 2026-12-02, using the owner's Europe/Kiev calendar. Execution evidence
retains its actual UTC timestamps.

## Context

The product owner delegated bounded technical decisions after spikes for the
first manual after-turn portable continuation from target A to a fresh target B.
This decision accepts the Runtime-owned technical application semantics needed
by that profile. It does not admit production implementation, select Runtime v3's
implementation baseline, or qualify an adapter because a fixture passes.

[ADR-0091](0091-interactive-agent-session-synthetic-vertical-slice.md) establishes
the separate interactive owner, durable admission, uncertain handoff, targeted
control, explicit restore and cleanup boundaries. The inspected source at
`be8a55df3f5cf177a08fe7e2c5492c957872cbaf` exposes
[`InteractiveSessionApi`](../../packages/contexts/agent-execution/src/features/interactive-agent-session/contracts/interactive-session.ts)
and a provider
[`Session`](../../packages/contexts/agent-execution/src/features/interactive-agent-session/application/ports/outbound/interactive-provider-driver.ts).
Neither has a separate no-turn context-application operation. An ordinary submit
receipt identifies accepted input; SDK consumption does not prove context
application, provider acceptance or turn success. Checkpoint restore preserves
the session identity and advances its generation; it is not a fresh portable
target.

The [executed research checkpoint][research] at Engineering Research commit
`0d8434bb5f75cadc0f871bc37399efa4c9a4b0a6` calls this existing owner and factory
from byte-identical source and reuses its retained store fixture. The
[Runtime receipt][runtime-results] records 49 retained test passes with one
guarded real-database skip, seven new boundary-test passes and the intended
unsafe-retry control failure. The [Context receipt][context-results] separates
the actual exported type-source/API gap from hypothetical application semantics.
The [PostgreSQL receipt][postgres-results] separately exercises the actual store
and a private SQL intent/wake prototype. These are bounded behavioral evidence,
not the general Runtime v3 implementation baseline. The research owner retains
commands, hashes, raw results, negative controls and evidence-class limitations.

This is an additive design successor to ADR-0091's enumerated interactive
capability, only for the future separately admitted application capability below.
It does not change ADR-0091's existing methods, alter its accepted bytes, widen
the frozen contained-turn or ordinary Codex profiles, or adopt the broader
proposed ADR-0006. ADR-0003 and ADR-0004 remain normative for authority, cutoff,
prevention, exact effect identity and uncertain-effect recovery.

## Decision

### Runtime owns technical application; consumers own continuity

Agent Execution owns the technical application intent, admission, target-bound
effect claim, retained outcome and readback. Trusted Host composition supplies
scope, current authority, configuration, selected provider capability and
resource custody. A qualified provider adapter performs application behind the
Runtime-owned port. Reuse the existing semantic owners and the admitted durable
store infrastructure; do not create a global context/session service, second
workflow engine, generic recovery ledger or native journal.

The consuming Orchestrator owns the continuing product Conversation, Run,
participant selection, Work meaning, predecessor obligations and the decision
that two different technical operations repeat the same business effect. Agent
Context owns assembly and required source coverage. Runtime must not import those
domain models or infer their equivalence from matching prompt text. Cross-owner
references and preconditions enter through narrow consumer adapters and published
contracts. Independent Runtime consumers acquire no Orchestrator or Temporal
dependency.

The selected first profile prepares a fresh technical target after the source
turn and its applicable predecessor barriers permit preparation. An idle UI,
completed turn, accepted cutoff or successful logical close cannot establish all
of admission fencing, output fencing, containment and effect reconciliation.
Use the exact receiver evidence in ADR-0003/0004. The synthetic owner experiment
also demonstrates that a session can close while an input remains
`reconcile_required`; closure must not clear that effect obligation.

### Application does not start the next turn

The future capability installs the selected portable context into the exact
target without accepting the next user input as history, beginning a model turn,
invoking tools, producing assistant/tool output or completing product Work. It
has its own technical operation and receipt, separate from the later Work input.
Provider-native checkpoint bytes, process state, callback grants and filesystem
state are not portable context.

Only a target with a qualified capability for these semantics is eligible. The
current inspected API is unsupported for this profile. A method stub, supplied
Boolean, ordinary submit/handoff receipt or locally fabricated application
receipt cannot make it supported. An inline-only provider remains unsupported
unless a separately accepted successor profile explicitly changes the contract;
ordinary prompt submission must not be relabelled as no-turn application.

Required content must fit the target's declared input representation and bounds.
Otherwise refuse before application; do not silently truncate, summarize or
drop required sources. Optional omissions are explicit in the assembled basis.
The selected representation preserves distinct source occurrences even when
their text is identical. Source references alone do not establish authenticity,
permission to retrieve them, or successful application. Content cannot confer
tool authority or recreate an old interaction grant.

Unexpected assistant output, tool activity or a provider-visible turn during
declared no-turn application is an anomaly. It cannot produce an applied-ready
receipt. Retain the actual observation and any uncertain effect, fence the next
handoff as necessary, and use the existing owner containment/reconciliation path.
An anomaly is not proof that nothing happened.

### Exact application binding and current authority

One admitted application binds its original command/operation identity and
canonical fingerprint to the selected context basis and target. Its applicable
technical preconditions include:

- trusted tenant, runtime-project and workspace scope, together with the
  deployment, incarnation, scope and authority guards required by ADR-0003;
- the selected technical session and target incarnation/generation through
  permitted public references, without exposing private fences or native IDs;
- the exact manifest/source basis and required-source revisions supplied by the
  owning consumer, the bounded applied payload basis, and the qualified adapter
  representation/version needed to interpret them;
- the applicable configuration, account/credential selection and authorization
  revisions, capability profile, deadline and operation-validity constraints.

These are semantic requirements, not final DTO fields or a new combined schema.
Credential material, raw private checkpoints and private native identities stay
with their owners. A history ordinal alone cannot stand for source revisions,
current instructions, required Work coverage or the exact applied content.

Check current authority when admitting application and again at the owning
effect claim. Serialize that claim with applicable close, cancellation, cutoff
and generation transitions using the existing authority boundary. Do not hold a
mutex across provider work or an interaction wait. Revocation winning first
prevents invocation; a claim winning first leaves truthful post-claim containment
and reconciliation obligations. A request delayed until after prevention must
not resurrect the original application intent.

The first-profile target has no active turn, accepted next-input queue or old
callback authority. Later Work dispatch requires the exact applicable application
evidence and current consumer/Runtime authority at its own dispatch claim. A
historical applied receipt remains evidence of what happened, but does not grant
new permission or prove readiness after source, target, configuration or authority
changes. Readback itself respects current read authority. Denied reads do not
erase retained effect truth or authorize reapplication.

### Receipts, readback and uncertainty remain separate facts

The future contract must distinguish accepted application intent, actual
technical application, rejection/unsupported capability, and uncertain outcome.
It must also distinguish a canonical effect fact from whether that fact is
currently usable for another dispatch. Exact names and wire forms belong to the
subsequent admitted public API design.

An applied receipt proves only that the qualified receiver installed the exact
selected basis on the bound target under the recorded technical preconditions
without starting a turn. It does not prove model understanding, successful Work,
future authorization or physical closure. Its provenance and receiver evidence
must support that claim; a sender-side digest alone does not.

Commit the original application intent and dispatch claim before external
invocation. Exact replay returns the original retained receipt/state without a
second application. Reuse with a conflicting fingerprint refuses. A missing or
lost admission/claim acknowledgement grants no new effect authority: query or
reconcile the same original identity. After possible receiver consumption, lost
acknowledgement stays unknown even if an admission receipt can be read back.
Never mint a new command, fresh target, model or account to turn that uncertainty
into success. Only qualified owner evidence of non-application may permit the
original effect under current policy and authority.

Readback must work independently of an observer wait and of the originating
caller process. An observer abort stops that wait, not accepted durable work.
After owner loss, reconstruct retained facts and reconcile the original
operation; checkpoint restore cannot manufacture application evidence or revive
old grants. A late positive receipt after cutoff may add historical truth but
cannot reopen admission or make a superseded target effective.

Keep receipt, validity, deduplication and retirement evidence sufficient for the
declared retry/restore horizon and ADR-0004 anti-resurrection rules. An expired
command may resolve retained evidence but cannot create a new effect. Receipt
expiry, absent projections or a shortened adapter deduplication window never turn
unknown application into known non-application. No new production retention
duration is selected here.

### Implementation admission stays separate

No public method name, published DTO, schema placement, package split, storage
migration, production feature, Host composition node or provider implementation
is admitted by this document. The existing interactive API continues to expose
its current surface. Implementation must first identify the intended Runtime
owner/profile, select and review its contracts, and satisfy the applicable
FMS/CMS, storage, dependency and package admission requirements. Historical
source is a scoped behavioral oracle, not automatic v3 adoption.

The first implementation must demonstrate the exact advertised capability with
an actual receiver. Its independent falsifiers include wrong target/generation,
changed configuration/account or required-source basis, stale authority at claim,
required-content overflow, conflicting replay, lost admission and application
acknowledgements, receiver output during no-turn application, cancellation before
and after claim, delayed original commands after prevention, readback after
restart, and stale applied evidence at later Work dispatch. Include a useful
positive control and a deliberately wrong retry or attribution control.

Source-level owner tests, synthetic adapter/SQL prototypes, packed public
contracts, actual provider context application, native custody and production
deployment each retain their own evidence class. In particular, neither a
graceful PostgreSQL restart nor a separately killed prototype worker qualifies
the missing provider application capability or a production continuation engine.

## Alternatives and bounded estimates

The comparison concerns Runtime's technical application boundary after its
intended Host, authority, storage and provider prerequisites are available. U is
confidence in fitness, N expected reliability for the stated profile, and C
implementation/maintenance complexity; each is an ordinal score from 1 to 10,
with higher C worse, not a measured SLA.

| Option | U / N / C | Conditional incremental estimate | Disposition and falsifier |
| --- | --- | --- | --- |
| Fresh target with separate no-turn application and exact receipt/readback | 9 / 8 / 6 | P 600-1,400; T 1,000-2,400; 7-16 engineer-days | Selected design. Unsupported until a real receiver demonstrates application without a model/tool turn. |
| Fresh target with context and next input combined in one effectful handoff | 6 / 7 / 5 | P 350-900; T 700-1,800; 5-11 engineer-days | Deferred successor profile. Could serve inline-only providers, but has no pre-applied context receipt and must preserve ordinary handoff uncertainty. |
| One logical technical session with replaceable provider binding incarnations | 4 / 7 / 8 | P 1,400-3,000; T 2,000-4,500; 12-25 engineer-days | Deferred wider lifecycle design. Requires new binding/feed/recovery semantics; a stale incarnation or inherited callback must never gain authority. |

P is handwritten production/integration LOC and T tests/fixtures LOC. These
low-confidence ranges cover the future Runtime owner/adapter contract and one
already qualified receiver integration. They exclude Orchestrator coordination,
Agent Context assembly, provider SDK/native capability construction, infrastructure,
existing module/role prerequisites, generated code, documentation and release
qualification. Options are alternatives, not additive estimates. This decision
adds P 0 and T 0; it makes no implementation delivery commitment.

The selected option has a real availability cost: an otherwise usable provider
may have no no-turn application capability. The narrow profile refuses that
target until qualification or an explicit successor resolves the limitation.
That is preferable to manufacturing a receipt from ordinary input consumption.
Existing native checkpoint restore remains useful under ADR-0091's exact
compatibility contract, but is not an interchangeable portable continuation.

## Consequences

Runtime has one semantic owner for future technical context application while
consumers retain product continuity, source assembly and business-effect meaning.
Durable exact identity and honest readback let consumers distinguish accepted,
applied, currently effective and unknown facts without another global service.

Unknown application may leave the continuation visibly paused. Closing a target
or receiving a duplicate command receipt does not resolve that uncertainty.
Provider/adapter qualification and the subsequent scoped API admission remain
required before this accepted design becomes a callable capability.

[research]: https://github.com/agent-teams-ai/engineering-research/blob/0d8434bb5f75cadc0f871bc37399efa4c9a4b0a6/docs/studies/agent-continuity-decision-spikes-2026-12-02.md
[runtime-results]: https://github.com/agent-teams-ai/engineering-research/blob/0d8434bb5f75cadc0f871bc37399efa4c9a4b0a6/evidence/experiments/continuity-contract-2026-12-02/runtime/results/execution.json
[context-results]: https://github.com/agent-teams-ai/engineering-research/blob/0d8434bb5f75cadc0f871bc37399efa4c9a4b0a6/evidence/experiments/continuity-contract-2026-12-02/context/results.json
[postgres-results]: https://github.com/agent-teams-ai/engineering-research/blob/0d8434bb5f75cadc0f871bc37399efa4c9a4b0a6/evidence/experiments/continuity-contract-2026-12-02/postgres/results.json
