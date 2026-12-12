// Mic button decisions (Donnie). Bug 20 Nov: with an expired or missing link token every call got 401, the speech was
// thrown away and the screen said "ไม่ได้ยินเสียงพูด", so the "ใส่จำนวนคน / ใส่เบอร์" offers never appeared and nobody knew why.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { answerKind, createTokenBox, createUndo, expiredMessage, MESSAGES, offersFor, showRedo } from '../public/report/voice-core.js';

test('401 means the link expired, not silence', () => {
  assert.equal(answerKind(401), 'expired');
  assert.equal(answerKind(200), 'ok');
  assert.equal(answerKind(413), 'too_long');
  assert.equal(answerKind(429), 'busy');
  for (const s of [0, 500, 502, 503]) assert.equal(answerKind(s), 'down', String(s));
  assert.match(MESSAGES.expired, /ลิงก์หมดอายุ/);
  assert.match(MESSAGES.expired, /ข้อความ/); // tells the person their words are still in the box
  assert.doesNotMatch(MESSAGES.expired, /ไม่ได้ยินเสียง/);
});

test('token: from ?t= or from the LIFF form event, the later one wins; none = not ready', () => {
  const box = createTokenBox('');
  assert.equal(box.ready, false);
  const seen = [];
  box.onChange((t) => seen.push(t));
  box.set('from-liff');
  assert.equal(box.get(), 'from-liff');
  assert.equal(box.ready, true);
  box.set('newer');
  assert.equal(box.get(), 'newer');
  box.set('');
  assert.equal(box.get(), 'newer'); // an empty value never replaces a real one
  assert.deepEqual(seen, ['from-liff', 'newer']);
  assert.equal(createTokenBox('from-url').ready, true);
});

test('after a 401 the token is spent: no more calls until a new one arrives', () => {
  const box = createTokenBox('old');
  box.expire();
  assert.equal(box.ready, false);
  assert.equal(box.expired, true);
  box.set('fresh');
  assert.equal(box.ready, true);
  assert.equal(box.expired, false);
});

test('offers: what was heard and is not in the form yet', () => {
  const fields = { people: 1, phone: '0800000012', reporter_type: 'on_behalf' };
  const empty = { people: '', phone: '', whoChosen: false };
  assert.deepEqual(offersFor(fields, empty).map((o) => o.label), ['ใส่จำนวนคน: 1', 'ใส่เบอร์: 0800000012', 'เลือก: แจ้งแทนคนอื่น']);
  assert.deepEqual(offersFor(fields, { people: '3', phone: '0812345678', whoChosen: true }), []); // never overwrite
  assert.deepEqual(offersFor({}, empty), []);
  assert.deepEqual(offersFor(null, empty), []);
});

test('expired message only says the words are in the box when there are words', () => {
  assert.equal(expiredMessage('น้ำท่วมถึงเอว'), MESSAGES.expired);
  assert.equal(expiredMessage(''), MESSAGES.expiredNoText);
  assert.equal(expiredMessage('   '), MESSAGES.expiredNoText);
  assert.doesNotMatch(MESSAGES.expiredNoText, /ยังอยู่ในช่อง/);
});

// "พูดใหม่" (21 Nov): speaking again used to only add to the box; clearing a long text by hand is slow on a phone.
const ready = { on: false, finishing: false, spoke: true, boxText: 'น้ำท่วมถึงเอว', micUsable: true };
test('พูดใหม่ shows only after the mic put text in the box, and the mic can be used', () => {
  assert.equal(showRedo(ready), true);
  assert.equal(showRedo({ ...ready, spoke: false }), false, 'typed only, never spoke: no button');
  assert.equal(showRedo({ ...ready, boxText: '' }), false);
  assert.equal(showRedo({ ...ready, boxText: '   ' }), false);
  assert.equal(showRedo({ ...ready, micUsable: false }), false, 'link expired or no mic: it could not record again');
});

test('พูดใหม่ hides while recording or checking', () => {
  assert.equal(showRedo({ ...ready, on: true }), false);
  assert.equal(showRedo({ ...ready, finishing: true }), false);
});

test('undo gives the old text back once, within 10 s', () => {
  let t = 0;
  const u = createUndo({ now: () => t });
  assert.equal(u.save('ยายติดเตียง น้ำถึงอก'), true);
  t = 9_999;
  assert.equal(u.open, true);
  assert.equal(u.take(), 'ยายติดเตียง น้ำถึงอก');
  assert.equal(u.take(), null, 'only once');
  assert.equal(u.open, false);
});

test('undo expires after 10 s and can be dropped', () => {
  let t = 0;
  const u = createUndo({ now: () => t });
  u.save('ข้อความเดิม');
  t = 10_000;
  assert.equal(u.open, false);
  assert.equal(u.take(), null);
  t = 0;
  u.save('ข้อความเดิม');
  u.drop(); // the person typed after พูดใหม่
  assert.equal(u.take(), null);
});

test('an empty box saves nothing to undo', () => {
  const u = createUndo();
  assert.equal(u.save(''), false);
  assert.equal(u.save('  '), false);
  assert.equal(u.open, false);
});
