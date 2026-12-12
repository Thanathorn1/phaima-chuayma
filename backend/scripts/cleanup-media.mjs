// Remove photo/video files in the private "case-media" bucket whose case no longer exists
// (deleting a case in SQL removes its case_media rows, but not the files in Storage).
// Run after cleanup_e2e.sql / cleanup_demo.sql / cleanup_test_21nov.sql:
//   cd backend
//   npm run cleanup-media                 (only prints what it would remove)
//   npm run cleanup-media -- --yes        (removes)
// Optional: --case <uuid> also removes that case first, only if it is an [E2E] test case.
// Uses SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY from .env.
import { createClient } from '@supabase/supabase-js';

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be in backend/.env');
  process.exit(1);
}
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
const BUCKET = 'case-media';
const yes = process.argv.includes('--yes');
const caseArg = process.argv[process.argv.indexOf('--case') + 1];

if (process.argv.includes('--case')) {
  if (!/^[0-9a-f-]{36}$/.test(caseArg ?? '')) throw new Error('--case needs a case id');
  if (yes) {
    const { data, error } = await db.from('cases').delete().eq('id', caseArg).like('raw_message', '[E2E%').select('id');
    if (error) throw error;
    console.log(data.length ? `removed [E2E] case ${caseArg}` : `case ${caseArg} is not an [E2E] case, kept`);
  }
}

// folders in the bucket = case ids
const { data: folders, error } = await db.storage.from(BUCKET).list('', { limit: 1000 });
if (error) throw error;
const ids = folders.map((f) => f.name).filter((n) => /^[0-9a-f-]{36}$/.test(n));
const { data: live, error: cErr } = ids.length
  ? await db.from('cases').select('id').in('id', ids)
  : { data: [], error: null };
if (cErr) throw cErr;
const keep = new Set(live.map((c) => c.id));

let files = 0;
for (const id of ids.filter((i) => !keep.has(i))) {
  const { data: objs } = await db.storage.from(BUCKET).list(id, { limit: 1000 });
  const paths = (objs ?? []).map((o) => `${id}/${o.name}`);
  files += paths.length;
  if (yes && paths.length) await db.storage.from(BUCKET).remove(paths);
  console.log(`${yes ? 'removed' : 'would remove'} ${paths.length} file(s) of deleted case ${id}`);
}
console.log(`${ids.length - keep.size} deleted case folder(s), ${files} file(s)${yes ? ' removed' : ' · add --yes to remove'}`);
