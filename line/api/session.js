// POST /api/session — the report form opened through LIFF (rich menu "แจ้งเหตุ") has no link token.
// It sends its LINE ID token here; we check it with LINE and hand back the same opaque token the bot puts
// in its form links, so /api/report works the same way for both doors. The user id never reaches the page.
import { makeReportToken } from '../lib/line.js';
import { verifyIdToken } from '../lib/liff.js';

const env = (k) => process.env[k] ?? '';
const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export async function POST(request) {
  if (!env('LINE_LOGIN_CHANNEL_ID') || !env('REPORT_TOKEN_SECRET')) {
    return json(503, { error: 'ระบบยังไม่พร้อม กรุณาพิมพ์ข้อความในแชท LINE เพื่อรับลิงก์แจ้งเหตุ หรือโทร 1669 / 1784' });
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'ข้อมูลไม่ถูกต้อง' });
  }
  const userId = await verifyIdToken(body?.id_token, env('LINE_LOGIN_CHANNEL_ID'));
  if (!userId) return json(401, { error: 'ยืนยันตัวตนกับ LINE ไม่สำเร็จ กรุณาปิดแล้วเปิดฟอร์มใหม่จากเมนู "แจ้งเหตุ"' });
  return json(200, { t: makeReportToken(userId, env('REPORT_TOKEN_SECRET')) });
}
