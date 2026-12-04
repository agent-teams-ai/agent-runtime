---
id: ADR-0094
type: adr
status: proposed
owner: architecture
summary: Proposes a bounded, secret-free failure classification in Runtime Published Language so the Orchestrator can hold an Agent that cannot run, without AR retry.
related:
  - ADR-0006
  - ADR-0010
  - ADR-0090
  - ADR-0091
  - runtime.architecture.architecture-program-plan
---

# ADR-0094: Published person-actionable failure classification

Status: proposed

Date: 2026-12-03. Baseline: `2e4d132a`. Proposed by an agent for owner
review; it changes no accepted decision, code or qualification.

## Context

The runtime's published failures are technical. ADR-0091 distinguishes invalid
input, conflict, stale generation or operation, unsupported capability,
dependency unavailable, handoff uncertainty, checkpoint problems, output limit
and cleanup uncertainty. ADR-0090 runs a per-attempt preflight for
authentication and the model list with no fallback.

None of these tell the Orchestrator that an Agent cannot run until a person
acts. Scenario: a subscription login expires overnight. Schedules, assignments
and wakes keep activating the Agent, each attempt fails preflight with
`dependency unavailable`, and many Work items fail one by one. Nobody gets a
single "re-authenticate" signal, and nothing says when a used-up provider
allowance resets.

The Orchestrator's OD-004 now asks for this classification and an Agent-level
hold on its side
([agent-teams-orchestrator#130](https://github.com/agent-teams-ai/agent-teams-orchestrator/pull/130)).
A comparable product, Paperclip, attaches an error family and a "retry not
before" time to every adapter result, parks an agent on authentication or
configuration errors, and holds new automatic wakes on provider quota until the
reported reset
([source audit](https://github.com/agent-teams-ai/engineering-research/blob/1a42829/docs/competitors/paperclip-capability-audit-2026-12-03.md#implications-and-limits)).

## Decision

### Classification

Every failed preflight, session open or operation carries one classification
from a closed set, in addition to the existing technical failure:

| Class | Meaning | Person action |
| --- | --- | --- |
| `reauth_required` | provider access exists but needs a person to sign in again | re-authenticate |
| `allowance_exhausted` | the provider reported its usage allowance is used up | wait or change plan |
| `configuration_invalid` | the bound execution configuration cannot work as written | edit configuration |
| `model_unavailable` | the configured model is not offered to this binding | choose a model |
| `model_refusal` | the provider refused the request on content grounds | review the request |
| `input_rejected` | the provider establishes that the exact input violates an input constraint under the current binding, such as a request or context limit | revise the input or binding as appropriate |
| `transient_dependency` | a dependency failed in a way expected to clear by itself | none |
| `unclassified` | none of the above is established | inspect diagnostics |

`allowance_exhausted` may carry a `notBefore` instant when the provider reports
one. Each classification separately reports whether provider work is proven
not to have started, proven to have started, or remains unknown. Preserve
positive start evidence; absence of evidence is reported as unknown.

The classification is provider-neutral and secret-free. Accounts, account
identifiers, tokens and provider error bodies stay private to the runtime.
Adapters map provider signals to a class; when the mapping is not certain, the
class is `unclassified`.

`input_rejected` describes an established input refusal. It proves
neither that all other binding conditions are valid nor that provider work or
effects did not start; the independent start-evidence field remains required.
The runtime never trims, compacts or resends input because of the classification.
Preparing different input or selecting a different binding belongs to the
Orchestrator under its existing authority.

### Published enforcement strength

A binding may publish bounded enforcement facts from its existing exact
capability manifest and qualification evidence: the admitted tool-approval or
permission guarantee, its enforcing boundary and its limitations. Bind these
facts to the current binding/profile and qualification revision; a provider-wide
label is not enough.

Descriptive labels such as `provider` or `client_boundary` identify a
mechanism, not an ordering of isolation strength or proof of hostile containment.
A qualified runtime, Host or tool boundary may enforce a required guarantee
outside the provider. Missing evidence is explicitly `unqualified`, never
silently represented as a qualified weaker capability.

The Orchestrator compares the relevant qualified guarantees with its required
trust policy. The publication itself grants no authority, widens no capability
and never permits a weaker fallback. Reuse the existing capability and
qualification owners; this proposal selects no new security service or separate
guarantee registry. T3 Code's declared enforcement label illustrates why a
declaration without a consuming policy is insufficient
([source audit](https://github.com/agent-teams-ai/engineering-research/blob/b815a14/docs/competitors/t3code-capability-audit-2026-12-03.md#defects-and-risks)).

### No retry, no fallback

The classification is information for the Orchestrator. It never makes an
operation claimable again, never becomes `known_not_accepted` without the
existing evidence, and never triggers a runtime retry, account switch or model
switch ([ADR-0006](0006-orthogonal-runtime-operation-state-and-effect-continuity.md),
[ADR-0010](0010-contained-agent-turn-v1-operation-authority.md), ADR-0090).
Holding the Agent, deferring activations and deciding a product retry belong to
the Orchestrator.

### Verification

The runtime offers a verification operation for a binding that runs the same
preflight without starting a turn and returns the same classification. The
Orchestrator may call it after a configuration change or before releasing a
hold. Verification rechecks authority and the exact current binding revision;
it never creates an operation dispatch claim, starts a turn, changes account or
model, or replays a failed operation. A successful probe of an older binding
cannot clear a hold on a newer one; hold ownership remains with the Orchestrator.

## Consequences

- One expired login or used-up allowance becomes one person-actionable signal
  instead of many unexplained failures.
- Provider adapters must declare their class mapping; unmapped signals are
  `unclassified`, never guessed.
- The Runtime Published Language gains the classification, `notBefore` and
  qualification-bound enforcement facts; the existing technical failure kinds
  are unchanged.
- Contained-turn is unchanged.

### Acceptance scenarios

1. A binding's login has expired: preflight fails with `reauth_required` and
   provider work provably not started; no retry.
2. The provider reports its allowance used up with a reset time:
   `allowance_exhausted` with `notBefore`; the runtime does not wait or retry.
3. An unknown provider error: `unclassified`, with diagnostics, never mapped
   to a person-actionable class.
4. A failure after provider work demonstrably started: preserve that start
   evidence. Without such proof, report unknown. Both retain the operation's
   existing effect and reconciliation rules.
5. Verification after a configuration fix returns success without starting a
   turn.
6. No published field contains an account identifier, token or provider error
   body.
7. An established input-limit refusal: `input_rejected`; no trim or resend,
   and no inferred absence of work or effects. Binding verification remains an
   independent preflight, not validation of the rejected input.
8. A profile with no qualified enforcement evidence publishes `unqualified`;
   it cannot satisfy a required guarantee by choosing a mechanism label.
9. Qualified Host or tool-boundary evidence may satisfy the corresponding
   required capability; a provider-native label alone cannot.
