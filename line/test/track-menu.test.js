// Rich menu "ติดตามความช่วยเหลือ": the bot answers with the tracking link of the reporter's latest case.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

Object.assign(process.env, {
  LINE_CHANNEL_SECRET: 's', LINE_CHANNEL_ACCESS_TOKEN: 'tok', REPORT_TOKEN_SECRET: 'r',
  INTAKE_API_KEY: 'ik', API_URL: 'https://api.test/api', PUBLIC_URL: 'https://line.test',
});
const { POST: webhook } = await import('../api/webhook.js');
const { menuCommand } = await import('../lib/chat.js');

let calls;
let latest; // what GET /line/latest-case answers: {status, body}
beforeEach(() => {
  calls = [];
  latest = { status: 200, body: { code: 'CM-017', status: 'accepted', closed: false, track_url: 'https://phaima-line.vercel.app/track/?t=' + 'a'.repeat(64) } };
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url, init, body: init.body ? JSON.parse(init.body) : null });
    if (url.startsWith('https://api.test/api/line/latest-case/')) return new Response(JSON.stringify(latest.body), { status: latest.status });
    return new Response('{}', { status: 200 });
  };
});
const tap = (text = 'ติดตามความช่วยเหลือ') => {
  const raw = JSON.stringify({ events: [{ type: 'message', replyToken: 'rt', source: { userId: 'U123' }, message: { type: 'text', text } }] });
  return new Request('https://x/api/webhook', { method: 'POST', body: raw,
    headers: { 'x-line-signature': crypto.createHmac('sha256', 's').update(raw).digest('base64') } });
};
const replyMsgs = () => calls.find((c) => c.url.endsWith('/reply')).body.messages;

test('track menu: only the exact menu words (spaces squashed)', () => {
  assert.equal(menuCommand('ติดตามความช่วยเหลือ'), 'track');
  assert.equal(menuCommand('  ติดตามความช่วยเหลือ '), 'track');
  assert.equal(menuCommand('ติดตามความช่วยเหลือ น้ำท่วมถึงอก'), null);
});

test('track menu: replies with the latest case tracking button, asks the backend with the intake key', async () => {
  assert.equal((await webhook(tap())).status, 200);
  const be = calls.find((c) => c.url.includes('/line/latest-case/'));
  assert.equal(be.url, 'https://api.test/api/line/latest-case/U123');
  assert.equal(be.init.headers['x-intake-key'], 'ik');
  const m = replyMsgs();
  assert.match(m[0].text, /CM-017/);
  assert.equal(m[1].template.actions[0].uri, 'https://phaima-line.vercel.app/track/?t=' + 'a'.repeat(64));
  assert.ok(!calls.some((c) => c.url.endsWith('/push')), 'a reply, not a push (no quota)');
  assert.ok(!calls.some((c) => c.url.endsWith('/cases')), 'never becomes a case');
});

test('track menu: closed case says so', async () => {
  latest.body = { ...latest.body, status: 'done', closed: true };
  await webhook(tap());
  assert.match(replyMsgs()[0].text, /ปิดแล้ว/);
});

test('track menu: no case (404) offers the report form', async () => {
  latest = { status: 404, body: { code: 'NOT_FOUND' } };
  await webhook(tap());
  const m = replyMsgs();
  assert.equal(m.length, 1);
  assert.match(m[0].template.text, /ยังไม่มีเรื่อง/);
  assert.match(m[0].template.actions[0].uri, /^https:\/\/line\.test\/report\/\?t=/);
});

test('track menu: backend down gives a calm message with the hotlines', async () => {
  latest = { status: 500, body: {} };
  await webhook(tap());
  assert.match(replyMsgs()[0].text, /1669/);
});

test('track menu: a non-https link from the backend is never sent', async () => {
  latest.body = { ...latest.body, track_url: 'javascript:alert(1)' };
  await webhook(tap());
  const m = replyMsgs();
  assert.equal(m.length, 1);
  assert.match(m[0].template.text, /ยังไม่มีเรื่อง/);
});
