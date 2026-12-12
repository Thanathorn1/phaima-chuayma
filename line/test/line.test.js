import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { verifySignature, makeReportToken, readReportToken } from '../lib/line.js';
import { parseReport } from '../api/report.js';

const SECRET = 'channel-secret-test';
const sign = (body) => crypto.createHmac('sha256', SECRET).update(body).digest('base64');

test('signature: valid passes, tampered or missing fails', () => {
  const body = '{"events":[]}';
  assert.equal(verifySignature(body, sign(body), SECRET), true);
  assert.equal(verifySignature(body + ' ', sign(body), SECRET), false);
  assert.equal(verifySignature(body, null, SECRET), false);
  assert.equal(verifySignature(body, 'abc', SECRET), false);
  assert.equal(verifySignature(body, sign(body), ''), false);
});

test('report token: round trip, expiry, tamper, wrong key', () => {
  const now = 1_800_000_000_000;
  const t = makeReportToken('U123', 'k', now);
  assert.equal(readReportToken(t, 'k', now + 1000), 'U123');
  assert.equal(readReportToken(t, 'k', now + 3 * 3600_000), null);
  assert.equal(readReportToken(t, 'other', now), null);
  const bad = Buffer.from(t, 'base64url'); bad[bad.length - 1] ^= 1;
  assert.equal(readReportToken(bad.toString('base64url'), 'k', now), null);
  assert.equal(readReportToken('', 'k', now), null);
  assert.ok(!t.includes('U123'));
});

const ok = { lat: 18.79, lng: 98.98, message: 'น้ำท่วมถึงอก ยายติดเตียง', reporter_type: 'on_behalf', people: 2, phone: '081-234-5678' };

test('parseReport: good form', () => {
  const r = parseReport(ok);
  assert.equal(r.error, undefined);
  assert.equal(r.value.people, 2);
  // reporter type and phone are fields now (backend 661d618); the phone never goes into the message text
  assert.equal(r.value.reporter_type, 'on_behalf');
  assert.equal(r.value.reporter_contact, '0812345678');
  assert.doesNotMatch(r.value.message, /0812345678|แจ้งแทน/);
  // phone is required (R11.3)
  assert.ok(parseReport({ ...ok, phone: '' }).error);
  assert.ok(parseReport({ ...ok, phone: undefined }).error);
  assert.ok(parseReport({ ...ok, phone: '--' }).error);
  assert.equal(parseReport({ ...ok, phone: '021234567' }).value.reporter_contact, '021234567');
  assert.ok(parseReport({ ...ok, phone: '12345' }).error);
  assert.ok(parseReport({ ...ok, phone: '+66812345678' }).error);
});

test('parseReport: rejects missing pin, empty text, bad who, bad people', () => {
  assert.ok(parseReport({ ...ok, lat: 0, lng: 0 }).error);
  assert.ok(parseReport({ ...ok, lat: 'x' }).error);
  assert.ok(parseReport({ ...ok, message: ' ' }).error);
  assert.ok(parseReport({ ...ok, reporter_type: 'admin' }).error);
  assert.ok(parseReport({ ...ok, people: 0 }).error);
  assert.ok(parseReport({ ...ok, people: 2.5 }).error);
  assert.equal(parseReport({ ...ok, people: null }).value.people, undefined);
});
