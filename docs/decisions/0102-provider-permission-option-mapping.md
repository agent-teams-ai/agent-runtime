---
id: ADR-0102
type: adr
status: proposed
owner: architecture
summary: Proposes that permission replies preserve explicit scope through known provider option kinds, with qualified persistent-grant and enforcement limits.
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
may make the provider write a standing grant into its own configuration. Its
scope, persistence and revocation semantics depend on that provider; a one-time
approval must not silently become broader authority.

Scenario: a provider lists "allow always" first. An adapter that answers with
the first option can turn a one-time decision into a standing grant inside the
provider's configuration. With a different provider order, the same adapter
silently rejects every action.

A pinned source read of OpenHands confirms positional selection in its ACP
bridge; the resulting grant depends on the provider's option semantics. This is
source evidence, not an executed persistent-grant defect
([H-8 source audit](https://github.com/agent-teams-ai/engineering-research/blob/c9db68c774ed54763c0aea1d5933996ee4ffee65/docs/competitors/openhands-capability-audit-2026-12-03.md#openhands-h-8)).

## Options

1. **Extend the existing adapter qualification (preferred).** Keep permission
   replies in ADR-0091's request-bound durable control path. Qualify the selected
   provider's known option kinds, scope and unsupported outcomes there. A
   provider that only needs one-time replies needs no additional public
   capability, grant store or lifecycle owner.
2. **Accept a narrowly scoped contract change when required.** If a selected
   provider needs persistent authority that existing contracts cannot express,
   specify that authority, its limits and the owning qualification before
   activation. Do not introduce a general grant subsystem merely because a
   different product exposes an "allow always" option.

## Decision

### Map by kind

An adapter that answers a provider permission request maps the recorded,
request-bound decision to an option whose known kind and scope match it. It never
infers authority from position or display text. Unknown kinds do not match.
If the requested decision cannot be represented, use a known non-granting
rejection/cancellation supported by the provider protocol, or report the control
as unsupported/refused through the existing boundary. Do not guess which unknown
option is most restrictive, fabricate an option ID or claim that an uncertain
provider operation stopped. ADR-0091's durable reply and no-blind-replay rules
still apply.

If the provider offers no known non-granting outcome either, the adapter sends
no option for that request. It reports the control as unsupported/refused
through the existing boundary and leaves the provider request unanswered. Any
further handling, such as expiry, interruption or cancellation of the turn,
goes through the existing controls and the request's own expiry, as for any
other pending reply. An unanswered request never counts as an approval.

### Persistent grants

An option that persists authority beyond the current request is selected only
when the recorded decision explicitly authorizes that exact scope. Reuse
existing authority, observation and capability owners to declare duration,
inspection and revocation limitations. A visible fact is not proof that the
provider grant can be revoked; qualify any required revocation guarantee before
offering it. If the provider's persistence semantics are unknown, that option
cannot satisfy a scoped approval requirement. An independently qualified Host
or tool boundary may enforce the required guarantee without a new grant store.
This proposal does not require a separate persistent-grant subsystem for a
provider that only supports one-time replies.

### Prompt-suppressing modes

A provider mode that suppresses permission prompts is a profile property,
declared and qualified like any other; it is never selected implicitly to
avoid answering requests. This rule does not depend on another proposal: the
profile's qualification evidence names the boundary that actually enforces
permissions in that mode, and its limitations. If the proposed
[ADR-0094](0094-published-person-actionable-failure-classification.md)
is adopted, its published enforcement strength is derived from that same
evidence and must not claim more. Suppressing provider
prompts does not by itself prove either absent enforcement or a stronger
permission guarantee; the selected Host/tool boundary may enforce independently.

### Input changed after the decision (2026-12-04)

A recorded decision covers the request's existing canonical input shown to the
requester and its approved scope. If a provider hook, permission callback or
adapter normalization changes that canonical payload or scope, the changed
request is not answered with the earlier decision. It becomes a new request
bound to its own identity under ADR-0091, or is refused as unsupported.
A representation-only change preserving that exact canonical payload and scope
does not itself require another approval; the same request identity, expiry and
state binding still apply. Do not infer equivalence heuristically or introduce a
new canonicalization mechanism. The pinned Microsoft Agent Framework Python
function loop issues a replacement approval for changed approved input
([M-1 source audit](https://github.com/agent-teams-ai/engineering-research/blob/3ce85845dc95505870d3150f328dcf170c06116e/docs/competitors/microsoft-agent-framework-capability-audit-2026-12-04.md#maf-m-1)).

### Colliding request identities (2026-12-04)

The runtime request identity never derives only from a provider call or request
id. If a provider reuses an id while a request is pending, an identical
re-surface is idempotent; a different action under that id does not overwrite
the pending request, and no recorded decision applies to either until both are
reconciled under ADR-0091. The pinned Microsoft Agent Framework shows all three
shapes: .NET approvals refuse the shared id, the .NET workflow engine throws,
and the Python workflow engine overwrites the earlier request
([M-4 source audit](https://github.com/agent-teams-ai/engineering-research/blob/c6abd691f5eacd1b04ef5b95cea662c48cfda2e7/docs/competitors/microsoft-agent-framework-capability-audit-2026-12-04.md#maf-m-4)).

## Consequences

- A one-time approval cannot silently select a broader provider grant.
- Adapters must declare their provider's option kinds and which of them
  persist.
- Authorized persistent grants retain visible scope and explicit limits;
  observation does not imply revocation or production qualification.
- Contained-turn is unchanged.

### Acceptance scenarios

1. A provider lists "allow always" before "allow once", and the decision is a
   single approval: the adapter selects "allow once".
2. A provider offers only unknown kinds and no known non-granting rejection:
   no option is guessed or sent; the control is refused/unsupported, the
   request stays unanswered under its own expiry, and nothing claims that
   earlier effects stopped.
3. A persistent grant is explicitly authorized: only the exact supported scope
   is selected, with duration and qualified revocation limitations recorded.
4. No matching grant option exists but a known non-granting rejection does:
   the adapter may use that protocol outcome, without broadening authority.
5. A profile suppresses provider prompts: published evidence describes the
   actual enforcing boundary; a required unqualified guarantee is refused.
6. Applying a reply loses acknowledgement: preserve ADR-0091 uncertainty and
   do not select another option or replay the grant blindly.
7. A provider callback changes the approved canonical input or scope: a new
   request is surfaced or the control is refused. A representation-only change
   preserving both remains bound to the same valid request and decision.
8. A provider reuses a pending request id for a different tool call: neither
   call is answered with an existing decision, and the first request is not
   overwritten.
