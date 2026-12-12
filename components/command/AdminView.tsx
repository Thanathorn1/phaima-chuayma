"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { KeyRound, Plus, RefreshCw, Search, Trash2, UserCheck, UserX, X } from "lucide-react";
import { ADMIN_ROLE_TH, ADMIN_ROLES, checkNewUser, groupUsers, roleChoices, type AddedAdminUser, type AdminCenter, type AdminRole, type AdminSource, type AdminUser, type NewAdminUser } from "@/lib/admin";
import { COMMAND_ERROR_TH, CommandError } from "@/lib/command";
import { ConfirmDialog } from "./ConfirmDialog";
import { LogoutButton } from "./LogoutButton";
import "./command.css";
import "./reports.css";
import "./admin.css";

const ERR_TH: Record<string, string> = {
  ...COMMAND_ERROR_TH,
  NOT_FOUND: "ยังไม่มีบริการจัดการสมาชิกบนเซิร์ฟเวอร์ หรือไม่พบสมาชิกนี้แล้ว",
  NOT_SUPER_ADMIN: "บัญชีนี้ไม่ใช่ Super admin ทำรายการนี้ไม่ได้",
  SELF_CHANGE: "แก้ไขบัญชีที่กำลังใช้อยู่จากหน้านี้ไม่ได้",
  PHONE_TAKEN: "เบอร์นี้มีบัญชีอยู่แล้ว",
  EMAIL_TAKEN: "อีเมลนี้มีบัญชีอยู่แล้ว",
  HAS_HISTORY: "ลบไม่ได้ เพราะบัญชีนี้มีประวัติการทำงานในระบบแล้ว ให้กด \"ปิดใช้งาน\" แทน",
};
function errText(e: unknown, fallback: string): string {
  if (!(e instanceof CommandError)) return fallback;
  if (ERR_TH[e.code]) return ERR_TH[e.code];
  return e.status === 403 ? ERR_TH.NOT_SUPER_ADMIN : e.thai;
}

const EMPTY: NewAdminUser = { name: "", phone: "", role: "leader", center_id: "", team_id: "", email: "", password: "" };

const fmtExpiry = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : null;

type Pending = { kind: "remove" | "off" | "on"; user: AdminUser } | null;

/**
 * Super admin page, for the dev team only (not for a กอ.ปภ.; a กอ.ปภ. sees only its own centre's units and cases).
 * Every account in the system, filtered by centre and grouped by role (กอ.ปภ. / หัวหน้าหน่วย / ลูกทีม).
 * Reporters (people who send a case from LINE / the web) are not staff accounts and are not listed here.
 * Add an account under a centre, switch one off / on, change its role, delete it. The server must check super admin again on every call.
 */
export function AdminView({
  source,
  onLogout,
}: {
  source: AdminSource;
  onLogout?: () => void | Promise<void>;
}) {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [centers, setCenters] = useState<AdminCenter[]>([]);
  /** "" = every centre */
  const [centerId, setCenterId] = useState("");
  const [err, setErr] = useState("");
  const [fatal, setFatal] = useState("");
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState<NewAdminUser>(EMPTY);
  const [showErr, setShowErr] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  const [acting, setActing] = useState(false);
  const [ok, setOk] = useState("");
  /** the account just added, kept on screen until closed so the join code (shown once) can be passed on */
  const [added, setAdded] = useState<AddedAdminUser | null>(null);

  useEffect(() => {
    let alive = true;
    source.access().then(
      (a) => alive && a === "denied" && setFatal("หน้านี้ใช้ได้เฉพาะ Super admin (ทีมพัฒนา) บัญชี กอ.ปภ. เข้าไม่ได้"),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [source]);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const [cs, us] = await Promise.all([source.centers(), source.list()]);
      setCenters(cs);
      setUsers(us);
      setErr("");
    } catch (e) {
      setErr(errText(e, "โหลดรายชื่อไม่สำเร็จ"));
    } finally {
      setBusy(false);
    }
  }, [source]);

  useEffect(() => {
    if (fatal) return;
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [fatal, load]);

  const groups = useMemo(() => groupUsers(users ?? [], q, centerId), [users, q, centerId]);
  const total = users?.length ?? 0;
  const centerName = useMemo(() => new Map(centers.map((c) => [c.id, c.name])), [centers]);
  const perCenter = useMemo(() => {
    const m = new Map<string, number>();
    for (const u of users ?? []) if (u.center_id) m.set(u.center_id, (m.get(u.center_id) ?? 0) + 1);
    return m;
  }, [users]);
  const shown = ADMIN_ROLES.reduce((n, r) => n + groups[r].length, 0);
  const fieldErr = checkNewUser(f);
  const hasErr = Object.keys(fieldErr).length > 0;
  const units = centers.find((c) => c.id === f.center_id)?.units ?? [];

  function say(msg: string) {
    setOk(msg);
    setTimeout(() => setOk((m) => (m === msg ? "" : m)), 4000);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setShowErr(true);
    if (hasErr || saving) return;
    setSaving(true);
    try {
      const r = await source.add(f);
      const u: AdminUser = { ...r };
      delete (u as Partial<AddedAdminUser>).join_code;
      delete (u as Partial<AddedAdminUser>).join_expires_at;
      setUsers((cur) => [...(cur ?? []), u]);
      setAdding(false);
      setF(EMPTY);
      setShowErr(false);
      setErr("");
      setAdded(r);
    } catch (e2) {
      setErr(errText(e2, "เพิ่มสมาชิกไม่สำเร็จ"));
    } finally {
      setSaving(false);
    }
  }

  async function changeRole(u: AdminUser, role: AdminRole) {
    if (role === u.role) return;
    try {
      const n = await source.update(u.id, { role });
      setUsers((cur) => (cur ?? []).map((x) => (x.id === u.id ? n : x)));
      setErr("");
      say(`เปลี่ยน ${u.name} เป็น${ADMIN_ROLE_TH[role].one}แล้ว`);
    } catch (e) {
      const roleRule = e instanceof CommandError && e.status === 400;
      setErr(roleRule ? "เปลี่ยนได้แค่หัวหน้าหน่วย ↔ ลูกทีม ถ้าต้องการเปลี่ยนระหว่าง กอ.ปภ. กับหน่วย ให้เพิ่มบัญชีใหม่" : errText(e, "เปลี่ยนบทบาทไม่สำเร็จ"));
    }
  }

  async function confirm() {
    if (!pending) return;
    const { kind, user } = pending;
    setActing(true);
    try {
      if (kind === "remove") {
        await source.remove(user.id);
        setUsers((cur) => (cur ?? []).filter((x) => x.id !== user.id));
        say(`ลบ ${user.name} แล้ว`);
      } else {
        const n = await source.update(user.id, { active: kind === "on" });
        setUsers((cur) => (cur ?? []).map((x) => (x.id === user.id ? n : x)));
        say(kind === "on" ? `เปิดใช้งาน ${user.name} แล้ว` : `ปิดใช้งาน ${user.name} แล้ว`);
      }
      setErr("");
    } catch (e) {
      setErr(errText(e, "ทำรายการไม่สำเร็จ"));
    } finally {
      setActing(false);
      setPending(null);
    }
  }

  const logoutBtn = onLogout && <LogoutButton onLogout={onLogout} />;

  if (fatal) {
    return (
      <main className="cc cc-fatal rp">
        <h1>จัดการสมาชิก</h1>
        <p className="cc-err" role="alert">{fatal}</p>
        <div className="cc-top-actions">
          <Link href="/" className="cc-btn">กลับหน้าแรก</Link>
          {logoutBtn}
        </div>
      </main>
    );
  }

  return (
    <main className="cc rp ad">
      <header className="cc-top rp-top">
        <div className="rp-title">
          <h1>Super admin · จัดการสมาชิก</h1>
          <p className="cc-sub">{users ? `ทั้งหมด ${total} บัญชี จาก ${centers.length} ศูนย์` : "กำลังโหลด…"}</p>
        </div>
        <div className="cc-top-actions rp-actions">
          <button type="button" className="cc-btn" onClick={() => void load()} disabled={busy} aria-label="รีเฟรช">
            <RefreshCw size={18} aria-hidden /> <span className="cc-hide-sm">{busy ? "กำลังโหลด…" : "รีเฟรช"}</span>
          </button>
          <button type="button" className="cc-btn primary" onClick={() => setAdding(true)}>
            <Plus size={18} aria-hidden /> เพิ่มสมาชิก
          </button>
          {logoutBtn}
        </div>
      </header>

      <div className="ad-body">
        {centers.length > 0 && (
          <div className="rp-filters ad-centers" role="tablist" aria-label="เลือกศูนย์">
            <button type="button" role="tab" aria-selected={centerId === ""} className="rp-chip" onClick={() => setCenterId("")}>
              ทุกศูนย์ <b>{total}</b>
            </button>
            {centers.map((c) => (
              <button key={c.id} type="button" role="tab" aria-selected={centerId === c.id} className="rp-chip" onClick={() => setCenterId(c.id)}>
                {c.name} <b>{perCenter.get(c.id) ?? 0}</b>
              </button>
            ))}
          </div>
        )}
        {centerId && <p className="cc-sub">เขตของศูนย์นี้: {centers.find((c) => c.id === centerId)?.area_name ?? "ยังไม่กำหนด"} · เจ้าหน้าที่ กอ.ปภ. ของศูนย์นี้เห็นเฉพาะหน่วยและเคสในเขตนี้</p>}
        <label className="ad-search">
          <Search size={18} aria-hidden />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาชื่อ เบอร์ อีเมล หรือหน่วย" aria-label="ค้นหาสมาชิก" />
        </label>
        {q.trim() && users && <p className="cc-sub" role="status">พบ {shown} จาก {total} บัญชี</p>}
        {err && <p className="cc-err" role="alert">{err}</p>}
        {ok && <p className="cc-ok ad-ok" role="status">{ok}</p>}

        {added && (
          <section className="cc-panel ad-code" role="status" aria-labelledby="ad-code-h">
            <header className="cc-panel-h">
              <h2 id="ad-code-h">เพิ่ม {added.name} แล้ว</h2>
              <button type="button" className="cc-icon" onClick={() => setAdded(null)} aria-label="ปิด"><X size={20} /></button>
            </header>
            {added.join_code ? (
              <>
                <p>ส่งรหัสนี้ให้ {added.name} ไปกรอกที่หน้า <b>/join</b> เพื่อเข้าระบบ</p>
                <p className="ad-code-num" aria-label={`รหัสเข้าร่วม ${added.join_code.split("").join(" ")}`}>
                  <KeyRound size={22} aria-hidden /> {added.join_code}
                </p>
                <p className="cc-sub">
                  แสดงครั้งเดียว ปิดกล่องนี้แล้วดูอีกไม่ได้ · ใช้ได้ 24 ชั่วโมง{fmtExpiry(added.join_expires_at) ? ` (ถึง ${fmtExpiry(added.join_expires_at)})` : ""}
                </p>
              </>
            ) : (
              <p>สร้างบัญชีเข้าระบบให้แล้ว เข้าสู่ระบบด้วย {added.login ?? "อีเมล"} และรหัสผ่านที่ตั้งไว้ได้เลย ไม่ต้องใช้รหัสเข้าร่วม</p>
            )}
            <button type="button" className="cc-btn primary" onClick={() => setAdded(null)}>{added.join_code ? "จดรหัสแล้ว ปิด" : "ปิด"}</button>
          </section>
        )}

        {adding && (
          <form className="cc-panel ad-form" onSubmit={submit} aria-labelledby="ad-new" noValidate>
            <header className="cc-panel-h">
              <h2 id="ad-new">เพิ่มสมาชิก</h2>
              <button type="button" className="cc-icon" onClick={() => { setAdding(false); setShowErr(false); }} aria-label="ปิด"><X size={20} /></button>
            </header>
            <label className="cc-field">
              <span>ชื่อ *</span>
              <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-invalid={showErr && !!fieldErr.name} autoFocus />
              {showErr && fieldErr.name && <em>{fieldErr.name}</em>}
            </label>
            <label className="cc-field">
              <span>บทบาท *</span>
              <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as AdminRole, team_id: "", email: "", password: "" })}>
                {ADMIN_ROLES.map((r) => <option key={r} value={r}>{ADMIN_ROLE_TH[r].title}</option>)}
              </select>
              <small>{ADMIN_ROLE_TH[f.role].hint}</small>
            </label>
            <label className="cc-field">
              <span>ศูนย์ที่สังกัด *</span>
              <select value={f.center_id} onChange={(e) => setF({ ...f, center_id: e.target.value, team_id: "" })} aria-invalid={showErr && !!fieldErr.center}>
                <option value="">เลือกศูนย์</option>
                {centers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              {showErr && fieldErr.center && <em>{fieldErr.center}</em>}
            </label>
            {f.role !== "dispatcher" && (
              <label className="cc-field">
                <span>หน่วย *</span>
                <select value={f.team_id ?? ""} onChange={(e) => setF({ ...f, team_id: e.target.value })} disabled={!f.center_id || units.length === 0} aria-invalid={showErr && !!fieldErr.team}>
                  <option value="">{!f.center_id ? "เลือกศูนย์ก่อน" : units.length === 0 ? "ศูนย์นี้ยังไม่มีหน่วย" : "เลือกหน่วย"}</option>
                  {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
                {f.center_id && units.length === 0 && <small>ให้ กอ.ปภ. ของศูนย์นี้ลงทะเบียนหน่วยก่อน แล้วค่อยเพิ่มหัวหน้าหน่วย / ลูกทีม</small>}
                {showErr && fieldErr.team && <em>{fieldErr.team}</em>}
              </label>
            )}
            <label className="cc-field">
              <span>เบอร์โทร{f.role === "dispatcher" ? "" : " *"}</span>
              <input inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="0812345678" aria-invalid={showErr && !!fieldErr.phone} />
              {f.role === "dispatcher" && <small>ใส่เบอร์ (จะได้รหัสเข้าร่วม) หรือใส่อีเมล + รหัสผ่านด้านล่าง (สร้างบัญชีเข้าระบบให้เลย)</small>}
              {showErr && fieldErr.phone && <em>{fieldErr.phone}</em>}
            </label>
            {f.role === "dispatcher" && (
              <>
                <label className="cc-field">
                  <span>อีเมลสำหรับเข้าสู่ระบบ</span>
                  <input type="email" autoComplete="off" value={f.email ?? ""} onChange={(e) => setF({ ...f, email: e.target.value })} aria-invalid={showErr && !!fieldErr.email} />
                  {showErr && fieldErr.email && <em>{fieldErr.email}</em>}
                </label>
                <label className="cc-field">
                  <span>รหัสผ่าน</span>
                  <input type="password" autoComplete="new-password" value={f.password ?? ""} onChange={(e) => setF({ ...f, password: e.target.value })} aria-invalid={showErr && !!fieldErr.password} />
                  <small>8-72 ตัว · บอกรหัสนี้กับเจ้าของบัญชีเอง ระบบไม่ส่งให้</small>
                  {showErr && fieldErr.password && <em>{fieldErr.password}</em>}
                </label>
              </>
            )}
            <button type="submit" className="cc-btn primary big" disabled={saving}>{saving ? "กำลังบันทึก…" : "เพิ่มสมาชิก"}</button>
          </form>
        )}

        {users && ADMIN_ROLES.map((r) => (
          <section key={r} className="ad-group" aria-labelledby={`ad-h-${r}`}>
            <div className="ad-group-h">
              <h2 id={`ad-h-${r}`}>{ADMIN_ROLE_TH[r].title} <b>{groups[r].length}</b></h2>
              <p className="cc-sub">{ADMIN_ROLE_TH[r].hint}</p>
            </div>
            {groups[r].length === 0 ? (
              <p className="rp-expired">{q.trim() ? "ไม่พบในกลุ่มนี้" : "ยังไม่มีบัญชีในกลุ่มนี้"}</p>
            ) : (
              <ul className="ad-list">
                {groups[r].map((u) => (
                  <li key={u.id} className={`ad-row${u.active ? "" : " off"}`}>
                    <div className="ad-who">
                      <b>{u.name}{!u.active && <span className="ad-tag off">ปิดใช้งาน</span>}</b>
                      <span>{[u.center_id ? centerName.get(u.center_id) : "ยังไม่ระบุศูนย์", u.org, u.login ?? u.phone].filter(Boolean).join(" · ") || "ไม่มีข้อมูลติดต่อ"}</span>
                    </div>
                    <div className="ad-act">
                      <label className="ad-role">
                        <span className="ad-sr">บทบาทของ {u.name}</span>
                        <select
                          value={u.role}
                          onChange={(e) => void changeRole(u, e.target.value as AdminRole)}
                          disabled={u.role === "dispatcher"}
                          title={u.role === "dispatcher" ? "บัญชี กอ.ปภ. เปลี่ยนเป็นบทบาทของหน่วยไม่ได้ ให้เพิ่มบัญชีใหม่แทน" : "เปลี่ยนได้ระหว่างหัวหน้าหน่วยกับลูกทีม"}
                        >
                          {roleChoices(u.role).map((x) => <option key={x} value={x}>{ADMIN_ROLE_TH[x].title}</option>)}
                        </select>
                      </label>
                      <button type="button" className="cc-btn" onClick={() => setPending({ kind: u.active ? "off" : "on", user: u })}>
                        {u.active ? <UserX size={18} aria-hidden /> : <UserCheck size={18} aria-hidden />}
                        <span>{u.active ? "ปิดใช้งาน" : "เปิดใช้งาน"}</span>
                      </button>
                      <button type="button" className="cc-btn danger" onClick={() => setPending({ kind: "remove", user: u })} aria-label={`ลบ ${u.name}`}>
                        <Trash2 size={18} aria-hidden /> <span className="cc-hide-sm">ลบ</span>
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      {pending && (
        <ConfirmDialog
          title={pending.kind === "remove" ? "ลบสมาชิกนี้" : pending.kind === "off" ? "ปิดใช้งานสมาชิกนี้" : "เปิดใช้งานสมาชิกนี้"}
          body={
            pending.kind === "remove"
              ? `ลบ ${pending.user.name} ออกจากระบบถาวร กู้คืนไม่ได้ ถ้าแค่ต้องการให้เข้าระบบไม่ได้ชั่วคราว ให้ใช้ "ปิดใช้งาน" แทน`
              : pending.kind === "off"
                ? `${pending.user.name} จะเข้าสู่ระบบไม่ได้จนกว่าจะเปิดใช้งานอีกครั้ง ข้อมูลเดิมยังอยู่`
                : `${pending.user.name} จะเข้าสู่ระบบได้อีกครั้ง`
          }
          confirmLabel={pending.kind === "remove" ? "ลบ" : pending.kind === "off" ? "ปิดใช้งาน" : "เปิดใช้งาน"}
          danger={pending.kind !== "on"}
          busy={acting}
          onConfirm={() => void confirm()}
          onCancel={() => setPending(null)}
        />
      )}
    </main>
  );
}
