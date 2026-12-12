// 3 Dec (Donnie): recording view like LINE's voice message, fill while speaking, hand on the next button.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allTicked, clock, mayFill, reusableAnswer } from '../public/report/voice-core.js';
import { handSpot } from '../public/report/pointer.js';

test('the hand points at เสร็จ only when all five topics are ticked', () => {
  assert.equal(allTicked({ where: true, people: true, vulnerable: true, water: true, contact: true }), true);
  assert.equal(allTicked({ where: true, people: true, vulnerable: true, water: true }), false);
  assert.equal(allTicked(null), false);
});

test('timer reads like a phone call', () => {
  assert.equal(clock(0), '00:00');
  assert.equal(clock(1999), '00:01');
  assert.equal(clock(65_000), '01:05');
  assert.equal(clock(-5), '00:00');
});

test('the live answer is reused only for the very same words (no second wait)', () => {
  const d = { topics: {}, fields: {} };
  assert.equal(reusableAnswer({ text: 'น้ำท่วม  บ้าน', d }, 'น้ำท่วม บ้าน '), d);
  assert.equal(reusableAnswer({ text: 'น้ำท่วม', d }, 'น้ำท่วม บ้าน'), null);
  assert.equal(reusableAnswer(null, 'x'), null);
});

test('a field is filled while speaking only if empty or still the voice\'s own value', () => {
  assert.equal(mayFill('', false), true);
  assert.equal(mayFill('2', true), true); // "2 คน... ไม่ใช่ 3 คน"
  assert.equal(mayFill('4', false), false); // the person typed it
});

test('hand: fingertip on the middle of the button; above it, pointing down, near the bottom of the screen', () => {
  const r = { left: 100, top: 200, width: 80, height: 60 }; // middle (140, 230)
  const up = handSpot(r, 844, 96);
  assert.deepEqual(up, { left: 140 - 32, top: 230 - 5, up: true });
  const low = handSpot({ left: 100, top: 780, width: 80, height: 60 }, 844, 96); // middle (140, 810)
  assert.equal(low.up, false);
  assert.deepEqual([low.left + (96 - 32), low.top + (96 - 5)], [140, 810]); // turned 180°: tip lands on the middle
});
