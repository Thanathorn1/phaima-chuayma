// Test accounts for trying the unit screen (/unit) and the กอ.ปภ. screen against the real API (Donnie, 20 Nov).
// Makes: 1 dispatcher account + 1 unit "หน่วยทดสอบ (ทดสอบ)" (4 people, 2 boats) + its leader account.
// Run once, on your own machine:
//   cd backend
//   npm run make-test-unit
// Passwords are typed here and go only to Supabase Auth / the API. Not stored, not printed.
// Send them to the tester 1-to-1, never in the group.
// Uses SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY from .env.
// API: production by default; set TEST_API=http://localhost:3001/api to use a local backend.
import { createClient } from '@supabase/supabase-js';
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';

const API = process.env.TEST_API ?? 'https://phaima-api.vercel.app/api';
const { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY } = process.env;
for (const [k, v] of Object.entries({ SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY })) {
  if (!v) {
    console.error(`${k} must be in backend/.env`);
    process.exit(1);
  }
}
const opts = { auth: { autoRefreshToken: false, persistSession: false } };
const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, opts);
const anon = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, opts);

const UNIT_NAME = 'หน่วยทดสอบ (ทดสอบ)';
const fail = (msg) => {
  console.error(msg);
  process.exit(1);
};
const emailOk = (e) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);

async function call(method, path, token, body) {
  const res = await fetch(API + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, body: json };
}

// stop early if the unit already exists (run once)
const { data: existing, error: exErr } = await admin.from('teams').select('id').eq('name', UNIT_NAME).limit(1).maybeSingle();
if (exErr) throw exErr;
if (existing) fail(`มี "${UNIT_NAME}" อยู่แล้ว (id ${existing.id}) ไม่สร้างซ้ำ`);

console.log(`API: ${API}`);
const rl = createInterface({ input: stdin, output: stdout });
const ask = async (q, def = '') => (await rl.question(def ? `${q} [${def}]: ` : `${q}: `)).trim() || def;
const opEmail = (await ask('อีเมลเจ้าหน้าที่ กอ.ปภ. ทดสอบ', 'dispatcher-test@test.local')).toLowerCase();
const opPw = await ask('รหัสผ่านเจ้าหน้าที่ (อย่างน้อย 8 ตัว)');
const ldEmail = (await ask('อีเมลหัวหน้าหน่วยทดสอบ', 'unit-test@test.local')).toLowerCase();
const ldPw = await ask('รหัสผ่านหัวหน้าหน่วย (อย่างน้อย 8 ตัว)');
rl.close();
if (!emailOk(opEmail) || !emailOk(ldEmail) || opEmail === ldEmail) fail('อีเมลไม่ถูกต้อง หรือใช้อีเมลเดียวกันทั้ง 2 บัญชี');
if (opPw.length < 8 || ldPw.length < 8) fail('รหัสผ่านต้องมีอย่างน้อย 8 ตัว');

// 1) dispatcher (same as make-dispatcher)
const { data: center, error: cErr } = await admin.from('command_centers').select('id, name').order('created_at').limit(1).single();
if (cErr) throw cErr;
let { data: holder, error } = await admin.from('teams').select('id').eq('kind', 'command').eq('command_center_id', center.id).limit(1).maybeSingle();
if (error) throw error;
if (!holder) {
  ({ data: holder, error } = await admin.from('teams')
    .insert({ name: center.name, kind: 'command', status: 'available', capabilities: [], command_center_id: center.id })
    .select('id').single());
  if (error) throw error;
}
const created = await admin.auth.admin.createUser({ email: opEmail, password: opPw, email_confirm: true });
if (created.error) fail(`สร้างบัญชีเจ้าหน้าที่ไม่ได้: ${created.error.message}`);
const { error: mErr } = await admin.from('members').insert({
  team_id: holder.id, name: 'เจ้าหน้าที่ทดสอบ (ทดสอบ)', role: 'dispatcher', auth_user_id: created.data.user.id, command_center_id: center.id,
});
if (mErr) {
  await admin.auth.admin.deleteUser(created.data.user.id);
  fail(`ผูกบัญชีเจ้าหน้าที่กับศูนย์ไม่ได้: ${mErr.message}`);
}
console.log(`1/3 เจ้าหน้าที่ ${opEmail} ของ "${center.name}"`);

// 2) the dispatcher registers the unit through the API (same path the กอ.ปภ. screen uses)
const signIn = await anon.auth.signInWithPassword({ email: opEmail, password: opPw });
if (signIn.error) fail(`ล็อกอินเจ้าหน้าที่ไม่ได้: ${signIn.error.message}`);
const reg = await call('POST', '/command/teams', signIn.data.session.access_token, {
  name: UNIT_NAME, org_name: 'หน่วยงานทดสอบ (ทดสอบ)', people_total: 4,
  equipment: [{ item: 'boat', qty: 2 }], lat: 18.79, lng: 98.99, leader_name: 'หัวหน้าหน่วยทดสอบ (ทดสอบ)',
});
if (reg.status !== 201) fail(`ลงทะเบียนหน่วยไม่ได้ (${reg.status}): ${JSON.stringify(reg.body)} · บัญชีเจ้าหน้าที่สร้างแล้ว`);
console.log(`2/3 ลงทะเบียน "${UNIT_NAME}" · ${reg.body.capacity?.label ?? ''}`);

// 3) the leader joins with the one-time code, so the tester only needs an email + password
const joined = await call('POST', '/join', undefined, { join_code: reg.body.join_code, email: ldEmail, password: ldPw });
if (joined.status !== 201) {
  fail(`หัวหน้าเข้าร่วมไม่ได้ (${joined.status}): ${JSON.stringify(joined.body)}\n` +
    `ใช้รหัสเข้าร่วม ${reg.body.join_code} ที่หน้า /join แทนได้ (ใช้ได้ครั้งเดียว)`);
}
console.log(`3/3 หัวหน้า ${ldEmail} เข้าร่วมหน่วยแล้ว`);
console.log(`\nเสร็จ ส่งให้ผู้ทดสอบทาง LINE ส่วนตัว:\n  กอ.ปภ.: ${opEmail} + รหัสที่พิมพ์ไว้\n  หัวหน้าหน่วย: ${ldEmail} + รหัสที่พิมพ์ไว้`);
