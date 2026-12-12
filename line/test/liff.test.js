import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

Object.assign(process.env, { REPORT_TOKEN_SECRET: 'r', LINE_LOGIN_CHANNEL_ID: '2000000001' });
const { POST: session } = await import('../api/session.js');
const { GET: config } = await import('../api/config.js');
const { verifyIdToken } = await import('../lib/liff.js');
const { readReportToken } = await import('../lib/line.js');

const USER = 'U' + 'a'.repeat(32);
let calls;
let verify; // what LINE's verify endpoint answers: [status, body]
beforeEach(() => {
  calls = [];
  verify = [200, { iss: 'https://access.line.me', sub: USER, aud: '2000000001', exp: 9e9 }];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init, form: new URLSearchParams(init.body) });
    return new Response(JSON.stringify(verify[1]), { status: verify[0] });
  };
});
const post = (body) => session(new Request('https://x/api/session', { method: 'POST', body: JSON.stringify(body) }));

test('session: valid LINE ID token gives a report token for that user', async () => {
  const r = await post({ id_token: 'idtok' });
  assert.equal(r.status, 200);
  const { t } = await r.json();
  assert.equal(readReportToken(t, 'r'), USER);
  assert.ok(!t.includes(USER), 'the user id never reaches the page');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.line.me/oauth2/v2.1/verify');
  assert.equal(calls[0].form.get('id_token'), 'idtok');
  assert.equal(calls[0].form.get('client_id'), '2000000001');
});

test('session: token LINE rejects is 401, no report token', async () => {
  verify = [400, { error: 'invalid_request', error_description: 'IdToken expired.' }];
  const r = await post({ id_token: 'old' });
  assert.equal(r.status, 401);
  assert.equal((await r.json()).t, undefined);
});

test('session: token for another channel is refused even if LINE answers 200', async () => {
  verify = [200, { sub: USER, aud: '1999999999' }];
  assert.equal((await post({ id_token: 'x' })).status, 401);
});

test('session: missing or junk id_token never calls LINE', async () => {
  assert.equal((await post({})).status, 401);
  assert.equal((await post({ id_token: 42 })).status, 401);
  assert.equal((await post({ id_token: 'x'.repeat(5000) })).status, 401);
  assert.equal(calls.length, 0);
  const bad = await session(new Request('https://x', { method: 'POST', body: 'not json' }));
  assert.equal(bad.status, 400);
});

test('session: without LINE_LOGIN_CHANNEL_ID it is 503, not a crash', async () => {
  const saved = process.env.LINE_LOGIN_CHANNEL_ID;
  delete process.env.LINE_LOGIN_CHANNEL_ID;
  try {
    assert.equal((await post({ id_token: 'idtok' })).status, 503);
    assert.equal(calls.length, 0);
  } finally {
    process.env.LINE_LOGIN_CHANNEL_ID = saved;
  }
});

test('verifyIdToken: odd sub or LINE unreachable gives null', async () => {
  verify = [200, { sub: 'not-a-user', aud: '2000000001' }];
  assert.equal(await verifyIdToken('x', '2000000001'), null);
  globalThis.fetch = async () => { throw new Error('ECONNRESET'); };
  assert.equal(await verifyIdToken('x', '2000000001'), null);
});

test('config: exposes the LIFF id', async () => {
  process.env.LIFF_ID = '2000000001-AbCdEfGh';
  assert.equal((await config().json()).liffId, '2000000001-AbCdEfGh');
});
