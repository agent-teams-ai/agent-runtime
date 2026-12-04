---
id: ADR-0102
type: adr
status: proposed
owner: architecture
summary: Proposes that any bridge answering a provider permission request maps options by declared kind, never by position, and refuses or holds persistent grants.
related:
  - ADR-0006
  - ADR-0091
  - ADR-0094
  - runtime.architecture.architecture-program-plan
---

# ADR-0102: Provider permission option mapping

Status: proposed

Date: 2026-12-04. Baseline: `a09439f6`. Proposed by an agent for owner
review; it changes no accepted decision, code or qualification.

## Context

[ADR-0091](0091-interactive-agent-session-synthetic-vertical-slice.md)
validates permission decisions against the pending request and durably records
them before applying them. It does not say how a decision is translated into
the provider's own answer. Providers that speak ACP or a similar protocol offer
a list of options, such as allow once, allow always, reject once and reject
always, in an order of their choosing. Some options persist: "allow always"
can make the provider write a standing grant into its own configuration, which
then outlives the session and is invisible to the runtime and the Orchestrator.

Scenario: a provider lists "allow always" first. An adapter that answers with
the first option turns one approval into a permanent grant inside the
provider's configuration. With a different provider order, the same adapter
silently rejects every action.

A comparable product, OpenHands, answers every ACP permission request with the
first option offered and starts most third-party agents in modes that turn
prompts off
([source audit](https://github.com/agent-teams-ai/engineering-research/blob/49aefff/docs/competitors/openhands-capability-audit-2026-12-03.md#defects-and-risks)).

## Decision

### Map by kind

An adapter that answers a provider permission request selects the option whose
declared kind matches the recorded decision. It never selects by position, and
never by display text alone. When the provider declares no kinds, or none
matches the decision, the adapter refuses the request with the most restrictive
available option, or fails the request when no restrictive option exists. An
option of unknown kind is treated as not matching.

### Persistent grants

An option whose kind persists a grant beyond the current request is never
selected by the runtime on its own. It is selected only when the recorded
decision explicitly authorizes a persistent grant for that exact scope, and the
runtime records the grant as a fact the Orchestrator can see and revoke. A
profile whose provider persists grants without a declared kind is not
qualified for interactive approval.

### Prompt-suppressing modes

A provider mode that suppresses permission prompts is a profile property,
declared and qualified like any other; it is never selected implicitly to
avoid answering requests. The effective enforcement strength published under
[ADR-0094](0094-published-person-actionable-failure-classification.md)
reflects it.

## Consequences

- One approval cannot become a hidden standing grant.
- Adapters must declare their provider's option kinds and which of them
  persist.
- Persistent grants, when authorized, become visible facts.
- Contained-turn is unchanged.

### Acceptance scenarios

1. A provider lists "allow always" before "allow once", and the decision is a
   single approval: the adapter selects "allow once".
2. A provider lists options without kinds: the adapter refuses with the most
   restrictive option, or fails the request.
3. A decision authorizes a persistent grant for an exact scope: the matching
   option is selected and the grant is recorded as a fact.
4. An option of unknown kind is never selected.
5. A profile that would run with prompts suppressed declares it, and its
   published enforcement strength reflects it.
