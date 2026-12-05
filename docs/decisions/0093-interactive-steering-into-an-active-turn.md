---
id: ADR-0093
type: adr
status: proposed
owner: architecture
summary: Proposes an operation-bound steer capability for interactive sessions with acknowledged, uncertain and fallback-to-queue outcomes; never an implicit interrupt.
related:
  - ADR-0006
  - ADR-0010
  - ADR-0090
  - ADR-0091
  - runtime.architecture.architecture-program-plan
---

# ADR-0093: Interactive steering into an active turn

Status: proposed

Date: 2026-12-03. Baseline: `2e4d132a`. Proposed by an agent for owner
review; it changes no accepted decision, code or qualification.

## Context

[ADR-0091](0091-interactive-agent-session-synthetic-vertical-slice.md) gives an
interactive session a bounded queue with one active operation, plus a targeted
interrupt bound to the exact active operation and generation. A person who sees
a long coding turn going wrong has two choices today: wait until the turn ends,
by which time the work may be wrong, or request an interrupt to end the active
turn. An interrupt does not undo effects or determine whether prior work is
preserved.

Several providers accept additional user input while a turn is running and fold
it into that turn. The Orchestrator's harness research recommends exact
steering with request, acknowledgement and consumption tracked separately, and
refusing steering across principals
([case studies](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/a66e4da/docs/research/agent-harness-technical-case-studies-2026-11-02.md)).
No runtime decision admits it, so a provider adapter that steers today would do
so without a contract.

A comparable product, Paperclip, separates steer, queue and interrupt. Its
inspected helper checks retained acknowledgement before sending and provides
an acknowledgement-reconciliation callback; timeout remains uncertain delivery.
Those lines alone do not establish atomicity between provider delivery and
local queue removal. Without steering support the composer offers interrupt
([source audit](https://github.com/agent-teams-ai/engineering-research/blob/760b5700b47ca38fb4088ee8f9180ffc5dfafb47/docs/competitors/paperclip-capability-audit-2026-12-03.md#implications-and-limits)).

## Decision

### Steer is a separate, operation-bound capability

`steer` is a session operation distinct from submit and interrupt. It is offered
only when the provider profile confirms the capability; otherwise the session
reports `unsupported capability` and the caller may submit to the queue.

A steer request names the exact active operation and generation, like an
interrupt. It carries its own scoped command ID and fingerprint, with the same
exact-replay and conflicting-bytes rules as submit. A steer that names an
operation which is no longer active is refused as stale; it never applies to a
later operation.

### Outcomes

A steer settles as exactly one of:

- **acknowledged**: the provider accepted the input into the active turn;
- **queued**: the turn ended before the steer was handed off, so the input is
  admitted to the queue as ordinary input for the next operation, once, under
  the same command ID;
- **refused**: stale operation, unsupported capability, closed session or a
  principal mismatch;
- **uncertain**: the handoff started and no acknowledgement or refusal arrived
  within the profile's bound.

Before provider handoff, the same session authority durably claims the steer
with its command identity, fingerprint, operation and generation. Unknown claim
commit authorizes no handoff. Recovery of a claimed steer without conclusive
handoff evidence retains uncertainty and cannot resend or queue it. Only a
proven not-handed-off steer may take the `queued` transition, serialized with
terminal/close and queue admission under that authority; queue limits still
apply. Provider acknowledgement is distinct from SDK consumption and does not
prove that the model acted on the input.

Acknowledgement and removal from the pending steer record commit together under
the session authority, so one steer is never both delivered into the turn and
queued. An uncertain steer is never resent, never converted into a queued input
and never resolved by an interrupt; it keeps `reconcile_required` until
provider evidence resolves it, consistent with
[ADR-0006](0006-orthogonal-runtime-operation-state-and-effect-continuity.md).

### Steering never interrupts

A steer never cancels the active operation. If the provider cannot accept the
input, the caller may explicitly submit ordinary queued input. A refusal for
stale identity, principal mismatch or closed admission never queues implicitly.
Only the proven not-handed-off race above yields `queued` under the original
command ID. Interrupt remains an explicit, separate request under ADR-0091.

### Steering side effects declared by the provider profile

Some providers accept steering only by cancelling in-flight tool calls, or
accept steering text but not attachments. The exact provider profile declares
and qualifies both properties next to its steering capability. A request for
non-cancelling steering is refused before handoff when the profile cannot
provide it. A tool-cancelling mode is permitted only when it is separately
qualified and explicitly selected by the caller within the bound authority;
it still cannot cancel or replace the active operation.

Tool cancellation and input acknowledgement remain separate facts.
`acknowledged` requires the provider's actual acceptance of the input, never
just a tool cancellation. Cancellation does not undo a tool's effects; missing
acknowledgement retains `uncertain` and never queues or resends the input.
After a proven pre-handoff refusal the caller may explicitly submit ordinary
queued input under the existing admission rules. No refusal silently queues.
A steer carrying attachments on a profile that does not accept them is refused
before handoff, never stripped of its attachments. T3 Code declares both
properties and uses non-cancelling steering for automatic team notices
([source audit](https://github.com/agent-teams-ai/engineering-research/blob/b815a14/docs/competitors/t3code-capability-audit-2026-12-03.md#agent-runtime)).

### Principal

Steering into an operation is limited to the principal that owns that
operation, as bound in trusted composition. Input from another principal is
refused, not merged. The Orchestrator decides product policy about who may
steer (OD-026 and the proposed OD-052 in agent-teams-orchestrator); the runtime
enforces only the binding.

Text produced inside the operation, by tool code, the agent itself or the
provider, is never admitted as a steer or as user input; it stays tool output
with its own provenance. The pinned Microsoft Agent Framework lets tool code
queue messages that reach the next model call as user input
([M-11 source audit](https://github.com/agent-teams-ai/engineering-research/blob/c6abd691f5eacd1b04ef5b95cea662c48cfda2e7/docs/competitors/microsoft-agent-framework-capability-audit-2026-12-04.md#maf-m-11)).

### Pending requests and new input (2026-12-04)

A steer, queued input or new command arriving while a permission request or
question is pending neither answers nor approves it. If the profile abandons
the request, it records one explicit non-granting outcome, rejected or expired,
with its own receipt under ADR-0091, and returns it to the caller. A request
whose operation has advanced past it is no longer answerable. The pinned
Microsoft Agent Framework .NET client auto-rejects unanswered approvals and
returns the rejections, while its Python workflow engine only warns that a
later answer may apply to state that has moved on
([M-2 source audit](https://github.com/agent-teams-ai/engineering-research/blob/c6abd691f5eacd1b04ef5b95cea662c48cfda2e7/docs/competitors/microsoft-agent-framework-capability-audit-2026-12-04.md#maf-m-2)).

### Steering that restarts the model request (2026-12-05)

Some providers accept steering by cancelling the in-flight model request,
discarding its partial output and re-issuing the request with the new input.
The provider profile explicitly declares whether steering uses this
restart-mode behavior, alongside its tool-cancellation and attachment
properties. When restart mode is selected, the provider cancels the current
model request and starts a new request with the additional input; the profile
must not describe this as non-restarting steering. A caller may require
non-restarting steering, and that request is refused before handoff when the
selected profile cannot provide it. Each restart is recorded separately from
input acknowledgement, and discarded partial output is never presented as the
turn's output.

A restart is not progress for the ADR-0092 liveness budgets. Repeated restarts
therefore consume the applicable budget: first-progress before any progress,
otherwise silence or the provider-specific semantic budget when that budget
applies. Budget exhaustion follows ADR-0092's existing stall path: a targeted
interrupt for the exact operation and generation, then cutoff if the
interrupt does not settle. Independently, the provider profile may declare a
maximum count of restart-mode steers per turn; exceeding that count refuses
further restart-mode steers before handoff. This steering-specific refusal is
not a stall or an interrupt. The pinned Mastra cancels and retries the request
with the new input and documents no separate limit on these interruptions
([MS-3 source audit](https://github.com/agent-teams-ai/engineering-research/blob/18fd76e9774dabb0f4adf90afb2316d10d8f5fe3/docs/competitors/mastra-capability-audit-2026-12-05.md#mastra-ms-3)).

## Consequences

- A person can supply corrections without deliberately ending the active turn
  on providers that support steering. This guarantees neither model compliance
  nor preservation of prior work.
- Provider adapters must declare whether they support steering and must map the
  provider's acknowledgement to the outcomes above.
- The session observation gains pending, acknowledged and uncertain steer
  records; they carry no provider content beyond canonical events.
- Contained-turn and the ADR-0090 profile are unchanged.

### Acceptance scenarios

1. A steer arrives during an active turn on a provider that supports it: the
   provider acknowledges it, the record shows `acknowledged`, and nothing is
   queued.
2. The turn ends just before the steer is handed off: the input runs once as the
   next queued operation under the same command ID.
3. A steer names operation A after operation B has started: refused as stale; B
   is unaffected.
4. The provider does not answer within the bound: `uncertain`, no resend, no
   queue entry, `reconcile_required`.
5. The provider profile has no steering: `unsupported capability`; the active
   turn continues.
6. A steer from a principal other than the operation's owner: refused.
7. The process restarts after provider handoff but before acknowledgement is
   committed: the original steer remains uncertain; no resend or queue entry.
8. Close or a full queue wins before a proven not-handed-off steer is queued:
   no new operation is admitted and no provider handoff occurs.
9. A non-cancelling steer arrives while a long tool call runs on a profile
   whose steering cancels tools: refused before handoff as `unsupported capability`;
   no cancellation is requested and nothing is acknowledged.
10. A steer with an attachment on a profile without attachment steering:
    refused; it is never delivered without the attachment.
11. The caller explicitly selects a qualified tool-cancelling mode: observed
    tool cancellation is recorded separately from actual input acceptance.
    Missing acceptance remains uncertain, with no resend or queued fallback.
12. A steer arrives while a permission request is pending: it is not taken as
    an answer. If the profile abandons the request, the caller receives one
    recorded rejected or expired outcome.
13. Tool code inside the operation submits text as a steer: refused; the text
    remains tool output and is never presented as user input.
14. Five steers arrive during one reasoning phase on a profile whose steering
    restarts the model request and declares a maximum of three restart-mode
    steers per turn: each restart is recorded apart from acknowledgement, no
    restart counts as progress, the fourth and fifth steers are refused before
    handoff without a stall or interrupt, and no discarded partial output
    becomes the turn's output. If the applicable liveness budget is exhausted
    first, ADR-0092's stall path applies instead.
