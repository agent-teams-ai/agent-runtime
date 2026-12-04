---
id: ADR-0103
type: adr
status: proposed
owner: architecture
summary: Proposes that pre-warmed hosted sandboxes are claimable only after tenant-bound authentication, and that hosted profiles inventory platform identity mounted into execution.
related:
  - ADR-0001
  - ADR-0021
  - ADR-0098
  - ADR-0101
  - runtime.architecture.architecture-program-plan
---

# ADR-0103: Hosted sandbox claim authentication and mounted identity

Status: proposed

Date: 2026-12-04. Baseline: `a09439f6`. Proposed by an agent for owner
review; it changes no accepted decision, code or qualification.

## Context

The [sandbox hosting qualification](../spikes/sandbox-backend-hosting-qualification-results.md)
measured a Kubernetes warm-pool claim for lifecycle and latency, and showed
tenant network isolation and blocked cloud metadata under a deny-egress policy.
It did not test who can reach a pre-warmed sandbox before it is claimed, or what
identity the platform itself mounts into an execution pod.

Two failure shapes follow. First, a pre-warmed sandbox waits for its first
initialization call; if that call is unauthenticated, or authenticated with a
key shared across tenants, whoever reaches it first decides whose credentials
and workspace it receives. Second, a hosted pod can receive identity nobody
granted to the Run: an automatically mounted service-account token, a workload
identity binding, or node credentials reachable from the pod.

A comparable product, OpenHands, keeps pre-warmed servers dormant until a
separate initialization call delivers credentials, but its Kubernetes template
ships without a key and with an open initialization endpoint, and its Helm chart
mounts the service-account token and can grant the agent pod namespace
administration
([source audit](https://github.com/agent-teams-ai/engineering-research/blob/49aefff/docs/competitors/openhands-capability-audit-2026-12-03.md#defects-and-risks)).

## Decision

### Claim authentication

A pre-warmed hosted sandbox accepts its claim and initialization only from the
runtime host, authenticated with a credential unique to that sandbox and bound
to one tenant at claim time. An unclaimed sandbox exposes no execution or
initialization surface to any other network peer. A claim for one tenant can
never be completed by, or transferred to, another; a failed or uncertain claim
retires the sandbox rather than returning it to the pool.

### Mounted identity inventory

Each hosted profile records every identity the platform makes available inside
an execution pod: service-account tokens, workload identity bindings, node or
instance credentials, cloud metadata endpoints and mounted secrets. Each entry
is either removed for the profile or declared with its reach, and qualification
checks the inventory from inside the pod. Identity a Run needs reaches it only
through the credential custody of
[ADR-0001](0001-runtime-profile-and-activation-boundaries.md) and
[ADR-0101](0101-agent-usable-credentials-without-agent-readable-values.md),
never through platform defaults.

## Consequences

- A warm pool cannot hand one tenant's credentials or workspace to another.
- Hosted profiles gain a reviewed identity inventory checked from inside the
  pod.
- Local and contained-turn profiles are unchanged.

### Acceptance scenarios

1. A network peer other than the runtime host calls an unclaimed sandbox's
   initialization endpoint: refused.
2. A claim for tenant A is attempted with tenant B's credential: refused; the
   sandbox is retired, not returned to the pool.
3. A claim's outcome is uncertain: the sandbox is retired.
4. From inside an execution pod, the service-account token path, workload
   identity and node metadata are absent, or listed in the profile's inventory
   with their reach.
5. A Run needing a cloud credential receives it only through credential
   custody, never through a platform default.
