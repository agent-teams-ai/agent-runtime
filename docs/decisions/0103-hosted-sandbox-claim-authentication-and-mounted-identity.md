---
id: ADR-0103
type: adr
status: proposed
owner: architecture
summary: Proposes scope-bound hosted sandbox claims, honest reconciliation of uncertain ownership and profile-qualified platform identity.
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

Two qualification questions remain. Does the selected pool bind claim and
initialization to an authenticated, authorized owner and one sandbox generation
and tenant, including retries and unknown responses? Does the execution profile
expose only the platform identity authorized for that Run? Shared control-plane
credentials are not sufficient proof of missing tenant authorization, and
platform-provided identity can be valid when explicitly bound and qualified.

The OpenHands source audit identifies pool initialization and platform-mounted
identity as profile-sensitive boundaries. Templates alone do not establish
effective deployment exposure, authenticated claim semantics or containment
([H-9 source audit](https://github.com/agent-teams-ai/engineering-research/blob/c9db68c774ed54763c0aea1d5933996ee4ffee65/docs/competitors/openhands-capability-audit-2026-12-03.md#openhands-h-9)).

## Options

1. **Extend the existing hosting qualification (preferred).** Add the claim,
   retry/reconciliation, reuse and effective identity cases to the selected
   profile's existing hosting, custody and security owners. Reuse their cleanup
   evidence; no separate pool manager or per-sandbox secret system is required.
2. **Accept a narrowly scoped hosting contract change when required.** If a
   selected profile introduces public or durable claim semantics that those
   owners cannot express, define the smallest additional contract and its
   ownership before activation. A research observation alone does not require
   that change for every profile.

## Decision

### Claim authentication

The existing hosting/custody owner authenticates and authorizes claim and
initialization for the exact sandbox, generation and tenant. The selected
profile can use a scoped credential or an equivalently qualified platform
identity/transport; this proposal does not require a new per-sandbox secret
system. Reachability alone grants no claim or execution authority.

An unclaimed sandbox admits no tenant execution before the claim is established.
A stale or different-tenant request cannot replace an existing owner. A rejected
foreign request leaves a valid claim intact rather than destroying another
Run's sandbox. An uncertain claim remains unavailable for reassignment while the
same owner reconciles its recorded identity, or retires it under the existing
cleanup contract. Reuse requires affirmative evidence that old authority,
credentials and workload state are absent; an error or timeout is not that proof.
Affirmative evidence is a positive observation that the custody owner records
for the exact sandbox and generation: for example, the platform confirms that
the old generation's credentials were revoked or expired and its workload and
writable state were destroyed, or the sandbox was replaced by a fresh
generation from a clean source. Each hosted profile declares which observations
it accepts and qualifies them. A profile without a qualified observation does
not reuse sandboxes; it provisions a fresh one.
Retirement intent is separate from completed cleanup, and unresolved cleanup
remains visible debt. There is no new global pool or lifecycle manager.

### Mounted identity inventory

Each selected hosted profile records platform identity available to execution:
service-account tokens, workload identity, node/instance access, metadata and
mounted secrets. Remove unnecessary exposure; required identity needs explicit
scope and current authorization through the existing custody and security
owners in [ADR-0001](0001-runtime-profile-and-activation-boundaries.md).
Qualification checks effective in-pod behavior and the enforcing platform
configuration. A single absence check does not prove every indirect identity
path is unreachable.

Platform identity can be an authorized implementation of that binding; an
ambient default cannot silently add authority. Declare agent readability and
other limitations. [ADR-0101](0101-agent-usable-credentials-without-agent-readable-values.md)
is an optional mediation proposal, not a universal credential proxy or an
accepted prerequisite for every hosted profile.

## Consequences

- A qualified pool preserves tenant/generation ownership during claim,
  reconciliation and reuse; documentation alone does not prove isolation.
- Hosted profiles retain a bounded identity inventory and evidence at the
  effective execution boundary.
- Local and contained-turn profiles are unchanged.

### Acceptance scenarios

1. A caller lacks claim authority for the exact sandbox/generation/tenant:
   initialization is refused, even if its network route is reachable.
2. A foreign or stale claim targets an already claimed sandbox: refused without
   transferring ownership or retiring the valid owner's workload.
3. Claim acceptance loses its response: no second tenant receives the sandbox;
   reconciliation uses the same identity, or retirement retains cleanup debt.
4. Reuse is requested after retirement intent but cleanup is unproven: refused.
   A profile that declares no qualified cleanup observation provisions a fresh
   sandbox instead of reusing one.
5. Effective pod identity matches the declared granted scope; an undeclared
   platform identity or widened permission fails that profile's qualification.
6. A selected workload identity provides the intended scoped credential: it can
   qualify through existing owners without mandatory Host proxy substitution.
