"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Check, Link2, Phone, RotateCcw, ShieldCheck, Ship } from "lucide-react";
import { fmtKm, haversineKm } from "@/lib/geo";

const VictimMap = dynamic(() => import("./VictimMap"), { ssr: false, loading: () => <div className="v-map v-maploading">กำลังโหลดแผนที่…</div> });

const STEPS = ["รับเรื่องแล้ว", "ทีมรับเคส", "กำลังเดินทาง", "ถึงจุดเกิดเหตุ", "เสร็จสิ้น"] as const;
const VICTIM = { lat: 18.7165, lng: 98.9915 };
const START = { lat: 18.698, lng: 98.997 };
const FRAMES = 14;
const TICK_MS = 2000;
const BOAT_KM_PER_MIN = 0.33; // about 20 km/h

/**
 * What the person who asked for help sees: the steps, who is coming, how far away, and the team's position moving on
 * the map (like a ride-hailing app). Prototype: the movement is simulated. A real build needs a private tracking link per
 * case and a rounded position, see .kiro/specs/field-feedback (privacy of both victims and rescuers).
 */
export function TrackView() {
  const [frame, setFrame] = useState(0);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    timer.current = setInterval(() => setFrame((f) => Math.min(FRAMES, f + 1)), TICK_MS);
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
  }, []);

  const rescuer = useMemo(() => {
    const k = frame / FRAMES;
    return { lat: START.lat + (VICTIM.lat - START.lat) * k, lng: START.lng + (VICTIM.lng - START.lng) * k };
  }, [frame]);
  const km = haversineKm(rescuer, VICTIM) ?? 0;
  const arrived = frame >= FRAMES;
  const step = arrived ? 3 : 2;
  const eta = Math.max(1, Math.ceil(km / BOAT_KM_PER_MIN));

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="v-track">
      <h1>สถานะความช่วยเหลือ</h1>
      <p className="muted">
        เคส <b className="num">RL-0042</b> · น้ำท่วม · 4 คน
      </p>

      <VictimMap pin={VICTIM} rescuer={rescuer} height={300} />

      <section className="v-card v-driver" aria-label="ทีมที่กำลังมา">
        <div className="v-avatar" aria-hidden>
          <Ship size={30} />
        </div>
        <div className="v-driverinfo">
          <b>ทีม 3 กู้ภัยสารภี</b>
          <span>เรือกู้ภัย + เปลเคลื่อนย้าย</span>
          <span className="muted">รูปทีมจะแสดงเมื่อทีมอนุญาต</span>
        </div>
        <div className="v-eta" aria-live="polite">
          {arrived ? (
            <b>ทีมถึงแล้ว</b>
          ) : (
            <>
              <b className="num">{eta}</b>
              <span>นาที</span>
            </>
          )}
          <small className="num">{arrived ? "กำลังช่วยเหลือ" : fmtKm(km)}</small>
        </div>
      </section>

      <section className="v-card" aria-labelledby="st">
        <h2 id="st">ขั้นตอน</h2>
        <ol className="v-steps">
          {STEPS.map((s, i) => (
            <li key={s} className={i < step ? "done" : i === step ? "now" : ""} aria-current={i === step ? "step" : undefined}>
              <span className="v-stepdot">{i < step ? <Check size={16} aria-hidden /> : i + 1}</span>
              {s}
            </li>
          ))}
        </ol>
        <p className="v-msg" aria-live="polite">
          ข้อความจากทีม: {arrived ? "กำลังช่วยเหลือ · เรือจอดแล้ว" : "ออกเดินทางแล้ว กำลังไปที่จุดเกิดเหตุ"}
        </p>
      </section>

      <div className="v-row">
        <a className="btn pri big grow" href="tel:053123456">
          <Phone size={22} aria-hidden />
          โทรหาทีม
        </a>
        <button type="button" className="btn sec big grow" onClick={copyLink}>
          <Link2 size={22} aria-hidden />
          {copied ? "คัดลอกแล้ว" : "ส่งลิงก์ให้ญาติ"}
        </button>
      </div>
      <button type="button" className="btn sec" onClick={() => setFrame(0)}>
        <RotateCcw size={18} aria-hidden />
        เล่นจำลองใหม่
      </button>
      <p className="v-hint">
        <ShieldCheck size={16} aria-hidden /> ตำแหน่งทีมแสดงเฉพาะผู้ที่มีลิงก์ของเคสนี้ และหยุดแสดงเมื่อปิดงาน
      </p>
    </div>
  );
}