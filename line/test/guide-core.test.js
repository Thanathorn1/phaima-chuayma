// Step-by-step guide on the report form (Donnie, 3 Dec): which step, when it is done, where the blur and finger go.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blockedMessage, layout, nextIndex, phoneOk, pickVoice, pointTurn, shouldOffer, stepDone, STEPS, unionRect } from '../public/report/guide-core.js';

test('steps follow the form, required fields only, the send button last', () => {
  assert.deepEqual(STEPS.map((s) => s.id), ['who', 'gps', 'map', 'what', 'phone', 'send']);
  assert.equal(STEPS.at(-1).last, true);
  for (const s of STEPS) assert.ok(s.say.length > 10 && s.targets.length > 0, s.id);
  assert.equal(nextIndex(0), 1);
  assert.equal(nextIndex(STEPS.length - 1), -1);
});

test('done rules: who pressed, pin set, phone valid; free steps wait for ถัดไป', () => {
  const by = Object.fromEntries(STEPS.map((s) => [s.id, s]));
  assert.equal(stepDone(by.who, { who: null }), false);
  assert.equal(stepDone(by.who, { who: 'self' }), true);
  assert.equal(stepDone(by.gps, { pinned: true }), true);
  assert.equal(stepDone(by.what, { who: 'self', pinned: true, phone: '0812345678' }), false);
  assert.equal(stepDone(by.phone, { phone: '0812345678' }), true);
  assert.equal(stepDone(by.phone, { phone: '08123' }), false);
  assert.ok(phoneOk('021234567'));
  assert.ok(!phoneOk('1812345678'));
  assert.match(blockedMessage(by.phone, { phone: '08' }), /10 หลัก/);
  assert.equal(blockedMessage(by.phone, { phone: '0812345678' }), null);
  assert.equal(blockedMessage(by.what, {}), null);
});

test('blur panels cover the whole screen except the hole; the hole stays on screen', () => {
  const vw = 390, vh = 844;
  const { hole, panels } = layout({ left: 20, top: 300, width: 350, height: 60 }, vw, vh, 8);
  assert.deepEqual([hole.left, hole.top, hole.width, hole.height], [12, 292, 366, 76]);
  const area = panels.reduce((a, p) => a + p.width * p.height, 0) + hole.width * hole.height;
  assert.equal(area, vw * vh);
  const edge = layout({ left: -5, top: -10, width: 500, height: 40 }, vw, vh).hole;
  assert.deepEqual([edge.left, edge.top, edge.right], [0, 0, vw]);
});

test('card goes on the roomier side; the finger points at the hole from that side', () => {
  const high = layout({ left: 20, top: 100, width: 350, height: 60 }, 390, 844);
  assert.equal(high.cardAtTop, false);
  assert.equal(high.finger.up, true);
  const low = layout({ left: 20, top: 700, width: 350, height: 60 }, 390, 844);
  assert.equal(low.cardAtTop, true);
  assert.equal(low.finger.up, false);
  assert.ok(low.finger.y >= low.hole.top && low.finger.y <= low.hole.bottom);
  // a tall hole (button + map): the finger is on the button, not the middle of the map
  const tall = layout({ left: 20, top: 100, width: 350, height: 400 }, 390, 844, 8, { left: 20, top: 100, width: 350, height: 52 });
  assert.deepEqual([tall.finger.x, tall.finger.y], [195, 126]);
});

test('finger takes turns between two right answers, stays still when motion is reduced', () => {
  assert.deepEqual([0, 1399, 1400, 2800, 4200].map((ms) => pointTurn(2, ms)), [0, 0, 1, 0, 1]);
  assert.equal(pointTurn(2, 1500, true), 0);
  assert.equal(pointTurn(1, 5000), 0);
  assert.equal(STEPS[0].point, '[data-who]');
});

test('union of several targets; hidden ones ignored', () => {
  assert.deepEqual(unionRect([{ left: 10, top: 10, width: 100, height: 50 }, { left: 0, top: 70, width: 50, height: 20 }, { left: 0, top: 0, width: 0, height: 0 }]),
    { left: 0, top: 10, width: 110, height: 80 });
  assert.equal(unionRect([null, { left: 0, top: 0, width: 0, height: 0 }]), null);
});

test('offered on the first visit, or with ?guide=1; ?guide=0 never', () => {
  assert.equal(shouldOffer('', false), true);
  assert.equal(shouldOffer('?t=abc', true), false);
  assert.equal(shouldOffer('?guide=1', true), true);
  assert.equal(shouldOffer('?guide=0', false), false);
});

test('voice: Thai for Thai, English for English, none = text only', () => {
  const voices = [{ lang: 'en-US', name: 'a' }, { lang: 'th_TH', name: 'b' }];
  assert.equal(pickVoice(voices, 'th').name, 'b');
  assert.equal(pickVoice(voices, 'en').name, 'a');
  assert.equal(pickVoice([{ lang: 'en-US' }], 'th'), null);
  assert.equal(pickVoice(undefined, 'th'), null);
});
