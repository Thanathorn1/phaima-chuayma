import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readToken, missionView, phoneLink, navLinks } from '../public/mission/view.js';

const T = 'cd'.repeat(32);
const NOW = Date.parse('2026-11-20T03:00:00Z');
const open = {
  ended: false,
  case: { code: 'เชียงใหม่ · สันทราย · หนองหาร · 017', status: 'accepted', hazard_type: 'flood', urgency: 4,
    summary: 'น้ำท่วมถึงชั้นสอง ติดอยู่ 3 คน', message: 'น้ำท่วมถึงชั้นสอง ติดอยู่ 3 คน\nต้องการเรือ',
    people_count: 3, vulnerable: ['elderly', 'bedridden', 'unknown'], address: 'ม.4 ต.หนองหาร',
    lat: 18.89, lng: 99.01, reporter_type: 'self', reporter_contact: '0812345678' },
  team: { name: 'หน่วยแม่โจ้', base_lat: 18.9, base_lng: 99.0 },
  job: { status: 'en_route', label: 'ไป 2 คน · เรือ 1', note: 'เข้าทางวัด', position: { lat: 18.895, lng: 99.005, at: '2026-11-20T02:59:30Z' } },
  other_units: [{ name: 'หน่วยสันทราย', status: 'on_scene' }],
  eta: { distance_km: 1.84, duration_min: 7.4, distance_source: 'road' },
  navigate: { google: 'https://www.google.com/maps/dir/?api=1&destination=18.89,99.01', longdo: 'https://map.longdo.com/?lat=18.89&long=99.01&zoom=17' },
};

test('mission: token from ?t= or /mission/<token>', () => {
  assert.equal(readToken(`https://x/mission/?t=${T}`), T);
  assert.equal(readToken(`https://x/mission/${T}`), T);
  assert.equal(readToken('https://x/mission/?t=zz'), null);
});

test('mission: open job shows status, ETA, case facts, what we sent, call + navigate', () => {
  const v = missionView(open, NOW);
  assert.equal(v.ended, false);
  assert.equal(v.status, 'กำลังเดินทาง');
  assert.equal(v.eta, 'อีก 1.8 กม. · ประมาณ 7 นาที');
  assert.equal(v.hazard, 'น้ำท่วม');
  assert.equal(v.people, '3 คน');
  assert.deepEqual(v.vulnerable, ['ผู้สูงอายุ', 'ติดเตียง']);
  assert.equal(v.summary, 'น้ำท่วมถึงชั้นสอง ติดอยู่ 3 คน');
  assert.equal(v.message, 'น้ำท่วมถึงชั้นสอง ติดอยู่ 3 คน\nต้องการเรือ');
  assert.equal(v.sent, 'ไป 2 คน · เรือ 1');
  assert.equal(v.note, 'เข้าทางวัด');
  assert.deepEqual(v.phone, { href: 'tel:0812345678', label: '081-234-5678' });
  assert.equal(v.nav.google, open.navigate.google);
  assert.equal(v.nav.longdo, open.navigate.longdo);
  assert.deepEqual(v.victim, { lat: 18.89, lng: 99.01 });
  assert.deepEqual(v.live, { lat: 18.895, lng: 99.005 });
  assert.deepEqual(v.base, { lat: 18.9, lng: 99.0 });
  assert.deepEqual(v.others, [{ name: 'หน่วยสันทราย', status: 'ถึงที่เกิดเหตุแล้ว' }]);
  assert.equal(v.stale, '');
});

test('mission: message equal to the summary is not shown twice', () => {
  const v = missionView({ ...open, case: { ...open.case, message: open.case.summary } }, NOW);
  assert.equal(v.message, '');
});

test('mission: on scene hides ETA; problem is flagged; old GPS is labelled', () => {
  const on = missionView({ ...open, job: { ...open.job, status: 'on_scene' } }, NOW);
  assert.equal(on.status, 'ถึงที่เกิดเหตุแล้ว');
  assert.equal(on.eta, '');
  const p = missionView({ ...open, job: { ...open.job, status: 'problem', position: { lat: 18.89, lng: 99.0, at: '2026-11-20T02:55:00Z' } } }, NOW);
  assert.equal(p.problem, true);
  assert.equal(p.status, 'ขัดข้อง');
  assert.equal(p.stale, 'ตำแหน่งล่าสุด 5 นาทีที่แล้ว');
});

test('mission: ended shows "งานนี้จบแล้ว" and nothing personal', () => {
  const v = missionView({ ended: true, message: 'งานนี้จบแล้ว', case_code: 'X-017', team: 'หน่วยแม่โจ้', outcome_th: 'นำส่งโรงพยาบาล' });
  assert.deepEqual(v, { ended: true, headline: 'งานนี้จบแล้ว', detail: 'นำส่งโรงพยาบาล', code: 'X-017', team: 'หน่วยแม่โจ้' });
  assert.equal(missionView(null).headline, 'งานนี้จบแล้ว');
});

test('mission: phone link only for Thai numbers; landline format', () => {
  assert.deepEqual(phoneLink('053-123-456'), { href: 'tel:053123456', label: '05-312-3456' });
  assert.equal(phoneLink('1669'), null);
  assert.equal(phoneLink(''), null);
  assert.equal(phoneLink(null), null);
  assert.equal(missionView({ ...open, case: { ...open.case, reporter_contact: null } }, NOW).phone, null);
});

test('mission: navigate links must be Google / Longdo https, else built from the pin', () => {
  const pin = { lat: 18.89, lng: 99.01 };
  assert.equal(navLinks({ google: 'javascript:alert(1)', longdo: 'https://evil.example/' }, pin).google,
    'https://www.google.com/maps/dir/?api=1&destination=18.89,99.01');
  assert.equal(navLinks({ longdo: 'https://evil.example/' }, pin).longdo, 'https://map.longdo.com/?lat=18.89&long=99.01&zoom=17');
  assert.equal(navLinks(null, null), null);
  // no pin -> no ETA, no navigate, no crash
  const v = missionView({ ...open, case: { ...open.case, lat: null, lng: null }, eta: undefined, navigate: undefined }, NOW);
  assert.equal(v.nav, null);
  assert.equal(v.eta, '');
  assert.equal(v.victim, null);
});

test('mission: junk input does not throw', () => {
  const v = missionView({ ended: false, case: null, job: 'x', team: 3, other_units: 'no' }, NOW);
  assert.equal(v.ended, false);
  assert.equal(v.status, '');
  assert.deepEqual(v.others, []);
  assert.deepEqual(v.vulnerable, []);
});

test('mission: /mission/<token> is rewritten to the page', () => {
  const vc = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.ok(vc.rewrites.some((r) => r.source === '/mission/:token([0-9a-f]{64})' && r.destination === '/mission/index.html'));
});

test('mission: phones the backend accepts stay callable (+66, missing leading 0)', () => {
  assert.deepEqual(phoneLink('+66 81 234 5678'), { href: 'tel:+66812345678', label: '081-234-5678' });
  assert.deepEqual(phoneLink('812345678'), { href: 'tel:812345678', label: '812345678' });
});
