import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashMissionToken, newMissionToken, pageUrl, TOKEN_RE } from '../src/integrations/links.ts';
import { reportCsv, reportText, thaiDayRange } from '../src/dispatch/report-format.ts';

test('R7a Thai day range: today 00:00–24:00 in Asia/Bangkok, inclusive end day', () => {
  // 01:30 Bangkok on 20 Nov = 18:30 UTC on 19 Nov → "today" is 20 Nov in Thailand
  const { from, to } = thaiDayRange(undefined, undefined, new Date('2026-11-19T18:30:00Z'));
  assert.equal(from.toISOString(), '2026-11-19T17:00:00.000Z');
  assert.equal(to.toISOString(), '2026-11-20T17:00:00.000Z');
  const r = thaiDayRange('2026-11-18', '2026-11-19');
  assert.equal((r.to.getTime() - r.from.getTime()) / 3600_000, 48);
  assert.throws(() => thaiDayRange('2026-11-19', '2026-11-18'));
});

const report = {
  center: 'ศูนย์ทดสอบ', from: '2026-11-19T17:00:00Z', to: '2026-11-20T17:00:00Z', generated_at: '2026-11-20T03:05:00Z',
  printed_by: 'เจ้าหน้าที่ ก',
  totals: { received: 5, taken: 3, waiting: 2, in_progress: 1, closed: 2, merged: 0, people_helped: 4 },
  by_outcome: { hospital: 1, rescued: 1 },
  by_unit: [{ team: 'หน่วยแม่โจ้', taken: 2, dispatched: 1, self_picked: 1, declined: 0, problems: 1,
              avg_min_report_to_accept: 4.5, avg_min_accept_to_arrive: 12 }],
  open_cases: [{ code: 'เชียงใหม่ · สันทราย · หนองหาร · 017', created_at: '2026-11-20T01:00:00Z', hazard_type: 'flood',
                 urgency: 5, status: 'dispatched', units: ['หน่วยแม่โจ้'] },
               { code: '=HYPERLINK("x")', created_at: '2026-11-20T02:00:00Z', hazard_type: 'flood', urgency: 3, status: 'pending', units: [] }],
};

test('R7a CSV: BOM for Excel, Thai labels, Bangkok times, formula injection blocked', () => {
  const csv = reportCsv(report);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('รับแจ้ง,5'));
  assert.ok(csv.includes('นำส่ง รพ.,1'));
  assert.ok(csv.includes('2026-11-20 08:00')); // 01:00Z = 08:00 Bangkok
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(!/\b0\d{9}\b/.test(csv)); // no phone numbers
});

test('R7a.7 text for a LINE group: totals + open cases, no personal data', () => {
  const t = reportText(report);
  assert.ok(t.includes('รับแจ้ง 5 · รับแล้ว 3 · รอหน่วย 2 · ปิดแล้ว 2'));
  assert.ok(t.includes('- เชียงใหม่ · สันทราย · หนองหาร · 017 · ส่งหน่วยแล้ว รอยืนยัน · หน่วยแม่โจ้'));
  assert.ok(t.includes('(ข้อมูล ณ เวลา 10:05)'));
});

test('mission token: 64 hex, only the hash is stored, links need a base url', () => {
  const { token, hash } = newMissionToken();
  assert.match(token, TOKEN_RE);
  assert.match(hash, TOKEN_RE);
  assert.notEqual(token, hash);
  assert.equal(hashMissionToken(token), hash);
  assert.equal(pageUrl('https://x.test/mission/', token), `https://x.test/mission/${token}`);
  assert.equal(pageUrl('https://x.test/track', 'ab'), 'https://x.test/track/ab');
  assert.equal(pageUrl(undefined, token), null);
});
