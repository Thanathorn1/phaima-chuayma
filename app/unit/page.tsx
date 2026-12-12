import type { Metadata } from "next";
import { UnitScreen } from "@/components/dispatch/UnitScreen";

/** /unit — the unit leader's phone: jobs from กอ.ปภ, accept/decline, status buttons, GPS (Donnie, command-center R3–R5). */
export const metadata: Metadata = { title: "งานของหน่วย · ภัยมา-ช่วยมา" };

export default function UnitPage() {
  return <UnitScreen />;
}
