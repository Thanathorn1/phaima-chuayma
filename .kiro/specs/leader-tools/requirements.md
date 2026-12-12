# Leader tools: team management, backup requests, nearby cameras, UI polish

Status: draft from Film, 18 Nov 2026. Owners: Aum = backend + Supabase, Noon = dashboard.
Builds on what is live now: `teams`, `members` (role leader/member, `auth_user_id`), `request_backup` (free-text note only), dashboard on Vercel.
Principle stays: rules decide, humans confirm, every change that affects a case or a person goes to `audit_log`.

---

## R1. หัวหน้าจัดการทีม (Leader manages own team)

**User story:** As a team leader, I want to see and edit my team (members, capabilities, status, location) so the system assigns cases based on the real situation.

**Acceptance criteria (EARS)**
1. WHEN a leader opens "ทีมของฉัน", THE system SHALL show the team's name, status, capabilities, base location and a list of members (name, member code, role, phone, active/inactive).
2. WHEN a leader changes the team status (พร้อม / ติดภารกิจ / ออฟไลน์) or capabilities, THE system SHALL save it and write `audit_log` (`team_update`, old → new).
3. THE backend SHALL allow a leader to edit ONLY their own team (check `members.team_id` on the server, not only in the UI). A member SHALL get 403 `NOT_LEADER`.
4. IF a leader removes the last capability needed by a case the team is currently working on, THEN THE system SHALL warn (not block), same pattern as the assign capability warning.

## R2. เพิ่มลูกทีม: ชื่อ + รหัส (Leader adds a member)

**User story:** As a team leader, I want to add a member with a name and a code so they can log in and receive cases, without me knowing their password.

**Flow (proposal, team to confirm)**
1. Leader taps "เพิ่มลูกทีม" → fills **ชื่อ** (required), **เบอร์โทร** (optional), **บทบาท** (ลูกทีม default).
2. System creates the `members` row and generates:
   - **รหัสลูกทีม** (member code), readable and unique, e.g. `CM-A-03` (team prefix + running number). Shown on the member card and used by the leader to talk about people on the radio.
   - **รหัสเข้าร่วม** (join code), 6 digits, one-time, expires in 24 h.
3. Leader gives the join code to the member face to face / by phone.
4. Member opens `/join`, enters the join code, sets their own email + password → backend creates the Supabase auth user and links `members.auth_user_id`. The join code is then used up.

**Acceptance criteria**
1. THE join code SHALL be stored hashed, single use, expire after 24 h; a leader MAY regenerate it (old code stops working).
2. THE system SHALL NOT show or send any password to the leader.
3. WHEN a leader deactivates a member, THE system SHALL set `members.active = false`, block their login to the dashboard API, keep their history, and write `audit_log`. No hard delete.
4. Phone numbers are personal data (PDPA): visible to own team leader only.

**Data (Aum):** `members` add `code text unique`, `active boolean default true`; new table `member_invites (member_id, code_hash, expires_at, used_at)`; functions `add_member`, `regenerate_invite`, `redeem_invite`, `set_member_active` (SECURITY DEFINER, leader check inside like `_leader`).

## R3. ขอกำลังเสริมแบบละเอียด + แสดงบนแผนที่ (Detailed backup request on the map)

Today `request_backup` only stores a free-text note. Other leaders cannot tell what is needed or where.

**User story:** As the lead team on a case, I want to request backup with exactly what I need, so the nearest capable team can come quickly. As another leader, I want to see backup requests on the map and accept one.

**Request form (lead-team leader)**
- ต้องการอะไร (multi-select, from capabilities): เรือ, รถพยาบาล, ออกซิเจน, USAR, เครื่องจักรหนัก, รถ 4x4, ทีมเดินเท้า, อื่น ๆ
- จำนวนคน/ชุดที่ต้องการ (number)
- เหตุผล (one tap): ผู้ประสบภัยมากกว่าที่แจ้ง / ต้องการอุปกรณ์ / มีผู้บาดเจ็บ / เข้าพื้นที่ไม่ได้ / อื่น ๆ
- ด่วนแค่ไหน: ด่วนมาก / ด่วน / ไม่เร่ง
- จุดนัดพบ: default = case location, leader can drag the pin (e.g. dry road nearby)
- หมายเหตุ (optional text)

**Acceptance criteria**
1. WHEN backup is requested, THE system SHALL create a `backup_requests` row (case_id, requested_by, needs[], count, reason, urgency, meet_lat/lng, note, status) and write `audit_log`.
2. THE system SHALL suggest up to 3 teams using the SAME rules as assignment: has the needed capability, status available, nearest by distance; show the reason for each (and why a closer team was not suggested).
3. THE map SHALL show open backup requests with a distinct marker (not the case marker), a label with the needs (e.g. "ต้องการ: เรือ 2 ลำ"), and the distance from the viewer's team.
4. WHEN a leader of another team taps "รับไปช่วย", THE system SHALL add the team as `support` on `case_units`, set the request to `accepted`, and notify the lead team. The lead team SHALL see who is coming and the straight-line distance.
5. Status flow: `open → accepted → arrived → closed` (or `cancelled` by the requester). Every change → `audit_log`.
6. Backup is never auto-assigned: a human leader accepts it.

## R4. กล้องวงจรปิดใกล้จุดขอความช่วยเหลือ (Cameras near the pin)

Already specified in `.kiro/specs/road-cameras/requirements.md` (API `GET /api/cases/{id}/cameras?radius_km=10`, demo in Bangkok). Updates from 18 Nov research:
- Use only sources we are allowed to use. BMA Traffic is "สงวนสิทธิ์": **link out only**, no scraping.
- Add **"สภาพถนนรอบจุดเกิดเหตุ"** from the public Longdo event feed (`event.longdo.com/feed`, events with lat/long, e.g. "น้ำท่วม … ผ่านไม่ได้"), within radius, newest first, with the source and time. Check Longdo's terms before the demo.
- Camera images inside our app need written permission or a Longdo API key with camera access (Film asks).
- Same panel also shows `GISTDA flood-recurrence` ("พื้นที่น้ำท่วมซ้ำซาก") when available.
- IF all sources fail, THE panel SHALL say "ยังไม่มีข้อมูลกล้อง/ถนนบริเวณนี้" and not block the case screen.

## R5. UI/UX ให้สวยและใช้ง่ายขึ้น (Noon)

Design reference: Figma Field Mock (link in `ai-context/04_NOON_frontend.md`). Users are rescue teams on iPad and phone, outdoors, under pressure.
1. One main action per screen, big buttons (≥ 48 px), thumb reach on phone.
2. Urgency colour + text + icon (never colour alone); contrast AA in sunlight.
3. Case card answers in 3 seconds: who (กลุ่มเปราะบาง), what danger, where, how long waiting, why ranked.
4. Leader screens: "คิว", "แผนที่", "ทีมของฉัน", "คำขอกำลังเสริม" as bottom tabs on phone / sidebar on iPad.
5. Every destructive or case-removing action asks for confirmation and can be undone where possible.
6. Fix known bugs first: duplicate label "รถ 4x4 หรือ รถ 4x4", hydration time-format mismatch.
7. Loading, empty and error states in Thai for every list (no blank screens).

---

## Order of work (suggested)
1. R2 + R1 backend (Aum) → R1/R2 screens (Noon)
2. R3 backend (Aum) → R3 form + map markers (Noon)
3. R5 polish alongside (Noon)
4. R4 after camera/feed access is confirmed (Film)

## Open questions for the team
- Member code format: `CM-A-03` OK, or use the rescue foundation's own staff ID?
- Can a member see backup requests, or leaders only?
- Should backup acceptance need the lead team's confirmation (two-step), or is "รับไปช่วย" enough?

---

## API contract (Aum builds, Noon calls). Errors use the usual `{error:{code,message}}`
| Method | Path | Who | Body → Response |
|---|---|---|---|
| GET | `/api/team` | leader, member | → team + members (phone only for leader) |
| PATCH | `/api/team` | leader | `{status?, capabilities?, lat?, lng?}` → team · 403 `NOT_LEADER` |
| POST | `/api/team/members` | leader | `{name, phone?, role?}` → 201 `{member, join_code, join_expires_at}` (join_code shown ONCE, no email/password here) |
| POST | `/api/team/members/{id}/invite` | leader | → new `{join_code, join_expires_at}` (old code dies) |
| PATCH | `/api/team/members/{id}` | leader | `{active?, role?, phone?}` → member |
| POST | `/api/join` | public, rate-limited | `{join_code, email, password}` → 201 · 400 `INVALID_CODE` / `CODE_EXPIRED` |
| POST | `/api/cases/{id}/backup` | lead-team leader | `{needs[], count, reason, urgency, meet_lat, meet_lng, note?}` → backup_request + `suggested_teams[{team, distance_km, reason}]` (replaces free-text `backup_note`; keep old body working until Noon switches) |
| GET | `/api/backup-requests?status=open` | leader | → list with case summary + distance from my team |
| POST | `/api/backup-requests/{id}/accept` | other team's leader | → request `accepted`, my team added as `support` |
| PATCH | `/api/backup-requests/{id}` | requester / accepting leader | `{status: arrived|closed|cancelled}` |
