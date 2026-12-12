"use client";
import { useState } from "react";
import { UnitScreen } from "@/components/dispatch/UnitScreen";
import { setUnitMock } from "@/lib/dispatch-api";
import { mockChat } from "@/lib/reports-mock";
import { createUnitMock } from "@/lib/unit-mock";

/** /preview/unit (leader) and /preview/unit/member (crew): the real /unit screen on in-memory data (lib/unit-mock.ts). */
export function PreviewUnit({ role, taken = false }: { role: "leader" | "member"; taken?: boolean }) {
  // set before the first render, so the screen's first load already goes to the mock (never to the API)
  const [mock] = useState(() => {
    const m = createUnitMock(role, { taken });
    setUnitMock(m.handler);
    return m;
  });
  return (
    <UnitScreen
      preview={{
        me: mock.me,
        loadChat: mockChat,
        backHref: "/preview/unit",
        onLogout: () => window.alert("หน้าตัวอย่าง: ใน /unit ปุ่มนี้ออกจากระบบ"),
      }}
    />
  );
}
