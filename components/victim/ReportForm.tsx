"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Camera, Check, DoorOpen, HeartPulse, LifeBuoy, LocateFixed, Mic, Minus, Pill, Plus, Send, Sparkles, Square, Utensils, X, Zap } from "lucide-react";
import { haversineKm } from "@/lib/geo";
import { getPosition } from "@/lib/progress";
import {
  EMPTY_FORM,
  HAZARD_OPTIONS,
  MAX_PHOTOS,
  NEED_OPTIONS,
  WATER_OPTIONS,
  WHO_OPTIONS,
  composeMessage,
  extractFromText,
  missingFields,
  shrinkPhoto,
  summarize,
  type FormState,
  type NeedId,
  type Photo,
} from "@/lib/victim-form";

const VictimMap = dynamic(() => import("./VictimMap"), { ssr: false, loading: () => <div className="v-map v-maploading">กำลังโหลดแผนที่…</div> });

const NEED_ICON: Record<NeedId, typeof LifeBuoy> = { trapped: LifeBuoy, injured: HeartPulse, evacuate: DoorOpen, food: Utensils, medicine: Pill, danger: Zap };

// Demo only: a case somebody already reported (12 min ago) so the duplicate hint can be shown.
const EXISTING = { code: "RL-0038", lat: 18.7165, lng: 98.9915, minutesAgo: 12 };
const DEMO_PIN = { lat: 18.7168, lng: 98.9916 };

type Recognizer = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
const recognizerCtor = () => {
  const w = window as unknown as { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

function Chip({ on, onClick, children, icon: Icon }: { on: boolean; onClick: () => void; children: React.ReactNode; icon?: typeof LifeBuoy }) {
  return (
    <button type="button" className="v-chip" aria-pressed={on} onClick={onClick}>
      {on ? <Check size={20} aria-hidden /> : Icon ? <Icon size={20} aria-hidden /> : null}
      {children}
    </button>
  );
}

export function ReportForm() {
  const [f, setF] = useState<FormState>(EMPTY_FORM);
  const set = useCallback((p: Partial<FormState>) => setF((s) => ({ ...s, ...p })), []);
  const toggle = <K extends "needs" | "who">(key: K, id: FormState[K][number]) =>
    setF((s) => ({ ...s, [key]: (s[key] as string[]).includes(id as string) ? (s[key] as string[]).filter((x) => x !== id) : [...(s[key] as string[]), id] }));

  const [filledNote, setFilledNote] = useState<string | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [photoErr, setPhotoErr] = useState<string | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [gpsErr, setGpsErr] = useState<string | null>(null);
  const [dup, setDup] = useState<"same" | "different" | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  // ----- voice -----
  const [listening, setListening] = useState(false);
  const [voiceOk, setVoiceOk] = useState(false);
  const rec = useRef<Recognizer | null>(null);
  const textRef = useRef(f.text);
  useEffect(() => {
    textRef.current = f.text;
  }, [f.text]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVoiceOk(recognizerCtor() != null);
  }, []);

  /** Read the text and tick the matching buttons. It only adds; nothing the person already chose is removed. */
  const fillFromText = useCallback((text: string) => {
    const { patch, filled } = extractFromText(text);
    if (filled.length === 0) {
      setFilledNote("ยังอ่านรายละเอียดจากข้อความไม่ได้ ลองเลือกปุ่มด้านบนแทน");
      return;
    }
    setF((s) => ({
      ...s,
      ...patch,
      needs: [...new Set([...s.needs, ...(patch.needs ?? [])])],
      who: [...new Set([...s.who, ...(patch.who ?? [])])],
    }));
    setFilledNote(`เติมช่องให้แล้ว: ${filled.join(", ")} · ตรวจดูและแก้ได้`);
  }, []);

  function toggleMic() {
    if (listening) {
      rec.current?.stop();
      return;
    }
    const Ctor = recognizerCtor();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = "th-TH";
    r.interimResults = false;
    r.continuous = true;
    r.onresult = (e) => {
      let heard = "";
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) heard += e.results[i][0].transcript;
      if (heard) {
        // update the ref at once: onend can fire before React re-renders, and it reads this ref
        textRef.current = `${textRef.current ? textRef.current + " " : ""}${heard.trim()}`;
        set({ text: textRef.current });
      }
    };
    r.onerror = () => setListening(false);
    r.onend = () => {
      setListening(false);
      fillFromText(textRef.current);
    };
    rec.current = r;
    setListening(true);
    r.start();
  }
  useEffect(() => () => rec.current?.stop(), []);

  // ----- location -----
  async function useGps() {
    setGpsBusy(true);
    setGpsErr(null);
    try {
      const p = await getPosition();
      set({ pin: { lat: p.coords.latitude, lng: p.coords.longitude } });
    } catch (e) {
      setGpsErr(e instanceof Error ? e.message : "หาตำแหน่งไม่สำเร็จ");
    } finally {
      setGpsBusy(false);
    }
  }
  const nearKm = f.pin ? haversineKm(f.pin, EXISTING) : null;
  const showDup = nearKm != null && nearKm <= 0.15 && dup == null;

  // ----- photos (optional) -----
  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    setPhotoErr(null);
    for (const file of Array.from(files).slice(0, MAX_PHOTOS - photos.length)) {
      try {
        const p = await shrinkPhoto(file);
        setPhotos((x) => (x.length >= MAX_PHOTOS ? x : [...x, p]));
      } catch (e) {
        setPhotoErr(e instanceof Error ? e.message : "แนบรูปไม่สำเร็จ");
      }
    }
  }
  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.url)), [photos]);

  const missing = missingFields(f);
  const message = useMemo(() => composeMessage(f), [f]);

  if (sent) {
    return (
      <section className="v-card v-done" aria-live="polite">
        <Check size={48} aria-hidden />
        <h1>ส่งเรื่องแล้ว (ต้นแบบ)</h1>
        <p>เลขเคสตัวอย่าง</p>
        <b className="v-code num">{sent}</b>
        <p className="muted">ในระบบจริง ระบบจะส่งเรื่องให้ทีมที่มีอุปกรณ์ตรงกับภัย และคุณจะเห็นสถานะกับตำแหน่งทีมที่กำลังมา</p>
        <Link className="btn pri big" href="/preview/victim/track">
          ดูสถานะและตำแหน่งทีม
        </Link>
        <button type="button" className="btn sec big" onClick={() => { setSent(null); setF(EMPTY_FORM); setPhotos([]); setDup(null); }}>
          แจ้งเรื่องใหม่
        </button>
      </section>
    );
  }

  return (
    <form
      className="v-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (missing.length === 0) setSent(`RL-${String(Math.floor(Math.random() * 9000) + 1000)}`);
      }}
    >
      <h1>แจ้งขอความช่วยเหลือ</h1>
      <p className="muted">แตะเลือกได้เลย ไม่ต้องพิมพ์ ใช้เวลาไม่ถึง 2 นาที</p>

      <section className="v-card" aria-labelledby="s1">
        <h2 id="s1">1. ใครต้องการความช่วยเหลือ</h2>
        <div className="v-chips two">
          <Chip on={f.reporter === "self"} onClick={() => set({ reporter: "self" })}>
            ตัวฉันเอง
          </Chip>
          <Chip on={f.reporter === "on_behalf"} onClick={() => set({ reporter: "on_behalf" })}>
            แจ้งแทนคนอื่น
          </Chip>
        </div>
        {f.reporter === "on_behalf" && <p className="v-hint">ปักหมุดที่บ้านของผู้ติดอยู่ ไม่ใช่ที่ที่คุณอยู่</p>}
      </section>

      <section className="v-card" aria-labelledby="s2">
        <h2 id="s2">2. เกิดภัยอะไร</h2>
        <div className="v-chips">
          {HAZARD_OPTIONS.map((h) => (
            <Chip key={h.id} on={f.hazard === h.id} onClick={() => set({ hazard: h.id })}>
              {h.label}
            </Chip>
          ))}
        </div>
        <h2>ต้องการอะไร (เลือกได้หลายข้อ)</h2>
        <div className="v-chips">
          {NEED_OPTIONS.map((n) => (
            <Chip key={n.id} icon={NEED_ICON[n.id]} on={f.needs.includes(n.id)} onClick={() => toggle("needs", n.id)}>
              {n.label}
            </Chip>
          ))}
        </div>
      </section>

      <section className="v-card" aria-labelledby="s3">
        <h2 id="s3">3. มีกี่คน มีใครบ้าง</h2>
        <div className="v-stepper">
          <button type="button" className="btn sec" aria-label="ลดจำนวนคน" onClick={() => set({ people: Math.max(1, f.people - 1) })}>
            <Minus size={22} aria-hidden />
          </button>
          <b className="num" aria-live="polite">
            {f.people}
          </b>
          <button type="button" className="btn sec" aria-label="เพิ่มจำนวนคน" onClick={() => set({ people: Math.min(99, f.people + 1) })}>
            <Plus size={22} aria-hidden />
          </button>
          <span>คน</span>
        </div>
        <div className="v-chips">
          {WHO_OPTIONS.map((w) => (
            <Chip key={w.id} on={f.who.includes(w.id)} onClick={() => toggle("who", w.id)}>
              {w.label}
            </Chip>
          ))}
        </div>
        {f.hazard === "flood" && (
          <>
            <h2>น้ำสูงแค่ไหน</h2>
            <div className="v-chips">
              {WATER_OPTIONS.map((w) => (
                <Chip key={w.id} on={f.water === w.id} onClick={() => set({ water: f.water === w.id ? null : w.id })}>
                  {w.label}
                </Chip>
              ))}
            </div>
            <Chip on={f.rising} onClick={() => set({ rising: !f.rising })}>
              น้ำกำลังเพิ่มขึ้น
            </Chip>
          </>
        )}
        {f.hazard === "earthquake" && (
          <Chip on={f.heard} onClick={() => set({ heard: !f.heard })}>
            ได้ยินเสียงผู้ติดอยู่ตอบกลับ
          </Chip>
        )}
      </section>

      <section className="v-card" aria-labelledby="s4">
        <h2 id="s4">4. อยู่ที่ไหน</h2>
        <div className="v-row">
          <button type="button" className="btn pri big" disabled={gpsBusy} onClick={useGps}>
            <LocateFixed size={22} aria-hidden />
            {gpsBusy ? "กำลังหาตำแหน่ง…" : "ใช้ตำแหน่งปัจจุบัน"}
          </button>
          <button type="button" className="btn sec" onClick={() => set({ pin: DEMO_PIN })}>
            จุดตัวอย่าง (เดโม)
          </button>
        </div>
        {gpsErr && <p className="v-err">{gpsErr} · แตะบนแผนที่เพื่อปักหมุดแทนได้</p>}
        <VictimMap pin={f.pin} onPin={(p) => set({ pin: p })} height={240} />
        <p className="v-hint">{f.pin ? `ปักหมุดแล้ว ${f.pin.lat.toFixed(5)}, ${f.pin.lng.toFixed(5)} · ลากหมุดเพื่อปรับ` : "แตะบนแผนที่เพื่อวางหมุดตรงที่ผู้ติดอยู่"}</p>
        {showDup && (
          <div className="v-dup" role="alert">
            <b>มีคนแจ้งใกล้จุดนี้แล้ว</b>
            <span>
              เคส {EXISTING.code} ห่างประมาณ {Math.round((nearKm ?? 0) * 1000)} ม. แจ้งเมื่อ {EXISTING.minutesAgo} นาทีที่แล้ว เป็นเหตุเดียวกันไหม
            </span>
            <div className="v-row">
              <button type="button" className="btn pri" onClick={() => setDup("same")}>
                ใช่ เพิ่มข้อมูลในเคสเดิม
              </button>
              <button type="button" className="btn sec" onClick={() => setDup("different")}>
                ไม่ใช่ คนละบ้าน
              </button>
            </div>
          </div>
        )}
        {dup === "same" && <p className="v-ok">จะส่งเป็นข้อมูลเพิ่มเติมของเคส {EXISTING.code} ไม่สร้างเคสใหม่</p>}
        {dup === "different" && <p className="v-ok">จะสร้างเป็นเคสใหม่ เจ้าหน้าที่ตรวจซ้ำอีกครั้งก่อนรวมเคส</p>}
      </section>

      <section className="v-card" aria-labelledby="s5">
        <h2 id="s5">5. เบอร์ติดต่อ</h2>
        <input
          className="input"
          inputMode="tel"
          autoComplete="tel"
          placeholder="เช่น 081-234-5678"
          value={f.phone}
          onChange={(e) => set({ phone: e.target.value })}
          aria-label="เบอร์โทรติดต่อ"
        />
        <p className="v-hint">ใส่เบอร์ จะช่วยให้ทีมโทรยืนยันและถามทางได้</p>
      </section>

      <section className="v-card" aria-labelledby="s6">
        <h2 id="s6">6. พูดหรือพิมพ์เพิ่มเติม (ไม่บังคับ)</h2>
        <div className="v-row">
          <button type="button" className={`btn ${listening ? "dan" : "sec"} big`} onClick={toggleMic} disabled={!voiceOk} aria-pressed={listening}>
            {listening ? <Square size={20} aria-hidden /> : <Mic size={22} aria-hidden />}
            {listening ? "หยุดฟัง" : "กดแล้วพูด"}
          </button>
          {listening && <span className="v-listen">กำลังฟัง… พูดได้เลย</span>}
        </div>
        {!voiceOk && <p className="v-hint">เบราว์เซอร์นี้ยังไม่รองรับการพูด พิมพ์หรือวางข้อความแล้วกดปุ่มด้านล่างแทน</p>}
        <textarea
          className="input"
          rows={3}
          maxLength={1000}
          placeholder="เช่น ติดอยู่บนหลังคา น้ำถึงชั้นสอง มีลูก 2 คน"
          value={f.text}
          onChange={(e) => set({ text: e.target.value })}
          aria-label="รายละเอียดเพิ่มเติม"
        />
        <button type="button" className="btn sec" disabled={!f.text.trim()} onClick={() => fillFromText(f.text)}>
          <Sparkles size={20} aria-hidden />
          เติมช่องให้จากข้อความ
        </button>
        {filledNote && (
          <p className="v-ok" role="status">
            {filledNote}
          </p>
        )}
      </section>

      <section className="v-card" aria-labelledby="s7">
        <h2 id="s7">7. แนบรูปเหตุการณ์ (ไม่บังคับ)</h2>
        <p className="v-hint">ไม่แนบรูปก็แจ้งได้ รูปช่วยให้ทีมเห็นสถานการณ์ แนบได้ไม่เกิน {MAX_PHOTOS} รูป ระบบย่อรูปและลบข้อมูลตำแหน่งในรูปให้</p>
        <label className={`btn sec big${photos.length >= MAX_PHOTOS ? " off" : ""}`}>
          <Camera size={22} aria-hidden />
          ถ่ายรูป / เลือกรูป
          <input type="file" accept="image/*" multiple hidden disabled={photos.length >= MAX_PHOTOS} onChange={(e) => { void addPhotos(e.target.files); e.target.value = ""; }} />
        </label>
        {photoErr && <p className="v-err">{photoErr}</p>}
        {photos.length > 0 && (
          <ul className="v-photos">
            {photos.map((p) => (
              <li key={p.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="รูปที่แนบ" />
                <button type="button" aria-label="เอารูปออก" onClick={() => setPhotos((x) => x.filter((y) => y.id !== p.id))}>
                  <X size={18} aria-hidden />
                </button>
                <small className="num">{Math.round(p.bytes / 1024)} KB</small>
              </li>
            ))}
          </ul>
        )}
      </section>

      <details className="v-card v-preview">
        <summary>ดูข้อความที่ระบบจะส่งถึงทีม</summary>
        <pre>{message}</pre>
      </details>

      <div className="v-sendbar">
        <div className="v-sum" aria-live="polite">
          {summarize(f)}
        </div>
        {missing.length > 0 && <p className="v-missing">ยังขาด: {missing.join(" · ")}</p>}
        <button type="submit" className="btn pri big" disabled={missing.length > 0}>
          <Send size={22} aria-hidden />
          ส่งเรื่องขอความช่วยเหลือ
        </button>
      </div>
    </form>
  );
}
