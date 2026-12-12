"use client";
import { useState } from "react";
import { ReportsView } from "@/components/command/ReportsView";
import { createMockSource } from "@/lib/command-mock";
import { mockChat, mockSummary } from "@/lib/reports-mock";

export function PreviewReports() {
  const [source] = useState(createMockSource);
  return (
    <ReportsView
      source={source}
      loadChat={mockChat}
      loadSummary={mockSummary}
      backHref="/preview/command"
      onLogout={() => window.alert("ตัวอย่าง: บน /command ปุ่มนี้ออกจากระบบจริง")}
    />
  );
}
