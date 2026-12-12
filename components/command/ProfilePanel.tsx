"use client";
import { useEffect, useRef, useState } from "react";
import { Camera, ChevronLeft, MapPin, Pencil, UserRound } from "lucide-react";
import { checkProfile, meErrorTh, NAME_MAX, phoneDigits, ROLE_TH, squarePhoto, type Me, type MeLoader, type MePatch, type MeSaver } from "@/lib/me";
import { LogoutButton } from "./LogoutButton";
import "./command.css";
import "./panels.css";

function Avatar({ src, big = false }: { src: string | null | undefined; big?: boolean }) {
  return (
    <span className={`pf-avatar${big ? " big" : ""}`} aria-hidden>
      {/* signed Storage link or a local preview (blob:), so next/image optimisation does not apply */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt="" /> : <UserRound size={big ? 44 : 32} />}
    </span>
  );
}

/**
 * The signed-in person: photo, name, role, login, contact phone and the centre, with "แก้ไขโปรไฟล์" to change the
 * photo, name and phone (when `saveMe` is given), and the sign-out button (which asks first). Right-hand panel.
 */
export function ProfilePanel({
  loadMe,
  saveMe,
  centerName,
  centerPlace,
  placingCenter,
  onPinCenter,
  onLogout,
  onClose,
}: {
  loadMe?: MeLoader;
  saveMe?: MeSaver;
  centerName: string | null;
  /** where the centre is, null = not pinned yet */
  centerPlace?: { lat: number; lng: number } | null;
  /** the map is waiting for a tap to set the centre */
  placingCenter?: boolean;
  /** start / stop "tap the map to pin the centre"; absent = read-only */
  onPinCenter?: () => void;
  onLogout?: () => void | Promise<void>;
  onClose: () => void;
}) {
  const [me, setMe] = useState<Me | null>(null);
  const [err, setErr] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [staff, setStaff] = useState("");
  const [phone, setPhone] = useState("");
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [formErr, setFormErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    if (!loadMe) return;
    loadMe().then(
      (m) => alive && setMe(m),
      () => alive && setErr(true),
    );
    return () => {
      alive = false;
    };
  }, [loadMe]);

  // free the local preview when it is replaced or the panel closes
  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo.url);
  }, [photo]);

  useEffect(() => {
    if (editing) nameRef.current?.focus();
  }, [editing]);

  function startEdit() {
    setName(me?.name ?? "");
    setStaff(me?.staff_name ?? "");
    setPhone(me?.phone ?? "");
    setPhoto(null);
    setFormErr("");
    setSaved(false);
    setEditing(true);
  }

  async function pickPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // picking the same file again still fires
    if (!file) return;
    if (!file.type.startsWith("image/")) return setFormErr("เลือกไฟล์รูปภาพ");
    try {
      const blob = await squarePhoto(file);
      setPhoto({ blob, url: URL.createObjectURL(blob) });
      setFormErr("");
    } catch {
      setFormErr("เปิดรูปนี้ไม่ได้ ลองรูปอื่น (JPEG หรือ PNG)");
    }
  }

  const patch: MePatch = {};
  if (name.trim() !== (me?.name ?? "")) patch.name = name.trim();
  if (staff.trim() !== (me?.staff_name ?? "")) patch.staff_name = staff.trim();
  if (phoneDigits(phone) !== phoneDigits(me?.phone ?? "")) patch.phone = phoneDigits(phone);
  const changed = Object.keys(patch).length > 0 || photo !== null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!saveMe || saving) return;
    const bad = checkProfile(name, phone, staff);
    if (bad) return setFormErr(bad);
    if (!changed) return setEditing(false);
    setSaving(true);
    setFormErr("");
    try {
      const next = await saveMe(patch, photo?.blob ?? null);
      setMe(next);
      setPhoto(null);
      setEditing(false);
      setSaved(true);
    } catch (x) {
      setFormErr(meErrorTh(x));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="cc-panel" aria-labelledby="profile-h">
      <header className="cc-panel-h">
        <button type="button" className="cc-icon" onClick={editing ? () => setEditing(false) : onClose} aria-label="กลับ"><ChevronLeft size={20} /></button>
        <h2 id="profile-h">{editing ? "แก้ไขโปรไฟล์" : "โปรไฟล์"}</h2>
      </header>

      {editing ? (
        <form className="pf-form" onSubmit={save} noValidate>
          <div className="pf-photo">
            <Avatar src={photo?.url ?? me?.avatar_url} big />
            <label className="cc-btn">
              <Camera size={18} aria-hidden /> เปลี่ยนรูป
              <input type="file" accept="image/*" className="pf-file" onChange={pickPhoto} disabled={saving} />
            </label>
          </div>

          <label className="pf-field">
            <span>ชื่อที่แสดง</span>
            <input ref={nameRef} value={name} onChange={(e) => setName(e.target.value)} maxLength={NAME_MAX} autoComplete="name" required disabled={saving} />
          </label>
          <label className="pf-field">
            <span>ชื่อเจ้าหน้าที่</span>
            <input value={staff} onChange={(e) => setStaff(e.target.value)} maxLength={NAME_MAX} placeholder="เช่น สมหญิง รักษ์ดี" disabled={saving} />
            <small>แสดงใต้ชื่อในหน้าโปรไฟล์ · ไม่ใส่ก็ได้</small>
          </label>
          <label className="pf-field">
            <span>เบอร์ติดต่อ</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="เช่น 0812345678" disabled={saving} />
            <small>ไม่ใช่เบอร์ที่ใช้เข้าระบบ</small>
          </label>
          <div className="pf-field">
            <span>บัญชีเข้าระบบ</span>
            <p className="pf-ro">{me?.login ?? "-"}</p>
            <small>เปลี่ยนที่หน้านี้ไม่ได้</small>
          </div>

          {formErr && <p className="cc-err" role="alert">{formErr}</p>}
          <div className="pf-act">
            <button type="button" className="cc-btn big" onClick={() => setEditing(false)} disabled={saving}>ยกเลิก</button>
            <button type="submit" className="cc-btn big primary" disabled={saving || !changed}>{saving ? "กำลังบันทึก…" : "บันทึก"}</button>
          </div>
        </form>
      ) : (
        <>
          <div className="pf-card">
            <Avatar src={me?.avatar_url} big />
            <div>
              <p className="pf-name">{me?.name ?? (err ? "ไม่พบชื่อ" : loadMe ? "กำลังโหลด…" : "ผู้ใช้")}</p>
              {me?.staff_name ? (
                <p className="cc-tag pf-staff" aria-label={`ชื่อเจ้าหน้าที่ ${me.staff_name}`}>{me.staff_name}</p>
              ) : (
                me?.role && <p className="cc-tag">{ROLE_TH[me.role] ?? me.role}</p>
              )}
            </div>
          </div>
          {saved && <p className="pf-ok" role="status">บันทึกโปรไฟล์แล้ว</p>}

          <dl className="pf-rows">
            <div><dt>บัญชีเข้าระบบ</dt><dd>{me?.login ?? "-"}</dd></div>
            <div><dt>เบอร์ติดต่อ</dt><dd>{me?.phone || "-"}</dd></div>
            <div><dt>ศูนย์</dt><dd>{centerName ?? "-"}</dd></div>
            <div><dt>ที่ตั้งศูนย์</dt><dd>{centerPlace ? `${centerPlace.lat.toFixed(5)}, ${centerPlace.lng.toFixed(5)}` : "ยังไม่ได้ปักหมุด"}</dd></div>
          </dl>
          {onPinCenter && (
            <button type="button" className={`cc-btn big pf-edit${placingCenter ? " on" : ""}`} onClick={onPinCenter} aria-pressed={!!placingCenter}>
              <MapPin size={18} aria-hidden /> {placingCenter ? "แตะแผนที่ตรงที่ตั้งศูนย์… (แตะปุ่มนี้เพื่อยกเลิก)" : centerPlace ? "ย้ายหมุดที่ตั้งศูนย์" : "ปักหมุดที่ตั้งศูนย์บนแผนที่"}
            </button>
          )}
          {err && <p className="cc-err" role="alert">โหลดข้อมูลบัญชีไม่สำเร็จ</p>}

          {saveMe && me && (
            <button type="button" className="cc-btn big pf-edit" onClick={startEdit}>
              <Pencil size={18} aria-hidden /> แก้ไขโปรไฟล์
            </button>
          )}
          {onLogout && (
            <div className="pf-out">
              <LogoutButton onLogout={onLogout} big />
            </div>
          )}
        </>
      )}
    </section>
  );
}
