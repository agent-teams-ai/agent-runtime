# agent-runtime

Provider-neutral managed runtime for launching and controlling coding agents

## Status — PAUSED until the owner's explicit «ГО»

**Owner instruction, 2026-12-11: all development of this repository is paused.**
Resume only after the owner explicitly says **«ГО»** for this repository and
identifies the work to resume. A roadmap, an earlier task, a passing check, or
a generic instruction to continue is not that authorization.

The pause includes implementation, refactoring, dependency updates, integration,
TEST fixtures and qualification campaigns, CI/tooling development, and merging
or releasing those changes. Keep existing implementation PRs on hold. The current
request authorizes only recording this pause in the README and PR descriptions,
including delivery of that documentation; it does not resume development.

Live-update-first remains the shared architectural rule across the ecosystem.
It does not transfer Runtime or Keeper responsibilities to LMU, and it does not
authorize work in either paused repository. Existing architecture decisions,
plans and evidence remain reference material; their continuation instructions
are inactive until the explicit owner «ГО».

The [Orchestrator](https://github.com/agent-teams-ai/agent-teams-orchestrator)
owns collaboration and operation admission; [Management](https://github.com/agent-teams-ai/agent-teams-management)
is the candidate reusable product-authority owner, and [Identity](https://github.com/agent-teams-ai/identity)
owns account/authentication. Runtime retains technical execution, custody,
permission enforcement and containment evidence under its existing contracts.
[Agent Teams Frontend](https://github.com/agent-teams-ai/agent-teams-frontend)
and neutral [UI Foundation](https://github.com/agent-teams-ai/ui-foundation)
own presentation and do not become Runtime dependencies. These navigation links
introduce no new authority contract or production integration.

## Contributing during the v3 rewrite

This section applies only after the explicit owner «ГО» and only within the
scope that the owner resumes. It is not an instruction to work during the pause.

Follow the [v3 program plan](docs/architecture/agent-runtime-architecture-program-plan.md#1-goal-scope-and-completion)
for changes to active ordinary execution. V3 is delivered by coherent slices in
the target architecture. Existing code and meaningful tests provide behavioral
reference; they are not a baseline to copy wholesale into the new implementation.
Reuse the libraries and shared implementations explicitly retained by the plan.

- Continue scoped bug fixes and reliability, CI and tooling maintenance for
  active code. These support current development and the v3 delivery.
- Put substantial new execution, storage and Host behavior in its owning v3
  slice. Check the existing owner and mechanism before adding a new one; avoid
  building a second implementation in the old architecture for later rewriting.
- Preserve useful behavioral tests, durable state and recovery obligations.
  Keep contained-turn frozen under its existing contracts; maintenance of
  active/shared code does not unfreeze it.

For durable operation ownership and PostgreSQL work, use the
[S2 operations and storage sequence](docs/architecture/agent-runtime-architecture-program-s2-operations-storage.md#split-cards-integration-and-minimal-checks):
operation contracts and engine first, durable adapters next, then the coordinated
Host/execution integration. Keep the distinction between scoped test evidence
and qualification of the actual production path.

## SDK engineering boundary

For an actual reusable client or embedded SDK surface, follow the [organization Universal SDK engineering standard](https://github.com/agent-teams-ai/.github/blob/main/docs/universal-sdk-standard.md). The existing Runtime SDK-growth authority, Published Language and receipts remain separately owned; this standard is a development route, not permission to change Runtime contracts or introduce a Foundation runtime dependency.

## Architecture

Start with `docs/README.md` for the canonical reading order and ADR status.
The complementary architecture foundation is indexed in
[`docs/architecture/README.md`](docs/architecture/README.md), including:

- [Accepted architecture foundation](docs/architecture/architecture-foundation.md)
- [Execution generation model](docs/architecture/execution-generation-model.md)
- [Communication boundaries](docs/architecture/communication-boundaries.md)
- [OpenCode integration](docs/architecture/opencode-integration.md)
- [Contained Agent Turn V1 delivery plan](docs/architecture/contained-agent-turn-v1-delivery-plan.md)
- [Subscription-runtime port candidates](docs/architecture/subscription-runtime-port-candidates.md)
  (`SR-AP-1` … `SR-AP-11`)

Promoted evidence links are in
`docs/architecture/evidence-traceability.md`. Exact target qualification is in
the fail-closed machine-readable
`docs/architecture/qualification-registry.json`; current open gates are in
`docs/architecture/readiness.md`. Run `pnpm architecture:registry` to verify
registry coverage and pinned evidence hashes.
Executable repository governance, maintainability limits, and the approved
bounded-context scaffolding workflow are recorded in
[`docs/architecture/foundation-adoption.md`](docs/architecture/foundation-adoption.md).
Current OpenCode platform evidence is in
`docs/spikes/opencode-hosting-e2e-results.md` and
`docs/spikes/opencode-macos-conformance-results.md`.
Current scoped Linux non-root container/cgroup and egress evidence is in
`docs/spikes/linux-nonroot-containment-egress-results.md`.
Current synthetic OpenCode immutable-container and application TLS gateway
evidence is in
`docs/spikes/opencode-container-tls-gateway-results.md`.
Current disposable macOS Keychain custody evidence is in
`docs/spikes/macos-keychain-custody-results.md`.
Current scoped local macOS Codex and Claude CLI conformance evidence is in
`docs/spikes/macos-codex-claude-cli-conformance-results.md`.
Current scoped local Codex App Server stable-stdio evidence is in
`docs/spikes/macos-codex-app-server-conformance-results.md`.
Current scoped Codex App Server effect lifecycle, replay, output-drain,
serialization, interrupt, and crash-recovery evidence is in
`docs/spikes/macos-codex-app-server-effects-results.md`.
Current scoped local Claude Agent SDK stream, queue, resume-placement, and
macOS sandbox evidence is in
`docs/spikes/macos-claude-agent-sdk-conformance-results.md`.
Current scoped Claude external SessionStore restore, integrity, retry, mirror,
and timeout evidence is in
`docs/spikes/macos-claude-session-store-conformance-results.md`.
Current scoped Claude synthetic MCP, tool, permission, hook, timeout, and
stdio-process evidence is in
`docs/spikes/macos-claude-tools-hooks-conformance-results.md`.
Current scoped Claude MCP retry, ambiguous-effect, crash, and detached
descendant evidence is in
`docs/spikes/macos-claude-mcp-failure-conformance-results.md`.
Current scoped Claude programmatic-subagent, parallel-call, child
authorization, abort, and SessionStore-tree evidence is in
`docs/spikes/macos-claude-subagent-parallel-results.md`.
Current scoped Claude one-process sequential and two-process same-host stdio
child delivery, overlap, abort, and `subagent_type` roster-gate evidence is in
`docs/spikes/macos-claude-subagent-stdio-results.md`.
Current single-host and scoped two-physical-host PostgreSQL concurrency and
link-loss evidence is in
`docs/spikes/postgresql-concurrency-results.md`.
Current local Node Connect timeout, replay, cursor, and slow-consumer evidence
is in `docs/spikes/connect-replay-results.md`.

Host creation failures with unfinished cleanup retain a cleanup-only
`cleanupRecovery.recover()` handle. Recovery joins concurrent callers and keeps
failed owners reachable; nested ordinary construction releases prerequisite
owners only after inner Host cleanup succeeds. A journal close failure remains
uncertain and is never retried by fd number. See the current
[adoption and recovery explanation](docs/architecture/get-modular-adoption.md#creation-failure-cleanup-custody).
