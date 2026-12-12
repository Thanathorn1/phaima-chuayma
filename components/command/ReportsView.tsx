"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Camera, ChevronLeft, FileText, RefreshCw, Video, X } from "lucide-react";
import { chatTime, type ChatItem } from "@/lib/chat-core";
import { caseTitle, CommandError, type CommandCase, type CommandSource } from "@/lib/command";
import { HAZARD_LABEL, urgencyInfo, VULNERABLE_LABEL } from "@/lib/labels";
import type { SummaryFetcher } from "@/lib/report-summary";
import { buildGroups, countKinds, loadAllChats, type ReportFilter } from "@/lib/reports";
import type { HazardType } from "@/lib/types";
import { LogoutButton } from "./LogoutButton";
import { SummaryReport } from "./SummaryReport";
import "./command.css";
import "./reports.css";

// the signed links in the chat last about 10 minutes: read again well before that
const REFRESH_MS = 4 * 60 * 1000;

type View = "summary" | "media";

const VIEWS: { key: View; label: string }[] = [
  { key: "summary", label: "สรุปเคส" },
  { key: "media", label: "รูป วิดีโอ จากหน่วย" },
];

const FILTERS: { key: ReportFilter; label: string }[] = [
  { key: "all", label: "ทั้งหมด" },
  { key: "photo", label: "รูป" },
  { key: "video", label: "วิดีโอ" },
  { key: "note", label: "ข้อความ" },
];

const KIND_ICON = { photo: Camera, video: Video, note: FileText } as const;
const KIND_TH = { photo: "รูป", video: "วิดีโอ", note: "ข้อความ" } as const;

type Loaded = { cases: CommandCase[]; chats: Record<string, ChatItem[]>; failed: number; at: number };

/**
 * Reports for the กอ.ปภ.: "สรุปเคส" (how many cases are left / helped, with a Word download) and
 * "รูป วิดีโอ จากหน่วย" (photos, videos and notes that units sent into their cases, grouped by case). Read-only.
 * Opening a case to answer or send files stays on /command (the case chat there).
 */
export function ReportsView({
  source,
  loadChat,
  loadSummary,
  backHref,
  onLogout,
}: {
  source: Pick<CommandSource, "myRole" | "cases">;
  loadChat: (caseId: string) => Promise<ChatItem[]>;
  loadSummary: SummaryFetcher;
  backHref: string;
  onLogout?: () => void | Promise<void>;
}) {
  const [view, setView] = useState<View>("summary");
  const [data, setData] = useState<Loaded | null>(null);
  const [err, setErr] = useState("");
  const [fatal, setFatal] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<ReportFilter>("all");
  const [open, setOpen] = useState<ChatItem | null>(null);
  const [summaryKey, setSummaryKey] = useState(0);

  useEffect(() => {
    let alive = true;
    source.myRole().then(
      (role) => alive && role && role !== "dispatcher" && setFatal("บัญชีนี้ไม่ใช่เจ้าหน้าที่ กอ.ปภ. หน้านี้ใช้ได้เฉพาะบัญชี dispatcher"),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [source]);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const cases = await source.cases();
      const { chats, failed } = await loadAllChats(cases, loadChat);
      setData({ cases, chats, failed, at: Date.now() });
      setErr("");
    } catch (e) {
      setErr(e instanceof CommandError ? e.thai : "โหลดรายงานไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }, [source, loadChat]);

  // the photos and videos are read only while that tab is open (one request per open case)
  useEffect(() => {
    if (view !== "media" || fatal) return;
    const first = setTimeout(() => void load(), 0);
    const t = setInterval(() => !document.hidden && void load(), REFRESH_MS);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [view, fatal, load]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const counts = useMemo(() => countKinds(data?.chats ?? {}), [data]);
  const groups = useMemo(() => (data ? buildGroups(data.cases, data.chats, filter) : []), [data, filter]);

  const logoutBtn = onLogout && <LogoutButton onLogout={onLogout} />;
  const refreshing = view === "media" && busy;

  function refresh() {
    if (view === "media") void load();
    else setSummaryKey((k) => k + 1);
  }

  if (fatal) {
    return (
      <main className="cc cc-fatal rp">
        <h1>รายงาน</h1>
        <p className="cc-err" role="alert">{fatal}</p>
        <div className="cc-top-actions">
          <Link href={backHref} className="cc-btn"><ChevronLeft size={18} aria-hidden /> กลับ</Link>
          {logoutBtn}
        </div>
      </main>
    );
  }

  return (
    <main className="cc rp">
      <header className="cc-top rp-top">
        <Link href={backHref} className="cc-btn" aria-label="กลับไปศูนย์สั่งการ">
          <ChevronLeft size={18} aria-hidden /> <span className="cc-hide-sm">ศูนย์สั่งการ</span>
        </Link>
        <div className="rp-title">
          <h1>รายงาน</h1>
          <p className="cc-sub">
            {view === "summary"
              ? "เหลือกี่เคส ช่วยแล้วกี่เคส และดาวน์โหลดเป็น Word"
              : `รูป วิดีโอ และข้อความที่หน่วยส่งเข้าเคส${data ? ` · อัปเดต ${new Date(data.at).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" })}` : ""}`}
          </p>
        </div>
        <div className="cc-top-actions rp-actions">
          <button type="button" className="cc-btn" onClick={refresh} disabled={refreshing} aria-label="รีเฟรช">
            <RefreshCw size={18} aria-hidden /> <span className="cc-hide-sm">{refreshing ? "กำลังโหลด…" : "รีเฟรช"}</span>
          </button>
          {logoutBtn}
        </div>
      </header>

      <div className="rp-filters rp-views" role="tablist" aria-label="หมวดรายงาน">
        {VIEWS.map((v) => (
          <button key={v.key} type="button" role="tab" aria-selected={view === v.key} className="rp-chip" onClick={() => setView(v.key)}>
            {v.label}
          </button>
        ))}
      </div>

      {view === "summary" ? (
        <SummaryReport loadSummary={loadSummary} reloadKey={summaryKey} />
      ) : (
        <>
          <div className="rp-filters" role="tablist" aria-label="ชนิดรายงาน">
            {FILTERS.map((f) => (
              <button key={f.key} type="button" role="tab" aria-selected={filter === f.key} className="rp-chip" onClick={() => setFilter(f.key)}>
                {f.label} <b>{counts[f.key]}</b>
              </button>
            ))}
          </div>

          {err && <p className="cc-err rp-msg" role="alert">{err}</p>}
          {data && data.failed > 0 && <p className="cc-warn rp-msg" role="status">โหลดไม่สำเร็จ {data.failed} เคส กดรีเฟรชเพื่อลองใหม่</p>}

          <div className="rp-body">
            {!data && !err && <p className="cc-note">กำลังโหลดรูปและรายงาน…</p>}
            {data && groups.length === 0 && (
              <p className="cc-note">
                {counts.all === 0 ? "ยังไม่มีหน่วยส่งรูป วิดีโอ หรือข้อความเข้ามาในเคสที่เปิดอยู่" : "ไม่มีรายการชนิดนี้"}
              </p>
            )}
            {groups.map((g) => {
              const u = urgencyInfo(g.caseData.urgency);
              return (
                <section key={g.caseData.id} className="rp-group" aria-labelledby={`rp-${g.caseData.id}`}>
                  <header className="rp-group-h">
                    <span className={`cc-tag ${u.cls}`}>{u.word}</span>
                    <div>
                      <h2 id={`rp-${g.caseData.id}`}>
                        {caseTitle(g.caseData, (h) => HAZARD_LABEL[h as HazardType] ?? h, (v) => VULNERABLE_LABEL[v] ?? v)}
                      </h2>
                      <p className="cc-meta">{g.caseData.code ? `${g.caseData.code} · ` : ""}{g.items.length} รายการ</p>
                    </div>
                  </header>
                  <ul className="rp-grid">
                    {g.items.map((it) => {
                      const kind = it.type as keyof typeof KIND_ICON;
                      const Icon = KIND_ICON[kind];
                      return (
                        <li key={it.id} className="rp-card">
                          {it.type === "photo" && it.url && (
                            <button type="button" className="rp-thumb" onClick={() => setOpen(it)} aria-label="ดูรูปขนาดใหญ่">
                              {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed link, not an optimisable asset */}
                              <img src={it.url} alt={it.text ?? "รูปจากหน่วย"} loading="lazy" />
                            </button>
                          )}
                          {it.type === "video" && it.url && <video className="rp-thumb" src={it.url} controls playsInline preload="metadata" />}
                          {(it.type === "photo" || it.type === "video") && !it.url && <p className="rp-expired">ไฟล์หมดเวลาดู กดรีเฟรช</p>}
                          {it.type === "note" && <p className="rp-note">{it.text}</p>}
                          <div className="rp-meta">
                            <span className="rp-kind"><Icon size={16} aria-hidden /> {KIND_TH[kind]}</span>
                            <b>{it.team_name ?? it.sender}</b>
                            <time dateTime={it.at}>{chatTime(it.at)}</time>
                          </div>
                          {it.type !== "note" && it.text && <p className="rp-cap">{it.text}</p>}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      )}

      {open?.url && (
        <div className="rp-viewer" role="dialog" aria-modal="true" aria-label="รูปขนาดใหญ่" onClick={() => setOpen(null)}>
          <button type="button" className="rp-close" aria-label="ปิด" onClick={() => setOpen(null)}><X size={22} aria-hidden /></button>
          {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed link */}
          <img src={open.url} alt={open.text ?? "รูปจากหน่วย"} onClick={(e) => e.stopPropagation()} />
          <p>{open.team_name ?? open.sender} · {chatTime(open.at)}{open.text ? ` · ${open.text}` : ""}</p>
        </div>
      )}
    </main>
  );
}
