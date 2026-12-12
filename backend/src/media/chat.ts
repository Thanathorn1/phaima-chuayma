/**
 * Case chat (21 Nov): one timeline of status changes, notes, photos and videos from the units, the กอ.ปภ. and the
 * reporter. Pure, no imports beyond types, so `node --test` runs it directly.
 */

export type ChatType = 'status' | 'note' | 'photo' | 'video';

export interface ChatItem {
  id: string;
  /** 'u:' = case_updates row, 'm:' = case_media row */
  source: 'update' | 'media';
  type: ChatType;
  text: string | null;
  sender: string;
  by_reporter: boolean;
  team_name: string | null;
  member_id: string | null;
  url: string | null;
  content_type: string | null;
  at: string;
}

export interface UpdateRow {
  id: string;
  note: string | null;
  created_at: string;
  member_id: string | null;
  member?: { name: string | null } | null;
  team?: { name: string | null } | null;
}

export interface MediaLike {
  id: string;
  kind: 'photo' | 'video' | 'note';
  note: string | null;
  sender: string;
  by_reporter: boolean;
  team_name: string | null;
  member_id?: string | null;
  content_type: string | null;
  created_at: string;
  url: string | null;
}

/** GPS pings and backup bookkeeping would flood the chat; they are shown on the map instead. */
const HIDDEN = [/^ตำแหน่งล่าสุด/, /^\[ตำแหน่ง/];
/** Status lines written by the SQL functions: "[ถึงแล้ว] …", "[จบงาน] …", "สถานะ: …", "ขัดข้อง: …". */
const STATUS = [/^\[[^\]]{1,40}\]/, /^สถานะ\s*:/, /^ขัดข้อง\s*:/, /^ขอกำลังเสริม/];

export function isHiddenUpdate(note: string | null): boolean {
  return !note?.trim() || HIDDEN.some((re) => re.test(note.trim()));
}

export function fromUpdate(u: UpdateRow): ChatItem | null {
  if (isHiddenUpdate(u.note)) return null;
  const text = u.note!.trim();
  const team = u.team?.name ?? null;
  const who = u.member?.name ?? null;
  return {
    id: `u:${u.id}`,
    source: 'update',
    type: STATUS.some((re) => re.test(text)) ? 'status' : 'note',
    text,
    sender: team ? `หน่วย ${team}${who ? ` · ${who}` : ''}` : who ?? 'เจ้าหน้าที่',
    by_reporter: false,
    team_name: team,
    member_id: u.member_id,
    url: null,
    content_type: null,
    at: u.created_at,
  };
}

export function fromMedia(m: MediaLike): ChatItem {
  return {
    id: `m:${m.id}`,
    source: 'media',
    type: m.kind,
    text: m.note,
    sender: m.sender,
    by_reporter: m.by_reporter,
    team_name: m.team_name,
    member_id: m.member_id ?? null,
    url: m.url,
    content_type: m.content_type,
    at: m.created_at,
  };
}

/** Oldest first, like a chat. Unreadable dates sort first; ties keep input order. */
export function mergeChat(updates: UpdateRow[], media: MediaLike[]): ChatItem[] {
  const items = [
    ...updates.map(fromUpdate).filter((x): x is ChatItem => x !== null),
    ...media.map(fromMedia),
  ];
  const t = (s: string) => {
    const n = Date.parse(s);
    return Number.isFinite(n) ? n : 0;
  };
  return items.map((x, i) => ({ x, i })).sort((a, b) => t(a.x.at) - t(b.x.at) || a.i - b.i).map(({ x }) => x);
}
