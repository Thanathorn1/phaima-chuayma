"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FlaskConical, Home, LocateFixed, MessageSquarePlus } from "lucide-react";

/** Frame for the victim screens: simple header, a clear "prototype" notice, and three big tabs. */
export function VictimShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const tabs = [
    { href: "/preview/victim", label: "เริ่มต้น", Icon: Home },
    { href: "/preview/victim/report", label: "แจ้งเหตุ", Icon: MessageSquarePlus },
    { href: "/preview/victim/track", label: "ดูสถานะ", Icon: LocateFixed },
  ];
  return (
    <div className="v-app">
      <div className="v-proto" role="note">
        <FlaskConical size={18} aria-hidden />
        <span>ต้นแบบสำหรับทีม ยังไม่ส่งเข้าระบบจริง ข้อมูลทั้งหมดเป็นข้อมูลจำลอง</span>
      </div>
      <header className="v-head">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" width={36} height={36} />
        <div>
          <b>ภัยมา-ช่วยมา</b>
          <small>ภัยอะไรก็แจ้งได้ ช่องทางไหนก็ถึง</small>
        </div>
      </header>
      <main className="v-main">{children}</main>
      <nav className="v-tabs" aria-label="เมนู">
        {tabs.map(({ href, label, Icon }) => (
          <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>
            <Icon size={24} aria-hidden />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
