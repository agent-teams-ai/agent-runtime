import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { commandInventory } from './script-routing.ts';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { assertFullInventory, assertInteractiveProviderPackage, productPhases, requiredJobs } from './policy.ts';
import { readScripts } from './inventory.ts';
import type { Scripts } from './script-routing.ts';
import { validateNightlyWorkflow } from './nightly-contract.ts';
import { validateFoundationWorkflows } from './foundation-fanout-contract.ts';
import { assertProductWorkflow, assertShardWorkflow, assertDarwinWorkflow, assertDarwinCaller, assertDarwinReference } from './product-fanout-contract.ts';
import { prObligations } from './pr-regression-command.ts';
import { assertNamespaceQualificationWorkflow } from './namespace-qualification-contract.ts';

export const eventRevision = "${{ github.event_name == 'pull_request' && github.event.pull_request.head.sha || github.sha }}";
export const prSamplingRoute = "${{ github.event_name == 'pull_request' && github.workflow == 'CI' }}";
export const prBaseRevision = "${{ github.event.pull_request.base.sha || '' }}";
const checkoutAction = 'actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803';
const nodeAction = 'actions/setup-node@249970729cb0ef3589644e2896645e5dc5ba9c38';
const pinnedPnpmBootstrap = "selectedNode=\"$(node -p 'process.execPath')\"\ncorepackJs=\"$RUNNER_TOOL_CACHE/node/24.21.0/$(node -p 'process.arch')/lib/node_modules/corepack/dist/corepack.js\"\ntest -f \"$corepackJs\"\nexport COREPACK_HOME=\"$RUNNER_TEMP/node-toolchain/corepack\"\nmkdir -p \"$RUNNER_TEMP/node-toolchain/bin\" \"$COREPACK_HOME\"\nprintf '#!/bin/sh\\nexec \"%s\" \"%s\" pnpm \"$@\"\\n' \"$selectedNode\" \"$corepackJs\" > \"$RUNNER_TEMP/node-toolchain/bin/pnpm\"\nchmod 755 \"$RUNNER_TEMP/node-toolchain/bin/pnpm\"\nprintf '%s\\n' \"$RUNNER_TEMP/node-toolchain/bin\" >> \"$GITHUB_PATH\"\nprintf 'COREPACK_HOME=%s\\n' \"$COREPACK_HOME\" >> \"$GITHUB_ENV\"\n\"$selectedNode\" \"$corepackJs\" pnpm --version\n";
export function object(value: unknown): Record<string, unknown> {
  assert.ok(value !== null && typeof value === 'object' && !Array.isArray(value));
  return value as Record<string, unknown>;
}
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

// Reviewed central alias successor (organization PR #386). Only the immutable
// implementation pin changes; authenticate the complete predecessor bytes before
// accepting the successor. No event, permission or job-shape edits are admitted.
export function assertIdentityCallerSuccessor(predecessor: string, current: string, predecessorDigest: string, currentDigest: string): void {
  const before = '6d843f3a2c3f616aa2f4b902a866b1ff1a18f9c6';
  const after = '77a0f46cbfc7688cbabbe12ee819e50ba6f64234';
  const oldCall = `uses: agent-teams-ai/.github/.github/workflows/commit-author-identity-check.yml@${before}`;
  assert.equal(predecessor.split(oldCall).length, 2, 'exact predecessor identity pin');
  assert.equal(createHash('sha256').update(predecessor).digest('hex'), predecessorDigest, 'retained identity predecessor bytes');
  assert.equal(current, predecessor.replace(oldCall, oldCall.replace(before, after)), 'only reviewed identity implementation pin may change');
  assert.equal(createHash('sha256').update(current).digest('hex'), currentDigest, 'identity successor contract digest');
}

export function assertDocsCallerSuccessor(predecessor: string, current: string, predecessorDigest: string, currentDigest: string): void {
  const before = 'b30455e32cf5d54ade6d8301637701347e4ce57c';
  const after = '1abb3d62e359b93920360b664bbcc43975954ca1';
  const oldCall = `uses: agent-teams-ai/.github/.github/workflows/docs-protocol-check.yml@${before}`;
  assert.equal(predecessor.split(oldCall).length, 2, 'exact predecessor Docs pin');
  assert.equal(createHash('sha256').update(predecessor).digest('hex'), predecessorDigest, 'retained Docs predecessor bytes');
  assert.equal(current, predecessor.replace(oldCall, oldCall.replace(before, after)), 'only reviewed Docs implementation pin may change');
  assert.equal(createHash('sha256').update(current).digest('hex'), currentDigest, 'Docs successor contract digest');
}

function steps(value: unknown): Record<string, unknown>[] {
  assert.ok(Array.isArray(value));
  return value.map(object);
}

const schedulingGroup = 'check-${{ github.workflow }}-${{ github.event_name }}-${{ github.event.pull_request.number || github.sha }}';
const schedulingCancellation = "${{ github.event_name == 'pull_request' }}";

function validateScheduling(value: unknown): void {
  assert.deepEqual(value, { group: schedulingGroup, 'cancel-in-progress': schedulingCancellation },
    'CI scheduling must isolate workflow/event/non-PR SHA and cancel only within a stable PR identity');
}

export type SchedulingEvent = { workflow: string; sha: string } & (
  { eventName: 'pull_request'; pullRequestNumber: number }
  | { eventName: 'push' | 'merge_group'; pullRequestNumber?: never }
);

// A closed projection of the admitted template, not a general Actions expression
// evaluator or evidence of hosted scheduling. || uses the positive PR number,
// falling back to github.sha when that event-specific property is undefined.
export function schedulingForEvent(value: unknown, event: SchedulingEvent): { group: string; cancelInProgress: boolean } {
  validateScheduling(value);
  if (event.eventName === 'pull_request') {
    assert.ok(Number.isSafeInteger(event.pullRequestNumber) && event.pullRequestNumber > 0, 'positive PR identity');
  }
  const group = object(value).group;
  assert.ok(typeof group === 'string');
  return {
    group: group.replace('${{ github.workflow }}', () => event.workflow)
      .replace('${{ github.event_name }}', () => event.eventName)
      .replace('${{ github.event.pull_request.number || github.sha }}', () => String(event.pullRequestNumber || event.sha)),
    cancelInProgress: event.eventName === 'pull_request',
  };
}

function validateCallerRoute(name: string, inputs: unknown): void {
  const value = object(inputs);
  if (name === 'product') {
    assert.equal(value.regressions, undefined, 'all six product packages stay FULL');
  } else {
    assert.equal(value.regressions, prSamplingRoute, 'only direct PR scheduling route');
    assert.equal(value['base-revision'], prBaseRevision, 'immutable event base');
  }
}

export function validateWorkflow(main: unknown, reusable: unknown, platform: Record<string, string>): void {
  const workflow = object(main);
  assert.deepEqual(workflow.permissions, { contents: 'read' });
  assert.deepEqual(Object.keys(object(workflow.on)).toSorted(), ['merge_group', 'pull_request', 'push', 'workflow_call']);
  assert.deepEqual(object(workflow.on).workflow_call, {}, 'full CI exposes only an inputless reusable call');
  assert.deepEqual(object(workflow.on).push, { branches: ['main'] });
  validateScheduling(workflow.concurrency);
  const jobs = object(workflow.jobs);
  assert.deepEqual(Object.keys(jobs).toSorted(), [...requiredJobs, 'check', 'postgres-durability', 'macos-product', 'runtime-macos'].toSorted());
  for (const name of requiredJobs) {
    const job = object(jobs[name]);
    assert.equal(job.uses, name === 'foundation' ? './.github/workflows/ci-foundation-route.yml'
      : name === 'product' ? './.github/workflows/ci-product.yml' : './.github/workflows/ci-lane.yml');
    assert.equal(job.if, undefined, 'full lane must run unconditionally');
    assert.equal(job.needs, undefined, 'independent lane');
    assert.equal(job.permissions, undefined);
    assert.equal(job['continue-on-error'], undefined);
    const expectedInputs = name === 'product' ? { artifact: name, revision: eventRevision }
      : name === 'foundation' ? { artifact: name, revision: eventRevision, 'base-revision': prBaseRevision, regressions: prSamplingRoute }
        : { script: `check:ci:${name}`, artifact: name, revision: eventRevision, 'base-revision': prBaseRevision, regressions: prSamplingRoute };
    assert.deepEqual(job.with, expectedInputs);
    assert.deepEqual(Object.keys(job).toSorted(), ['uses', 'with']);
    assert.equal(job.secrets, undefined);
    validateCallerRoute(name, job.with);
  }
  const aggregate = object(jobs.check);
  assert.equal(aggregate.name, 'check');
  assert.equal(aggregate.if, '${{ always() }}');
  assert.deepEqual(aggregate.needs, requiredJobs);
  assert.equal(aggregate['continue-on-error'], undefined);
  const aggregateSteps = steps(aggregate.steps);
  const aggregateCheckout = aggregateSteps.find(step => step.uses === checkoutAction);
  assert.deepEqual(aggregateCheckout?.with, { ref: eventRevision, 'persist-credentials': false, 'fetch-depth': 0 });
  assert.ok(aggregateSteps.some(step => step.run === 'test "$(git rev-parse HEAD)" = "$EXPECTED_REVISION"' && object(step.env).EXPECTED_REVISION === eventRevision));
  assert.ok(aggregateSteps.every(step => step['continue-on-error'] === undefined));
  assert.equal(aggregateSteps.at(-1)?.run, 'node scripts/ci/gate.ts aggregate');
  assert.equal(object(aggregateSteps.at(-1)?.env).NEEDS, '${{ toJSON(needs) }}');
  assertDarwinCaller(jobs, eventRevision);
  assert.equal(digest(jobs['macos-product']), platform['macos-product'], 'Mac helper platform contract changed');
  for (const name of ['postgres-durability', 'runtime-macos']) {
    assert.equal(digest(jobs[name]), platform[name], `${name} platform contract changed`);
  }
  validateReusableLane(reusable);
}

function validateReusableLane(reusable: unknown): void {
  const lane = object(reusable);
  assert.deepEqual(lane.permissions, { contents: 'read' });
  assert.deepEqual(Object.keys(object(lane.on)), ['workflow_call']);
  assert.deepEqual(Object.keys(object(lane.jobs)), ['lane']);
  const runner = object(object(lane.jobs).lane);
  assert.equal(runner['runs-on'], "${{ github.event_name == 'pull_request' && github.event.pull_request.head.repo.full_name != github.repository && 'ubuntu-24.04' || vars.CI_LINUX_RUNNER || 'ubuntu-24.04' }}");
  assert.equal(runner['timeout-minutes'], 35);
  const commands = steps(runner.steps);
  const checkout = commands.find(step => step.uses === checkoutAction);
  assert.ok(checkout);
  assert.deepEqual(checkout.with, { ref: '${{ inputs.revision }}', 'persist-credentials': false, 'fetch-depth': 0 });
  const shellGuard = commands.findIndex(step => step.run === 'test "$(git rev-parse HEAD)" = "$EXPECTED_REVISION"\nif [ "$BENCHMARK_ARM" != production ]; then\n  test "$EXPECTED_REVISION" = "$GITHUB_WORKFLOW_SHA"\nfi\n');
  assert.ok(shellGuard > commands.indexOf(checkout), 'verify immutable revision before repository code');
  assert.deepEqual(commands[shellGuard]?.env, { EXPECTED_REVISION: '${{ inputs.revision }}', BENCHMARK_ARM: '${{ inputs.arm }}' });
  const verify = commands.findIndex(step => step.run === 'node scripts/ci/gate.ts revision');
  const retainedHistory = commands.findIndex(step => step.name === 'Retain exact C0 review history before repository code');
  assert.ok(retainedHistory > shellGuard && retainedHistory < verify, 'strict retained history before source execution');
  assert.equal(commands[retainedHistory]?.run, 'set -euo pipefail\nobject=8e5e859d10981e1623d0617e933afc68a9e8770c\nif ! git cat-file -e "$object^{commit}"; then\n  git fetch --no-tags origin "$object"\nfi\ntest "$(git rev-parse "$object^{commit}")" = "$object"\ngit fsck --connectivity-only --no-reflogs "$object"\n');
  assert.equal(commands[retainedHistory]?.shell, 'bash');
  assert.deepEqual(runner.env, { GIT_AUTHOR_NAME: 'iliya', GIT_AUTHOR_EMAIL: 'iliyazelenkog@gmail.com', GIT_COMMITTER_NAME: 'iliya', GIT_COMMITTER_EMAIL: 'iliyazelenkog@gmail.com' });
  assert.ok(verify > shellGuard, 'shell revision guard must precede repository code');
  assert.equal(runner['continue-on-error'], undefined);
  const entries = ['check:ci:quick', 'check:ci:foundation', 'check:ci:architecture', 'check:ci:docs', ...Object.keys(productPhases)];
  const execution = commands.filter(step => typeof step.run === 'string' && step.run.startsWith('node scripts/ci/measure.ts '));
  assert.deepEqual(execution.map(step => step.run), entries.map(entry => `node scripts/ci/measure.ts ${entry}`));
  assert.ok(verify >= 0, 'typed revision binding is required');
  assert.equal(object(commands[verify]?.env).EXPECTED_REVISION, '${{ inputs.revision }}');
  for (const [index, step] of execution.entries()) {
    assert.ok(commands.indexOf(step) > verify, 'verify checkout before execution');
    const entry = entries[index];
    assert.ok(entry);
    const laneName = entry.startsWith('check:ci:product:') ? 'check:ci:product' : entry;
    assert.equal(step.if, "${{ !inputs.regressions && (inputs.script == 'check' || inputs.script == '" + laneName + "') }}");
    assert.equal(step['continue-on-error'], undefined);
    assert.equal(object(step.env).EXPECTED_REVISION, '${{ inputs.revision }}');
  }
  for (const step of commands) {
    if (step.run !== 'pnpm quality:diagnostic') { assert.equal(step['continue-on-error'], undefined); }
  }
  assert.ok(commands.some(step => step.uses === nodeAction && object(step.with)['node-version-file'] === '.node-version'));
  const install = commands.findIndex(step => step.run === 'pnpm install --frozen-lockfile');
  assert.ok(install > verify && execution.every(step => commands.indexOf(step) > install), 'frozen install before full commands');
  assert.ok(commands.some(step => step.run === pinnedPnpmBootstrap));
  const inputs = object(object(object(lane.on).workflow_call).inputs);
  assert.deepEqual(inputs.regressions, { type: 'boolean', default: false }, 'reusable default remains FULL');
  assert.deepEqual(inputs['base-revision'], { type: 'string', default: '' });
  const integrity = commands.findIndex(step => step.name === 'Observe current frozen store integrity for PR sampling');
  const pr = commands.findIndex(step => step.name === 'Execute current-source PR obligations and whole regression decisions');
  assert.ok(integrity > install && pr > integrity && execution.every(step => commands.indexOf(step) > pr));
  assert.deepEqual(commands[integrity], { name: 'Observe current frozen store integrity for PR sampling', if: '${{ inputs.regressions }}', shell: 'bash',
    run: 'set -euo pipefail\n# Failed/unavailable integrity keeps sampling FULL; no past pass is used.\nif pnpm store status; then\n  echo \'PR_REGRESSION_FROZEN_INSTALL=verified\' >> "$GITHUB_ENV"\nfi\n' });
  assert.deepEqual(commands[pr], { name: 'Execute current-source PR obligations and whole regression decisions', if: '${{ inputs.regressions }}',
    env: { EXPECTED_REVISION: '${{ inputs.revision }}', EXPECTED_BASE_REVISION: '${{ inputs.base-revision }}', CI_EVIDENCE_DIR: '${{ runner.temp }}/ci-evidence', PR_REGRESSION_GROUP: '${{ inputs.script }}' },
    run: 'node scripts/ci/pr-regression-command.ts "$PR_REGRESSION_GROUP"' });
}

export function validatePrFoundationRoute(route: unknown, pr: unknown): void {
  const input = { revision: { required: true, type: 'string' }, artifact: { required: true, type: 'string' },
    'base-revision': { default: '', type: 'string' }, regressions: { default: false, type: 'boolean' } };
  assert.deepEqual(route, { name: 'Foundation scheduling route', on: { workflow_call: { inputs: input } }, permissions: { contents: 'read' }, jobs: {
    full: { if: '${{ !inputs.regressions }}', uses: './.github/workflows/ci-foundation.yml', with: { revision: '${{ inputs.revision }}', artifact: '${{ inputs.artifact }}' } },
    pr: { if: '${{ inputs.regressions }}', uses: './.github/workflows/ci-pr-regressions.yml', with: { revision: '${{ inputs.revision }}', 'base-revision': '${{ inputs.base-revision }}', artifact: '${{ inputs.artifact }}' } },
    aggregate: { if: '${{ always() }}', needs: ['full', 'pr'], 'runs-on': 'ubuntu-24.04', 'timeout-minutes': 5, steps: [{ name: 'Require the selected Foundation route to complete', shell: 'bash',
      env: { NEEDS: '${{ toJSON(needs) }}', PR_ROUTE: '${{ inputs.regressions }}' },
      run: 'set -euo pipefail\njq -en --argjson needs "$NEEDS" --argjson pr "$PR_ROUTE" \'\n  ($needs | keys == ["full","pr"]) and\n  (if $pr then $needs.pr.result == "success" and $needs.full.result == "skipped"\n   else $needs.full.result == "success" and $needs.pr.result == "skipped" end)\'\n' }] },
  } }, 'Foundation retains the separately accepted full route and rejects incomplete PR execution');
  assert.deepEqual(pr, { name: 'PR Foundation whole regression scheduling', on: { workflow_call: { inputs: {
    revision: { required: true, type: 'string' }, 'base-revision': { required: true, type: 'string' }, artifact: { required: true, type: 'string' },
  } } }, permissions: { contents: 'read' }, jobs: { regressions: { uses: './.github/workflows/ci-lane.yml', with: {
    script: 'check:ci:foundation', revision: '${{ inputs.revision }}', 'base-revision': '${{ inputs.base-revision }}', artifact: '${{ inputs.artifact }}', regressions: true,
  } } } }, 'PR Foundation route must execute the whole reviewed obligation runner');
}

function assertPrInventory(scripts: Scripts): void {
  for (const group of ['quick', 'foundation', 'architecture', 'docs'] as const) {
    const original = commandInventory(scripts, `check:ci:${group}`).map(item => item.command);
    const projected = prObligations(group).flatMap(item => {
      const script = /^pnpm ([\w:-]+)$/u.exec(item.command)?.[1];
      return script ? commandInventory(scripts, script).map(value => value.command) : [item.command];
    });
    assert.deepEqual(projected, original, `PR ${group} preserves every full command when no deferrals qualify`);
  }
}

export function validateBenchmark(value: unknown): void {
  const benchmark = object(value);
  assert.deepEqual(Object.keys(object(benchmark.on)), ['workflow_dispatch']);
  assert.deepEqual(benchmark.permissions, { contents: 'read' });
  assert.deepEqual(benchmark.concurrency, { group: 'benchmark-${{ github.workflow_sha }}-${{ inputs.pair }}-${{ inputs.arm }}', 'cancel-in-progress': false });
  const inputs = object(object(object(benchmark.on).workflow_dispatch).inputs);
  assert.deepEqual(object(inputs.arm).options, ['serial', 'parallel']);
  assert.deepEqual(object(inputs.pair).options, ['1', '2', '3']);
  const jobs = object(benchmark.jobs);
  assert.deepEqual(Object.keys(jobs).toSorted(), ['serial', ...requiredJobs, 'benchmark-completeness'].toSorted());
  for (const name of ['serial', ...requiredJobs]) {
    const job = object(jobs[name]);
    const arm = name === 'serial' ? 'serial' : 'parallel';
    assert.equal(job.if, "${{ inputs.arm == '" + arm + "' }}");
    assert.equal(job.uses, './.github/workflows/ci-lane.yml');
    assert.deepEqual(job.with, { script: name === 'serial' ? 'check' : `check:ci:${name}`, artifact: `benchmark-${arm}-${name}`, revision: '${{ inputs.revision }}', arm });
    assert.notEqual(job.name, 'check', 'benchmark cannot supply production status');
  }
  const gate = object(jobs['benchmark-completeness']);
  assert.equal(gate.if, '${{ always() }}');
  assert.deepEqual(gate.needs, ['serial', ...requiredJobs]);
  assert.equal(gate.permissions, undefined);
  assert.equal(gate['continue-on-error'], undefined);
  const gateSteps = steps(gate.steps);
  assert.deepEqual(gateSteps.find(step => step.uses === checkoutAction)?.with,
    { ref: '${{ github.workflow_sha }}', 'persist-credentials': false, 'fetch-depth': 0 });
  assert.ok(gateSteps.some(step => step.run === 'test "$(git rev-parse HEAD)" = "$EXPECTED_REVISION"'
    && object(step.env).EXPECTED_REVISION === '${{ github.workflow_sha }}'));
  assert.equal(gateSteps.at(-1)?.run, 'node scripts/ci/gate.ts benchmark');
  assert.deepEqual(gateSteps.at(-1)?.env, { NEEDS: '${{ toJSON(needs) }}', BENCHMARK_ARM: '${{ inputs.arm }}' });
}

export async function authenticatePlatformPredecessor(root: string): Promise<void> {
  const retained: { schemaVersion: number; baseCommit: string; ciSha256: string; ciBytes: string; runtimeMacosBytes: string; parsedJobSha256: string } =
    JSON.parse(await readFile(resolve(root, 'scripts/ci/platform-contract.predecessor.json'), 'utf8'));
  assert.equal(retained.schemaVersion, 1);
  assert.equal(retained.baseCommit, '73c771f254858db430d01d13c3cb433ef18b757d');
  assert.equal(retained.ciSha256, '0c7a76182e5a0cb35d1e7cbb52ea0046741c1ff20f5658fd2a69da53b777fc78');
  assert.equal(retained.parsedJobSha256, 'e418a0a0d11498738295dc4d32eec9bbe1126041906a5475389b7c95fe659139');
  const bytes = execFileSync('git', ['show', `${retained.baseCommit}:.github/workflows/ci.yml`], { cwd: root, encoding: 'utf8' });
  assert.equal(createHash('sha256').update(bytes).digest('hex'), retained.ciSha256, 'full predecessor CI bytes');
  assert.equal(retained.ciBytes, bytes, 'retained complete predecessor workflow');
  assert.equal(retained.runtimeMacosBytes, bytes.slice(bytes.indexOf('  runtime-macos:\n')), 'retained complete old Mac block');
  const job = object(object(parse(bytes)).jobs)['runtime-macos'];
  assert.equal(digest(job), retained.parsedJobSha256, 'authenticated parsed predecessor job');
  const oldPlatform = JSON.parse(execFileSync('git', ['show', `${retained.baseCommit}:scripts/ci/platform-contract.json`], { cwd: root, encoding: 'utf8' }));
  assert.equal(oldPlatform['runtime-macos'], retained.parsedJobSha256, 'predecessor platform linkage');
}

export async function conformance(root: string): Promise<void> {
  const read = (path: string) => readFile(resolve(root, path), 'utf8');
  const scripts = await readScripts(resolve(root, 'package.json'));
  assertInteractiveProviderPackage(JSON.parse(await read('experiments/interactive-provider-contract/package.json')) as unknown);
  assert.equal((await read('.node-version')).trim(), '26.12.1');
  validateBenchmark(parse(await read('.github/workflows/ci-benchmark.yml')));
  type Snapshot = { baseCommit: string; packageSha256: string; sourcePolicySha256: string };
  const baseline: Snapshot & { predecessor: Snapshot; scripts: Scripts; inventory: unknown } = JSON.parse(await read('scripts/ci/full-contract.json'));
  // Advance the frozen serial-root baseline only for the immutable Docs split;
  // retain its predecessor rather than accepting CI routing or a moving main.
  assert.equal(baseline.baseCommit, 'df9260b0062dcb445c3cf75ce76f8539a2b32c03');
  assert.deepEqual(baseline.predecessor, {
    baseCommit: 'ccf6d6f8dc025d6aa81ab2109a9ccc37b0dece15',
    packageSha256: '88837bba7d6623a000aa9156ef6722dd537efce0b904f855c87d823d8b427318',
    sourcePolicySha256: '7796f9ee6d1c7711745afb6630bf0bc943518482ea406749ced4374b619ce0c6',
  });
  execFileSync('git', ['merge-base', '--is-ancestor', baseline.predecessor.baseCommit, baseline.baseCommit], { cwd: root });
  const predecessorPackage = execFileSync('git', ['show', `${baseline.predecessor.baseCommit}:package.json`], { cwd: root });
  assert.equal(createHash('sha256').update(predecessorPackage).digest('hex'), baseline.predecessor.packageSha256, 'predecessor package bytes');
  const originalPackage = execFileSync('git', ['show', `${baseline.baseCommit}:package.json`], { cwd: root });
  assert.equal(createHash('sha256').update(originalPackage).digest('hex'), baseline.packageSha256, 'original package bytes');
  const originalManifest = JSON.parse(originalPackage.toString('utf8'));
  const predecessorManifest = JSON.parse(predecessorPackage.toString('utf8'));
  const { scripts: originalScripts, ...originalMetadata } = originalManifest;
  const { scripts: predecessorScripts, ...predecessorMetadata } = predecessorManifest;
  assert.deepEqual(originalMetadata, predecessorMetadata, 'Docs baseline migration preserves all package metadata and dependencies');
  const docsMigrationScripts = new Set(['docs:qualification', 'docs:qualification:typecheck', 'docs:qualification:serial', 'docs:qualification:portable']);
  const nonDocsScripts = (value: Scripts) => Object.fromEntries(Object.entries(value).filter(([name]) => !docsMigrationScripts.has(name)));
  assert.deepEqual(nonDocsScripts(originalScripts), nonDocsScripts(predecessorScripts), 'Docs baseline migration preserves all non-Docs scripts');
  assert.notEqual(originalScripts['docs:qualification'], predecessorScripts['docs:qualification'], 'Docs qualification split is explicit');
  for (const name of ['docs:qualification:typecheck', 'docs:qualification:serial', 'docs:qualification:portable']) {
    assert.equal(predecessorScripts[name], undefined, `${name} is introduced only by Docs migration`);
    assert.equal(typeof originalScripts[name], 'string', `${name} is retained by Docs migration`);
  }
  const currentManifest = JSON.parse(await read('package.json'));
  assert.deepEqual(currentManifest.engines, { ...originalManifest.engines, pnpm: '11.20.0' }, 'managed Docs successor preserves the consumer Node range');
  assert.equal(currentManifest.packageManager, 'pnpm@11.20.0', 'exact managed Docs package manager');
  assert.deepEqual(currentManifest.dependencies, originalManifest.dependencies, 'managed Docs successor preserves runtime dependencies');
  assert.deepEqual(currentManifest.devDependencies, {
    ...originalManifest.devDependencies, '@agent-teams/ci-input-proof': '0.1.0-rc.0',
    '@agent-teams/docs-protocol': '0.7.0', '@agent-teams/docs-protocol-agent-teams': '0.9.0',
    '@agent-teams/engineering-foundation': '4.2.0', 'stack-toolchain': 'catalog:',
  }, 'current-main devDependencies retain the baseline plus the exact shared comparator, managed Docs successor and Stack presets');
  assert.deepEqual(baseline.scripts, originalManifest.scripts, 'original current-main scripts');
  assert.deepEqual(baseline.inventory, commandInventory(baseline.scripts, 'check'), 'original current-main leaf inventory');
  const originalPolicy = execFileSync('git', ['show', `${baseline.baseCommit}:architecture/foundation/source-dependencies.yaml`], { cwd: root });
  assert.equal(createHash('sha256').update(originalPolicy).digest('hex'), baseline.sourcePolicySha256, 'original source policy bytes');
  const predecessorPolicy = execFileSync('git', ['show', `${baseline.predecessor.baseCommit}:architecture/foundation/source-dependencies.yaml`], { cwd: root });
  assert.equal(createHash('sha256').update(predecessorPolicy).digest('hex'), baseline.predecessor.sourcePolicySha256, 'predecessor source policy bytes');
  assert.deepEqual(originalPolicy, predecessorPolicy, 'Docs baseline migration preserves source-policy scope');
  assertFullInventory(scripts, baseline.scripts);
  assertPrInventory(scripts);
  await authenticatePlatformPredecessor(root);
  assertDarwinWorkflow(parse(await read('.github/workflows/ci-darwin-packages.yml')));
  assertDarwinReference(parse(await read('.github/workflows/ci-darwin-reference.yml')));
  assertNamespaceQualificationWorkflow(parse(await read('.github/workflows/ci-namespace-qualification.yml')));
  const platform: Record<string, string> = JSON.parse(await read('scripts/ci/platform-contract.json'));
  assert.equal(createHash('sha256').update(await read('scripts/ci/platform-contract.predecessor.json')).digest('hex'), platform['scripts/ci/platform-contract.predecessor.json'], 'retained platform evidence bytes');
  const oldPlatform: Record<string, string> = JSON.parse(execFileSync('git', ['show', '73c771f254858db430d01d13c3cb433ef18b757d:scripts/ci/platform-contract.json'], { cwd: root, encoding: 'utf8' }));
  for (const [key, value] of Object.entries(oldPlatform)) { if (!['runtime-macos', 'postgres-durability', '.github/workflows/node-26-compatibility.yml', 'scripts/ci/audit-node-engine-compatibility.mjs', 'scripts/ci/node-engine-compatibility.test.mjs', 'scripts/ci/node-runtime-compatibility.test.mjs', '.github/workflows/commit-author-identity.yml', '.github/workflows/docs-protocol.yml'].includes(key)) { assert.equal(platform[key], value, 'unrelated platform contract preserved'); } }
  const docsPath = '.github/workflows/docs-protocol.yml';
  const predecessorDocs = execFileSync('git', ['show', `73c771f254858db430d01d13c3cb433ef18b757d:${docsPath}`], { cwd: root, encoding: 'utf8' });
  assertDocsCallerSuccessor(predecessorDocs, await read(docsPath), oldPlatform[docsPath]!, platform[docsPath]!);
  const identityPath = '.github/workflows/commit-author-identity.yml';
  const predecessorIdentity = execFileSync('git', ['show', `73c771f254858db430d01d13c3cb433ef18b757d:${identityPath}`], { cwd: root, encoding: 'utf8' });
  assertIdentityCallerSuccessor(predecessorIdentity, await read(identityPath), oldPlatform[identityPath]!, platform[identityPath]!);
  const runtime: unknown = parse(await read('.github/workflows/ci.yml'));
  // The Node migration changes bootstrap only; retain the original PostgreSQL
  // job contract after reversing those exact toolchain steps.
  const postgres = structuredClone(object(object(runtime).jobs)['postgres-durability']) as Record<string, unknown>;
  const postgresSteps = steps(postgres.steps);
  const corepackSources = postgresSteps.filter(step => step.name === 'Setup Node 24 Corepack source');
  assert.deepEqual(corepackSources, [{ name: 'Setup Node 24 Corepack source', uses: nodeAction,
    with: { 'node-version': '24.21.0', 'package-manager-cache': false } }], 'exact Corepack source step');
  const pnpmBootstrap = postgresSteps.find(step => step.name === 'Enable pinned pnpm');
  assert.ok(pnpmBootstrap);
  assert.deepEqual(pnpmBootstrap, { name: 'Enable pinned pnpm', run: pinnedPnpmBootstrap }, 'exact selected-Node pnpm bootstrap');
  postgres.steps = postgresSteps.filter(step => step.name !== 'Setup Node 24 Corepack source').map(step =>
    step.name === 'Enable pinned pnpm' ? { ...step, run: 'corepack enable\ncorepack install --global pnpm@11.18.0\n' } : step);
  assert.equal(digest(postgres), oldPlatform['postgres-durability'], 'PostgreSQL obligations preserved across Node bootstrap migration');
  validateWorkflow(runtime, parse(await read('.github/workflows/ci-lane.yml')), platform);
  validateFoundationWorkflows(parse(await read('.github/workflows/ci-foundation.yml')),
    parse(await read('.github/workflows/ci-foundation-shard.yml')));
  assertProductWorkflow(parse(await read('.github/workflows/ci-product.yml')));
  assertShardWorkflow(parse(await read('.github/workflows/ci-product-shard.yml')));
  validatePrFoundationRoute(parse(await read('.github/workflows/ci-foundation-route.yml')), parse(await read('.github/workflows/ci-pr-regressions.yml')));
  validateNightlyWorkflow(parse(await read('.github/workflows/ci-nightly.yml')), runtime, platform);
  for (const file of ['.github/workflows/ci-darwin-packages.yml', '.github/workflows/ci-darwin-reference.yml', '.github/workflows/docs-protocol.yml', '.github/workflows/commit-author-identity.yml', '.github/workflows/node-26-compatibility.yml', 'scripts/ci/audit-node-engine-compatibility.mjs', 'scripts/ci/node-engine-compatibility.test.mjs', 'scripts/ci/node-runtime-compatibility.test.mjs']) {
    assert.equal(createHash('sha256').update(await read(file)).digest('hex'), platform[file], `${file} trust contract changed`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await conformance(process.cwd());
  console.log('CI full inventory, prerequisites, event revision and platform/trust contracts verified.');
}
