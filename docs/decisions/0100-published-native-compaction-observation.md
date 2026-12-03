---
id: ADR-0100
type: adr
status: proposed
owner: architecture
summary: Proposes that every provider-signalled context compaction becomes an attributed, graded observation, and that profiles unable to signal it declare so.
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

Long interactive turns outgrow the provider's context window, and providers
such as Claude Code and Codex compact natively: they replace older messages
with a summary, or drop them. The runtime owns provider protocol integration
([ADR-0091](0091-interactive-agent-session-synthetic-vertical-slice.md)), so
it alone can see that this happened. Nothing publishes it today. The
Orchestrator's Agent Context records a loss report only when it switches
providers.

Scenario: a person tells an Agent "never touch production" at the start of a
two-hour turn. The provider compacts in the middle and the instruction is lost.
When the Agent later breaks the constraint, nobody can tell why, and the
Orchestrator had no signal to re-apply its required context.

A comparable gateway, OpenClaw, warns the user when a compaction summary is
degraded, but when the summarizer times out it commits a cut with no summary,
no degraded flag and no notice, so the most lossy path is the least visible one
([source audit](https://github.com/agent-teams-ai/engineering-research/blob/e99c406/docs/competitors/openclaw-capability-audit-2026-12-03.md#agent-runtime)).

## Decision

### Observation

Each compaction the provider signals becomes a session observation attributed
to the exact operation and generation when attribution is proven, otherwise to
the session, as ADR-0091 already requires for unknown attribution. It carries:

- the trigger as reported (automatic threshold, overflow, explicit request);
- token counts before and after, when reported;
- a grade: `summarized` (older content replaced by a provider summary),
  `truncated` (older content dropped without a summary) or `unknown`;
- the observation time.

The observation carries no summary text or dropped content. The runtime never
reconstructs, re-injects or retries anything because of it; re-applying
required context is the Orchestrator's decision.

### Declared limits

A provider profile states whether it can signal compaction and which grades it
can tell apart. A profile that cannot signal it declares the limitation, and
qualification records it. A signal the adapter cannot grade is `unknown`, never
`summarized`.

### Liveness

A compaction is provider activity, not tool progress. Whether it resets the
silence budget of [ADR-0092](0092-interactive-turn-liveness-budgets.md) is a
profile property recorded with that budget.

## Consequences

- Silent context loss becomes a recorded fact the Orchestrator can react to.
- Provider adapters must map compaction signals to the grades or declare that
  they cannot.
- The session observation gains compaction records without provider content.
- Contained-turn is unchanged.

### Acceptance scenarios

1. A provider compacts with a summary: a `summarized` observation with token
   counts, attributed to the active operation.
2. A provider drops older content without a summary: `truncated`; it is never
   reported as summarized.
3. A provider signals compaction without saying how: `unknown`.
4. A profile that cannot signal compaction declares it; qualification records
   the absence.
5. No observation contains summary text or dropped content.
6. A compaction never causes a runtime retry or re-injection.
