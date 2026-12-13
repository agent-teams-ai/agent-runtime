---
id: runtime.docs.index
type: index
status: active
owner: architecture
summary: Canonical reading order for Agent Runtime architecture and evidence.
---

# Agent Runtime architecture

- [Shared Research Integration Plan](spikes/shared-research-integration-plan.md)

## Choose a task

| Task | Start here |
| --- | --- |
| Author or qualify a reusable SDK surface | [Universal SDK standard](https://github.com/agent-teams-ai/.github/blob/main/docs/universal-sdk-standard.md), preserving the separate [SDK-growth profile](../architecture/sdk-growth/profile.yaml) |

Use these routes to locate the owning authority or the exact evidence first.
The canonical reading order and status vocabulary below still govern the
affected architecture; the task map does not waive required reading or gates.

| Task | Start here |
| --- | --- |
| Establish runtime scope and authority | [Runtime profile and activation](decisions/0001-runtime-profile-and-activation-boundaries.md), then the canonical reading order |
| Change contained-turn execution or private access | [Contained Agent Turn V1](decisions/0010-contained-agent-turn-v1-operation-authority.md), [private access and shutdown](decisions/0009-contained-turn-private-access-and-host-shutdown-boundary.md), [executable oracle](../experiments/runtime-profile-behavior/spec/runtime-operation-oracle/README.md) |
| Plan greenfield interactive sessions | [Ordinary user-session Codex](decisions/0090-ordinary-user-session-codex-execution-profile.md), [interactive session slice](decisions/0091-interactive-agent-session-synthetic-vertical-slice.md), [first-slice qualification](spikes/interactive-session-c-first-slice-qualification.md) |
| Check whether a target is qualified | [Readiness](architecture/readiness.md), [exact target registry](architecture/qualification-registry.json), [traceability](architecture/evidence-traceability.md) |
| Change feature boundaries or composition | [Feature Module Standard](architecture/feature-module-standard-v1-candidate.md#new-production-features), [Get Modular adoption](architecture/get-modular-adoption.md), [Foundation adoption](architecture/foundation-adoption.md) |
| Review provider, platform, storage or recovery evidence | Use the relevant campaign in the [canonical reading order](#canonical-reading-order); reconcile historical evidence with current readiness |
| Research a future architecture | [Shared research integration plan](spikes/shared-research-integration-plan.md), [greenfield foundation research](#greenfield-foundation-research); proposals and experiments are not production authority |
| Plan long-lived caller contracts and change cost | [S5 configuration/recovery explanations](architecture/agent-runtime-architecture-program-s3-s5-features-host.md#s5-caller-explanation-acceptance), [measured change locality](architecture/agent-runtime-greenfield-foundation-plan.md#32-рост-большой-кодовой-базы), [product archive boundary](architecture/agent-runtime-greenfield-foundation-plan.md#product-archive-boundary); existing S1–S5/C0–C3 owners and qualification limits remain |
| Change documentation | [Deterministic documentation governance](decisions/0007-deterministic-documentation-governance.md) |

## Canonical reading order

Read documents in this order:

1. `decisions/0001-runtime-profile-and-activation-boundaries.md` - canonical
   accepted profile, security, access, and activation boundaries.
   Immediately after it, read
   `decisions/0002-architecture-reconciliation-tenancy-and-operator-recovery.md`
   - the reconciliation of the parallel foundation documents, hosted-tenancy
   vocabulary, owner-local recovery model, and phased operator controls. Then
   read `decisions/0003-runtime-cutoff-barriers-and-scope-disposition.md` - the
   target-specific cutoff boundaries, orthogonal predecessor barriers, exact
   effect-identity boundary, and normalized scope-disposition rules. Then read
   `decisions/0004-pre-materialization-dispatch-prevention.md` - the durable
   negative operation-intent guard, dispatch ordering, anti-resurrection, and
   automated external-effect identity requirements. Then read
   `decisions/0005-runtime-context-package-identities.md` - the accepted private
   package identities and the rule that scaffolding accompanies a real vertical
   slice. Then read proposed
   `decisions/0006-orthogonal-runtime-operation-state-and-effect-continuity.md`
   as the broader design input, followed by accepted
   `decisions/0010-contained-agent-turn-v1-operation-authority.md`, the
   deliberately narrow Contained Agent Turn V1 authority, and its
   synthetic executable oracle at
   `../experiments/runtime-profile-behavior/spec/runtime-operation-oracle/README.md`.
   For contained-turn vs the sibling product, also read
   `architecture/subscription-runtime-port-candidates.md` — protocol
   encyclopedia and named anti-patterns `SR-AP-1` … `SR-AP-11`, not a spawn
   template.
   Documentation changes follow accepted
   `decisions/0007-deterministic-documentation-governance.md`, which is pinned
   in the immutable accepted-decision registry. Production application
   composition follows accepted
   `decisions/0008-private-embedded-runtime-access-entrypoint.md`, which owns
   the private scope-bound Runtime access entrypoint and its direct Pure DI
   boundary. Read companion
   `decisions/0009-contained-turn-private-access-and-host-shutdown-boundary.md`
   for the ordinary caller handle, durable cancellation, identity separation,
   and Host-shutdown truth boundary. Then read
   `decisions/0012-provider-access-authority-in-contained-turn-composition.md`,
   which corrects only ADR-0009's closed dependency enumeration to include the
   Provider Access consumer port. Then read
   `decisions/0014-darwin-provider-candidate-platform-qualification.md`, which
   accepts only the narrow unqualified Darwin arm64 provider candidate
   direction without changing ADR-0010 operation semantics or Linux authority.
   Then read
   `decisions/0017-feature-module-production-scope-roles.md`, which classifies
   every production module by its real role, keeps the four unmigrated modules
   explicitly pending, and owns the Filesystem Custody platform identity.
   Finally read proposed
   `decisions/0016-contained-turn-consumer-module-standard-adoption.md`, which
   keeps the existing seven-port composition explicitly outside the active
   passive setup Assembly scope.
2. `architecture/evidence-traceability.md` - canonical mapping from scoped
   observations to the smallest promoted architecture rules.
   Immediately after it, read
   `architecture/qualification-registry.json` - the fail-closed exact target
   registry for complete provider, provider-adapter, binary-closure, platform,
   credential-route, storage-topology, transport-topology, and failure-domain
   tuples, plus evidence hashes, limitations, and readiness links. Its schema is
   `architecture/qualification-registry.schema.json`.
3. `architecture/readiness.md` - current qualification register and the single
   owner of open implementation, production, and deployment gates.
4. `spikes/stage-a-profile-foundation-results.md` - adversarial Stage A
   foundation results, remaining partials, and implementation gates.
5. `spikes/stage-b-runtime-execution-results.md` - adversarial execution,
   OpenCode bootstrap, credential lifecycle, and combined recovery evidence.
6. `spikes/stage-c-provider-profile-and-opencode-operation-results.md` -
   provider/profile roundtrip, OpenCode operation, isolation, cancellation,
   recovery, and final-campaign evidence.
7. `spikes/opencode-hosting-e2e-results.md` - real OAuth plus deterministic
   OpenCode hosting conformance, counterexamples, and adapter contracts.
8. `spikes/linux-nonroot-containment-egress-results.md` - scoped non-root
   container/cgroup custody, resource limits, internal-network behavior, and
   same-network egress counterexample.
9. `spikes/opencode-container-tls-gateway-results.md` - immutable OpenCode
   container closure, cold-start dependency counterexamples, application TLS
   gateway, byte/time/redirect policy, and pinned-IP evidence.
10. `spikes/opencode-macos-conformance-results.md` - Apple Silicon process,
   APFS, state-bootstrap, recovery, and remaining containment evidence.
11. `spikes/macos-keychain-custody-results.md` - disposable file-backed
   Keychain mode, lock, backup-generation, concurrent-update, and custody
   boundary evidence.
12. `spikes/macos-codex-claude-cli-conformance-results.md` - scoped local
   real-login Codex and Claude binary-pair, instruction-isolation, stream,
   effect-verification, concurrency, and SIGINT evidence.
13. `spikes/macos-codex-app-server-conformance-results.md` - scoped stable
   JSONL-over-stdio handshake, schema, environment, instruction-source,
   concurrency, same-thread overlap, interrupt, and resume evidence.
14. `spikes/macos-codex-app-server-effects-results.md` - scoped successful
   and failed effect lifecycle, completed-request replay, output drain,
   explicit serialization, interrupt, and crash recovery evidence.
15. `spikes/macos-claude-agent-sdk-conformance-results.md` - scoped current
   TypeScript SDK isolation, environment, stream-drain, concurrent query,
   cwd-scoped resume, macOS sandbox, interrupt-queue, and abort evidence.
16. `spikes/macos-claude-session-store-conformance-results.md` - scoped
   current-SDK restore after local deletion, opaque-entry integrity
   counterexample, append retry, mirror failure, timeout, and capability
   evidence.
17. `spikes/macos-claude-tools-hooks-conformance-results.md` - scoped
   current-SDK synthetic in-process and stdio MCP, hook authorization,
   callback shadowing, containment, error, timeout, interrupt, environment,
   and cleanup evidence.
18. `spikes/macos-claude-mcp-failure-conformance-results.md` - scoped
   current-SDK retry duplication, idempotency-key reconciliation,
   crash-after-effect ambiguity, and detached-descendant evidence.
19. `spikes/macos-claude-subagent-parallel-results.md` - scoped
   programmatic-subagent, parallel-call, child authorization, parent-abort,
   and SessionStore-tree evidence with retained negative assertions.
20. `spikes/macos-claude-subagent-stdio-results.md` - scoped one-process
   sequential and two-process same-host external-stdio child delivery,
   overlap, assistant grouping, parent-abort, built-in child,
   duplicate-launch, and `subagent_type` roster-gate evidence.
21. `spikes/postgresql-concurrency-results.md` - accepted single-host and scoped
   two-physical-host command idempotency, link-loss, dispatch fencing,
   outbox/inbox, crash, and logical-restore evidence plus the remaining
   partition and HA gates.
22. `spikes/connect-replay-results.md` - accepted local Node HTTP/1.1 and HTTP/2
   timeout, explicit cursor replay, typed cursor-error, slow-consumer, and
   GOAWAY evidence plus external transport/SDK gates.
23. `spikes/stage-f-authority-lease-custody-results.md` - scoped PostgreSQL
   concurrency, unknown-response, authority cutoff, lease, effect, child
   custody, and terminal-receipt contract evidence.
24. `spikes/stage-g-profile-environment-contracts-results.md` - randomized
   source precedence, resource/instruction algebra, environment projection,
   immutable revision, and fail-closed classifier evidence.
25. `spikes/stage-h-version-skew-migration-results.md` - consumer-first event
   evolution, poison quarantine, inbox replay, retirement, binary-lease, and
   expand/backfill/contract migration evidence.
26. `spikes/stage-i-streaming-egress-results.md` - request/response budgets,
   post-header terminal classification, cancellation, backpressure, and
   concurrent streaming evidence.
27. `spikes/stage-j-storage-failure-recovery-results.md` - scoped ext4 ENOSPC,
   state/outbox atomicity, SIGKILL recovery, checksum-corruption detection,
   verified restore, and cleanup evidence.
28. `spikes/stage-d-cross-context-reconciliation-results.md` - collector,
   hosted ingestion, binding, and preparation consistency evidence.
29. `spikes/stage-e-security-time-and-idempotency-results.md` - secret
   separation, idempotency retention, and clock/expiry evidence.
30. `spikes/stage-k-capacity-fairness-results.md` - capacity idempotency,
   finite fairness, overload, reclaim fencing, authoritative time, restart,
   cleanup, and soak evidence.
31. `spikes/stage-l-postgres-failover-results.md` - streaming replication,
   quorum loss, external fencing, promotion, authority advance, rewind, and
   reparent evidence.
32. `spikes/stage-m-egress-policy-results.md` - signed egress authorization,
   dispatch-time revalidation, transport closure, monotonic time, and complete
   digest-preimage evidence.
33. `spikes/stage-n-binary-revision-results.md` - complete binary closure,
   compatibility, activation, assignment, rollback, retention, GC, replay,
   clock, and private-state evidence.
34. `spikes/sandbox-backend-hosting-qualification-results.md` - scoped hosted
   Docker, OpenSandbox, and Kubernetes Agent Sandbox density, lifecycle,
   recovery, isolation, and adapter-gap feasibility evidence.
35. `../experiments/sandbox-backend-hosting/README.md` - the retained disposable
   hosted harness; it is not production code or a backend selection.
36. `../experiments/rust-system-boundaries/README.md` - synthetic Rust Local
   Supervisor and Execution Guardian feasibility evidence, exact fail-closed
   scope, and platform limitations. This is not production qualification.
37. `spikes/rust-system-boundaries-production-gates.md` - proposed closed-world
   production qualification gates for platform custody, generation health,
   protocol compatibility, signing, provenance, and rollback.
38. `spikes/runtime-profile-behavior.md` - provider behavior evidence and
   historical hypotheses. It is not an implementation specification.
39. `../experiments/runtime-profile-behavior/README.md` - experiment status and
   the candidate behaviors known to be superseded or falsified.
40. `architecture/foundation-adoption.md` - executable Engineering Foundation
   capabilities, deferred applicability gates, maintainability budgets, and the
   reviewed bounded-context scaffolding workflow.
41. [Feature Module Standard v1](architecture/feature-module-standard-v1-candidate.md#new-production-features)
   - repository-wide new-feature requirements and the separate active
   conformance scope of three features in two roots.
42. `spikes/runtime-setup-l0-dogfooding-evidence.md` - executable evidence for
   the product-owned Runtime Setup Pure DI baseline and fail-closed gates for
   any later module layer.
42. `spikes/opencode-acp-1-18-25-contract-validation.md` - synthetic official
   SDK and Host/OpenCode policy characterization, retained normalized OpenCode
   observation boundaries, and explicit production deferrals.
43. `architecture/subscription-runtime-port-candidates.md` - sibling
   subscription-runtime as a protocol encyclopedia; named contained-turn
   anti-patterns `SR-AP-1` … `SR-AP-11`. Not production authority.

Document status vocabulary:

- `accepted`: canonical architecture unless superseded by a later ADR;
- `proposed`: not approved for implementation;
- `evidence reference`: observations are retained, but architecture conclusions
  may be superseded;
- `falsified`: a hypothesis contradicted by later evidence.

Production code must not use an evidence document as its architecture source
of truth. Accepted ADR-0001 through ADR-0010, ADR-0012 through ADR-0015, and
ADR-0017 through ADR-0023 and ADR-0090/ADR-0091, excluding proposed ADR-0006, proposed ADR-0016, and the unassigned ADR
identities, plus the promoted-rule column of the traceability matrix are normative for production
architecture. ADR-0007 governs deterministic documentation changes.
Supporting architecture documents are accepted only as amended by the ADRs.
Readiness status is intentionally separate and cannot change domain ownership. A spike's
`Remaining gates` section is historical as of that campaign;
`architecture/readiness.md` is the current gate register.

Qualification lookup is fail closed. A target must match every dimension in
`architecture/qualification-registry.json` as one complete scalar tuple:
provider, provider adapter, binary closure, platform, credential route, storage
topology, transport topology, and failure domain. Arrays of independent values
are forbidden because their Cartesian product would invent unobserved targets.
An omitted tuple is `unqualified`; `provider-neutral` is an explicit value, not
a wildcard. `pnpm architecture:registry` verifies all traceability rows, target
shapes, duplicate/conflicting tuples, readiness links, evidence files, and
pinned SHA-256 identities. The same command accepts `--target-json
'<eight-dimension JSON object>'` for an exact whole-tuple lookup; an unmatched
target returns `unqualified`.

Current passive composition adoption: [ADR-0015](decisions/0015-passive-setup-static-assembly-adoption.md)
and [Get Modular adoption](architecture/get-modular-adoption.md). This is authority
groundwork, not delivered adoption or provider qualification.

- [ADR-0090: Ordinary user-session Codex execution profile](decisions/0090-ordinary-user-session-codex-execution-profile.md) accepts the ordinary contract; implementation and qualification remain pending.

Accepted interactive successor, separate from the frozen contained-turn path;
implementation, Host adoption and qualification remain pending:

- [ADR-0091: Interactive Agent Session synthetic vertical slice](decisions/0091-interactive-agent-session-synthetic-vertical-slice.md)
- [ADR-0092: Provider implementation workspace library](decisions/0092-provider-implementation-workspace-library.md)
- [Interactive session C first slice qualification](spikes/interactive-session-c-first-slice-qualification.md)

Accepted portable-continuation design, with the current API explicitly unsupported
for separate no-turn context application:

- [ADR-0104: Portable Continuation Context Application Design](decisions/0104-portable-continuation-context-application-design.md)
  fixes future application identity, exact target/context evidence, current
  authority and unknown-outcome readback semantics. It does not admit an API,
  implementation, provider capability or broader Runtime v3 adoption.

Accepted observation design, with implementation and provider coverage pending:

- [ADR-0100: Published native compaction observation](decisions/0100-published-native-compaction-observation.md)
  separates backend-owned transcript policy from Runtime observations. It
  neither qualifies context preservation nor authorizes automatic reapplication;
  ADR-0104 retains the separate future no-turn application semantics.

Proposed cross-profile security qualification for the ordinary and interactive
profiles; it creates no registry tuple:

- [Agent-reachable control credential qualification](spikes/agent-reachable-control-credential-qualification.md)

## Greenfield foundation research

- [Agent Runtime Industry Architecture Research](spikes/agent-runtime-industry-architecture-research.md)

- [Agent Runtime Framework Research](spikes/agent-runtime-framework-research.md)
- [Agent Runtime Durability Research](spikes/agent-runtime-durability-research.md)
- [Agent Runtime Library Research](spikes/agent-runtime-library-research.md)
- [Agent Runtime Antipattern Register](spikes/agent-runtime-antipattern-register.md)
- [Agent Runtime Modular Research Review](spikes/agent-runtime-modular-research-review.md)
- [Agent Runtime Modular Architecture Spikes](spikes/agent-runtime-modular-architecture-spikes.md)
