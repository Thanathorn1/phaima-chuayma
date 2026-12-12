// Create a กอ.ปภ. dispatcher account (.kiro/specs/command-center R1). Run once per person, on your own machine:
//   cd backend
//   npm run make-dispatcher
// Uses SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY from .env. The password is typed here and goes only to
// Supabase Auth; it is not stored or printed. Never paste it in a chat.
import { createClient } from '@supabase/supabase-js';
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be in backend/.env');
  process.exit(1);
}
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
const rl = createInterface({ input: stdin, output: stdout });
const ask = async (q, def = '') => (await rl.question(def ? `${q} [${def}]: ` : `${q}: `)).trim() || def;

const name = await ask('ชื่อเจ้าหน้าที่ กอ.ปภ.');
const email = (await ask('อีเมลสำหรับล็อกอิน')).toLowerCase();
const password = await ask('รหัสผ่าน (อย่างน้อย 8 ตัว)');
rl.close();
if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || password.length < 8) {
  console.error('ต้องมีชื่อ, อีเมลที่ถูกต้อง และรหัสผ่านอย่างน้อย 8 ตัว');
  process.exit(1);
}

// the pilot centre (R0) and the internal "command" row that holds its staff
const { data: center, error: cErr } = await db.from('command_centers').select('id, name').order('created_at').limit(1).single();
if (cErr) throw cErr;
let { data: holder, error } = await db.from('teams').select('id').eq('kind', 'command').eq('command_center_id', center.id).limit(1).maybeSingle();
if (error) throw error;
if (!holder) {
  ({ data: holder, error } = await db.from('teams')
    .insert({ name: center.name, kind: 'command', status: 'available', capabilities: [], command_center_id: center.id })
    .select('id').single());
  if (error) throw error;
}

const created = await db.auth.admin.createUser({ email, password, email_confirm: true });
if (created.error) {
  console.error(`สร้างบัญชีไม่ได้: ${created.error.message}`);
  process.exit(1);
}
const { error: mErr } = await db.from('members').insert({
  team_id: holder.id, name, role: 'dispatcher', auth_user_id: created.data.user.id, command_center_id: center.id,
});
if (mErr) {
  await db.auth.admin.deleteUser(created.data.user.id);
  console.error(`ผูกบัญชีกับศูนย์ไม่ได้: ${mErr.message}`);
  process.exit(1);
}
console.log(`เสร็จ: ${email} เป็นเจ้าหน้าที่ของ "${center.name}" ล็อกอินที่ dashboard ได้เลย`);
