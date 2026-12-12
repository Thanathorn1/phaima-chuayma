"use client";

import { useEffect, useState } from "react";
import { ChevronRight, MapPinned, MessageCircleHeart, Radar, X } from "lucide-react";

const KEY = "rescuelink.victim.tour";
const STEPS = [
  { Icon: MessageCircleHeart, title: "1. บอกว่าเกิดอะไรขึ้น", body: "แตะปุ่มที่ตรงกับสถานการณ์ หรือกดไมค์แล้วพูดสั้น ๆ ไม่ต้องพิมพ์ยาว ๆ" },
  { Icon: MapPinned, title: "2. ปักหมุดที่ผู้ติดอยู่", body: "กด \"ใช้ตำแหน่งปัจจุบัน\" หรือแตะแผนที่ ถ้าแจ้งแทนคนอื่น ให้ปักที่บ้านของเขา ไม่ใช่ที่ที่คุณอยู่" },
  { Icon: Radar, title: "3. รอรับเรื่องและดูทีมที่กำลังมา", body: "ระบบส่งเรื่องให้ทีมที่มีอุปกรณ์ตรงกับภัย คุณดูสถานะและตำแหน่งทีมได้ตลอด รูปถ่ายไม่ต้องแนบก็แจ้งได้" },
] as const;

/** Three-step guide. Opens by itself on the first visit, and from the "วิธีใช้" button any time. */
export function Tour({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setI(0);
    }
  }, [open]);
  if (!open) return null;
  const s = STEPS[i];
  const last = i === STEPS.length - 1;
  const done = () => {
    try {
      window.localStorage.setItem(KEY, "1");
    } catch {
      /* private mode: the guide will just open again next time */
    }
    onClose();
  };
  return (
    <div className="v-tour" role="dialog" aria-modal="true" aria-label="วิธีใช้งาน">
      <div className="v-tourcard">
        <button type="button" className="xbtn" aria-label="ข้าม" onClick={done} style={{ alignSelf: "flex-end", marginLeft: 0 }}>
          <X size={24} aria-hidden />
        </button>
        <s.Icon size={56} aria-hidden />
        <h2>{s.title}</h2>
        <p>{s.body}</p>
        <div className="v-dots" aria-hidden>
          {STEPS.map((_, k) => (
            <i key={k} className={k === i ? "on" : ""} />
          ))}
        </div>
        <button type="button" className="btn pri big" onClick={() => (last ? done() : setI(i + 1))}>
          {last ? "เข้าใจแล้ว เริ่มเลย" : "ถัดไป"}
          {!last && <ChevronRight size={22} aria-hidden />}
        </button>
        {!last && (
          <button type="button" className="btn sec" onClick={done}>
            ข้าม
          </button>
        )}
      </div>
    </div>
  );
}

export const tourSeen = () => {
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return true;
  }
};
