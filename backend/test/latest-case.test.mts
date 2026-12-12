import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LINK_DAYS, pickLatest, shapeLatest } from '../src/line/latest-case.ts';

// All places, ids and times are made up.
const NOW = Date.parse('2026-11-20T06:00:00Z');
const row = (o: Record<string, unknown> = {}) => ({
  code: 'เชียงใหม่ · สันทราย · 001',
  status: 'accepted',
  hazard_type: 'flood',
  created_at: '2026-11-20T04:00:00Z',
  closed_at: null as string | null,
  track_token: 'a'.repeat(64),
  ...o,
});

test('newest case first; an open case with a link is returned with only safe fields', () => {
  const r = shapeLatest(pickLatest([row({ created_at: '2026-11-19T01:00:00Z', code: 'เก่า' }), row()]), NOW, 'https://x.example/track/?t=');
  assert.deepEqual(r, {
    code: 'เชียงใหม่ · สันทราย · 001',
    status: 'accepted',
    hazard_type: 'flood',
    created_at: '2026-11-20T04:00:00Z',
    closed_at: null,
    closed: false,
    track_url: `https://x.example/track/?t=${'a'.repeat(64)}`,
  });
  // nothing that identifies a person or is a secret on its own
  assert.deepEqual(Object.keys(r!).sort(), ['closed', 'closed_at', 'code', 'created_at', 'hazard_type', 'status', 'track_url']);
});

test('no case → null (the API answers 404)', () => {
  assert.equal(shapeLatest(pickLatest([]), NOW, 'https://x.example/track/?t='), null);
});

test('a closed case keeps its link for 7 days, then it is gone (same as the tracking page)', () => {
  assert.equal(LINK_DAYS, 7);
  const closed = (daysAgo: number) => row({ status: 'done', closed_at: new Date(NOW - daysAgo * 86_400_000).toISOString() });
  const base = 'https://x.example/track/?t=';
  assert.equal(shapeLatest(closed(6.9), NOW, base)?.closed, true);
  assert.ok(shapeLatest(closed(6.9), NOW, base)?.track_url);
  assert.equal(shapeLatest(closed(7.1), NOW, base), null);
});

test('no track base configured: still answers, track_url is null (the bot then says it cannot link yet)', () => {
  const r = shapeLatest(row(), NOW, undefined);
  assert.equal(r?.track_url, null);
  assert.equal(r?.status, 'accepted');
});

test('a case without a token has no link', () => {
  assert.equal(shapeLatest(row({ track_token: null }), NOW, 'https://x.example/track/?t=')?.track_url, null);
});

test('base url ending without = or / still joins the token', () => {
  assert.equal(shapeLatest(row({ track_token: 'b'.repeat(64) }), NOW, 'https://x.example/track')?.track_url, `https://x.example/track/${'b'.repeat(64)}`);
});

test('bad rows never break it', () => {
  assert.equal(shapeLatest(pickLatest([row({ created_at: 'not a date' })]), NOW, 'https://x.example/t/')?.code, 'เชียงใหม่ · สันทราย · 001');
  assert.equal(shapeLatest(null, NOW, 'https://x.example/t/'), null);
});
