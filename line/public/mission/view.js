// Mission page for unit members without accounts (command-center R3.8): turns GET /api/mission/:token
// into what the crew reads. Pure functions only (no DOM), so test/mission.test.js can run them in Node.
import { etaText, staleText } from '../track/view.js';

export { readToken, hhmm } from '../track/view.js';

const JOB_STATUS = {
  accepted: 'รับงานแล้ว ยังไม่ออกเดินทาง',
  en_route: 'กำลังเดินทาง',
  on_scene: 'ถึงที่เกิดเหตุแล้ว',
  transporting: 'กำลังนำส่ง',
  problem: 'ขัดข้อง',
};
const OTHER_STATUS = { ...JOB_STATUS, accepted: 'รับงานแล้ว' };

const HAZARD = { flood: 'น้ำท่วม', earthquake: 'แผ่นดินไหว', wildfire: 'ไฟป่า', landslide: 'ดินถล่ม', storm: 'พายุ', other: 'อื่น ๆ' };
// backend `vulnerable` codes (same list as lib/needs.js VULNERABLE)
const VULNERABLE = { elderly: 'ผู้สูงอายุ', bedridden: 'ติดเตียง', child: 'เด็กเล็ก', pregnant: 'คนท้อง', disabled: 'ผู้พิการ' };

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');
const point = (lat, lng) => (num(lat) !== null && num(lng) !== null ? { lat, lng } : null);

/** Reporter phone as a call button: { href: 'tel:0812345678', label: '081-234-5678' }; null for short codes / junk. */
export function phoneLink(raw) {
  const d = String(raw ?? '').replace(/\D/g, '');
  if (/^0\d{9}$/.test(d)) return { href: 'tel:' + d, label: `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` };
  if (/^0\d{8}$/.test(d)) return { href: 'tel:' + d, label: `${d.slice(0, 2)}-${d.slice(2, 5)}-${d.slice(5)}` };
  if (/^66\d{8,9}$/.test(d)) return { ...phoneLink('0' + d.slice(2)), href: 'tel:+' + d }; // +66 8x... from chat/API
  // anything else the backend accepted (e.g. the leading 0 left off): still callable, shown as typed
  if (/^\d{9,10}$/.test(d)) return { href: 'tel:' + d, label: d };
  return null;
}

/** Navigation links: the backend's, if they are Google / Longdo https links; otherwise built from the pin. */
export function navLinks(nav, pin) {
  const ok = (u, host) => {
    try { const x = new URL(u); return x.protocol === 'https:' && x.hostname === host ? x.href : ''; } catch { return ''; }
  };
  const google = ok(nav?.google, 'www.google.com') || (pin ? `https://www.google.com/maps/dir/?api=1&destination=${pin.lat},${pin.lng}` : '');
  const longdo = ok(nav?.longdo, 'map.longdo.com') || (pin ? `https://map.longdo.com/?lat=${pin.lat}&long=${pin.lng}&zoom=17` : '');
  return google || longdo ? { google, longdo } : null;
}

/**
 * Everything the page shows, from one API response.
 * Ended: { ended:true, headline, detail, code, team }.
 * Open:  { ended:false, code, team, status, problem, eta, stale, sent, note, hazard, people, vulnerable[], summary,
 *          message, address, phone, reporterOnBehalf, victim, live, base, nav, others:[{name, status}] }.
 */
export function missionView(d, now = Date.now()) {
  if (!d || typeof d !== 'object' || d.ended !== false) {
    return {
      ended: true,
      headline: text(d?.message) || 'งานนี้จบแล้ว',
      detail: text(d?.outcome_th),
      code: text(d?.case_code),
      team: text(d?.team),
    };
  }
  const c = d.case ?? {};
  const job = d.job ?? {};
  const victim = point(c.lat, c.lng);
  const pos = job.position;
  const live = point(pos?.lat, pos?.lng);
  const moving = job.status === 'accepted' || job.status === 'en_route';
  const people = num(c.people_count);
  const vulnerable = (Array.isArray(c.vulnerable) ? c.vulnerable : []).map((v) => VULNERABLE[v] ?? '').filter(Boolean);
  const summary = text(c.summary);
  const message = text(c.message);
  return {
    ended: false,
    code: text(c.code),
    team: text(d.team?.name),
    status: JOB_STATUS[job.status] ?? '',
    problem: job.status === 'problem',
    eta: moving && victim ? etaText(d.eta) : '',
    stale: live ? staleText(pos.at, now) : '',
    sent: text(job.label),
    note: text(job.note),
    hazard: HAZARD[c.hazard_type] ?? '',
    people: people !== null && people > 0 ? `${people} คน` : '',
    vulnerable,
    summary,
    message: message && message !== summary ? message : '',
    address: text(c.address),
    phone: phoneLink(c.reporter_contact),
    reporterOnBehalf: c.reporter_type === 'on_behalf',
    victim,
    live,
    base: point(d.team?.base_lat, d.team?.base_lng),
    nav: navLinks(d.navigate, victim),
    others: (Array.isArray(d.other_units) ? d.other_units : [])
      .map((u) => ({ name: text(u?.name) || 'หน่วยกู้ภัย', status: OTHER_STATUS[u?.status] ?? '' })),
  };
}
