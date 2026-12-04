---
id: ADR-0101
type: adr
status: proposed
owner: architecture
summary: Proposes optional, qualified Host mediation of tool credentials through existing custody and egress owners, with exact grants and explicit non-readability limits.
related:
  - ADR-0001
  - ADR-0021
  - ADR-0090
  - runtime.architecture.architecture-program-plan
---

# ADR-0101: Agent-usable credentials without agent-readable values

Status: proposed

Date: 2026-12-04. Baseline: `a845ed7a`. Proposed by an agent for owner
review; it changes no accepted decision, code or qualification.

## Context

[ADR-0001](0001-runtime-profile-and-activation-boundaries.md) gives provider
credentials a custody owner (`CredentialBinding` with generations) and Runtime
Security exact per-dispatch egress authority. [ADR-0021](0021-runtime-security-feature-activation.md)
already activates the relevant Runtime Security features without claiming
provider or platform qualification. In addition,
[ADR-0090](0090-ordinary-user-session-codex-execution-profile.md) specifies a
Host-owned loopback broker to keep raw upstream credentials out of the Codex
process; implementation and qualification of that contract remain pending.
Agents may also need credentials for tool traffic, such as a registry
token for package publication. A credential delivered through an environment
variable or readable file is agent-readable. This proposal explores a qualified
tool-traffic profile through the existing owners; it does not claim that a
general credential proxy or hostile-process isolation is already available.

Scenario: a Run needs a package-registry token to publish, but tool output must
not expose the raw token. A placeholder can avoid placing that value directly
in the tool environment. The complete process, transport and response boundary
still needs qualification before claiming that the value is not agent-readable.

A comparable gateway, OpenClaw, documents an opt-in egress proxy: commands
receive opaque placeholders, with substitution for HTTPS requests to bound hosts
([source audit](https://github.com/agent-teams-ai/engineering-research/blob/e99c406/docs/competitors/openclaw-capability-audit-2026-12-03.md#agent-runtime)).

## Decision

### Placeholders, not values

An explicitly selected and qualified mediation profile may deliver a granted
tool credential as an opaque placeholder. The Host obtains narrowly scoped
authority through the existing Provider Access and Runtime Security owners;
it does not become a second secret store or grant owner. Substitution is allowed
only when:

- the exact request satisfies the existing `EgressAuthorization`, including
  destination, resolved peer and TLS identity, redirect handling, authority
  revisions, budgets and expiry; a scheme/host/port match alone is insufficient;
- the grant's exact credential generation is still authorized under its
  `CredentialBinding`, without silently selecting a successor generation;
- the tenant, operation, execution generation and current grant remain valid
  at final dispatch. Redirects revalidate authority through the same owner.

Otherwise substitution is refused with a secret-free typed reason; the
placeholder is never replaced by a guessed or broader credential. A refusal
after uncertain transport activity cannot claim that no request or effect
occurred. Rotation and revocation fence subsequent dispatch according to the
existing owner contract; they do not undo in-flight effects or promise instant
revocation at an external service. An old placeholder never silently gains a
new generation's authority.

### Scope

This is an optional exact-profile capability for supported tool protocols.
Qualification must establish the claimed process, transport and response
boundary, including same-user access, alternate transports and returned data.
Substitution and destination matching alone prove no non-readability guarantee.
An unqualified profile cannot satisfy a required guarantee and must not
silently fall back to raw environment or file injection. Keeping a value hidden
also does not establish that every authorized remote action is appropriate.

Credentials a tool must read in clear (for example a file-based SSH key) remain
outside that guarantee; an explicitly authorized profile and grant declare
them agent-readable. Product policy selecting credentials and allowed uses
belongs to the Orchestrator; exact runtime authorization and credential custody
remain with the existing owners. This proposal requires no universal proxy,
new bounded context or parallel custody service.

### Evidence

Substitution and refusal observations use the existing bounded observation
path and proven operation/generation attribution. They carry only scoped
credential and destination references plus outcome, never credential values,
authorization-bearing placeholders or secret-bearing URLs. They are evidence,
not replacement grant authority.

## Consequences

- A qualified profile can keep raw tool credentials outside its demonstrated
  agent-readable boundary; unsupported profiles retain explicit limitations.
- Rotation or revocation invalidates stale authority. Using a new generation
  requires a separately valid grant; it is never an automatic rebind.
- Profiles declare whether tool egress passes through the Host and which
  credentials remain agent-readable.
- Contained-turn and the ADR-0090 provider broker are unchanged.

### Acceptance scenarios

1. An authorized request on a qualified profile carries its placeholder: the
   Host substitutes under the exact current grant; remote success is a
   separate observation.
2. The placeholder is used outside its authorized destination or request:
   substitution is refused before releasing the credential on that route.
3. The selected profile exposes only a placeholder in the agent environment;
   qualification separately covers other process and response paths.
4. The credential is rotated mid-operation: stale-generation dispatch is
   refused. A new generation is usable only under separately valid authority.
5. The operation ends: later requests with its placeholder are refused.
6. No observation contains a credential value.
7. The requested non-readability guarantee is unqualified: admission refuses
   that requirement, without silently injecting a raw credential instead.
