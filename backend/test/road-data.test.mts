import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distanceKm, longdoEventLink, nearbyRoadEvents } from '../src/roads/road-data.ts';

// Bangkok [DEMO] case: ถ.พหลโยธิน แยกเกษตร
const PIN = { lat: 13.8467, lng: 100.5715 };

test('distance matches a known pair (Victory Monument → Kaset ≈ 9 km)', () => {
  const km = distanceKm(13.7649, 100.5383, PIN.lat, PIN.lng);
  assert.ok(km > 8.5 && km < 10, String(km));
});

// Same shape as https://event.longdo.com/feed/json (checked 19 Nov 2026)
const feed = [
  { eid: '992140', title: 'อุบัติเหตุ ถนนพหลโยธิน', title_en: '', description: 'รถชนกัน', latitude: '13.8400', longitude: '100.5700',
    type: '3', start: '2026-11-19 10:35:50', stop: '2026-11-19 11:35:50', contributor: 'itic.x', icon: 'accident' },
  { eid: '992150', title: 'น้ำท่วม ถนนพหลโยธิน', description: 'รถเล็กผ่านไม่ได้', latitude: '13.8500', longitude: '100.5720',
    type: '8', start: '2026-11-19 11:00:00', stop: '2026-11-19 18:00:00', contributor: null, icon: 'flood' },
  { eid: '992160', title: 'จบแล้ว', latitude: '13.8467', longitude: '100.5715', start: '2026-11-19 06:00:00', stop: '2026-11-19 07:00:00' },
  { eid: '992170', title: 'ศรีสะเกษ', latitude: '15.112025', longitude: '104.33023833333', start: '2026-11-19 10:01:00', stop: '2026-11-19 23:00:00' },
];
const NOW = Date.parse('2026-11-19T11:10:00+07:00');

test('road events: in radius, not ended, newest first, with source, time and link', () => {
  const out = nearbyRoadEvents(feed, PIN.lat, PIN.lng, 10, NOW);
  assert.deepEqual(out.map((e) => e.id), ['992150', '992140']);
  assert.equal(out[0].type, 'flood');
  assert.equal(out[0].source, 'Longdo Traffic');
  assert.equal(out[1].link, 'https://traffic.longdo.com/e/A00992140');
  assert.equal(out[1].contributor, 'itic.x');
});

test('event link matches the feed format', () => {
  assert.equal(longdoEventLink('992132'), 'https://traffic.longdo.com/e/A00992132');
});
