"use client";
import { useState } from "react";
import { LogOut } from "lucide-react";
import { ConfirmDialog } from "./ConfirmDialog";

/** "ออกจากระบบ" that always asks first. `onLogout` signs out and leaves the page. */
export function LogoutButton({
  onLogout,
  big = false,
  body = "ต้องเข้าสู่ระบบใหม่อีกครั้งถึงจะใช้ศูนย์สั่งการต่อได้",
}: {
  onLogout: () => void | Promise<void>;
  big?: boolean;
  body?: string;
}) {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);

  async function go() {
    setBusy(true);
    try {
      await onLogout();
    } finally {
      // a real sign-out has already left the page; if it did not, do not leave the pop-up stuck on the screen
      setBusy(false);
      setAsk(false);
    }
  }

  return (
    <>
      <button type="button" className={`cc-btn${big ? " big" : ""}`} onClick={() => setAsk(true)} aria-label="ออกจากระบบ">
        <LogOut size={18} aria-hidden /> <span className={big ? undefined : "cc-hide-sm"}>ออกจากระบบ</span>
      </button>
      {ask && (
        <ConfirmDialog
          title="ออกจากระบบ?"
          body={body}
          confirmLabel="ออกจากระบบ"
          danger
          busy={busy}
          onConfirm={go}
          onCancel={() => setAsk(false)}
        />
      )}
    </>
  );
}
