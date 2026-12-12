// POST /api/report — the report form submits here. The LINE user comes from the encrypted link token,
// never from the request body, so nobody can file a case as someone else.
// Forwards to Aum's backend POST /api/cases with x-intake-key, then confirms in the LINE chat.
import { readReportToken, push, caseRef, trackUrl, trackButton, bi } from '../lib/line.js';
import { readNeeds } from '../lib/needs.js';

const env = (k) => process.env[k] ?? '';
const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

/** Validate and normalise the form. Returns {error} or {value}. Pure: tested in test/report.test.js. */
export function parseReport(b) {
  if (!b || typeof b !== 'object') return { error: 'ข้อมูลไม่ถูกต้อง' };
  const lat = Number(b.lat);
  const lng = Number(b.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) {
    return { error: 'กรุณาปักหมุดตำแหน่งผู้ประสบภัย' };
  }
  const text = String(b.message ?? '').trim();
  const needs = readNeeds(b.needs);
  if (text.length < 3 && !needs.lines.length) return { error: 'กรุณาเลือกสิ่งที่เกิดขึ้น หรือเล่าสั้น ๆ' };
  if (b.reporter_type !== 'self' && b.reporter_type !== 'on_behalf') return { error: 'กรุณาเลือกว่าแจ้งให้ตัวเองหรือแจ้งแทน' };
  let people;
  if (b.people !== undefined && b.people !== null && b.people !== '') {
    people = Number(b.people);
    if (!Number.isInteger(people) || people < 1 || people > 500) return { error: 'จำนวนคนไม่ถูกต้อง' };
  }
  const phone = String(b.phone ?? '').replace(/\D/g, '');
  // Required (R11.3): the unit must be able to call back before it sets out.
  if (!phone) return { error: 'กรุณาใส่เบอร์โทรติดต่อกลับ ทีมกู้ภัยต้องโทรหาได้' };
  if (!/^0\d{8,9}$/.test(phone)) return { error: 'เบอร์โทรไม่ครบ ใส่ 9–10 หลัก ขึ้นต้นด้วย 0' };

  // Free text first (it becomes the case summary), then one line per tapped group.
  // Reporter type and phone are their own fields (backend 661d618), so the phone stays out of the message text.
  const lines = [...(text.length >= 3 ? [text.slice(0, 1400)] : []), ...needs.lines];
  return {
    value: {
      message: lines.join('\n'),
      lat,
      lng,
      reporter_type: b.reporter_type,
      reporter_contact: phone,
      ...(people ? { people } : {}),
      ...(needs.vulnerable.length ? { vulnerable: needs.vulnerable } : {}),
    },
  };
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'ข้อมูลไม่ถูกต้อง' });
  }
  const userId = readReportToken(body?.t, env('REPORT_TOKEN_SECRET'));
  if (!userId) return json(401, { error: 'ลิงก์หมดอายุ กรุณาพิมพ์ข้อความใดก็ได้ในแชท LINE เพื่อรับลิงก์ใหม่' });

  const parsed = parseReport(body);
  if (parsed.error) return json(400, { error: parsed.error });

  let res;
  try {
    res = await fetch(`${env('API_URL')}/cases`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-intake-key': env('INTAKE_API_KEY') },
      body: JSON.stringify({ line_user_id: userId, ...parsed.value }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    console.error('backend unreachable', err.message);
    return json(502, { error: 'ส่งไม่สำเร็จ ลองอีกครั้ง หรือโทร 1669 / 1784' });
  }
  if (!res.ok) {
    console.error('backend error', res.status, (await res.text()).slice(0, 300));
    return json(502, { error: 'ส่งไม่สำเร็จ ลองอีกครั้ง หรือโทร 1669 / 1784' });
  }
  const c = await res.json().catch(() => ({}));
  const ref = caseRef(c);
  const track = trackUrl(c);

  try {
    await push(
      userId,
      [
        {
          type: 'text',
          text: bi(
            `รับเรื่องแล้ว${ref ? ` (รหัสเรื่อง ${ref})` : ''} ทีมกู้ภัยเห็นเรื่องนี้แล้ว เมื่อมีทีมรับเรื่อง ระบบจะแจ้งในแชทนี้\nถ้าอาการแย่ลง โทร 1669 / 1784 ได้ทันที`,
            `Report received${ref ? ` (case ${ref})` : ''}. Rescue teams can see it now, and we will tell you in this chat when a team takes it.\nIf things get worse, call 1669 / 1784 right away.`,
          ),
        },
        ...(track ? [trackButton(track)] : []),
      ],
      env('LINE_CHANNEL_ACCESS_TOKEN'),
    );
  } catch (err) {
    console.error('push failed', err.message); // the case exists; a missed confirmation must not fail the report
  }
  // the tracking token is the reporter's key for adding photos/videos to this case (POST {apiUrl}/track/:token/media);
  // it is already inside track_url, so this gives the page nothing new
  const mediaToken = /^[0-9a-f]{64}$/.test(String(c.track_token ?? '')) ? c.track_token : null;
  return json(201, { ok: true, ref, ...(track ? { track_url: track } : {}), ...(mediaToken ? { media_token: mediaToken } : {}) });
}
