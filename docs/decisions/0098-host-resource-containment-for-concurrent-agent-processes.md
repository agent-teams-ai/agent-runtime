---
id: ADR-0098
type: adr
status: proposed
owner: architecture
summary: Proposes profile-qualified resource envelopes and operation-attributed resource-limit evidence under the existing custody owner, without retry.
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

A Team runs several Agents on one host. [ADR-0001](0001-runtime-profile-and-activation-boundaries.md#capacity-application-port)
already assigns resource reservations and admission to the capacity port.
The [current program](../architecture/agent-runtime-architecture-program-plan.md#native-team-coordination-contract-native-integration)
assigns selected technical limit enforcement to the native custody owner.
Those contracts alone do not qualify a particular deployment's control-plane
headroom or operation-attributed resource-kill observation.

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

### Profile-qualified requirement, existing mechanism owner

A profile claiming an enforced resource envelope must qualify its declared
memory and process limits, scheduling policy and control-plane headroom on the
exact host/deployment scope. Scheduling weight is not a hard resource limit,
and a workload envelope is not proof that unrelated host-wide exhaustion cannot
kill the control plane. Publish the proven scope and limitations.

The mechanism belongs to the existing process-custody owner, including the
separate native lane; this repository adds no second supervisor, cgroup manager
or custody owner. Reuse the current capacity and native integration contracts.
Do not assume that every platform has an equivalent mechanism.

A profile without qualified envelope evidence reports the guarantee as
unsupported or unqualified. It can be selected only where the product's required
capabilities permit that weaker profile; a required envelope cannot pass on a
declaration alone. ADR-0090's cooperative same-user profile is not thereby
promoted to physical containment.

### Attributed resource kill

When the process owner observes that a provider process was killed for
exceeding the envelope, the operation records a `resource_limit_exceeded` fact
with the limit kind and the custodied operation/attempt and generation identity.
An exit code or missing process alone does not establish a resource kill.
Mapping to [ADR-0094](0094-published-person-actionable-failure-classification.md)
`configuration_invalid` additionally requires evidence that the binding
configuration is invalid; exceeding a configured limit alone proves no such
defect. Otherwise retain the technical fact with `unclassified`.

The fact is evidence, not permission: the operation keeps its existing effect
and reconciliation rules, and nothing is retried, resized or moved to another
host by the runtime ([ADR-0006](0006-orthogonal-runtime-operation-state-and-effect-continuity.md),
[ADR-0010](0010-contained-agent-turn-v1-operation-authority.md)).

## Consequences

- A qualified envelope bounds the declared workload scope and exposes its
  remaining control-plane protection limits.
- A person sees "this Agent hit the host memory limit" instead of an
  unexplained failure.
- Envelope support and its exact qualification are explicit; an unsupported
  profile cannot satisfy a policy that requires the guarantee.
- Contained-turn is unchanged unless a later decision adopts the envelope there.

### Acceptance scenarios

1. Within a qualified deployment's declared scope, a workload exceeds its
   memory bound: the observed enforcement preserves the declared control-plane
   headroom. No guarantee is inferred for unrelated host exhaustion.
2. The process owner observes the kill: the operation records
   `resource_limit_exceeded` with the memory limit kind; no retry.
3. A process dies without kill evidence: no resource fact is invented; the
   failure stays `unclassified`.
4. A profile has no qualified envelope: it reports that limitation and is
   refused where the selected policy requires an enforced envelope.
5. A qualified process-count bound denies further forks in its custodied scope;
   this does not claim protection against other host processes.
