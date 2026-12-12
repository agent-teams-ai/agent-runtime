# Agent Navigation

**Live-update-first:** before applicable module design, implementation or review, read the [organization rule and maintained executable examples](https://github.com/agent-teams-ai/.github/blob/main/docs/engineering-quality-standard.md#live-update-first-start-here). Check the current example sources and qualification status before copying them; use LMU only for qualified target profiles and keep any temporary fallback explicit in the owning plan/ADR.

For new or materially changed launch paths for finite external commands in maintained JS/TS code, follow the [shared node-or-bun rule](https://github.com/agent-teams-ai/.github/blob/main/docs/development-tools.md#node-or-bun-process-execution): use node-or-bun directly or an existing qualified runner that delegates the actual launch to it.

- A runner is qualified only if it preserves bounded stdout/stderr, timeout/cancellation and direct-child cleanup semantics, has real-process consumer tests on the target runtime, and does not reimplement those mechanisms.
- Select the Node/Bun adapter explicitly at the existing entrypoint; never autodetect. Do not introduce another generic runner or install the package without a real use.
- Exceptions are limited to capabilities outside the current contract (PTY, interactive stdin, live streaming, supervision, detached descendants/process-tree control, OS-specific or Electron/Host lifecycle); record the exact gap and existing owner, and develop reusable gaps upstream.
- Preserve provider/agent Host custody, live sessions, streaming and descendant containment with their existing owners. Do not migrate unrelated code.

The trigger is a change to command-launch behavior; changes limited to output parsing or handling do not require migrating an unchanged launcher.

For greenfield v3 planning, read the [organization Foundation-first vision](https://github.com/agent-teams-ai/.github/blob/main/docs/architecture/ecosystem-vision.md).
The current implementation is historical evidence and a behavioral oracle, not
the v3 implementation baseline. Follow existing scoped adoption and owner gates.

This repository owns provider-neutral technical runtime execution. It does not
own teams, tasks, business workflows, or other orchestrator domain semantics.

Start here:

- [Proposed shared research integration](docs/spikes/shared-research-integration-plan.md)

- Repository overview: [README.md](README.md)
- Canonical architecture reading order: [docs/README.md](docs/README.md)
- Contained-turn vs subscription-runtime (named anti-patterns `SR-AP-1` … `SR-AP-11`):
  [docs/architecture/subscription-runtime-port-candidates.md](docs/architecture/subscription-runtime-port-candidates.md#named-subscription-runtime-anti-patterns)
- Current readiness gates: [docs/architecture/readiness.md](docs/architecture/readiness.md)
- Exact qualified runtime targets:
  [docs/architecture/qualification-registry.json](docs/architecture/qualification-registry.json)
- Scoped Feature Module Standard v1 active adoption:
  [docs/architecture/feature-module-standard-v1-candidate.md](docs/architecture/feature-module-standard-v1-candidate.md)
<!-- agent-teams-docs:route/v1 begin -->
Use [.agents/skills/docs-authoring/SKILL.md](.agents/skills/docs-authoring/SKILL.md) for documentation.
<!-- agent-teams-docs:route/v1 end -->

- Planned passive Assembly adoption and outstanding gates:
  [Get Modular adoption](docs/architecture/get-modular-adoption.md)

For the new runtime rewrite, read the owner-selected
[native-team coordination contract](docs/architecture/agent-runtime-architecture-program-plan.md#native-team-coordination-contract-native-integration).
The separate native lane owns keeper/init, protocols, generic TS client and
native artifacts; this repository owns the TS runtime and consumer adapter.
Do not duplicate production Docker/process custody, native journals or client
transport here, or revive PROCESS-DUPLEX as a runtime prerequisite. Fixture
integration is not real native qualification; frozen contained stays frozen.

Guardrails:

- Every new production feature, including in excluded packages or legacy files,
  must follow Feature Module Standard v1 and deliver scoped adoption and blocking
  conformance evidence. Follow the
  [new-feature requirements](docs/architecture/feature-module-standard-v1-candidate.md#new-production-features)
  before implementation; current exclusions do not exempt new capabilities.
- Treat accepted ADRs and promoted architecture rules as normative. Evidence
  and spike documents do not independently authorize production behavior.
- Do not run live provider or agent commands on user projects. Use only
  explicitly disposable test environments for runtime experiments.
- Keep provider-specific behavior behind runtime adapters and do not import
  orchestrator domain models.
- Do not copy subscription-runtime spawn, fallback, resume, pools, or
  worker-codex into contained-turn. Cite
  [`SR-AP-1` … `SR-AP-11`](docs/architecture/subscription-runtime-port-candidates.md#named-subscription-runtime-anti-patterns)
  when rejecting those shapes.
- `pnpm check` runs only synthetic, disposable tests. Provider spike commands
  are separate and require explicit scope and safety review.

Foundation `architecture.source-dependencies` is schema v3: `rootPackage: true`
and `packageRoots` for every workspace package. Required CI runs
`agent-teams-foundation check` on the installed registry package. When that
gate reports a boundary violation, fix the source rather than shrinking scope
or adding a baseline:

- forbidden domain/tooling dependency -> introduce a consumer-owned port and
  adapter; do not import filesystem, environment, network SDK, or a concrete
  adapter into Agent Execution / Provider Access core;
- deep import -> use the public entrypoint listed for that boundary;
- cross-package relative import -> package export or a dynamic repo-root load
  from a development boundary, never a new production package;
- new root or package -> owner, `packageRoots`/`rootPackage`, and a
  non-overlapping boundary, never an exclusion;
- `includeRootPackage` in YAML is invalid; public v3 uses `rootPackage: true`;
- CI greening by dropping a governed root, pending a root silently, or adding
  an unbounded suppression is forbidden.

Verification workflow:

- Tooling defaults to pinned Node 26.11.1 in `.node-version` and pnpm
  11.18.0. Retain explicit Node 24.21.0 compatibility coverage and historical
  runtime receipts unchanged. Node 26 uses Node 24 Corepack JavaScript via the
  selected Node executable and a job-owned pnpm shim; no global installation.
- `test:consumer-modules` uses installed `agent-teams-node-test` for the
  exact CMS pin identities and selected entry file in the current
  Foundation adoption. `quality:adoption` rejects selection drift; preserve
  separate product, native and PostgreSQL runner contracts.

- Run `pnpm check:changed` during implementation for Foundation-routed feedback
  on the current Git delta.
- Run `pnpm check:fast` before handoff.
- Run the authoritative `pnpm check` before opening or merging a pull request.
- A passing changed-file or fast check never replaces the complete gate.
- `CI Nightly` runs the same full CI, Darwin, PostgreSQL and centrally pinned
  Docs checks daily at 01:17 UTC and through inputless manual dispatch.
- Direct trusted package-only PRs use the bounded whole tooling regression
  sampling policy in [ci-pr-regressions.json](architecture/foundation/ci-pr-regressions.json).
  Complete immutable base/head inputs and the current frozen runner envelope
  must close before deferral. Deferrals claim zero test execution or passes.
  CI selftests may defer only with unchanged closed tooling inputs; current CI
  conformance always executes. Current-source validators, both CMS pin commands,
  all seven product packages, typed/native checks, Darwin and PostgreSQL remain required.
  Common changes and uncertainty run FULL; main, nightly, merge queue and
  reusable full calls retain complete coverage. Local full and fast commands
  retain their existing meaning.

## Consumer Module Standard maintenance

Mandatory for every change to module boundaries, capability contracts, composition, lifecycle ownership, adoption profiles or their gates: read the canonical Get Modular Consumer Module Standard (`docs/architecture/common-assembly.md#consumer-module-standard` in agent-teams-ai/get-modular). Update its current guidance/examples when shared behavior changes, and update affected consumer profiles, documentation and rejecting tests in the same delivery. Do not duplicate the standard or silently replace accepted ADR bytes.

Apply this maintenance rule within the explicitly assigned change. Updates in other repositories or consumers must be included in that assignment; otherwise record the exact owner dependency and keep the affected adoption pending.

Before implementation, compare the consumer's pinned revision with the current upstream standard; review the delta and migrate the pin with its retained evidence and checks. Never silently follow a moving main revision. If migration is not yet complete, record the exact outstanding work and keep adoption pending. A task is not done with stale guidance, an unreviewed pin, or a no-op/missing enforcement command. New meaningful composition boundaries must be adopted or explicitly classified; feature-local helpers are not separate graph nodes.

<!-- agent-teams:quality-standard:start -->
Before planning, implementing, or reviewing changes, read and follow the
[organization Engineering Quality Standard](https://github.com/agent-teams-ai/.github/blob/main/docs/engineering-quality-standard.md).
Apply it with this repository's instructions, accepted decisions and local
adoption profiles. This reference does not change pinned architecture contracts
or certify existing code as conformant.
<!-- agent-teams:quality-standard:end -->

## Required persistence stack for Runtime v3

Follow the [central MikroORM rule](https://github.com/agent-teams-ai/.github/blob/main/docs/backend-stack.md#orm-first-persistence-and-direct-driver-exceptions).
Do not migrate the existing Runtime storage merely to adopt an ORM. For new
v3 TypeScript/PostgreSQL persistence, use the newest compatible qualified
stable MikroORM family with exact pins, owned adapters, operation-scoped
EntityManager and Host-owned connections. Reuse the shared family and evidence
from Orchestrator [qualification PR #164](https://github.com/agent-teams-ai/agent-teams-orchestrator/pull/164)
after it passes real PostgreSQL qualification and is merged; do not install a
separate ORM version or begin Runtime persistence before that gate. No
competing ORM or new raw-pg CRUD. Follow the admitted v3 plan and
[adoption issue #285](https://github.com/agent-teams-ai/agent-runtime/issues/285).
Do not expand legacy Runtime scope or create new persistence solely to
install dependencies.
