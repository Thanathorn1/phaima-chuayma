import { CommandError, type DispatchStatus } from "@/lib/command";
import { createClient } from "@/utils/supabase/client";

/** One job a unit was given (a row of case_dispatches with its case), newest first. A dispatcher can read these (RLS). */
export interface UnitJobRow {
  id: string;
  status: DispatchStatus;
  outcome: string | null;
  created_at: string;
  completed_at: string | null;
  case: { id: string; code: string | null; summary: string | null; hazard_type: string; urgency: number; status: string } | null;
}

export type UnitHistoryLoader = (teamId: string) => Promise<UnitJobRow[]>;

// the FK is named in full: an embed without it can be ambiguous (PGRST201), see FLOW.md "กฎที่ AI ต้องรู้"
const SELECT = "id,status,outcome,created_at,completed_at,case:cases!case_dispatches_case_id_fkey(id,code,summary,hazard_type,urgency,status)";

export const loadUnitHistory: UnitHistoryLoader = async (teamId) => {
  const { data, error } = await createClient()
    .from("case_dispatches")
    .select(SELECT)
    .eq("team_id", teamId)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw new CommandError("ERROR", error.message, 0);
  return (data ?? []) as unknown as UnitJobRow[];
};
