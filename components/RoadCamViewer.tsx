"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ExternalLink, Star, Video, X } from "lucide-react";
import { fmtKm } from "@/lib/geo";
import { ROAD_CAM_SOURCE_URL, roadCamName, type RoadCam, type RoadCamView } from "@/lib/road-cameras";

type Phase = "loading" | "playing" | "failed";
const START_TIMEOUT_MS = 15000;

/** Live video (HLS) or a still that reloads every 2 s. Safari / iOS play HLS natively; other browsers use hls.js. */
function CamPlayer({ view, name, onPhase }: { view: RoadCamView; name: string; onPhase: (p: Phase) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!view.img) return;
    const t = setInterval(() => setTick((n) => n + 1), 2000);
    return () => clearInterval(t);
  }, [view.img]);

  useEffect(() => {
    const v = video.current;
    const src = view.hls;
    if (!v || !src) return;
    // stopped: closed, or failed once (the parent then unmounts this player, which tears the stream down)
    let done = false;
    let hls: import("hls.js").default | null = null;
    const set = (p: Phase) => {
      if (done) return;
      onPhase(p);
      if (p === "failed") done = true;
    };
    set("loading");
    const timer = setTimeout(() => v.readyState < 2 && set("failed"), START_TIMEOUT_MS);
    const playing = () => set("playing");
    const failed = () => set("failed");
    v.addEventListener("playing", playing);
    v.addEventListener("error", failed);
    if (v.canPlayType("application/vnd.apple.mpegurl")) {
      v.src = src;
      void v.play().catch(() => {});
    } else {
      void import("hls.js").then(({ default: Hls }) => {
        if (done || !video.current) return;
        if (!Hls.isSupported()) return set("failed");
        hls = new Hls({ lowLatencyMode: false, maxBufferLength: 10, manifestLoadingMaxRetry: 1, levelLoadingMaxRetry: 2 });
        hls.on(Hls.Events.ERROR, (_e, d) => d.fatal && set("failed"));
        hls.on(Hls.Events.MANIFEST_PARSED, () => void v.play().catch(() => {}));
        hls.loadSource(src);
        hls.attachMedia(v);
      });
    }
    return () => {
      done = true;
      clearTimeout(timer);
      v.removeEventListener("playing", playing);
      v.removeEventListener("error", failed);
      hls?.destroy(); // stops downloading the stream
      v.removeAttribute("src");
      v.load();
    };
  }, [view.hls, onPhase]);

  if (view.img) {
    const src = `${view.img}${view.img.includes("?") ? "&" : "?"}i=${tick}`;
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={`ภาพจากกล้อง ${name}`} onLoad={() => onPhase("playing")} onError={() => onPhase("failed")} />
    );
  }
  return <video ref={video} muted playsInline autoPlay controls aria-label={`ภาพสดจากกล้อง ${name}`} />;
}

/** Full-screen look at one DOH road camera, opened by tapping its pin. */
export function RoadCamViewer({
  cam,
  distanceKm,
  onClose,
  starred,
  onStar,
}: {
  cam: RoadCam;
  distanceKm: number | null;
  onClose: () => void;
  /** this camera is in the starred list (ติดดาว) */
  starred?: boolean;
  /** star / unstar; without it the button is left out (e.g. the team dashboard) */
  onStar?: () => void;
}) {
  const [dir, setDir] = useState(0);
  const [phase, setPhase] = useState<Phase>("loading");
  // directions that already failed: when one is off (about 1 in 3 DOH streams is), try the next by itself
  const [tried, setTried] = useState<number[]>([]);
  const view = cam.views[Math.min(dir, cam.views.length - 1)];
  const name = roadCamName(cam);
  const onPhase = useCallback(
    (p: Phase) => {
      if (p !== "failed") return setPhase(p);
      const failedNow = tried.includes(dir) ? tried : [...tried, dir];
      setTried(failedNow);
      const next = cam.views.findIndex((_, i) => !failedNow.includes(i));
      if (next >= 0) setDir(next);
      else setPhase("failed");
    },
    [cam.views, dir, tried],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div className="camview" role="dialog" aria-modal="true" aria-label={`กล้อง ${name}`} onClick={onClose}>
      <div className="camcard" onClick={(e) => e.stopPropagation()}>
        <div className="camhead">
          <Video size={22} aria-hidden />
          <div className="camtitle">
            <b>{name}</b>
            <span>กล้องกรมทางหลวง · {cam.code}</span>
          </div>
          {onStar && (
            <button type="button" className="camstar-btn" aria-pressed={!!starred} onClick={onStar} title={starred ? "เอาออกจากกล้องติดดาว" : "ติดดาวไว้ดูบ่อย หรือเฝ้าระวังพิเศษ"}>
              <Star size={20} fill={starred ? "currentColor" : "none"} aria-hidden />
              <span>{starred ? "ติดดาวแล้ว" : "ติดดาว"}</span>
            </button>
          )}
          <button type="button" className="xbtn" aria-label="ปิดภาพกล้อง" onClick={onClose} style={{ marginLeft: 0 }}>
            <X size={24} aria-hidden />
          </button>
        </div>

        {cam.views.length > 1 && (
          <div className="camdirs" role="tablist" aria-label="ทิศทางกล้อง">
            {cam.views.map((v, i) => (
              <button
                key={v.dir}
                type="button"
                role="tab"
                aria-selected={i === dir}
                className="camdir"
                onClick={() => {
                  // a tap on a direction always tries it again
                  setTried((t) => t.filter((x) => x !== i));
                  setPhase("loading");
                  setDir(i);
                }}
              >
                {v.tab ?? (v.dir === "in" ? "ขาเข้า" : "ขาออก")}
              </button>
            ))}
          </div>
        )}

        <div className="camimg">
          {phase !== "failed" && <CamPlayer key={`${cam.id}-${view.dir}`} view={view} name={name} onPhase={onPhase} />}
          {phase === "loading" && <div className="camwait">กำลังต่อภาพสด…</div>}
          {phase === "failed" && (
            <div className="empty">
              กล้องนี้ไม่ส่งภาพตอนนี้{cam.views.length > 1 ? " (ลองครบทุกทิศทางแล้ว)" : ""} ลองกล้องอื่นที่ใกล้กัน หรือเปิดที่เว็บกรมทางหลวง
            </div>
          )}
          {phase === "playing" && <span className="camlive">สด</span>}
        </div>

        <div className="camnote">
          {distanceKm != null ? `ภาพถนนห่างจุดเกิดเหตุ ${fmtKm(distanceKm)} ไม่ใช่ภาพจุดเกิดเหตุ` : "ภาพถนน ไม่ใช่ภาพจุดเกิดเหตุ"}
          {view.label ? ` · ${view.label}` : ""}
        </div>
        <div className="camfoot">
          <span>ที่มา: กรมทางหลวง (highwaytraffic.go.th)</span>
          <a className="btn sec" href={ROAD_CAM_SOURCE_URL} target="_blank" rel="noreferrer">
            <ExternalLink size={18} aria-hidden />
            เปิดเว็บกรมทางหลวง
          </a>
        </div>
      </div>
    </div>,
    document.body,
  );
}
