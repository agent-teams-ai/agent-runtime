---
id: ADR-0099
type: adr
status: proposed
owner: architecture
summary: Proposes a read-only, secret-free observation of a binding provider allowance windows so the Orchestrator can defer before dispatch; no switching or waiting.
related:
  - ADR-0006
  - ADR-0010
  - ADR-0090
  - ADR-0091
  - ADR-0094
  - runtime.architecture.architecture-program-plan
---

# ADR-0099: Published provider allowance window observation

Status: proposed

Date: 2026-12-04. Baseline: `a845ed7a`. Proposed by an agent for owner
review; it changes no accepted decision, code or qualification.

## Context

[ADR-0094](0094-published-person-actionable-failure-classification.md) reports
`allowance_exhausted` with `notBefore` after an operation fails. That is the
first moment the Orchestrator learns about the allowance, and it may arrive
mid-turn after partial effects.

Scenario: four Agents share one subscription binding whose weekly window is 95 %
used. The Orchestrator dispatches long Work to all four; each fails part-way,
and the person gets four partial results instead of a warning before dispatch.

[ADR-0090](0090-ordinary-user-session-codex-execution-profile.md) already treats
usage reads as networked reads, not model turns. A comparable client, T3 Code,
keeps session, weekly and monthly windows with percent used per provider
instance, with an explicit unavailable state
([source audit](https://github.com/agent-teams-ai/engineering-research/blob/b815a14/docs/competitors/t3code-capability-audit-2026-12-03.md#agent-runtime)).

## Decision

### Observation

For a binding whose provider profile qualifies a usage read, the runtime
publishes an allowance observation:

- window kind (for example session, daily, weekly, monthly), as the provider
  reports it;
- fraction used, when reported;
- reset instant, when reported;
- `checkedAt`, the instant of the read;
- `unavailable` with `unsupported` or `read_failed` when there is no value.

Values the provider does not report stay absent; the runtime never estimates
them from its own usage counts. The observation is secret-free: no account
identifier, token or provider response body.

### Read-only

The read never starts a turn, never redeems credits or resets, and never
changes account, model or binding. A failed read is `unavailable`, not a
failure of any operation. The runtime does not hold, defer or refuse dispatch
because of an observation; it may only be stale by its `checkedAt`. Deferral,
warnings and holds belong to the Orchestrator's consumption governance.

## Consequences

- The Orchestrator can warn or defer before dispatch instead of learning from a
  mid-turn failure.
- `allowance_exhausted` from ADR-0094 remains the authoritative signal after
  the fact; an observation never replaces it.
- Profiles declare whether a usage read is qualified.
- Contained-turn is unchanged.

### Acceptance scenarios

1. A binding with a qualified usage read reports 95 % of a weekly window with a
   reset time: the observation carries both and `checkedAt`; no turn starts.
2. A profile without a usage read: `unavailable: unsupported`.
3. The usage read fails: `unavailable: read_failed`; no operation is affected.
4. The provider reports no reset time: the field is absent, not estimated.
5. No observation field contains an account identifier, token or response
   body.
6. An observation at 100 % never makes the runtime refuse a submitted
   operation by itself.
