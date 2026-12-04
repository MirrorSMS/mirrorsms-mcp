import { test } from 'node:test';
import assert from 'node:assert/strict';
import { main } from '../src/cli.js';
import { fakeApi, msg } from './helpers.js';

async function run(argv, env = {}) {
  const out = []; const err = [];
  const code = await main(argv, { out: s => out.push(s), err: s => err.push(s), env });
  return { code, out: out.join('\n'), err: err.join('\n') };
}

test('--help and --version', async () => {
  const h = await run(['--help']);
  assert.equal(h.code, 0);
  for (const c of ['code', 'list', 'wait', 'devices', 'mcp', 'MIRRORSMS_API_KEY']) assert.match(h.out, new RegExp(c));
  assert.equal((await run(['-v'])).out, '1.0.0');
  assert.equal((await run([])).code, 2);
});

test('code prints only the code; exit 1 when none', async () => {
  let found = true;
  const api = await fakeApi({ '/api/v1/messages/latest-code': () => [200, { found, message: found ? msg(3, '482913') : null, latest_message_id: 3 }] });
  try {
    const env = { MIRRORSMS_API_KEY: 'sfk_test', MIRRORSMS_BASE_URL: api.baseUrl };
    assert.deepEqual(await run(['code', '--sender', 'Acme', '--within', '5'], env), { code: 0, out: '482913', err: '' });
    assert.deepEqual(api.calls[0].query, { within_minutes: '5', sender: 'Acme' });
    found = false;
    const r = await run(['code'], env);
    assert.equal(r.code, 1);
    assert.match(r.err, /--wait/);
    const j = await run(['code', '--json'], env);
    assert.equal(JSON.parse(j.out).found, false);
  } finally { await api.close(); }
});

test('code --wait waits for a new code', async () => {
  const api = await fakeApi({
    '/api/v1/messages/latest-code': () => [200, { found: false, message: null, latest_message_id: 9 }],
    '/api/v1/messages/wait': () => [200, { found: true, message: msg(10, '909090'), latest_message_id: 10 }],
  });
  try {
    const r = await run(['code', '--wait', '--timeout', '5', '--api-key', 'sfk_test', '--base-url', api.baseUrl]);
    assert.equal(r.code, 0);
    assert.equal(r.out, '909090');
    assert.equal(api.calls[1].query.after_id, '9');
  } finally { await api.close(); }
});

test('list, wait, devices', async () => {
  const api = await fakeApi({
    '/api/v1/messages': () => [200, { messages: [msg(2, '1234'), msg(1, null)], latest_message_id: 2 }],
    '/api/v1/messages/wait': () => [200, { found: true, message: msg(3, '5678'), latest_message_id: 3 }],
    '/api/v1/devices': () => [200, { devices: [{ id: 1, name: 'Pixel', platform: 'android', message_count: 2, last_seen_at: null }] }],
  });
  try {
    const env = { MIRRORSMS_API_KEY: 'sfk_test', MIRRORSMS_BASE_URL: api.baseUrl };
    const l = await run(['list', '--limit', '2', '--contains', 'code'], env);
    assert.equal(l.code, 0);
    assert.match(l.out, /#2 .*code 1234/);
    assert.deepEqual(api.calls[0].query, { limit: '2', contains: 'code' });
    const w = await run(['wait', '--timeout', '3', '--only-code'], env);
    assert.equal(w.out, '5678');
    assert.deepEqual(api.calls[1].query, { timeout: '3', only_with_code: 'true' });
    assert.match((await run(['devices'], env)).out, /Pixel +\(android\)/);
    assert.equal(JSON.parse((await run(['devices', '--json'], env)).out).devices.length, 1);
  } finally { await api.close(); }
});

test('friendly errors', async () => {
  const api = await fakeApi({});
  try {
    const bad = await run(['devices'], { MIRRORSMS_API_KEY: 'sfk_wrong', MIRRORSMS_BASE_URL: api.baseUrl });
    assert.equal(bad.code, 2);
    assert.match(bad.err, /https:\/\/mirrorsms\.com\/app#\/api/);
  } finally { await api.close(); }
  const none = await run(['code'], {});
  assert.equal(none.code, 2);
  assert.match(none.err, /MIRRORSMS_API_KEY/);
  assert.equal((await run(['list', '--limit', '500'], { MIRRORSMS_API_KEY: 'k' })).code, 2);
  assert.equal((await run(['frobnicate'], { MIRRORSMS_API_KEY: 'k' })).code, 2);
  assert.equal((await run(['list', '--nope'], { MIRRORSMS_API_KEY: 'k' })).code, 2);
});
