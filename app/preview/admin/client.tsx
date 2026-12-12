"use client";
import { useState } from "react";
import { AdminView } from "@/components/command/AdminView";
import { createMockAdmin } from "@/lib/admin-mock";

export function PreviewAdmin() {
  const [source] = useState(createMockAdmin);
  return <AdminView source={source} onLogout={() => window.alert("ตัวอย่าง: บน /admin ปุ่มนี้ออกจากระบบจริง")} />;
}
