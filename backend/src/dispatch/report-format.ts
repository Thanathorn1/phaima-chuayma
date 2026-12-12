/** R7a helpers: Thai day range, CSV for Excel, plain text for a LINE group. Pure functions, no Nest imports. */

const DAY = 24 * 3600 * 1000;

/** 'YYYY-MM-DD' Thai dates → [from 00:00, day after `to` 00:00) in Asia/Bangkok (UTC+7). Default = today. */
export function thaiDayRange(from?: string, to?: string, now = new Date()): { from: Date; to: Date } {
  const today = new Date(now.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);
  const f = new Date(`${from ?? today}T00:00:00+07:00`);
  const t = new Date(new Date(`${to ?? from ?? today}T00:00:00+07:00`).getTime() + DAY);
  if (Number.isNaN(f.getTime()) || Number.isNaN(t.getTime()) || t <= f) throw new Error('bad date range');
  return { from: f, to: t };
}

const OUTCOME_TH: Record<string, string> = {
  rescued: 'ช่วยเหลือสำเร็จ', hospital: 'นำส่ง รพ.', evacuated: 'ศูนย์พักพิง', supplies: 'ส่งเสบียง',
  not_found: 'ไม่พบ', false_report: 'แจ้งซ้ำ/เท็จ', handed_over: 'ส่งต่อหน่วยอื่น', other: 'อื่น ๆ',
};
const STATUS_TH: Record<string, string> = {
  pending: 'รอหน่วย', dispatched: 'ส่งหน่วยแล้ว รอยืนยัน', accepted: 'กำลังเดินทาง', in_progress: 'กำลังช่วย',
  on_scene: 'ถึงแล้ว', transporting: 'กำลังนำส่ง', problem: 'ขัดข้อง', done: 'ปิดแล้ว',
};

function bkk(iso: unknown): string {
  if (typeof iso !== 'string') return '';
  const d = new Date(new Date(iso).getTime() + 7 * 3600 * 1000);
  return d.toISOString().slice(0, 16).replace('T', ' ');
}

function cell(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  // stop Excel from running formulas from case text
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

type Report = Record<string, any>;

export function reportCsv(r: Report): string {
  const rows: unknown[][] = [];
  rows.push(['รายงานสรุป', r.center ?? '']);
  rows.push(['ช่วงเวลา', `${bkk(r.from)} ถึง ${bkk(r.to)}`]);
  rows.push(['ข้อมูล ณ เวลา', bkk(r.generated_at), 'พิมพ์โดย', r.printed_by ?? '']);
  rows.push([]);
  rows.push(['ยอดรวม', 'จำนวน']);
  const t = r.totals ?? {};
  for (const [k, label] of [['received', 'รับแจ้ง'], ['taken', 'รับแล้ว'], ['waiting', 'ยังไม่มีหน่วยรับ'],
    ['in_progress', 'กำลังดำเนินการ'], ['closed', 'ปิดแล้ว'], ['merged', 'เคสซ้ำที่รวมแล้ว'], ['people_helped', 'ผู้ได้รับความช่วยเหลือ (คน)']]) {
    rows.push([label, t[k] ?? 0]);
  }
  rows.push([]);
  rows.push(['ผลการปิดเคส', 'จำนวน']);
  for (const [k, n] of Object.entries(r.by_outcome ?? {})) rows.push([OUTCOME_TH[k] ?? k, n]);
  rows.push([]);
  rows.push(['หน่วย', 'รับงาน', 'ศูนย์มอบ', 'รับเอง', 'ปฏิเสธ', 'ขัดข้อง', 'นาที แจ้ง→รับ', 'นาที รับ→ถึง']);
  for (const u of r.by_unit ?? []) {
    rows.push([u.team, u.taken, u.dispatched, u.self_picked, u.declined, u.problems, u.avg_min_report_to_accept ?? '', u.avg_min_accept_to_arrive ?? '']);
  }
  rows.push([]);
  rows.push(['เคสที่ยังเปิด', 'เวลาแจ้ง', 'ภัย', 'ความเร่งด่วน', 'สถานะ', 'หน่วย']);
  for (const c of r.open_cases ?? []) {
    rows.push([c.code ?? '', bkk(c.created_at), c.hazard_type, c.urgency, STATUS_TH[c.status] ?? c.status, (c.units ?? []).join(' / ')]);
  }
  // BOM so Excel opens Thai text correctly
  return '\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

/** R7a.7 short text for a LINE group: totals + open cases, no personal data */
export function reportText(r: Report): string {
  const t = r.totals ?? {};
  const lines = [
    `สรุป ${r.center ?? ''} · ${bkk(r.from).slice(0, 10)}`,
    `รับแจ้ง ${t.received ?? 0} · รับแล้ว ${t.taken ?? 0} · รอหน่วย ${t.waiting ?? 0} · ปิดแล้ว ${t.closed ?? 0}`,
    `ช่วยเหลือแล้ว ${t.people_helped ?? 0} คน`,
  ];
  const open = (r.open_cases ?? []) as Report[];
  if (open.length) {
    lines.push(`เคสที่ยังเปิด ${open.length} เคส:`);
    for (const c of open.slice(0, 20)) {
      lines.push(`- ${c.code ?? 'ไม่มีรหัส'} · ${STATUS_TH[c.status] ?? c.status}${(c.units ?? []).length ? ` · ${(c.units as string[]).join(', ')}` : ''}`);
    }
    if (open.length > 20) lines.push(`… และอีก ${open.length - 20} เคส`);
  }
  lines.push(`(ข้อมูล ณ เวลา ${bkk(r.generated_at).slice(11)})`);
  return lines.join('\n');
}
