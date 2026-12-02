/** Real SDK/CLI + synthetic localhost model/MCP. Not real-provider qualification. */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import type { ChildProcessWithoutNullStreams } from 'node:child_process';
import { mkdtemp, mkdir, readFile, readdir, realpath, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { query } from '@anthropic-ai/claude-agent-sdk';
import { createInteractiveSessionHost } from '@agent-teams/embedded-runtime/composition';
import type { InteractiveSessionHostOptions } from '@agent-teams/embedded-runtime/composition';
import { createClaudeDriverFactory } from '@agent-teams/provider-implementations/claude';
import { openClaudeSession } from '../src/claude/index.ts';
import type { ClaudeConfig } from '../src/claude/index.ts';
import type { Event, Session } from '../src/draft-contracts/index.ts';
import { startLocalModelFixture } from '../harness/local-anthropic-fixture.ts';

async function deadline<T>(promise: Promise<T>, ms = 25_000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([promise, new Promise<never>((_resolve, reject) => { timer = setTimeout(() => reject(new Error('SDK fixture deadline')), ms); })]); }
  finally { clearTimeout(timer); }
}

function alive(pid: number): boolean {
  try { process.kill(pid, 0); return true; }
  catch (error) { if ((error as NodeJS.ErrnoException).code === 'ESRCH') {return false;} throw error; }
}

function custody(pidPath: string, observeChild?: (child: ChildProcessWithoutNullStreams) => void): { port: ClaudeConfig['custody']; forceCleanup: () => Promise<void>; diagnostics: () => string } {
  const children: ChildProcessWithoutNullStreams[] = [];
  let stderr = '';
  async function stopped(): Promise<boolean> {
    if (children.some((child) => child.exitCode === null && child.signalCode === null)) {return false;}
    try { const pid = Number((await readFile(pidPath, 'utf8')).trim()); return Number.isSafeInteger(pid) && pid > 0 && !alive(pid); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') {return true;} throw error; }
  }
  async function confirmStopped(): Promise<boolean> {
    const until = Date.now() + 3_000;
    while (Date.now() < until) { if (await stopped()) {return true;} await new Promise<void>((resolve) => { setTimeout(resolve, 25); }); }
    return stopped();
  }
  return {
    port: {
      launch: (options) => {
        const child = spawn(options.command, options.args, { cwd: options.cwd, env: options.env, stdio: ['pipe', 'pipe', 'pipe'], detached: true, signal: options.signal });
        child.stderr.on('data', (data: Buffer) => { stderr = (stderr + data.toString('utf8')).slice(-3000); });
        children.push(child);
        observeChild?.(child);
        return child;
      },
      confirmStopped,
    },
    forceCleanup: async () => {
      // Only process groups created by this fixture; never discover or kill user hosts.
      for (const child of children) {
        if (!child.pid) {continue;}
        let ownedGroupIsLive = child.exitCode === null && child.signalCode === null;
        if (!ownedGroupIsLive) {
          try {
            const pid = Number((await readFile(pidPath, 'utf8')).trim());
            if (Number.isSafeInteger(pid) && pid > 0 && alive(pid)) {
              const observation = execFileSync('ps', ['-o', 'pgid=,command=', '-p', String(pid)], { encoding: 'utf8', timeout: 1000 });
              ownedGroupIsLive = Number(observation.trim().split(/\s+/)[0]) === child.pid && observation.includes(pidPath);
            }
          } catch (error) {
            if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {throw error;}
          }
        }
        if (ownedGroupIsLive) {
          try { process.kill(-child.pid, 'SIGKILL'); }
          catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ESRCH') {throw error;} }
        }
      }
      if (!await confirmStopped()) {throw new Error(`fixture cleanup unconfirmed: ${pidPath}`);}
    },
    diagnostics: () => stderr,
  };
}

async function turn(session: Session, iterator: AsyncIterator<Event>, marker: string, operation: string): Promise<Event[]> {
  const sent = await deadline(session.submit({ inputId: `input-${operation}`, operationRef: operation, content: `SDK_FIXTURE_${marker}` }));
  assert.equal(sent.ok, true, `handoff ${operation}`);
  return collectTurn(iterator, operation);
}

async function collectTurn(iterator: AsyncIterator<Event>, operation: string): Promise<Event[]> {
  const events: Event[] = [];
  for (;;) {
    const next = await deadline(iterator.next());
    assert.equal(next.done, false, `event feed ended before ${operation} result`);
    const event = next.value;
    assert.ok(event);
    events.push(event);
    if (event.kind === 'result' && event.operationRef === operation) {
      assert.equal(event.outcome, 'succeeded', JSON.stringify(event));
      return events;
    }
    if (events.length > 300) {throw new Error('SDK fixture event limit');}
  }
}

async function containsSession(directory: string, nativeSession: string, depth = 0): Promise<boolean> {
  if (depth > 5) { return false; }
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isFile() && entry.name === `${nativeSession}.jsonl`) { return true; }
    if (entry.isDirectory() && await containsSession(join(directory, entry.name), nativeSession, depth + 1)) { return true; }
  }
  return false;
}

async function permission(iterator: AsyncIterator<Event>): Promise<{ ref: string; events: Event[] }> {
  const events: Event[] = [];
  for (let count = 0; count < 100; count += 1) {
    const next = await deadline(iterator.next());
    assert.equal(next.done, false);
    assert.ok(next.value);
    events.push(next.value);
    if (next.value.kind === 'interaction') {
      assert.equal(next.value.request.kind, 'permission');
      return { ref: next.value.interactionRef, events };
    }
  }
  throw new Error('real canUseTool callback did not reach the interaction API');
}

test('official SDK process: isolated multi-turn/MCP, queued permission reply, interrupt and explicit resume', { timeout: 120_000, skip: process.platform === 'win32' }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'TEST-interactive-sdk-process-'));
  const workspace = join(root, 'workspace'); const home = join(root, 'home'); const configDir = join(root, 'config');
  await Promise.all([workspace, home, configDir].map((path) => mkdir(path, { mode: 0o700 })));
  const afterToolReply = Promise.withResolvers<void>();
  const finishPermissionTurn = Promise.withResolvers<void>();
  const model = await startLocalModelFixture(async (request) => {
    if (request.marker === 'B_PERMISSION' && request.hasToolResult) {
      afterToolReply.resolve();
      await finishPermissionTurn.promise;
    }
  });
  const mcpSource = fileURLToPath(new URL('../harness/local-anthropic-fixture.ts', import.meta.url));
  const owners = [custody(join(root, 'a.pid')), custody(join(root, 'b.pid'))];
  const readiness: unknown[] = [];
  const sessions: Session[] = [];
  const configs: ClaudeConfig[] = [];
  let failure: unknown;
  const cleanupFailures: unknown[] = [];
  const environment = {
    HOME: home, CLAUDE_CONFIG_DIR: configDir, TMPDIR: root,
    PATH: `${dirname(process.execPath)}:/usr/bin:/bin`,
    ANTHROPIC_API_KEY: 'TEST-LOCALHOST-ONLY-NOT-A-REAL-KEY', ANTHROPIC_BASE_URL: model.url,
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
    DISABLE_AUTOUPDATER: '1', DISABLE_ERROR_REPORTING: '1', DISABLE_TELEMETRY: '1',
    NO_COLOR: '1', TERM: 'dumb',
  };
  try {
    for (const [index, owner] of owners.entries()) {
      assert.ok(owner);
      const tag = index === 0 ? 'a' : 'b';
      const config: ClaudeConfig = {
        sessionRef: `session-${tag}`, trustedBinding: `member-${tag}`, cwd: workspace,
        model: 'claude-sonnet-4-6', accountBinding: 'localhost-test-only', configRevision: 'fixture-1',
        environment, nativeTools: [], autoAllowedTools: index === 0 ? ['mcp__fixture__ping'] : [],
        mcpServers: { fixture: { type: 'stdio', command: process.execPath, args: [mcpSource, '--mcp', join(root, `${tag}.pid`), join(root, `${tag}.calls`)], env: { HOME: home, PATH: environment.PATH } } },
        requiredTools: { fixture: ['ping'] }, probe: async () => true,
        limits: { queuedInputs: 2, inputBytes: 4096, outputBytes: 1_000_000, outputEvents: 300, pendingInteractions: 2, timeoutMs: 20_000 },
        custody: owner.port, sessionExists: (nativeSession) => containsSession(configDir, nativeSession),
      };
      configs.push(config);
      const opened = await deadline(openClaudeSession(config, undefined, {
        query: (args) => {
          const handle = query(args);
          return {
            [Symbol.asyncIterator]: () => handle[Symbol.asyncIterator](),
            interrupt: () => handle.interrupt(), close: () => handle.close(),
            mcpServerStatus: async () => {
              const statuses = await handle.mcpServerStatus();
              readiness.push(statuses.map((status) => ({ name: status.name, status: status.status, tools: status.tools?.map((tool) => tool.name) })));
              return statuses;
            },
          };
        },
        sessionExists: config.sessionExists,
      }), 35_000);
      assert.equal(opened.ok, true, `open ${tag}: ${JSON.stringify(opened)} readiness=${JSON.stringify(readiness)} ${owner.diagnostics()}`);
      if (opened.ok) {sessions.push(opened.value);}
    }
    const a = sessions[0]; const b = sessions[1];
    assert.ok(a); assert.ok(b);
    const aEvents = a.observe()[Symbol.asyncIterator](); const bEvents = b.observe()[Symbol.asyncIterator]();
    const first = await turn(a, aEvents, 'A_ONE', 'a-1');
    const second = await turn(a, aEvents, 'A_TWO', 'a-2');
    const other = await turn(b, bEvents, 'B_ONE', 'b-1');
    assert.ok(first.some((event) => event.kind === 'tool' && event.name.endsWith('__ping')));
    assert.ok(first.some((event) => event.kind === 'tool-result'));
    for (const [events, marker, operation] of [[first, 'A_ONE', 'a-1'], [second, 'A_TWO', 'a-2'], [other, 'B_ONE', 'b-1']] as const) {
      assert.ok(events.some((event) => event.kind === 'text' && event.text === `FIXTURE_DONE_${marker}` && event.operationRef === operation));
    }
    assert.ok(model.requests.some((request) => request.marker === 'A_TWO' && request.hasPriorTurn));
    assert.ok(model.requests.some((request) => request.marker === 'B_ONE' && !request.hasPriorTurn));

    // While the active tool awaits authority, queue the next prompt and reply via
    // interaction API. A prompt queue cannot block the callback that releases it.
    const permissionSend = await deadline(b.submit({ inputId: 'input-b-permission', operationRef: 'b-permission', content: 'SDK_FIXTURE_B_PERMISSION' }));
    assert.equal(permissionSend.ok, true);
    const pending = await permission(bEvents);
    let queuedSettled = false;
    const queued = b.submit({ inputId: 'input-b-after', operationRef: 'b-after', content: 'SDK_FIXTURE_B_AFTER_PERMISSION' })
      .then((receipt) => { queuedSettled = true; return receipt; });
    assert.equal(model.requests.some((request) => request.marker === 'B_AFTER_PERMISSION'), false);
    assert.equal((await b.respondToInteraction(pending.ref, { kind: 'permission', decision: 'allow' })).ok, true);
    // The real MCP reply has reached the SDK's next model request. Holding that
    // final response keeps this distinct from the earlier permission wait.
    await deadline(afterToolReply.promise);
    t.diagnostic(JSON.stringify({ stage: 'after-tool-reply', queuedSettled,
      requests: model.requests.filter((request) => request.marker.startsWith('B_')) }));
    assert.equal(queuedSettled, false, 'tool reply alone cannot release the next input');
    assert.equal(model.requests.some((request) => request.marker === 'B_AFTER_PERMISSION'), false,
      'the next input cannot reach the model before the active technical terminal');
    finishPermissionTurn.resolve();
    const approved = [...pending.events, ...await collectTurn(bEvents, 'b-permission')];
    assert.ok(approved.some((event) => event.kind === 'text' && event.text === 'FIXTURE_DONE_B_PERMISSION'
      && event.operationRef === 'b-permission' && event.inputId === 'input-b-permission'));
    assert.equal((await deadline(queued)).ok, true);
    const afterPermission = await collectTurn(bEvents, 'b-after');
    assert.equal(model.requests.filter((request) => request.marker === 'B_AFTER_PERMISSION').length, 1,
      'the next input reaches the native model exactly once');
    assert.ok(afterPermission.some((event) => event.kind === 'text' && event.text === 'FIXTURE_DONE_B_AFTER_PERMISSION'
      && event.operationRef === 'b-after' && event.inputId === 'input-b-after'));
    t.diagnostic(JSON.stringify({ stage: 'permission-terminal-and-next-input', events: [...approved, ...afterPermission],
      requests: model.requests.filter((request) => request.marker === 'B_AFTER_PERMISSION') }));
    assert.equal((await b.respondToInteraction(pending.ref, { kind: 'permission', decision: 'allow' })).ok, false, 'late duplicate reply cannot grant again');

    const cpA = a.checkpoint(); const cpB = b.checkpoint();
    assert.equal(cpA.ok, true); assert.equal(cpB.ok, true);
    if (cpA.ok && cpB.ok) {assert.notDeepEqual(cpA.value, cpB.value);}
    assert.equal((await readFile(join(root, 'a.calls'), 'utf8')).trim().split('\n').length, 1);
    const beforeCancelCalls = await readFile(join(root, 'b.calls'), 'utf8');
    assert.equal((await deadline(b.submit({ inputId: 'input-b-cancel', operationRef: 'b-cancel', content: 'SDK_FIXTURE_B_CANCEL' }))).ok, true);
    const cancelledPermission = await permission(bEvents);
    assert.equal((await deadline(b.interrupt('b-cancel'))).ok, true);
    assert.equal((await b.respondToInteraction(cancelledPermission.ref, { kind: 'permission', decision: 'allow' })).ok, false);
    assert.equal((await b.close()).cleanup, 'confirmed');
    assert.equal(await readFile(join(root, 'b.calls'), 'utf8'), beforeCancelCalls, 'interrupted pending tool never received a grant');
    const receipts = await Promise.all(sessions.map((session) => session.close()));
    assert.deepEqual(receipts.map((receipt) => receipt.cleanup), ['confirmed', 'confirmed']);
    const configA = configs[0];
    assert.ok(configA); assert.ok(cpA.ok);
    // The same test config/cwd contains A and B histories. Explicit checkpoint
    // must recover A; choosing the latest conversation would recover B instead.
    const restored = await deadline(openClaudeSession(configA, cpA.value), 35_000);
    assert.equal(restored.ok, true, `explicit restore: ${JSON.stringify(restored)}`);
    if (restored.ok) {
      sessions.push(restored.value);
      const restoredEvents = restored.value.observe()[Symbol.asyncIterator]();
      const resumed = await turn(restored.value, restoredEvents, 'A_THREE', 'a-3');
      assert.ok(resumed.some((event) => event.kind === 'text' && event.text === 'FIXTURE_DONE_A_THREE'));
      assert.ok(model.requests.some((request) => request.marker === 'A_THREE' && request.hasPriorTurn));
      assert.deepEqual(restored.value.checkpoint(), cpA);
      assert.equal((await restored.value.close()).cleanup, 'confirmed');
    }
  } catch (error) {
    // Only isolated fixture data; no inherited credentials or user project content.
    failure = new Error(`${error instanceof Error ? error.message : 'SDK fixture failed'}; subprocess: ${owners.map((owner) => owner.diagnostics()).join('\n')}`, { cause: error });
  } finally {
    finishPermissionTurn.resolve();
    const closures = await Promise.allSettled(sessions.map((session) => session.close()));
    const cleanups = await Promise.allSettled(owners.map((owner) => owner.forceCleanup()));
    const endpoint = await Promise.allSettled([model.close()]);
    for (const result of [...closures, ...cleanups, ...endpoint]) {
      if (result.status === 'rejected') { cleanupFailures.push(result.reason); }
    }
    if (!cleanupFailures.length) { await rm(root, { recursive: true, force: true }); }
    t.diagnostic(JSON.stringify({ stage: 'cleanup', sessions: closures, custody: cleanups,
      model: endpoint, fixtureRemoved: cleanupFailures.length === 0 }));
  }
  if (cleanupFailures.length) { throw new AggregateError([...(failure === undefined ? [] : [failure]), ...cleanupFailures], `fixture cleanup failed; retained ${root}`); }
  if (failure !== undefined) { throw failure; }
});

test('public Host: native tool reply and buffered terminal cannot dispatch the next input before ordered output commit',
  { timeout: 90_000, skip: process.platform === 'win32' }, async (t) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'TEST-interactive-sdk-host-')));
  const workspace = join(root, 'workspace'); const home = join(root, 'home'); const configDir = join(root, 'config');
  const privateRoot = join(root, 'host');
  await Promise.all([workspace, home, configDir, privateRoot].map((path) => mkdir(path, { mode: 0o700 })));
  const afterToolReply = Promise.withResolvers<void>(); const finishTurn = Promise.withResolvers<void>();
  const nativeTerminal = Promise.withResolvers<void>(); const nextNativeTerminal = Promise.withResolvers<void>();
  const terminalCommit = Promise.withResolvers<void>();
  const allowCommit = Promise.withResolvers<void>();
  const model = await startLocalModelFixture(async (request) => {
    if (request.marker === 'A_ONE' && request.hasToolResult) {
      afterToolReply.resolve(); await finishTurn.promise;
    }
  });
  const owned: { child: ChildProcessWithoutNullStreams; closed: Promise<void> }[] = [];
  const owner = custody(join(root, 'host.pid'), child => {
    const closed = Promise.withResolvers<void>(); child.once('close', () => closed.resolve());
    owned.push({ child, closed: closed.promise });
  });
  const closureFacts = () => owned.map(({ child }) => ({ pid: child.pid, exitCode: child.exitCode,
    signalCode: child.signalCode, stdoutEnded: child.stdout.readableEnded, stdoutClosed: child.stdout.closed,
    stderrEnded: child.stderr.readableEnded, stderrClosed: child.stderr.closed }));
  const ref = { tenantId: 'TEST-tenant', projectId: 'TEST-project', sessionId: 'TEST-host-session', generation: 1 };
  const nativeInputs: { uuid: string | undefined; content: unknown }[] = [];
  const nativeResults: { sessionId: string; subtype: string }[] = [];
  const toolBindings: { sessionRef: string; inputId: string; operationRef: string; nativeToolUseId: string }[] = [];
  type State = NonNullable<Awaited<ReturnType<InteractiveSessionHostOptions['store']['read']>>>;
  let state: State | undefined; let held: State | undefined; let operation = 0; let aOperation: string | undefined;
  const store: InteractiveSessionHostOptions['store'] = {
    create: async record => { if (state) {return 'conflict';} state = structuredClone(record); return 'written'; },
    read: async key => state && key.tenantId === ref.tenantId && key.projectId === ref.projectId
      && key.sessionId === ref.sessionId ? structuredClone(state) : undefined,
    compareAndSwap: async (before, next) => {
      if (next.events.length === before.events.length + 1 && next.events.at(-1)?.kind === 'result'
        && next.events.at(-1)?.operationId === aOperation) {
        held = structuredClone(next); terminalCommit.resolve(); await allowCommit.promise;
      }
      if (!state || state.revision !== before.revision || state.generation !== before.generation) {return 'conflict';}
      state = structuredClone(next); return 'written';
    },
  };
  const config: ClaudeConfig = {
    sessionRef: ref.sessionId, trustedBinding: 'TEST-host-member', cwd: workspace,
    model: 'claude-sonnet-4-6', accountBinding: 'localhost-test-only', configRevision: 'fixture-1',
    environment: { HOME: home, CLAUDE_CONFIG_DIR: configDir, TMPDIR: root, PATH: dirname(process.execPath) + ':/usr/bin:/bin',
      ANTHROPIC_API_KEY: 'TEST-LOCALHOST-ONLY-NOT-A-REAL-KEY', ANTHROPIC_BASE_URL: model.url,
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1', DISABLE_AUTOUPDATER: '1',
      DISABLE_ERROR_REPORTING: '1', DISABLE_TELEMETRY: '1', NO_COLOR: '1', TERM: 'dumb' },
    nativeTools: [], autoAllowedTools: [],
    mcpServers: { fixture: { type: 'stdio', command: process.execPath,
      args: [fileURLToPath(new URL('../harness/local-anthropic-fixture.ts', import.meta.url)), '--mcp', join(root, 'host.pid'), join(root, 'host.calls')],
      env: { HOME: home, PATH: dirname(process.execPath) + ':/usr/bin:/bin' } } },
    requiredTools: { fixture: ['ping'] }, probe: async () => true,
    limits: { queuedInputs: 2, inputBytes: 4096, outputBytes: 1_000_000, outputEvents: 300, pendingInteractions: 2, timeoutMs: 20_000 },
    custody: owner.port, sessionExists: nativeSession => containsSession(configDir, nativeSession),
    toolBinding: { matchedToolNames: ['mcp__fixture__ping'], prepare: async request => {
      assert.equal(request.sessionRef, ref.sessionId); assert.equal(request.operationRef, aOperation);
      assert.equal(request.inputId, 'TEST-input-A'); assert.equal(request.toolName, 'mcp__fixture__ping');
      assert.equal(request.signal.aborted, false); assert.match(request.nativeToolUseId, /^tool_fixture_/);
      toolBindings.push({ sessionRef: request.sessionRef, inputId: request.inputId,
        operationRef: request.operationRef, nativeToolUseId: request.nativeToolUseId });
      return { updatedInput: { marker: 'BOUND_A_ONE' } };
    } },
  };
  const provider = createClaudeDriverFactory({
    resolveConfiguration: async request => {
      assert.deepEqual(request, { ...ref, configRevision: 'fixture-1', requiredCapabilities: ['TEST-mcp'] }); return config;
    },
    readCheckpoint: async () => { throw new Error('TEST did not request restore'); }, capabilities: ['TEST-mcp'],
  }, { sessionExists: config.sessionExists, query: args => {
    async function* inputs() {
      for await (const input of args.prompt) {nativeInputs.push({ uuid: input.uuid, content: input.message.content }); yield input;}
    }
    const handle = query({ ...args, prompt: inputs() });
    return {
      [Symbol.asyncIterator]: async function* () {
        for await (const message of handle) {
          yield message;
          // Resuming after yield means the actual driver consumed this frame,
          // normalized its preceding output and emitted its terminal into the feed.
          if (message.type === 'result') {
            nativeResults.push({ sessionId: message.session_id, subtype: message.subtype }); nativeTerminal.resolve();
            if (nativeResults.length === 2) {nextNativeTerminal.resolve();}
          }
        }
      },
      interrupt: () => handle.interrupt(), close: () => handle.close(), mcpServerStatus: () => handle.mcpServerStatus(),
    };
  } });
  const cleanupReceipts: { outputDrained: boolean; resourcesStopped: boolean }[] = [];
  const options: InteractiveSessionHostOptions = {
    privateRoot, store, provider, authority: { authorize: async () => true },
    context: { scope: ref, clock: { now: () => Date.now() }, newOperationId: () => 'TEST-host-operation-' + ++operation,
      limits: { queuedInputs: 2, inputBytes: 4096, events: 300, eventBytes: 1_000_000, interactions: 2, commands: 32 },
      interactionTimeoutMs: 20_000, withinDeadline: (_phase, work) => deadline(work()) },
    custody: { close: async session => {
      assert.deepEqual(session, ref);
      const resourcesStopped = await owner.port.confirmStopped();
      await deadline(Promise.all(owned.map(item => item.closed)), 5_000);
      const outputDrained = owned.length > 0 && closureFacts().every(fact =>
        fact.stdoutEnded && fact.stdoutClosed && fact.stderrEnded && fact.stderrClosed);
      const receipt = { outputDrained, resourcesStopped }; cleanupReceipts.push(receipt); return receipt;
    } },
  };
  let host: Awaited<ReturnType<typeof createInteractiveSessionHost>> | undefined;
  let replacement: Awaited<ReturnType<typeof createInteractiveSessionHost>> | undefined;
  let pumping: Promise<void> | undefined; let failure: unknown; const cleanupFailures: unknown[] = [];
  try {
    host = await createInteractiveSessionHost(options); const api = host.bindAccess(ref);
    const read = async () => {const view = await api.read(ref); assert.ok(view); return view;};
    const pumpUntil = async (done: (view: Awaited<ReturnType<typeof read>>) => boolean) => {
      for (let count = 0; count < 300; count += 1) {
        if (done(await read())) {return;}
        assert.equal((await deadline(host!.control.pumpOutput(ref))).status, 'accepted');
      }
      throw new Error('TEST Host output limit before selected terminal');
    };
    assert.equal((await deadline(api.open(ref, 'TEST-open', 'fixture-1', ['TEST-mcp']), 35_000)).status, 'accepted');
    const a = await api.submit(ref, { commandId: 'TEST-command-A', inputId: 'TEST-input-A', content: 'SDK_FIXTURE_A_ONE' });
    const b = await api.submit(ref, { commandId: 'TEST-command-B', inputId: 'TEST-input-B', content: 'SDK_FIXTURE_B_AFTER_PERMISSION' });
    assert.equal(a.status, 'accepted'); assert.equal(b.status, 'accepted'); assert.ok(a.receipt); assert.ok(b.receipt);
    aOperation = a.receipt.operationId; assert.notEqual(aOperation, b.receipt.operationId);
    assert.equal((await deadline(host.control.dispatch(ref))).status, 'accepted');
    await pumpUntil(view => view.events.some(event => event.kind === 'interaction' && event.operationId === aOperation));
    const interaction = (await read()).events.find(event => event.kind === 'interaction' && event.operationId === aOperation)!;
    assert.ok(interaction.data && typeof interaction.data === 'object' && !Array.isArray(interaction.data)
      && 'interactionId' in interaction.data && typeof interaction.data.interactionId === 'string');
    const interactionId = interaction.data.interactionId;
    assert.equal((await host.control.dispatch(ref)).status, 'unavailable');
    assert.equal((await api.reply(ref, 'TEST-reply', interactionId, { kind: 'permission', decision: 'allow' })).status, 'accepted');
    await deadline(afterToolReply.promise);
    await pumpUntil(view => view.events.some(event => event.kind === 'tool-result' && event.operationId === aOperation));
    assert.deepEqual((await readFile(join(root, 'host.calls'), 'utf8')).trim().split('\n').map(line => JSON.parse(line)),
      [{ name: 'ping', marker: 'BOUND_A_ONE' }]);
    assert.equal(toolBindings.length, 1);
    assert.equal((await host.control.dispatch(ref)).status, 'unavailable');
    assert.equal(model.requests.filter(request => request.marker === 'B_AFTER_PERMISSION').length, 0);

    finishTurn.resolve(); await deadline(nativeTerminal.promise);
    const buffered = await read();
    assert.deepEqual(buffered.inputs.map(input => input.status), ['client_consumed', 'admitted']);
    assert.equal(buffered.events.some(event => event.kind === 'result'), false);
    assert.equal((await host.control.dispatch(ref)).status, 'unavailable');
    assert.equal(nativeInputs.length, 1); assert.equal(nativeResults.length, 1);
    assert.equal(model.requests.filter(request => request.marker === 'B_AFTER_PERMISSION').length, 0);
    t.diagnostic(JSON.stringify({ stage: 'host-native-terminal-buffered', nativeResults, nativeInputs,
      inputs: buffered.inputs, events: buffered.events }));

    pumping = pumpUntil(view => view.inputs[0]?.status === 'succeeded');
    await deadline(Promise.race([terminalCommit.promise, pumping.then(() => {
      throw new Error('TEST output pump returned before held terminal commit');
    })]));
    const beforeCommit = await read(); assert.ok(held);
    assert.deepEqual(beforeCommit.inputs.map(input => input.status), ['client_consumed', 'admitted']);
    assert.deepEqual(held.events.slice(0, -1), beforeCommit.events);
    assert.deepEqual(held.events.at(-1), { sequence: beforeCommit.events.length + 1, generation: ref.generation,
      operationId: aOperation, inputId: 'TEST-input-A', kind: 'result', data: { outcome: 'succeeded' } });
    assert.ok(beforeCommit.events.some(event => event.kind === 'text' && event.operationId === aOperation
      && event.inputId === 'TEST-input-A' && JSON.stringify(event.data).includes('FIXTURE_DONE_A_ONE')));
    assert.equal((await host.control.dispatch(ref)).status, 'unavailable');
    assert.equal(nativeInputs.length, 1);
    assert.equal(model.requests.filter(request => request.marker === 'B_AFTER_PERMISSION').length, 0);
    t.diagnostic(JSON.stringify({ stage: 'host-original-terminal-commit-held', persisted: beforeCommit,
      proposedTerminal: held.events.at(-1), toolBindings }));
    allowCommit.resolve(); await pumping;

    // Drain here is the ordered provider-output prefix persisted through result.
    // The same live session continues; process/stream EOF is only final cleanup.
    const dispatches = await Promise.all([host.control.dispatch(ref), host.control.dispatch(ref)]);
    assert.deepEqual(dispatches.map(reply => reply.status).sort(), ['accepted', 'unavailable']);
    await pumpUntil(view => view.inputs[1]?.status === 'succeeded');
    await deadline(nextNativeTerminal.promise);
    const complete = await read();
    assert.deepEqual(complete.inputs.map(input => [input.inputId, input.operationId, input.status]),
      [['TEST-input-A', aOperation, 'succeeded'], ['TEST-input-B', b.receipt.operationId, 'succeeded']]);
    assert.deepEqual(complete.events.map(event => event.sequence), complete.events.map((_event, index) => index + 1));
    assert.deepEqual(complete.events.filter(event => event.kind === 'result').map(event => [event.operationId, event.inputId]),
      [[aOperation, 'TEST-input-A'], [b.receipt.operationId, 'TEST-input-B']]);
    assert.ok(complete.events.some(event => event.kind === 'text' && event.operationId === b.receipt!.operationId
      && event.inputId === 'TEST-input-B' && JSON.stringify(event.data).includes('FIXTURE_DONE_B_AFTER_PERMISSION')));
    assert.equal(nativeInputs.length, 2); assert.notEqual(nativeInputs[0]!.uuid, nativeInputs[1]!.uuid);
    assert.equal(nativeResults.length, 2); assert.equal(new Set(nativeResults.map(result => result.sessionId)).size, 1);
    assert.deepEqual(nativeResults.map(result => result.subtype), ['success', 'success']);
    assert.deepEqual(nativeInputs.map(input => input.content), ['SDK_FIXTURE_A_ONE', 'SDK_FIXTURE_B_AFTER_PERMISSION']);
    assert.equal(model.requests.filter(request => request.marker === 'B_AFTER_PERMISSION').length, 1);
    assert.equal(model.requests.find(request => request.marker === 'B_AFTER_PERMISSION')!.hasPriorTurn, true);
    assert.equal((await api.reply(ref, 'TEST-late-reply', interactionId, { kind: 'permission', decision: 'allow' })).status, 'stale');
    assert.equal(toolBindings.length, 1);
    t.diagnostic(JSON.stringify({ stage: 'host-terminal-committed-next-input', complete, nativeInputs, nativeResults,
      requests: model.requests, toolBindings }));
    await deadline(host.dispose());
    assert.equal((await read()).status, 'closed');
    assert.deepEqual(cleanupReceipts, [{ outputDrained: true, resourcesStopped: true }]);
    replacement = await createInteractiveSessionHost(options); await deadline(replacement.dispose());
  } catch (error) {
    failure = new Error((error instanceof Error ? error.message : 'SDK Host fixture failed') + '; subprocess: ' + owner.diagnostics(), { cause: error });
  } finally {
    finishTurn.resolve(); allowCommit.resolve();
    if (pumping) {await Promise.allSettled([pumping]);}
    const closure = await Promise.allSettled([
      ...(host ? [deadline(host.dispose())] : []), ...(replacement ? [deadline(replacement.dispose())] : []),
    ]);
    const cleanups = await Promise.allSettled([owner.forceCleanup()]);
    const endpoint = await Promise.allSettled([model.close()]);
    for (const result of [...closure, ...cleanups, ...endpoint]) {
      if (result.status === 'rejected') {cleanupFailures.push(result.reason);}
    }
    if (!cleanupFailures.length) {await rm(root, { recursive: true, force: true });}
    t.diagnostic(JSON.stringify({ stage: 'host-cleanup', closure, cleanups, endpoint, cleanupReceipts,
      ownedProcesses: closureFacts(), fixtureRemoved: cleanupFailures.length === 0 }));
  }
  if (cleanupFailures.length) {throw new AggregateError([...(failure === undefined ? [] : [failure]), ...cleanupFailures],
    'SDK Host fixture cleanup failed; retained ' + root);}
  if (failure !== undefined) {throw failure;}
});
