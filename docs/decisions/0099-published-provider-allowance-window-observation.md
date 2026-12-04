---
id: ADR-0099
type: adr
status: proposed
owner: architecture
summary: Proposes an optional, read-only allowance-window observation for a qualified binding, with explicit freshness limits and no reservation, switching or waiting.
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

Proposed [ADR-0094](0094-published-person-actionable-failure-classification.md)
reports `allowance_exhausted` at preflight, session open or operation failure,
potentially after partial effects. ADR-0090 already permits private rate-limit
reads. The remaining proposal is an optional provider-neutral published
observation, not the first possible pre-dispatch observation of allowance.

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

For a binding whose provider profile admits and qualifies an optional usage
read, an authorized explicit observation may publish:

- window kind (for example session, daily, weekly, monthly), as the provider
  reports it;
- fraction used, when reported;
- reset instant, when reported;
- `checkedAt`, the instant of this observation, and its existing binding/profile
  revision; this does not establish the freshness of the provider's own data;
- `unavailable` with `unsupported` or `read_failed` when there is no value.

Values the provider does not report stay absent; the runtime never estimates
them from its own usage counts. Unavailable never means zero usage or available
capacity. The observation is secret-free: no account identifier, token or provider
response body.

### Read-only

The read rechecks its existing authority and exact binding. It never starts a
turn, redeems credits or resets, or changes account, model or binding. A failed
read is `unavailable`; that read failure alone does not fail an operation.
No background polling service is selected.

An observation can already be stale, especially when multiple agents share the
allowance. It reserves no quota and guarantees no capacity for a later dispatch.
The runtime does not hold, defer, refuse or automatically resume work because of
the observation or reset time; existing admission checks still apply. Deferral,
warnings, freshness policy and holds belong to the Orchestrator's consumption
governance. Old-binding observations cannot authorize work on a new binding.

## Consequences

- The Orchestrator can warn or defer before dispatch instead of learning from a
  mid-turn failure.
- An observed `allowance_exhausted` failure and its existing effect evidence
  remain recorded; a later window observation does not erase them.
- Profiles declare whether a usage read is qualified.
- Contained-turn is unchanged.

### Acceptance scenarios

1. A binding with a qualified usage read reports 95 % of a weekly window with a
   reset time: the observation carries both and `checkedAt`; no turn starts.
2. A profile without a usage read: `unavailable: unsupported`.
3. The usage read fails: `unavailable: read_failed`; the read failure alone
   creates no failed operation.
4. The provider reports no reset time: the field is absent, not estimated.
5. No observation field contains an account identifier, token or response
   body.
6. An observation at 100 % never makes the runtime refuse a submitted
   operation by itself; a reset time triggers no automatic resume.
7. A stale observation or one for an older binding grants no reservation or
   dispatch authority, even when it reports unused allowance.
