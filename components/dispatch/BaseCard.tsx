"use client";
import { useRef, useState } from "react";
import { Camera, LocateFixed, MapPin } from "lucide-react";
import { shrinkPhoto } from "@/lib/case-chat";
import { unitApi, type MyTeam } from "@/lib/dispatch-api";
import { GEO_ERROR_TH, parseGeo } from "@/lib/geo-link";

/**
 * The unit's base / standby point (Film 20 Nov). กอ.ปภ. may register a unit without a base; the leader sets it here when
 * the unit reaches its standby point. Without a base the unit is not in the centre's nearest-unit list.
 */
export function BaseCard({
  team,
  onSaved,
  onPickOnMap,
  picking = false,
}: {
  team: MyTeam;
  onSaved: () => void;
  /** start "tap the map to set the base" on a map next to this card */
  onPickOnMap?: () => void;
  picking?: boolean;
}) {
  const hasBase = team.lat != null && team.lng != null;
  const [open, setOpen] = useState(!hasBase);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [link, setLink] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  /** photo of the base → private storage → the กอ.ปภ. sees it when they open this unit */
  async function sendPhoto(file: File) {
    setPhotoBusy(true);
    setMsg(null);
    try {
      const blob = await shrinkPhoto(file);
      const type = blob !== file ? "image/jpeg" : (file.type || "image/jpeg").toLowerCase();
      const start = await unitApi.basePhotoStart(type, blob.size);
      const put = await fetch(start.upload.url, { method: "PUT", headers: start.upload.headers, body: blob });
      if (!put.ok) throw new Error(`upload ${put.status}`);
      await unitApi.basePhotoDone(start.path);
      setMsg({ ok: true, text: "ส่งรูปฐานแล้ว · กอ.ปภ. เห็นรูปนี้ในหน้ารายละเอียดหน่วย" });
      onSaved();
    } catch (e) {
      const code = (e as { code?: string })?.code;
      setMsg({
        ok: false,
        text: code === "NOT_LEADER" ? "เฉพาะหัวหน้าหน่วยส่งรูปฐานได้" : code === "BAD_FILE_TYPE" || code === "TOO_LARGE" ? "ใช้รูป JPG/PNG/HEIC ไม่เกิน 10 MB" : "ส่งรูปไม่สำเร็จ ลองอีกครั้ง",
      });
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function save(lat: number, lng: number) {
    setBusy(true);
    setMsg(null);
    try {
      await unitApi.setBase(lat, lng);
      setMsg({ ok: true, text: `ตั้งฐานแล้ว ${lat.toFixed(5)}, ${lng.toFixed(5)} · กอ.ปภ. เห็นหน่วยนี้ในรายชื่อใกล้สุดแล้ว` });
      setLink("");
      setOpen(false);
      onSaved();
    } catch (e) {
      const code = (e as { code?: string })?.code;
      setMsg({ ok: false, text: code === "NOT_LEADER" ? "เฉพาะหัวหน้าหน่วยตั้งฐานได้" : "บันทึกไม่สำเร็จ ลองอีกครั้ง" });
    } finally {
      setBusy(false);
    }
  }

  function here() {
    if (!navigator.geolocation) return setMsg({ ok: false, text: "เครื่องนี้หาตำแหน่งไม่ได้ วางลิงก์ Google Maps แทน" });
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => void save(p.coords.latitude, p.coords.longitude),
      () => {
        setBusy(false);
        setMsg({ ok: false, text: "ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง เปิดสิทธิ์ตำแหน่งในเบราว์เซอร์ หรือวางลิงก์ Google Maps แทน" });
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  function fromLink() {
    const g = parseGeo(link);
    if (!g.ok) return setMsg({ ok: false, text: GEO_ERROR_TH[g.reason] });
    void save(g.lat, g.lng);
  }

  return (
    <section className={`dp-base${hasBase ? "" : " warn"}`} aria-label="ที่ตั้งฐานของหน่วย">
      <div className="dp-base-h">
        <MapPin size={18} aria-hidden />
        <span>{hasBase ? `ฐาน/จุดสแตนบาย ${team.lat!.toFixed(4)}, ${team.lng!.toFixed(4)}` : "ยังไม่ได้ตั้งที่ตั้งฐาน · กอ.ปภ. ยังมอบงานให้หน่วยนี้ไม่ได้"}</span>
        {hasBase && !open && (
          <button type="button" className="btn sec" onClick={() => setOpen(true)}>
            อัปเดตฐาน
          </button>
        )}
      </div>
      {team.base_photo_url && (
        <figure className="dp-base-photo">
          {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed link */}
          <img src={team.base_photo_url} alt={`รูปฐานของ ${team.name}`} />
          <figcaption>รูปฐานที่ กอ.ปภ. เห็น{team.base_photo_at ? ` · ${new Date(team.base_photo_at).toLocaleString("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : ""}</figcaption>
        </figure>
      )}
      {open && (
        <div className="dp-base-body">
          <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files?.[0] && void sendPhoto(e.target.files[0])} />
          <button type="button" className="btn" disabled={photoBusy} onClick={() => fileRef.current?.click()}>
            <Camera size={18} aria-hidden /> {photoBusy ? "กำลังส่งรูป…" : team.base_photo_url ? "ถ่ายรูปฐานใหม่" : "ถ่ายรูปฐาน"}
          </button>
          <button type="button" className="btn" disabled={busy} onClick={here}>
            <LocateFixed size={18} aria-hidden /> {busy ? "กำลังบันทึก…" : "ตั้งฐานที่ตำแหน่งตอนนี้"}
          </button>
          {onPickOnMap && (
            <button type="button" className={`btn sec${picking ? " on" : ""}`} disabled={busy} aria-pressed={picking} onClick={onPickOnMap}>
              <MapPin size={18} aria-hidden /> {picking ? "ยกเลิกการปักฐานบนแผนที่" : "แตะบนแผนที่เพื่อปักฐาน"}
            </button>
          )}
          <div className="dp-base-link">
            <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="หรือวางลิงก์ Google Maps / พิกัด" aria-label="ลิงก์ Google Maps ของฐาน" />
            <button type="button" className="btn sec" disabled={busy || !link.trim()} onClick={fromLink}>
              ใช้ลิงก์นี้
            </button>
          </div>
          {hasBase && (
            <button type="button" className="btn sec" onClick={() => setOpen(false)}>
              ปิด
            </button>
          )}
        </div>
      )}
      {msg && <p className={msg.ok ? "dp-base-ok" : "dp-base-err"} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
    </section>
  );
}
