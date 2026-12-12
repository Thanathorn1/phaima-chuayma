# LINE chat intake: type in the chat, it becomes a case

Status: agreed by Film, 19 Nov 2026. Owners: Film (bot, `line/` on `feat/film-line-liff`), Aum (draft store + API).
Why: reporters often deny location permission to the browser form, but LINE's own "send location" works (and lets them
drag the pin to someone else's house). People in panic also type in the chat instead of opening a form.
The form ("แจ้งเหตุ ปักหมุด") stays as an option.

## Conversation rules
1. A reporter's messages are collected into ONE **draft** per LINE user (not a case yet). Draft expires 30 min after the
   last message; deleted after 24 h (PDPA: it holds personal text).
2. **Text** → appended to the draft. Bot replies with quick replies: [ส่งตำแหน่ง] (LINE location picker) · [ตัวฉันเอง] · [แจ้งแทนคนอื่น] · [กรอกฟอร์ม].
3. **Location** → stored on the draft (lat, lng, LINE's address text).
4. The draft becomes a case (`POST /api/cases`) as soon as it has **location + at least one text**. If it has location but no
   text, the bot asks "เกิดอะไรขึ้น" with a quick reply [ส่งเลย ยังไม่มีรายละเอียด] (sends with message "(ส่งตำแหน่งอย่างเดียว)").
5. Who needs help (self / on behalf) is asked with buttons but **never blocks** sending: if unknown at send time, the case
   goes without it and the answer arrives later as a follow-up.
6. After a case exists (kept 24 h as `last_case_id`), a new text gets quick replies [เพิ่มในเรื่องเดิม] · [แจ้งเรื่องใหม่].
   The text waits on the draft until the reporter picks. "เพิ่มในเรื่องเดิม" → follow-up on the same case. "แจ้งเรื่องใหม่" → new draft.
   The system never decides this by itself (no auto-merge; cross-reporter duplicates still go to merge suggestions).
7. Images/stickers: reply that only text and location are accepted for now.
8. Every reply uses the LINE **reply** API (free, does not use the monthly push quota).

## API (Aum) — all behind `x-intake-key`, called only by the LINE service
| Method | Path | Body → Response |
|---|---|---|
| GET | `/api/line/drafts/{line_user_id}` | → `Draft` or 404 |
| PUT | `/api/line/drafts/{line_user_id}` | `Draft` (without timestamps) → `Draft` (upsert, sets `updated_at`) |
| DELETE | `/api/line/drafts/{line_user_id}` | → 204 |
| POST | `/api/cases` | existing body + optional `reporter_type`, `reporter_contact`, `address` (see Aum 18 Nov task) |
| POST | `/api/cases/{id}/followups` | `{line_user_id, text?, reporter_type?}` → `Case` · 403 if `cases.reporter_line_uid` ≠ `line_user_id` · 409 if case is `done` |

`Draft` = `{ line_user_id, texts: string[] (max 20, each ≤ 1000), lat?, lng?, address?, reporter_type?: 'self'|'on_behalf',
pending_text?: string, last_case_id?: uuid, last_case_at?: timestamptz, updated_at }`

Follow-up does (one SQL function, SECURITY DEFINER):
- insert `case_sources` (channel `line`, the text), append the text to `cases.raw_message` with the time (staff cannot read
  `case_sources`, so the dashboard needs it in `raw_message`), set `reporter_type` if given;
- re-run classify on the whole message; `urgency = max(old, new)` (new facts can raise urgency, never silently lower it);
- `audit_log` action `followup`. Never changes status, team or location.

## Table (Aum)
`line_drafts (line_user_id text primary key, texts text[] not null default '{}', lat double precision, lng double precision,
address text, reporter_type reporter_type, pending_text text, last_case_id uuid references cases(id) on delete set null,
last_case_at timestamptz, updated_at timestamptz not null default now())` · RLS on, **no policies** (service role only) ·
cleanup: delete rows with `updated_at < now() - interval '24 hours'` (pg_cron or on each PUT).

## Done when
- Typing "น้ำท่วม ยายติดเตียง" then sending a location in LINE creates exactly ONE case with both, without opening the form.
- Sending a location first, then text, also creates one case.
- A second text after the case asks "เรื่องเดิม/เรื่องใหม่"; "เรื่องเดิม" shows the text on the same case in the dashboard.
- With the backend down, the bot still answers with the form button and the hotline (no lost reply).
