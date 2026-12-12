/**
 * Detail cards for map pins (/command and /unit): tap a case or a unit and a card opens on the map with who is helping,
 * the current status and what the reporter sent. Leaflet popups take an HTML string, so everything here is built as
 * HTML and EVERY value from the API goes through esc() first (reporter text is untrusted user data).
 */
import { HAZARD_LABEL, VULNERABLE_LABEL, CREDIBILITY_LABEL, urgencyInfo } from "./labels";
import type { HazardType } from "./types";

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const hazardTh = (h: string | null | undefined) => (h ? HAZARD_LABEL[h as HazardType] ?? h : "");
const vulnTh = (v: string) => VULNERABLE_LABEL[v] ?? v;

/** "12 นาทีที่แล้ว" / "2 ชม. 5 นาทีที่แล้ว" */
export function agoTh(iso: string | null | undefined, now: number): string {
  const t = Date.parse(iso ?? "");
  if (!Number.isFinite(t)) return "";
  const min = Math.max(0, Math.round((now - t) / 60_000));
  if (min < 1) return "เมื่อสักครู่";
  if (min < 60) return `${min} นาทีที่แล้ว`;
  const h = Math.floor(min / 60);
  return `${h} ชม.${min % 60 ? ` ${min % 60} นาที` : ""}ที่แล้ว`;
}

/** One unit working on the case: name, its job status, what it took. `alert` = needs attention (problem). */
export type Helper = { name: string; status: string; label?: string | null; note?: string | null; alert?: boolean };

export type CaseCard = {
  code: string | null;
  title: string;
  hazard_type: string;
  urgency: number;
  status: string;
  people_count?: number | null;
  vulnerable?: string[] | null;
  address?: string | null;
  created_at?: string | null;
  /** the reporter's own words (cases.raw_message) */
  raw_message?: string | null;
  reporter_type?: string | null;
  reporter_phone?: string | null;
  credibility?: string | null;
  helpers: Helper[];
  /** extra lines at the end, e.g. "ห่างฐาน ~4.9 กม." on /unit */
  extra?: string[];
};

const row = (k: string, v: string) => (v ? `<div class="pd-row"><span>${esc(k)}</span><b>${v}</b></div>` : "");

export function caseCardHtml(c: CaseCard, now: number): string {
  const u = urgencyInfo(c.urgency);
  const vuln = (c.vulnerable ?? []).map(vulnTh);
  const who = c.reporter_type === "self" ? "แจ้งเอง" : c.reporter_type === "on_behalf" ? "แจ้งแทนผู้ประสบภัย" : "";
  const cred = c.credibility ? CREDIBILITY_LABEL[c.credibility as keyof typeof CREDIBILITY_LABEL] ?? "" : "";
  const helpers = c.helpers.length
    ? `<ul class="pd-helpers">${c.helpers
        .map(
          (h) =>
            `<li${h.alert ? ' class="alert"' : ""}><b>${esc(h.name)}</b><span>${esc(h.status)}${h.label ? ` · ${esc(h.label)}` : ""}</span>${h.note ? `<small>${esc(h.note)}</small>` : ""}</li>`,
        )
        .join("")}</ul>`
    : `<p class="pd-none">ยังไม่มีหน่วยรับเคสนี้</p>`;
  const msg = c.raw_message?.trim();
  return `<div class="pd" role="dialog" aria-label="${esc(`รายละเอียดเคส ${c.code ?? ""}`)}">
  <div class="pd-head"><span class="cc-tag ${u.cls}">${u.word}</span><span class="pd-hz">${esc(hazardTh(c.hazard_type))}</span><span class="pd-st">${esc(c.status)}</span></div>
  <b class="pd-title">${esc(c.title)}</b>
  ${c.code ? `<small class="pd-code">${esc(c.code)}</small>` : ""}
  ${msg ? `<blockquote class="pd-msg"><small>ผู้แจ้งเขียนว่า</small>${esc(msg.length > 280 ? msg.slice(0, 280) + "…" : msg)}</blockquote>` : ""}
  <div class="pd-rows">
    ${row("ผู้ประสบภัย", [c.people_count ? `${c.people_count} คน` : "", ...vuln].filter(Boolean).map(esc).join(" · "))}
    ${row("ที่อยู่", c.address ? esc(c.address) : "")}
    ${row("ผู้แจ้ง", [who, c.reporter_phone ? `โทร ${c.reporter_phone}` : ""].filter(Boolean).map(esc).join(" · "))}
    ${row("ความน่าเชื่อถือ", cred ? esc(cred) : "")}
    ${row("แจ้งเมื่อ", esc(agoTh(c.created_at, now)))}
    ${(c.extra ?? []).map((x) => `<div class="pd-row"><b>${esc(x)}</b></div>`).join("")}
  </div>
  <div class="pd-sh">หน่วยที่ช่วยเหลือ</div>
  ${helpers}
</div>`;
}

export type UnitCard = {
  name: string;
  org?: string | null;
  status: string;
  /** "เหลือ 4/4 คน · เรือ 2/2" */
  capacity?: string | null;
  zone?: string | null;
  /** undefined = no jobs section (the command centre's own pin) */
  jobs?: { title: string; status: string; alert?: boolean }[];
  extra?: string[];
};

export function unitCardHtml(u: UnitCard): string {
  const jobs = !u.jobs
    ? ""
    : `<div class="pd-sh">งานของหน่วย</div>${
        u.jobs.length
          ? `<ul class="pd-helpers">${u.jobs.map((j) => `<li${j.alert ? ' class="alert"' : ""}><b>${esc(j.title)}</b><span>${esc(j.status)}</span></li>`).join("")}</ul>`
          : `<p class="pd-none">ว่าง ไม่มีงานตอนนี้</p>`
      }`;
  return `<div class="pd" role="dialog" aria-label="${esc(`รายละเอียดหน่วย ${u.name}`)}">
  <div class="pd-head"><span class="pd-st">${esc(u.status)}</span></div>
  <b class="pd-title">${esc(u.name)}</b>
  ${u.org && u.org !== u.name ? `<small class="pd-code">${esc(u.org)}</small>` : ""}
  <div class="pd-rows">
    ${row("กำลังที่เหลือ", u.capacity ? esc(u.capacity) : "")}
    ${row("พื้นที่", u.zone ? esc(u.zone) : "")}
    ${(u.extra ?? []).map((x) => `<div class="pd-row"><b>${esc(x)}</b></div>`).join("")}
  </div>
  ${jobs}
</div>`;
}
