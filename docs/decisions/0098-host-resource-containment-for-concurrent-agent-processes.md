---
id: ADR-0098
type: adr
status: proposed
owner: architecture
summary: Proposes a host ceiling for agent provider processes below the control plane and an attributed resource-kill fact, without retry.
related:
  - ADR-0001
  - ADR-0006
  - ADR-0010
  - ADR-0090
  - ADR-0091
  - ADR-0094
  - runtime.architecture.architecture-program-plan
---

# ADR-0098: Host resource containment for concurrent agent processes

Status: proposed

Date: 2026-12-04. Baseline: `a845ed7a`. Proposed by an agent for owner
review; it changes no accepted decision, code or qualification.

## Context

A Team runs several Agents on one host. [ADR-0001](0001-runtime-profile-and-activation-boundaries.md)
makes provider stop own the full cgroup or descendant set, but no decision
bounds what those processes may consume while they run, or records why one
died.

Scenario: five Agents share a desktop and one runs a test suite that grows to
20 GiB. The operating system's out-of-memory killer picks a victim by its own
rules: it may kill the runtime host, the Orchestrator supervisor or another
Agent instead of the offender. If the provider process dies, the operation ends
as `unclassified`, and nobody can tell "the provider failed" from "the host ran
out of memory".

A comparable client, T3 Code, runs every agent process on Linux in a slice with
low CPU and I/O weight, memory limits that keep headroom for its server, and a
task ceiling, and classifies a scope as `oom-killed`
([source audit](https://github.com/agent-teams-ai/engineering-research/blob/b815a14/docs/competitors/t3code-capability-audit-2026-12-03.md#agent-runtime)).

## Decision

### Requirement, not mechanism

Provider processes started for operations run inside a host resource envelope
that is separate from, and strictly below, the control plane: the runtime host,
its store connections and the Orchestrator processes on the same host. The
envelope bounds at least memory, process count and scheduling priority. One
operation exceeding the envelope must not be able to terminate a control-plane
process.

This ADR states the requirement and the published fact. The mechanism (for
example a Linux cgroup slice, a macOS equivalent, or a container limit) belongs
to whoever owns process custody for that profile, including the separate
native lane; this repository does not duplicate it. A profile whose host cannot
provide the envelope declares that, and its qualification records it.

### Attributed resource kill

When the process owner observes that a provider process was killed for
exceeding the envelope, the operation records a `resource_limit_exceeded` fact
with the limit kind, attributed to the exact operation and generation. It maps
to the [ADR-0094](0094-published-person-actionable-failure-classification.md)
class `configuration_invalid` only when the limit is a configured binding
property; otherwise the class is `unclassified` with the fact attached.

The fact is evidence, not permission: the operation keeps its existing effect
and reconciliation rules, and nothing is retried, resized or moved to another
host by the runtime ([ADR-0006](0006-orthogonal-runtime-operation-state-and-effect-continuity.md),
[ADR-0010](0010-contained-agent-turn-v1-operation-authority.md)).

## Consequences

- A runaway Agent can no longer take the control plane down with it.
- A person sees "this Agent hit the host memory limit" instead of an
  unexplained failure.
- Profiles gain a declared envelope property; profiles without one remain
  qualifiable but say so.
- Contained-turn is unchanged unless a later decision adopts the envelope there.

### Acceptance scenarios

1. One operation's process exceeds the memory bound: only processes inside the
   envelope can be killed; the runtime host and Orchestrator keep running.
2. The process owner observes the kill: the operation records
   `resource_limit_exceeded` with the memory limit kind; no retry.
3. A process dies without kill evidence: no resource fact is invented; the
   failure stays `unclassified`.
4. A profile on a host without an envelope mechanism declares it, and
   qualification records the absence.
5. Process count reaches its bound: further forks fail inside the envelope;
   control-plane processes are unaffected.
