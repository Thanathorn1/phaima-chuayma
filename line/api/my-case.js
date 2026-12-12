// POST /api/my-case {t} — rich menu "ติดตามความช่วยเหลือ" opened as a LIFF link (one tap): the form page signs in
// with LINE (same as "แจ้งเหตุ"), gets its opaque token, and asks here for the user's latest case. We answer only the
// tracking link (the public /track/ page shows that one case, no phone numbers). The user id never reaches the page,
// and nothing about the user is logged.
import { readReportToken, trackUrl } from '../lib/line.js';
import { store } from '../lib/store.js';

const env = (k) => process.env[k] ?? '';
const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'ข้อมูลไม่ถูกต้อง' });
  }
  const userId = readReportToken(body?.t, env('REPORT_TOKEN_SECRET'));
  if (!userId) return json(401, { error: 'ลิงก์หมดอายุ กรุณาเปิดจากเมนูในแชท LINE อีกครั้ง' });
  try {
    const c = await store.latestCase(userId);
    const url = trackUrl(c);
    if (!c || !url) return json(404, { error: 'ยังไม่มีเรื่องที่ติดตามได้ในตอนนี้ (หรือปิดเรื่องเกิน 7 วันแล้ว)' });
    return json(200, { track_url: url, closed: !!c.closed, code: typeof c.code === 'string' ? c.code : null });
  } catch (err) {
    console.error('my-case', err.message); // no user id
    return json(502, { error: 'ดึงสถานะไม่สำเร็จชั่วคราว ลองใหม่อีกครั้ง หรือโทร 1669 / 1784 ถ้าอาการแย่ลง' });
  }
}
