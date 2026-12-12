"use client";
import { useCallback, useEffect, useState } from "react";
import { CircleDot, RefreshCw } from "lucide-react";
import { chatTime, type ChatItem } from "@/lib/chat-core";
import { VULNERABLE_LABEL } from "@/lib/labels";
import type { CommandCase } from "@/lib/command";
import { PhotoViewer } from "./PhotoViewer";
import "./panels.css";

export type ChatLoader = (caseId: string) => Promise<ChatItem[]>;

const newest = (a: ChatItem, b: ChatItem) => Date.parse(b.at) - Date.parse(a.at);

/**
 * Case details and what the reporter sent (photos, videos, notes), read-only, opened under the case summary in the
 * กอ.ปภ. panel. The nearest-units list stays below it, so this is not a separate page. What the units send is not shown
 * here: it is on the รายงาน page.
 */
export function CaseInfo({ c, loadChat }: { c: CommandCase; loadChat: ChatLoader }) {
  const [items, setItems] = useState<ChatItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<ChatItem | null>(null);

  const load = useCallback(() => {
    let alive = true;
    loadChat(c.id).then(
      (list) => {
        if (!alive) return;
        setItems(list);
        setFailed(false);
      },
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [c.id, loadChat]);
  useEffect(load, [load]);

  const mine = (items ?? []).filter((i) => i.by_reporter);
  const media = mine.filter((i) => i.type === "photo" || i.type === "video").sort(newest);
  const notes = mine.filter((i) => i.type !== "photo" && i.type !== "video" && i.text).sort(newest);
  const from = (i: ChatItem) => (i.by_reporter ? "ผู้แจ้ง" : i.team_name ?? i.sender);

  return (
    <div className="ci" id={`ci-${c.id}`}>
      <dl className="ci-rows">
        <div><dt>ที่อยู่</dt><dd>{c.address ?? "ไม่มีที่อยู่"}</dd></div>
        {/* /unit passes a smaller case (from GET /dispatches): rows it does not have are left out, not shown as "ไม่ระบุ" */}
        {c.people_count !== undefined && <div><dt>จำนวนคน</dt><dd>{c.people_count ? `${c.people_count} คน` : "ไม่ระบุ"}</dd></div>}
        {(c.vulnerable ?? []).length > 0 && <div><dt>กลุ่มเปราะบาง</dt><dd>{(c.vulnerable ?? []).map((v) => VULNERABLE_LABEL[v] ?? v).join(", ")}</dd></div>}
        {c.created_at && <div><dt>แจ้งเมื่อ</dt><dd>{chatTime(c.created_at)}</dd></div>}
        {c.lat !== null && c.lng !== null && (
          <div><dt>พิกัด</dt><dd><a href={`https://www.google.com/maps?q=${c.lat},${c.lng}`} target="_blank" rel="noopener noreferrer">{c.lat.toFixed(5)}, {c.lng.toFixed(5)}</a></dd></div>
        )}
      </dl>

      <h3 className="cc-h3">รูปจากผู้แจ้ง {items && media.length > 0 && <small>{media.length} รายการ</small>}</h3>
      {!items && !failed && <p className="cc-note">กำลังโหลดรูป…</p>}
      {failed && (
        <p className="cc-err" role="alert">
          โหลดรูปไม่สำเร็จ{" "}
          <button type="button" className="cc-link" onClick={load}><RefreshCw size={16} aria-hidden /> ลองใหม่</button>
        </p>
      )}
      {items && media.length === 0 && <p className="cc-note">ผู้แจ้งไม่ได้แนบรูป</p>}
      {media.length > 0 && (
        <ul className="ci-grid">
          {media.map((m) => (
            <li key={m.id}>
              {m.type === "photo" && m.url ? (
                <button type="button" className="ci-thumb" onClick={() => setView(m)} aria-label={`ดูรูปจาก${from(m)}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed link */}
                  <img src={m.url} alt={m.text ?? `รูปจาก${from(m)}`} loading="lazy" />
                </button>
              ) : m.type === "video" && m.url ? (
                <video className="ci-video" src={m.url} controls playsInline preload="metadata" />
              ) : (
                <p className="ci-expired">ไฟล์หมดเวลาดู กดลองใหม่</p>
              )}
              <span className={`ci-from${m.by_reporter ? " rep" : ""}`}>{from(m)} · {chatTime(m.at)}</span>
              {m.text && <span className="ci-cap">{m.text}</span>}
            </li>
          ))}
        </ul>
      )}

      {notes.length > 0 && (
        <>
          <h3 className="cc-h3">ข้อความจากผู้แจ้ง</h3>
          <ul className="ci-notes">
            {notes.slice(0, 5).map((n) => (
              <li key={n.id}>
                {n.type === "status" && <CircleDot size={14} aria-hidden />}
                <span>{n.text}</span>
                <small>{from(n)} · {chatTime(n.at)}</small>
              </li>
            ))}
          </ul>
        </>
      )}

      {view?.url && <PhotoViewer src={view.url} alt={view.text ?? `รูปจาก${from(view)}`} caption={`${from(view)} · ${chatTime(view.at)}${view.text ? ` · ${view.text}` : ""}`} onClose={() => setView(null)} />}
    </div>
  );
}
