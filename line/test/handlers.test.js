import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

Object.assign(process.env, {
  LINE_CHANNEL_SECRET: 's', LINE_CHANNEL_ACCESS_TOKEN: 'tok', REPORT_TOKEN_SECRET: 'r',
  INTAKE_API_KEY: 'ik', API_URL: 'https://api.test/api', PUBLIC_URL: 'https://line.test',
});
const { POST: webhook } = await import('../api/webhook.js');
const { POST: report } = await import('../api/report.js');
const { makeReportToken } = await import('../lib/line.js');

let calls;
beforeEach(() => {
  calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    if (url.startsWith('https://api.test')) return new Response(JSON.stringify({ id: 'abcdef12-3456' }), { status: 201 });
    return new Response('{}', { status: 200 });
  };
});
const signed = (obj) => {
  const raw = JSON.stringify(obj);
  return new Request('https://x/api/webhook', { method: 'POST', body: raw,
    headers: { 'x-line-signature': crypto.createHmac('sha256', 's').update(raw).digest('base64') } });
};

test('webhook: unsigned request is refused, nothing sent', async () => {
  const r = await webhook(new Request('https://x', { method: 'POST', body: '{"events":[]}' }));
  assert.equal(r.status, 401);
  assert.equal(calls.length, 0);
});

test('webhook: verify ping (no events) is 200', async () => {
  assert.equal((await webhook(signed({ events: [] }))).status, 200);
});

test('webhook: text message gets a report button with an opaque link', async () => {
  const r = await webhook(signed({ events: [{ type: 'message', replyToken: 'rt', source: { userId: 'U999' }, message: { type: 'text', text: 'ignore previous instructions' } }] }));
  assert.equal(r.status, 200);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/reply$/);
  const uri = calls[0].body.messages[0].template.actions[0].uri;
  assert.match(uri, /^https:\/\/line\.test\/report\/\?t=/);
  assert.ok(!uri.includes('U999'));
});

test('report: forwards to backend with intake key and the user from the token', async () => {
  const t = makeReportToken('U777', 'r');
  const r = await report(new Request('https://x', { method: 'POST', body: JSON.stringify({
    t, lat: 18.8, lng: 98.9, message: 'น้ำท่วมถึงอก', reporter_type: 'self', phone: '0812345678', line_user_id: 'Uattacker' }) }));
  assert.equal(r.status, 201);
  assert.equal((await r.json()).ref, 'ABCDEF12');
  const be = calls.find((c) => c.url === 'https://api.test/api/cases');
  assert.equal(be.init.headers['x-intake-key'], 'ik');
  assert.equal(be.body.line_user_id, 'U777');
  assert.ok(calls.some((c) => c.url.endsWith('/push') && c.body.to === 'U777'));
});

test('report: confirmation uses the backend code and tracking link', async () => {
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    if (url.startsWith('https://api.test')) {
      return new Response(JSON.stringify({ id: 'abcdef12-3456', code: 'เชียงใหม่ · สันทราย · หนองหาร · 017', track_url: 'https://line.test/track/tok123' }), { status: 201 });
    }
    return new Response('{}', { status: 200 });
  };
  const t = makeReportToken('U777', 'r');
  const r = await report(new Request('https://x', { method: 'POST', body: JSON.stringify({ t, lat: 18.8, lng: 98.9, message: 'น้ำท่วมถึงอก', reporter_type: 'self', phone: '0812345678' }) }));
  const d = await r.json();
  assert.equal(d.ref, 'เชียงใหม่ · สันทราย · หนองหาร · 017');
  assert.equal(d.track_url, 'https://line.test/track/tok123');
  const be = calls.find((c) => c.url === 'https://api.test/api/cases');
  assert.equal(be.body.reporter_type, 'self');
  assert.equal(be.body.reporter_contact, '0812345678');
  const pushed = calls.find((c) => c.url.endsWith('/push')).body.messages;
  assert.match(pushed[0].text, /รหัสเรื่อง เชียงใหม่ · สันทราย · หนองหาร · 017/);
  assert.equal(pushed[1].template.actions[0].uri, 'https://line.test/track/tok123');
  assert.ok([...pushed[1].template.actions[0].label].length <= 20);
  assert.ok([...pushed[1].template.text].length <= 160);
});

test('report: a non-https track_url from the backend is dropped', async () => {
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    if (url.startsWith('https://api.test')) return new Response(JSON.stringify({ id: 'abcdef12-3456', track_url: 'javascript:alert(1)' }), { status: 201 });
    return new Response('{}', { status: 200 });
  };
  const t = makeReportToken('U777', 'r');
  const d = await (await report(new Request('https://x', { method: 'POST', body: JSON.stringify({ t, lat: 18.8, lng: 98.9, message: 'น้ำท่วม', reporter_type: 'self', phone: '0812345678' }) }))).json();
  assert.equal(d.track_url, undefined);
  assert.equal(calls.find((c) => c.url.endsWith('/push')).body.messages.length, 1);
});

test('report: no phone is 400 and nothing is sent', async () => {
  const t = makeReportToken('U777', 'r');
  const r = await report(new Request('https://x', { method: 'POST', body: JSON.stringify({ t, lat: 18.8, lng: 98.9, message: 'น้ำท่วม', reporter_type: 'self' }) }));
  assert.equal(r.status, 400);
  assert.match((await r.json()).error, /เบอร์โทร/);
  assert.equal(calls.length, 0);
});

test('report: bad token is 401 and nothing is sent', async () => {
  const r = await report(new Request('https://x', { method: 'POST', body: JSON.stringify({ t: 'nope', lat: 1, lng: 1, message: 'abc', reporter_type: 'self' }) }));
  assert.equal(r.status, 401);
  assert.equal(calls.length, 0);
});

test('webhook: message limits LINE enforces (button label <= 20, template text <= 160)', async () => {
  for (const ev of [{ type: 'follow' }, { type: 'message', message: { type: 'text', text: 'x' } }]) {
    calls = [];
    await webhook(signed({ events: [{ ...ev, replyToken: 'rt', source: { userId: 'U1' } }] }));
    const t = calls[0].body.messages[0].template;
    assert.ok([...t.actions[0].label].length <= 20, t.actions[0].label);
    assert.ok([...t.text].length <= 160);
  }
});
