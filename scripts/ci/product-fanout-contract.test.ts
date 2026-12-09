import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { parse } from 'yaml';
import { aePatterns, assertFanoutEvidence, assertJobResults, assertProductWorkflow, packageRoots,
  phaseEntries, prerequisiteCommands, readProductSource, shardIds, assertShardWorkflow, assertRootCustody, reports, assertPackageEvidence, assertDarwinWorkflow, assertDarwinCaller, assertDarwinReference } from './product-fanout-contract.ts';
import type { ExpectedEvidence, PackageId, ShardId } from './product-fanout-contract.ts';
import { commandExit, embeddedObserverEnv, executionSelection, packages as originalPackages, packageStreamPlans, runCommand, selectShard } from './package-execution.ts';
import type { NativeBuild, PackageReceipt } from './package-execution.ts';

const digest = (value: Uint8Array) => createHash('sha256').update(value).digest('hex');
const scripts = {
  'product:check': "pnpm --filter './packages/**' -r run clean && pnpm product:build && pnpm --filter './packages/**' -r run test",
  'product:build': "pnpm --filter './packages/**' -r run build",
  typecheck: 'tsc --project tsconfig.json --noEmit --pretty false', test: 'node --test fixtures.test.ts',
  'lint:typed': 'agent-teams-foundation quality check --consumer .', 'quality:native': 'node scripts/foundation/check-native-quality.mjs',
  'check:ci:product:packages': 'pnpm product:check', 'check:ci:product:root': 'pnpm typecheck && pnpm test',
  'check:ci:product:typed': 'pnpm lint:typed', 'check:ci:product:native': 'pnpm quality:native',
  'check:ci:product': 'pnpm check:ci:product:packages && pnpm check:ci:product:root && pnpm check:ci:product:typed && pnpm check:ci:product:native',
};
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'product-fanout-TEST-'));
  const tracked: string[] = [];
  const put = async (path: string, value: string) => {
    await mkdir(join(root, path, '..'), { recursive: true }); await writeFile(join(root, path), value); tracked.push(path);
  };
  await put('package.json', JSON.stringify({ scripts }));
  for (const path of ['pnpm-lock.yaml', 'pnpm-workspace.yaml', 'tsconfig.json']) { await put(path, 'TEST'); }
  await put('.node-version', '26.11.1');
  await put('.github/workflows/ci-product.yml', '# disposable fixture');
  await put('scripts/ci/package-execution.ts', await readFile(new URL('./package-execution.ts', import.meta.url), 'utf8'));
  for (const file of ['policy.ts', 'script-routing.ts']) {
    await put(`scripts/ci/${file}`, await readFile(new URL(`./${file}`, import.meta.url), 'utf8'));
  }
  await put('scripts/ci/product-workflow-contract.ts', await readFile(new URL('./product-workflow-contract.ts', import.meta.url), 'utf8'));
  await put('scripts/ci/package-native-observation.ts', await readFile(new URL('./package-native-observation.ts', import.meta.url), 'utf8'));
  await put('scripts/ci/er-process-observer.ts', await readFile(new URL('./er-process-observer.ts', import.meta.url), 'utf8'));
  await put('pnpm-workspace.yaml', "packages:\n  - 'packages/**'\n");
  tracked.pop(); // overwrite, retaining one source identity
  await put('scripts/ci/full-contract.json', JSON.stringify({ scripts }));
  for (const [id, base] of Object.entries(packageRoots)) {
    await put(`${base}/package.json`, JSON.stringify({ name: `@agent-teams/${id}`, type: 'module', scripts: {
      clean: 'node scripts/clean.ts', build: 'node scripts/build.ts',
      test: originalPackages.find(p => p.root === base)!.test,
    } }));
    await put(`${base}/src/input.ts`, 'export const disposable = true;');
    await put(`${base}/scripts/build.ts`, "import { mkdir } from 'node:fs/promises'; await mkdir(new URL('../dist/', import.meta.url), {recursive:true});");
    await put(`${base}/scripts/clean.ts`, "import { rm } from 'node:fs/promises'; await rm(new URL('../dist/', import.meta.url), {recursive:true,force:true});");
    await put(`${base}/tests/example.test.ts`, "import test from 'node:test'; test('actual fixture observation', () => {}); test('preserved skip', {skip:true}, () => {});");
    if (id === 'filesystem-custody') {
      await put(`${base}/scripts/build-native-helper.mjs`, '// copied synthetic TEST builder identity');
      await put(`${base}/native/rename-no-replace.c`, '// synthetic TEST native source identity');
    }
    if (id !== 'agent-execution' && id !== 'embedded-runtime') {
      for (const pattern of originalPackages.find(p => p.root === base)!.test.split(' ').slice(3).filter(arg => !arg.startsWith('--'))) {
        const file = pattern.replaceAll('*', 'example');
        await put(`${base}/${file}`, "import test from 'node:test'; test('first identity', () => {}); test('second identity', () => {}); for (const name of ['repeat', 'repeat']) { test(name, () => {}); } test('skip', {skip:true}, () => {});\n");
      }
    }
    if (id === 'embedded-runtime') {
      await put(`${base}/tests/second.test.ts`, "import test from 'node:test'; test('second actual process', () => {});");
      await put(`${base}/tests/third.test.ts`, "import test from 'node:test'; test('third actual process', () => {});");
      await put(`${base}/scripts/adoption-test-reporter.mjs`, await readFile(new URL('../../packages/apps/embedded-runtime/scripts/adoption-test-reporter.mjs', import.meta.url), 'utf8'));
      const runner = await readFile(new URL('../../packages/apps/embedded-runtime/scripts/run-package-tests.mjs', import.meta.url), 'utf8');
      await put(`${base}/scripts/run-package-tests.mjs`, runner.replace(/export const testProcesses = (\[[\s\S]*?\n\]);/u,
        'export const testProcesses = [\n  ["--test", "--test-concurrency=1", "tests/example.test.ts"],\n  ["--experimental-test-module-mocks", "--test", "tests/second.test.ts"],\n  ["--test", "--test-concurrency=1", "--test-force-exit", "tests/third.test.ts"]\n];'));

    }
  }
  // Uneven universe, literal mjs, and intentionally unsorted creation order.
  const files = ['tests/package/z.test.ts', 'tests/features/contained-agent-turn/b.test.ts',
    'tests/features/runtime-installation-discovery/a.test.ts', 'tests/package/a.test.ts',
    'tests/features/contained-agent-turn/contained-turn-live-canary-lifecycle.test.mjs',
    'tests/features/contained-agent-turn/a.test.ts', 'tests/package/m.test.ts',
    'tests/features/interactive-agent-session/owner.test.ts',
    'tests/features/interactive-agent-session/postgres-store.test.ts',
    'tests/features/interactive-agent-session/composition.test.ts'];
  for (const file of files) { await put(`${packageRoots['agent-execution']}/${file}`, "import test from 'node:test'; test('actual fixture file', () => {}); test('other passing identity', () => {}); for (const name of ['repeat', 'repeat']) { test(name, () => {}); } test('deliberate TEST skip', {skip:true}, () => {});"); }
  const source = await readProductSource(root, tracked);
  const expected: ExpectedEvidence = { ...source, target: 'linux-x64', workflow: { runId: '42', attempt: 2, workflowSha: 'a'.repeat(40) }, sha: 'a'.repeat(40), inputTree: 'b'.repeat(40), nodeExecutable: process.execPath, measureDigests: { 'package.json': 'c'.repeat(64) } };
  return { root, tracked, expected };
}
const phaseEvent = (suite = 'fixture') => ({ suite, name: 'observed TEST boundary', ancestry: [], depth: 0, status: 'passed', kind: 'test' as const });

test('the experimental manifest joins source custody without joining production runners', async t => {
  const f = await fixture(); t.after(() => rm(f.root, { recursive: true, force: true }));
  const path = 'experiments/interactive-provider-contract/package.json';
  await mkdir(join(f.root, path, '..'), { recursive: true });
  const manifest = await readFile(new URL('../../experiments/interactive-provider-contract/package.json', import.meta.url), 'utf8');
  await writeFile(join(f.root, path), manifest); f.tracked.push(path);
  const rootPath = join(f.root, 'package.json'), root = JSON.parse(await readFile(rootPath, 'utf8'));
  await assert.rejects(readProductSource(f.root, f.tracked), /unregistered experimental package/);
  root.scripts['check:interactive-provider'] = 'pnpm --filter @agent-teams/interactive-provider-contract-experiment check';
  await writeFile(rootPath, JSON.stringify(root));
  const source = await readProductSource(f.root, f.tracked);
  assert.ok(source.manifests[path]); assert.deepEqual(source.runners, f.expected.runners);
  await writeFile(join(f.root, path), JSON.stringify({ ...JSON.parse(manifest), private: false }));
  await assert.rejects(readProductSource(f.root, f.tracked), /private TEST candidate/);
});
// Unit receipt metadata names the disposable fixture. Command proofs and observations
// are the unmodified actual v3 producer output, never current-suite qualification.
async function packageReports(root: string, expected: ExpectedEvidence, requested: readonly ShardId[] = shardIds): Promise<PackageReceipt[]> {
  const receipts: PackageReceipt[] = [];
  const logs = await mkdtemp(join(root, 'command-attempt-'));
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT; delete env.NODE_OPTIONS;
  for (const shard of requested) {
    const index = shardIds.indexOf(shard);
    const id: PackageId = index < 3 ? 'agent-execution' : shard as PackageId;
    const selection = await executionSelection(root, selectShard(shard));
    const commands = [];
    for (const [i, command] of prerequisiteCommands.entries()) {
      commands.push(await runCommand(command.executable, [...command.argv], root, env, join(logs, `${shard}-${i}`)));
    }
    const reporter = join(root, 'scripts/ci/package-execution.ts');
    const capture = join(logs, `${shard}-capture`);
    if (id === 'embedded-runtime') { await mkdir(capture); }
    const plans = await packageStreamPlans(root, selectShard(shard), selection);
    const embeddedEnv = id === 'embedded-runtime' ? embeddedObserverEnv(env, capture, plans) : env;
    commands.push(selection
      ? await runCommand(process.execPath, ['--test', '--test-concurrency=1', `--test-reporter=${reporter}`, ...selection.files],
        join(root, packageRoots[id]), env, join(logs, `${shard}-2`))
      : await runCommand('pnpm', ['--filter', `@agent-teams/${id}`, 'run', 'test'], root,
        id === 'embedded-runtime' ? embeddedEnv : { ...env, NODE_OPTIONS: `--test-reporter=${reporter}` }, join(logs, `${shard}-2`)));
    assert.equal(commandExit(commands[2]!, id === 'embedded-runtime' ? 3 : 1, undefined, plans, Object.keys(expected.inputs).map(file => join(root, file))), 0, `producer ${shard}`);
    receipts.push({ schemaVersion: 3, target: 'linux-x64', workflow: expected.workflow, nativeBuild: null, embeddedProcesses: id === 'embedded-runtime' ? JSON.parse(await readFile(join(capture, 'processes.json'), 'utf8')) : null, requestedShard: shard, packageName: `@agent-teams/${id}`,
      sourceSha: expected.sha, sourceTree: expected.inputTree, checkoutRoot: root, selection,
      platform: 'linux', arch: 'x64', uid: process.getuid?.() ?? null, node: 'v26.11.1', execPath: process.execPath, pnpm: '11.18.0',
      runnerImage: { os: null, version: null, runnerOS: 'Linux', runnerArch: 'X64' }, runnerHash: expected.inputs['scripts/ci/package-execution.ts']!,
      before: { ...expected.manifests }, after: { ...expected.manifests }, sourceBefore: { ...expected.inputs }, sourceAfter: { ...expected.inputs },
      commands, exitCode: 0, failure: null, coverage: 'actual disposable TEST processes; fixture source identity, not current product suite' });
  }
  return receipts;
}
function phaseReports(expected: ExpectedEvidence) {
  const names = [['typecheck', 'test'], ['lint:typed'], ['quality:native']];
  return phaseEntries.map((entry, i) => ({ entry, sha: expected.sha, inputTree: expected.inputTree, platform: 'linux',
    node: 'v26.11.1', pnpm: '11.18.0', arm: 'production', runnerImage: { arch: 'X64' }, digests: { ...expected.measureDigests },
    inventory: expected.inventories[i], phases: names[i]?.map(script => ({ script, code: 0, signal: null,
      commands: expected.inventories[i]?.filter(command => command.script === script), tests: [phaseEvent()] })) }));
}
// Decoder fixture only: Linux-observed disposable tests plus explicitly synthetic
// Mac metadata exercise rejecting contracts. They never qualify Mac execution.
function macDecoderFixture(receipts: PackageReceipt[], expected: ExpectedEvidence): { receipts: PackageReceipt[]; expected: ExpectedEvidence } {
  const result = structuredClone(receipts);
  const execPath = '/Users/runner/hostedtoolcache/node/26.11.1/arm64/bin/node';
  for (const report of result) {
    report.target = 'darwin-arm64'; report.platform = 'darwin'; report.arch = 'arm64'; report.uid = 501; report.execPath = execPath;
    report.coverage = 'synthetic Mac decoder metadata; actual tests ran on disposable Linux TEST; no Mac qualification';
    report.runnerImage = { os: 'macos15', version: '20261004.1200.1', runnerOS: 'macOS', runnerArch: 'ARM64' };
    if (report.selection) { report.commands[2]!.executable = execPath; }
    for (const stream of report.commands[2]!.observation.streams) {
      stream.node.executable = execPath;
      if (stream.original) {
        stream.original.actualExecutable = execPath;
        stream.identity = JSON.stringify({...JSON.parse(stream.identity!), executable: execPath, osObserved: false, ancestors: null});
      }
      const rewrite = (raw: string) => raw.split('\n').map(line => line.startsWith('PACKAGE_NODE_PROCESS ')
        ? `PACKAGE_NODE_PROCESS ${JSON.stringify({ ...JSON.parse(line.slice(21)), executable: execPath })}` : line).join('\n');
      stream.stdout = rewrite(stream.stdout); stream.stderr = rewrite(stream.stderr);
    }
    if (report.embeddedProcesses) { report.embeddedProcesses = report.commands[2]!.observation.streams.map(stream => stream.original!); }
    const output = join(report.checkoutRoot, 'packages/platform/filesystem-custody/dist/rename-no-replace.node');
    const sdk = '/Applications/Xcode.app/Contents/Developer/Platforms/MacOSX.platform/Developer/SDKs/MacOSX.sdk';
    const headers = '/Users/runner/hostedtoolcache/node/26.11.1/arm64/include/node';
    const specs: Record<string, [string, string[], string]> = {
      compilerDriver: ['/usr/bin/xcrun', ['--find', 'cc'], '/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/clang'],
      driverTrace: ['cc', ['-###', '-O2', '-Wall', '-Wextra', '-Werror', '-fPIC', '-bundle', '-undefined', 'dynamic_lookup', '-lsandbox', `-I${headers}`, 'native/rename-no-replace.c', '-o', 'dist/rename-no-replace.node'], ''],
      compilerPath: ['/bin/sh', ['-c', 'command -v cc'], '/usr/bin/cc'], compilerVersion: ['cc', ['--version'], 'Apple clang version 17.0.0'],
      sdkPath: ['/usr/bin/xcrun', ['--show-sdk-path'], sdk], sdkVersion: ['/usr/bin/xcrun', ['--show-sdk-version'], '15.5'],
      osVersion: ['/usr/bin/sw_vers', ['-productVersion'], '15.7.9'], osBuild: ['/usr/bin/sw_vers', ['-buildVersion'], '24G830'],
      format: ['/usr/bin/file', [output], `${output}: Mach-O 64-bit bundle arm64`], arch: ['/usr/bin/lipo', ['-archs', output], 'arm64'],
      digest: ['/usr/bin/shasum', ['-a', '256', output], `${'d'.repeat(64)}  ${output}`],
    };
    const probes: NativeBuild['probes'] = {};
    for (const [name, [executable, argv, stdout]] of Object.entries(specs)) {
      probes[name] = { command: { ...structuredClone(report.commands[0]!), executable, argv, cwd: name === 'driverTrace' ? join(report.checkoutRoot, 'packages/platform/filesystem-custody') : report.checkoutRoot }, stdout, stderr: name === 'driverTrace' ? `${headers} ${sdk} native/rename-no-replace.c` : '' };
    }
    report.nativeBuild = { cleanOutputAbsent: true, path: 'packages/platform/filesystem-custody/dist/rename-no-replace.node', sha256: 'd'.repeat(64), format: 'Mach-O 64-bit bundle', arch: 'arm64',
      builderHash: expected.inputs['packages/platform/filesystem-custody/scripts/build-native-helper.mjs']!, sourceHash: expected.inputs['packages/platform/filesystem-custody/native/rename-no-replace.c']!,
      recipe: ['-O2', '-Wall', '-Wextra', '-Werror', '-fPIC', '-bundle', '-undefined', 'dynamic_lookup', '-lsandbox', `-I${headers}`, 'native/rename-no-replace.c', '-o', 'dist/rename-no-replace.node'],
      compiler: { path: '/usr/bin/clang', sha256: 'c'.repeat(64) }, compilerDriver: { path: '/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/clang', sha256: 'b'.repeat(64) }, headers: { path: headers, files: { 'node_api.h': 'e'.repeat(64), 'js_native_api.h': 'f'.repeat(64) } },
      sdk: { path: sdk, realPath: sdk, settingsHash: 'a'.repeat(64) }, probes };
  }
  return { receipts: result, expected: { ...expected, target: 'darwin-arm64' } };
}
export function registerProductFanoutTests(): void {
registerProductSourceCustodyTests(); registerProductWorkflowTests(); registerDarwinFanoutTests();
test('source-derived full coverage preserves all nine runners and old root/type/native commands', async t => {
  const { root, expected } = await fixture(); t.after(() => rm(root, { recursive: true, force: true }));
  assert.equal(expected.universe.filter(file => !file.includes('/interactive-agent-session/')).length, 7);
  assert.equal(expected.universe.length, 10); assert.deepEqual(expected.universe, expected.universe.toSorted());
  for (const leaf of ['owner', 'postgres-store', 'composition']) {
    assert.equal(expected.universe.filter(file => file === `tests/features/interactive-agent-session/${leaf}.test.ts`).length, 1);
  }
  const packages = await packageReports(root, expected), phases = phaseReports(expected);
  assertFanoutEvidence(expected, packages.toReversed(), phases.toReversed());
  if (process.env.CI_FOCUSED_EVIDENCE_DIR) { await writeFile(join(process.env.CI_FOCUSED_EVIDENCE_DIR, 'synthetic-fanout-processes.json'), JSON.stringify({ scope: 'actual disposable TEST commands; no product qualification', expected, packages, phases }, null, 2)); }
  const embedded = packages.find(report => report.packageName === '@agent-teams/embedded-runtime')!;
  assert.equal(embedded.commands[2]!.observation.summaries.length, 3);
  assert.ok(embedded.commands[2]!.observation.events.some(event => event.title === 'second actual process' && event.name === undefined));
  assert.deepEqual(packages.slice(0, 3).flatMap(report => report.selection?.files ?? []).toSorted(), expected.universe);
  const reject = async (name: string, change: (p: PackageReceipt[], r: ReturnType<typeof phaseReports>) => void) => {
    await t.test(name, () => { const p = structuredClone(packages), r = structuredClone(phases); change(p, r); assert.throws(() => assertFanoutEvidence(expected, p, r)); });
  };
  await reject('same-file balanced duplicate identity', p => {
    const observation = p[0]!.commands[2]!.observation;
    const first = observation.events.find(e => e.name === 'actual fixture file')!;
    const second = observation.events.find(e => e.file === first.file && e.name === 'other passing identity')!;
    observation.events[observation.events.indexOf(first)] = { ...second };
    assert.equal(commandExit(p[0]!.commands[2]!, 1), 1);
  });
  await reject('PA RC swapped observations', p => {
    const left = p[3]!.commands[2]!, right = p[4]!.commands[2]!;
    [left.observation, right.observation] = [right.observation, left.observation];
    const plan = expected.packageStreams['provider-access'][0]!;
    assert.equal(commandExit(left, 1, undefined, [{executable:process.execPath, argv:plan.argv, cwd:join(root, packageRoots['provider-access']), files:plan.files.map(file => join(root, packageRoots['provider-access'], file))}]), 1);
  });
  await reject('ER first stream replaces second', p => {
    const observation = p[6]!.commands[2]!.observation;
    const first = observation.events.filter(e => String(e.suite).endsWith('/tests/example.test.ts')); assert.ok(first.length);
    observation.events = [...first, ...structuredClone(first)]; observation.summaries[1] = structuredClone(observation.summaries[0]!);
    assert.equal(commandExit(p[6]!.commands[2]!, 3), 1);
  });
  await reject('ER duplicate process envelope', p => {
    const observation = p[6]!.commands[2]!.observation; observation.streams[1] = structuredClone(observation.streams[0]!);
    assert.equal(commandExit(p[6]!.commands[2]!, 3), 1);
  });
  await reject('missing matrix report', p => p.pop());
  await reject('duplicate package report', p => { p[7] = p[6]!; });
  await reject('wrong revision', p => { p[0]!.sourceSha = 'd'.repeat(40); });
  await reject('wrong head tree', p => { p[0]!.sourceTree = 'd'.repeat(40); });
  await reject('empty events', p => { p[0]!.commands[2]!.observation.events = []; });
  await reject('failed process', p => { p[0]!.commands[2]!.exitCode = 1; });
  await reject('missing build prerequisite', p => { p[0]!.commands = [p[0]!.commands[0]!, p[0]!.commands[2]!]; });
  await reject('failed prerequisite', p => { p[0]!.commands[0]!.exitCode = 2; });
  await reject('wrong platform', p => { Object.assign(p[0]!, { platform: 'darwin' }); });
  await reject('wrong package identity', p => { p[0]!.packageName = '@agent-teams/embedded-runtime'; });
  await reject('runner script drift', p => { p[3]!.runnerHash = '0'.repeat(64); });
  await reject('increased concurrency', p => { p[0]!.commands[2]!.argv = ['--test', '--test-concurrency=2', ...p[0]!.selection!.files]; });
  await reject('omitted universe file', p => { p[0]!.selection!.universe = expected.universe.slice(1); });
  await reject('overlapping partitions', p => { p[1]!.selection!.files = p[0]!.selection!.files; });
  await reject('wrong partition count', p => { Object.assign(p[1]!.selection!, { partitionCount: 2 }); });
  await reject('wrong universe hash', p => { p[0]!.selection!.universeHash = '0'.repeat(64); });
  await reject('missing file event', p => { p[0]!.commands[2]!.observation.events = p[0]!.commands[2]!.observation.events.slice(1); });
  await reject('failed test event', p => { p[0]!.commands[2]!.observation.events = [{ ...p[0]!.commands[2]!.observation.events[0]!, status: 'failed' }]; });
  await reject('input omitted', p => { delete p[0]!.sourceBefore[Object.keys(expected.inputs)[0]!]; });
  await reject('input changed during execution', p => { p[7]!.sourceAfter['package.json'] = '0'.repeat(64); });
  await reject('dropped file completion', p => { p[0]!.commands[2]!.observation.completedFiles.pop(); });
  await reject('duplicate file completion', p => { p[0]!.commands[2]!.observation.completedFiles.push(p[0]!.commands[2]!.observation.completedFiles[0]!); });
  await reject('dropped process summary', p => { p[0]!.commands[2]!.observation.summaries.pop(); });
  await reject('dropped deliberate skipped event', p => { p[0]!.commands[2]!.observation.events = p[0]!.commands[2]!.observation.events.filter(event => event.status !== 'skipped'); });
  await reject('missing second ER process summary', p => { p[6]!.commands[2]!.observation.summaries.pop(); });
  await reject('failed process summary', p => { p[0]!.commands[2]!.observation.summaries[0]!.failed = 1; });
  await reject('process error', p => { p[0]!.commands[2]!.error = 'actual producer error'; });
  await reject('process signal', p => { p[0]!.commands[2]!.signal = 'SIGTERM'; });
  await reject('extra shard', p => { p.push(p[0]!); });
  await reject('missing native report', (_, r) => r.pop());
  await reject('duplicate phase report', (_, r) => { r[2] = r[1]!; });
  await reject('dropped root test phase', (_, r) => { r[0]!.phases!.pop(); });
  await reject('nonzero native phase', (_, r) => { r[2]!.phases![0]!.code = 1; });
  await reject('empty native execution', (_, r) => { r[2]!.phases![0]!.tests = []; });
  await reject('measure digest drift', (_, r) => { r[0]!.digests['package.json'] = '0'.repeat(64); });
  await reject('old-full inventory drift', (_, r) => { r[0]!.inventory = []; });
  await t.test('partial retry retains same-SHA successful siblings and replaces only the retried current slot', async () => {
    // Files model same-run artifact storage, not historical hosted execution.
    // Every package command proof comes from a real disposable fixture process.
    const current = join(root, 'same-run-current'); await mkdir(current);
    for (const receipt of packages) {
      const directory = join(current, `full-ci-product-package-${receipt.requestedShard}-current`);
      await mkdir(directory); await writeFile(join(directory, 'receipt.json'), JSON.stringify(receipt));
    }
    const siblingPath = join(current, 'full-ci-product-package-provider-access-current', 'receipt.json');
    const siblingBefore = await readFile(siblingPath);
    const retried = (await packageReports(root, expected, ['agent-execution-1']))[0]!;
    assert.notEqual(retried.commands[2]!.pid, packages[0]!.commands[2]!.pid);
    await writeFile(join(current, 'full-ci-product-package-agent-execution-1-current', 'receipt.json'), JSON.stringify(retried));
    assert.deepEqual(await readFile(siblingPath), siblingBefore);
    const loaded = await reports(current);
    assert.equal(loaded.length, 9);
    assertJobResults({ packages: { result: 'success' }, root: { result: 'success' } }, 'linux-x64');
    assertFanoutEvidence(expected, loaded, phases);

    const failed = await runCommand(process.execPath, ['--eval', 'process.exit(1)'], root, process.env, join(root, 'failed-retry'));
    assert.equal(failed.exitCode, 1);
    for (const job of ['packages', 'root']) {
      // Even a complete valid old current set cannot bypass live needs at the
      // actual aggregate CLI boundary; it rejects before reading evidence.
      const needs = { packages: { result: 'success' }, root: { result: 'success' }, [job]: { result: 'failure' } };
      const result = spawnSync(process.execPath, [new URL('./product-fanout-contract.ts', import.meta.url).pathname, 'evidence'], {
        encoding: 'utf8', env: { ...process.env, EXECUTION_TARGET: 'linux-x64', NEEDS: JSON.stringify(needs), CI_PACKAGE_REPORT_DIR: current, CI_ROOT_REPORT_DIR: current },
      });
      assert.equal(result.status, 1); assert.match(result.stderr, new RegExp(`${job} incomplete`, 'u'));
      assert.equal((await reports(current)).length, 9);
    }
  });
});
test('source oracle rejects ignored inputs, runner drift, and missing literal AE pattern', async t => {
  for (const fault of ['ignored', 'runner', 'literal', 'root-script']) {
    await t.test(fault, async subtest => {
      const { root, tracked } = await fixture(); subtest.after(() => rm(root, { recursive: true, force: true }));
      if (fault === 'ignored') { await writeFile(join(root, packageRoots['agent-execution'], 'tests/package/ignored.test.ts'), '// ignored by Git'); }
      if (fault === 'runner') {
        await writeFile(join(root, packageRoots['agent-execution'], 'package.json'), JSON.stringify({ name: '@agent-teams/agent-execution', scripts: { test: 'node --test tests/package/*.test.ts' } }));
      }
      if (fault === 'literal') {
        const path = `${packageRoots['agent-execution']}/${aePatterns[2]}`;
        await rm(join(root, path)); tracked.splice(tracked.indexOf(path), 1);
      }
      if (fault === 'root-script') { await writeFile(join(root, 'package.json'), JSON.stringify({ scripts: { ...scripts, test: 'node --test dropped.test.ts' } })); }
      await assert.rejects(readProductSource(root, tracked));
    });
  }
});
test('independent source oracle rejects each omitted or duplicated C spec and missing C file', async t => {
  const f = await fixture(); t.after(() => rm(f.root, {recursive:true,force:true}));
  const manifest = join(f.root, packageRoots['agent-execution'], 'package.json');
  const original = await readFile(manifest), parsed = JSON.parse(original.toString());
  for (const leaf of ['owner', 'postgres-store', 'composition']) {
    const spec = `tests/features/interactive-agent-session/${leaf}.test.ts`;
    for (const runner of [parsed.scripts.test.replace(` ${spec}`, ''), `${parsed.scripts.test} ${spec}`]) {
      await writeFile(manifest, JSON.stringify({...parsed, scripts:{...parsed.scripts, test:runner}}));
      await assert.rejects(readProductSource(f.root, f.tracked), /frozen AE runner drift/);
    }
    await writeFile(manifest, original);
    const path = `${packageRoots['agent-execution']}/${spec}`, file = join(f.root, path), bytes = await readFile(file);
    await rm(file); f.tracked.splice(f.tracked.indexOf(path), 1);
    await assert.rejects(readProductSource(f.root, f.tracked), /missing AE pattern/);
    await writeFile(file, bytes); f.tracked.push(path);
  }
});
}
export function registerProductSourceCustodyTests(): void {
test('physical root custody rejects Git-ignored test/type/native/config helpers and symlink ancestry', async t => {
  for (const path of ['experiments/runtime-profile-behavior/test/extra.test.ts',
    'experiments/runtime-profile-behavior/src/extra.ts', 'experiments/rust-system-boundaries/client/extra.ts',
    'experiments/interactive-provider-contract/src/extra.ts', 'experiments/interactive-provider-contract/test/extra.test.ts',
    'experiments/unregistered-proof/dist/source.ts',
    'scripts/native-helper/extra.mjs', 'scripts/foundation/extra.mjs', 'architecture/foundation/extra.yaml',
    'tsconfig.extra.json', '.oxlintrc.extra.json']) {
    await t.test(path, async sub => {
      const {root, tracked} = await fixture(); sub.after(() => rm(root, {recursive:true, force:true}));
      execFileSync('git', ['init', '--quiet', root]);
      await writeFile(join(root, '.git/info/exclude'), `${path}\n`);
      await mkdir(join(root, path, '..'), {recursive:true});
      await writeFile(join(root, path), "import test from 'node:test'; test('ignored actual source', () => {});\n");
      assert.equal(execFileSync('git', ['check-ignore', path], {cwd:root, encoding:'utf8'}).trim(), path);
      if (path.endsWith('.test.ts')) {
        const env = {...process.env}; delete env.NODE_TEST_CONTEXT; delete env.NODE_OPTIONS;
        const result = spawnSync(process.execPath, ['--test', '--test-reporter=tap', path], {cwd:root, encoding:'utf8', env});
        assert.equal(result.status, 0); assert.match(result.stdout, /ignored actual source/u);
      }
      await assert.rejects(readProductSource(root, tracked), /untracked\/ignored/u);
      const external = await mkdtemp(join(tmpdir(), 'external-source-TEST-')); sub.after(() => rm(external, {recursive:true,force:true}));
      const target = join(external, 'target.ts'); await writeFile(target, '// TEST');
      await rm(join(root, path)); await symlink(target, join(root, path));
      await assert.rejects(readProductSource(root, tracked), /symlink|unsupported/u);
    });
  }
  await t.test('deliberate generated dependency/build exclusions preserve custody', async sub => {
    const {root, tracked, expected} = await fixture(); sub.after(() => rm(root, {recursive:true,force:true}));
    for (const path of [`${packageRoots['agent-execution']}/dist/generated.ts`, `${packageRoots['provider-access']}/.cache/output.json`,
      `${packageRoots['embedded-runtime']}/node_modules/installed.ts`, 'experiments/rust-system-boundaries/target/generated.rs',
      'experiments/interactive-provider-contract/dist/generated.ts', 'experiments/interactive-provider-contract/.cache/output.json']) {
      await mkdir(join(root, path, '..'), {recursive:true}); await writeFile(join(root, path), '// generated TEST');
    }
    assert.deepEqual((await readProductSource(root, tracked)).inputs, expected.inputs);
  });
  await t.test('tracked directory replaced by an external ancestry symlink', async sub => {
    const {root, tracked} = await fixture(); sub.after(() => rm(root, {recursive:true, force:true}));
    const base = join(root, 'scripts/ci'), moved = join(root, 'external-ci');
    await import('node:fs/promises').then(fs => fs.rename(base, moved)); await symlink(moved, base);
    await assert.rejects(readProductSource(root, tracked), /symlink/u);
  });
});
}
export function registerProductWorkflowTests(): void {
test('matrix and root failures, cancellation, skip or missing needs fail closed', () => {
  assertJobResults({ packages: { result: 'success' }, root: { result: 'success' } }, 'linux-x64');
  for (const job of ['packages', 'root']) {
    for (const result of ['failure', 'cancelled', 'skipped', '', undefined]) {
      assert.throws(() => assertJobResults({ packages: { result: 'success' }, root: { result: 'success' }, [job]: { result } }, 'linux-x64'));
    }
  }
  assert.throws(() => assertJobResults({ root: { result: 'success' } }, 'linux-x64'));
});
test('parsed full-product workflow rejects matrix/phase/permissions/action drift', async t => {
  const workflow = parse(await readFile(new URL('../../.github/workflows/ci-product.yml', import.meta.url), 'utf8'));
  assertProductWorkflow(workflow);
  const cases: Record<string, (value: typeof workflow) => void> = {
    'matrix omission': w => w.jobs.packages.strategy.matrix.shard.pop(),
    'dynamic matrix': w => { w.jobs.packages.strategy.matrix = '${{ fromJSON(inputs.matrix) }}'; },
    'matrix fail-fast': w => { w.jobs.packages.strategy['fail-fast'] = true; },
    'conditional whole lane': w => { w.jobs.packages.if = "github.event_name == 'push'"; },
    'native phase dropped': w => { w.jobs.root.steps = w.jobs.root.steps.filter((s: { run?: string }) => s.run !== 'node scripts/ci/measure.ts check:ci:product:native'); },
    'conditional root test': w => { w.jobs.root.steps.find((s: { run?: string }) => s.run === 'node scripts/ci/measure.ts check:ci:product:root').if = 'false'; },
    'credential persistence': w => { w.jobs.root.steps[0].with['persist-credentials'] = true; },
    'wrong download pin': w => { w.jobs.aggregate.steps.find((s: { uses?: string }) => s.uses?.startsWith('actions/download-artifact')).uses = 'actions/download-artifact@main'; },
    'shell interpolation': w => { w.jobs.root.steps[1].run += 'echo ${{ inputs.revision }}\n'; },
    'aggregate no always': w => { delete w.jobs.aggregate.if; },
    'continue on error': w => { w.jobs.root['continue-on-error'] = true; },
    'retained C0 history dropped': w => { w.jobs.root.steps.splice(2, 1); },
    'test Git owner drift': w => { w.jobs.root.env.GIT_AUTHOR_NAME = 'wrong'; },
    'invalid job-level runner context': w => { w.jobs.root.env.CI_EVIDENCE_DIR = '${{ runner.temp }}/ci-product-root'; },
    'download path drift': w => { w.jobs.aggregate.steps.find((s: { uses?: string }) => s.uses?.startsWith('actions/download-artifact')).with.path = 'local'; },
    'package current-attempt-only download': w => { w.jobs.aggregate.steps.find((s: { with?: { pattern?: string } }) => s.with?.pattern).with.pattern = 'full-ci-${{ inputs.artifact }}-package-*-${{ github.run_attempt }}'; },
    'root current-attempt-only download': w => { w.jobs.aggregate.steps.find((s: { with?: { name?: string } }) => s.with?.name).with.name = 'full-ci-${{ inputs.artifact }}-root-${{ github.run_attempt }}'; },
    'root current slot always': w => { w.jobs.root.steps.at(-1).if = '${{ always() }}'; },
    'root current slot overwrite false': w => { w.jobs.root.steps.at(-1).with.overwrite = false; },
    'root current slot missing overwrite': w => { delete w.jobs.root.steps.at(-1).with.overwrite; },
    'root attempt archive missing': w => { w.jobs.root.steps.splice(-2, 1); },
    'root attempt archive success-only': w => { w.jobs.root.steps.at(-2).if = '${{ success() }}'; },
    'root attempt archive overwritten': w => { w.jobs.root.steps.at(-2).with.overwrite = true; },
    'root attempt archive retention weakened': w => { w.jobs.root.steps.at(-2).with['retention-days'] = 1; },
    'root current identity weakened': w => { w.jobs.root.steps.at(-1).with.name = 'full-ci-${{ inputs.artifact }}-current'; },
    'root dependency missing': w => { w.jobs.aggregate.needs = ['packages']; },
    'current needs binding weakened': w => { w.jobs.aggregate.env.NEEDS = '{"packages":{"result":"success"},"root":{"result":"success"}}'; },
    'live result check missing': w => { w.jobs.aggregate.steps = w.jobs.aggregate.steps.filter((s: { run?: string }) => s.run !== 'node scripts/ci/product-fanout-contract.ts results'); },
    'live result check bypassed': w => { w.jobs.aggregate.steps.find((s: { run?: string }) => s.run === 'node scripts/ci/product-fanout-contract.ts results').run += ' || true'; },
    'exact revision binding weakened': w => { w.jobs.aggregate.env.EXPECTED_REVISION = '${{ github.sha }}'; },
    'complete evidence gate missing': w => { w.jobs.aggregate.steps.pop(); },
  };
  for (const [name, fault] of Object.entries(cases)) { await t.test(name, () => { const bad = structuredClone(workflow); fault(bad); assert.throws(() => assertProductWorkflow(bad)); }); }
  for (const index of [0, 1]) {
    for (const [key, value] of Object.entries({ 'run-id': '${{ github.run_id }}', repository: '${{ github.repository }}',
      'github-token': '${{ github.token }}', 'artifact-ids': '123' })) {
      await t.test(`same-run download ${index} rejects ${key} override`, () => {
        const bad = structuredClone(workflow);
        bad.jobs.aggregate.steps.filter((s: { uses?: string }) => s.uses?.startsWith('actions/download-artifact'))[index].with[key] = value;
        assert.throws(() => assertProductWorkflow(bad));
      });
    }
  }
});

test('parsed shard refuses skipped execution, weakened custody and incomplete evidence upload', async t => {
  const workflow = parse(await readFile(new URL('../../.github/workflows/ci-product-shard.yml', import.meta.url), 'utf8'));
  assertShardWorkflow(workflow);
  const mutations: Array<(w: typeof workflow) => void> = [
    w => { w.jobs.shard.if = 'false'; },
    w => { w.permissions.contents = 'write'; },
    w => { w.jobs.shard.env.PACKAGE_SHARD = '${{ inputs.package }}'; },
    w => { w.jobs.shard.env.CI_EVIDENCE_DIR = '${{ runner.temp }}/ci-product-shard'; },
    w => { w.jobs.shard.steps[0].with['fetch-depth'] = 1; },
    w => { w.jobs.shard.steps.splice(2, 1); },
    w => { w.jobs.shard.steps.find((s: {run?: string}) => s.run === 'node scripts/ci/package-execution.ts').if = 'false'; },
    w => { w.jobs.shard.steps.at(-1).with.path = '${{ runner.temp }}/ci-product-shard/*.log'; },
    w => { w.jobs.shard.steps.at(-1).with['if-no-files-found'] = 'ignore'; },
    w => { w.jobs.shard.steps.at(-1).with['retention-days'] = 1; },
    w => { w.jobs.shard.steps[1].run += 'echo ${{ inputs.shard }}'; },
    w => { w.jobs.shard.steps.at(-1).if = '${{ always() }}'; },
    w => { w.jobs.shard.steps.at(-1).with.overwrite = false; },
    w => { delete w.jobs.shard.steps.at(-1).with.overwrite; },
    w => { w.jobs.shard.steps.splice(-2, 1); },
    w => { w.jobs.shard.steps.at(-2).if = '${{ success() }}'; },
    w => { w.jobs.shard.steps.at(-2).with.overwrite = true; },
    w => { w.jobs.shard.steps.at(-2).with['retention-days'] = 1; },
    w => { w.jobs.shard.steps.at(-1).with.name = 'full-ci-${{ inputs.artifact }}-package-current'; },
  ];
  for (const [i, mutate] of mutations.entries()) {
    await t.test(`custody mutation ${i}`, () => { const changed = structuredClone(workflow); mutate(changed); assert.throws(() => assertShardWorkflow(changed)); });
  }
});
test('separate receipt.json artifacts preserve duplicates and ignore raw diagnostic logs', async t => {
  const root = await mkdtemp(join(tmpdir(), 'artifact-receipts-TEST-')); t.after(() => rm(root, {recursive:true,force:true}));
  for (const dir of ['shard-one', 'shard-two']) {
    await mkdir(join(root, dir)); await writeFile(join(root, dir, 'receipt.json'), JSON.stringify({requestedShard:'agent-execution-1'}));
    await writeFile(join(root, dir, 'command-2.stdout'), 'not JSON and never execution evidence');
    await mkdir(join(root, dir, 'embedded-processes'));
    await writeFile(join(root, dir, 'embedded-processes/processes.json'), 'raw diagnostic JSON is not a package receipt');
  }
  const loaded = await reports(root); assert.equal(loaded.length, 2); assert.deepEqual(loaded[0], loaded[1]);
  const expected = {sha:'a'.repeat(40), inputTree:'b'.repeat(40), inputs:{'actual-source.ts':'c'.repeat(64)}};
  const proof = {kind:'root-custody', sourceSha:expected.sha, sourceTree:expected.inputTree, before:expected.inputs, after:expected.inputs};
  assertRootCustody(proof, expected);
  assert.throws(() => assertRootCustody({...proof, after:null}, expected));
  assert.throws(() => assertRootCustody({...proof, after:{}}, expected));
});

}
function registerDarwinFanoutTests(): void {
test('explicit Mac decoder retains eight original suites and rejects Linux substitution, root, native and run drift', async t => {
  const f = await fixture(); t.after(() => rm(f.root, { recursive: true, force: true }));
  const base = await packageReports(f.root, f.expected), mac = macDecoderFixture(base, f.expected);
  assertPackageEvidence(mac.expected, mac.receipts);
  assert.notEqual(mac.receipts[0]!.execPath, mac.expected.nodeExecutable, 'aggregate Node path must not stand in for Mac Node');
  assert.throws(() => assertPackageEvidence(mac.expected, base), /target/);
  const cases: Record<string, (r: PackageReceipt[]) => void> = {
    'balanced same-file replacement': r => {
      const observation = r[0]!.commands[2]!.observation;
      const first = observation.events.find(e => e.name === 'actual fixture file')!;
      const second = observation.events.find(e => e.file === first.file && e.name === 'other passing identity')!;
      observation.events[observation.events.indexOf(first)] = { ...second };
    },
    'balanced replacement including raw capture': r => {
      const observation = r[0]!.commands[2]!.observation;
      const first = observation.events.find(e => e.name === 'actual fixture file')!;
      const second = observation.events.find(e => e.file === first.file && e.name === 'other passing identity')!;
      observation.events[observation.events.indexOf(first)] = { ...second };
      const stream = observation.streams[0]!;
      stream.stdout = stream.stdout.split('\n').map(line => line.startsWith('PACKAGE_EVENT ')
        && JSON.parse(line.slice(14)).file === first.file && JSON.parse(line.slice(14)).name === first.name
        ? `PACKAGE_EVENT ${JSON.stringify(second)}` : line).join('\n');
    },
    'PA RC stream substitution': r => {
      const left = r[3]!.commands[2]!, right = r[4]!.commands[2]!;
      [left.observation, right.observation] = [right.observation, left.observation];
    },
    'ER first events replace second': r => {
      const observation = r[6]!.commands[2]!.observation;
      const first = observation.events.filter(e => String(e.suite).endsWith('/tests/example.test.ts'));
      observation.events = [...first, ...structuredClone(first)];
    },
    'ER first envelope replaces second': r => {
      const observation = r[6]!.commands[2]!.observation;
      observation.streams[1] = structuredClone(observation.streams[0]!);
    },
    'legacy schema two': r => Object.assign(r[0]!, { schemaVersion: 2 }),
    'Mac root UID': r => { r[0]!.uid = 0; }, 'wrong CPU': r => { r[0]!.arch = 'x64'; },
    'Linux toolcache executable': r => { r[0]!.execPath = process.execPath; },
    'missing native output': r => { r[0]!.nativeBuild = null; },
    'wrong native hash': r => { r[0]!.nativeBuild!.sha256 = 'e'.repeat(64); },
    'wrong Mach-O arch': r => { r[0]!.nativeBuild!.arch = 'x86_64'; },
    'failed native observer': r => { r[0]!.nativeBuild!.probes.arch!.command.exitCode = 1; },
    'missing observed compiler/SDK trace': r => { r[0]!.nativeBuild!.probes.driverTrace!.stderr = ''; },
    'qualified replacement recipe': r => { r[0]!.nativeBuild!.recipe.push('--qualified'); },
    'mixed image': r => { r[1]!.runnerImage.version = '20261005.1200.1'; },
    'mixed SDK': r => { r[1]!.nativeBuild!.sdk.settingsHash = 'e'.repeat(64); },
    'wrong image family': r => { r[0]!.runnerImage.os = 'ubuntu24'; },
    'cross workflow run': r => { r[0]!.workflow!.runId = '43'; },
    'cross workflow source': r => { r[0]!.workflow!.workflowSha = 'b'.repeat(40); },
    'future attempt': r => { r[0]!.workflow!.attempt = 3; },
    'missing ER PID': r => { r[6]!.commands[2]!.observation.streams.pop(); },
    'duplicate ER PID': r => { r[6]!.commands[2]!.observation.streams[1]!.node.pid = r[6]!.commands[2]!.observation.streams[0]!.node.pid; },
    'missing ER actual exit': r => { r[6]!.embeddedProcesses!.pop(); },
    'ER child cancelled': r => { r[6]!.embeddedProcesses![1]!.signal = 'SIGTERM'; },
    'ER second original argv changed': r => { r[6]!.embeddedProcesses![1]!.argv = ['--test']; },
  };
  for (const [name, mutate] of Object.entries(cases)) {
    await t.test(name, () => { const changed = structuredClone(mac.receipts); mutate(changed); assert.throws(() => assertPackageEvidence(mac.expected, changed)); });
  }
  const retained = structuredClone(mac.receipts); retained[0]!.workflow!.attempt = 1;
  assertPackageEvidence(mac.expected, retained); // rerun-failed keeps successful earlier units in this run.
  for (const result of ['failure', 'skipped', 'cancelled']) { assert.throws(() => assertJobResults({ 'macos-product': { result } }, 'darwin-arm64')); }
  assertJobResults({ 'macos-product': { result: 'success' } }, 'darwin-arm64');
  assert.throws(() => assertJobResults({ packages: { result: 'success' }, root: { result: 'success' } }, 'darwin-arm64'));
});
test('Mac workflow requires one image, all nine shards and separate current receipts', async t => {
  const workflow = parse(await readFile(new URL('../../.github/workflows/ci-darwin-packages.yml', import.meta.url), 'utf8'));
  const runtime = parse(await readFile(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8'));
  const reference = parse(await readFile(new URL('../../.github/workflows/ci-darwin-reference.yml', import.meta.url), 'utf8'));
  const revision = "${{ github.event_name == 'pull_request' && github.event.pull_request.head.sha || github.sha }}";
  assertDarwinWorkflow(workflow); assertDarwinCaller(runtime.jobs, revision); assertDarwinReference(reference);
  const mutations: Array<(w: typeof workflow) => void> = [
    w => { w.jobs.packages['runs-on'] = 'ubuntu-24.04'; },
    w => { w.jobs.packages['timeout-minutes'] = 15; },
    w => { w.jobs.packages.strategy = { matrix: { shard: ['agent-execution-1'] } }; },
    w => { w.permissions.contents = 'write'; },
    w => { w.on.workflow_call.inputs.runner = { type: 'string' }; },
    w => { w.jobs.packages.env.EXECUTION_TARGET = 'linux-x64'; },
    w => { w.jobs.packages.env.PACKAGE_SHARD = 'agent-execution-1'; },
    w => { w.jobs.packages.steps[0].with['fetch-depth'] = 1; },
    w => { w.jobs.packages.steps.splice(2, 1); },
    w => { w.jobs.packages.steps.at(-1).with.overwrite = false; },
    w => { w.jobs.packages.steps.at(-1).if = '${{ always() }}'; },
    w => { w.jobs.packages.steps.at(-2).if = '${{ success() }}'; },
    w => { w.jobs.packages.env.CI_EVIDENCE_DIR = '${{ runner.temp }}/ci-darwin-shards'; },
    w => { w.jobs.packages.steps.splice(7, 1); },
    w => { w.jobs.packages.steps.splice(-1, 1); }, // no silent omission of the last current unit
    w => { const step = w.jobs.packages.steps.find((s: { name?: string }) => s.name?.startsWith('Execute all nine'));
      step.run = step.run.replace('provider-implementations', ''); },
    w => { const step = w.jobs.packages.steps.find((s: { name?: string }) => s.name?.startsWith('Execute all eight'));
      step.run = step.run.replace('CI_EVIDENCE_DIR="$CI_EVIDENCE_DIR/$shard"', 'CI_EVIDENCE_DIR="$CI_EVIDENCE_DIR"'); },
  ];
  for (const [i, mutate] of mutations.entries()) { await t.test(`single-host/retry ${i}`, () => {
    const changed = structuredClone(workflow); mutate(changed); assert.throws(() => assertDarwinWorkflow(changed));
  }); }
  const callers: Array<(w: typeof runtime) => void> = [
    w => { delete w.jobs['macos-product']; }, w => { delete w.jobs['runtime-macos']; },
    w => { w.jobs['runtime-macos'].name = 'Mac'; }, w => { w.jobs['runtime-macos'].uses = './.github/workflows/ci-darwin-packages.yml'; },
    w => { w.jobs['runtime-macos'].needs = ['product']; }, w => { delete w.jobs['runtime-macos'].if; },
    w => { w.jobs['macos-product'].with.revision = '${{ github.sha }}'; },
    w => { w.jobs['runtime-macos'].steps.find((s: {uses?:string}) => s.uses?.startsWith('actions/download-artifact')).with.pattern = 'full-ci-darwin-package-*-${{ github.run_attempt }}'; },
    w => { w.jobs['runtime-macos'].steps.find((s: {uses?:string}) => s.uses?.startsWith('actions/download-artifact')).with['run-id'] = 'other'; },
    w => { w.jobs['runtime-macos'].env.EXECUTION_TARGET = 'linux-x64'; },
    w => { w.jobs['runtime-macos'].env.CI_PACKAGE_REPORT_DIR = '${{ runner.temp }}/ci-darwin-reports/packages'; },
    w => { w.jobs['runtime-macos'].steps.splice(7, 1); },
  ];
  for (const [i, mutate] of callers.entries()) { await t.test(`required caller ${i}`, () => { const changed = structuredClone(runtime); mutate(changed); assert.throws(() => assertDarwinCaller(changed.jobs, revision)); }); }
  for (const mutation of ['input', 'PR', 'runner', 'command']) {
    const bad = structuredClone(reference);
    if (mutation === 'input') { bad.on.workflow_dispatch.inputs = { revision: { type: 'string' } }; }
    if (mutation === 'PR') { bad.on.pull_request = {}; }
    if (mutation === 'runner') { bad.jobs.reference['runs-on'] = 'ubuntu-24.04'; }
    if (mutation === 'command') { bad.jobs.reference.steps.find((s: {run?:string}) => s.run === 'node scripts/ci/package-execution.ts reference').run = 'pnpm check'; }
    assert.throws(() => assertDarwinReference(bad));
  }
});

test('Linux and Mac evidence bindings publish actual disposable paths through the Actions environment file', async t => {
  const root = await mkdtemp(join(tmpdir(), 'evidence-bindings-TEST-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const runnerTemp = join(root, 'runner temp with spaces'); await mkdir(runnerTemp);
  const cases: Array<[string, string, Record<string, string>]> = [
    ['ci-product.yml', 'root', { CI_EVIDENCE_DIR: 'ci-product-root' }],
    ['ci-product.yml', 'aggregate', { CI_PACKAGE_REPORT_DIR: 'ci-product-reports/packages', CI_ROOT_REPORT_DIR: 'ci-product-reports/root' }],
    ['ci-product-shard.yml', 'shard', { CI_EVIDENCE_DIR: 'ci-product-shard' }],
    ['ci-darwin-packages.yml', 'packages', { CI_EVIDENCE_DIR: 'ci-darwin-shards' }],
    ['ci.yml', 'runtime-macos', { CI_PACKAGE_REPORT_DIR: 'ci-darwin-reports/packages' }],
    ['ci-darwin-reference.yml', 'reference', { CI_EVIDENCE_DIR: 'ci-darwin-reference' }],
  ];
  for (const [file, job, expected] of cases) {
    await t.test(`${file}/${job}`, async () => {
      const workflow = parse(await readFile(new URL(`../../.github/workflows/${file}`, import.meta.url), 'utf8'));
      const steps = workflow.jobs[job].steps as Array<{ name?: string; run?: string }>;
      const binding = steps.find(step => step.name === 'Bind disposable evidence paths'); assert.ok(binding?.run);
      const environmentFile = join(root, `${file}-${job}.env`);
      const executed = spawnSync('bash', ['-c', binding.run], { encoding: 'utf8',
        env: { ...process.env, RUNNER_TEMP: runnerTemp, GITHUB_ENV: environmentFile } });
      assert.equal(executed.error, undefined); assert.equal(executed.status, 0, executed.stderr); assert.equal(executed.signal, null);
      const published = Object.fromEntries((await readFile(environmentFile, 'utf8')).trimEnd().split('\n').map(line => {
        const index = line.indexOf('='); assert.ok(index > 0); return [line.slice(0, index), line.slice(index + 1)];
      }));
      assert.deepEqual(published, Object.fromEntries(Object.entries(expected).map(([key, suffix]) => [key, join(runnerTemp, suffix)])));
    });
  }
});

test('downloaded native bytes independently reject a self-reported hash, missing output or wrong Mach-O CPU', async t => {
  const root = await mkdtemp(join(tmpdir(), 'native-download-TEST-')); t.after(() => rm(root, {recursive:true,force:true}));
  const bytes = Buffer.alloc(32); bytes.writeUInt32LE(0xfeedfacf, 0); bytes.writeUInt32LE(0x0100000c, 4); bytes.writeUInt32LE(8, 12);
  const put = (sha256: string) => writeFile(join(root, 'receipt.json'), JSON.stringify({target:'darwin-arm64', nativeBuild:{sha256}}));
  await put(digest(bytes)); await writeFile(join(root, 'rename-no-replace.node'), bytes);
  assert.equal((await reports(root)).length, 1); // Synthetic header carrier only.
  await put('c'.repeat(64)); await assert.rejects(reports(root), /hash mismatch/);
  await put(digest(bytes)); await rm(join(root, 'rename-no-replace.node')); await assert.rejects(reports(root), /ENOENT/);
  bytes.writeUInt32LE(0x01000007, 4); await put(digest(bytes)); await writeFile(join(root, 'rename-no-replace.node'), bytes);
  await assert.rejects(reports(root), /arm64/);
});

}
