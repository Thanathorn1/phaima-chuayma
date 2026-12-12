import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readToken, view, etaText, staleText } from '../public/track/view.js';
import { GET as config } from '../api/config.js';

const T = 'ab'.repeat(32);
const NOW = Date.parse('2026-11-20T03:00:00Z');
const enRoute = {
  code: 'เชียงใหม่ · สันทราย · หนองหาร · 017', step: 3, status: 'accepted', lat: 18.89, lng: 99.01,
  units: [{ name: 'หน่วยแม่โจ้', kind: 'boat', status: 'en_route', base: { lat: 18.9, lng: 99.0 },
    position: { lat: 18.895, lng: 99.005, at: '2026-11-20T02:59:30Z' },
    eta: { distance_km: 3.42, duration_min: 11.2, distance_source: 'road' } }],
};

test('track: token from ?t= or /track/<token>, nothing else', () => {
  assert.equal(readToken(`https://x/track/?t=${T}`), T);
  assert.equal(readToken(`https://x/track/${T}`), T);
  assert.equal(readToken('https://x/track/?t=abc'), null);
  assert.equal(readToken(`https://x/track/?t=${T.toUpperCase()}`), null);
  assert.equal(readToken('https://x/track/'), null);
});

test('track: en route shows unit, ETA, live + base pins', () => {
  const v = view(enRoute, NOW);
  assert.equal(v.step, 3);
  assert.equal(v.headline, 'หน่วยแม่โจ้ กำลังเดินทาง');
  assert.equal(v.detail, 'อีก 3.4 กม. · ประมาณ 11 นาที');
  assert.deepEqual(v.units[0].live, { lat: 18.895, lng: 99.005 });
  assert.equal(v.units[0].kind, 'boat');
  assert.equal(v.units[0].stale, '');
  assert.deepEqual(v.victim, { lat: 18.89, lng: 99.01 });
});

test('track: GPS older than 2 min says so; straight-line ETA is labelled', () => {
  assert.equal(staleText('2026-11-20T02:55:00Z', NOW), 'ตำแหน่งล่าสุด 5 นาทีที่แล้ว');
  assert.equal(staleText('2026-11-20T02:59:00Z', NOW), '');
  assert.equal(etaText({ distance_km: 0.45, duration_min: null, distance_source: 'straight' }), 'อีก 450 ม. (ระยะเส้นตรง)');
  assert.equal(etaText(null), '');
});

test('track: done hides unit positions and shows the outcome', () => {
  const v = view({ ...enRoute, step: 5, status: 'done', outcome_th: 'นำส่งโรงพยาบาล', destination: 'รพ.นครพิงค์',
    units: [{ ...enRoute.units[0], status: 'completed', position: null }] }, NOW);
  assert.equal(v.done, true);
  assert.equal(v.headline, 'ช่วยเหลือสำเร็จแล้ว');
  assert.equal(v.detail, 'นำส่งโรงพยาบาล · รพ.นครพิงค์');
  assert.equal(v.units[0].live, null);
  assert.equal(v.units[0].base, null);
});

test('track: early steps and junk input do not throw', () => {
  assert.equal(view({ step: 1, units: [] }).headline, 'ได้รับแจ้งแล้ว กำลังหาหน่วยที่ใกล้ที่สุด');
  assert.equal(view({ step: 2, units: [] }).headline, 'ส่งหน่วยแล้ว รอหน่วยยืนยัน');
  const junk = view({ step: 'x', units: 'no', lat: 'a' });
  assert.equal(junk.step, 1);
  assert.equal(junk.victim, null);
  assert.equal(view(null).step, 1);
});

test('track: /track/<token> is rewritten to the page; config gives the API base', async () => {
  const vc = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.ok(vc.rewrites.some((r) => r.source === '/track/:token([0-9a-f]{64})' && r.destination === '/track/index.html'));
  process.env.API_URL = 'https://api.test/api';
  assert.equal((await config().json()).apiUrl, 'https://api.test/api');
});

const unit = (name, status, extra = {}) => ({ name, kind: 'vehicle', status, base: { lat: 18.9, lng: 99.0 },
  position: { lat: 18.895, lng: 99.005, at: '2026-11-20T02:59:30Z' },
  eta: { distance_km: 2.1, duration_min: 6, distance_source: 'road' }, ...extra });

test('track: a unit that already finished is not the headline; the one still coming is', () => {
  const v = view({ ...enRoute, units: [unit('A', 'completed', { position: null, eta: null }), unit('B', 'en_route')] }, NOW);
  assert.equal(v.headline, 'B กำลังเดินทาง');
  assert.equal(v.detail, 'อีก 2.1 กม. · ประมาณ 6 นาที');
  assert.equal(v.units[0].base, null); // no "coming to you" line from a finished unit
  assert.equal(v.units[0].active, false);
  assert.equal(v.units[1].active, true);
});

test('track: headline follows the most advanced unit still working', () => {
  const v = view({ ...enRoute, step: 4, units: [unit('A', 'en_route'), unit('B', 'on_scene')] }, NOW);
  assert.equal(v.headline, 'B ถึงแล้ว');
  assert.equal(view({ ...enRoute, step: 4, units: [unit('A', 'completed'), unit('B', 'transporting')] }, NOW).headline, 'B กำลังนำส่ง');
});

test('track: case "problem" (step 3) with the unit already on scene stays at "ถึงแล้ว"', () => {
  const v = view({ ...enRoute, status: 'problem', units: [unit('A', 'on_scene')] }, NOW);
  assert.equal(v.step, 4);
  assert.equal(v.headline, 'A ถึงแล้ว');
});

test('track: GPS warning in the top card belongs to the headline unit only', () => {
  const old = { lat: 18.895, lng: 99.005, at: '2026-11-20T02:55:00Z' };
  const v = view({ ...enRoute, units: [unit('A', 'en_route'), unit('B', 'accepted', { position: old })] }, NOW);
  assert.equal(v.headline, 'A กำลังเดินทาง');
  assert.equal(v.stale, '');
  assert.equal(v.units[1].stale, 'ตำแหน่งล่าสุด 5 นาทีที่แล้ว');
  const w = view({ ...enRoute, units: [unit('A', 'en_route', { position: old })] }, NOW);
  assert.equal(w.stale, 'ตำแหน่งล่าสุด 5 นาทีที่แล้ว');
});

test('track: all units finished but case not closed yet -> generic text, no crash', () => {
  const v = view({ ...enRoute, step: 4, units: [unit('A', 'completed')] }, NOW);
  assert.equal(v.headline, 'หน่วยถึงที่เกิดเหตุแล้ว');
  assert.equal(v.stale, '');
});

test('view: an offered unit shows its base but is not "on the way"; the centre comes through when pinned', () => {
  const v = view({
    step: 2, lat: 14.34, lng: 100.25,
    center: { name: 'ศูนย์บางปลาม้า', lat: 14.3357, lng: 100.2437 },
    units: [{ name: 'กู้ภัย ก', kind: 'vehicle', status: 'offered', base: { lat: 14.345, lng: 100.244 } }],
  });
  assert.equal(v.headline, 'ส่งหน่วยแล้ว รอหน่วยยืนยัน');
  assert.deepEqual(v.units[0].base, { lat: 14.345, lng: 100.244 });
  assert.equal(v.units[0].active, false);
  assert.equal(v.units[0].live, null);
  assert.equal(v.units[0].status, 'รอหน่วยยืนยัน');
  assert.deepEqual(v.center, { lat: 14.3357, lng: 100.2437, name: 'ศูนย์บางปลาม้า' });
});

test('view: no centre pin -> center is null', () => {
  assert.equal(view({ step: 1, lat: 14.3, lng: 100.2, units: [], center: { name: 'x', lat: null, lng: null } }).center, null);
  assert.equal(view({ step: 1, lat: 14.3, lng: 100.2, units: [] }).center, null);
});
