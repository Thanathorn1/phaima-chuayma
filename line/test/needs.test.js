import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GROUPS, readNeeds } from '../lib/needs.js';
import { parseReport } from '../api/report.js';

test('needs: every chip in the form matches lib/needs.js (group, key, label, single/multi)', () => {
  const html = readFileSync(new URL('../public/report/index.html', import.meta.url), 'utf8');
  const chips = [...html.matchAll(/data-g="(\w+)" data-k="(\w+)"( data-one)? aria-pressed="false">([^<]+)</g)];
  const seen = new Set();
  for (const [, g, k, one, label] of chips) {
    assert.equal(GROUPS[g]?.items[k], label, `${g}.${k}`);
    assert.equal(Boolean(one), !GROUPS[g].multi, `${g}.${k} data-one`); // pick-one groups carry data-one
    seen.add(`${g}.${k}`);
  }
  for (const [g, def] of Object.entries(GROUPS)) for (const k of Object.keys(def.items)) assert.ok(seen.has(`${g}.${k}`), `missing chip ${g}.${k}`);
});

test('needs: builds lines, drops unknown keys, maps vulnerable codes', () => {
  const r = readNeeds({
    situation: ['flood', 'trapped', 'flood', 'hack'],
    water: ['chest', 'roof'],
    help: 'stay',
    supplies: ['food', 'drink'],
    people: ['elderly', 'pets', 'injured'],
    hazards: ['snake'],
    evil: ['x'],
  });
  assert.deepEqual(r.lines, [
    'เหตุ: น้ำท่วม, ติดอยู่ออกไม่ได้ · ระดับน้ำถึงอก',
    'ต้องการ: ไม่อพยพ ขอแค่ของ',
    'ของที่ขาด: อาหาร, น้ำดื่ม',
    'ผู้ที่ต้องดูแลพิเศษ: ผู้สูงอายุ, มีสัตว์เลี้ยง, มีคนบาดเจ็บ',
    'ทีมต้องระวัง: งู/สัตว์มีพิษ',
  ]);
  assert.deepEqual(r.vulnerable, ['elderly']);
  assert.deepEqual(readNeeds(null).lines, []);
  assert.deepEqual(readNeeds({ situation: 'flood"; drop' }).lines, []);
});

test('needs: supply labels do not trip the backend vulnerable keywords', () => {
  // copy of the backend keyword fallback (backend/src/integrations/classify.service.ts)
  const VULN = /เด็ก|ทารก|ลูก|ผู้สูงอายุ|คนแก่|คนชรา|ยาย|ปู่|ติดเตียง|เดินไม่ได้|ตั้งครรภ์|ท้องแก่|คนท้อง|พิการ|วีลแชร์/;
  const HAZARD = /ไฟไหม้|ไฟป่า|เพลิง|แผ่นดินไหว|ตึกถล่ม|อาคารถล่ม|ดินถล่ม/;
  for (const g of ['situation', 'water', 'help', 'supplies', 'hazards']) {
    for (const label of Object.values(GROUPS[g].items)) {
      assert.ok(!VULN.test(label), `${g}: ${label}`);
      assert.ok(!HAZARD.test(label), `${g}: ${label}`);
    }
  }
});

test('parseReport: chips alone are enough; text goes first', () => {
  const base = { lat: 18.79, lng: 98.98, reporter_type: 'self', phone: '0812345678' };
  assert.ok(parseReport({ ...base, message: '' }).error);
  const a = parseReport({ ...base, message: '', needs: { help: ['evacuate'], people: ['bedridden', 'child'] } });
  assert.equal(a.error, undefined);
  assert.equal(a.value.message.split('\n')[0], 'ต้องการ: อยากอพยพออก');
  assert.deepEqual(a.value.vulnerable, ['bedridden', 'child']);
  const b = parseReport({ ...base, message: 'ยายอยู่ชั้นล่าง', needs: { situation: ['flood'] } });
  assert.deepEqual(b.value.message.split('\n').slice(0, 2), ['ยายอยู่ชั้นล่าง', 'เหตุ: น้ำท่วม']);
  assert.equal(b.value.vulnerable, undefined);
});
