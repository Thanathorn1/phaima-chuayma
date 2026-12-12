import { test } from 'node:test';
import assert from 'node:assert/strict';
import { overUserLimit, seenBefore } from '../api/webhook.js';

test('a redelivered LINE event (same webhookEventId) is skipped', () => {
  const t = 1_000_000;
  assert.equal(seenBefore('evt-guard-1', t), false);
  assert.equal(seenBefore('evt-guard-1', t + 1000), true);
  assert.equal(seenBefore('evt-guard-2', t + 1000), false);
  assert.equal(seenBefore(undefined, t), false); // old events without an id still work
});

test('one LINE user gets at most 30 events a minute', () => {
  const t = 5_000_000;
  const u = 'U' + 'a'.repeat(32);
  for (let i = 0; i < 30; i++) assert.equal(overUserLimit(u, t + i), false);
  assert.equal(overUserLimit(u, t + 31), true);
  assert.equal(overUserLimit(u, t + 61_000), false); // next minute
  assert.equal(overUserLimit('U' + 'b'.repeat(32), t + 31), false); // other users are not affected
});
