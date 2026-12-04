---
id: ADR-0097
type: adr
status: proposed
owner: architecture
summary: Proposes a scoped interactive queue hold policy and principal-bound edits while retaining required handoff-uncertainty blocks.
related:
  - ADR-0006
  - ADR-0010
  - ADR-0090
  - ADR-0091
  - ADR-0093
  - runtime.architecture.architecture-program-plan
---

# ADR-0097: Interactive queue hold after interrupt or uncertainty

Status: proposed

Date: 2026-12-04. Baseline: `a845ed7a`. Proposed by an agent for owner
review; it changes no accepted decision, code or qualification.

## Context

[ADR-0091](0091-interactive-agent-session-synthetic-vertical-slice.md) specifies
a scoped contract for a bounded queue with one active operation, a targeted
interrupt, close that rejects queued undispatched input, and a required block
on the next handoff while recovery remains uncertain. Accepting that contract
does not establish implementation, production adoption or qualification. The
remaining policy question concerns known-undispatched input after an interrupt
or completed reconciliation, and commands that edit that input.

Scenario: a person sees a turn going wrong and interrupts it while three inputs
are queued; one of them came from a teammate through the Orchestrator. If the
next input dispatches as soon as the interrupt settles, corrections the person
meant to discard run anyway, against a workspace the interrupted turn left
half-changed. After a restart with an unresolved handoff, ADR-0091 already
blocks the next handoff until reconciliation, but nothing says whether the queue
dispatches automatically once reconciliation ends.

A comparable client, T3 Code, pauses the queue in order after Stop or a server
restart until a person resumes it, and lets queued input be edited, reordered,
cancelled or promoted to a steer
([source audit](https://github.com/agent-teams-ai/engineering-research/blob/b815a14/docs/competitors/t3code-capability-audit-2026-12-03.md#agent-runtime)).

## Decision

### Hold

Claim or handoff uncertainty blocks the session's next handoff under ADR-0091,
independently of any product hold policy. Neither a restart nor `resume` turns
uncertainty into dispatch authority.

For known-undispatched input, the product owner selects a scoped queue
disposition within trusted session authority: continue already authorized work
under the existing admission rules, or enter `held` after a targeted interrupt,
a specified failure on the current binding, or completed recovery. A clean
restart alone does not impose a new human-approval requirement. A failure in one
binding does not silently hold unrelated sessions or bindings.

A selected held queue admits new input within its existing bounds but
dispatches nothing. Its cause and policy binding are durable under the same
session authority as the dispatch claim; restart cannot silently clear it.

### Resume

An explicit `resume` command releases a selected hold. It is authorized for the
bound session principal, names the exact session, generation and current hold,
and follows the existing scoped command identity and replay rules. It is
serialized with hold changes and dispatch claims, and refused while the affected
session remains `reconcile_required` or current admission authority is absent.
A stale resume cannot clear a later hold. Resume permits the first queued input
to claim under the existing rules; it never resends an interrupted or uncertain
operation. Close still rejects queued undispatched input, held or not.

### Queue edits

Queued, undispatched input may be cancelled, reordered or replaced. Each edit
is a scoped command under the session authority, serialized with dispatch
claims, so an input that a claim has taken can no longer be edited. Replacing
input atomically cancels the old undispatched command and admits a new command
identity under the existing queue bounds. Only the principal that submitted an
input, or a principal the trusted composition binds as the session's owner, may
edit it. The Orchestrator decides which people and agents act as which principal.

### No product policy

The Orchestrator owns the selected disposition and the authority for a person
or automation to issue `resume`. Already authorized automation may release a
selected hold within that scope; it gains no reconciliation, retry or permission
bypass. Runtime enforces the bound policy and records the command, rather than
turning every interruption or failure into a new product approval.

## Consequences

- A selected hold prevents subsequent queued dispatch after an interrupt.
  Interrupt, provider termination, cleanup and prior effects remain separate facts.
- Reconciliation and resume become separate, visible steps.
- The session observation gains the hold state, its cause and queue edit
  records; they carry no provider content.
- Contained-turn is unchanged; it has no queue.

### Acceptance scenarios

1. With hold-after-interrupt selected, an interrupt settles with two inputs
   queued: neither dispatches until an authorized `resume`; order is retained.
2. The process restarts with a claimed operation and unknown handoff: the queue
   is held after recovery; `resume` is refused until reconciliation ends.
3. `resume` after reconciliation: the first queued input dispatches once; the
   uncertain operation is not resent.
4. A person cancels a queued input at the same moment a claim takes it: exactly
   one wins; a claimed input is never reported as cancelled.
5. A principal other than the submitter or bound owner tries to reorder input:
   refused.
6. Close on a held queue rejects every undispatched input.
7. A selected failure policy holds queued work for the current binding after
   `reauth_required`; a stale failure cannot hold a replacement binding.
8. A clean restart recovers known-undispatched input under an authorized
   continue policy: normal admission and claim rules apply without a new human
   resume. Unknown prior handoff still blocks it.
