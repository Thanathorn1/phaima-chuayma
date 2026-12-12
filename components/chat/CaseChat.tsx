"use client";
import { useEffect, useRef, useState } from "react";
import { Camera, CircleDot, ImagePlus, RefreshCw, Send, Video } from "lucide-react";
import { Sheet } from "@/components/Sheets";
import { ChatError, chatApi, useCaseChat } from "@/lib/case-chat";
import { chatErrorTh, chatTime, checkPick, isMine, MAX_NOTE, type ChatItem } from "@/lib/chat-core";
import "./chat.css";

/**
 * Case chat (Aum 21 Nov): status changes, notes, photos and videos from the units, the กอ.ปภ. and the reporter,
 * oldest first like LINE. Anyone signed in can read; units on the case and the centre can send. Everything optional.
 */
export function CaseChat({ caseId, canSend = true }: { caseId: string; canSend?: boolean }) {
  const { items, loading, error, me, reload } = useCaseChat(caseId);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [sendErr, setSendErr] = useState("");
  const [open, setOpen] = useState<ChatItem | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [items.length]);

  async function sendText() {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    setSendErr("");
    try {
      await chatApi.note(caseId, t);
      setText("");
      await reload();
    } catch (e) {
      setSendErr(chatErrorTh(e instanceof ChatError ? e.code : "ERROR"));
    } finally {
      setBusy(false);
    }
  }

  async function sendFiles(list: FileList | null) {
    const files = Array.from(list ?? []).slice(0, 5);
    if (!files.length) return;
    setBusy(true);
    setSendErr("");
    const caption = text.trim();
    try {
      for (const [i, f] of files.entries()) {
        const p = checkPick(f.type, f.size, f.name);
        if (!p.ok) throw new ChatError("PICK", p.error, 0);
        setProgress(0);
        await chatApi.file(caseId, f, i === 0 ? caption : "", setProgress);
      }
      if (caption) setText("");
      await reload();
    } catch (e) {
      const ce = e instanceof ChatError ? e : null;
      setSendErr(ce?.code === "PICK" || (ce?.code === "BAD_FILE_TYPE" && ce.status === 0) ? ce.message : chatErrorTh(ce?.code ?? "ERROR"));
    } finally {
      setBusy(false);
      setProgress(null);
      for (const r of [photoRef, cameraRef, videoRef]) if (r.current) r.current.value = "";
    }
  }

  return (
    <div className="ch">
      <div className="ch-list" role="log" aria-live="polite" aria-label="แชทเคส">
        {loading && <p className="ch-note">กำลังโหลดแชท…</p>}
        {!loading && error && (
          <p className="ch-err" role="alert">
            {chatErrorTh(error)}{" "}
            <button type="button" className="ch-link" onClick={() => void reload()}>
              <RefreshCw size={16} aria-hidden /> ลองใหม่
            </button>
          </p>
        )}
        {!loading && !error && items.length === 0 && <p className="ch-note">ยังไม่มีข้อความ รูป หรือวิดีโอในเคสนี้</p>}
        {items.map((it) =>
          it.type === "status" ? (
            <div key={it.id} className="ch-status">
              <CircleDot size={14} aria-hidden />
              <span>{it.text}</span>
              <time>{it.sender} · {chatTime(it.at)}</time>
            </div>
          ) : (
            <div key={it.id} className={`ch-msg${isMine(it, me) ? " mine" : ""}${it.by_reporter ? " reporter" : ""}`}>
              <div className="ch-who">{it.sender}</div>
              <div className="ch-bubble">
                {it.type === "photo" && it.url && (
                  <button type="button" className="ch-media" onClick={() => setOpen(it)} aria-label="ดูรูปขนาดใหญ่">
                    {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed link, not an optimisable asset */}
                    <img src={it.url} alt={it.text ?? "รูปจากที่เกิดเหตุ"} loading="lazy" />
                  </button>
                )}
                {it.type === "video" && it.url && <video className="ch-video" src={it.url} controls playsInline preload="metadata" />}
                {(it.type === "photo" || it.type === "video") && !it.url && <p className="ch-note">ไฟล์หมดเวลาดู กดรีเฟรช</p>}
                {it.text && <p className="ch-text">{it.text}</p>}
              </div>
              <time className="ch-time">{chatTime(it.at)}</time>
            </div>
          ),
        )}
        <div ref={endRef} />
      </div>

      {canSend && (
        <div className="ch-compose">
          {progress !== null && (
            <div className="ch-progress" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${progress}%` }} />
              <em>กำลังส่ง {progress}%</em>
            </div>
          )}
          {sendErr && <p className="ch-err" role="alert">{sendErr}</p>}
          <div className="ch-tools">
            <button type="button" className="ch-tool" disabled={busy} onClick={() => cameraRef.current?.click()}>
              <Camera size={22} aria-hidden /> ถ่ายรูป
            </button>
            <button type="button" className="ch-tool" disabled={busy} onClick={() => videoRef.current?.click()}>
              <Video size={22} aria-hidden /> วิดีโอ
            </button>
            <button type="button" className="ch-tool" disabled={busy} onClick={() => photoRef.current?.click()}>
              <ImagePlus size={22} aria-hidden /> เลือกรูป
            </button>
          </div>
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void sendFiles(e.target.files)} />
          <input ref={videoRef} type="file" accept="video/*" capture="environment" hidden onChange={(e) => void sendFiles(e.target.files)} />
          <input ref={photoRef} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => void sendFiles(e.target.files)} />
          <form
            className="ch-row"
            onSubmit={(e) => {
              e.preventDefault();
              void sendText();
            }}
          >
            <textarea
              className="ch-input"
              rows={1}
              maxLength={MAX_NOTE}
              value={text}
              placeholder="พิมพ์รายงาน หรือคำอธิบายรูป"
              aria-label="ข้อความ"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendText();
                }
              }}
            />
            <button type="submit" className="ch-send" disabled={busy || !text.trim()} aria-label="ส่งข้อความ">
              <Send size={22} aria-hidden />
            </button>
          </form>
          <p className="ch-hint">ไม่บังคับ · รูปย่อให้อัตโนมัติ · วิดีโอไม่เกิน 25 MB (ประมาณ 30 วินาที)</p>
        </div>
      )}

      {open?.url && (
        <div className="ch-viewer" role="dialog" aria-modal="true" aria-label="รูปขนาดใหญ่" onClick={() => setOpen(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed link */}
          <img src={open.url} alt={open.text ?? "รูปจากที่เกิดเหตุ"} />
          <p>{open.sender} · {chatTime(open.at)}{open.text ? ` · ${open.text}` : ""}</p>
        </div>
      )}
    </div>
  );
}

/** The chat in the shared bottom sheet (phones and the /unit screen). */
export function CaseChatSheet({ caseId, title, onClose, canSend = true }: { caseId: string; title: string; onClose: () => void; canSend?: boolean }) {
  return (
    <Sheet title="แชทเคส" sub={title} onClose={onClose}>
      <CaseChat caseId={caseId} canSend={canSend} />
    </Sheet>
  );
}
