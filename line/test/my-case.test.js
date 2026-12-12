// Rich menu "ติดตามความช่วยเหลือ" as a LIFF link: POST /api/my-case {t} → tracking link of the latest case.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

Object.assign(process.env, { REPORT_TOKEN_SECRET: 'r', INTAKE_API_KEY: 'ik', API_URL: 'https://api.test/api' });
const { POST: myCase } = await import('../api/my-case.js');
const { makeReportToken } = await import('../lib/line.js');

const TRACK = 'https://phaima-line.vercel.app/track/?t=' + 'b'.repeat(64);
let calls;
let answer;
beforeEach(() => {
  calls = [];
  answer = { status: 200, body: { code: 'CM-001', status: 'on_scene', closed: false, track_url: TRACK } };
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(answer.body), { status: answer.status });
  };
});
const ask = (body) => myCase(new Request('https://x/api/my-case', { method: 'POST', body: JSON.stringify(body) }));

test('my-case: valid token -> tracking link of the latest case, user id only goes to our backend', async () => {
  const r = await ask({ t: makeReportToken('U' + 'a'.repeat(32), 'r') });
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.equal(d.track_url, TRACK);
  assert.equal(d.closed, false);
  assert.ok(!JSON.stringify(d).includes('U' + 'a'.repeat(32)), 'user id never reaches the page');
  assert.equal(calls[0].url, 'https://api.test/api/line/latest-case/U' + 'a'.repeat(32));
  assert.equal(calls[0].init.headers['x-intake-key'], 'ik');
});

test('my-case: bad or missing token is 401 and the backend is not asked', async () => {
  assert.equal((await ask({ t: 'forged' })).status, 401);
  assert.equal((await ask({})).status, 401);
  assert.equal(calls.length, 0);
});

test('my-case: no case (backend 404) is 404 with a Thai message', async () => {
  answer = { status: 404, body: { code: 'NOT_FOUND' } };
  const r = await ask({ t: makeReportToken('U' + 'c'.repeat(32), 'r') });
  assert.equal(r.status, 404);
  assert.match((await r.json()).error, /ยังไม่มีเรื่อง/);
});

test('my-case: a non-https link from the backend is not passed on', async () => {
  answer.body = { ...answer.body, track_url: 'javascript:alert(1)' };
  assert.equal((await ask({ t: makeReportToken('U' + 'd'.repeat(32), 'r') })).status, 404);
});

test('my-case: backend down is 502', async () => {
  answer = { status: 500, body: {} };
  assert.equal((await ask({ t: makeReportToken('U' + 'e'.repeat(32), 'r') })).status, 502);
});

test('report page: opened with my=1 asks /api/my-case and jumps to the tracking page', async () => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync(new URL('../public/report/index.html', import.meta.url), 'utf8');
  assert.match(html, /\/api\/my-case/);
  assert.match(html, /location\.replace\(d\.track_url\)/);
});
