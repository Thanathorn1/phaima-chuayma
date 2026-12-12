// End-to-end test against a running backend and the real Supabase project.
// Run from backend/:  node --env-file=.env scripts/e2e.mjs
// Needs in .env: SUPABASE_URL, SUPABASE_ANON_KEY (publishable key), INTAKE_API_KEY, RELAY_API_KEY.
// Asks for the test users' passwords in the terminal. Creates test cases and beacon rows (fake data).
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { bytesToHex, encodeBeacon } from '../src/beacons/beacon-codec.ts';

const API = process.env.E2E_API ?? `http://localhost:${process.env.PORT ?? 3001}/api`;
const { SUPABASE_URL, SUPABASE_ANON_KEY, INTAKE_API_KEY, RELAY_API_KEY } = process.env;
for (const [k, v] of Object.entries({ SUPABASE_URL, SUPABASE_ANON_KEY, INTAKE_API_KEY, RELAY_API_KEY })) {
  if (!v) {
    console.error(`missing ${k} in .env`);
    process.exit(1);
  }
}

let failed = 0;
const skipped = [];
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  → ${detail}`}`);
  if (!ok) failed++;
}
function skip(name, reason) {
  console.log(`SKIP  ${name}  → ${reason}`);
  skipped.push(name);
}

/** Service-role REST call straight to Supabase (bypasses the API). Only used when the API rejects our key. */
async function adminInsert(table, row) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY missing in .env (needed for the fallback)');
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
    method: 'POST',
    headers: {
      apikey: key,
      ...(key.startsWith('sb_') ? {} : { authorization: `Bearer ${key}` }),
      'content-type': 'application/json',
      prefer: 'return=representation',
    },
    body: JSON.stringify(row),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`admin insert into ${table} failed: ${res.status} ${JSON.stringify(json)}`);
  return json[0];
}

/** Service-role PATCH (test setup only, e.g. ageing a join code). `filter` is a PostgREST query like id=eq.<uuid>. */
async function adminPatch(table, filter, patch) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY missing in .env');
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${filter}`, {
    method: 'PATCH',
    headers: {
      apikey: key,
      ...(key.startsWith('sb_') ? {} : { authorization: `Bearer ${key}` }),
      'content-type': 'application/json',
    },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error(`admin patch ${table} failed: ${res.status} ${await res.text()}`);
}

async function call(method, path, { token, headers = {}, body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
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

async function signIn(email, password) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: SUPABASE_ANON_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`sign-in failed for ${email}: ${json.error_description ?? json.msg ?? res.status}`);
  return json.access_token;
}

// Passwords: from E2E_PW_LEADER_A / E2E_PW_LEADER_B / E2E_PW_MEMBER_A if set (for unattended runs),
// otherwise asked in the terminal. Never put them in .env or commit them.
const users = [
  ['leader-a@test.local', 'E2E_PW_LEADER_A'],
  ['leader-b@test.local', 'E2E_PW_LEADER_B'],
  ['member-a@test.local', 'E2E_PW_MEMBER_A'],
];
const tokens = {};
const needPrompt = users.some(([, envKey]) => !process.env[envKey]);
const rl = needPrompt ? createInterface({ input: stdin, output: stdout }) : null;
if (rl) console.log('Passwords are only sent to Supabase Auth. Press Enter to reuse the previous one.');
let last = '';
for (const [email, envKey] of users) {
  const pw = process.env[envKey] || (rl ? (await rl.question(`password for ${email}: `)) || last : '');
  last = pw;
  tokens[email] = await signIn(email, pw);
}
rl?.close();
console.log(`API: ${API}`);
const A = tokens['leader-a@test.local'];
const B = tokens['leader-b@test.local'];
const M = tokens['member-a@test.local'];

// ─── health + auth ────────────────────────────────────────
check('health', (await call('GET', '/health')).status === 200);
check('member can read the queue', (await call('GET', '/cases', { token: M })).status === 200);

// ─── create ───────────────────────────────────────────────
const created = await call('POST', '/cases', {
  headers: { 'x-intake-key': INTAKE_API_KEY },
  body: {
    line_user_id: `Ue2e${randomBytes(4).toString('hex')}`,
    message: '[E2E TEST] ติดอยู่บนหลังคา น้ำท่วม มีเด็ก 2 คน',
    lat: 18.7097,
    lng: 99.0386,
  },
});
let id;
if (created.status === 401) {
  // The deployed API has a different INTAKE_API_KEY than this .env. Create the case in Supabase directly
  // so the staff flow below still runs against the API.
  const reason = 'API rejected INTAKE_API_KEY from .env (deployed key differs)';
  skip('create case → 201 pending', reason);
  skip('classify fallback → flood, urgency ≥ 4', reason);
  const row = await adminInsert('cases', {
    raw_message: '[E2E TEST] ติดอยู่บนหลังคา น้ำท่วม มีเด็ก 2 คน (created directly, intake key mismatch)',
    hazard_type: 'flood', urgency: 5, lat: 18.7097, lng: 99.0386, vulnerable: ['child'], credibility: 'medium',
  });
  await adminInsert('case_sources', { case_id: row.id, channel: 'line', raw_message: row.raw_message });
  id = row.id;
} else {
  check('create case → 201 pending', created.status === 201 && created.body.status === 'pending', JSON.stringify(created.body));
  check('classify fallback → flood, urgency ≥ 4', created.body.hazard_type === 'flood' && created.body.urgency >= 4,
    `${created.body.hazard_type} / ${created.body.urgency}`);
  check('case title is never classify debug text', !/urgency|keyword|gemini/i.test(created.body.summary ?? ''),
    String(created.body.summary));
  id = created.body.id;

  // ─── reporter fields (Film 18 Nov) ──────────────────────
  const intakeKey = { 'x-intake-key': INTAKE_API_KEY };
  const withReporter = await call('POST', '/cases', {
    headers: intakeKey,
    body: {
      line_user_id: `Ue2e${randomBytes(4).toString('hex')}`,
      message: '[E2E TEST] แม่ติดเตียง น้ำถึงเอว\n(แจ้งแทนผู้ประสบภัย)',
      lat: 18.7883, lng: 98.9853,
      reporter_type: 'on_behalf', reporter_contact: '081-234-5678', address: '  [E2E] ซอยทดสอบ อ.เมือง  ',
    },
  });
  const wr = withReporter.body ?? {};
  check('reporter fields stored (type, phone without dashes, trimmed address)',
    withReporter.status === 201 && wr.reporter_type === 'on_behalf' && wr.reporter_contact === '0812345678' &&
      wr.address === '[E2E] ซอยทดสอบ อ.เมือง' &&
      // title = first line, or a readable classify summary when there is one (production gets the latter)
      typeof wr.summary === 'string' && wr.summary.length > 0 && !wr.summary.includes('\n') && !/\[(keyword|gemini)\]/i.test(wr.summary),
    JSON.stringify(wr));
  const badPhone = await call('POST', '/cases', {
    headers: intakeKey,
    body: { line_user_id: 'Ue2e-badphone', message: '[E2E TEST] bad phone', lat: 18.7, lng: 98.9, reporter_contact: '12ab' },
  });
  check('bad phone → 400, no case', badPhone.status === 400, `${badPhone.status} ${JSON.stringify(badPhone.body)}`);
  const noAddress = await call('POST', '/cases', {
    headers: intakeKey,
    body: { line_user_id: `Ue2e${randomBytes(4).toString('hex')}`, message: '[E2E TEST] ไม่มีที่อยู่', lat: 18.79, lng: 98.99, address: '' },
  });
  check('no address → case still created (address from Longdo or null)', noAddress.status === 201,
    `${noAddress.status} ${JSON.stringify(noAddress.body)}`);
}

// ─── accept rules ─────────────────────────────────────────
const byMember = await call('POST', `/cases/${id}/accept`, { token: M });
check('member accept → 403 NOT_LEADER', byMember.status === 403 && byMember.body.code === 'NOT_LEADER', JSON.stringify(byMember.body));

const [ra, rb] = await Promise.all([
  call('POST', `/cases/${id}/accept`, { token: A }),
  call('POST', `/cases/${id}/accept`, { token: B }),
]);
const statuses = [ra.status, rb.status].sort();
check('two leaders accept at once → one 200, one 409', statuses[0] === 200 && statuses[1] === 409,
  `${ra.status} ${JSON.stringify(ra.body)} / ${rb.status} ${JSON.stringify(rb.body)}`);
const loser409 = ra.status === 409 ? ra : rb;
check('loser gets ALREADY_TAKEN', loser409.body.code === 'ALREADY_TAKEN', JSON.stringify(loser409.body));
const [lead, other] = ra.status === 200 ? [A, B] : [B, A];

// ─── backup / join ────────────────────────────────────────
check('non-lead leader cannot request backup',
  (await call('POST', `/cases/${id}/backup`, { token: other, body: { backup_note: 'x' } })).status === 403);
check('join before backup → 409 NO_BACKUP_REQUEST',
  (await call('POST', `/cases/${id}/join`, { token: other })).body.code === 'NO_BACKUP_REQUEST');
const backup = await call('POST', `/cases/${id}/backup`, { token: lead, body: { backup_note: 'ต้องการเรือเพิ่ม' } });
check('lead requests backup → in_progress', backup.status === 200 && backup.body.status === 'in_progress', JSON.stringify(backup.body));
const join = await call('POST', `/cases/${id}/join`, { token: other });
check('other team joins → support', join.status === 200 && join.body.role === 'support', JSON.stringify(join.body));
const join2 = await call('POST', `/cases/${id}/join`, { token: other });
check('join again → 409 ALREADY_JOINED', join2.status === 409 && join2.body.code === 'ALREADY_JOINED', JSON.stringify(join2.body));

// ─── assign / updates (team 3 = leader-a + member-a is on the case either way) ──
const list = await call('GET', '/cases?status=in_progress', { token: M });
const row = Array.isArray(list.body) ? list.body.find((c) => c.id === id) : null;
check('list shows 2 teams on the case', row?.case_units?.length === 2, JSON.stringify(row?.case_units));

const memberId = await (async () => {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/members?select=id&name=eq.${encodeURIComponent('สมาชิกทีม 3')}`, {
    headers: { apikey: SUPABASE_ANON_KEY, authorization: `Bearer ${M}` },
  });
  const rows = await res.json();
  return rows[0]?.id;
})();
check('member row readable under RLS', Boolean(memberId));
const assign = await call('POST', `/cases/${id}/assign`, { token: A, body: { member_id: memberId } });
check('leader-a assigns member-a', assign.status === 200, JSON.stringify(assign.body));
check('member cannot assign', (await call('POST', `/cases/${id}/assign`, { token: M, body: { member_id: memberId } })).status === 403);
const upd = await call('POST', `/cases/${id}/updates`, { token: M, body: { note: '[E2E] ถึงจุดเกิดเหตุแล้ว' } });
check('member posts update → 201', upd.status === 201, JSON.stringify(upd.body));

// ─── RLS: clients cannot write or call the functions directly ──
const direct = await fetch(`${SUPABASE_URL}/rest/v1/rpc/accept_case`, {
  method: 'POST',
  headers: { apikey: SUPABASE_ANON_KEY, authorization: `Bearer ${M}`, 'content-type': 'application/json' },
  body: JSON.stringify({ p_case_id: id, p_member_id: memberId }),
});
check('client cannot call accept_case directly', direct.status === 401 || direct.status === 403 || direct.status === 404,
  String(direct.status));
const directWrite = await fetch(`${SUPABASE_URL}/rest/v1/cases?id=eq.${id}`, {
  method: 'PATCH',
  headers: { apikey: SUPABASE_ANON_KEY, authorization: `Bearer ${M}`, 'content-type': 'application/json', prefer: 'return=representation' },
  body: JSON.stringify({ status: 'done' }),
});
const changed = directWrite.ok ? await directWrite.json() : [];
check('client cannot update cases directly', !directWrite.ok || changed.length === 0, `${directWrite.status} ${JSON.stringify(changed)}`);

// ─── close ────────────────────────────────────────────────
check('support leader cannot close', (await call('POST', `/cases/${id}/close`, { token: other })).status === 403);
const close = await call('POST', `/cases/${id}/close`, { token: lead });
check('lead closes → done', close.status === 200 && close.body.status === 'done', JSON.stringify(close.body));
check('close again → 409', (await call('POST', `/cases/${id}/close`, { token: lead })).status === 409);

// ─── beacons ──────────────────────────────────────────────
const userId = randomBytes(4).toString('hex');
const now = Math.floor(Date.now() / 1000);
const pkt = (status, ts, lat) =>
  bytesToHex(encodeBeacon({ userId, lat, lng: 98.98, status, timestamp: ts, battery: 55 }));
const relay = (relayId, payloads) =>
  call('POST', '/beacons/sync', {
    headers: { 'x-relay-key': RELAY_API_KEY },
    body: { relay_id: relayId, reports: payloads.map((payload) => ({ payload, seen_at: new Date().toISOString(), rssi: -85 })) },
  });

const beaconChecks = [
  'beacon status 3 → accepted 1, case created',
  'same packet from another relay → duplicate',
  'newer packet → updates the same case',
  'exactly one open case for the beacon',
  'case has the latest position, needs_review',
];
const p1 = pkt(3, now - 120, 18.79);
const s1 = await relay('e2e-relay-0001', [p1]);
if (s1.status === 401) {
  for (const name of beaconChecks) skip(name, 'API rejected RELAY_API_KEY from .env (deployed key differs)');
} else {
  check(beaconChecks[0], s1.body.accepted === 1 && s1.body.cases_created === 1, JSON.stringify(s1.body));
  const s2 = await relay('e2e-relay-0002', [p1]);
  check(beaconChecks[1], s2.body.duplicates === 1 && s2.body.accepted === 0, JSON.stringify(s2.body));
  const s3 = await relay('e2e-relay-0002', [pkt(3, now - 30, 18.7905)]);
  check(beaconChecks[2], s3.body.cases_updated === 1 && s3.body.cases_created === 0, JSON.stringify(s3.body));

  const pending = await call('GET', '/cases?status=pending', { token: M });
  const beaconCases = Array.isArray(pending.body) ? pending.body.filter((c) => c.beacon_user_id === userId) : [];
  check(beaconChecks[3], beaconCases.length === 1, String(beaconCases.length));
  check(beaconChecks[4],
    beaconCases[0]?.lat === 18.7905 && beaconCases[0]?.credibility === 'needs_review', JSON.stringify(beaconCases[0]));
}

// ─── submission M12 · hazard profiles ─────────────────────
const prof = await call('GET', '/hazard-profiles', { token: M });
const flood = Array.isArray(prof.body) ? prof.body.find((p) => p.hazard_type === 'flood') : null;
const quake = Array.isArray(prof.body) ? prof.body.find((p) => p.hazard_type === 'earthquake') : null;
check('M12 hazard profiles: flood needs a boat, earthquake dedup 30 m',
  flood?.required_capabilities?.includes('boat') && quake?.dedup_radius_m === 30 && Array.isArray(flood?.questions),
  JSON.stringify(prof.body));

const intake = (body) => call('POST', '/cases', { headers: { 'x-intake-key': INTAKE_API_KEY }, body });
const intakeOk = (await intake({ line_user_id: 'Ue2e-probe', message: '[E2E TEST] probe', lat: 1, lng: 1 })).status === 201;
const subChecks = [
  'M7 member cannot declare a zone', 'M7 leader declares a zone', 'M7 unknown-hazard case inside zone → zone hazard',
  'M7 end zone, end again → 409',
  'M4 nearby case → merge suggestion with reasons', 'M4 member cannot confirm merge', 'M4 leader confirms merge',
  'M4 merged case hidden from queue, main case stays', 'M4 merged case cannot be accepted', 'M4 confirm again → 409',
  'M4 unmerge → back in queue', 'M4 reject a suggestion',
  'screening: same reporter, 3 cases far apart → รอตรวจสอบ', 'screening queue lists it', 'screening: member cannot clear',
  'screening: leader clears, again → 409',
];
if (!intakeOk) {
  for (const name of subChecks) skip(name, 'API rejected INTAKE_API_KEY from .env (deployed key differs)');
} else {
  // ─── M7 · declared hazard zone as the Layer 0 fallback ──
  const zoneBody = { name: '[E2E] โซนทดสอบ แผ่นดินไหว', hazard_type: 'earthquake', lat: 18.7, lng: 98.9, radius_m: 1000 };
  check(subChecks[0], (await call('POST', '/hazard-zones', { token: M, body: zoneBody })).status === 403);
  const zone = await call('POST', '/hazard-zones', { token: A, body: zoneBody });
  check(subChecks[1], zone.status === 201 && zone.body.hazard_type === 'earthquake', JSON.stringify(zone.body));
  const inZone = await intake({ line_user_id: `Ue2e${randomBytes(4).toString('hex')}`,
    message: '[E2E TEST] ช่วยด้วย ติดอยู่ในอาคาร 3 คน', lat: 18.7005, lng: 98.9005 });
  check(subChecks[2], inZone.status === 201 && inZone.body.hazard_type === 'earthquake', JSON.stringify(inZone.body));
  const end1 = await call('POST', `/hazard-zones/${zone.body.id}/end`, { token: A });
  const end2 = await call('POST', `/hazard-zones/${zone.body.id}/end`, { token: A });
  check(subChecks[3], end1.status === 200 && end2.status === 409, `${end1.status} / ${end2.status}`);

  // ─── M4 · duplicate suggestion → human confirm → undo ───
  const base = { lat: 18.75, lng: 99.0 };
  const d1 = await intake({ line_user_id: `Ue2e${randomBytes(4).toString('hex')}`,
    message: '[E2E TEST] น้ำท่วม ติดอยู่ในบ้าน 2 คน', ...base });
  const d2 = await intake({ line_user_id: `Ue2e${randomBytes(4).toString('hex')}`,
    message: '[E2E TEST] น้ำท่วมบ้านเลขที่ 5 มีคนติด', lat: base.lat + 0.00036, lng: base.lng });
  const sugs = await call('GET', '/merge-suggestions?status=pending', { token: M });
  const sug = Array.isArray(sugs.body) ? sugs.body.find((s) => s.case_a_id === d1.body.id && s.case_b_id === d2.body.id) : null;
  check(subChecks[4], Boolean(sug) && sug.match_reasons.some((r) => r.startsWith('ห่างกัน')) && sug.case_b?.id === d2.body.id,
    JSON.stringify(sugs.body));
  check(subChecks[5], (await call('POST', `/merge-suggestions/${sug?.id}/confirm`, { token: M })).status === 403);
  const conf = await call('POST', `/merge-suggestions/${sug?.id}/confirm`, { token: A });
  check(subChecks[6], conf.status === 200 && conf.body.status === 'merged', JSON.stringify(conf.body));
  const q1 = await call('GET', '/cases?status=pending', { token: M });
  const ids1 = Array.isArray(q1.body) ? q1.body.map((c) => c.id) : [];
  check(subChecks[7], !ids1.includes(d2.body.id) && ids1.includes(d1.body.id), JSON.stringify(ids1.length));
  const accMerged = await call('POST', `/cases/${d2.body.id}/accept`, { token: B });
  check(subChecks[8], accMerged.status === 409 && accMerged.body.code === 'INVALID_STATE', JSON.stringify(accMerged.body));
  check(subChecks[9], (await call('POST', `/merge-suggestions/${sug?.id}/confirm`, { token: A })).status === 409);
  const un = await call('POST', `/cases/${d2.body.id}/unmerge`, { token: A });
  const q2 = await call('GET', '/cases?status=pending', { token: M });
  const ids2 = Array.isArray(q2.body) ? q2.body.map((c) => c.id) : [];
  const un2 = await call('POST', `/cases/${d2.body.id}/unmerge`, { token: A });
  check(subChecks[10], un.status === 200 && un.body.merged_into === null && ids2.includes(d2.body.id) && un2.status === 409,
    `${un.status} ${JSON.stringify(un.body?.merged_into)} / in queue ${ids2.includes(d2.body.id)} / again ${un2.status}`);
  const d3 = await intake({ line_user_id: `Ue2e${randomBytes(4).toString('hex')}`,
    message: '[E2E TEST] น้ำท่วม ซอยเดียวกัน', lat: base.lat, lng: base.lng + 0.0003 });
  const sugs3 = await call('GET', '/merge-suggestions?status=pending', { token: M });
  const s3 = Array.isArray(sugs3.body) ? sugs3.body.find((s) => s.case_b_id === d3.body.id) : null;
  const rej = await call('POST', `/merge-suggestions/${s3?.id}/reject`, { token: A });
  check(subChecks[11], rej.status === 200 && rej.body.status === 'rejected', JSON.stringify(rej.body));

  // ─── Layer 2 screening · abnormal volume from one reporter ──
  const spammer = `Ue2e${randomBytes(4).toString('hex')}`;
  await intake({ line_user_id: spammer, message: '[E2E TEST] น้ำท่วม จุดที่ 1', lat: 18.80, lng: 98.95 });
  await intake({ line_user_id: spammer, message: '[E2E TEST] น้ำท่วม จุดที่ 2', lat: 18.85, lng: 98.99 });
  const third = await intake({ line_user_id: spammer, message: '[E2E TEST] น้ำท่วม จุดที่ 3', lat: 18.90, lng: 99.03 });
  check(subChecks[12], third.status === 201 && third.body.screening_status === 'pending' && third.body.credibility === 'needs_review',
    JSON.stringify(third.body));
  const scr = await call('GET', '/cases/screening', { token: M });
  check(subChecks[13], Array.isArray(scr.body) && scr.body.some((c) => c.id === third.body.id), JSON.stringify(scr.body));
  check(subChecks[14], (await call('POST', `/cases/${third.body.id}/clear-review`, { token: M })).status === 403);
  const cl1 = await call('POST', `/cases/${third.body.id}/clear-review`, { token: A });
  const cl2 = await call('POST', `/cases/${third.body.id}/clear-review`, { token: A });
  check(subChecks[15], cl1.status === 200 && cl1.body.screening_status === 'cleared' && cl2.status === 409,
    `${cl1.status} ${JSON.stringify(cl1.body)} / ${cl2.status}`);
}

// ─── leader tools R1 + R2 (migration 20261119000000) ─────
// Creates one "[E2E] ..." member and one auth user e2e-join-*@test.local; cleanup_e2e.sql removes both.
{
  const myTeam = await call('GET', '/team', { token: A });
  const asMember = await call('GET', '/team', { token: M });
  check('R1 leader sees own team with member codes and phones',
    myTeam.status === 200 && Array.isArray(myTeam.body.members) && myTeam.body.members.every((x) => x.code) &&
      myTeam.body.members.every((x) => 'phone' in x) && myTeam.body.members.every((x) => !('auth_user_id' in x)),
    `${myTeam.status} ${JSON.stringify(myTeam.body).slice(0, 300)}`);
  check('R1 member sees team without phones', asMember.status === 200 &&
    asMember.body.members?.every((x) => !('phone' in x)), JSON.stringify(asMember.body).slice(0, 300));
  check('R1 member cannot edit team → 403',
    (await call('PATCH', '/team', { token: M, body: { status: 'busy' } })).status === 403);
  const before = myTeam.body.status;
  const toggled = await call('PATCH', '/team', { token: A, body: { status: before === 'busy' ? 'available' : 'busy' } });
  const restored = await call('PATCH', '/team', { token: A, body: { status: before } });
  check('R1 leader changes status (then restores it)',
    toggled.status === 200 && toggled.body.status !== before && Array.isArray(toggled.body.warnings) &&
      restored.status === 200 && restored.body.status === before,
    `${toggled.status} ${JSON.stringify(toggled.body).slice(0, 200)}`);

  check('R2 member cannot add a member → 403',
    (await call('POST', '/team/members', { token: M, body: { name: '[E2E] ห้ามเพิ่ม' } })).status === 403);
  const added = await call('POST', '/team/members', { token: A, body: { name: '[E2E] ลูกทีมทดสอบ', phone: '089-000-0000' } });
  const newM = added.body?.member;
  check('R2 leader adds member → code + 6-digit join code once, no password',
    added.status === 201 && /^[A-Z]{2}-[A-Z]+-\d{2,}$/.test(newM?.code ?? '') && /^\d{6}$/.test(added.body.join_code) &&
      !JSON.stringify(added.body).toLowerCase().includes('password'),
    `${added.status} ${JSON.stringify(added.body)}`);

  if (added.status === 201) {
    const email = `e2e-join-${randomBytes(4).toString('hex')}@test.local`;
    const password = `E2e-${randomBytes(9).toString('base64url')}`;
    const wrong = await call('POST', '/join', { body: { join_code: added.body.join_code === '000000' ? '000001' : '000000', email, password } });
    check('R2 wrong join code → 400 INVALID_CODE', wrong.status === 400 && wrong.body.code === 'INVALID_CODE', JSON.stringify(wrong.body));

    const joined = await call('POST', '/join', { body: { join_code: added.body.join_code, email, password } });
    check('R2 join with code → 201, member linked', joined.status === 201 && joined.body.member?.id === newM.id,
      `${joined.status} ${JSON.stringify(joined.body)}`);
    const again = await call('POST', '/join', { body: { join_code: added.body.join_code, email: `x${email}`, password } });
    check('R2 used join code → 400', again.status === 400 && again.body.code === 'INVALID_CODE', JSON.stringify(again.body));

    const newToken = joined.status === 201 ? await signIn(email, password).catch(() => null) : null;
    check('R2 new member can sign in and call the API',
      Boolean(newToken) && (await call('GET', '/team', { token: newToken })).status === 200);

    // expired code: a second member whose invite we age with the service role
    const late = await call('POST', '/team/members', { token: A, body: { name: '[E2E] ลูกทีมรหัสหมดอายุ' } });
    if (late.status === 201) {
      await adminPatch('member_invites', `member_id=eq.${late.body.member.id}`, { expires_at: new Date(Date.now() - 60_000).toISOString() });
      const exp = await call('POST', '/join', { body: { join_code: late.body.join_code, email: `late-${email}`, password } });
      check('R2 expired join code → 400 CODE_EXPIRED', exp.status === 400 && exp.body.code === 'CODE_EXPIRED', JSON.stringify(exp.body));
      const regen = await call('POST', `/team/members/${late.body.member.id}/invite`, { token: A });
      check('R2 leader regenerates code → new 6 digits', regen.status === 200 && /^\d{6}$/.test(regen.body.join_code),
        JSON.stringify(regen.body));
    } else {
      check('R2 expired join code → 400 CODE_EXPIRED', false, `could not add 2nd member: ${late.status}`);
    }

    const off = await call('PATCH', `/team/members/${newM.id}`, { token: A, body: { active: false } });
    check('R2 leader deactivates member', off.status === 200 && off.body.active === false, JSON.stringify(off.body));
    if (newToken) {
      const blocked = await call('GET', '/team', { token: newToken });
      // 403 MEMBER_INACTIVE from AuthGuard, or 401 if Supabase already refuses the banned user's token
      check('R2 deactivated member is blocked from the API',
        (blocked.status === 403 && blocked.body.code === 'MEMBER_INACTIVE') || blocked.status === 401,
        `${blocked.status} ${JSON.stringify(blocked.body)}`);
    }
    check('R2 leader cannot deactivate self → 409', (await call('PATCH', `/team/members/${myTeam.body.members?.find((x) => x.role === 'leader' && x.has_login)?.id ?? newM.id}`,
      { token: A, body: { active: false } })).status === 409);
  }
}

// ─── leader tools R3 · detailed backup (migration 20261119010000) ──
{
  const msg = '[E2E TEST] R3 น้ำท่วม ต้องการเรือ';
  let caseId;
  if (intakeOk) {
    caseId = (await intake({ line_user_id: `Ue2e${randomBytes(4).toString('hex')}`, message: msg, lat: 18.75, lng: 99.0 })).body.id;
  } else {
    const row = await adminInsert('cases', { raw_message: msg, hazard_type: 'flood', urgency: 4, lat: 18.75, lng: 99.0, credibility: 'medium' });
    await adminInsert('case_sources', { case_id: row.id, channel: 'line', raw_message: msg });
    caseId = row.id;
  }
  // leader-b (ทีม 4, no boat) leads; leader-a (ทีม 3, has a boat) helps
  const acc = await call('POST', `/cases/${caseId}/accept`, { token: B });
  const req = await call('POST', `/cases/${caseId}/backup`, {
    token: B,
    body: { needs: ['boat'], count: 2, reason: 'equipment', urgency: 'critical', note: '[E2E] ต้องการเรือ 2 ลำ' },
  });
  const br = req.body?.backup_request;
  check('R3 lead asks for detailed backup → request open + case in_progress',
    acc.status === 200 && req.status === 200 && br?.status === 'open' && br?.needs?.includes('boat') &&
      req.body.case?.status === 'in_progress' && br.meet_lat === 18.75,
    `${acc.status} / ${req.status} ${JSON.stringify(req.body).slice(0, 300)}`);
  check('R3 suggested teams all have a boat, are available, with a reason',
    Array.isArray(req.body?.suggested_teams) && req.body.suggested_teams.length <= 3 &&
      req.body.suggested_teams.every((s) => s.team.capabilities.includes('boat') && s.team.status === 'available' && s.reason) &&
      Array.isArray(req.body?.skipped_closer),
    JSON.stringify(req.body?.suggested_teams));
  check('R3 member cannot list backup requests → 403', (await call('GET', '/backup-requests', { token: M })).status === 403);
  if (br) {
    const list = await call('GET', '/backup-requests?status=open', { token: A });
    const mine = Array.isArray(list.body) ? list.body.find((x) => x.id === br.id) : null;
    check('R3 other leader sees the open request with case + distance', Boolean(mine?.case?.id === caseId && 'distance_km' in mine),
      JSON.stringify(mine ?? list.body).slice(0, 300));
    const own = await call('POST', `/backup-requests/${br.id}/accept`, { token: B });
    check('R3 own team cannot accept its own backup request → 403 OWN_REQUEST', own.status === 403 && own.body.code === 'OWN_REQUEST',
      `${own.status} ${JSON.stringify(own.body)}`);
    const ok = await call('POST', `/backup-requests/${br.id}/accept`, { token: A });
    const twice = await call('POST', `/backup-requests/${br.id}/accept`, { token: A });
    check('R3 other team accepts → accepted, again → 409', ok.status === 200 && ok.body.status === 'accepted' && twice.status === 409,
      `${ok.status} ${JSON.stringify(ok.body)} / ${twice.status}`);
    const arrived = await call('PATCH', `/backup-requests/${br.id}`, { token: A, body: { status: 'arrived' } });
    const closed = await call('PATCH', `/backup-requests/${br.id}`, { token: B, body: { status: 'closed' } });
    const reopen = await call('PATCH', `/backup-requests/${br.id}`, { token: B, body: { status: 'cancelled' } });
    check('R3 status flow accepted → arrived → closed, cancel after close → 409',
      arrived.status === 200 && arrived.body.status === 'arrived' && closed.status === 200 && closed.body.status === 'closed' &&
        reopen.status === 409,
      `${arrived.status} / ${closed.status} / ${reopen.status}`);
  }
  await call('POST', `/cases/${caseId}/close`, { token: B });
}

// ─── LINE chat intake (migration 20261119020000) ──────────
if (!intakeOk) {
  for (const n of ['LINE draft put/get/delete', 'LINE draft → case', 'LINE followup by owner', 'LINE followup by someone else → 403',
    'LINE followup on closed case → 409']) skip(n, 'API rejected INTAKE_API_KEY from .env (deployed key differs)');
} else {
  const ik = { 'x-intake-key': INTAKE_API_KEY };
  const uid = `Ue2e${randomBytes(6).toString('hex')}`;
  const put = await call('PUT', `/line/drafts/${uid}`, {
    headers: ik, body: { texts: ['[E2E TEST] น้ำท่วม ยายติดเตียง'], lat: 18.78, lng: 98.99, address: '[E2E] ที่อยู่จาก LINE' },
  });
  const got = await call('GET', `/line/drafts/${uid}`, { headers: ik });
  check('LINE draft put/get/delete', put.status === 200 && got.status === 200 && got.body.texts?.length === 1 && got.body.lat === 18.78 &&
    (await call('GET', '/line/drafts/Ue2e-none', { headers: ik })).status === 404 &&
    (await call('GET', `/line/drafts/${uid}`)).status === 401, `${put.status} ${got.status} ${JSON.stringify(got.body)}`);

  const lc = await intake({ line_user_id: uid, message: got.body.texts.join('\n'), lat: 18.78, lng: 98.99, address: got.body.address });
  check('LINE draft → case', lc.status === 201 && lc.body.address === '[E2E] ที่อยู่จาก LINE', `${lc.status} ${JSON.stringify(lc.body)}`);
  const linked = await call('PUT', `/line/drafts/${uid}`, { headers: ik, body: { texts: [], last_case_id: lc.body.id, last_case_at: new Date().toISOString() } });
  const del = await call('DELETE', `/line/drafts/${uid}`, { headers: ik });
  check('LINE draft keeps last_case_id, delete → 204', linked.status === 200 && linked.body.last_case_id === lc.body.id && del.status === 204 &&
    (await call('GET', `/line/drafts/${uid}`, { headers: ik })).status === 404, `${linked.status} / ${del.status}`);

  const fu = await call('POST', `/cases/${lc.body.id}/followups`, {
    headers: ik, body: { line_user_id: uid, text: '[E2E] น้ำขึ้นเร็วมาก ช่วยด้วย', reporter_type: 'on_behalf' },
  });
  check('LINE followup by owner → text added, reporter_type set, urgency not lower',
    fu.status === 200 && fu.body.raw_message.includes('[เพิ่มเติม') && fu.body.raw_message.includes('น้ำขึ้นเร็วมาก') &&
      fu.body.reporter_type === 'on_behalf' && fu.body.urgency >= lc.body.urgency && fu.body.status === 'pending',
    `${fu.status} ${JSON.stringify(fu.body).slice(0, 300)}`);
  const other = await call('POST', `/cases/${lc.body.id}/followups`, { headers: ik, body: { line_user_id: 'Ue2e-someone-else', text: 'x' } });
  check('LINE followup by someone else → 403', other.status === 403 && other.body.code === 'NOT_REPORTER', JSON.stringify(other.body));
  await call('POST', `/cases/${lc.body.id}/accept`, { token: A });
  await call('POST', `/cases/${lc.body.id}/close`, { token: A });
  const closed = await call('POST', `/cases/${lc.body.id}/followups`, { headers: ik, body: { line_user_id: uid, text: 'หลังปิด' } });
  check('LINE followup on closed case → 409', closed.status === 409, `${closed.status} ${JSON.stringify(closed.body)}`);
}

// ─── R4 road events (public feed; 503 only if the feed is down) · cameras removed 21 Nov ──
{
  const ev = await call('GET', `/cases/${id}/road-events`, { token: M });
  check('R4 road events → list or 503', (ev.status === 200 && Array.isArray(ev.body)) || ev.status === 503, String(ev.status));
  check('cameras endpoint removed → 404', (await call('GET', `/cases/${id}/cameras`, { token: M })).status === 404);
}

// ─── photos / videos / notes (21 Nov): unit + reporter, private bucket, signed links ──
{
  // 1x1 jpeg
  const jpg = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP////////////////////////////////////////////////////////////////////////////////////8AAAsIAAEAAQEBEQD/xAAUAAEAAAAAAAAAAAAAAAAAAAAI/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQAAPwBH/9k=', 'base64');
  const upload = async (start) => {
    const put = await fetch(start.body.upload.url, { method: 'PUT', headers: start.body.upload.headers, body: jpg });
    return put.ok;
  };
  const note = await call('POST', `/cases/${id}/media`, { token: M, body: { kind: 'note', note: '[E2E] ทางเข้าน้ำลึก ใช้เรือ' } });
  check('media: unit member adds a note (sender = หน่วย …)', note.status === 201 && note.body.media?.sender?.startsWith('หน่วย'),
    `${note.status} ${JSON.stringify(note.body)}`);
  const ph = await call('POST', `/cases/${id}/media`, { token: M, body: { kind: 'photo', content_type: 'image/jpeg', size_bytes: jpg.length } });
  const early = await call('POST', `/media/${ph.body.media?.id}/done`, { token: M });
  const up = ph.status === 201 && (await upload(ph));
  const done = await call('POST', `/media/${ph.body.media?.id}/done`, { token: M });
  check('media: photo → signed upload link → PUT → done (409 before upload) → signed view link',
    up && early.body.code === 'NOT_UPLOADED' && done.status === 200 && /token=/.test(done.body.url ?? ''),
    `${ph.status} ${early.status} ${done.status} ${JSON.stringify(done.body).slice(0, 200)}`);
  check('media: limits (photo > 10 MB → 413, svg → 415)',
    (await call('POST', `/cases/${id}/media`, { token: M, body: { kind: 'photo', content_type: 'image/jpeg', size_bytes: 11 * 1024 * 1024 } })).status === 413 &&
      (await call('POST', `/cases/${id}/media`, { token: M, body: { kind: 'photo', content_type: 'image/svg+xml', size_bytes: 9 } })).status === 415);
  const staffList = await call('GET', `/cases/${id}/media`, { token: M });
  check('media: staff list has the note and the photo', staffList.status === 200 && staffList.body.length >= 2, JSON.stringify(staffList.body).slice(0, 200));
  check('media: staff list needs sign-in', (await call('GET', `/cases/${id}/media`)).status === 401);

  const rc = (await intake({ line_user_id: `Ue2e${randomBytes(4).toString('hex')}`, message: '[E2E TEST] media reporter น้ำท่วม', lat: 18.79, lng: 98.99 })).body;
  const rStart = await call('POST', `/track/${rc.track_token}/media`, { body: { kind: 'photo', content_type: 'image/jpeg', size_bytes: jpg.length, note: '[E2E] หน้าบ้าน' } });
  const rUp = rStart.status === 201 && (await upload(rStart));
  const rDone = await call('POST', `/track/${rc.track_token}/media/${rStart.body.media?.id}/done`);
  const rList = await call('GET', `/track/${rc.track_token}/media`);
  check('media: reporter uploads with the tracking link (no login), sees only their own',
    rUp && rDone.status === 200 && rDone.body.sender === 'ผู้แจ้ง' && rList.body.length === 1, `${rStart.status} ${rDone.status} ${JSON.stringify(rList.body).slice(0, 200)}`);
  check('media: wrong tracking token → 404', (await call('GET', `/track/${'0'.repeat(64)}/media`)).status === 404);
  // files of [E2E] cases are removed by `npm run cleanup-media -- --yes` after cleanup_e2e.sql
}

// ─── road distance / travel time (Longdo Route; straight line if routing is down) ──
{
  const eta = await call('GET', `/cases/${id}/teams-eta?available_only=false`, { token: M });
  const t = eta.body?.teams ?? [];
  check('teams-eta → teams with road or straight distance, fastest first',
    eta.status === 200 && Array.isArray(t) && t.length > 0 &&
      t.every((x) => ['road', 'straight'].includes(x.distance_source) && x.team?.id && x.distance_km >= 0),
    `${eta.status} ${JSON.stringify(eta.body).slice(0, 300)}`);
  console.log(`      (routing: ${t.filter((x) => x.distance_source === 'road').length}/${t.length} by road)`);
}

// ─── command center (.kiro/specs/command-center · migrations 20261119040000 + 060000) ──
// The e2e makes its own dispatcher "[E2E] dispatcher" (service role) and registers its own unit "[E2E] หน่วยทดสอบ"
// (8 people, 3 boats) so real units' counts never change. cleanup_e2e.sql removes all of it.
if (!intakeOk) {
  skip('command center flow', 'API rejected INTAKE_API_KEY from .env (deployed key differs)');
} else {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const adminHeaders = { apikey: key, ...(key.startsWith('sb_') ? {} : { authorization: `Bearer ${key}` }), 'content-type': 'application/json' };
  const rest = async (method, path, body) => {
    const res = await fetch(`${SUPABASE_URL}${path}`, { method, headers: { ...adminHeaders, prefer: 'return=representation' }, body: body && JSON.stringify(body) });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${JSON.stringify(json)}`);
    return json;
  };
  const center = (await rest('GET', '/rest/v1/command_centers?select=id&order=created_at&limit=1'))[0];
  let holder = (await rest('GET', `/rest/v1/teams?select=id&kind=eq.command&command_center_id=eq.${center.id}&limit=1`))[0];
  if (!holder) holder = (await rest('POST', '/rest/v1/teams', { name: '[E2E] กอ.ปภ.', kind: 'command', capabilities: [], command_center_id: center.id }))[0];
  const pw = () => `E2e-${randomBytes(12).toString('base64url')}`;
  const opEmail = `e2e-op-${randomBytes(4).toString('hex')}@test.local`;
  const opPw = pw();
  const opUser = await rest('POST', '/auth/v1/admin/users', { email: opEmail, password: opPw, email_confirm: true });
  await rest('POST', '/rest/v1/members', { team_id: holder.id, name: '[E2E] dispatcher', role: 'dispatcher', auth_user_id: opUser.id, command_center_id: center.id });
  const O = await signIn(opEmail, opPw);
  const newCase = async (msg) =>
    (await intake({ line_user_id: `Ue2e${randomBytes(4).toString('hex')}`, message: msg, lat: 18.795, lng: 99.0, reporter_contact: '0812345678' })).body;

  // R2 register a unit
  const unitBody = {
    name: '[E2E] หน่วยทดสอบ', org_name: '[E2E] เทศบาลทดสอบ', people_total: 8,
    equipment: [{ item: 'boat', qty: 3 }, { item: 'life_jacket', qty: 20 }], lat: 18.79, lng: 99.0, leader_name: '[E2E] หัวหน้าทดสอบ',
  };
  check('R2 only the centre registers units → 403 NOT_DISPATCHER',
    (await call('POST', '/command/teams', { token: A, body: unitBody })).body.code === 'NOT_DISPATCHER');
  const reg = await call('POST', '/command/teams', { token: O, body: unitBody });
  const label0 = reg.body?.capacity?.label ?? '';
  check('R2 register unit → join code once + "เหลือ 8/8 คน · เรือ 3/3"',
    reg.status === 201 && /^\d{6}$/.test(reg.body.join_code) && label0.includes('เหลือ 8/8 คน') && label0.includes('เรือ 3/3'),
    `${reg.status} ${JSON.stringify(reg.body).slice(0, 300)}`);
  const unitId = reg.body?.team?.id;
  const uEmail = `e2e-unit-${randomBytes(4).toString('hex')}@test.local`;
  const uPw = pw();
  const joined = await call('POST', '/join', { body: { join_code: reg.body?.join_code, email: uEmail, password: uPw } });
  const U = joined.status === 201 ? await signIn(uEmail, uPw) : null;
  check('R2 the unit leader joins with the code and signs in', Boolean(U), `${joined.status} ${JSON.stringify(joined.body)}`);

  // R1 / R3 dispatch → answer
  const c1 = await newCase('[E2E TEST] command center น้ำท่วม ติดบนหลังคา');
  check('D2 + R10 new case: readable code, tracking token, track_url key',
    /· \d{3,}$/.test(c1.code ?? '') && /^[0-9a-f]{64}$/.test(c1.track_token ?? '') && 'track_url' in c1, JSON.stringify(c1).slice(0, 300));
  const eta = await call('GET', `/cases/${c1.id}/teams-eta?available_only=false`, { token: O });
  const etaU = eta.body?.teams?.find?.((t) => t.team.id === unitId);
  check('R1.3 teams-eta shows the unit with "เหลือ x/y"', etaU?.capacity?.label?.includes('เหลือ 8/8 คน'), JSON.stringify(etaU ?? eta.body).slice(0, 300));

  check('R1.5 only the centre can dispatch → 403 NOT_DISPATCHER',
    (await call('POST', `/cases/${c1.id}/dispatch`, { token: A, body: { team_id: unitId } })).body.code === 'NOT_DISPATCHER');
  const off1 = await call('POST', `/cases/${c1.id}/dispatch`, { token: O, body: { team_id: unitId } });
  const due = off1.body?.respond_by ? (Date.parse(off1.body.respond_by) - Date.now()) / 1000 : 0;
  const listed = (await call('GET', '/cases', { token: M })).body.find?.((x) => x.id === c1.id);
  check('R3 dispatch → offered, 3-minute answer window, case "dispatched"',
    off1.status === 201 && off1.body.status === 'offered' && due > 150 && due <= 185 && listed?.status === 'dispatched',
    `${off1.status} due=${Math.round(due)}s case=${listed?.status}`);
  const steal = await call('POST', `/cases/${c1.id}/accept`, { token: A });
  check('R3.6 another leader cannot self-pick a dispatched case → 409 ALREADY_DISPATCHED',
    steal.status === 409 && steal.body.code === 'ALREADY_DISPATCHED', `${steal.status} ${JSON.stringify(steal.body)}`);

  const decNo = await call('POST', `/dispatches/${off1.body.id}/decline`, { token: U, body: {} });
  const dec = await call('POST', `/dispatches/${off1.body.id}/decline`, { token: U, body: { reason: 'busy' } });
  const back = (await call('GET', '/cases', { token: M })).body.find?.((x) => x.id === c1.id);
  check('R3.3 decline needs a reason → case back to pending with "ปฏิเสธ"',
    decNo.status === 400 && dec.status === 200 && dec.body.status === 'declined' && back?.status === 'pending' &&
      (back?.declined_reason ?? '').includes('ปฏิเสธ'), `${decNo.status}/${dec.status} ${back?.status} ${back?.declined_reason}`);

  const off2 = await call('POST', `/cases/${c1.id}/dispatch`, { token: O, body: { team_id: unitId } });
  const tooMany = await call('POST', `/dispatches/${off2.body.id}/accept`, { token: U, body: { people: 9 } });
  const tooBoats = await call('POST', `/dispatches/${off2.body.id}/accept`, { token: U, body: { people: 2, equipment: [{ item: 'boat', qty: 4 }] } });
  check('R3.2 cannot send more than is left → 409 NOT_ENOUGH_LEFT',
    tooMany.body.code === 'NOT_ENOUGH_LEFT' && tooBoats.body.code === 'NOT_ENOUGH_LEFT', `${JSON.stringify(tooMany.body)} / ${JSON.stringify(tooBoats.body)}`);
  const acc = await call('POST', `/dispatches/${off2.body.id}/accept`, { token: U, body: { people: 2, equipment: [{ item: 'boat', qty: 1 }] } });
  const d1 = off2.body.id;
  const mission = acc.body?.mission_token;
  check('R3.2 accept 2 คน + เรือ 1 → lead, "ไป 2 คน · เรือ 1", "เหลือ 6/8 คน · เรือ 2/3", mission link',
    acc.status === 200 && acc.body.role === 'lead' && acc.body.case.status === 'accepted' && acc.body.label === 'ไป 2 คน · เรือ 1' &&
      acc.body.capacity.label.includes('เหลือ 6/8 คน') && acc.body.capacity.label.includes('เรือ 2/3') && /^[0-9a-f]{64}$/.test(mission ?? '') &&
      !('mission_token_hash' in (acc.body.dispatch ?? {})),
    `${acc.status} ${JSON.stringify(acc.body).slice(0, 400)}`);
  const ovU = (await call('GET', '/command/overview', { token: O })).body.teams?.find?.((t) => t.id === unitId);
  check('R6a centre map sees "เหลือ 6/8 คน · เรือ 2/3" and the job', ovU?.capacity?.label?.includes('เรือ 2/3') && ovU?.jobs?.length === 1,
    JSON.stringify(ovU).slice(0, 300));

  // R6a.5 counts with a reason
  const noReason = await call('PATCH', `/teams/${unitId}/counts`, { token: O, body: { equipment: [{ item: 'boat', qty: 5 }] } });
  const more = await call('PATCH', `/teams/${unitId}/counts`, { token: O, body: { equipment: [{ item: 'boat', qty: 5 }], reason: 'supported' } });
  const below = await call('PATCH', `/teams/${unitId}/counts`, { token: U, body: { equipment: [{ item: 'boat', qty: 0 }], reason: 'damaged' } });
  check('R6a.5 counts: reason required, +2 boats → "เรือ 4/5", cannot go below what is out',
    noReason.status === 400 && more.status === 200 && more.body.label.includes('เรือ 4/5') && below.status === 400,
    `${noReason.status} / ${more.status} ${more.body?.label} / ${below.status} ${JSON.stringify(below.body)}`);
  check('R6a.6 another unit cannot change these counts → 403',
    (await call('PATCH', `/teams/${unitId}/counts`, { token: A, body: { people_total: 1, reason: 'fix' } })).status === 403);

  // R4 GPS, R3.8 mission page, R10 tracking page
  const gps = await call('POST', `/dispatches/${d1}/location`, { token: U, body: { lat: 18.791, lng: 99.001, accuracy_m: 12 } });
  check('R4 unit sends GPS; another unit cannot', gps.status === 200 &&
    (await call('POST', `/dispatches/${d1}/location`, { token: A, body: { lat: 18.7, lng: 99 } })).status === 403, JSON.stringify(gps.body));
  const mis = await call('GET', `/mission/${mission}`);
  check('R3.8 mission page (no login): case, phone, "ไป 2 คน · เรือ 1", live position, navigate, ETA',
    mis.status === 200 && mis.body.ended === false && mis.body.job?.label === 'ไป 2 คน · เรือ 1' && mis.body.case?.reporter_contact === '0812345678' &&
      mis.body.job?.position?.lat === 18.791 && mis.body.navigate?.google && mis.body.eta?.distance_km >= 0,
    `${mis.status} ${JSON.stringify(mis.body).slice(0, 300)}`);
  check('R3.8 a wrong mission token → 404', (await call('GET', `/mission/${'0'.repeat(64)}`)).status === 404);
  const tr = await call('GET', `/track/${c1.track_token}`);
  check('R10 tracking page (no login): step 3, unit live position + base, ETA, no phone',
    tr.status === 200 && tr.body.step === 3 && tr.body.units?.[0]?.position?.lat === 18.791 && tr.body.units?.[0]?.base &&
      tr.body.units?.[0]?.eta && !JSON.stringify(tr.body).includes('0812345678'),
    `${tr.status} ${JSON.stringify(tr.body).slice(0, 300)}`);

  // R5 statuses → case status
  const st = async (status, note) => call('POST', `/dispatches/${d1}/status`, { token: U, body: note ? { status, note } : { status } });
  const caseStatus = async () => (await call('GET', '/cases', { token: M })).body.find?.((x) => x.id === c1.id)?.status;
  await st('en_route');
  const s1 = await caseStatus();
  const pNo = await st('problem');
  await st('problem', '[E2E] เรือเสีย');
  const s2 = await caseStatus();
  await st('on_scene', '[E2E] เรือจอดแล้ว');
  const s3 = await caseStatus();
  await st('transporting');
  const s4 = await caseStatus();
  check('R3/R5 en route → problem (needs a reason) → on_scene → transporting; case follows',
    s1 === 'accepted' && pNo.status === 400 && s2 === 'problem' && s3 === 'on_scene' && s4 === 'transporting', `${s1} ${pNo.status} ${s2} ${s3} ${s4}`);
  // Donnie 20 Nov: the boat is still out while transporting (was "เรือ 5/5")
  const capMoving = (await call('GET', '/command/overview', { token: O })).body.teams?.find?.((t) => t.id === unitId)?.capacity?.label ?? '';
  check('R6a while transporting: people and boat still out "เหลือ 6/8 คน · เรือ 4/5"',
    capMoving.includes('เหลือ 6/8 คน') && capMoving.includes('เรือ 4/5'), capMoving);
  check('R2.4 cannot withdraw with an open case → 409 HAS_ACTIVE_JOB',
    (await call('POST', '/team/withdraw', { token: U })).body.code === 'HAS_ACTIVE_JOB');

  // R6b destinations + R6 close
  check('R6b only the centre adds destinations → 403',
    (await call('POST', '/destinations', { token: A, body: { name: '[E2E] x', kind: 'hospital' } })).status === 403);
  const dst = await call('POST', '/destinations', { token: O, body: { name: '[E2E] รพ.ทดสอบ', kind: 'hospital', lat: 18.8, lng: 98.98 } });
  await call('PATCH', `/destinations/${dst.body.id}`, { token: O, body: { status: 'full', status_note: '[E2E] เตียงเต็ม' } });
  const toFull = await call('POST', `/dispatches/${d1}/complete`, { token: U, body: { outcome: 'hospital', destination_id: dst.body.id } });
  await call('PATCH', `/destinations/${dst.body.id}`, { token: O, body: { status: 'open' } });
  const noDest = await call('POST', `/dispatches/${d1}/complete`, { token: U, body: { outcome: 'hospital' } });
  const done = await call('POST', `/dispatches/${d1}/complete`, { token: U, body: { outcome: 'hospital', destination_id: dst.body.id, people_helped: 2 } });
  const capAfter = (await call('GET', '/command/overview', { token: O })).body.teams?.find?.((t) => t.id === unitId)?.capacity?.label;
  check('R6 close: full destination → 400, no destination → 400, then done with place + people back "เหลือ 8/8 คน"',
    dst.status === 201 && toFull.status === 400 && noDest.status === 400 && done.status === 200 && done.body.case_closed &&
      done.body.case.outcome === 'hospital' && done.body.case.destination === '[E2E] รพ.ทดสอบ' && done.body.case.destination_lat === 18.8 &&
      (capAfter ?? '').includes('เหลือ 8/8 คน'),
    `${dst.status} ${toFull.status} ${noDest.status} ${done.status} ${JSON.stringify(done.body).slice(0, 200)} cap=${capAfter}`);
  const tr2 = await call('GET', `/track/${c1.track_token}`);
  const mis2 = await call('GET', `/mission/${mission}`);
  check('R10.4 / R3.8 after close: tracking shows the outcome, mission says "งานนี้จบแล้ว"',
    tr2.body.step === 5 && tr2.body.outcome_th && mis2.body.ended === true && !JSON.stringify(mis2.body).includes('0812345678'),
    `${JSON.stringify(tr2.body).slice(0, 150)} / ${JSON.stringify(mis2.body)}`);
  const dl = (await call('GET', '/destinations', { token: U })).body.find?.((x) => x.id === dst.body.id);
  check('R6b.3 destination counts people sent today', dl?.people_today === 2, JSON.stringify(dl));

  // R7a report
  const rep = await call('GET', '/reports/summary', { token: O });
  const txt = await call('GET', '/reports/summary?format=text', { token: O });
  const csv = await call('GET', '/reports/summary?format=csv', { token: O });
  check('R7a summary: totals + units + open cases; text for LINE; CSV; centre only',
    rep.status === 200 && rep.body.totals?.received >= 1 && Array.isArray(rep.body.by_unit) && Array.isArray(rep.body.open_cases) &&
      typeof txt.body === 'string' && txt.body.startsWith('สรุป') && typeof csv.body === 'string' && csv.body.includes('รับแจ้ง') &&
      !JSON.stringify(rep.body).includes('0812345678') && (await call('GET', '/reports/summary', { token: A })).status === 403,
    `${rep.status} ${JSON.stringify(rep.body).slice(0, 200)}`);

  // R2.4 withdraw + R3.6 self-pick + option B toggle
  const wd = await call('POST', '/team/withdraw', { token: U });
  const c2 = await newCase('[E2E TEST] command center 2 ติดในบ้าน');
  const toOff = await call('POST', `/cases/${c2.id}/dispatch`, { token: O, body: { team_id: unitId } });
  check('R2.4 withdraw → offline, centre cannot dispatch to it → 409 TEAM_OFFLINE',
    wd.status === 200 && wd.body.status === 'offline' && toOff.body.code === 'TEAM_OFFLINE', `${wd.status} / ${JSON.stringify(toOff.body)}`);
  const self = await call('POST', `/cases/${c2.id}/accept`, { token: A, body: { people: 2 } });
  check('R3.6 self-pick a pending case → Case + job marked self_pick + mission link',
    self.status === 200 && self.body.id === c2.id && self.body.self_picked === true && self.body.dispatch?.self_pick === true &&
      /^[0-9a-f]{64}$/.test(self.body.mission_token ?? ''), `${self.status} ${JSON.stringify(self.body).slice(0, 300)}`);
  await call('POST', `/cases/${c2.id}/close`, { token: A });

  const c3 = await newCase('[E2E TEST] command center 3');
  try {
    const offSet = await call('PATCH', '/command/settings', { token: O, body: { self_accept_allowed: false } });
    const blocked = await call('POST', `/cases/${c3.id}/accept`, { token: A });
    check('self-accept off → 409 SELF_ACCEPT_OFF', offSet.status === 200 && blocked.body.code === 'SELF_ACCEPT_OFF', JSON.stringify(blocked.body));
  } finally {
    await call('PATCH', '/command/settings', { token: O, body: { self_accept_allowed: true } });
  }

  // Film 20 Nov: the centre decides duplicates from /command (was leader only)
  const mk = (msg, dLat) => intake({ line_user_id: `Ue2e${randomBytes(4).toString('hex')}`, message: msg, lat: 18.72 + dLat, lng: 99.02 });
  const dupA = (await mk('[E2E TEST] dispatcher dup น้ำท่วม ติดในบ้าน', 0)).body;
  const dupB = (await mk('[E2E TEST] dispatcher dup น้ำท่วม บ้านติดกัน', 0.0003)).body;
  const dupC = (await mk('[E2E TEST] dispatcher dup น้ำท่วม ซอยเดียวกัน', 0.00015)).body;
  const pend = (await call('GET', '/merge-suggestions?status=pending', { token: O })).body;
  const sB = Array.isArray(pend) ? pend.find((s) => s.case_b_id === dupB?.id) : null;
  const sC = Array.isArray(pend) ? pend.find((s) => s.case_b_id === dupC?.id) : null;
  const oConf = await call('POST', `/merge-suggestions/${sB?.id}/confirm`, { token: O });
  const oUn = await call('POST', `/cases/${dupB?.id}/unmerge`, { token: O });
  const oRej = await call('POST', `/merge-suggestions/${sC?.id}/reject`, { token: O });
  check('dispatcher confirms, unmerges and rejects duplicate suggestions',
    Boolean(dupA?.id) && oConf.status === 200 && oConf.body.status === 'merged' && oUn.status === 200 &&
      oRej.status === 200 && oRej.body.status === 'rejected',
    `${oConf.status} ${JSON.stringify(oConf.body)} / ${oUn.status} / ${oRej.status} ${JSON.stringify(oRej.body)}`);
}

const skipNote = skipped.length ? ` (${skipped.length} skipped)` : '';
console.log(failed === 0 ? `\nALL PASSED${skipNote}` : `\n${failed} FAILED${skipNote}`);
console.log(`test data: case ${id}, beacon user ${userId} (both marked [E2E] / fake)`);
process.exit(failed === 0 ? 0 : 1);
