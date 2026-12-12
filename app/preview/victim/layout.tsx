import { notFound } from "next/navigation";
import { PREVIEW_ON } from "@/lib/preview";
import { VictimShell } from "@/components/victim/VictimShell";
import "./victim.css";

/** Design prototype for people asking for help. Development only, like the other /preview pages. */
export default function VictimLayout({ children }: { children: React.ReactNode }) {
  if (!PREVIEW_ON) notFound();
  return <VictimShell>{children}</VictimShell>;
}