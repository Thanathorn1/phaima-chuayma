# backend — NestJS + Supabase (อั้ม · 02)

API ตาม contract ใน `ai-context/00_PROJECT.md` ทุก path อยู่ใต้ `/api`

## รันในเครื่อง
```
cd backend
npm install
copy .env.example .env      # ใส่ SUPABASE_SERVICE_ROLE_KEY และ INTAKE_API_KEY
npm run build
npm run start:prod          # http://localhost:3001/api/health
```
ฐานข้อมูล: รัน `supabase/migrations/20261115000000_init.sql` ใน Supabase (SQL Editor หรือ `supabase db push`)
แล้วสร้าง user ใน Supabase Auth และใส่แถว `members` ที่มี `auth_user_id` ตรงกับ user นั้น

## Auth
| ใคร | ส่งอะไร |
|---|---|
| LINE webhook / LIFF backend (ฟิล์ม) | header `x-intake-key: <INTAKE_API_KEY>` สำหรับ `POST /api/cases` |
| Dashboard (หนุน) | ล็อกอินด้วย Supabase Auth แล้วส่ง `Authorization: Bearer <access_token>` |

Dashboard อ่านข้อมูลและ subscribe Realtime ตรงกับ Supabase ได้ (RLS ให้ staff อ่านได้อย่างเดียว)
การเขียนทุกอย่างต้องผ่าน API นี้

## Endpoints
| Method | Path | ใคร | Body | สำเร็จ | Error |
|---|---|---|---|---|---|
| POST | /api/cases | intake key | `{line_user_id,message,lat,lng,people?,vulnerable?,reporter_type?,reporter_contact?,address?}` · `reporter_type` = `self`/`on_behalf` · `reporter_contact` 9–10 หลัก (ขีด/ช่องว่างตัดให้) · `address` ≤ 300 (ไม่ส่ง → backend หาจากพิกัดด้วย Longdo, หาไม่ได้ = null เคสยังสร้าง) | 201 `Case` | 400, 401 |
| GET | /api/cases?status= | staff | – | 200 `Case[]` + `case_units[].team` | 401, 403 |
| POST | /api/cases/:id/accept | leader | – | 200 `Case` | 403 `NOT_LEADER`, 409 `ALREADY_TAKEN` |
| POST | /api/cases/:id/backup | leader ของหน่วย lead | `{backup_note}` | 200 `Case` | 403 `NOT_LEAD_TEAM` |
| POST | /api/cases/:id/join | leader หน่วยอื่น | – | 200 `CaseUnit` | 409 `ALREADY_JOINED`, `NO_BACKUP_REQUEST` |
| POST | /api/cases/:id/assign | leader หน่วยในเคส | `{member_id}` | 200 `Assignment` | 403 `NOT_IN_CASE` |
| POST | /api/cases/:id/updates | สมาชิกหน่วยในเคส | `{note}` | 201 `Update` | 403 `NOT_IN_CASE` |
| POST | /api/cases/:id/close | leader ของหน่วย lead | – | 200 `Case` (done) | 403, 409 `INVALID_STATE` |

| GET | /api/cases/screening | staff | – | 200 `Case[]` คิว "รอตรวจสอบ" | 401 |
| POST | /api/cases/:id/clear-review | leader | – | 200 `Case` | 403, 409 `INVALID_STATE` |
| POST | /api/cases/:id/unmerge | leader | – | 200 `Case` (กลับเข้าคิว) | 403, 409 `INVALID_STATE` |
| GET | /api/merge-suggestions?status=pending | staff | – | 200 `MergeSuggestion[]` + `case_a`, `case_b` | 401 |
| POST | /api/merge-suggestions/:id/confirm | leader | – | 200 (`merged`) | 403, 409 `INVALID_STATE` |
| POST | /api/merge-suggestions/:id/reject | leader | – | 200 (`rejected`) | 403, 409 |
| GET | /api/hazard-profiles | staff | – | 200 `HazardProfile[]` | 401 |
| GET | /api/hazard-zones | staff | – | 200 `HazardZone[]` (ที่ยังประกาศอยู่) | 401 |
| POST | /api/hazard-zones | leader | `{name, hazard_type, lat, lng, radius_m}` | 201 `HazardZone` | 400, 403 |
| POST | /api/hazard-zones/:id/end | leader | – | 200 | 403, 409 |
| POST | /api/beacons/sync | แอป relay (`x-relay-key`) | `{relay_id, reports:[{payload, seen_at, rssi?}]}` สูงสุด 500 | 200 สรุปผล | 400, 401 |

**Leader tools R1 + R2** (`.kiro/specs/leader-tools`, migration `20261119000000`) — สิทธิ์เช็กใน SQL, ทุกการแก้ลง `audit_log`
| Method | Path | ใคร | Body | สำเร็จ | Error |
|---|---|---|---|---|---|
| GET | /api/team | staff (ทีมตัวเอง) | – | 200 `Team` + `members[]` `{id,name,code,role,active,has_login}` · หัวหน้าเห็น `phone`, `join_expires_at` เพิ่ม | 401, 403 |
| PATCH | /api/team | leader | `{status?, capabilities?, lat?, lng?}` (lat/lng ส่งคู่กัน, `capabilities: []` = ล้าง) | 200 `Team` + `warnings[{case_id,summary,missing[]}]` (เตือน ไม่บล็อก) | 400, 403 `NOT_LEADER` |
| POST | /api/team/members | leader | `{name, phone?, role?}` (`email` รับได้แต่ไม่ใช้) | 201 `{member, join_code, join_expires_at}` · **`join_code` ได้ครั้งเดียว** ไม่มีรหัสผ่าน | 400, 403 |
| POST | /api/team/members/:id/invite | leader | – | 200 `{join_code, join_expires_at}` (รหัสเก่าใช้ไม่ได้) | 404, 409 (มีบัญชีแล้ว / ถูกปิด) |
| PATCH | /api/team/members/:id | leader | `{active?, role?, phone?}` · ปิดตัวเอง/ลดตัวเองเป็นลูกทีมไม่ได้ | 200 member | 403, 404, 409 |
| POST | /api/join | สาธารณะ (จำกัด 10 ครั้ง/IP/15 นาที) | `{join_code, email, password}` (รหัสผ่าน 8–72) | 201 `{member}` แล้วไปล็อกอินปกติ | 400 `INVALID_CODE`/`CODE_EXPIRED`, 409 `EMAIL_TAKEN`, 429 `RATE_LIMITED` |
| POST | /api/cases/:id/backup | leader ของหน่วย lead | **แบบใหม่ (R3):** `{needs[], count?, reason?, urgency?, meet_lat?, meet_lng?, note?}` · **แบบเดิม** `{backup_note}` ยังใช้ได้ (คืน `Case` เหมือนเดิม) | 200 `{backup_request, case, suggested_teams[{team, distance_km, reason}], skipped_closer[{team, distance_km, why_not}]}` | 403 `NOT_LEAD_TEAM`, 409 |
| GET | /api/backup-requests?status=open | leader | – | 200 list + `case`, `team`, `accepted_team`, `mine`, `distance_km` (จากทีมผู้เรียก) เรียง ด่วนมาก → ไม่เร่ง | 403 |
| POST | /api/backup-requests/:id/accept | leader ทีมอื่น | – | 200 request `accepted` · ทีมเข้าเคสเป็น `support` · แจ้งผู้แจ้งทาง LINE | 403 `OWN_REQUEST`, 409 `ALREADY_JOINED`/`INVALID_STATE` |
| PATCH | /api/backup-requests/:id | ทีมที่ขอ / ทีมที่รับ | `{status: arrived \| closed \| cancelled}` (ยกเลิกได้เฉพาะทีมที่ขอ ตอน open/accepted) | 200 request | 403, 409 |
- R3 ค่าที่ใช้: `needs` = `boat, ambulance, oxygen, usar, heavy_machinery, 4x4, foot_team, stretcher, other` (เทียบกับ `teams.capabilities`, `other` ไม่ใช้จับคู่) · `reason` = `more_victims, equipment, injured, no_access, other` · `urgency` = `critical, urgent, normal` · จุดนัดพบไม่ส่ง = ตำแหน่งเคส
- ทีมที่แนะนำ: ยังไม่อยู่ในเคส + มีอุปกรณ์ครบ + `available` + ใกล้จุดนัดพบที่สุด (เส้นตรง) ไม่เกิน 3 ทีม · ไม่จ่ายงานอัตโนมัติ · ตาราง `backup_requests` อยู่ใน Realtime (หนุนใช้ทำหมุดบนแผนที่)

**สภาพถนนใกล้เคส (leader-tools R4)** — staff ที่ล็อกอิน · cache 10 นาที · timeout 5 วิ · กล้องวงจรปิดเอาออกแล้ว 21 พ.ย. (`/cameras` = 404) ใช้รูป/วิดีโอจากผู้แจ้งและหน่วยแทน (ด้านล่าง)
| Method | Path | Query | สำเร็จ | Error |
|---|---|---|---|---|
| GET | /api/cases/:id/road-events | `radius_km` 0.5–10 | 200 `[{id,title,description,type,lat,lng,distance_km,start,stop,source,contributor,link}]` ยังไม่จบ ใหม่สุดก่อน ไม่เกิน 10 · ที่มา: feed สาธารณะ `event.longdo.com/feed/json` (ต้องแสดง `source` + `link`) | 503 `ROAD_EVENTS_UNAVAILABLE` · 409 · 404 |

**รูป / วิดีโอ / รายละเอียดของเคส (21 พ.ย.)** — ไม่บังคับ · ผู้แจ้งและหน่วยส่งได้ · ไฟล์อยู่ใน bucket `case-media` แบบ private · ดูผ่าน signed URL อายุ 10 นาทีเท่านั้น · สัญญาเต็มใน `FRONTEND_GUIDE.md` §8d
- ขนาด: รูป ≤ 10 MB (ย่อเหลือ 1600 px ก่อนส่ง) · วิดีโอ ≤ 25 MB (~30 วิ 720p) · ข้อความ ≤ 1000 ตัว · ต่อเคส ≤ 30 ชิ้น (ผู้แจ้ง ≤ 10)
- ลบเคสด้วย SQL แล้ว ไฟล์ใน Storage ไม่หายตาม → `npm run cleanup-media -- --yes`

**ระยะทางตามถนน + เวลาเดินทาง** (Longdo Route `mode=t` = เร็วสุดตามสภาพจราจร, key `LONGDO_API_KEY` ฝั่ง server)
| Method | Path | Query | สำเร็จ | Error |
|---|---|---|---|---|
| GET | /api/cases/:id/teams-eta | `needs=boat,stretcher` (ไม่ส่ง = อุปกรณ์ที่ภัยของเคสต้องใช้) · `available_only` (ค่าเริ่ม true) | 200 `{needs, teams:[{team, distance_km, duration_min, distance_source, straight_km, missing[]}]}` **เร็วสุดก่อน** ไม่เกิน 6 ทีม · ไม่รวมทีมที่อยู่ในเคสแล้ว · `missing` = อุปกรณ์ที่ทีมนั้นไม่มี (แสดงเตือน ไม่ตัดทิ้ง) | 404, 409 `NO_LOCATION` |
- `distance_source`: `road` = ตามถนนจาก Longdo · `straight` = เส้นตรง (Longdo ล่ม/ช้าเกิน 4 วิ/ไม่มี key) → หน้าจอต้องเขียนว่า "เส้นตรง" และไม่มีเวลา
- เลือกทีมจาก 6 ทีมที่ใกล้สุดแบบเส้นตรงแล้วค่อยหาเส้นทาง (ประหยัด quota) · cache 10 นาที
- `POST /api/cases/:id/backup` แบบใหม่: `suggested_teams` เรียงตาม**เวลาเดินทางตามถนน**ไปจุดนัดพบ (มี `duration_min`, `distance_source`) และมี `ranked_by: road_time | straight_line`
- ระยะที่ใช้ตรวจเคสซ้ำ (100 ม.) และรัศมีกล้องยังเป็นเส้นตรงตามเดิม เพราะวัดว่า "อยู่ใกล้กันไหม" ไม่ใช่การเดินทาง
- ⚠️ เส้นทางไม่รู้ว่าถนนไหนน้ำท่วม (เว้นแต่ Longdo รู้) · เส้นบนแผนที่ให้หนุนวาดด้วย Longdo Map JS (`map.Route`) ฝั่ง browser

**ศูนย์สั่งการ กอ.ปภ** (`.kiro/specs/command-center`, migration `20261119040000` + `050000` + `060000`) — สัญญา API ทั้งหมดอยู่ใน **`FRONTEND_GUIDE.md` หัวข้อ 8c** (แผนที่ศูนย์, มอบงาน → รับงาน, "เหลือ x/y", GPS, ปิดเคส + ปลายทาง, รายงานสรุป, `GET /api/track/:token`, `GET /api/mission/:token`)
- บทบาท `dispatcher` · สร้างบัญชี: `npm run make-dispatcher` · env ใหม่ (ไม่บังคับ): `TRACK_BASE_URL`, `MISSION_BASE_URL`
- `/accept` เดิม = รับเคสเอง (ข้อยกเว้น R3.6) รับ body `{people?, equipment?}` ได้ · `/close` เดิมยังใช้ได้

**LINE แชท** (`.kiro/specs/line-chat-intake`, migration `20261119020000`) — `x-intake-key` เท่านั้น (บริการ LINE ของฟิล์ม)
| Method | Path | Body | สำเร็จ | Error |
|---|---|---|---|---|
| GET | /api/line/latest-case/:line_user_id | LINE service (`x-intake-key`) · ปุ่ม rich menu "ติดตามความช่วยเหลือ" (Donnie เขียนแทนอั้ม 20 พ.ย.) | – | 200 `{code, status, hazard_type, created_at, closed_at, closed, track_url}` เคสล่าสุดของ LINE user นี้ (ไม่รวมเคสที่ถูกรวมเข้าเคสอื่น) · `track_url` = `TRACK_BASE_URL` + token (null ถ้าไม่ได้ตั้ง env) · **ไม่มี** ข้อความ เบอร์ ที่อยู่ พิกัด · เคสที่ปิดแล้วเกิน 7 วัน = 404 (ตรงกับอายุลิงก์ติดตาม) | 401, 400, 404 `NOT_FOUND` |
| GET | /api/line/drafts/:line_user_id | – | 200 `Draft` (แก้ล่าสุดไม่เกิน 24 ชม.) | 404 |
| PUT | /api/line/drafts/:line_user_id | `{texts[] ≤20 ข้อ ≤1000 ตัว, lat?, lng?, address?, reporter_type?, pending_text?, last_case_id?, last_case_at?}` (แทนทั้งร่าง, ช่องที่ไม่ส่ง = ล้าง) | 200 `Draft` (ตั้ง `updated_at`) · ลบร่างเก่ากว่า 24 ชม. ทุกครั้ง | 400 |
| DELETE | /api/line/drafts/:line_user_id | – | 204 | – |
| POST | /api/cases/:id/followups | `{line_user_id, text?, reporter_type?}` (ต้องมีอย่างน้อย 1) | 200 `Case` · ข้อความต่อท้าย `raw_message` แบบ `[เพิ่มเติม HH:MM] …` · classify ใหม่ urgency ขึ้นได้ ไม่ลง · ไม่เปลี่ยนสถานะ/ทีม/ตำแหน่ง | 403 `NOT_REPORTER`, 409 (เคสปิดแล้ว), 404 |
- ร่างหมดอายุ 30 นาทีหลังข้อความล่าสุดเป็นกติกาฝั่งบอท (ดู `updated_at`) · backend เก็บไว้ 24 ชม. เพื่อให้ `last_case_id` ใช้ได้
- ลูกทีมที่ถูกปิด (`active=false`): API ตอบ 403 `MEMBER_INACTIVE`, อ่าน Supabase ตรงไม่ได้ (`is_staff()`), บัญชี auth ถูก ban · ประวัติเก็บไว้ ไม่ลบ
- รหัสลูกทีม เช่น `CM-A-03` (ภูมิภาค-ตัวอักษรทีม-ลำดับ) · ทีมในโซน `กทม…` ขึ้นต้น `BK-`

Error ทุกตัวเป็น `{ "error": "...", "code": "..." }`

## SOS beacon sync (store-carry-forward)
เครื่อง relay เก็บแพ็กเก็ต BLE ของผู้ประสบภัยไว้ตอนออฟไลน์ แล้วส่งขึ้นมาตอนมีเน็ต
ส่งซ้ำได้ แพ็กเก็ตเดียวกัน (`user_id` + `timestamp`) จากหลาย relay จะถูกเก็บครั้งเดียว

**Payload 18 bytes, big-endian** (BLE manufacturer data, company ID `0xFFFF`) — แอป Flutter ต้องใช้ตามนี้เป๊ะ
ตัวจริงและเทสต์: `src/beacons/beacon-codec.ts`, `test/beacon-codec.test.mts`

| byte | field |
|---|---|
| 0 | version (4 bit บน = 1) · reserved 2 bit · status (2 bit ล่าง: 1 ปลอดภัย, 2 บาดเจ็บ, 3 ติดใต้ซาก) |
| 1 | battery 0–100 |
| 2–5 | user_id uint32 (4 bytes แรกของ hash) |
| 6–9 | latitude × 1e7, int32 |
| 10–13 | longitude × 1e7, int32 |
| 14–17 | timestamp uint32 Unix วินาที |

ตัวอย่าง: user `00000001`, lat 1, lng −1, status 2, battery 100, ts 1 → `12640000000100989680ff67698000000001`

**Request**
```json
{ "relay_id": "install-3f9a2c1d", "reports": [ { "payload": "<36 hex>", "seen_at": "2026-11-16T03:00:00Z", "rssi": -80 } ] }
```
**Response** `{ "accepted", "duplicates", "cases_created", "cases_updated", "rejected": [{ "index", "reason" }] }`

**กฎ**
- ไม่รับ timestamp ที่ล้ำอนาคตเกิน 10 นาที หรือเก่ากว่า 14 วัน แพ็กเก็ตที่เสียจะถูกข้ามทีละตัว ไม่ทำให้ทั้งชุดล้ม
- status 2/3 → เปิดเคส `pending` ให้ 1 เคสต่อ beacon user (urgency 4/5, credibility `needs_review`)
  ถ้ามีเคสเปิดอยู่แล้ว อัปเดตพิกัด/แบต/สถานะล่าสุดลงเคสเดิม
- status 1 → เก็บไว้และอัปเดตพิกัดในเคสที่เปิดอยู่ แต่ไม่ปิดเคสเอง (คนยืนยัน)
- `x-relay-key` ฝังอยู่ในแอป จึงไม่ใช่ความลับ ใครก็ยิงเคสปลอมได้ เคสจาก beacon จึงต้องให้คนตรวจก่อน
- `user_id` 4 bytes ชนกันได้เมื่อมีผู้ใช้หลายหมื่นคน (birthday ~50% ที่ ~77,000 คน) พอสำหรับต้นแบบ

## ตาม submission (M4 · M7 · M12) — migration `20261117000000` + `20261117010000`
- **M12 Hazard Profile:** ตาราง `hazard_profiles` (น้ำท่วม, แผ่นดินไหว) ค่ามาจาก `data/hazard_profiles.json` เพิ่มภัย = เพิ่ม 1 แถว
- **M7 ประกาศภัยรายพื้นที่:** `hazard_zones` (จุดกลาง + รัศมี) · ถ้าข้อความไม่บอกประเภทภัย (`other`) ใช้ภัยของโซนที่เคสอยู่
- **M4 เสนอรวมเคสซ้ำ:** ทุกเคสใหม่ → `suggest_duplicates()` ภัยเดียวกัน ยังไม่ปิด อยู่ในช่วงเวลาของภัย (น้ำท่วม 2 ชม.)
  และ (ใกล้ไม่เกินรัศมีของภัย น้ำท่วม 100 ม. **หรือ** ผู้แจ้ง LINE/เบอร์เดียวกัน) → `merge_suggestions` พร้อมเหตุผล
  · leader กดยืนยัน → เคสใหม่กว่า `merged_into` เคสเก่า **ไม่ลบอะไร** หายจากคิวหลัก รับเคสไม่ได้ · `unmerge` คืนได้ทุกเมื่อ
  · รวมได้เฉพาะเมื่อเคสที่ถูกรวมยังไม่มีทีมรับ ทุกการรวม/ปฏิเสธ/ยกเลิก ลง `audit_log`
- **Layer 2 คิว "รอตรวจสอบ":** `screen_case()` ติดป้ายเมื่อ ไม่มีตำแหน่งและไม่มีช่องทางติดต่อ หรือผู้แจ้งคนเดียวส่ง ≥3 เคสใน 1 ชม.
  ห่างกันเกิน 2 กม. → `screening_status='pending'`, `credibility='needs_review'` · **ยังอยู่ในคิวหลักและบนแผนที่** · leader กด clear
- ระยะทางเป็นเส้นตรง (haversine ใน SQL) ยังไม่ใช้ PostGIS
- **ยังไม่ทำ (รอทีมตัดสิน):** คิวเรียงด้วยคะแนน 0–100 · เช็กอุปกรณ์ตอนรับเคส · ซ่อนพิกัดจริงจากทีมที่ไม่ได้รับเคส

## ออกแบบ
- กฎทั้งหมด (leader เท่านั้น, กันรับซ้ำ, หน่วยต้องอยู่ในเคส) อยู่ใน SQL function แต่ละ action ทำใน transaction เดียว
  `accept` ใช้ `UPDATE ... WHERE status='pending'` ถ้าสองคนกดพร้อมกันจะได้ lead แค่หน่วยเดียว
- function รับ member id เป็น parameter จึง revoke สิทธิ์จาก `anon`/`authenticated` มีแค่ service role (backend) ที่เรียกได้
- `classify()`: ถ้าตั้ง `CLASSIFY_URL` จะเรียก service ของดอนนี่ (timeout 8 วิ) ถ้าล้มหรือไม่ได้ตั้ง ใช้ keyword fallback
- `notifyVictim()`: ยังเป็น stub (log) รอโค้ด LINE ของฟิล์ม
- Realtime เปิดบน `cases`, `case_units`, `case_updates`

## Deploy (Vercel) — ทีมตัดสิน 17 พ.ย.: ใช้ Vercel ที่เดียว ไม่ใช้ Render
ฟิล์มเป็นคนสร้าง (repo private + Vercel Hobby ของฟิล์ม)
1. Vercel → **Add New → Project** → repo `F1lmw8/phaima-chuayma` → โปรเจกต์ใหม่แยกจาก frontend (เช่น `phaima-api`)
2. **Root Directory = `backend`** → Framework: NestJS
3. Environment Variables (ติ๊ก Sensitive): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `INTAKE_API_KEY`, `RELAY_API_KEY`,
   `CORS_ORIGINS` (= URL dashboard เช่น `https://phaima-chuayma.vercel.app`) · `CLASSIFY_URL` ว่างไว้ได้
4. Production Branch: `main` (ถ้า Hobby ไม่ยอม deploy commit ของคนอื่น → ฟิล์ม merge PR เข้า main ก่อนแล้วค่อย deploy)
5. เช็ก `https://<ชื่อโปรเจกต์>.vercel.app/api/health` ต้องได้ `{"ok":true}`

## ข้อมูลทดสอบ / เดโม (`supabase/scripts/`)
ไม่ใช่ migration — รันด้วย `npx supabase db query --remote --file <ไฟล์>` (ถามยืนยันก่อนเขียน)
| ไฟล์ | ทำอะไร |
|---|---|
| `seed_demo.sql` | 5 หน่วยในเชียงใหม่ + ทีม 6 จำลองในกรุงเทพฯ (มีเรือ) · 5 เคส `[DEMO]` เชียงใหม่ + 2 เคส `[DEMO]` กรุงเทพฯ (เดโมกล้อง) · pending ทั้งหมด · รันซ้ำได้ (เพิ่มเฉพาะที่ยังไม่มี) |
| `refresh_demo_times.sql` | **คำสั่งเดียวก่อนเดโม:** เลื่อนเวลาเคส `[DEMO]` เป็น 5–40 นาทีที่แล้ว (ลำดับเดิม) ไม่ลบ ไม่เปลี่ยนสถานะ |
| `cleanup_demo.sql` | ลบเคส `[DEMO]` และสิ่งที่ทำกับเคสระหว่างเดโม เก็บหน่วยไว้ |
| `cleanup_e2e.sql` | ลบข้อมูลที่ `npm run e2e` สร้าง (เคส `[E2E`, relay `e2e-relay-*`) |

ก่อนเดโม (รันจากโฟลเดอร์ repo ต้องมี `npx`):
- แค่ให้เวลาดูสด: `npx supabase db query --remote --file supabase/scripts/refresh_demo_times.sql`
- เริ่มใหม่หมด (เคสถูกรับ/ปิดไปแล้ว): `cleanup_demo.sql` แล้ว `seed_demo.sql`

ฉากเดโม: leader-b (ทีม 4 ไม่มีเรือ) รับเคส "ติดอยู่บนหลังคา…" → ขอกำลังเสริม (เรือ) → leader-a (ทีม 3 มีเรือ) เข้าร่วม
ฉากกล้อง (กรุงเทพฯ): เปิดเคส "น้ำท่วมถนนสูง รถดับ…" (ถ.ประชาชื่น แยกประชานิเวศน์) หรือ "น้ำท่วมเข้าบ้านถึงเอว…" (ถ.พระราม 4 คลองเตย) → กล่องกล้องใกล้จุดเกิดเหตุ (กล้องใกล้สุด ~0.5 กม.) · ทีม 6 อยู่ดินแดง ห่าง 6–8 กม. (เส้นตรง)
