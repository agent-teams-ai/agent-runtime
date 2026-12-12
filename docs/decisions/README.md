---
id: runtime.decisions.index
type: index
status: active
owner: architecture
summary: Lifecycle index for Agent Runtime architecture decisions.
related:
  - ADR-0001
  - ADR-0002
  - ADR-0003
  - ADR-0004
  - ADR-0005
  - ADR-0006
  - ADR-0008
  - ADR-0009
  - ADR-0010
  - ADR-0012
  - ADR-0013
  - ADR-0014
  - ADR-0015
  - ADR-0016
  - ADR-0017
  - ADR-0018
  - ADR-0019
  - ADR-0020
  - ADR-0021
  - ADR-0022
  - ADR-0023
  - ADR-0024
  - ADR-0090
  - ADR-0091
  - ADR-0092
  - ADR-0093
  - ADR-0094
  - ADR-0097
  - ADR-0098
  - ADR-0099
  - ADR-0100
  - ADR-0101
  - ADR-0102
  - ADR-0103
  - ADR-0104
  - ADR-0105
blocked_by: []
code_anchors:
  - enforcement: required
    pattern: architecture/decisions/accepted-decisions.json
---

# Architecture Decision Index

Architecture decisions use stable `ADR-NNNN` identities. Accepted decisions are
immutable evidence; a later change uses an explicit superseding decision.

Research links in individual decisions pin historical evidence. Use the
[current shared research index](https://github.com/agent-teams-ai/engineering-research/blob/main/docs/competitors/README.md)
to discover corrections; current owner decisions and qualification records
control what is accepted or implemented. A proposal merge changes neither.

## Proposed

- [ADR-0105: Interactive turn liveness budgets](0105-interactive-turn-liveness-budgets.md)
  proposes progress-based liveness budgets for long interactive turns, handled
  through existing interrupt, cutoff and reconciliation rules.
- [ADR-0093: Interactive steering into an active turn](0093-interactive-steering-into-an-active-turn.md)
  proposes an operation-bound steer capability with acknowledged, queued,
  refused and uncertain outcomes; steering never interrupts.
- [ADR-0094: Published person-actionable failure classification](0094-published-person-actionable-failure-classification.md)
  proposes a closed, secret-free failure classification so the Orchestrator can
  hold an Agent that cannot run; the runtime still never retries.
- [ADR-0097: Interactive queue hold after interrupt or uncertainty](0097-interactive-queue-hold-after-interrupt-or-uncertainty.md)
  proposes scoped queue holds and principal-bound edits, preserving authorized
  autonomy and the required block on unresolved handoff.
- [ADR-0098: Host resource containment for concurrent agent processes](0098-host-resource-containment-for-concurrent-agent-processes.md)
  proposes profile-qualified resource envelopes under the existing custody
  owner and attributed resource-kill evidence, without retry.
- [ADR-0099: Published provider allowance window observation](0099-published-provider-allowance-window-observation.md)
  proposes optional, secret-free allowance observations with explicit freshness
  limits and no quota reservation or automatic resume.
- [ADR-0101: Agent-usable credentials without agent-readable values](0101-agent-usable-credentials-without-agent-readable-values.md)
  proposes qualified Host substitution of tool credentials at egress under
  existing owners and exact operation, destination and generation grants.
- [ADR-0102: Provider permission option mapping](0102-provider-permission-option-mapping.md)
  proposes that permission answers map provider options by declared kind,
  never by position, and never persist a grant without explicit authority.
- [ADR-0103: Hosted sandbox claim authentication and mounted identity](0103-hosted-sandbox-claim-authentication-and-mounted-identity.md)
  proposes scoped claim authority, reconciliation before uncertain pool reuse,
  and qualified platform identity in hosted execution.
- [ADR-0016: Contained-turn Consumer Module Standard pending adoption](0016-contained-turn-consumer-module-standard-adoption.md)
  classifies the existing seven-port Pure DI boundary as explicitly not adopted
  until a separate contained-turn Assembly migration is accepted.
- [ADR-0006: Orthogonal runtime-operation state and effect continuity](0006-orthogonal-runtime-operation-state-and-effect-continuity.md)
  remains the broader design proposal. ADR-0010 accepts only its narrow V1
  subset without mutating this document.

## Accepted

- [ADR-0001: Runtime profile and activation boundaries](0001-runtime-profile-and-activation-boundaries.md)
- [ADR-0002: Architecture reconciliation, tenancy, and operator recovery](0002-architecture-reconciliation-tenancy-and-operator-recovery.md)
- [ADR-0003: Runtime cutoff barriers and scope disposition](0003-runtime-cutoff-barriers-and-scope-disposition.md)
- [ADR-0004: Pre-materialization dispatch prevention](0004-pre-materialization-dispatch-prevention.md)
- [ADR-0005: Runtime context package identities](0005-runtime-context-package-identities.md)
- [ADR-0007: Deterministic documentation governance](0007-deterministic-documentation-governance.md)
- [ADR-0008: Private embedded Runtime access entrypoint](0008-private-embedded-runtime-access-entrypoint.md)
  introduced the private scope-bound handle with the AR-1 Codex query. Current
  traceability in
  [readiness](../architecture/readiness.md#profiles-settings-and-environment)
  records the sibling `RuntimeAccessHandle.claudeCodeSetup.inspect`
  implementation under the same private composition boundary. That additive
  query does not qualify a Claude executable, provider route, production
  collector, deployment, or any access, trust, installation, or execution
  capability; ADR-0008 remains immutable historical authority.
- [ADR-0009: Contained turn private access and Host shutdown boundary](0009-contained-turn-private-access-and-host-shutdown-boundary.md)
  adds the trusted contained-turn handle, durable-cancellation meaning, and
  Host-shutdown truth boundary without changing ADR-0008.
- [ADR-0010: Contained Agent Turn V1 operation authority](0010-contained-agent-turn-v1-operation-authority.md)
  accepts the narrow one-attempt operation contract while preserving the
  broader proposed ADR-0006 as design input.
- [ADR-0012: Provider Access authority in contained-turn composition](0012-provider-access-authority-in-contained-turn-composition.md)
  replaces only ADR-0009's six-member composition enumeration with the exact
  seven-member dependency object; every other ADR-0009 invariant remains in
  force.
- [ADR-0013: Scoped Feature Module Standard v1 adoption](0013-feature-module-standard-v1-candidate-adoption.md)
  accepts active conformance only for the three named features in Agent
  Execution and Provider Access; it does not claim repository-wide conformance.
- [ADR-0014: Darwin provider candidate platform qualification](0014-darwin-provider-candidate-platform-qualification.md)
  accepts exact Codex and Claude Darwin arm64 revisions as unqualified
  candidates without changing Linux authority or ADR-0010 operation semantics.

- [ADR-0015: Passive setup static Assembly adoption](0015-passive-setup-static-assembly-adoption.md)
  accepts only the static passive construction contract, narrowly amending
  ADR-0008 while preserving historical HOLD evidence and all other invariants.
- [ADR-0017: Feature Module Standard production scope roles](0017-feature-module-production-scope-roles.md)
  classifies every production module by its real role, keeps the four
  unmigrated modules explicitly pending, names the Filesystem Custody platform
  identity, and rejects unclassified production packages.
- [ADR-0018: Declared production module edges](0018-declared-production-module-edges.md)
  requires a declared acyclic module edge, a curated assembly entry, and an
  outward-integration layer for every dependency between governed modules.
- [ADR-0019: Stable filesystem custody feature activation](0019-stable-filesystem-custody-feature-activation.md)
  activates the Filesystem Custody platform module as one cohesive feature with
  a contracts-only public entry and its runtime behind the composition entry.
- [ADR-0020: Runtime Configuration feature activation](0020-runtime-configuration-feature-activation.md)
  activates the Runtime Configuration bounded context as two Feature Module
  Standard v1 features with a runtime edge onto Filesystem Custody.
- [ADR-0021: Runtime Security feature activation](0021-runtime-security-feature-activation.md)
  activates the Runtime Security bounded context as four Feature Module
  Standard v1 features with a runtime edge onto Filesystem Custody.
- [ADR-0022: Host-app composition directory assembly grammar](0022-host-app-composition-directory-assembly-grammar.md)
  lets an active host-app list extra `src/composition/*.ts` assembly files that
  may contain process-lifecycle behavior without rewriting ADR-0013 or
  activating Embedded Runtime.
- [ADR-0023: Embedded Runtime host-app feature activation](0023-embedded-runtime-host-app-feature-activation.md)
  activates Embedded Runtime as a host-app under Feature Module Standard v1
  with extra composition assembly files and without moving host custody.
- [ADR-0024: Get Modular resource scopes for ordinary owners and Provider Access grants](0024-get-modular-resource-scopes-for-ordinary-owners-and-provider-access-grants.md)
  admits `@get-modular/resources` for ordinary Host owners and
  Provider Access grants and `@get-modular/conformance` as a development-only
  test dependency, extending ADR-0015's import rule and narrowly
  superseding its no-resource-manager statement for ordinary owners.
- [ADR-0090: Ordinary user-session Codex execution profile](0090-ordinary-user-session-codex-execution-profile.md)
- [ADR-0091: Interactive Agent Session synthetic vertical slice](0091-interactive-agent-session-synthetic-vertical-slice.md)
  accepts the scoped persistent Claude successor, durable input/control owner
  and synthetic-first C checkpoint; implementation/adoption remain pending and
  contained-turn authority is unchanged.
- [ADR-0092: Provider implementation workspace library](0092-provider-implementation-workspace-library.md)
  selects the provider implementation workspace package and scoped native adoption;
  implementation and qualification remain separately evidenced.
- [ADR-0100: Published native compaction observation](0100-published-native-compaction-observation.md)
  accepts bounded observation semantics and backend transcript ownership as
  design only; API implementation, adoption and provider qualification remain
  pending. It does not authorize automatic context reapplication.
- [ADR-0104: Portable Continuation Context Application Design](0104-portable-continuation-context-application-design.md)
  accepts the bounded technical semantics for future no-turn application to a
  fresh continuation target. The current API is unsupported for that capability;
  implementation, scoped adoption and actual receiver qualification remain pending.

## Superseded

No superseded decisions.
