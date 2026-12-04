import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MirrorSMS, MirrorSMSError } from '../src/index.js';
import { fakeApi, msg } from './helpers.js';

test('latestCode sends auth and query params', async () => {
  const api = await fakeApi({ '/api/v1/messages/latest-code': () => [200, { found: true, message: msg(5, '482913'), latest_message_id: 5 }] });
  try {
    const c = new MirrorSMS({ apiKey: 'sfk_test', baseUrl: api.baseUrl + '/' });
    const r = await c.latestCode({ withinMinutes: 5, sender: 'Acme' });
    assert.equal(r.message.code, '482913');
    assert.equal(api.calls[0].auth, 'Bearer sfk_test');
    assert.deepEqual(api.calls[0].query, { within_minutes: '5', sender: 'Acme' });
  } finally { await api.close(); }
});

test('list, wait and devices map options to the REST parameters', async () => {
  const api = await fakeApi({
    '/api/v1/messages': () => [200, { messages: [msg(2, null)], latest_message_id: 2 }],
    '/api/v1/messages/wait': () => [200, { found: false, message: null, latest_message_id: 2 }],
    '/api/v1/devices': () => [200, { devices: [{ id: 1, name: 'P', platform: 'ios', message_count: 3 }] }],
  });
  try {
    const c = new MirrorSMS({ apiKey: 'sfk_test', baseUrl: api.baseUrl });
    assert.equal((await c.list({ limit: 3, afterId: 1, contains: 'x' })).messages.length, 1);
    await c.wait({ timeout: 1, onlyWithCode: true });
    assert.equal((await c.devices()).devices[0].name, 'P');
    assert.deepEqual(api.calls[0].query, { limit: '3', after_id: '1', contains: 'x' });
    assert.deepEqual(api.calls[1].query, { timeout: '1', only_with_code: 'true' });
  } finally { await api.close(); }
});

test('401 becomes a MirrorSMSError pointing at the API key page', async () => {
  const api = await fakeApi({});
  try {
    const c = new MirrorSMS({ apiKey: 'sfk_wrong', baseUrl: api.baseUrl });
    await assert.rejects(c.devices(), e => {
      assert.ok(e instanceof MirrorSMSError);
      assert.equal(e.status, 401);
      assert.equal(e.code, 'unauthorized');
      assert.match(e.message, /mirrorsms\.com\/app#\/api/);
      return true;
    });
  } finally { await api.close(); }
});

test('429 exposes retryAfter', async () => {
  const api = await fakeApi({ '/api/v1/messages': () => [429, { error: 'rate_limited', message: 'Slow down.' }, { 'Retry-After': '30' }] });
  try {
    const c = new MirrorSMS({ apiKey: 'sfk_test', baseUrl: api.baseUrl });
    await assert.rejects(c.list(), e => e.status === 429 && e.code === 'rate_limited' && e.retryAfter === 30);
  } finally { await api.close(); }
});

test('missing key fails without a request', async () => {
  const c = new MirrorSMS({ apiKey: '', baseUrl: 'http://127.0.0.1:9' });
  await assert.rejects(c.list(), e => e.code === 'missing_api_key');
});

test('waitForCode polls from the current newest id until a code arrives', async () => {
  let polls = 0;
  const api = await fakeApi({
    '/api/v1/messages': () => [200, { messages: [msg(7, null)], latest_message_id: 7 }],
    '/api/v1/messages/wait': () => (++polls < 2
      ? [200, { found: false, message: null, latest_message_id: 7 }]
      : [200, { found: true, message: msg(8, '111222'), latest_message_id: 8 }]),
  });
  try {
    const c = new MirrorSMS({ apiKey: 'sfk_test', baseUrl: api.baseUrl });
    const m = await c.waitForCode({ sender: 'Acme', timeout: 30 });
    assert.equal(m.code, '111222');
    const waits = api.calls.filter(x => x.path.endsWith('/wait'));
    assert.equal(waits.length, 2);
    assert.deepEqual(waits[0].query, { timeout: '30', after_id: '7', sender: 'Acme', only_with_code: 'true' });
  } finally { await api.close(); }
});

test('waitForCode reports a message hidden by the plan limit', async () => {
  const api = await fakeApi({
    '/api/v1/messages/wait': () => [200, { found: true, locked: true, message: null, quota_notice: 'hidden' }],
  });
  try {
    const c = new MirrorSMS({ apiKey: 'sfk_test', baseUrl: api.baseUrl });
    await assert.rejects(c.waitForCode({ afterId: 1, timeout: 5 }), e => e.code === 'quota_exceeded' && e.message === 'hidden');
  } finally { await api.close(); }
});
