---
id: ADR-0097
type: adr
status: proposed
owner: architecture
summary: Proposes that an interactive session queue holds after an interrupt, restart or unresolved handoff until an explicit resume, with principal-bound queue edits.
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

[ADR-0091](0091-interactive-agent-session-synthetic-vertical-slice.md) gives an
interactive session a bounded queue with one active operation, a targeted
interrupt, and close that rejects queued undispatched input. It does not say
what happens to queued input when the active operation ends by interrupt, or
when recovery leaves it `handoff_unknown`.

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

The session queue enters `held` when:

- the active operation ends after an interrupt request for it, whatever its
  terminal outcome;
- recovery after restart finds a claimed operation without conclusive handoff
  evidence;
- an operation ends with a failure classification other than
  `transient_dependency` ([ADR-0094](0094-published-person-actionable-failure-classification.md)).

A held queue admits new input in order but dispatches nothing. The hold is a
durable fact under the same session authority as the dispatch claim, so a
restart never turns a held queue into a dispatching one.

### Resume

Only an explicit `resume` command releases the hold. It names the session and
generation, carries its own scoped command ID, and is refused while any
operation remains `reconcile_required`. Resume dispatches the first queued input
under the existing claim rules; it never resends the interrupted or uncertain
operation. Close still rejects queued undispatched input, held or not.

### Queue edits

Queued, undispatched input may be cancelled, reordered or replaced. Each edit
is a scoped command under the session authority, serialized with dispatch
claims, so an input that a claim has taken can no longer be edited. Replacing
input creates a new command identity; the old one ends as cancelled and is never
dispatched. Only the principal that submitted an input, or a principal the
trusted composition binds as the session's owner, may edit it. The Orchestrator
decides which people and agents act as which principal.

### No product policy

The runtime does not decide whether a hold should be released automatically in
some product flows. An Orchestrator that wants that sends `resume` itself, and
the decision is recorded as its command.

## Consequences

- An interrupt stops the work the person saw going wrong, not only the current
  turn.
- Reconciliation and resume become separate, visible steps.
- The session observation gains the hold state, its cause and queue edit
  records; they carry no provider content.
- Contained-turn is unchanged; it has no queue.

### Acceptance scenarios

1. Interrupt settles with two inputs queued: nothing dispatches until `resume`;
   both inputs remain in order.
2. The process restarts with a claimed operation and unknown handoff: the queue
   is held after recovery; `resume` is refused until reconciliation ends.
3. `resume` after reconciliation: the first queued input dispatches once; the
   uncertain operation is not resent.
4. A person cancels a queued input at the same moment a claim takes it: exactly
   one wins; a claimed input is never reported as cancelled.
5. A principal other than the submitter or bound owner tries to reorder input:
   refused.
6. Close on a held queue rejects every undispatched input.
7. An operation fails with `reauth_required`: the queue holds; nothing
   dispatches against the same binding until `resume`.
