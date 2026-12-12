# Requirements: Road cameras near a case (กล้องวงจรปิดใกล้จุดเกิดเหตุ)
> `.kiro/specs/road-cameras/requirements.md` · Track B (team app) · Owner: ฟิล์ม (decided 18 Nov 2026)
> Status: draft 18 Nov 2026. Design and tasks come next. Not part of the 21 Nov bootcamp slice (track A).
> **Demo area for this feature: กรุงเทพฯ** (ฟิล์ม 18 Nov) — cameras are dense there. The pilot area stays เชียงใหม่;
> the demo uses a simulated [DEMO] case in Bangkok (e.g. near a flood-prone road) to show the camera panel.

## Introduction
A rescue team leader opens a case on the iPad or phone and sees live public road cameras near the victim's pin,
so the team can check whether the road there is flooded or blocked **before** it leaves. The cameras are public
highway cameras (for example กรมทางหลวง cameras such as "HW108 Chiangmai"), reached through an approved provider.
They show the **road near** the case, not the victim's home: the screen must say how far away each camera is.

## Scope
- **In:** cameras within a radius of a case's pin, a camera panel in the case detail (iPad + phone), live image or
  video when the provider gives one, owner credit, distance, last-update time, clear "no camera nearby" state.
- **Out (later):** cameras along the whole route to the case, AI reading water depth from the image, storing or
  recording images, private or municipal cameras without an agreement, cameras for people who are not staff.

## Data source (to confirm before building)
1. **Longdo Map API** (camera data with `latitude`, `longitude`, `organization`, `imgurl`, `hls_url`) — first choice;
   ฟิล์ม requests a developer key and checks how many cameras exist around the Bangkok demo pin (and Chiang Mai
   for the pilot) and the terms of use.
2. iTIC Foundation or กรมทางหลวง directly — only with written permission (pilot phase).
- **Do not** take feeds from another app's private API (for example by inspecting a third-party app's traffic).

## Requirement 1: Show cameras near a case
**User story:** As a team leader, I want to see live road cameras near the victim, so that I know if my team can reach
the place before we go.
### Acceptance criteria
1. WHEN a staff member opens a case that has a location THEN the system SHALL show up to 5 public cameras within
   10 km of the pin, nearest first, each with name, owner, distance in km and last-update time.
2. WHEN a camera has a live video or image THEN the system SHALL show it inside the case detail and SHALL let the
   user open it full screen.
3. IF no camera is within 10 km THEN the system SHALL show "ไม่มีกล้องในรัศมี 10 กม." and SHALL NOT show a farther
   camera as if it were near.
4. WHEN a camera is shown THEN the system SHALL label it "ภาพถนนห่างจุดเกิดเหตุ X กม. ไม่ใช่ภาพจุดเกิดเหตุ".

## Requirement 2: Never block the case
**User story:** As a team leader, I want the case to work even when cameras fail, so that a camera problem never
delays a rescue.
### Acceptance criteria
1. IF the camera provider fails or takes longer than 5 seconds THEN the system SHALL show the case without the
   camera panel and a short note "กล้องไม่พร้อมใช้งาน" and SHALL NOT show an error page.
2. WHEN a camera stream does not load THEN the system SHALL show its last still image or "กำลังเชื่อมต่อไม่ได้" and
   SHALL let the user try the next camera.

## Requirement 3: Privacy and keys
**User story:** As the team, we want camera use to follow PDPA and the provider's terms, so that the project can be
used with real agencies.
### Acceptance criteria
1. WHEN cameras are requested THEN the system SHALL serve them only to signed-in staff and SHALL keep the provider
   API key on the server (Vercel `phaima-api`, env `LONGDO_API_KEY`), never in the browser.
2. WHEN the system shows a camera THEN it SHALL show the owner credit the provider requires.
3. WHEN the system uses camera images THEN it SHALL NOT store, record or forward them; it only links to the live
   source.
4. WHEN camera lists are fetched THEN the backend SHALL cache them for at most 10 minutes per area to stay inside
   the provider's free quota.

## API contract (proposal, Aum)
`GET /api/cases/{id}/cameras?radius_km=10` · header `Authorization: Bearer <supabase token>`
→ `200 [{ id, name, owner, lat, lng, distance_km, image_url, video_url, updated_at }]` (empty list = no camera)
→ `503 { error, code: "CAMERAS_UNAVAILABLE" }` when the provider is down (the dashboard hides the panel).

## Who does what
| ใคร | งาน |
|---|---|
| ฟิล์ม | ขอ Longdo API key, เช็กจำนวนกล้องรอบจุดเดโมในกรุงเทพฯ + เงื่อนไขการใช้งาน, ใส่ `LONGDO_API_KEY` ใน Vercel `phaima-api` |
| อั้ม (seed) | เพิ่มเคส [DEMO] 1–2 เคสในกรุงเทพฯ + ทีมจำลอง 1 ทีมในกรุงเทพฯ (ระยะทางจะได้สมจริง) |
| อั้ม | endpoint ด้านบน + cache 10 นาที + timeout 5 วิ |
| หนุน | กล่อง "กล้องใกล้จุดเกิดเหตุ" ในหน้ารายละเอียดเคส (iPad + มือถือ) ตาม R1–R2 |
| ดอนนี่ | ใส่ใน pitch เป็นฟีเจอร์ "เห็นสภาพถนนก่อนออกเดินทาง" (ถ้ายังไม่เสร็จ ใส่เป็น roadmap) |

## Priority
Build **after** the demo blockers: LINE webhook (ฟิล์ม), classify urgency bug + Gemini (ดอนนี่). If the Longdo key
shows no usable cameras around the Bangkok demo pin, keep this as a roadmap item in the pitch and do not build it.
