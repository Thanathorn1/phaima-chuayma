"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "./api";
import type { Case } from "./types";

/** One "might be the same case" suggestion (backend table merge_suggestions, with both cases attached). */
export type MergeSuggestionRow = {
  id: string;
  case_a_id: string;
  case_b_id: string;
  distance_m: number | null;
  time_diff_min: number;
  match_reasons: string[];
  status: "pending" | "merged" | "rejected" | "unmerged";
  created_at: string;
  /** older case, kept */
  case_a?: Pick<Case, "id" | "summary" | "raw_message" | "address" | "lat" | "lng" | "created_at" | "urgency" | "people_count" | "reporter_contact"> | null;
  /** newer case, would be merged into case_a */
  case_b?: MergeSuggestionRow["case_a"];
};

/** The API answers an array, or { data: [...] }. Anything else is ignored. */
export function parseSuggestions(raw: unknown): MergeSuggestionRow[] {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === "object" && Array.isArray((raw as { data?: unknown }).data) ? (raw as { data: unknown[] }).data : [];
  return list.filter((r): r is MergeSuggestionRow => !!r && typeof r === "object" && typeof (r as MergeSuggestionRow).id === "string" && (r as MergeSuggestionRow).status === "pending");
}

/**
 * Loads pending suggestions for the "ตรวจเคสซ้ำ" tab. `available` is false while the API cannot answer (not deployed,
 * signed out), so the tab stays hidden instead of showing an error to people who cannot fix it.
 */
export function useMergeSuggestions(enabled: boolean, preview?: MergeSuggestionRow[]) {
  const [rows, setRows] = useState<MergeSuggestionRow[]>(preview ?? []);
  const [available, setAvailable] = useState(preview != null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (preview) return;
    try {
      setRows(parseSuggestions(await api.mergeSuggestions()));
      setAvailable(true);
      setError(null);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 401 || e.status === 403)) setAvailable(false);
      else setError(e instanceof ApiError ? e.thai : "โหลดรายการเคสซ้ำไม่สำเร็จ");
    }
  }, [preview]);

  useEffect(() => {
    if (!enabled || preview) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    const t = setInterval(() => void refresh(), 30_000);
    return () => clearInterval(t);
  }, [enabled, preview, refresh]);

  return { rows, available, error, refresh, setRows };
}
