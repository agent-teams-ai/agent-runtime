---
id: ADR-0100
type: adr
status: proposed
owner: architecture
summary: Proposes bounded observations of available provider compaction signals, with honest attribution, reported grades and declared qualification limits.
related:
  - ADR-0006
  - ADR-0091
  - ADR-0092
  - runtime.architecture.architecture-program-plan
---

# ADR-0100: Published native compaction observation

Status: proposed

Date: 2026-12-04. Baseline: `a845ed7a`. Proposed by an agent for owner
review; it changes no accepted decision, code or qualification.

## Context

Long interactive turns can outgrow the provider's context window. Provider
integrations may expose native compaction signals when older messages are
summarized or dropped. [ADR-0091](0091-interactive-agent-session-synthetic-vertical-slice.md)
already specifies canonical observations and honest unknown attribution;
its contract acceptance does not establish implementation or provider coverage.
This proposal gives available compaction signals a bounded public meaning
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
The runtime never reconstructs, re-injects or retries anything because of it.
Any context re-application remains an explicitly authorized Orchestrator
decision under the existing input, steering and uncertainty rules.

### Declared limits

A provider profile states which compaction signals and grades its exact
integration can qualify. Missing or unqualified support remains a declared
limitation; absence of an observation does not prove that no compaction
occurred. A signal the adapter cannot grade is `unknown`, never `summarized`.

### Liveness

A fresh, meaningfully progressing compaction signal may reset the silence
budget of [ADR-0092](0092-interactive-turn-liveness-budgets.md) only under the
qualified profile and proven active-operation attribution. Stale, replayed,
heartbeat-only or unattributed signals cannot reset it. Compaction does not
extend an active tool's separate budget.

## Consequences

- Available compaction signals become visible with their evidence limits;
  silent or unreported context loss remains unknown.
- Provider adapters must map compaction signals to the grades or declare that
  they cannot.
- The session observation gains compaction records without provider content.
- Contained-turn is unchanged.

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
7. An unattributed or replayed signal does not reset the active turn's liveness
   budget; a reported summary does not prove retention of required context.
