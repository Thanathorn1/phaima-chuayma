import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromUpdate, isHiddenUpdate, mergeChat } from '../src/media/chat.ts';

const up = (id: string, note: string | null, at: string, team: string | null = 'ทีม 3', member = 'สมชาย') => ({
  id, note, created_at: at, member_id: 'm1', member: { name: member }, team: team ? { name: team } : null,
});
const media = (id: string, kind: 'photo' | 'video' | 'note', at: string, by_reporter = false) => ({
  id, kind, note: kind === 'note' ? 'ข้อความ' : null, sender: by_reporter ? 'ผู้แจ้ง' : 'หน่วย ทีม 3', by_reporter,
  team_name: by_reporter ? null : 'ทีม 3', member_id: by_reporter ? null : 'm1', content_type: kind === 'photo' ? 'image/jpeg' : null,
  created_at: at, url: kind === 'note' ? null : 'https://x/signed?token=1',
});

test('chat: status lines from the SQL functions are "status", free text is "note"', () => {
  assert.equal(fromUpdate(up('1', '[ถึงแล้ว] เรือจอดหน้าบ้าน', '2026-11-21T01:00:00Z'))?.type, 'status');
  assert.equal(fromUpdate(up('2', '[จบงาน] นำส่งโรงพยาบาลแล้ว → รพ.นครพิงค์', '2026-11-21T01:00:00Z'))?.type, 'status');
  assert.equal(fromUpdate(up('3', 'ขอกำลังเสริม · ต้องการ: เรือเพิ่ม', '2026-11-21T01:00:00Z'))?.type, 'status');
  assert.equal(fromUpdate(up('4', 'น้ำแรงมาก เข้าทางซอยข้าง', '2026-11-21T01:00:00Z'))?.type, 'note');
});

test('chat: GPS pings and empty notes are hidden; sender says the unit and the person', () => {
  assert.equal(isHiddenUpdate('ตำแหน่งล่าสุด 18.79, 98.99'), true);
  assert.equal(isHiddenUpdate(null), true);
  assert.equal(fromUpdate(up('5', '   ', '2026-11-21T01:00:00Z')), null);
  assert.equal(fromUpdate(up('6', 'ok', '2026-11-21T01:00:00Z'))?.sender, 'หน่วย ทีม 3 · สมชาย');
  assert.equal(fromUpdate(up('7', 'ok', '2026-11-21T01:00:00Z', null, 'เจ้าหน้าที่ศูนย์'))?.sender, 'เจ้าหน้าที่ศูนย์');
});

test('chat: updates and media merge oldest first, ids say where they came from', () => {
  const out = mergeChat(
    [up('a', '[ออกเดินทาง]', '2026-11-21T01:00:00Z'), up('b', 'ตำแหน่งล่าสุด x', '2026-11-21T01:01:00Z'), up('c', '[ถึงแล้ว]', '2026-11-21T01:10:00Z')],
    [media('p', 'photo', '2026-11-21T00:55:00Z', true), media('v', 'video', '2026-11-21T01:05:00Z')],
  );
  assert.deepEqual(out.map((x) => x.id), ['m:p', 'u:a', 'm:v', 'u:c']);
  assert.equal(out[0].sender, 'ผู้แจ้ง');
  assert.equal(out[0].by_reporter, true);
  assert.equal(out[2].type, 'video');
  assert.ok(out[2].url);
});
