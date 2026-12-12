// Mic button, 21 Nov (Donnie): the topic list ticks live (rules at once, Bedrock a moment later), what was heard is
// filled into the form (only empty fields, only adds), and the form says what is left before it can be sent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autoChips, createLiveChecker, mergeTopics, missingToSend } from '../public/report/voice-core.js';

test('a topic is ticked when the rules OR Bedrock heard it', () => {
  const t = mergeTopics({ where: false, water: true }, { where: true, people: true });
  assert.deepEqual(t, { where: true, people: true, vulnerable: false, water: true, contact: false });
  assert.deepEqual(mergeTopics(null, null), { where: false, people: false, vulnerable: false, water: false, contact: false });
});

// fake timers: run by hand
function fakeTimers() {
  const q = new Map();
  let id = 0;
  return {
    set: (fn) => { q.set(++id, fn); return id; },
    clear: (i) => q.delete(i),
    async flush() { const fns = [...q.values()]; q.clear(); for (const fn of fns) await fn(); },
    get size() { return q.size; },
  };
}

test('live Bedrock check: one call at a time, only the latest text, never the same text twice', async () => {
  const timers = fakeTimers();
  const calls = [];
  let release;
  const answers = [];
  const c = createLiveChecker({
    timers,
    run: (t) => { calls.push(t); return new Promise((r) => { release = () => r({ topics: { water: true }, t }); }); },
    onAnswer: (d, t) => answers.push(t),
  });
  c.push('น้ำท่วม');
  c.push('น้ำท่วม ยายติดเตียง'); // before the delay: only the latest is sent
  const first = timers.flush();
  assert.deepEqual(calls, ['น้ำท่วม ยายติดเตียง']);
  c.push('น้ำท่วม ยายติดเตียง 3 คน'); // arrives while the first call runs
  await timers.flush(); // busy: no second call yet
  assert.equal(calls.length, 1);
  release();
  await first;
  assert.deepEqual(answers, ['น้ำท่วม ยายติดเตียง']);
  void timers.flush(); // the newer text is checked afterwards (the call starts at once; no need to wait for it)
  assert.deepEqual(calls, ['น้ำท่วม ยายติดเตียง', 'น้ำท่วม ยายติดเตียง 3 คน']);
  release(); // let the second call finish so nothing is left waiting
});

test('live check: an answer that arrives after stop is dropped', async () => {
  const timers = fakeTimers();
  let release;
  const answers = [];
  const c = createLiveChecker({
    timers,
    run: () => new Promise((r) => { release = () => r({ topics: {} }); }),
    onAnswer: () => answers.push(1),
  });
  c.push('น้ำถึงอก');
  const p = timers.flush();
  c.stop(); // the person pressed stop: the final check replaces it
  release();
  await p;
  assert.equal(answers.length, 0);
});

test('live check: a failed call does not break the next one', async () => {
  const timers = fakeTimers();
  let n = 0;
  const answers = [];
  const c = createLiveChecker({ timers, run: async () => { n += 1; if (n === 1) throw new Error('down'); return { topics: {} }; }, onAnswer: () => answers.push(n) });
  c.push('a');
  await timers.flush();
  c.push('ab');
  await timers.flush();
  assert.deepEqual(answers, [2]);
});

const none = new Set();
test('auto chips from what Bedrock heard: flood, rising, water level, vulnerable people, trapped', () => {
  const f = { water_level: 'chest', rising: true, vulnerable: ['elderly', 'bedridden', 'sick'] };
  assert.deepEqual(autoChips(f, 'ยายติดอยู่ในบ้าน ออกไม่ได้', none), [
    ['situation', 'flood'], ['situation', 'rising'], ['situation', 'trapped'], ['water', 'chest'],
    ['people', 'elderly'], ['people', 'bedridden'], ['people', 'patient'],
  ]);
});

test('auto chips only add: chips already on stay, and a water level the person picked is never changed', () => {
  const pressed = new Set(['situation:flood', 'water:knee']);
  assert.deepEqual(autoChips({ water_level: 'chest', vulnerable: [] }, '', pressed), []);
});

test('water above the chest (neck, head) picks the chest chip, never the roof', () => {
  assert.deepEqual(autoChips({ water_level: 'neck' }, '', none), [['situation', 'flood'], ['water', 'chest']]);
  assert.deepEqual(autoChips({ water_level: 'roof' }, '', none), [['situation', 'flood'], ['water', 'roof']]);
});

test('"น้ำท่วม" said with no level still ticks flood; nothing heard = nothing picked', () => {
  assert.deepEqual(autoChips({ water_level: 'none' }, 'น้ำท่วมบ้าน', none), [['situation', 'flood']]);
  assert.deepEqual(autoChips({ water_level: 'none', vulnerable: [] }, 'สวัสดี', none), []);
  assert.deepEqual(autoChips(null, '', none), []);
  assert.deepEqual(autoChips({ vulnerable: ['unknown_key'] }, '', none), [], 'unknown keys are ignored');
});

test('ready to send uses the same checks as the form', () => {
  assert.deepEqual(missingToSend({ who: true, pinned: true, phone: '0800000001', hasText: true }), []);
  assert.deepEqual(missingToSend({ who: false, pinned: false, phone: '', hasText: false }),
    ['เลือกว่าแจ้งให้ตัวเองหรือแจ้งแทน', 'ปักหมุดตำแหน่งผู้ประสบภัย', 'เล่าสั้น ๆ ว่าเกิดอะไรขึ้น', 'เบอร์โทรติดต่อกลับ']);
  assert.deepEqual(missingToSend({ who: true, pinned: true, phone: '08000', hasText: true }), ['เบอร์โทรติดต่อกลับ'], 'short phone');
});

test('live check works with its default timers (the browser check is the preview run in a real browser)', async () => {
  const answers = [];
  const c = createLiveChecker({ delay: 5, run: async (t) => ({ topics: { water: true }, t }), onAnswer: (d, t) => answers.push(t) });
  c.push('น้ำถึงอก');
  await new Promise((r) => setTimeout(r, 40));
  assert.deepEqual(answers, ['น้ำถึงอก']);
  c.stop();
});

// Film 21 Nov: card 4 is "เกิดอะไรขึ้น", ticked by the page for any hazard (the server's rules know floods only)
import { incidentHeard, withIncident, ASKS } from '../public/report/voice-core.js';

test('card 4: any kind of incident ticks it, Thai or English', () => {
  for (const t of [
    'น้ำท่วมถึงอก', 'น้ำกำลังขึ้น', 'ไฟไหม้บ้าน', 'มีควันเต็มห้อง', 'ดินถล่มทับบ้าน', 'แผ่นดินไหว ตึกร้าว', 'รถชนกันหน้าวัด',
    'ยายหมดสติ', 'พ่อเจ็บขา เลือดออก', 'ติดอยู่บนหลังคา', 'ต้นไม้ล้มขวางทาง', 'ไม่มีอาหารสามวันแล้ว', 'ลูกชัก ไข้สูง',
    'house on fire', 'we are trapped on the roof', 'water is rising fast', 'my dad is injured', 'there was a landslide',
  ]) assert.ok(incidentHeard(t), t);
});

test('card 4: places, people and plain words alone do not tick it', () => {
  for (const t of [
    'อยู่ซอยวัดป่าแดด', 'บ้านเลขที่ 12 อำเภอสันทราย', 'มี 3 คน', 'มีผู้ป่วยติดเตียง 1 คน', 'มีผู้สูงอายุ', 'เบอร์ 0812345678',
    'อยู่จังหวัดพังงา', 'ซอยทับทิม', 'ใกล้ห้องน้ำสาธารณะ', 'ขอไฟฉาย', 'near the school', 'three people', '',
  ]) assert.ok(!incidentHeard(t), t);
});

test('card 4: heard -> ticked and taken out of what is missing; the next question moves on', () => {
  const r = withIncident({ where: true, water: false }, ['water', 'contact'], 'ไฟไหม้');
  assert.equal(r.topics.water, true);
  assert.deepEqual(r.missing, ['contact']);
  assert.deepEqual(withIncident({ water: false }, ['water'], 'อยู่ซอย 5'), { topics: { water: false }, missing: ['water'] });
  assert.equal(withIncident(null, null, 'น้ำท่วม').topics.water, true);
  assert.equal(ASKS.water.startsWith('เกิดอะไรขึ้น'), true);
});
