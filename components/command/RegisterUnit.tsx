"use client";

import { useState } from "react";
import { Check, Copy, MapPin, Plus, X } from "lucide-react";
import { buildNewUnit, COMMAND_ERROR_TH, CommandError, EQUIPMENT_TH, UNIT_KIND_TH, type Registered, type CommandSource } from "@/lib/command";
import { GEO_ERROR_TH, parseGeo } from "@/lib/geo-link";

type Row = { item: string; qty: string };
const EMPTY = { name: "", org_name: "", kind: "rescue", zone: "", people_total: "", leader_name: "", leader_phone: "", leader_password: "" };

/**
 * R2: the centre registers a unit (name, where from, leader, people, equipment + counts, base pin).
 * The join code comes back once; the screen keeps it until the dispatcher closes it.
 */
export function RegisterUnit({
  source,
  placed,
  placing,
  onPlaceToggle,
  onPlaceSet,
  onDone,
  onClose,
}: {
  source: CommandSource;
  placed: { lat: number; lng: number } | null;
  placing: boolean;
  onPlaceToggle: () => void;
  /** set the base from a pasted Google Maps link */
  onPlaceSet: (lat: number, lng: number) => void;
  onDone: () => void;
  onClose: () => void;
}) {
  const [f, setF] = useState(EMPTY);
  const [rows, setRows] = useState<Row[]>([{ item: "boat", qty: "" }]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState("");
  const [done, setDone] = useState<Registered | null>(null);
  const [copied, setCopied] = useState(false);
  const [link, setLink] = useState("");
  const [linkErr, setLinkErr] = useState("");
  const [sentPhone, setSentPhone] = useState("");
  const [hadBase, setHadBase] = useState(false);

  function applyLink(v: string) {
    setLink(v);
    if (!v.trim()) return setLinkErr("");
    const g = parseGeo(v);
    if (g.ok) {
      setLinkErr("");
      onPlaceSet(g.lat, g.lng);
    } else setLinkErr(GEO_ERROR_TH[g.reason]);
  }

  const set = (k: keyof typeof EMPTY) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setFail("");
    const r = buildNewUnit({ ...f, equipment: rows, lat: placed?.lat ?? null, lng: placed?.lng ?? null });
    if (!r.ok) {
      setErrors(r.errors);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      setSentPhone(r.body.leader_phone ?? "");
      setHadBase(r.body.lat !== undefined);
      setDone(await source.register(r.body));
      onDone();
    } catch (err) {
      setFail(err instanceof CommandError ? err.thai : "ลงทะเบียนไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  if (done) {
    const site = typeof location !== "undefined" ? location.origin : "";
    const noBase = hadBase ? "" : "\nหน่วยยังไม่มีที่ตั้งฐาน: ไปถึงจุดสแตนบายแล้วกด \"ตั้งที่ตั้งฐาน\" ในหน้า /unit";
    // the centre set a password: the leader logs in now (phone + that password); otherwise the one-time join code
    const msg = done.leader_login
      ? `หน่วย ${done.team.name} ลงทะเบียนกับ กอ.ปภ. แล้ว\nเข้าระบบที่ ${site}/login\nเบอร์: ${done.leader_login.phone}\nรหัสผ่าน: ตามที่ กอ.ปภ. แจ้ง (เปลี่ยนเองได้ภายหลัง)\nรับงานที่ ${site}/unit${noBase}`
      : `หน่วย ${done.team.name} ลงทะเบียนกับ กอ.ปภ. แล้ว\nหัวหน้าหน่วยสมัครที่ ${site}/join\nรหัสเข้าร่วม: ${done.join_code}\nเบอร์ที่ใช้สมัคร: ${sentPhone}\nแล้วตั้งรหัสผ่านเอง · เข้าระบบด้วยเบอร์นี้ · รับงานที่ ${site}/unit${noBase}`;
    return (
      <section className="cc-panel" aria-labelledby="reg-done">
        <header className="cc-panel-h">
          <h2 id="reg-done">ลงทะเบียนแล้ว</h2>
          <button type="button" className="cc-icon" onClick={onClose} aria-label="ปิด"><X size={20} /></button>
        </header>
        <p className="cc-ok">หน่วย <b>{done.team.name}</b> อยู่ในระบบแล้ว</p>
        {done.leader_login ? (
          <p className="cc-ok">
            หัวหน้าหน่วย<b>เข้าระบบได้เลย</b>ที่หน้า /login ด้วยเบอร์ <b>{done.leader_login.phone}</b> + รหัสผ่านที่ตั้งไว้ แล้วไปที่ /unit (ไม่ต้องใช้รหัสเข้าร่วม)
          </p>
        ) : (
          <>
            {done.warning && <p className="cc-err">{COMMAND_ERROR_TH[done.warning] ?? done.warning}</p>}
            <div className="cc-code" aria-label="รหัสเข้าร่วม">{done.join_code}</div>
            <p className="cc-note">
              รหัสนี้แสดง<b>ครั้งเดียว</b> หัวหน้าหน่วยสมัครที่หน้า /join ด้วยเบอร์ {sentPhone} + รหัสนี้ แล้วตั้งรหัสผ่านเอง
              {done.join_expires_at ? ` (หมดอายุ ${new Date(done.join_expires_at).toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" })})` : ""}
            </p>
          </>
        )}
        {!hadBase && <p className="cc-warn">ยังไม่มีที่ตั้งฐาน หน่วยจะยังไม่ขึ้นในรายชื่อให้มอบงาน จนกว่าหัวหน้าจะกด &quot;ตั้งที่ตั้งฐาน&quot; ในหน้า /unit ตอนไปถึงจุดสแตนบาย</p>}
        <button type="button" className="cc-btn primary" onClick={() => copy(msg)}>
          {copied ? <Check size={18} /> : <Copy size={18} />} {copied ? "คัดลอกแล้ว" : "คัดลอกข้อความส่งหัวหน้าหน่วย"}
        </button>
        <button type="button" className="cc-btn" onClick={() => { setDone(null); setF(EMPTY); setRows([{ item: "boat", qty: "" }]); }}>
          ลงทะเบียนหน่วยถัดไป
        </button>
      </section>
    );
  }

  return (
    <form className="cc-panel" onSubmit={submit} aria-labelledby="reg-h" noValidate>
      <header className="cc-panel-h">
        <h2 id="reg-h">ลงทะเบียนหน่วยกู้ภัย</h2>
        <button type="button" className="cc-icon" onClick={onClose} aria-label="ปิด"><X size={20} /></button>
      </header>

      <label className="cc-field">
        <span>ชื่อหน่วย *</span>
        <input value={f.name} onChange={set("name")} placeholder="เช่น กู้ภัยเทศบาลเมืองแม่โจ้" aria-invalid={!!errors.name} />
        {errors.name && <em>{errors.name}</em>}
      </label>
      <label className="cc-field">
        <span>มาจากที่ไหน / ต้นสังกัด</span>
        <input value={f.org_name} onChange={set("org_name")} placeholder="เช่น อ.สันทราย จ.เชียงใหม่" />
      </label>
      <div className="cc-row2">
        <label className="cc-field">
          <span>ประเภทหน่วย</span>
          <select value={f.kind} onChange={set("kind")}>
            {Object.entries(UNIT_KIND_TH).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="cc-field">
          <span>จำนวนคนทั้งหมด</span>
          <input inputMode="numeric" value={f.people_total} onChange={set("people_total")} placeholder="8" aria-invalid={!!errors.people_total} />
          {errors.people_total && <em>{errors.people_total}</em>}
        </label>
      </div>

      <fieldset className="cc-field">
        <legend>อุปกรณ์ + จำนวน</legend>
        {rows.map((r, i) => (
          <div className="cc-equip" key={i}>
            <select aria-label={`อุปกรณ์ชิ้นที่ ${i + 1}`} value={r.item} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, item: e.target.value } : x)))}>
              <option value="">เลือก</option>
              {Object.entries(EQUIPMENT_TH).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <input aria-label={`จำนวน ${EQUIPMENT_TH[r.item] ?? ""}`} inputMode="numeric" value={r.qty} placeholder="จำนวน" onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} />
            <button type="button" className="cc-icon" aria-label="ลบแถวนี้" onClick={() => setRows(rows.filter((_, j) => j !== i))}><X size={18} /></button>
            {errors[`equipment.${i}`] && <em>{errors[`equipment.${i}`]}</em>}
          </div>
        ))}
        <button type="button" className="cc-link" onClick={() => setRows([...rows, { item: "", qty: "" }])}><Plus size={16} /> เพิ่มอุปกรณ์</button>
      </fieldset>

      <div className="cc-field">
        <span>ที่ตั้งฐาน (ไม่ใส่ก็ได้)</span>
        <button type="button" className={`cc-btn${placing ? " on" : ""}`} onClick={onPlaceToggle} aria-pressed={placing}>
          <MapPin size={18} /> {placing ? "แตะแผนที่เพื่อปักหมุด…" : placed ? `ปักแล้ว ${placed.lat.toFixed(4)}, ${placed.lng.toFixed(4)} (แตะเพื่อย้าย)` : "ปักหมุดฐานบนแผนที่"}
        </button>
        <input value={link} onChange={(e) => applyLink(e.target.value)} placeholder="หรือวางลิงก์ Google Maps / พิกัด 18.79, 98.98" aria-label="ลิงก์ Google Maps ของฐาน" />
        {linkErr ? <em>{linkErr}</em> : <small>ไม่ใส่ตอนนี้ได้ หัวหน้าหน่วยกดตั้งเองในหน้า /unit ตอนไปถึงจุดสแตนบาย · ยังไม่มีฐาน = ยังไม่ขึ้นในรายชื่อให้มอบงาน</small>}
      </div>

      <label className="cc-field">
        <span>โซน / พื้นที่รับผิดชอบ</span>
        <input value={f.zone} onChange={set("zone")} placeholder="เช่น สันทราย" />
      </label>
      <div className="cc-row2">
        <label className="cc-field">
          <span>ชื่อหัวหน้าหน่วย *</span>
          <input value={f.leader_name} onChange={set("leader_name")} aria-invalid={!!errors.leader_name} />
          {errors.leader_name && <em>{errors.leader_name}</em>}
        </label>
        <label className="cc-field">
          <span>เบอร์หัวหน้า *</span>
          <input inputMode="tel" value={f.leader_phone} onChange={set("leader_phone")} placeholder="0812345678" aria-invalid={!!errors.leader_phone} />
          {errors.leader_phone ? <em>{errors.leader_phone}</em> : <small>ใช้เป็นชื่อเข้าระบบ</small>}
        </label>
      </div>
      <label className="cc-field">
        <span>รหัสผ่านเริ่มต้นของหัวหน้า (ไม่ใส่ก็ได้)</span>
        <input type="text" autoComplete="off" spellCheck={false} value={f.leader_password} onChange={set("leader_password")} placeholder="8 ตัวขึ้นไป" aria-invalid={!!errors.leader_password} />
        {errors.leader_password ? <em>{errors.leader_password}</em> : <small>ใส่แล้ว หัวหน้าเข้าระบบด้วยเบอร์ + รหัสนี้ได้ทันที ไม่ต้องใช้รหัสเข้าร่วม · ไม่ใส่ = ได้รหัสเข้าร่วม 6 หลักให้หัวหน้าไปตั้งรหัสเองที่ /join</small>}
      </label>

      {fail && <p className="cc-err" role="alert">{fail}</p>}
      <button type="submit" className="cc-btn primary" disabled={busy}>{busy ? "กำลังบันทึก…" : f.leader_password ? "ลงทะเบียนและสร้างบัญชีหัวหน้า" : "ลงทะเบียนและออกรหัสเข้าร่วม"}</button>
    </form>
  );
}
