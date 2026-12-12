"use client";
import { AdminView } from "@/components/command/AdminView";
import { adminApi } from "@/lib/admin";
import { useLogout } from "@/lib/logout";

/** Super admin (dev team): accounts of every centre. Not linked from any กอ.ปภ. screen. proxy.ts sends signed-out visitors to /login; the API checks super admin. */
export default function AdminPage() {
  const logout = useLogout();
  return <AdminView source={adminApi} onLogout={logout} />;
}
