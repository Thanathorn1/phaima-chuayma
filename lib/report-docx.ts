import { AlignmentType, BorderStyle, Document, HeadingLevel, Packer, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import { CASE_STATUS_TH, type CaseStatus } from "@/lib/command";
import { HAZARD_LABEL, urgencyInfo } from "@/lib/labels";
import { minutesTh, openBreakdown, outcomeTh, periodTh, stampTh, type ReportSummary } from "@/lib/report-summary";
import type { HazardType } from "@/lib/types";

/**
 * The summary report as a Word file (.docx) to print or send. Loaded only when the button is pressed (dynamic import),
 * so the `docx` library is not part of the normal page.
 * Tahoma is on every Windows / Mac Word and has Thai letters. Thai is a "complex script" in Word, so the font and the
 * size are set for it (cs / szCs) as well as for Latin letters.
 */
const FONT = { ascii: "Tahoma", hAnsi: "Tahoma", cs: "Tahoma", eastAsia: "Tahoma" };
const SIZE = 22; // 11 pt (half-points)
const GREY = "EDEBE4";
const LINE = { style: BorderStyle.SINGLE, size: 4, color: "9A9A9A" };
const BORDERS = { top: LINE, bottom: LINE, left: LINE, right: LINE, insideHorizontal: LINE, insideVertical: LINE };

const run = (text: string, o: { bold?: boolean; size?: number; color?: string } = {}) =>
  new TextRun({ text, bold: o.bold, size: o.size ?? SIZE, sizeComplexScript: o.size ?? SIZE, boldComplexScript: o.bold, font: FONT, color: o.color });

const para = (
  text: string,
  o: { bold?: boolean; size?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; before?: number; after?: number } = {},
) => new Paragraph({ alignment: o.align, spacing: { before: o.before ?? 0, after: o.after ?? 80 }, children: [run(text, o)] });

// black, not Word's default blue for "Heading 2": this is a printed report
const heading = (text: string) =>
  new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 280, after: 120 }, keepNext: true, children: [run(text, { bold: true, size: 26, color: "000000" })] });

function table(headers: string[], rows: string[][], widths: number[]): Table {
  const cell = (text: string, w: number, head: boolean, right: boolean) =>
    new TableCell({
      width: { size: w, type: WidthType.PERCENTAGE },
      shading: head ? { type: ShadingType.CLEAR, fill: GREY, color: "auto" } : undefined,
      margins: { top: 60, bottom: 60, left: 100, right: 100 },
      children: [new Paragraph({ alignment: right ? AlignmentType.RIGHT : AlignmentType.LEFT, children: [run(text, { bold: head })] })],
    });
  // a column is right-aligned when every body cell in it is a number or "-"
  const numeric = headers.map((_, i) => rows.length > 0 && rows.every((r) => /^[\d.,\s]*(นาที|คน)?$|^-$/.test(r[i] ?? "")));
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: BORDERS,
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, children: headers.map((h, i) => cell(h, widths[i], true, numeric[i])) }),
      ...(rows.length
        ? rows.map((r) => new TableRow({ cantSplit: true, children: r.map((t, i) => cell(t, widths[i], false, numeric[i])) }))
        : [new TableRow({ children: [new TableCell({ columnSpan: headers.length, margins: { top: 60, bottom: 60, left: 100, right: 100 }, children: [para("ไม่มีข้อมูลในช่วงนี้")] })] })]),
    ],
  });
}

const hazardTh = (h: string) => HAZARD_LABEL[h as HazardType] ?? h;
const sortedEntries = (r: Record<string, number>) => Object.entries(r).sort((a, b) => b[1] - a[1]);

export function buildReportDocx(s: ReportSummary, period: { from: string; to: string }): Document {
  const b = openBreakdown(s.open_cases);
  const t = s.totals;

  const overview = table(
    ["รายการ", "จำนวน"],
    [
      ["เคสที่เหลือ (ยังเปิดอยู่ ณ เวลาที่พิมพ์)", String(s.open_cases.length)],
      ["   รอหน่วย", String(b.waiting)],
      ["   ส่งหน่วยแล้ว รอยืนยัน", String(b.offered)],
      ["   กำลังช่วยเหลือ", String(b.working)],
      ["ช่วยเหลือแล้ว (ปิดเคส) ในช่วงนี้", String(t.closed)],
      ["ผู้ได้รับความช่วยเหลือ (คน)", String(t.people_helped)],
      ["เคสที่ได้รับแจ้งในช่วงนี้", String(t.received)],
      ["เคสที่หน่วยรับงานในช่วงนี้", String(t.taken)],
      ["เคสที่รวมเป็นเคสเดียวกัน", String(t.merged)],
    ],
    [75, 25],
  );

  const children: (Paragraph | Table)[] = [
    para("รายงานสรุปสถานการณ์ความช่วยเหลือ", { bold: true, size: 36, align: AlignmentType.CENTER, after: 60 }),
    ...(s.center ? [para(s.center, { size: 26, align: AlignmentType.CENTER, after: 60 })] : []),
    para(`ช่วงวันที่ ${periodTh(period.from, period.to)}`, { align: AlignmentType.CENTER, after: 200 }),

    heading("1. ภาพรวม"),
    overview,
    para("หมายเหตุ: จำนวนเคสที่เหลือนับทุกเคสที่ยังเปิดอยู่ ณ เวลาที่พิมพ์ ไม่จำกัดตามช่วงวันที่ ส่วนรายการอื่นนับตามช่วงวันที่ที่เลือก", { size: 20, before: 100, after: 0 }),

    heading("2. จำแนกตามประเภทภัย"),
    table(["ประเภทภัย", "จำนวนเคส"], sortedEntries(s.by_hazard).map(([k, n]) => [hazardTh(k), String(n)]), [75, 25]),

    heading("3. จำแนกตามความเร่งด่วน"),
    table(
      ["ความเร่งด่วน", "จำนวนเคส"],
      Object.entries(s.by_urgency)
        .sort((a, z) => Number(z[0]) - Number(a[0]))
        .map(([k, n]) => [`${k} ${urgencyInfo(Number(k)).word}`, String(n)]),
      [75, 25],
    ),

    heading("4. ผลการช่วยเหลือ"),
    table(["ผล", "จำนวนเคส"], sortedEntries(s.by_outcome).map(([k, n]) => [outcomeTh(k), String(n)]), [75, 25]),

    heading("5. ผลงานรายหน่วย"),
    table(
      ["หน่วย", "รับงาน", "ปฏิเสธ", "ขัดข้อง", "เวลาเฉลี่ยรับงาน ถึงที่เกิดเหตุ"],
      s.by_unit.map((u) => [u.team, String(u.taken), String(u.declined), String(u.problems), minutesTh(u.avg_min_accept_to_arrive)]),
      [38, 12, 12, 12, 26],
    ),

    heading("6. เคสที่ยังเปิดอยู่"),
    table(
      ["รหัสเคส", "ภัย", "ความเร่งด่วน", "สถานะ", "หน่วย"],
      s.open_cases.map((c) => [
        c.code ?? "-",
        hazardTh(c.hazard_type),
        `${c.urgency} ${urgencyInfo(c.urgency).word}`,
        CASE_STATUS_TH[c.status as CaseStatus] ?? c.status,
        c.units.length ? c.units.join(", ") : "-",
      ]),
      [30, 14, 16, 14, 26],
    ),

    para(`พิมพ์โดย ${s.printed_by ?? "-"} เมื่อ ${stampTh(s.generated_at)}`, { size: 20, before: 240, after: 0 }),
  ];

  return new Document({
    creator: s.printed_by ?? "กอ.ปภ.",
    title: "รายงานสรุปสถานการณ์ความช่วยเหลือ",
    styles: { default: { document: { run: { font: FONT, size: SIZE, sizeComplexScript: SIZE } } } },
    sections: [{ properties: { page: { margin: { top: 1000, bottom: 1000, left: 1100, right: 1100 } } }, children }],
  });
}

/** Builds the file and saves it through the browser's download. */
export async function downloadReportDocx(s: ReportSummary, period: { from: string; to: string }): Promise<void> {
  const blob = await Packer.toBlob(buildReportDocx(s, period));
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `รายงานสรุป_${period.from === period.to ? period.from : `${period.from}_ถึง_${period.to}`}.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
