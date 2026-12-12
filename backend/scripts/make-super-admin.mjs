// Give the super admin right (the /admin page and API) to an account that already exists. Run on your own machine:
//   cd backend
//   npm run make-super-admin
// Uses SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY from .env. No password is asked or printed.
// The right lives in the table `super_admins` (only the backend can read it); the API checks it on every /admin call.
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
const who = (await rl.question('อีเมล หรือเบอร์โทรที่ใช้ล็อกอิน: ')).trim();
rl.close();

// a phone login is stored as <digits>@phone.phaima.local (backend/src/team/phone-login.ts)
const digits = who.replace(/\D/g, '');
const email = who.includes('@') ? who.toLowerCase() : /^\d{9,10}$/.test(digits) ? `${digits}@phone.phaima.local` : '';
if (!email) {
  console.error('ใส่อีเมล หรือเบอร์โทร 9-10 หลัก');
  process.exit(1);
}

let user = null;
for (let page = 1; page <= 20 && !user; page++) {
  const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw error;
  user = data.users.find((u) => u.email?.toLowerCase() === email) ?? null;
  if (data.users.length < 1000) break;
}
if (!user) {
  console.error('ไม่พบบัญชีนี้ ต้องสมัครหรือสร้างบัญชีก่อน (ล็อกอินที่ dashboard ได้แล้ว) แล้วค่อยรันอีกครั้ง');
  process.exit(1);
}
const { error } = await db.from('super_admins').upsert({ auth_user_id: user.id, note: 'make-super-admin' });
if (error) throw error;
console.log(`เสร็จ: ${email} เป็น super admin แล้ว เข้าที่ /admin ได้ (ออกจากระบบแล้วเข้าใหม่ถ้าเปิดค้างไว้)`);
