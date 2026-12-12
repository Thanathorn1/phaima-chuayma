"use client";

import { useState } from "react";
import Link from "next/link";
import { KeyRound } from "lucide-react";
import { phoneToEmail } from "@/lib/geo-link";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api";

const ERR: Record<string, string> = {
  INVALID_CODE: "รหัสไม่ถูกต้อง หรือถูกใช้ไปแล้ว",
  CODE_EXPIRED: "รหัสหมดอายุ ขอรหัสใหม่จาก กอ.ปภ. หรือหัวหน้าหน่วย",
  RATE_LIMITED: "มีการสมัครจากเครือข่ายนี้มากเกินไป รอ 15 นาที หรือปิด Wi-Fi แล้วใช้เน็ตมือถือ",
  EMAIL_TAKEN: "เบอร์นี้มีบัญชีอยู่แล้ว ไปหน้าเข้าสู่ระบบ",
  VALIDATION: "ข้อมูลไม่ถูกต้อง รหัสผ่านต้องยาว 8 ตัวขึ้นไป",
};

/**
 * POST /api/join (public): a unit leader (code from กอ.ปภ. when the unit was registered) or a member (code from the
 * leader) sets their own email + password. Spec command-center R2 / leader-tools R2. proxy.ts lets /join through
 * without a session.
 */
export default function JoinPage() {
  const [code, setCode] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const c = code.replace(/\s/g, "");
    if (!/^\d{6}$/.test(c)) return setError("รหัสเข้าร่วมเป็นตัวเลข 6 หลัก");
    const p = phone.replace(/[\s-]/g, "");
    if (!/^\d{9,10}$/.test(p)) return setError("ใส่เบอร์โทร 9–10 หลัก (ใช้เบอร์นี้เข้าระบบ)");
    if (password.length < 8) return setError("รหัสผ่านต้องยาว 8 ตัวขึ้นไป");
    if (password !== again) return setError("รหัสผ่านสองช่องไม่ตรงกัน");
    setBusy(true);
    try {
      const res = await fetch(`${API_URL}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // no email for units: the phone number is the login (stored as an internal address, see lib/geo-link.ts)
        body: JSON.stringify({ join_code: c, email: phoneToEmail(p), password }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) setError(ERR[json.code] ?? "สมัครไม่สำเร็จ ลองใหม่อีกครั้ง");
      else setDone(true);
    } catch {
      setError("ส่งไม่สำเร็จ ตรวจสอบสัญญาณแล้วลองอีกครั้ง");
    } finally {
      setBusy(false);
    }
  }

  const box: React.CSSProperties = { width: "min(440px, 100%)", background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 20, padding: 24, display: "flex", flexDirection: "column", gap: 12 };
  const input: React.CSSProperties = { minHeight: 48, padding: "8px 12px", border: "1px solid var(--line2)", borderRadius: 10, fontSize: 16, width: "100%" };
  const label: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 4, fontSize: 14, fontWeight: 600, color: "var(--ink2)" };
  const btn: React.CSSProperties = { minHeight: 52, borderRadius: 12, border: 0, background: "var(--brand)", color: "#fff", fontSize: 17, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 };

  if (done) {
    return (
      <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 16 }}>
        <div style={box}>
          <h1 style={{ fontSize: 22, margin: 0 }}>สร้างบัญชีแล้ว</h1>
          <p style={{ margin: 0 }}>เข้าสู่ระบบด้วยเบอร์โทรและรหัสผ่านที่เพิ่งตั้ง</p>
          <Link href="/login" style={{ ...btn, textDecoration: "none" }}>ไปหน้าเข้าสู่ระบบ</Link>
        </div>
      </main>
    );
  }

  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 16 }}>
      <form onSubmit={submit} style={box} noValidate>
        <h1 style={{ fontSize: 22, margin: 0 }}>สร้างบัญชีด้วยรหัสเข้าร่วม</h1>
        <p style={{ margin: 0, color: "var(--ink3)", fontSize: 15 }}>สำหรับเจ้าหน้าที่ศูนย์ กอ.ปภ. และหน่วยกู้ภัย · ใส่รหัส 6 หลักที่ได้รับ กับเบอร์โทรของคุณ แล้วตั้งรหัสผ่าน · บัญชีจะเป็นตำแหน่งที่รหัสนั้นออกให้ · ครั้งต่อไปเข้าระบบด้วยเบอร์นี้</p>
        <label style={label}>
          รหัสเข้าร่วม
          <input style={{ ...input, fontSize: 24, letterSpacing: 6, fontFamily: "var(--font-plex-mono), monospace" }} inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" />
        </label>
        <label style={label}>
          เบอร์โทร (ใช้เข้าระบบ)
          <input style={input} type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0812345678" />
        </label>
        <label style={label}>
          ตั้งรหัสผ่าน (8 ตัวขึ้นไป)
          <input style={input} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <label style={label}>
          ยืนยันรหัสผ่าน
          <input style={input} type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
        </label>
        {error && <p role="alert" style={{ margin: 0, color: "var(--crit)", background: "#fdecee", padding: "8px 12px", borderRadius: 10, fontSize: 14 }}>{error}</p>}
        <button type="submit" style={btn} disabled={busy}><KeyRound size={18} /> {busy ? "กำลังสร้างบัญชี…" : "สร้างบัญชี"}</button>
        <Link href="/login" style={{ textAlign: "center", color: "var(--brand)", fontSize: 15 }}>มีบัญชีแล้ว เข้าสู่ระบบ</Link>
      </form>
    </main>
  );
}
