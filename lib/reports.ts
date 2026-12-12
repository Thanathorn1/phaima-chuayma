import type { ChatItem } from "./chat-core";
import type { CommandCase } from "./command";

/**
 * "Reports from units" page of the กอ.ปภ. (/command/reports): the photos, videos and notes that units sent into their
 * cases, all cases on one page. The API has no cross-case list yet (FRONTEND_GUIDE §8d: GET /cases/:id/chat only), so
 * the page reads each open case's chat and merges them here. Pure: no React, no fetch.
 */

export type ReportKind = "photo" | "video" | "note";
export type ReportFilter = "all" | ReportKind;

export interface ReportGroup {
  caseData: CommandCase;
  /** newest first */
  items: ChatItem[];
  latest: number;
}

const time = (iso: string): number => {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? 0 : t;
};

/** A photo, video or note that a unit sent. Status lines, the reporter's files and the centre's own notes are left out. */
export function isUnitReport(it: ChatItem): boolean {
  if (it.type !== "photo" && it.type !== "video" && it.type !== "note") return false;
  if (it.by_reporter) return false;
  return it.team_name != null || it.sender.startsWith("หน่วย");
}

export function countKinds(chats: Record<string, ChatItem[]>): Record<ReportFilter, number> {
  const n: Record<ReportFilter, number> = { all: 0, photo: 0, video: 0, note: 0 };
  for (const list of Object.values(chats)) {
    for (const it of list) {
      if (!isUnitReport(it)) continue;
      n.all += 1;
      n[it.type as ReportKind] += 1;
    }
  }
  return n;
}

/** One group per case that has matching items. Groups with the newest item first, and items newest first inside. */
export function buildGroups(cases: CommandCase[], chats: Record<string, ChatItem[]>, filter: ReportFilter): ReportGroup[] {
  const out: ReportGroup[] = [];
  for (const c of cases) {
    const items = (chats[c.id] ?? [])
      .filter((it) => isUnitReport(it) && (filter === "all" || it.type === filter))
      .sort((a, b) => time(b.at) - time(a.at));
    if (items.length) out.push({ caseData: c, items, latest: time(items[0].at) });
  }
  return out.sort((a, b) => b.latest - a.latest);
}

/** Loads every case's chat, a few at a time (one slow or failed case must not block the rest). */
export async function loadAllChats(
  cases: CommandCase[],
  loadChat: (caseId: string) => Promise<ChatItem[]>,
  limit = 4,
): Promise<{ chats: Record<string, ChatItem[]>; failed: number }> {
  const chats: Record<string, ChatItem[]> = {};
  let failed = 0;
  let next = 0;
  const worker = async () => {
    while (next < cases.length) {
      const c = cases[next++];
      try {
        chats[c.id] = await loadChat(c.id);
      } catch {
        failed += 1;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, cases.length) }, worker));
  return { chats, failed };
}
