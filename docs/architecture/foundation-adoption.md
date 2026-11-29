---
id: runtime.architecture.foundation-adoption
type: architecture
status: active
owner: architecture/tooling
summary: Records the exact Engineering Foundation capabilities adopted by Agent Runtime.
related:
  - ADR-0005
code_anchors:
  - enforcement: required
    pattern: architecture/foundation/**
  - enforcement: required
    pattern: package.json
  - enforcement: required
    pattern: toolchain.config.json
---

# Engineering Foundation adoption

Status: active consumer policy; the published Foundation 4.2.0, Docs 0.7.0 and managed adapter 0.9.0 graph has passed its retained managed lifecycle, strict Node 24/26 compatibility and five installed portable Docs scenarios. Complete native qualification and trusted consumer delivery remain pending; the source-bound observations and outstanding architecture refusal are recorded below.

Agent Runtime uses Engineering Foundation only as development tooling. Runtime
code must not import it. Installation alone never enables policy: every active
capability below has an AR-owned configuration and executes in `pnpm check`.

## Adoption matrix

| Foundation surface | AR state | Evidence or gate |
| --- | --- | --- |
| `repository.agent-workflow` | enabled | Canonical `AGENTS.md`, agent pointers, changed/fast/full checks |
| `quality.gate-runner` | enabled for advisory CI diagnostics | AR-owned `ci-diagnostics` profile containing only the existing root `lint` and no-emit `typecheck` scripts; canonical JSON is emitted after the Ubuntu product lane succeeds |
| `workspace.dependency-declarations` | enabled | Exact pnpm catalog and workspace protocol policy |
| `architecture.source-dependencies` | enabled with explicit source owners | Production, test and development roots have consumer-owned boundaries; native roots retain their existing semantic owners |
| `quality.executable-specifications` | enabled for synthetic architecture evidence | The ADR-0006 JSON oracle, ADR-0010 disposition, independent evaluator, property/mutation checks, and XState path evidence support accepted ADR-0009 and ADR-0010 authority; they do not bind or implement a production runtime or establish implementation/deployment qualification |
| `documentation.local-references` | enabled | Local links and GitHub anchors under `docs`; the root README only points into that governed tree |
| `governance.architecture-decisions` | enabled | Stable ADR frontmatter, lifecycle index, and immutable accepted baseline |
| unified documentation protocol | portable activation retained; generation 3 adoption in preparation | Portable profile v3, strict frozen-document sidecar, executable portable Skill and byte-preservation gate. The published target is Foundation 4.2.0 / Docs 0.7.0 / managed adapter 0.9.0 in qualified cohort `docs-2026-11-29-runtime-token-v3`. Retained stable28 and stable31 receipts keep their original identities. A real managed lifecycle does not replace final installed/full consumer qualification. |
| `quality.suppression-governance` | enabled | Inline suppressions require exact, expiring AR-owned waivers; security and access-control suppressions are non-waivable |
| `quality.source-coverage` and canonical type-aware lint | enabled | The public Foundation route checks exact production selection, compiler coverage, protected rules, suppression governance and native gate reachability without a baseline or weakened production override |
| execution-backed mandatory Node tests | configured for the critical CMS pin gate; 4.2.0 qualification pending | `test:consumer-modules` retains the public `agent-teams-node-test` CLI and `architecture/foundation/mandatory-node-tests.json`; `quality:adoption` binds the exact selected CMS file. Earlier public-CLI evidence does not qualify the new release. |
| TypeScript and Oxlint base presets | published Stack Toolchain 0.4.0 selected | Foundation 4 no longer exports the preset facade. Consumer configuration names the direct Stack development dependency; existing Node correctness and production/test maintainability budgets remain blocking. |
| deterministic scaffolding | configured; 4.2.0 qualification pending | Four exact bounded-context package identities are owned by immutable ADR-0005; synthetic Plan, Apply, and generated-package checks are blocking |
| `package.public-api-compatibility` | A3 enrollment, trusted activation pending | Six private package archives and public imports are qualified against EF 1.6.0; source-bound typed observation, released history and external authority grant remain pending. The local SDK profile gate cannot authorize a release. |
| `contract.protobuf-evolution` | gated | Enable when AR accepts its first Published Language Protobuf module and released descriptor |
| `contract.json-schema-releases` | gated | The qualification registry schema is repository-internal; enable only if a JSON Schema becomes an independently supported contract |
| `repository.security-baseline` | gated | Enable when this repository publishes an npm package; do not fabricate publish evidence |

"Gated" is an applicability decision, not forgotten work. Its trigger must be
re-evaluated in the same PR that introduces the corresponding public contract or
publishing workflow.

## Node compatibility source policy evolution

The stable28 documentation cohort and its managed files keep their original
byte identities. The existing migration test also pinned the then-current
Source Dependencies policy at SHA-256
`073d904b6ed55ac5ae8d0738d2b50762cc65ef653ed647aa28e98b5d574370b0`
at revision `ab8efe2874c0600ea3930b4fe72bfc68d173543d`. That is historical
qualification evidence, not the identity of the live source policy.

Revision `98b75f694a0c72ad26d2cab19ff56713676b56a6` scoped the existing
ordinary PostgreSQL CI boundary to its two files and added an exact development
boundary for the three Node compatibility CI files. The resulting live policy
has SHA-256 `a8ab641089abd81b0bb4387ef47ecf63a193aba2051d6ed87a3b5e2c8fca1c4c`;
the [successor identity](../../architecture/foundation/source-policy-node-compatibility-evolution.json)
records both revisions. No governed root, workspace package or production
boundary was removed. The Foundation source check and disposable rejecting
fixtures must still reject an unclassified future CI file, unauthorized Node
builtins in ordinary PostgreSQL CI, and imports outside the Node compatibility
allowlist.

The correction is committed at exact revision
`8b104417d51fe95d77c7dfff623fb484ce3e759b`, policy Git blob
`9beef0450e9f3e86e2819e874faf06e0f94efe5e`, and SHA-256
`85f4235863df10f71610f21a1ea3854253f19078b0af8b502875c27ddacf6610`.
It adds `node:child_process` only to the exact three-file Node compatibility CI
boundary so its disposable pnpm engine and peer rejection test can execute.
The evolution receipt retains the predecessor and successor commit, blob and
SHA-256 identities alongside this committed amendment. The migration gate reads
each policy from its actual Git object, checks its SHA-256 and ancestry, and
proves that this amendment differs from the successor by that one allowlist
entry. Removing it restores the successor's exact policy bytes and hash. The
two-file ordinary PostgreSQL boundary, all governed roots, and the stable28
managed cohort remain unchanged.

## Advisory quality diagnostics

Agent Runtime owns `architecture/foundation/quality-gate-runner.yaml`. Its only
profile, `ci-diagnostics`, allows only the root `lint` and no-emit `typecheck`
scripts, runs them with concurrency two, and gives each a 120000 ms deadline.
Those deadlines cap the concurrent diagnostic at two minutes within the
Ubuntu product lane's 35-minute budget. This is a safety ceiling, not timing
evidence or a speed claim.

The CI invocation is diagnostic and `continue-on-error`; it runs only after
the independent product lane succeeds and neither removes nor replaces any
required gate. The profile does not authorize product, architecture,
documentation, Foundation, scaffolding, test, Rust, spike, evidence-capture,
runtime, agent, or wrapper
scripts. It does not run on macOS and provides no macOS or Windows evidence.
Rollback removes the Ubuntu diagnostic step, package script, capability
declaration, and owned profile together.

## Complete CI routing

`pnpm check` still executes the complete gate serially. CI schedules its five
groups (quick, Foundation, architecture, Docs and product) independently; product
prerequisites remain ordered inside that lane. The blocking `check` aggregate
requires all five successful results, including when a dependency failed, was
cancelled or skipped. PostgreSQL durability, macOS runtime, trusted Docs and
commit identity checks retain their separate blocking contracts.

The consumer-owned bounded package-script router and conformance gate compare
the reviewed terminal commands and ordering constraints. Missing, duplicate,
cyclic and nonblocking routes reject. Existing adoption assertions follow these
routes instead of requiring commands directly in the root script. The current
CMS tests additionally retain source-bound Node identities and statuses from
two actual executions; the unchanged installed public CLI still protects its
three selected identities without OS exceptions. These observations do not
qualify a new Foundation release or authorize product deployment.

Direct trusted ordinary package-body PRs may defer whole tooling regressions
under [the fixed policy](../../architecture/foundation/ci-pr-regressions.json).
CI selftests use synthetic product bodies; their actual helpers/tests, ER
runner/reporter anchors, workflows, policy, install and toolchain inputs belong
to the unchanged common closure. Complete immutable base/head membership,
kinds, modes and actual checkout/installation observations must close first.
PR quick routing always executes `node scripts/ci/conformance.ts`; a deferred
`node --test scripts/ci/contracts.test.ts` records zero execution and no passes.
Foundation body anchors, CMS body roots and the Docs canary retain their own
regression selections. All current-source/modularity/CMS validators, both CMS
pin processes, six product packages, root/typed/native, Darwin and PostgreSQL
stay required. Common, unknown, structural, environment or installation drift
(including inherited fixture/observation overrides) selects FULL. Main, nightly,
merge group, manual and reusable full calls retain
the original complete commands; local full/fast commands retain their meaning.

The leaf relation now uses the public `@agent-teams/ci-input-proof@0.1.0-rc.0`
root API as a fixed development dependency inside the existing CI tooling
feature. `tooling.ci-full-gate` admits only that exact package name; no new
composition node or lifecycle owner is introduced. The consumer still owns
complete Git B/H collection, ordinary-body permissions, checkout and installed
graph observations, scope selection and independent executed-test obligations.
The kernel compares Git-object SHA-1 leaves and returns changed paths; it does
not authenticate snapshots or authorize deferral or merge. Manifest, lockfile,
helper and policy changes remain closed inputs and select FULL.

Kernel ceilings and stricter path validation may conservatively select FULL.
A classifier rejection uses the existing FULL route; an unavailable static
package import can fail CI before classification and must never become a green
omission. This adoption removes the local comparison loop without introducing
new omission rules, historical evidence reuse or an independent current-H
producer. Pin the exact RC and its lockfile integrity rather than `latest`.
Historical manifest and policy evidence stays immutable; current conformance
permits only the exact comparator dependency in addition to that baseline.
The RC adoption itself makes no claim about Windows critical-path latency.

## Maintainability budgets

Production TypeScript is limited to 500 effective lines per file, 150 per
function, complexity 20, nesting depth 4, and 5 parameters. Tests, fixtures,
and experiment evidence use 800, 250, 30, 5, and 6. Generated and vendored code
is excluded. A temporary exception must be represented by a supported,
owner-bound and expiring waiver; silently weakening the shared preset is
forbidden.

## Type-aware quality activation

Agent Runtime activates the published `quality.source-coverage` capability
through `quality:coverage:scope` in the fast gate and `lint:typed` in the full
gate. Foundation 4 requires quality profile v5. The consumer-owned
`toolchain.config.json` retains the exact eight existing compiler projects: six
production package tsconfigs, the CI project and the interactive-provider
contract project. This file is the sole executable project-list authority.
Ordinary product builds and typechecking remain separate required commands.

The manually maintained neutral technical topology preserves the previous
six production package/source roots, root package, five declared test roots,
broad package census and explicit experiments exclusion. Its bindings hash the
actual immutable FMS profile and current quality profile. The existing
`quality:adoption` route checks both those hashes and the exact retained scope;
the standalone public quality command independently rejects stale bindings.
The separate active FMS conformance gate retains architecture ownership. This
migration introduces no FMS package dependency or peer-policy exception.

The new source-reading, digest, topology and project assertions live in
`scripts/foundation/quality-adoption-inputs.ts`; their rejecting tests also
use TypeScript. Both files join the existing strict CI compiler project, so
the eight-project census is unchanged. The established JavaScript entrypoint
retains its older CMS and command-routing assertions and delegates the new v5
inputs to that typed owner. Keeping that existing invocation avoids changing
the repository's required gate route and its unrelated CMS contracts in this
profile migration. The retained JavaScript entrypoint and its older tests have
no static TypeScript coverage; their runtime assertions remain mandatory.

The existing suppression policy, unknown-assertion bridge admissions and two
native mappings remain unchanged. The two owned Darwin `.mjs` build adapters
remain lint and suppression inputs; they do not claim TypeScript compiler
membership. Stack's published typed preset retains TypeScript protections and
its explicit JavaScript treatment. No production file becomes tooling or test
code to satisfy the migration.

The initial v5 invocation budget is 300000 ms for the complete observation and
tool sequence. It is a finite ceiling, not measured performance evidence. Final
qualification must retain the actual timing, a real installed-tool lint defect
with its corrected passing counterpart, and the complete required gate.

The route rejects missing production sources, compiler gaps, stale or unknown
suppressions, weakened protected rules and no-op or indirect command wiring.
A baseline cannot satisfy the route. Existing product, architecture, typecheck,
test and applicable platform gates remain independently required.

## Bounded-context scaffolding

The approved catalog contains exactly the four initial contexts from ADR-0002
with the package identities accepted by ADR-0005:
Runtime Configuration, Runtime Security, Provider Access, and Agent Execution.
The generic recipe creates only a private TypeScript package boundary. It does
not invent features, layers, dependencies, or DDD abstractions.

For a context, generate and save a Plan from its intent under
`architecture/foundation/scaffold-intents/`. Review the Plan together with the
first real feature, then Apply it explicitly. Never run an implicit Plan-and-
Apply flow. After Apply, add the new source root and its allowed edges to
`architecture/foundation/source-dependencies.yaml` in the same PR. Empty layer
folders and placeholder abstractions remain prohibited.

An interrupted Apply is resolved only with `foundation:scaffold:recover`; a
journal is never removed by hand.

## Upgrade rule

Agent Runtime pins the latest reviewed Foundation release as an exact root
development dependency. Foundation-owned contracts have one current identity,
`v1`, under
Foundation ADR-0019. Before independent production adoption, a breaking
correction updates that sole `v1` plus every known consumer in one coordinated
release and adoption wave. External tool versions, product protocol versions,
and package SemVer are separate namespaces and do not create a parallel
Foundation contract.

## Documentation protocol boundary

The shared Docs Protocol is the only documentation command UX. Its published
portable authoring and managed integration owners supply mutation and recovery.
Agent Runtime owns the declarative profile, metadata schema, owner catalog,
sidecar, templates, indexes, and semantic validation IDs.

Accepted ADRs and registered evidence are never rewritten to adopt catalog
metadata. Their metadata is merged from the strict path sidecar and
`pnpm docs:governance` independently verifies all 36 retained byte digests.
Package scripts remain pinned to exact reviewed registry releases; local links
and unpublished packages are not qualification evidence.

`pnpm docs:protocol:check` is the consumer semantic gate: it runs `docs:check`
followed by `docs:governance`. The full Docs lane, `pnpm check:ci:docs`, runs
that gate followed by `pnpm docs:qualification`, exactly once each.
`pnpm check:fast` also runs qualification immediately after the semantic gate;
`pnpm check` retains all five unconditional lanes.

Runtime qualification remains typechecking, serial adoption and migration
checks, and the five portable authoring scenarios for index, architecture,
ADR, evidence and qualification-plan documents. It retains crash/recovery
and source-immutability checks. Central SDK qualification of the profile and
trusted lock graph does not replace these consumer scenarios. The frozen CI
contract retains its historical nesting; routing conformance compares expanded
leaf commands and their multiplicity to preserve its complete inventory.

## Foundation 4.2 adoption preparation

Foreign native dependencies are resolved before the managed transition. The
Host source adds catalog-owned Stack Toolchain 0.4.0 and retires only the two
unused leaf API Extractor declarations and their sole catalog entry. The source
keeps its original managed pins and Node/pnpm declarations until the public
controller owns the transition. Ordinary resolution after a managed image can
change its peer-qualified closure, so it cannot be treated as the same qualified
managed graph.

The supported retained target-lock route preserves every foreign, shared and
orphan graph entry and checks the exact qualified managed closure before and
after frozen installation. Its same-root lifecycle also retains an independent
Host inverse: original source file bytes are installed strictly without running
an old compiler or consumer CLI, then the exact clean Host source is reapplied
before a new managed preparation. Physical preparations, receipts and completion
records are not portable authority and are never rewritten by native adoption.

Current native configuration, schema migration and API-oracle tests are separate
consumer-owned changes after the managed output. Any later committed rollback
must reverse overlapping native whole-file changes before requesting a fresh
managed restore. No current evidence rewrites stable28/stable31 receipts or the
retained SDK public-API admission history. SDK authority qualification, the five
portable Docs scenarios, applicable native gates and full `pnpm check` remain
independent obligations.

### First native qualification and optional build policy

The first ordinary native qualification of candidate `48dfe031edf27921e9ddc4e6f48ff93f592deee8`
did not reach compilation or tests. Both Node 24.21.0 and Node 26.12.1 installs
in [Node Default and Compatibility](https://github.com/agent-teams-ai/agent-runtime/actions/runs/46230018443)
and the native quick lane in
[CI Nightly](https://github.com/agent-teams-ai/agent-runtime/actions/runs/46229932389)
stopped at `ERR_PNPM_IGNORED_BUILDS` for the optional `bun@1.4.3` dependency.

The Host workspace now records `bun@1.4.3: false` in its `allowBuilds` map.
The existing script decisions and strict installation settings remain in force.
Stack 0.4 documents clean installations with lifecycle scripts disabled and
treats unavailable optional checker binaries as unavailable. The selected
Foundation quality route resolves the official TypeScript 7.0.2 compiler,
Oxlint and its typed companion through Node; the product build and test scripts
also retain their existing Node routes. No Bun install script is required by
these selected gates, and this decision does not remove their checks.

This workspace policy belongs to the source before the managed transition.
The Bun-only source decision left the lock unchanged and required no new
dependency resolution. The [renewed complete public cycle](https://github.com/agent-teams-ai/agent-runtime/actions/runs/46230828606/attempts/2)
used the exact source `a6cb74403848b207f4b40737786a059e7fb753b5` and passed
upgrade, refusal, replay, restore, the six-path Host inverse with a strict frozen
source installation, clean Host reapply and fresh managed reapply. Its actual
workspace postimage retains the denial, and its final lock remains byte-identical
to the preceding observed target. The first attempt's authority HTTP 403 and the
initial native failures remain retained observations. Final ordinary native and
portable qualification is still pending.

The first Nightly also retained an obsolete Central Docs caller and was refused
by its authorization job. The current Nightly caller now selects the same exact
qualified reusable-workflow revision as the managed dedicated Docs caller.
Its closed contract and rejecting predecessor test retain daily/manual
execution, every Runtime job and the least required Docs permissions.
This successor does not change the original recovery source or historical
caller evidence; a fresh trusted check remains required.

### Native gate corrections and advisory graph

Candidate `9a0ebd5df29077a49be012e83cb6f67ca8609014` reached the actual
native gates. Its [Node compatibility run](https://github.com/agent-teams-ai/agent-runtime/actions/runs/46232214364)
passed strict installation and package builds on Node 24.21.0 and 26.12.1,
then rejected the public-API fixture's CommonJS resolution of an ESM-only
dependency. Its [complete Nightly run](https://github.com/agent-teams-ai/agent-runtime/actions/runs/46232137484)
also found missing braces, an undeclared typed quality entrypoint, an obsolete
pnpm assertion in the packed-consumer test and a missing required toolchain
anchor in all five portable Docs fixtures. Trusted Docs separately refused the
still-unadvanced Central consumer policy.

The corrections use metadata-only physical package resolution, explicit typed
test registration and the existing bounded source owner. They retain all
public-surface and privacy controls, the complete historical policy inverse,
current pnpm assertions and the required portable anchor. Strict compilation,
changed-file lint and all 22 focused quality-input tests passed on the prepared
correction. Those focused results do not qualify the full consumer or the five
portable scenarios.

The shared ESLint 10.3.0 dependency also resolved `minimatch@10.2.6`, affected
by `GHSA-g3hv-75wg-m249`. The Host workspace now pins only
`eslint@10.3.0>minimatch` to `11.0.9`. The [ordinary source resolver](https://github.com/agent-teams-ai/agent-runtime/actions/runs/46233142506)
generated the new lock and passed frozen strict installation plus matcher and
real ESLint positive, negative and ignore-selection checks on physical Node
24.21.0 and 26.11.1. It preserved all other dependency values.

The [new complete managed cycle](https://github.com/agent-teams-ai/agent-runtime/actions/runs/46233745319)
passed on exact Host `75802b5583e0d6c39ef31a27a95172ac0136639b` and retained
Central authority `14a30449f4dc9736fd680b62aa3ea86567cc10e5`. It includes
the same six-path original-source inverse, frozen strict source installation
and clean reapply before the fresh managed transition. Its actual target lock
has SHA-256 `224e7e6c72e12ef4f01396378cc3b223e66f1d26df96e50e03dc8c23b2be505b`;
the actual workspace preserves both the Bun denial and the scoped override.
The seven generated images are retained unchanged when the separately reviewed
native corrections are composed. No later dependency resolution is applied.
The subsequent native observations below apply to this exact graph. Earlier
failures and lifecycle results retain their original identities.

### Installed qualification and remaining architecture gate

Candidate `44f85ea2b99dc18076c57a3eb15636b22a84d0c8` passed its
[original Node compatibility run](https://github.com/agent-teams-ai/agent-runtime/actions/runs/46235322206)
on physical Node 24.21.0 and 26.12.1, including strict frozen installation,
package builds and the real published native public-API controls. The
[original Nightly](https://github.com/agent-teams-ai/agent-runtime/actions/runs/46235408065)
also passed installed quality and the complete portable Docs lane. Its
architecture gate rejected one previously type-only relationship whose inline
type syntax retained a runtime module request under the published parser
contract. The same bounded source census confirmed three further mismatches
before correction; these were source findings, not additional executed failures. Explicit
declaration-level `import type` and `export type` preserved those accepted
edges without changing the profile or runtime validation.

Candidate `64fd58fe670df5d18f227249cfc46bab69a69308` then passed that GET
census and [both compatibility lanes](https://github.com/agent-teams-ai/agent-runtime/actions/runs/46236628038).
Its [Nightly Docs job](https://github.com/agent-teams-ai/agent-runtime/actions/runs/46236550326/job/141263748816)
passed strict qualification typechecking, all five semantic checks, all 30
serial checks and all five portable scenarios, with no skips or cancellations
in those Docs sets. Portable execution took 421042.551863 ms. Each scenario
used the installed SDK and asserted its exact twelve receipt checks:
`info`, `find`, `preview`, `crash`, `doctor`, `recover`, `receipt`,
`parent`, `apply`, `index`, `check` and `source-unchanged`. The passing
test and physical-scope observations establish that assertion; the job did
not print the raw receipt JSON as a separately decoded artifact.

The same candidate's [installed quality job](https://github.com/agent-teams-ai/agent-runtime/actions/runs/46236550326/job/141263748879)
reported Foundation 4.2.0 `quality.source-coverage: passed` with zero diagnostics.
The logged public command start and passed result span approximately 18.38
seconds; this is one observed run within the existing 300000 ms ceiling.
The ordinary lint job reported zero warnings and errors on 1795 files, after
the earlier actual missing-braces refusal and its source correction. These
successful checks remain separate from complete consumer qualification.

The [architecture job on 64fd58fe](https://github.com/agent-teams-ai/agent-runtime/actions/runs/46236550326/job/141263748779)
passed 333 of 334 FMS tests and refused the two native API tests' loading
of the new typed root helper. Its existing public tooling route admitted
only package-owned tests and legacy `.mjs` paths. The prepared correction
places Provider Access's package-surface test under its package owner and
adds only the existing typed oracle entrypoint to that closed route, with
positive and rejecting fixtures. All 31 Provider Access test files remain
selected once, all public-surface assertions remain, and no production root,
CMS/FMS pin, historical baseline or managed image changes. Fresh full native
execution of that correction is still required.

Trusted Docs independently remains refused with
`DOCS_GATE_POLICY_REJECTED` because the current Central consumer policy does
not yet match the target generation. Native and portable success does not
authorize that transition or establish final delivery.

## Retained Foundation 1.7.2 source upgrade

The following section records the prior source upgrade and its then-pending
qualification. Its version, source and receipt facts are historical; they do not
assert that the current 4.2 adoption has passed the required gates.

The exact root development dependency and regenerated frozen registry lock
select 1.7.2 after the official stable31 migration. The tooling floor
remains Node 24.21.0 in the root engine range, with Node 26.11.1 now
selected as the active default by `.node-version`; required CI consumes that
file. The explicit Node 24.21.0 compatibility lane and bounded package engine
ranges remain supported. Node 26 invokes Node 24 Corepack JavaScript through
the selected Node executable with a job-owned pnpm shim. Historical platform
and cohort receipts keep their original toolchain and source identities.

The public execution-backed command protects three important existing Node test
identities in the existing CMS pin entry file. Its contract alone protects only selected
files; `quality:adoption` also rejects changing that exact command or dropping a
selected file. The consumer contract has no OS exceptions because these tests
use portable disposable fixtures. Disposable public-CLI fixtures admit only an exact
identity, status and proper OS subset; omission, skip, todo, failure, duplicate
identity and blanket OS exceptions reject. Existing product, native and
PostgreSQL integration runners retain their separate contracts.

All source boundaries, coverage roots, six compiler projects, maintainability
budgets and the exact unknown-assertion admissions remain enforced. Missing or
unreadable declared inputs and explicitly governed generated directories cannot
be made invisible to obtain a pass. The public typed route retains the default
unknown-assertion bridge gate; there is no blanket opt-out.

The current Consumer Module Standard pin remains document commit
`9c722ceff4ede307d06d7a4b63fdebe615f54c53`, SHA-256
`33b41d5babf0a431c97e8e596a56e6ec1557ba1a0b26d39bf23e13d9a19e1fbd`.
The reviewed upstream snapshot `a01a129d39fe6574dba39e6187bb03ef6bcf9945`
has identical bytes. The retained ac49bb33-to-9c722cef review adds only the
ADR-0029 relation and optional dynamic Host candidate guidance; it does not
expand Agent Runtime composition. Both current profiles already carry this pin.
No accepted ADR or retained standard bytes change.

SDK enrollment remains `pending-authority-qualification` with
`releaseEligible: false`. Its current `installedTooling` source record selects 1.7.2
without relabeling the retained 1.6.0 registry/package qualification or 1.5.1
typed observations. Current SDK strict extraction, histories, owner decisions
and external authority remain pending. Native and scaffolding checks retain
existing owners and disposable mechanisms; plugin/runtime platform adoption
remains outside this upgrade.

The retained preliminary 1.7.1 lock failed the Docs adapter 0.2.11 public
`observeDocsProtocolQualificationV3Lockfile` boundary with
`DOCS_CONSUMER_DUPLICATE_COHORT_RESOLUTION`. Supplied operator evidence reports
Foundation 1.7.2 and managed adapter 0.3.2 as public, with the exact five-package
registry/SRI/Sigstore audit passed; this source delta performs no independent
registry audit. The public adapter has now migrated the authentic stable28 origin
to stable31 against protected Central revision `9625c6e6a73555d747cc4b0ba99a29549a75f107`.
The after-check returned current and the regenerated lock passes frozen install.
Final consumer qualification and delivery remain pending; retained old managed
receipts and separate custody/coordinator prerequisites remain historical or pending.

Foundation #363's nested `NODE_TEST_CONTEXT` CLI defect was fixed and released
in Foundation 1.7.2 through #365. The earlier failure remains historical. This
consumer retains the public command and adds no environment scrubber or alternate
runner. Final installed public-CLI and full consumer qualification remain
pending; earlier 1.7.1 source gates are not 1.7.2 success evidence.
