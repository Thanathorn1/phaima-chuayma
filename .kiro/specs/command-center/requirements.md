# Command center dispatch: กอ.ปภ → สถานี → ทีม, live tracking, victim status page

Status: draft from Film, 19 Nov 2026, after the field visit to หน่วยกู้ชีพเทศบาลเมืองแม่โจ้. Owners proposed per item below (Aum = backend + Supabase, Noon/Donnie = dashboard, Film = LINE + victim pages).
Principle stays: rules decide, humans confirm, every change that affects a case or a person goes to `audit_log`.

**Framing (19 Nov):** this is a system for the state to run. กอ.ปภ owns it: it registers the units, hands out the cases, and needs records it can print and file. Design for that: clear roles, nothing deleted, every action traceable to a person and a time, personal data handled under PDPA.

## ขั้นตอนการทำงานจริงของหน่วยกู้ชีพ → spec นี้ (real workflow mapping)

Source: Film's field visit + public descriptions of how Thai EMS / rescue units work (ศูนย์สั่งการ 1669, ระบบอาสาสมัครกู้ภัยของ ปภ.). We take the main steps, sized for disaster rescue, not daily ambulance work.

| ขั้นตอนจริง | สิ่งที่ทำจริง | ใน spec นี้ |
|---|---|---|
| 1. ลงทะเบียน | หน่วยแจ้ง กอ.ปภ ว่ามาจากไหน มีกี่คน มีอุปกรณ์อะไร กี่ชิ้น | R2: กอ.ปภ ลงทะเบียนหน่วย (มาจากไหน, จำนวนคน, อุปกรณ์ + จำนวน, จุดฐาน) |
| 2. รับแจ้ง + สั่งการ | ศูนย์รับข้อมูล (อาการ จำนวนคน พิกัด), มอบหน่วยที่เหมาะสมและใกล้ที่สุด | R9–R12 รับแจ้ง, R1 + R3 มอบงาน (ใกล้ + มีอุปกรณ์ที่ต้องใช้) |
| 3. ออกปฏิบัติการ | หน่วยยืนยันรับงาน บอกว่าไปกี่คน เอาอะไรไป, แจ้งศูนย์เมื่อถึง, นำส่ง | R3 รับงาน + สถานะ, R4 GPS, R5 สื่อสาร, R6 ปิดเคส + ปลายทาง |
| 4. จบงาน | แจ้งผล, คนและอุปกรณ์กลับมาพร้อม | R6 ปิดเคส, R6a คนและอุปกรณ์ที่เหลือ, R7a รายงานสรุป |

Kept simple on purpose (Film, 19 Nov): no training levels, shifts, readiness checklists or restock step. Not in scope: linking to the ทางรัฐ app / ปภ. volunteer registry or the 1669 system.

## สิ่งที่เปลี่ยนจากเดิม (the big change)

Today a team leader **pulls** a case (first leader to press "รับ" wins). In the field, **กอ.ปภ is the one who hands out cases**: every unit registers with กอ.ปภ, กอ.ปภ watches the map, and **pushes** each case to a nearby ready unit.

| | Today (built) | After this spec |
|---|---|---|
| Who gives out cases | any leader presses accept | **กอ.ปภ operator assigns**, unit confirms |
| Who registers a unit | seeded by hand | **กอ.ปภ registers the unit** and hands the leader a join code |
| Reports | none | **daily summary page, printable** for the official record |
| Levels | team → member | **กอ.ปภ → สถานี/หน่วย (`teams`) → ชุดที่ออกไป (deployment)** → member |
| Unit location | fixed `teams.lat/lng` | base pin (+ photo), ถอนตัว, live GPS while on a case |
| Equipment | `teams.capabilities text[]` (has/has not) | counted stock: total / out on a case / left |
| Victim sees | LINE push text only | LINE push + **tracking page per case** (team on map, distance, ETA, status) |
| Close case | `close` with no detail | outcome + destination (โรงพยาบาล / ศูนย์พักพิง / ส่งเสบียง) |

## What already exists and is reused (do not rebuild)

- `GET /api/cases/{id}/teams-eta` — road distance + travel time from every team, fastest first (Longdo Route, straight-line fallback). This is the core of "กอ.ปภ sees which unit is near and how many km".
- `merge_suggestions` + `hazard_profiles.dedup_radius_m / dedup_window_h` — duplicate case detection already runs; it needs a screen, not new logic.
- `case_units.arrived_at / completed_at`, `case_updates`, `backup_requests`, `audit_log`, Supabase Realtime on `cases, case_units, case_updates`.
- `notifyVictim()` in the LINE service, the LIFF report form with chips + map pin, chat intake (`line_drafts`).
- Road cameras spec (`.kiro/specs/road-cameras`) covers the CCTV item; see R8.

---

# ฝั่งหน่วยงาน (responders)

## R0. ศูนย์ กอ.ปภ และพื้นที่รับผิดชอบ (command center and its area)

How it works today (field visit): กอ.ปภ and the units coordinate in a LINE group, asking by text how many people, where (send a pin), what equipment. This system replaces that chat with forms and a map, under the same center.

1. THE system SHALL have a `command_centers` record: name, operating authority (e.g. อบจ.เชียงใหม่), area (province / list of districts, plus a map boundary when available), phone.
2. Pilot (decided 19 Nov): **one center**. Every unit, dispatcher and case belongs to it.
3. Units, dispatchers and cases SHALL carry `command_center_id` from day one, so more centers (another province, or อำเภอ under จังหวัด) can be added later without moving data. A dispatcher SHALL see only their own center's units and cases.
4. WHEN a case comes in, THE system SHALL attach it to the center whose area contains the pin; with one center, that is always the pilot center. A pin outside every area SHALL still be accepted and flagged "นอกพื้นที่" for the dispatcher.

**Data (Aum):** `command_centers (id, name, authority, area_name, boundary geojson null, phone)`; add `command_center_id` to `teams`, `members` (dispatchers), `cases`; seed one row for the pilot.

## R1. บทบาท กอ.ปภ (dispatcher role)

**User story:** As a กอ.ปภ operator, I want one map with every open case and every registered unit, so I can send the right unit in a few seconds.

1. THE system SHALL add the role `dispatcher` (กอ.ปภ) next to `leader` / `member`. A dispatcher belongs to a command center, not to a team.
2. WHEN a dispatcher opens the dashboard, THE system SHALL show a map with (a) open cases colored by urgency, (b) units with status color (พร้อม / ออกเหตุ / ขัดข้อง / ถอนตัว), (c) live positions of units on a case (R4).
3. WHEN a dispatcher selects a case, THE system SHALL list units from `teams-eta` with road km, ETA, status, equipment left, and a warning if a needed item is missing (same warn-don't-block rule as today).
4. WHEN a dispatcher taps a unit name and confirms, THE system SHALL create the assignment (R3) in one step, write `audit_log` (`dispatch`), and notify the unit (dashboard sound + LINE/push to the unit leader).
5. Only a dispatcher SHALL assign a case to a unit. A dispatch is an offer: the unit SHALL confirm it (R3.2) before it counts as accepted (decided 19 Nov).
6. Leaders keep `accept` for self-pick as the exception path (R3.6); the dispatcher sees those cases marked "หน่วยรับเอง".

**Owner:** Aum (role, RLS, `dispatch` function) · Noon (dispatcher map view).

## R2. กอ.ปภ ลงทะเบียนหน่วย + หน่วยปักฐาน + ถอนตัว (registration by กอ.ปภ, base pin, check-out)

**User story:** As a กอ.ปภ operator, I want to register each unit that reports in to me (where it comes from, how many people, what equipment and how many), so I know what I can send. As a unit leader, I want to pin our base and withdraw when we leave.

1. Registration is done **by กอ.ปภ** (decided 19 Nov), one short form:
   - ชื่อหน่วย, มาจากที่ไหน (หน่วยงานต้นสังกัด / อำเภอ จังหวัด), หัวหน้า ชื่อ + เบอร์
   - จำนวนสมาชิก (a number, e.g. 8)
   - อุปกรณ์ + จำนวน, e.g. เรือ 3 ลำ, เสื้อชูชีพ 20, รถกระบะ 1. Kinds from a short fixed list (เรือ, รถ, เสื้อชูชีพ, เปล, เครื่องสูบน้ำ, อื่น ๆ) so they can be matched to cases.
   - จุดฐาน: pin on the map (optional base photo).
2. THE system SHALL create the unit and give the dispatcher a one-time join code for the leader (reuse `/join` from leader-tools R2). Only the leader needs a login; other members do not need accounts, they see their case through a mission link (R3.8).
3. THE leader or the dispatcher MAY update people count, equipment counts and the base pin at any time (R6a.5); each change writes `audit_log`.
4. WHEN a unit taps "ถอนตัว", THE system SHALL ask to confirm, hide the unit from new dispatches, keep all history. IF the unit still has an open case, THEN THE system SHALL block and name the case to close first.
5. Only a dispatcher SHALL create or deactivate a unit (no hard delete).

**Data (Aum):** `teams` add `org_name`, `people_total int`, `registered_by`, `active`, `base_photo_path`; new `team_equipment (team_id, kind, label, total)`; function `register_unit` (dispatcher only, returns the join code once). Left = total − sent on open deployments (computed, R6a).
**Owner:** Aum · Noon (dispatcher "หน่วยในพื้นที่" page for register/edit; TeamPanel already edits team, extend it for counts + base pin).

## R3. มอบงาน → รับงาน → ออกเหตุ (dispatch, acknowledge, deploy)

**User story:** As a unit leader, when กอ.ปภ sends me a case, I want to accept it and say how many people and which equipment go, so กอ.ปภ sees what is left at base.

Case status flow:

```
pending → dispatched (กอ.ปภ กดมอบ, รอหน่วยยืนยัน)
        → accepted (หน่วยยืนยันรับ กำลังเดินทาง) → on_scene (ถึงที่เกิดเหตุ / เรือจอดแล้ว)
        → transporting (optional: นำส่ง) → done (จบงาน + ปลายทาง, R6)
any active state → problem (เกิดเหตุขัดข้อง) → back to the previous state, or backup / re-dispatch
```

Each step is one tap (= "แจ้งศูนย์"); the time is stored for the report.

1. WHEN a case is dispatched, THE unit leader SHALL see it at the top with a sound and a countdown of **3 minutes** (decided 19 Nov).
2. WHEN the leader taps "ยืนยันรับเคส", THE system SHALL ask: ส่งไปกี่คน (number) and ใช้อุปกรณ์อะไร กี่ชิ้น (+/− per kind, max = what is left). This is a **deployment** row; what is left updates at once for กอ.ปภ (R6a).
3. IF the leader declines, THEN THE system SHALL require a reason (ไม่มีอุปกรณ์ / คนไม่พอ / ติดเหตุอื่น / อื่น ๆ) and return the case to กอ.ปภ as `pending` with a red "ถูกปฏิเสธ" mark.
4. IF nobody answers before the countdown ends, THEN THE system SHALL alert the dispatcher (not auto-reassign).
5. WHEN the unit taps "จบงาน" (R6), the people and equipment of that deployment SHALL count as available again at once. No restock step.
6. Self-pick (decided 19 Nov): normally กอ.ปภ assigns. A leader MAY still accept a `pending` case that is not dispatched yet (e.g. กอ.ปภ is overloaded or the victim is right next to the unit). THE system SHALL then ask for people + equipment the same way (R3.2), mark the case "หน่วยรับเอง" on the dispatcher map, and write `audit_log` (`self_accept`). A case already `dispatched` to another unit SHALL NOT be self-picked (409 `ALREADY_DISPATCHED`).

7. Matching ("หน่วยที่เหมาะสมและใกล้ที่สุด"): the unit list for a case SHALL show km/ETA and whether the unit has enough **left** of what the case needs (e.g. flood above chest → เรือ ≥ 1 left). Missing = warning, not a block.
8. Mission link for members without accounts (decided 19 Nov): WHEN a unit accepts a case, THE system SHALL make a read-only mission link (random token) that the leader forwards to the unit's own LINE group (R3.9). The page SHALL show: the victim pin and the unit's position on a map, a big "นำทาง" button that opens Google Maps / Longdo navigation to the pin, distance + ETA, case summary (hazard, people, vulnerable, notes, photos), what the unit sent (2 คน · เรือ 1), the reporter's phone as a call button, and the case status live. No login, no buttons that change the case. THE link SHALL stop working when the case ends (shows "งานนี้จบแล้ว"), and the leader MAY revoke and remake it.
9. Automatic LINE messages when a unit accepts (decided 19 Nov): WHEN the leader taps "ยืนยันรับเคส", THE system SHALL, without anyone pressing share:
   - push to the **victim** (LINE id on the case): "หน่วย X รับเรื่องแล้ว กำลังเดินทาง" + a button "ดูว่าหน่วยถึงไหนแล้ว" → tracking page (R10);
   - give the **leader** the mission link on the accept screen / unit page (`/unit`) with a button **"คัดลอกลิงก์ภารกิจ"**. The leader pastes it into their unit's own LINE group themselves, so it goes out **in the leader's name** and costs no OA quota no matter how big the group is.
   Decided 19 Nov (revised): **no `shareTargetPicker` and no automatic send of the mission link** (both cost LINE quota or need the leader logged in to LIFF). Copy + paste only.
   Later steps (ถึงแล้ว, นำส่ง, จบงาน) SHALL send one short line each to the victim only. Members do not need more messages: the mission page updates live.
   Decided 19 Nov: **no bot in unit groups.** A push into a group counts once per member (e.g. 100 units × 40 members would burn the quota in a few cases), and a bot in a group receives every chat message.

**Data (Aum):** extend `case_status` enum; new `deployments (case_id, team_id, people_sent int, equipment jsonb {kind: n}, accepted_by, accepted_at, arrived_at, ended_at, mission_token_hash, mission_revoked_at)`; `GET /api/mission/{token}` read-only, rate-limited; `team_count_changes (team_id, kind, old, new, reason, changed_by, at)` or `audit_log`; reuse `case_units` for the team-in-case link.
**Owner:** Aum · Noon.

## R4. GPS แบบเรียลไทม์ (live unit location, Grab-style)

1. WHILE a case is `accepted` / `on_scene` / `transporting` for that unit, THE responder app SHALL send the phone's GPS every 10–15 s (only while the app is open; web cannot track in the background reliably, say so on screen).
2. THE system SHALL keep the latest point per deployment for the map and a thinned trail (one point per 30 s) for the case history; points older than 30 days are deleted (PDPA).
3. WHEN no point arrives for 2 minutes, THE map SHALL grey the marker and show "ตำแหน่งล่าสุด x นาทีที่แล้ว".
4. THE system SHALL NOT track a unit that is not on a case.

**Data (Aum):** `deployment_positions (deployment_id, lat, lng, accuracy_m, heading, at)`; Realtime on the latest-position view only (free-tier message quota).
**Owner:** Aum (table + endpoint) · Noon/Donnie (`watchPosition` + map markers).

## R5. สถานะและการสื่อสาร กอ.ปภ ↔ ทีม (status + messages)

1. THE unit SHALL change status with big buttons: สแตนบาย / กำลังเดินทาง / ถึงแล้ว / กำลังช่วย / เกิดเหตุขัดข้อง / นำส่ง.
2. WHEN a unit sets "เกิดเหตุขัดข้อง", THE system SHALL require a reason from quick choices (เรือเสีย / ถนนขาด / น้ำแรงเข้าไม่ได้ / คนเจ็บเพิ่ม / อื่น ๆ + note) and alert the dispatcher at once; the dispatcher may send backup (existing `backup_requests`) or re-dispatch.
3. Case chat: dispatcher and units on the case post short messages and quick replies into `case_updates` (already Realtime). Photos allowed.
3a. Scene report (รายงานที่เกิดเหตุ), shown right after "ถึงแล้ว", all quick taps, skippable: ปลอดภัยเข้าได้ / มีอันตราย (น้ำแรง ไฟฟ้ารั่ว สิ่งก่อสร้างพัง ...) · people found (number) · condition: ปลอดภัย / บาดเจ็บเล็กน้อย / บาดเจ็บหนัก / หมดสติ · need more help? (opens backup request). THE dispatcher SHALL see it on the case at once; it updates `people_count` if different from the report.
4. Every status change SHALL write `audit_log` and a line in the case timeline.

**Owner:** Aum · Noon.

## R6. ระบบจบงาน (close with outcome)

1. WHEN a lead unit closes a case, THE system SHALL require an outcome: ช่วยเหลือสำเร็จ / นำส่งโรงพยาบาล / ส่งศูนย์พักพิง / ส่งเสบียงแล้ว / ไม่พบผู้ประสบภัย / แจ้งซ้ำหรือแจ้งเท็จ.
2. FOR outcomes with a destination, THE system SHALL ask for the place (pick from the กอ.ปภ destination list (R6b), nearest first, or pin + name if it is not on the list), and people helped.
3. Optional: closing photo, note.
4. THE system SHALL notify the victim (R10) with a short outcome text, e.g. "ทีม X นำส่ง รพ.นครพิงค์ แล้ว".

**Data (Aum):** `cases` add `outcome`, `destination_name`, `destination_lat/lng`, `people_helped`.

## R6a. คนและอุปกรณ์ที่เหลือ (what is left, for กอ.ปภ)

**User story:** As a กอ.ปภ operator, I want to see for each unit how many people and how much equipment are still at base, so I know who can take the next case.

Example: หน่วยแม่โจ้ registered 8 คน, เรือ 3 ลำ. It accepts a case and sends 2 คน, เรือ 1 ลำ → กอ.ปภ sees **เหลือ 6 คน · เรือ 2 ลำ**. When that case ends, it goes back to 8 คน · เรือ 3 ลำ.

1. Left = registered total − sum sent on the unit's open cases, per item (people and each equipment kind). Computed, not typed.
2. THE dispatcher map and unit list SHALL show it on each unit: "เหลือ 6/8 คน · เรือ 2/3", and grey a unit with 0 people left.
3. It SHALL update live (Realtime) when a unit accepts or ends a case.
4. A unit MAY take more cases while it has people left; each case shows its own "ไป 2 คน · เรือ 1".
5. THE dispatcher SHALL be able to add or remove people and equipment on any unit with +/− buttons (decided 19 Nov), e.g. another group sends 2 more boats → เรือ 3 → 5. Each change asks a short reason (ได้รับสนับสนุนเพิ่ม / ส่งคืน / เสียหาย / แก้ตัวเลขผิด / อื่น ๆ), writes `audit_log` with who + old → new, and updates "เหลือ" live. A total SHALL NOT go below what is currently out on open cases (shows why).
6. THE unit leader MAY do the same for their own unit; the dispatcher sees a small "แก้โดยหน่วย" mark on the change.

## R6b. รายชื่อโรงพยาบาลและศูนย์พักพิง (destinations set by กอ.ปภ)

**User story:** As a กอ.ปภ operator, I want to set up my own list of hospitals and shelters, so units pick the right place when they close a case and I know where people went.

1. THE dispatcher SHALL add, edit and close destinations (decided 19 Nov): name, type (โรงพยาบาล / ศูนย์พักพิง / จุดแจกเสบียง / อื่น ๆ), pin on the map, phone, optional capacity (e.g. ศูนย์พักพิงรับได้ 200 คน).
2. Each destination has a status the dispatcher can change any time: เปิด / เต็ม / ปิด. Units SHALL see only เปิด places in the close form; เต็ม is shown greyed with the reason.
3. THE dispatcher map SHALL show destinations as their own icons (switch on/off), and for shelters the number of people sent there today vs capacity.
4. A unit's "pin + name" place (not on the list) SHALL appear to the dispatcher with an "เพิ่มเข้ารายชื่อ" button.
5. Changes write `audit_log`. Destinations belong to the command center (R0); no hard delete.

**Data (Aum):** `destinations (id, command_center_id, name, kind, lat, lng, phone, capacity, status, created_by, updated_at)`; `cases.destination_id` (null when free text).
**Owner:** Aum · Noon (dispatcher "ปลายทาง" page + map layer).

## R7. ลำดับการทำงาน กอ. → สถานี → ทีม

1. กอ.ปภ assigns a case to a **สถานี** (unit = `teams` row). The สถานี leader decides which people go (deployment, R3.2) and may assign members (existing `assign`).
2. A unit may run more than one deployment at a time if it has people and equipment left; กอ.ปภ sees each deployment separately on the map.
3. Separate field crews with their own login under one สถานี is **phase 2**; the deployment row covers it for now.

## R7a. รายงานสรุปประจำวัน พิมพ์ได้ (daily summary, printable)

**User story:** As a กอ.ปภ operator, I want one page that says how many cases came in today, how many were taken and how many are still waiting, and print it for the official record and the shift handover.

1. THE dispatcher SHALL open "รายงานสรุป" and pick a day (default today, 00:00–23:59 Asia/Bangkok) or a date range; optionally filter by unit or hazard type.
2. THE page SHALL show:
   - **Totals:** cases received · รับแล้ว (accepted or later) · ยังไม่มีหน่วยรับ (`pending` + `dispatched`) · กำลังดำเนินการ · ปิดแล้ว · merged duplicates.
   - **Closed by outcome** (R6): ช่วยเหลือสำเร็จ / นำส่ง รพ. / ศูนย์พักพิง / ส่งเสบียง / ไม่พบ / แจ้งซ้ำหรือเท็จ, and total people helped.
   - **By unit:** cases taken (dispatched vs self-picked), declined, problems reported, average time report → accepted and accepted → arrived.
   - **By hazard type** and by urgency.
   - **Cases still open** at the time of printing: case no., time reported, place, urgency, status, unit — so the next shift knows what is left.
3. WHEN the dispatcher presses "พิมพ์", THE page SHALL print cleanly on A4 (print stylesheet, no map tiles, no buttons) with a header: ศูนย์ name, report date/range, printed by (name), printed at (time), page x of y.
4. THE page SHALL also export the same data as CSV (Excel) for sending upward.
5. Numbers SHALL come from the database at the time of the request (not cached), and the printout SHALL say "ข้อมูล ณ เวลา hh:mm".
6. Victim phone numbers and LINE ids SHALL NOT appear on the printout (PDPA); case no. + area name only.
7. Because กอ.ปภ and units coordinate in LINE groups today, THE page SHALL have "คัดลอกสรุปเป็นข้อความ": a short plain-text summary (totals + open cases, no personal data) ready to paste into a LINE group.

**Data (Aum):** `GET /api/reports/summary?from=&to=&team_id=&hazard=` (dispatcher only) returns the totals + per-unit + open-cases list in one call; a SQL function so it stays one query.
**Owner:** Aum (endpoint) · Noon or Donnie (page `/report` + print CSS).

## R8. กล้องวงจรปิด (CCTV that really works)

Use the existing `road-cameras` spec. "Works for real" depends on public feeds that exist in the area: Longdo traffic cameras and กรมทางหลวง cameras near main roads; most of Mae Jo/Chiang Mai has few. THE dashboard SHALL show "ไม่มีกล้องในรัศมี x กม." instead of an empty box. Confirm feed access before promising this in the pitch.

---

# ฝั่งผู้ประสบภัย (victims)

## R9. เข้าใช้งานได้อย่างไร (how people get in)

1. Main door: LINE OA (QR + `@id`) → rich menu "แจ้งเหตุ" (LIFF form) / "ติดตามความช่วยเหลือ" / "วิธีใช้".
2. Second door without LINE: the same form as a plain web URL (short link + QR) for people without LINE or for someone reporting for others.
3. Spread: QR posters at village halls / shelters, เสียงตามสาย, Facebook page of the เทศบาล, กอ.ปภ SMS broadcast.
4. Every page SHALL keep the 1669 / 1784 hotline line (already there).

## R10. ติดตามสถานะความช่วยเหลือ (victim tracking page)

**User story:** As someone who reported, I want to know someone is coming, where they are now and how far, without calling.

1. WHEN a case is created, THE system SHALL make a random tracking token (not the case id) and send the tracking link in LINE (and SMS if no LINE).
2. THE tracking page SHALL work like a Grab / Shopee delivery tracker (decided 19 Nov: show real positions):
   - a map with three pins: the victim's pin, the unit's **base camp** (base pin from registration, R2.1), and the **unit's live position** (R4), with the road route line between the unit and the victim;
   - a progress bar with the status steps ได้รับแจ้ง → ส่งหน่วยแล้ว → หน่วยรับเรื่อง กำลังเดินทาง → ถึงแล้ว → ช่วยเหลือแล้ว, current step highlighted;
   - a card on top: unit name + base photo, "อีก x กม. · ประมาณ y นาที" (reuse routing service), last update time;
   - the unit pin moves live (Realtime on the latest position), and shows "ตำแหน่งล่าสุด x นาทีที่แล้ว" if GPS stops (R4.3).
3. Each case is its own page/map; a person with two cases sees two links.
4. WHEN the case is done, THE page SHALL stop showing the unit position and show the outcome (R6).
5. Privacy: the page SHALL show only the units on this case (their base + live position), never other cases or other units; the live position is shown only while the deployment is active (R4.4); the token expires 7 days after close.
6. LINE push at each step (dispatch, accepted, arrived, done) — extend `notifyVictim` texts.

**Owner:** Film (page in `line/`, LIFF) · Aum (`GET /api/track/{token}` read-only, rate-limited).

## R11. ใช้ง่าย / เร็ว / ลดการพิมพ์

1. Tutorial: first open shows 3 short cards (ปักหมุด → เลือกความช่วยเหลือ → ส่ง), skippable, never shown again; rich menu "วิธีใช้" opens it again.
2. Help filter as the first step, big buttons, multi-select: อพยพ/ติดอยู่ · ผู้ป่วย/บาดเจ็บ · อาหาร/น้ำ · ยา · ไฟฟ้า/สื่อสาร · สัตว์เลี้ยง. Maps to `hazard_profiles` + `vulnerable`, so typing becomes optional.
3. **Phone required** (field decision): form and chat intake SHALL not send without a valid Thai phone (`0` + 9 digits). On-behalf reports ask for both the reporter's phone and, if known, the victim's.
4. Photos optional (up to 3): LIFF file picker + LINE image message in chat intake; resize to ≤1600 px on the phone, store in a private Supabase Storage bucket, dashboard sees signed URLs only. Strip EXIF after reading GPS.
5. Speech to form: a mic button records up to 60 s → speech-to-text (Thai) → `classify` fills fields → user checks and presses send. A LINE voice message in chat does the same. Candidate services: Amazon Transcribe (th-TH) fits the AWS bootcamp track; browser speech API is not reliable inside LINE on iOS.

## R12. คัดกรองเคสซ้ำซ้อน (duplicates)

1. Reuse `merge_suggestions`: the dispatcher SHALL see "อาจซ้ำกับเคส #x (ห่าง 120 ม., 8 นาที)" with merge / not duplicate buttons.
2. Same LINE user or same phone with an open case in the dedup window: THE system SHALL add the new report to that case (`case_sources`) and tell the person "เพิ่มข้อมูลเข้าเคสเดิมแล้ว", not open a new one.

---

## ลำดับงานที่แนะนำ (suggested order)

The pitch is 22 Nov. Do one thin end-to-end slice for the demo, the rest for the 12 Dec final.

**Slice for 22 Nov (demo story):** victim reports (phone required) → กอ.ปภ map shows nearest unit + km → tap unit → unit accepts with people + equipment → victim tracking page shows the unit moving + ETA → unit closes "นำส่ง รพ." → victim gets the outcome.
- Aum: `dispatcher` role, `register_unit` (people_total + equipment counts), `dispatched` status, `dispatch` + accept-with-deployment (people + equipment sent), "what is left" per unit (R6a), `deployment_positions`, `GET /api/track/{token}`, close outcome columns.
- Noon: dispatcher map view (R1.2–R1.4) using `teams-eta`, with "เหลือ 6/8 คน · เรือ 2/3" on each unit (R6a).
- Donnie: unit side: accept dialog with people/equipment, status buttons, `watchPosition`.
- Film: mission link page for members (map + นำทาง button), reusing the tracking page code; auto LINE push on accept to the victim (R3.9).
- Donnie: "คัดลอกลิงก์ภารกิจ" button on `/unit` after accept (and after "ทำลิงก์ใหม่"); the leader pastes it into the unit's LINE group (R3.9).
- Film: phone required, tracking page (Grab-style: victim pin + base pin + live unit pin + progress steps), new LINE texts.
- Aum + Noon/Donnie: self-pick stays as today's `accept`, plus the "หน่วยรับเอง" mark and the 409 when already dispatched.
- If time allows: R7a daily summary (totals + open cases + print). It is small (one query + one page) and shows judges this is a system the state can run.
- Demo units: register 2–3 units from the dispatcher screen (R2.1) in front of the judges, or seed them if R2 is not ready.

**After 22 Nov:** R2 base photo + ถอนตัว, R5 problem flow + case chat, R11 tutorial/help filter/photos/voice, R12 duplicate screen, R8 cameras.

## คำถามที่ต้องตัดสิน (open questions)

Decided 19 Nov (Film):
- Assignment by กอ.ปภ → the unit must confirm (R1.5, R3).
- Self-pick by a leader → allowed as an exception, normally กอ.ปภ assigns (R3.6).
- Victim page → real positions, Grab/Shopee style: base pin + live unit pin + progress steps (R10.2).
- Who registers a unit → กอ.ปภ, one short form: where from, people count, equipment counts, base pin (R2).
- Separate logins per crew → no. Only the unit leader logs in; members open a mission link from the LINE group with the map and a navigate button (R3.8).
- Accept countdown → 3 minutes (R3.1).
- Counts → กอ.ปภ can add or remove people / equipment at any time, e.g. support arrives (R6a.5).
- Restock step → no. People and equipment come back when the case ends; กอ.ปภ sees what is left, e.g. เหลือ 6/8 คน · เรือ 2/3 (R6a).
- Official report form → none; today they talk in a LINE group. R7a is our own format and can be copied back into LINE (R7a.7).
- Centers → one for the pilot, run by the local authority, e.g. Chiang Mai → อบจ.เชียงใหม่ (R0).
- Daily summary page that can be printed (R7a).

- Hospitals / shelters → กอ.ปภ sets its own list and marks each เปิด / เต็ม / ปิด (R6b).
- Links after accept → the victim gets the tracking link automatically; the leader copies the mission link on `/unit` and pastes it into the unit group, sent in the leader's name, no OA quota. No `shareTargetPicker`, no automatic send (R3.9).

Still open: none for now.
