// Tracking page (command-center R10): turns GET /api/track/:token into what the reporter reads.
// Pure functions only (no DOM), so test/track.test.js can run them in Node.

export const STEPS = ['ได้รับแจ้ง', 'ส่งหน่วยแล้ว', 'หน่วยรับเรื่อง กำลังเดินทาง', 'ถึงแล้ว', 'ช่วยเหลือแล้ว'];
export const STALE_MS = 2 * 60 * 1000; // R4.3: no GPS for 2 min = grey marker
const ACTIVE = new Set(['accepted', 'en_route', 'on_scene', 'transporting']);

const UNIT_STATUS = {
  accepted: 'กำลังเดินทาง',
  en_route: 'กำลังเดินทาง',
  on_scene: 'ถึงแล้ว',
  transporting: 'กำลังนำส่ง',
  completed: 'เสร็จแล้ว',
  offered: 'รอหน่วยยืนยัน',
};

/** Link token from ?t=<token> or /track/<token>; null if it is not 64 hex characters. */
export function readToken(href) {
  try {
    const u = new URL(href);
    const t = u.searchParams.get('t') || u.pathname.split('/').filter(Boolean).pop() || '';
    return /^[0-9a-f]{64}$/.test(t) ? t : null;
  } catch {
    return null;
  }
}

// Text is written in Thai. The page passes a translator `tr(thai, params)` (from /i18n.js) to show English;
// without one, `fill` only puts the {params} into the Thai. tr.locale (e.g. 'en-GB') sets the clock format.
const fill = (s, p) => (p ? s.replace(/\{(\w+)\}/g, (m, k) => (k in p ? String(p[k]) : m)) : s);

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const point = (p) => (p && num(p.lat) !== null && num(p.lng) !== null ? { lat: p.lat, lng: p.lng } : null);

/** "อีก 3.4 กม. · ประมาณ 12 นาที" (+ " (ระยะเส้นตรง)" when routing was down). */
export function etaText(eta, tr = fill) {
  const km = num(eta?.distance_km);
  if (km === null) return '';
  const dist = km < 1 ? tr('{dist} ม.', { dist: Math.round(km * 1000) }) : tr('{dist} กม.', { dist: km.toFixed(1) });
  const min = num(eta.duration_min);
  return tr('อีก {dist}', { dist })
    + (min !== null ? tr(' · ประมาณ {min} นาที', { min: Math.max(1, Math.round(min)) }) : '')
    + (eta.distance_source === 'straight' ? tr(' (ระยะเส้นตรง)') : '');
}

/** "ตำแหน่งล่าสุด 3 นาทีที่แล้ว" when the unit's GPS is older than 2 minutes, else ''. */
export function staleText(at, now, tr = fill) {
  const t = Date.parse(at ?? '');
  if (!Number.isFinite(t) || now - t < STALE_MS) return '';
  const min = Math.floor((now - t) / 60000);
  return min < 60 ? tr('ตำแหน่งล่าสุด {min} นาทีที่แล้ว', { min }) : tr('ตำแหน่งล่าสุดเมื่อ {time}', { time: hhmm(at, tr.locale) });
}

export function hhmm(iso, locale = 'th-TH') {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' });
}

// Which unit the top card talks about: the most advanced unit still working (a finished backup
// unit must not be reported as "on the way"). Same idea as the backend's _sync_case_status.
const RANK = { transporting: 4, on_scene: 3, en_route: 2, accepted: 1 };

/**
 * Everything the page shows, from one API response.
 * Returns { step (1–5), headline, detail, stale, units:[{name, kind, status, eta, stale, live, base, active}], victim, done }.
 * `stale` is the headline unit's GPS warning; other units carry theirs in the list.
 */
export function view(d, now = Date.now(), tr = fill) {
  let step = Math.min(5, Math.max(1, Math.trunc(num(d?.step) ?? 1)));
  const done = step === 5;
  const raw = Array.isArray(d?.units) ? d.units : [];
  const units = raw.map((u) => {
    const active = ACTIVE.has(u?.status) && !done;
    // sent by the centre, not confirmed yet: show where it would come from, but it is not "on the way"
    const pending = u?.status === 'offered' && !done;
    const live = active ? point(u.position) : null; // R10.4: no unit position after the case ends
    return {
      name: String(u?.name ?? tr('หน่วยกู้ภัย')),
      kind: u?.kind === 'boat' ? 'boat' : 'vehicle',
      status: UNIT_STATUS[u?.status] ? tr(UNIT_STATUS[u.status]) : '',
      eta: active && ['accepted', 'en_route'].includes(u.status) ? etaText(u.eta, tr) : '',
      stale: live ? staleText(u.position.at, now, tr) : '',
      live,
      base: active || pending ? point(u?.base) : null, // a unit that has finished is not coming any more
      active,
    };
  });
  let li = -1;
  raw.forEach((u, i) => { if (units[i].active && (li < 0 || RANK[u.status] > RANK[raw[li].status])) li = i; });
  const lead = li >= 0 ? units[li] : null;
  const leadRaw = li >= 0 ? raw[li].status : '';
  // case status 'problem' comes back as step 3 even when the unit is already on scene (FRONTEND_GUIDE 8c)
  if (step === 3 && (leadRaw === 'on_scene' || leadRaw === 'transporting')) step = 4;
  let headline;
  let detail = '';
  if (done) {
    headline = tr('ช่วยเหลือสำเร็จแล้ว');
    detail = [d?.outcome_th, d?.destination].filter((x) => typeof x === 'string' && x.trim()).join(' · ');
  } else if (step === 4) {
    headline = lead ? tr('{name} {status}', { name: lead.name, status: lead.status }) : tr('หน่วยถึงที่เกิดเหตุแล้ว');
  } else if (step === 3) {
    headline = lead ? tr('{name} กำลังเดินทาง', { name: lead.name }) : tr('หน่วยรับเรื่องแล้ว กำลังเดินทาง');
    detail = lead?.eta ?? '';
  } else if (step === 2) {
    headline = tr('ส่งหน่วยแล้ว รอหน่วยยืนยัน');
  } else {
    headline = tr('ได้รับแจ้งแล้ว กำลังหาหน่วยที่ใกล้ที่สุด');
  }
  // the command centre handling the case (name + where it is), when the centre has pinned itself
  const cp = point(d?.center);
  const center = cp ? { ...cp, name: typeof d.center.name === 'string' ? d.center.name : '' } : null;
  return { step, headline, detail, stale: lead?.stale ?? '', units, victim: point(d), center, done, code: typeof d?.code === 'string' ? d.code : '' };
}
