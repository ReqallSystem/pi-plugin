import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { SessionManager } from '@mariozechner/pi-coding-agent';
import { FAKE_URL, fakeReqall, saved } from './fake-reqall.mjs';

const { loadExtensions } = await import(new URL('./core/extensions/loader.js', import.meta.resolve('@mariozechner/pi-coding-agent')));
const source = resolve(process.env.REQALL_TEST_PACKAGE || '.');

/** The real Pi loader and session manager, with a fake Reqall behind fetch. */
async function fixture(run, { env = {}, reqall = {} } = {}) {
  const cwd = mkdtempSync(resolve('.session-test-'));
  const before = { ...process.env }, { fetch } = globalThis;
  const fake = fakeReqall(reqall);
  try {
    for (const key of Object.keys(process.env)) if (key.startsWith('REQALL_')) delete process.env[key];
    Object.assign(process.env, { REQALL_API_KEY: 'rq_test', REQALL_URL: FAKE_URL, REQALL_PROJECT_NAME: 'acme/widgets', ...env });
    globalThis.fetch = fake.fetch;
    const load = async (manager = SessionManager.create(cwd, join(cwd, 'sessions'))) => {
      const sent = [], shown = [];
      const loaded = await loadExtensions([join(source, 'extensions/reqall.ts')], cwd);
      assert.deepEqual(loaded.errors, []);
      loaded.runtime.appendEntry = (type, data) => manager.appendCustomEntry(type, data);
      loaded.runtime.sendUserMessage = (text) => sent.push(text);
      loaded.runtime.sendMessage = (message) => shown.push(message.content);
      const [extension] = loaded.extensions;
      const ctx = { cwd, hasUI: false, sessionManager: manager };
      const emit = async (name, event = {}) => {
        let result;
        for (const handler of extension.handlers.get(name) || []) result = await handler({ type: name, ...event }, ctx);
        return result;
      };
      const did = async (toolName, input = {}, content = [], extra = {}) => (
        await emit('tool_result', { toolName, input, content, isError: false, ...extra }))?.content?.at(-1).text;
      const say = async (prompt) => (await emit('before_agent_start', { prompt, systemPrompt: 'base' }))?.message?.content;
      const end = async (messages = []) => { const n = sent.length; await emit('agent_end', { messages }); return sent.slice(n).join(); };
      return { manager, extension, ctx, emit, did, say, end, sent, shown };
    };
    await run({ load, fake, cwd });
  } finally {
    globalThis.fetch = fetch;
    for (const key of Object.keys(process.env)) if (!(key in before)) delete process.env[key];
    Object.assign(process.env, before);
    rmSync(cwd, { recursive: true, force: true });
  }
}

test('the first prompt gets records, unfinished work and procedures; a file its own note', async () => fixture(async ({ load }) => {
  const host = await load();
  await host.emit('session_start', { reason: 'startup' });
  assert.match(await host.say('Add CSV export to widgets'), /#7 spec\/open.*### Unfinished work.*### Procedures/s);
  assert.match(await host.did('read', { path: 'src/export.ts' }, [{ type: 'text', text: 'body' }]), /^\[reqall\] Records about src\/export\.ts/);
  assert.equal(await host.did('edit', { path: 'src/export.ts' }), undefined, 'once per file');
}));

test('a save is asked for once, only for unsaved work of a finished run', async () => fixture(async ({ load }) => {
  const host = await load();
  await host.emit('session_start', { reason: 'startup' });
  await host.say('Refactor the exporter');
  await host.did('bash', { command: 'git status' });
  await host.did('write', { path: 'x.ts' }, [], { isError: true });
  assert.equal(await host.end(), '', 'reading and a failed write are not work');
  await host.did('write', { path: 'a.ts' });
  assert.equal(await host.end([{ role: 'assistant', stopReason: 'aborted' }]), '');
  const request = await host.end();
  assert.match(request, /^\[reqall\].*a\.ts.*reqall-persist/s);
  assert.equal(await host.say(request), undefined);
  assert.equal(await host.end(), '', 'once');
  await host.did('write', { path: 'b.ts' });
  const record = { id: 9, kind: 'work', status: 'resolved', title: 'W' };
  const envelope = JSON.parse(saved(record).content[0].text.replace(/^[^{]*/, ''));
  await host.did('reqall_remember', { kind: 'work' }, [{ type: 'text', text: 'Saved.' }], { details: { structuredContent: envelope } });
  await host.say('Next');
  assert.equal(await host.end(), '', 'saved');
}));

test('REQALL_AUTO_PERSIST: off and reminder do not start a turn', async () => {
  for (const mode of ['off', 'reminder']) {
    await fixture(async ({ load }) => {
      const host = await load();
      await host.say('Refactor');
      await host.did('write', { path: 'a.ts' });
      assert.equal(await host.end(), '', mode);
    }, { env: { REQALL_AUTO_PERSIST: mode } });
  }
});

test('compaction and resume keep what the session owes; a fork starts clean', async () => fixture(async ({ load, cwd }) => {
  let host = await load();
  host.manager.appendMessage({ role: 'assistant', content: [], timestamp: 0 });
  await host.emit('session_start', { reason: 'startup' });
  await host.say('Implement the exporter');
  await host.did('write', { path: 'a.ts' });
  await host.emit('session_compact');
  assert.match(await host.did('bash', { command: 'ls' }), /Not saved yet: a\.ts/);
  assert.match(await host.say('Continue with it'), /### Procedures/);
  assert.match(await host.end(), /a\.ts/);
  await host.did('write', { path: 'b.ts' });
  await host.end();
  const file = host.manager.getSessionFile();
  assert.doesNotMatch(JSON.stringify(host.manager.getEntries()), /rq_test/);
  host = await load(SessionManager.open(file, host.manager.getSessionDir()));
  await host.emit('session_start', { reason: 'resume' });
  await host.extension.commands.get('reqall-status').handler('', host.ctx);
  assert.match(host.shown.at(-1), /Project: acme\/widgets.*b\.ts/s);
  const fork = await load(SessionManager.forkFrom(file, cwd, join(cwd, 'forks')));
  await fork.emit('session_start', { reason: 'fork' });
  await fork.extension.commands.get('reqall-status').handler('', fork.ctx);
  assert.doesNotMatch(fork.shown.at(-1), /b\.ts/);
}));

test('without a key or without Reqall the agent is told, and nothing breaks', async () => {
  await fixture(async ({ load, fake }) => {
    const host = await load();
    assert.match(await host.say('Refactor'), /Run reqall-context/);
    assert.equal(fake.calls.length, 0);
  }, { env: { REQALL_API_KEY: '' } });
  await fixture(async ({ load }) => {
    const host = await load();
    assert.match(await host.say('Refactor'), /tell the user that memory was not used/);
  }, { reqall: { fail: true } });
});

test('workflow commands name the project and an existing skill file', async () => fixture(async ({ load }) => {
  const host = await load();
  const { readFileSync } = await import('node:fs');
  for (const name of ['intend', 'persist', 'review', 'triage', 'check', 'dream', 'sleep']) {
    await host.extension.commands.get(`reqall-${name}`).handler('', host.ctx);
    const [, path] = host.sent.at(-1).match(/Read (.+SKILL\.md) and follow it for project_name="acme\/widgets"/);
    assert.match(readFileSync(path, 'utf8'), new RegExp(`name: reqall-${name}`));
  }
}));
