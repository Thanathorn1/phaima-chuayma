"use client";
import { useState } from "react";
import { CommandView } from "@/components/command/CommandView";
import { createMockSource } from "@/lib/command-mock";
import { mockChat, mockMe, mockSaveMe, mockUnitHistory } from "@/lib/reports-mock";
export function PreviewCommand({ problem = false, late = false, center }: { problem?: boolean; late?: boolean; center?: string }) {
  const [source] = useState(() => createMockSource({ problem, problemAfterMs: late ? 3000 : 0, center }));
  return (
    <CommandView
      source={source}
      reportsHref="/preview/command/reports"
      loadMe={mockMe}
      saveMe={mockSaveMe}
      loadUnitHistory={mockUnitHistory}
      loadChat={mockChat}
      onLogout={() => window.alert("ตัวอย่าง: บน /command ปุ่มนี้ออกจากระบบจริง")}
    />
  );
}
