"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogIn } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { loginId } from "@/lib/geo-link";

// 2 Dec 2026: the judges' demo accounts were removed from this page (security review, finding 14).
// The passwords were in git history, so they must also be changed in Supabase Auth (Film).

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    // units log in with their phone number (turned into the internal address used at /join); กอ.ปภ. uses email
    const { error } = await createClient().auth.signInWithPassword({ email: loginId(email), password });
    if (error) {
      setError("เบอร์โทร/อีเมล หรือรหัสผ่านไม่ถูกต้อง");
      setBusy(false);
      return;
    }
    // ?next=/command from proxy.ts; only a same-site path ("/x", not "//host" or a full URL)
    // only a path on this site: resolve it and compare origins (rejects //host, \\host, tabs/newlines, full URLs)
    let dest = "/";
    try {
      const u = new URL(new URLSearchParams(window.location.search).get("next") ?? "/", window.location.origin);
      if (u.origin === window.location.origin) dest = u.pathname + u.search + u.hash;
    } catch {
      dest = "/";
    }
    // no page asked for: go straight to the account's own home, so a กอ.ปภ. never sees the team queue first.
    // The command screen is already limited to the account's own centre (province / อำเภอ) by the server.
    if (dest === "/") {
      try {
        const sb = createClient();
        const { data: auth } = await sb.auth.getUser();
        const { data } = auth.user
          ? await sb.from("members").select("role").eq("auth_user_id", auth.user.id).maybeSingle<{ role: string }>()
          : { data: null };
        if (data?.role === "dispatcher") dest = "/command";
        else if (data?.role === "leader") dest = "/unit";
      } catch {
        /* keep "/": the home page sends the account to the right place once it has loaded */
      }
    }
    router.replace(dest);
    router.refresh();
  }

  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 16 }}>
      <form
        onSubmit={onSubmit}
        style={{
          width: "min(440px, 100%)",
          background: "var(--surface)",
          border: "1px solid var(--line)",
          borderRadius: 20,
          padding: 28,
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        <div>
          <h1 style={{ fontSize: 28, fontWeight: 700 }}>ภัยมา-ช่วยมา</h1>
          <p className="muted" style={{ marginTop: 4 }}>
            เข้าสู่ระบบ · หน่วยกู้ภัยใช้เบอร์โทร · ยังไม่มีบัญชี สมัครที่ /join
          </p>
        </div>
        <label className="sh" htmlFor="email">
          เบอร์โทร (หน่วยกู้ภัย) หรืออีเมล (กอ.ปภ.)
        </label>
        <input
          id="email"
          className="input"
          type="text"
          inputMode="email"
          placeholder="0812345678"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <label className="sh" htmlFor="password">
          รหัสผ่าน
        </label>
        <input
          id="password"
          className="input"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && (
          <div role="alert" style={{ color: "var(--crit)", fontWeight: 600 }}>
            {error}
          </div>
        )}
        <button className="btn pri big" type="submit" disabled={busy}>
          <LogIn size={22} aria-hidden />
          {busy ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}
        </button>
      </form>
    </main>
  );
}
