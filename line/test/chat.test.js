import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { decide, toInput, LOCATION_ONLY, DRAFT_TTL_MS } from '../lib/chat.js';
import { replies } from '../lib/replies.js';

const U = 'U' + 'a'.repeat(32);
const T0 = Date.parse('2026-11-19T10:00:00Z');
const txt = (t) => ({ kind: 'text', text: t });
const loc = { kind: 'location', lat: 18.89, lng: 99.01, address: 'แม่โจ้ สันทราย' };
const pb = (data) => ({ kind: 'postback', data });
// run inputs through decide(), feeding the draft back like the store would
function run(inputs, start = null, t = T0) {
  let d = start;
  const out = [];
  for (const i of inputs) {
    const r = decide(d, i, U, t);
    if (r.action?.type === 'submit') r.draft.last_case_id = 'case-1';
    d = { ...r.draft, updated_at: new Date(t).toISOString() };
    out.push(r);
    t += 1000;
  }
  return { out, draft: d };
}

test('text then location = ONE case with both', () => {
  const { out } = run([txt('น้ำท่วม'), txt('ยายติดเตียง'), loc]);
  const subs = out.filter((r) => r.action?.type === 'submit');
  assert.equal(subs.length, 1);
  assert.equal(subs[0].action.body.message, 'น้ำท่วม\nยายติดเตียง');
  assert.equal(subs[0].action.body.lat, 18.89);
  assert.equal(subs[0].action.body.address, 'แม่โจ้ สันทราย');
  assert.deepEqual(out.map((r) => r.reply), ['need_location_first', 'need_location', 'submitted_ask_who']);
});

test('location then text = one case; location only can be sent now', () => {
  const a = run([loc, txt('น้ำถึงอก')]).out;
  assert.equal(a.filter((r) => r.action?.type === 'submit').length, 1);
  assert.equal(a[0].reply, 'need_text');
  const b = run([loc, pb('do=send_now')]).out;
  assert.equal(b[1].action.body.message, LOCATION_ONLY);
});

test('who-button before sending goes in the case; after sending it is a follow-up', () => {
  const a = run([txt('ช่วยด้วย'), pb('who=on_behalf'), loc]).out;
  assert.equal(a[2].action.body.reporter_type, 'on_behalf');
  assert.equal(a[2].reply, 'submitted');
  const b = run([txt('ช่วยด้วย'), loc, pb('who=self')]).out;
  assert.deepEqual(b[2].action, { type: 'followup', caseId: 'case-1', body: { line_user_id: U, reporter_type: 'self' } });
});

test('after a case, new text asks same/new and never merges by itself', () => {
  const { draft } = run([txt('น้ำท่วม'), loc]);
  const r = decide(draft, txt('น้ำขึ้นอีกแล้ว'), U, T0 + 60_000);
  assert.equal(r.action, null);
  assert.equal(r.reply, 'ask_same_or_new');
  const same = decide({ ...r.draft, updated_at: new Date(T0 + 60_000).toISOString() }, pb('do=same'), U, T0 + 61_000);
  assert.deepEqual(same.action, { type: 'followup', caseId: 'case-1', body: { line_user_id: U, text: 'น้ำขึ้นอีกแล้ว' } });
  const nw = decide({ ...r.draft, updated_at: new Date(T0 + 60_000).toISOString() }, pb('do=new'), U, T0 + 61_000);
  assert.equal(nw.action, null);
  assert.deepEqual(nw.draft.texts, ['น้ำขึ้นอีกแล้ว']);
  assert.equal(nw.draft.lat, null); // the new report needs its own location
});

test('a stale draft is forgotten after 30 min', () => {
  const { draft } = run([txt('เก่า')]);
  const r = decide(draft, loc, U, T0 + DRAFT_TTL_MS + 5000);
  assert.equal(r.action, null);
  assert.equal(r.reply, 'need_text');
});

test('stickers/images get a polite "text and location only"', () => {
  assert.equal(decide(null, toInput({ type: 'message', message: { type: 'sticker' } }), U, T0).reply, 'unsupported');
  assert.deepEqual(toInput({ type: 'message', message: { type: 'location', latitude: 18.1, longitude: 99.2, address: 'x' } }), { kind: 'location', lat: 18.1, lng: 99.2, address: 'x' });
});

test('reply limits: quick-reply labels <= 20 chars, <= 13 items, <= 5 messages', () => {
  for (const name of ['need_location_first', 'need_location', 'need_text', 'submitted', 'submitted_ask_who', 'ask_same_or_new', 'followup_added', 'thanks_who', 'unsupported', 'error', 'start', 'hotline']) {
    for (const trackUrl of [null, 'https://x/track/abc']) {
    const msgs = replies(name, { formUrl: 'https://x/report/?t=1', callUrl: 'https://x/call/', ref: 'ABC', trackUrl, reporterType: null });
    assert.ok(msgs.length <= 5, name);
    for (const m of msgs) {
      assert.ok([...(m.text ?? '')].length <= 5000);
      for (const it of m.quickReply?.items ?? []) assert.ok([...(it.action.label ?? '')].length <= 20, `${name}: ${it.action.label}`);
      assert.ok((m.quickReply?.items ?? []).length <= 13);
      if (m.template) assert.ok([...m.template.text].length <= 160 && [...m.template.actions[0].label].length <= 20);
    }
    // quick replies only show on the last message
    for (const m of msgs.slice(0, -1)) assert.equal(m.quickReply, undefined, name);
    }
  }
});

test('chat: confirmation shows the case code, the track button, and still asks who', () => {
  const msgs = replies('submitted_ask_who', { formUrl: 'https://x/r', callUrl: 'https://x/call/', ref: 'เชียงใหม่ · สันทราย · 017', trackUrl: 'https://x/track/abc', reporterType: null });
  assert.match(msgs[0].text, /รหัสเรื่อง เชียงใหม่ · สันทราย · 017/);
  assert.equal(msgs[1].template.actions[0].uri, 'https://x/track/abc');
  assert.deepEqual(msgs[1].quickReply.items.map((i) => i.action.data), ['who=self', 'who=on_behalf']);
  assert.equal(replies('submitted', { ref: 'X', trackUrl: null }).length, 1);
});

test('rich menu words are button taps, never part of the case', () => {
  // tap "แจ้งเหตุ" first: nothing stored, the bot explains how to report
  const { out } = run([txt('แจ้งเหตุ'), txt('น้ำท่วม'), txt(' แจ้งเหตุ '), loc]);
  assert.deepEqual(out.map((r) => r.reply), ['start', 'need_location_first', 'need_location', 'submitted_ask_who']);
  assert.equal(out[3].action.body.message, 'น้ำท่วม');
  // after a pin, the tap asks for the missing text instead of sending
  const b = run([loc, txt('แจ้งเหตุ')]).out;
  assert.equal(b[1].reply, 'need_text');
  assert.equal(b[1].action, null);
  // right after a case: no "same or new?" question for a menu tap
  const c = run([txt('น้ำท่วม'), loc, txt('แจ้งเหตุ'), txt('สายด่วน')]).out;
  assert.deepEqual(c.slice(2).map((r) => r.reply), ['start', 'hotline']);
  // a real report that starts with the word is kept
  assert.equal(run([txt('แจ้งเหตุ น้ำท่วมถึงอก'), loc]).out[1].action.body.message, 'แจ้งเหตุ น้ำท่วมถึงอก');
});

// ---- webhook end to end with a fake backend and a fake LINE ----
Object.assign(process.env, { LINE_CHANNEL_SECRET: 's', LINE_CHANNEL_ACCESS_TOKEN: 'tok', REPORT_TOKEN_SECRET: 'r', PUBLIC_URL: 'https://line.test', CHAT_INTAKE: 'on' });
const { POST, _setStore } = await import('../api/webhook.js');
let drafts, cases, followups, sent;
beforeEach(() => {
  drafts = new Map(); cases = []; followups = []; sent = [];
  _setStore({
    getDraft: async (u) => drafts.get(u) ?? null,
    putDraft: async (u, d) => drafts.set(u, { ...d, updated_at: new Date().toISOString() }),
    createCase: async (b) => { cases.push(b); return { id: 'c0ffee00-0000' }; },
    followup: async (id, b) => { followups.push([id, b]); return {}; },
  });
  globalThis.fetch = async (url, init) => { sent.push(JSON.parse(init.body)); return new Response('{}'); };
});
const hook = (events) => {
  const raw = JSON.stringify({ events });
  return POST(new Request('https://x/api/webhook', { method: 'POST', body: raw, headers: { 'x-line-signature': crypto.createHmac('sha256', 's').update(raw).digest('base64') } }));
};
const msg = (message) => ({ type: 'message', replyToken: 'rt', source: { userId: U }, message });

test('webhook: chat text + LINE location creates one case and confirms with a ref', async () => {
  await hook([msg({ type: 'text', text: 'น้ำท่วม ยายติดเตียง' })]);
  assert.equal(cases.length, 0);
  assert.equal(sent[0].messages.at(-1).quickReply.items[0].action.type, 'location'); // buttons ride on the last message
  await hook([msg({ type: 'location', latitude: 18.89, longitude: 99.01, address: 'สันทราย' })]);
  assert.equal(cases.length, 1);
  assert.equal(cases[0].message, 'น้ำท่วม ยายติดเตียง');
  assert.match(sent[1].messages[0].text, /C0FFEE00/);
  assert.equal(drafts.get(U).last_case_id, 'c0ffee00-0000');
});

test('webhook: backend down still answers with the form and the hotlines', async () => {
  _setStore({ getDraft: async () => { throw new Error('down'); } });
  await hook([msg({ type: 'text', text: 'ช่วยด้วย' })]);
  assert.equal(sent.length, 1);
  assert.match(JSON.stringify(sent[0]), /1669/);
  assert.match(JSON.stringify(sent[0]), /report\/\?t=/);
  assert.match(JSON.stringify(sent[0]), /https:\/\/line\.test\/call\//);
});

test('webhook: CHAT_INTAKE off keeps the old form-button reply', async () => {
  process.env.CHAT_INTAKE = '';
  await hook([msg({ type: 'text', text: 'ช่วยด้วย' })]);
  assert.equal(cases.length, 0);
  assert.equal(sent[0].messages[0].type, 'template');
  process.env.CHAT_INTAKE = 'on';
});
