---
id: ADR-0100
type: adr
status: accepted
owner: architecture
summary: Accepts bounded native compaction observations and transcript ownership; API implementation, adoption and provider qualification remain pending.
related:
  - ADR-0006
  - ADR-0091
  - ADR-0092
  - ADR-0104
  - runtime.architecture.architecture-program-plan
---

# ADR-0100: Published native compaction observation

Status: accepted design; implementation, adoption and provider qualification remain pending.

Original proposal: 2026-12-04, baseline `a845ed7a`. Design acceptance:
2026-12-12, under the owner's explicit delegation to resolve high-confidence
documentation decisions in the context-engineering review. This scoped
acceptance does not resume Runtime implementation or other paused work.

At inspected main `fa88c15e58525f6e0043e24b9c279cc6ae287450`, the
[interactive contract](https://github.com/agent-teams-ai/agent-runtime/blob/fa88c15e58525f6e0043e24b9c279cc6ae287450/packages/contexts/agent-execution/src/features/interactive-agent-session/contracts/interactive-session.ts)
and [provider SPI](https://github.com/agent-teams-ai/agent-runtime/blob/fa88c15e58525f6e0043e24b9c279cc6ae287450/packages/contexts/agent-execution/src/features/interactive-agent-session/application/ports/outbound/interactive-provider-driver.ts)
have no typed compaction observation. This design adds no callable API, adapter
implementation, production integration or qualified target. ADR-0091's methods
and ADR-0104's separate future no-turn application semantics remain unchanged.

## Context

Long interactive turns can outgrow the provider's context window. Provider
integrations may expose native compaction signals when older messages are
summarized or dropped. [ADR-0091](0091-interactive-agent-session-synthetic-vertical-slice.md)
already specifies canonical observations and honest unknown attribution;
its contract acceptance does not establish implementation or provider coverage.
This decision gives available compaction signals a bounded public meaning
alongside the Orchestrator's separate context-transfer loss report.

Scenario: a person tells an Agent "never touch production" at the start of a
two-hour turn. A later compaction may discard relevant context. An observation
can inform the Orchestrator's context policy, but cannot prove that this
instruction was lost or preserved, or that compaction caused a later action.

At the pinned OpenClaw revision, one eligible non-manual summarizer-timeout
branch logs a warning and selects deterministic compaction without a new
summary. Manual requests, aborts, ready summaries and non-timeout failures are
excluded from that branch
([timeout path](https://github.com/openclaw/openclaw/blob/485353819af52f29785bbbd964618bf8f56f217d/src/agents/embedded-agent-runner/compaction-session-execution.ts#L568-L602),
[summaryless boundary](https://github.com/openclaw/openclaw/blob/485353819af52f29785bbbd964618bf8f56f217d/src/agents/compaction-summary-refusal.ts#L98-L114)).
These excerpts do not establish loss of a particular instruction or global
absence of a persisted or client-visible notice.

## Decision

### Transcript ownership

The selected execution backend owns its native model transcript and native
context-editing, compaction and prompt-cache policy. Runtime owns the qualified
adapter boundary, technical session/operation identity, bounded observations
and any separately admitted technical control capability. Runtime does not add
a second model loop or rewrite a backend's private transcript through its
observation journal.

A Runtime output/audit record, provider checkpoint, portable context basis and
model input window are different artifacts. Removing a tool-result observation
from Runtime history does not establish that the backend cleared it from model
input. Context editing preserves original effect receipts and reconciliation
evidence with their existing owners.

Agent Context owns semantic source selection, provenance, validity and required
coverage. Orchestrator owns continuing Work and the decision to reapply context.
A compaction signal cannot grant tools, complete Work, repair an uncertain
effect or authorize automatic input delivery. It does not make a native
transcript portable. [ADR-0104](0104-portable-continuation-context-application-design.md)
continues to own the separate future no-turn application boundary.

### Observation

Each compaction signal accepted by a profile that declares the capability
becomes a bounded session observation through ADR-0091's existing cursor and
observation rules. It is attributed to the exact operation and generation when
proven, otherwise to the session; it is never assigned to the latest turn by
guess. It carries:

- the trigger as reported (automatic threshold, overflow, explicit request),
  or unknown when unavailable;
- token counts before and after, when reported;
- a reported grade: `summarized` (the provider reports a summary), `truncated`
  (it reports dropping content without a summary) or `unknown`;
- the observation time.

The grade describes available provider evidence, not summary quality or
instruction preservation. Missing counts are not estimated. The observation
carries no summary text or dropped content and requires no separate journal.
Before/after counts retain the provider-reported context measure; they are not
automatically billed input, cache-read tokens or newly generated output.
The runtime never reconstructs, re-injects or retries anything because of it.
Any context re-application remains an explicitly authorized Orchestrator
decision through a separately supported input or application capability under
its current authority and uncertainty rules. This decision does not accept a
steering capability or presume that required instructions survived compaction.

### Declared limits

A provider profile states which compaction signals and grades its exact
integration can qualify. Missing or unqualified support remains a declared
limitation; absence of an observation does not prove that no compaction
occurred. A signal the adapter cannot grade is `unknown`, never `summarized`.

### Liveness boundary

This decision does not accept a new silence-budget or timeout policy.
[ADR-0105](0105-interactive-turn-liveness-budgets.md) remains proposed. If a later
accepted profile uses compaction as progress, it must qualify fresh meaningful
progress and exact active-operation attribution. Replayed, stale, heartbeat-only
or unattributed signals cannot establish that progress; compaction does not
establish progress of an independently active tool.

## Consequences

- A future qualified adapter exposes compaction with its evidence limits;
  silent or unreported context loss remains unknown.
- Provider adapters must map compaction signals to the grades or declare that
  they cannot.
- The future session observation carries compaction without provider content.
- Contained-turn is unchanged.

### Alternatives and scoped estimates

The owner-delegated choice is bounded typed observation design, confidence
9/10. U is confidence in fitness, N expected reliability of consumer
interpretation within the stated evidence limits, and C maintenance complexity;
all are ordinal 1-10 judgments, with higher C worse, not measured SLAs.

| Option | U / N / C | Tradeoff and falsifier |
| --- | --- | --- |
| Accept bounded native observation semantics now | 9 / 8 / 3 | Selected. Existing observation owner carries an honest grade and attribution; an unreported or unqualified signal must remain unknown. |
| Retain diagnostics-only evidence | 6 / 5 / 2 | No dedicated meaning for consumers; a generic diagnostic must not be interpreted as a compaction or retention guarantee. |
| Defer the published design until a consumer slice | 7 / 7 / 2 | Avoids early contract detail but leaves cross-adapter semantics unsettled; later implementation must not invent inconsistent grades or attribution. |

Each option in this documentation delivery has P 0 production/integration LOC,
T 0 tests/fixtures LOC and an estimated 0.1-0.3 engineer-day for documentation
and review after the existing research. Estimate confidence is 6/10. Provider
implementation, public DTO design, deployment and qualification are excluded
and not estimated or admitted here; no current caller or storage migrates.

The strongest limitation of the selected design is a backend that reports no
usable signal. It remains supported only with its honest observation limitation.
Reuse the existing observation owner: no second compactor, journal, memory
service or production package is selected. Exact DTOs, provider support and
implementation admission remain later scoped work.

### Acceptance scenarios

1. A provider reports summary compaction: a `summarized` observation with token
   counts only when reported, attributed to the operation only when proven.
2. A provider reports dropping older content without a summary: `truncated`;
   it is never reported as summarized.
3. A provider signals compaction without saying how: `unknown`.
4. A profile that cannot signal compaction declares it; qualification records
   the absence.
5. No observation contains summary text or dropped content.
6. A compaction never causes a runtime retry or re-injection.
7. An unattributed or replayed signal is not qualified progress; a reported
   summary does not prove retention of required context.
8. A notification never deletes or rewrites Runtime effect/control/audit
   records and does not itself apply portable context.
9. Context counts and grades retain their qualified source meaning; no cache
   saving, instruction-retention or model-quality claim is inferred from them.
