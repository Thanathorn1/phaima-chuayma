// Make the test unit "หน่วยทดสอบ (ทดสอบ)" ready for Donnie's /unit test on a real phone (20 Nov):
//  1) cancel any job still offered/requested to the test unit on a case that is not a test case
//  2) give the unit's existing leader row a NEW login (after all users were deleted, or to change the password)
//  3) optionally the same for one dispatcher row (only if you say y)
// The test cases themselves: supabase/scripts/seed_unit_test.sql (3 pending [DEMO] cases, no LINE id).
// Run on your own machine:
//   cd backend
//   npm run reset-test-unit
// Passwords are typed here and go only to Supabase Auth. Not stored, not printed. Send them 1-to-1.
// Uses SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY from .env.
import { createClient } from '@supabase/supabase-js';
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be in backend/.env');
  process.exit(1);
}
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
const fail = (msg) => {
  console.error(msg);
  process.exit(1);
};
const UNIT = 'หน่วยทดสอบ (ทดสอบ)';
const TEST_CASE = '[DEMO][ทดสอบหน่วย]%';

/** A phone (9–10 digits) becomes the dashboard's internal login, like /join does; anything else must be an email. */
function toLogin(raw) {
  const digits = raw.replace(/[\s-]/g, '');
  if (/^\d{9,10}$/.test(digits)) return { email: `${digits}@phone.phaima.local`, shown: `เบอร์ ${digits}` };
  const email = raw.trim().toLowerCase();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? { email, shown: email } : null;
}

/** New auth user (or new password if the email is still there), linked to the member row. */
async function relink(member, login, password) {
  const list = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (list.error) throw list.error;
  let user = list.data.users.find((u) => u.email === login.email);
  if (user) {
    const up = await db.auth.admin.updateUserById(user.id, { password });
    if (up.error) fail(`ตั้งรหัสใหม่ไม่ได้: ${up.error.message}`);
  } else {
    const created = await db.auth.admin.createUser({ email: login.email, password, email_confirm: true });
    if (created.error) fail(`สร้างบัญชีไม่ได้: ${created.error.message}`);
    user = created.data.user;
  }
  // a login belongs to one member: unlink it from any other row first
  await db.from('members').update({ auth_user_id: null }).eq('auth_user_id', user.id).neq('id', member.id);
  const { error } = await db.from('members').update({ auth_user_id: user.id, active: true }).eq('id', member.id);
  if (error) fail(`ผูกบัญชีไม่ได้: ${error.message}`);
}

// ─── find the unit + its leader ───────────────────────────
const { data: unit, error: uErr } = await db.from('teams').select('id, lat, lng, status').eq('name', UNIT).maybeSingle();
if (uErr) throw uErr;
if (!unit) fail(`ไม่มี "${UNIT}" · สร้างก่อนด้วย npm run make-test-unit`);
if (unit.lat === null || unit.lng === null) fail(`"${UNIT}" ยังไม่มีที่ตั้งฐาน`);
const { data: leader, error: lErr } = await db.from('members').select('id, name')
  .eq('team_id', unit.id).eq('role', 'leader').order('created_at').limit(1).maybeSingle();
if (lErr) throw lErr;
if (!leader) fail(`"${UNIT}" ไม่มีแถวหัวหน้า`);
const { data: dispatchers, error: dErr } = await db.from('members').select('id, name').eq('role', 'dispatcher').eq('active', true).order('created_at');
if (dErr) throw dErr;

// ─── 1) cancel jobs on cases that are not test cases ──────
const { data: open, error: oErr } = await db.from('case_dispatches')
  .select('id, status, case:cases!inner(code, raw_message)')
  .eq('team_id', unit.id).in('status', ['offered', 'requested', 'accepted', 'en_route', 'on_scene', 'transporting', 'problem']);
if (oErr) throw oErr;
const foreign = (open ?? []).filter((d) => !d.case.raw_message.startsWith('[DEMO][ทดสอบหน่วย]'));
for (const d of foreign) {
  if (!['offered', 'requested'].includes(d.status)) {
    console.log(`ข้าม: งาน ${d.case.code} สถานะ ${d.status} (รับไปแล้ว ต้องปิดจากหน้า /unit)`);
    continue;
  }
  if (!dispatchers?.length) fail('ไม่มีแถว dispatcher สำหรับยกเลิกงาน');
  const { error } = await db.rpc('cancel_dispatch', {
    p_operator_id: dispatchers[0].id, p_dispatch_id: d.id, p_reason: 'ยกเลิก: หน่วยทดสอบ ไม่ใช่เคสทดสอบ',
  });
  console.log(error ? `ยกเลิกงาน ${d.case.code} ไม่ได้: ${error.message}` : `ยกเลิกงาน ${d.case.code} แล้ว (เคสกลับไปรอหน่วย)`);
}
if (unit.status !== 'available') await db.from('teams').update({ status: 'available' }).eq('id', unit.id);

// ─── 2) + 3) logins ──────────────────────────────────────
const rl = createInterface({ input: stdin, output: stdout });
const ask = async (q, def = '') => (await rl.question(def ? `${q} [${def}]: ` : `${q}: `)).trim() || def;
const ldLogin = toLogin(await ask(`เบอร์หรืออีเมลของ "${leader.name}"`, 'unit-test@test.local'));
const ldPw = await ask('รหัสผ่านใหม่ (อย่างน้อย 8 ตัว ห้ามใช้รหัสที่เคยวางในแชท)');
let op = null;
if (dispatchers?.length && (await ask('ตั้งบัญชี กอ.ปภ. ด้วยไหม (y/n)', 'n')).toLowerCase() === 'y') {
  dispatchers.forEach((d, i) => console.log(`  ${i + 1}) ${d.name}`));
  const pick = dispatchers[Number(await ask('เลือกแถว', '1')) - 1];
  const login = toLogin(await ask('อีเมล กอ.ปภ.', 'dispatcher-test@test.local'));
  const pw = await ask('รหัสผ่านใหม่ กอ.ปภ. (อย่างน้อย 8 ตัว)');
  op = { pick, login, pw };
}
rl.close();
if (!ldLogin) fail('เบอร์หรืออีเมลไม่ถูกต้อง');
if (ldPw.length < 8 || (op && op.pw.length < 8)) fail('รหัสผ่านต้องมีอย่างน้อย 8 ตัว');
if (op && (!op.pick || !op.login)) fail('เลือกแถวหรืออีเมล กอ.ปภ. ไม่ถูกต้อง');

await relink(leader, ldLogin, ldPw);
console.log(`หัวหน้า "${leader.name}" เข้าระบบด้วย ${ldLogin.shown}`);
if (op) {
  await relink(op.pick, op.login, op.pw);
  console.log(`กอ.ปภ. "${op.pick.name}" เข้าระบบด้วย ${op.login.shown}`);
}

const { count } = await db.from('cases').select('id', { count: 'exact', head: true })
  .like('raw_message', TEST_CASE).eq('status', 'pending');
console.log(`\nเคสทดสอบที่รอหน่วย: ${count ?? 0} เคส${(count ?? 0) < 2 ? ' · รัน seed_unit_test.sql เพื่อทำใหม่' : ''}`);
console.log('ส่งเบอร์/อีเมลและรหัสให้ผู้ทดสอบทาง LINE ส่วนตัว');
