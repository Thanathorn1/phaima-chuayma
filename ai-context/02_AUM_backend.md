# อั้ม (นายธนธรณ์ คำต๋อ) — Backend · NestJS + Supabase schema / RLS / Auth / API / Realtime

> **AI ของอั้ม:** อ่าน `FLOW.md` แล้ว `00_PROJECT.md` ก่อน แล้วทำงานตาม "Next up" ทีละข้อ
> เสร็จแต่ละข้อ: ติ๊ก `[x]`, เขียน Log 1 บรรทัด, ย้าย Next up, commit
> ห้ามแก้ไฟล์นอก "ไฟล์ที่ดูแล" — ถ้าจำเป็น ให้เขียนใน Blockers board ของ `00_PROJECT.md`

> **อัปเดต 20 พ.ย. เช้า (ฟิล์ม):** `phaima-api` deploy ใหม่จาก `d12efb4` แล้ว (`dpl_5nyAyk1hKnbGnnPSo6uBmSH3HhMR`) · ตั้ง `TRACK_BASE_URL=https://phaima-line.vercel.app/track/?t=` และ `MISSION_BASE_URL=https://phaima-line.vercel.app/mission/?t=` · `CORS_ORIGINS` เพิ่ม `https://phaima-line.vercel.app` (ของเดิมยังอยู่ครบ)
> หน้าที่เรียก API ใหม่แล้ว: `/command` ของฟิล์ม (overview, teams-eta, dispatch, dispatches/:id/cancel, command/teams) และ `/join` (`POST /api/join`) บน `feat/film-command-center` · ถ้า shape ไม่ตรง บอกฟิล์ม (ดู `lib/command.ts`)
> ขอ: รัน e2e กับ production · (ถ้าทัน) API หาเคสล่าสุดของ LINE user สำหรับปุ่มริชเมนู "ติดตามความช่วยเหลือ"

> **ขอเพิ่ม 20 พ.ย. 11:00 (ฟิล์ม):** ให้บัญชี `dispatcher` ยืนยัน/ปฏิเสธเคสซ้ำได้ (`confirm_merge`, `reject_merge`, `unmerge_case` ตอนนี้ `_leader`) · migration ใหม่ ห้ามแก้ของเดิม · และระวัง: `teams.registered_by → members` ทำให้ embed `members`↔`teams` กำกวม (PGRST201) ทุก query ต้องระบุชื่อ FK

## สถานะตอนนี้
- **Current:** Phase 1–3 + beacon sync เสร็จ · migration 2 ไฟล์รันบน Supabase แล้ว · e2e ผ่าน 27/27 บน DB จริง
- **Next up:** backend ขึ้น Vercel แล้ว → **https://phaima-api.vercel.app** (`/api/health` = `{"ok":true}`)
  · **e2e บน Vercel ผ่าน 27/27** (17 พ.ย., หลังได้ key intake/relay ของ Vercel) รวมสร้างเคส LINE + beacon sync
    วิธีรันซ้ำ: `set E2E_API=https://phaima-api.vercel.app/api` แล้ว `npm run e2e` (รหัส user ทดสอบใส่ env `E2E_PW_LEADER_A/B`, `E2E_PW_MEMBER_A` หรือพิมพ์ตอนถาม) · เสร็จแล้วรัน `supabase/scripts/cleanup_e2e.sql`
  · รอทีมตัดสิน 3 ข้อขัดแย้ง · แก้ schema ใช้ `npx supabase db push --remote` ห้ามวาง SQL ตรง
- **Blocked by:** 3 ข้อขัดแย้งกับ `AGENTS.md` รอทีมตัดสิน (ห้ามเปลี่ยน API contract ระหว่างนี้)
- **Branch:** `feat/aum-nestjs-backend`

## ไฟล์ที่ดูแล
- `supabase/migrations/*`
- `backend/**` (NestJS: `src/cases`, `src/auth`, `src/supabase`, `src/types.ts`)
- ~~`lib/supabase/*`, `lib/types.ts`, `app/api/cases/**`, `middleware.ts`~~ → ย้ายไป `backend/` แล้ว

## Dependencies (รอจากคนอื่น)
- ฟิล์ม: `notifyVictim()` (ตอนนี้ stub ใน `backend/src/integrations/notify.service.ts`) · webhook ส่ง `x-intake-key`
- ดอนนี่: classify service → ตั้ง `CLASSIFY_URL` (ตอนนี้ใช้ keyword fallback) · `seed.sql`
- หนุน: เรียก API ที่ `http://<backend>/api/...` พร้อม `Authorization: Bearer <supabase access_token>`

## สิ่งที่ส่งให้คนอื่น (ต้องเสร็จตามเวลา)
- **ภายใน ~2 ชม.:** schema + `backend/src/types.ts` → หนุนกับดอนนี่ใช้ได้
- **ก่อน 16:00:** `POST/GET /api/cases`, `accept` → ฟิล์ม/หนุนต่อได้
- Auth: login email/password (Supabase Auth) + `AuthGuard` / `@CurrentMember()` (แทน `getCurrentMember()`)

## Tasks
### Phase 1 — ถึง 18:00
- [x] migration: ทุกตาราง + enum (status, role, hazard) + `UNIQUE(case_id, team_id)`
- [x] types (Case, Team, Member, CaseUnit, Assignment, Update) → `backend/src/types.ts` — แจ้งกลุ่มเมื่อเสร็จ
- [x] Supabase Auth + `members.auth_user_id`; `AuthGuard` + `@CurrentMember()`
- [x] RLS: staff อ่านได้; insert/update ผ่าน backend (service role) + SQL function เช็ก leader
- [x] `POST /api/cases` (เรียก classify, fallback keyword)
- [x] `GET /api/cases?status=` (join case_units + teams)
- [x] `POST /api/cases/{id}/accept`: SQL `accept_case` (leader → `UPDATE ... WHERE status='pending'` → case_units lead) → `notifyVictim`
- [x] เปิด Realtime บนตาราง `cases`, `case_units`, `case_updates`

### Phase 2 — ถึง 00:00
- [x] `backup` (lead leader เท่านั้น, set needs_backup + note, status → in_progress)
- [x] `join` (leader หน่วยอื่น, needs_backup=true, insert support; ซ้ำ → 409) → notify
- [x] `assign` (member ต้องอยู่หน่วยในเคส)
- [x] `updates` + `close`

### SOS beacon sync (ส่วน backend ของสเปก Offline SOS Beacon)
- [x] payload codec 18 bytes (`backend/src/beacons/beacon-codec.ts`) + เทสต์ 8 ตัว (`npm test`)
- [x] migration `20261116000000_beacons.sql`: `beacon_reports`, ช่องทาง `ble`, `ingest_beacon_reports()` (ตัดซ้ำ, 1 เคสเปิดต่อ beacon user)
- [x] `POST /api/beacons/sync` (`x-relay-key`) · smoke test ผ่าน
- [x] ทดสอบกับ DB จริง: sync ซ้ำ 2 relay → เก็บครั้งเดียว, status 3 → เคสใหม่ 1 เคส
- แอป Flutter (advertise/scan/foreground service/dead man's switch) ไม่ใช่งานของ 02 — ต้องใช้ layout payload ใน `backend/README.md`

### Phase 3 (ต้องมี DB จริง)
- [x] ทดสอบ race: 2 leader กดรับพร้อมกัน → ได้ 1 เคส 1 lead
- [x] ทดสอบด้วย member token → accept ต้องโดน 403
- รันซ้ำได้: `npm run e2e` (ต้องเปิด backend + มี user ทดสอบ 3 คน) — ผ่าน 27/27 บน DB จริง

> ✅ **19 พ.ย. 00:05:** `LONGDO_API_KEY` ใส่ใน Vercel `phaima-api` แล้ว (Production + Preview) · เริ่มข้อ 2 (ที่อยู่จากพิกัด) ได้ · ถ้ารัน local ขอค่าจากฟิล์มตัวต่อตัว

## 🚨 ด่วนที่สุด (ฟิล์ม 19 พ.ย. 11:30): migration ใหม่ยังไม่ขึ้น Supabase — ทำข้อนี้ก่อนทุกอย่าง
ฟิล์มตรวจงาน 5 commits ของอั้มแล้ว ผ่านหมด (build ✅ test 22/22 ✅) แต่ใน Supabase ยังมีแค่ migration 6 ตัวเดิม
**ยังไม่มี** `20261119000000_leader_tools_team` และ `20261119010000_leader_tools_backup` → ถ้า deploy ตอนนี้ หน้าทีม / เพิ่มลูกทีม / `/api/join` / ขอกำลังเสริม จะพัง
- [ ] `supabase db push --remote` แล้วเช็ก `supabase migration list --remote` ให้ครบ 8 ตัว
- [ ] รัน `npm run e2e` กับ Supabase จริง
- [ ] บอกฟิล์ม → ฟิล์ม deploy `phaima-api`
**ลำดับงานหลังจากนี้:** (1) ข้อนี้ → (2) 💬 LINE แบบพิมพ์ในแชท (`line_drafts`, `followups`) → (3) 📷 กล้องจากรายการ iTIC → (4) เก็บ `reason` ลง `score_explanation`

## ⛔ Vercel โควตาหมด (ฟิล์ม 19 พ.ย. เย็น) — AI ของอั้มอ่านก่อน push
- **ห้าม deploy เพื่อลอง** · ทดสอบในเครื่อง: `cd backend` → `npm run dev` (port 3001, ใช้ `backend/.env`) → `npm test` + `npm run build` ผ่านก่อนทุกครั้ง · e2e ชี้เครื่องตัวเอง (ไม่ตั้ง `E2E_API`)
- dashboard ในเครื่องเรียก `http://localhost:3001/api` (CORS เปิด `http://localhost:3000` อยู่แล้ว)
- **รวมงานหลายชิ้นแล้ว push ทีเดียว** · ทุก push ที่แก้ `backend/` = 1 build ของ `phaima-api` ถ้า auto-deploy ยังเปิด
- เรื่อง "phaima-api ยัง build อยู่" (ฟิล์มให้อั้มเช็ก) — อั้มเห็น Vercel ของฟิล์มไม่ได้ เช็กได้จาก repo:
  1. commit `08179f6` เป็น commit ว่าง (ไม่มีไฟล์) → การข้าม build ตั้งไว้ใน Vercel dashboard ไม่ได้อยู่ใน repo
  2. **build ของ phaima-api มาจาก push ของอั้มเองด้วย:** 19 พ.ย. อั้ม push 9 commit ที่แก้ `backend/` จริง (`37e834d` … `661d618`) → Ignored Build Step ต้องสั่ง build ทุกครั้ง (ไม่ใช่บั๊ก) · commit ของฟิล์มวันนี้ไม่แตะ `backend/`
  3. Vercel Hobby ไม่ build commit ที่คนอื่นเขียน (author = Thanathorn1) → ขึ้น **Blocked/Error** ทุก push ของอั้ม · ยังไม่รู้ว่านับโควตาไหม
  4. คำสั่งแบบ `git diff --quiet HEAD^ HEAD -- .` คืน exit ≠ 0 เมื่อ `HEAD^` ไม่มี (push แรกของ branch / clone ตื้น) → Vercel ถือว่า "ต้อง build"
  5. build ที่ Error จริงเพราะโค้ด: `b10a18c` (TS2352, แก้ใน `c206369`) และช่วงเปลี่ยนเป็น ESM
  - **เสนอ:** ปิด auto-deploy ของ `phaima-api` จาก git แล้ว deploy ด้วย `vercel --prod` ตอนรวมงานแล้ว (เหมือน `phaima-line`) — ฟิล์มทำ (บัญชีฟิล์ม)
  - **จากภาพหน้า Deployments ของฟิล์ม (19 พ.ย. 19:25):** auto-deploy **ยังไม่ปิดจริง** — ทุก push ของทุกคน (รวม commit ที่แก้แค่ `line/` หรือ `ai-context/`) สร้าง deployment ให้ **ทั้ง 2 โปรเจกต์** · `phaima-api` = **Error 1s ทุกอัน** (เร็วเกินกว่าจะ build จริง → คำสั่ง Ignored Build Step น่าจะพังเอง แทนที่จะขึ้น Canceled) · `phaima-chuayma` = **Blocked** ทุก commit ของอั้ม (Hobby ไม่ build commit คนอื่น) · ทั้งหมดนับโควตา
  - อั้มเพิ่ม `backend/vercel.json` = `git.deploymentEnabled: false` (Root Directory ของ phaima-api คือ `backend`) → commit ที่มีไฟล์นี้จะไม่สร้าง deployment ของ phaima-api จาก git อีก · `vercel --prod` ยังใช้ได้ · มีผลกับ branch ที่มีไฟล์นี้ (branch อั้ม และ `main` หลัง merge)
  - **ฟิล์มต้องทำเองในบัญชี:** เปิด deployment ที่ Error 1s อันหนึ่ง → Build Logs ดูข้อความ · ทาง Settings → Git → Disconnect ทั้ง 2 โปรเจกต์ จะหยุดได้ทุก branch ทันที

## 🏛️ ศูนย์สั่งการ กอ.ปภ (spec ของฟิล์ม `.kiro/specs/command-center`) — งานอั้มตาม `00_PROJECT.md` 19 พ.ย.
สัญญา API: **`backend/FRONTEND_GUIDE.md` หัวข้อ 8c** · migration `20261119040000` + `050000` + `060000` **db push แล้ว** (เช็กใน DB แล้ว) · โค้ด API รอฟิล์ม deploy
- [x] 1) role `dispatcher` + RLS + `command_centers` (seed 1 แถว "ศูนย์บัญชาการเหตุการณ์ จังหวัดเชียงใหม่ (นำร่อง)" อบจ.เชียงใหม่) · `command_center_id` บน teams/members/cases · R0, R1
- [x] 2) `register_unit` (org_name, people_total, `team_equipment` + จำนวน, หมุดฐาน, หัวหน้า + join code) · R2
- [x] 3) สถานะใหม่ `dispatched / on_scene / transporting / problem` + `dispatch` + รับงานพร้อมคน/อุปกรณ์ (เกินที่เหลือ → 409 `NOT_ENOUGH_LEFT`) + `respond_by` 3 นาที (`overview.overdue_offers`) + ปฏิเสธต้องมีเหตุผล + รับเองได้เฉพาะเคสที่ยังไม่ถูกมอบ (409 `ALREADY_DISPATCHED`) · R3
- [x] 4) "เหลือ 6/8 คน · เรือ 2/3" (`capacity.label`, คำนวณ) ใน overview, teams-eta, ผลรับงาน · `PATCH /api/teams/:id/counts` +/− พร้อมเหตุผล ลดต่ำกว่าที่ออกไปไม่ได้ · R6a
- [x] 5) GPS: `POST /api/dispatches/:id/location` · ตำแหน่งล่าสุดบน `case_dispatches` (Realtime) · ร่องรอยทุก 30 วิ ลบหลัง 30 วัน · R4
- [x] 6) `GET /api/track/{token}` + `GET /api/mission/{token}` ไม่ต้องล็อกอิน อ่านอย่างเดียว จำกัด 60/นาที/IP · mission token เก็บแบบ hash ทำใหม่ได้ · R3.8, R10
- [x] 7) ปิดเคส outcome (+ `false_report`) / ปลายทางจากรายชื่อศูนย์หรือชื่อ + หมุด / people_helped · ปลายทาง (R6b) เปิด/เต็ม/ปิด · R6
- [x] ถ้ามีเวลา: รายงานสรุป `GET /api/reports/summary` + CSV + ข้อความลงกลุ่ม LINE · R7a
- ต่างจาก "Data (Aum)" ใน spec (ผลเหมือนกัน): ตาราง `case_dispatches` = deployments · equipment เป็น `[{item, qty}]` · dispatcher ผูกกับแถว `teams` ชนิด `command` ของศูนย์ (เพราะ `members.team_id` บังคับ) · ร่องรอย GPS ชื่อ `team_positions`
- ⚠️ **ยังไม่ได้รัน e2e** (เพิ่ม 25 ข้อ สร้าง dispatcher + หน่วยทดสอบของตัวเอง ไม่แตะตัวเลขหน่วยจริง) · รหัสเคสจาก Longdo ยังไม่ได้ลองกับ key จริง
- ⚠️ mission link ส่งเบอร์ผู้แจ้งให้คนที่มีลิงก์ (ตาม R3.8 ปุ่มโทร) · ลิงก์ตายเมื่อจบงาน · ถ้าลิงก์หลุด หัวหน้ากดทำใหม่ได้
- ยังไม่ทำ (หลัง 22 พ.ย. ตาม spec): รูปฐาน, scene report, แชทในเคส, ขอบเขตพื้นที่ศูนย์ (นอกพื้นที่), แจ้งหัวหน้าทาง LINE ตอนถูกมอบ

## 🛣️ อั้ม (19 พ.ย.): ระยะทางตามถนนจริง + ทีมที่ไปถึงเร็วสุด (รอ deploy)
- `GET /api/cases/{id}/teams-eta` (ใหม่) + `suggested_teams` ของขอกำลังเสริมเรียงตามเวลาเดินทางตามถนน · Longdo Route `mode=t` · ล่ม → เส้นตรง (`distance_source: 'straight'`) ไม่ล้ม · รายละเอียด `backend/README.md`
- ⚠️ **ยังไม่ได้ลองกับ key จริง** (ในเครื่องไม่มี `LONGDO_API_KEY` · ไม่มี key Longdo ตอบ `throw 'Route Service API Key Error'`) · อ่านคำตอบตามรูปแบบที่คาด (`distance` เมตร, `interval` วินาที) ถ้ารูปแบบจริงต่าง ทุกทีมจะได้ `straight` → **ฟิล์ม: หลัง deploy เปิด `/api/cases/{id}/teams-eta` ดูว่าได้ `road` ไหม** · key นักศึกษาต้องใช้ Route ได้ด้วย
- หนุน: เปลี่ยนเส้นตรงบนแผนที่เป็นเส้นทางด้วย `map.Route` ของ Longdo Map JS · แสดง "ประมาณ X นาที (Y กม. ตามถนน)" หรือ "Y กม. (เส้นตรง)"

## 📷 จากฟิล์ม (19 พ.ย.): R4 กล้อง — ใช้ "รายการกล้อง" ของ iTIC แทนภาพ (ตัดสินแล้ว)
ฟิล์มทดสอบแล้ว: ภาพกล้อง iTIC (`jpeg2.php`/`mjpeg2.php?camid=`) ตอบ **401 ต้องล็อกอิน** ทุกตัว และในฟีด 128/143 ตัวลิงก์ภาพถูกปิดเป็น `X.X.X.X:YYYY` → **ไม่ดึงภาพ** · ใช้แค่รายการกล้องที่ iTIC เปิดไว้ในหน้า ITIC Traffic Data Feeds (`traffic.longdo.com/feed/`)
> **อั้ม 19 พ.ย. เสร็จ (รอ deploy):** ทำตามทั้ง 3 ข้อด้านล่าง · ลองกับฟีดจริง: เคส [DEMO] กทม. ได้กล้องใกล้สุด 0.3 / 0.4 กม. เชียงใหม่ `[]` · `view_url` = `https://map.longdo.com/?lat=…&long=…&zoom=17` (**ยังไม่ได้เปิดดูในเบราว์เซอร์ว่าเปิดตรงจุดไหม** ถ้าไม่ตรง ตั้ง env `CAMERA_VIEW_URL` ได้ไม่ต้องแก้โค้ด) · ฟีดมี `lastupdate` เป็นปี 2030 ในบางตัว → ส่ง `updated_at: null` แทน · เลิกใช้ `LONGDO_CAMERA_URL` แล้ว
- [x] ตั้ง source ของ `GET /api/cases/{id}/cameras` = `https://camera.longdo.com/feed/?command=json` (ไม่ต้องใช้ key · cache 10 นาทีเหมือนเดิม)
  - ฟีดเป็น array 143 ตัว: `camid`, `title` (เช่น "(กรุงเทพมหานคร) เชิงสะพานตากสิน …"), `latitude`, `longitude` (เป็น string), `sponsertext`/`organization`, `lastupdate`
  - คืน 3–5 ตัวที่ใกล้สุดในรัศมี: `{id: camid, name: title, owner: sponsertext, lat, lng, distance_km, image_url: null, video_url: null, view_url}` · `view_url` = ลิงก์ไปแผนที่ Longdo Traffic ตรงพิกัดกล้อง (ให้คนกดไปดูภาพบนเว็บเขา) · **ห้ามใส่ `imgurl`/`vdourl`/`link` จากฟีด** (ถูกปิด/ต้องล็อกอิน)
  - ใส่ที่มา `source: "iTIC Foundation (ข้อมูลรายการกล้อง)"` ในผลลัพธ์
- [x] (ย้ายหมุดเคส [DEMO] กทม. ไป ถ.ประชาชื่น แยกประชานิเวศน์ 13.8380,100.5435 และ ถ.พระราม 4 คลองเตย 13.7200,100.5560 · ยังไม่ได้ seed ลง DB) เชียงใหม่ **ไม่มีกล้องในฟีดเลย** (กรุงเทพฯ 23 ตัว) → `[]` สำหรับเคสเชียงใหม่เป็นเรื่องปกติ · เดโมกล้องใช้เคส [DEMO] กรุงเทพฯ ที่อั้มทำไว้ (เลือกพิกัดให้ใกล้กล้องในฟีด ≤ 2 กม.)
- [x] (unit test 4 ข้อ + e2e) เทสต์: แปลงฟีด, เรียงระยะ, ฟีดล่ม → 503 `CAMERAS_UNAVAILABLE` (หน้าเคสซ่อนกล่อง ไม่ล้ม)

## 💬 จากฟิล์ม (19 พ.ย.): LINE แบบพิมพ์ในแชทแล้วเป็นเคส — ต้องการ backend จากอั้ม
spec: `.kiro/specs/line-chat-intake/requirements.md` บน `main` (อ่านหัวข้อ API + Table)
ฟิล์มทดสอบแล้วว่าผู้ใช้หลายคนไม่อนุญาตตำแหน่งในเบราว์เซอร์ แต่ "ส่งตำแหน่ง" ใน LINE ใช้ได้ → บอทจะรวมข้อความ + ตำแหน่งของคนเดียวกันเป็นเคสเดียว ฟิล์มทำฝั่งบอทเสร็จแล้ว (ปิดไว้ด้วย env `CHAT_INTAKE` จนกว่า API อั้มจะพร้อม)
> **อั้ม 19 พ.ย. เสร็จ (รอ deploy):** migration `20261119020000_line_chat_intake.sql` **db push แล้ว** · `src/line/` · API ตาม spec รายละเอียดใน `backend/README.md` หัวข้อ "LINE แชท" · PUT แทนทั้งร่าง (ช่องที่ไม่ส่ง = ล้าง) · GET ไม่คืนร่างที่เก่ากว่า 24 ชม. · 30 นาทีเป็นกติกาฝั่งบอท (ใช้ `updated_at`) · followup ต่อข้อความเป็น `[เพิ่มเติม HH:MM] …` · e2e ยังไม่ได้รัน · **ฟิล์ม: deploy แล้วเปิด `CHAT_INTAKE=on` ได้**
- [x] migration ตาราง `line_drafts` (RLS เปิด ไม่มี policy) + ลบแถวเก่ากว่า 24 ชม.
- [x] `GET/PUT/DELETE /api/line/drafts/{line_user_id}` (x-intake-key)
- [x] `POST /api/cases/{id}/followups` (x-intake-key): เช็กว่าเป็นผู้แจ้งคนเดิม, ต่อข้อความใน `raw_message` + `case_sources`, ตั้ง `reporter_type`, classify ใหม่แล้ว `urgency = max(เดิม, ใหม่)`, `audit_log` · ห้ามเปลี่ยนสถานะ/ทีม/ตำแหน่ง
- [x] ทำต่อจากงานด่วนเดิม (รับ `reporter_type/contact/address` ใน `POST /api/cases`) — ใช้ร่วมกัน
- [x] e2e: ร่าง → ส่งเป็นเคส → followup คนอื่น 403 → followup เคสปิดแล้ว 409 (เขียนแล้ว ยังไม่ได้รัน)
- เสร็จแล้วบอกฟิล์ม deploy `phaima-api` แล้วฟิล์มเปิด `CHAT_INTAKE=on`

## 🔁 จากฟิล์ม (19 พ.ย. 10:00)
- [x] **reseed เคส [DEMO] ใหม่ก่อนเดโมทุกครั้ง** — ตอนนี้ทุกเคสค้าง 22–23 ชม. ขึ้นแดง "เกินเป้า 30 นาที" หมด · ถ้าทำได้ ทำ script/SQL ที่ "เลื่อน created_at ของเคส [DEMO] ให้เป็น 5–40 นาทีก่อนตอนนี้" รันได้ในคำสั่งเดียว แล้วเขียนวิธีรันไว้ใน README
  → อั้ม 19 พ.ย.: `supabase/scripts/refresh_demo_times.sql` (ใหม่สุด 5 นาที เก่าสุด 40 นาที ลำดับเดิม ไม่ลบ ไม่เปลี่ยนสถานะ) · วิธีรันใน `backend/README.md` หัวข้อ "ข้อมูลทดสอบ / เดโม" · `npx supabase db query --remote --file supabase/scripts/refresh_demo_times.sql`
- [x] **(road-cameras) seed กรุงเทพฯ:** `seed_demo.sql` เพิ่ม "ทีม 6 กู้ภัยดินแดง (จำลอง กทม.)" (boat, stretcher) + 2 เคส `[DEMO]` น้ำท่วม: ถ.พหลโยธิน แยกเกษตร (13.8467, 100.5715) และซอยสุขุมวิท 77 อ่อนนุช (13.7055, 100.6013) · ทีม 6 ห่างทั้งสองเคส ~9 กม.
- [x] เพิ่ม `reason` ของ classify ลง `score_explanation` (classify ส่ง field `reason`, `method` แล้ว · deploy แล้ว)
  → อั้ม 19 พ.ย.: `score_explanation` = `reason` (+ summary แบบ debug ถ้ามี) + `[method]` เช่น `ติดเตียง +2; น้ำกำลังขึ้น +1 [rules]` · ไม่มีอะไรให้อธิบาย = null
- RLS ที่ดอนนี่ถาม: ฟิล์มเช็กแล้ว staff เห็นเคส done ทุกหน่วย ไม่ต้องแก้
- Realtime: ตาราง `cases`, `case_units`, `case_updates`, `merge_suggestions` อยู่ใน publication แล้ว (หนุนใช้ทำแจ้งเตือนเคสใหม่)

## 🗺️ จากฟิล์ม (19 พ.ย.): สรุปงานอั้มทั้งหมด (เรียงตามลำดับ)
**ตัดสินแล้ว:** แผนที่/ค้นหาที่อยู่ทั้งระบบใช้ **Longdo Map** (ฟิล์มมี key นักศึกษา จำกัดโดเมน phaima-*.vercel.app)
1. [x] **API รับข้อมูลผู้แจ้ง** (หัวข้อ "⚠️ จากฟิล์ม 18 พ.ย. 23:50" ด้านล่าง): `reporter_type`, `reporter_contact`, `address` ใน `CreateCaseDto` + ไม่เก็บ summary แบบ debug · **ด่วนสุด** LINE รอใช้อยู่
   → **อั้ม 19 พ.ย. เสร็จ (รอ deploy):** ทั้ง 3 ช่อง optional · `reporter_type` = `self`/`on_behalf` · `reporter_contact` ตัวเลข 9–10 หลัก (ตัดช่องว่าง/ขีดให้เอง `081-234-5678` ได้, ผิดรูป → 400) · `address` ≤ 300 · ส่ง `""` = ไม่ได้ส่ง · หัวเรื่อง: ถ้า classify ส่ง summary ที่มี `urgency`/`keyword`/`gemini` → ใช้บรรทัดแรกของข้อความ (≤ 80 ตัว) ข้อความ classify ไปอยู่ `score_explanation` · เบอร์/ที่อยู่ไม่ลง log หรือ audit_log · **ฟิล์ม: LINE ส่งเป็น field ได้เลย** (เลิกยัดเบอร์ในข้อความ)
2. [x] **เติมที่อยู่จากพิกัด (ถ้าเคสไม่มี `address`)**
   → **อั้ม 19 พ.ย. เสร็จ (รอ deploy):** `src/integrations/geocode.service.ts` เรียก `api.longdo.com/map/services/address` คู่กับ classify (ไม่เพิ่มเวลารอ) · timeout 3 วิ · ส่ง `Referer` (env `LONGDO_REFERER`, ค่าเริ่ม `https://phaima-api.vercel.app`) · Longdo ตอบ 200 แม้ key ผิด (`throw 'Geo Service API Key Error';`) → เช็กว่าเป็น JSON ที่มีชื่อสถานที่ · พลาด/ไม่มี key → `address = null` เคสสร้างต่อ · beacon: เติมที่อยู่หลัง sync (พลาดแค่ log) · ⚠️ ยังไม่ได้ลองกับ key จริง (ในเครื่องไม่มี key) → หลัง deploy ให้ดูเคสใหม่ว่ามี `address` ไหม · ฟิล์ม: เคสจาก LINE ไม่ต้องหาที่อยู่เองแล้ว ถ้าไม่ส่ง backend หาให้ — ใช้ Longdo หาที่อยู่จาก lat/lng (reverse geocoding ตามเอกสาร map.longdo.com/docs — เช็ก endpoint ให้แน่) ตอนสร้างเคส · env `LONGDO_API_KEY` (ฟิล์มใส่ใน Vercel `phaima-api` ให้) · ส่ง header `Referer: https://phaima-api.vercel.app` เพราะ key จำกัดโดเมน · **หาไม่ได้ก็สร้างเคสต่อ ห้ามล้ม** (timeout ~3 วิ) · ใช้กับเคสจาก beacon/web ด้วย
3. [x] งาน leader-tools (R2 เพิ่มลูกทีม + `/api/join`, R1 `/api/team`, R3 `backup_requests`)
   → อั้ม 19 พ.ย. โค้ดครบ build ผ่าน · **รอ: `npx supabase db push --remote` (2 migration) → e2e → ฟิล์ม deploy** · ดูหัวข้อ "งานใหม่ 18 พ.ย. (2)" ด้านล่าง
4. [x] R4 กล้อง/สภาพถนน: → **อั้ม 19 พ.ย. (รอ deploy):** `src/roads/` · `GET /api/cases/{id}/cameras` ตาม contract ใน spec + `GET /api/cases/{id}/road-events` (ใหม่) · cache 10 นาที, timeout 5 วิ, พลาด → 503 · ไม่มี migration
   - **สภาพถนนใช้ได้แล้ว:** feed สาธารณะ `event.longdo.com/feed/json` ไม่ต้องใช้ key · ลองกับ feed จริง: เคสแยกเกษตร 3 เหตุการณ์, อ่อนนุช 8, เชียงใหม่ 0 (ทั้งประเทศมี ~23 เหตุการณ์ตอนนี้)
   - **กล้องยังไม่มีแหล่ง:** หา endpoint รายการกล้องของ Longdo ที่มีเอกสารไม่เจอ (ที่เห็นมีแค่ชั้นกล้องใน Longdo Map JS `longdo.Overlays.cameras` ซึ่งเป็นฝั่ง browser) และ spec ห้ามแกะ API ภายใน → **ฟิล์ม: ถาม Longdo ว่า key นักศึกษาใช้ endpoint รายการกล้องอะไรได้ แล้วใส่ใน Vercel env `LONGDO_CAMERA_URL`** (ใส่ `{lat}` `{lng}` `{radius_km}` `{key}` ได้) ไม่ต้องแก้โค้ด · ระหว่างนี้ตอบ 503 → หนุนซ่อนกล่องกล้อง แสดงแค่สภาพถนน
   - ⚠️ ฟิล์ม: ยังไม่ได้อ่านเงื่อนไขการใช้ feed ของ Longdo (spec บอกให้เช็กก่อนเดโม) · หน้าจอต้องแสดงที่มา "Longdo Traffic" + ลิงก์
   - (เดิม) ใช้ Longdo เป็นแหล่งแรก (ชั้นข้อมูลกล้อง/เหตุการณ์จราจร — ฟิล์มกำลังเช็กว่า key นักศึกษาใช้ได้ไหม) · ทำหลังข้อ 1–3
- ทำเสร็จแต่ละข้อ บอกฟิล์ม deploy (`phaima-api`)

## ⚠️ จากฟิล์ม (18 พ.ย. 23:50): เคสจริงจาก LINE เข้าแล้ว (เคส 938465C7) — ต้องแก้ 2 อย่าง
ฟิล์มทดสอบ LINE → ฟอร์ม → `POST /api/cases` ผ่าน แต่หน้าเคสใน dashboard ขึ้นแบบนี้:
1. **หัวเรื่องเคสเป็นข้อความ debug** `น้ำท่วม · urgency 4 (ภัย: …; กลุ่มเปราะบาง: child, elderly, bedridden) · keyword` เพราะ `create()` เก็บ `summary` จาก classify ตรง ๆ
   - [x] ถ้า `summary` จาก classify มีคำว่า `urgency` / `keyword` / `gemini` (เป็นข้อความอธิบายสำหรับ dev) → **อย่าเก็บเป็น `summary`** ให้ใช้บรรทัดแรกของ `raw_message` (ตัดที่ ~80 ตัว) แทน · เก็บข้อความ classify ไว้ใน `score_explanation` ได้ · (ดอนนี่จะเปลี่ยน summary เป็นภาษาไทยอ่านง่ายด้วย)
2. **ผู้แจ้ง "–" และปุ่ม "ไม่มีเบอร์"** ทั้งที่ผู้แจ้งใส่เบอร์ เพราะ `CreateCaseDto` ไม่มีช่อง → ตอนนี้ฟิล์มยัดเบอร์ไว้ในข้อความ
   - [x] เพิ่มใน `CreateCaseDto` (optional ทั้งหมด): `reporter_type: 'self' | 'on_behalf'`, `reporter_contact: string` (ตัวเลข 9–10 หลัก), `address: string` (≤ 300) → insert ลงคอลัมน์ที่มีอยู่แล้วใน `cases` (`reporter_type`, `reporter_contact`, `address`) · ไม่ต้องทำ migration
   - [x] เบอร์เป็นข้อมูลส่วนบุคคล (PDPA): ส่งให้ staff ที่ล็อกอินเท่านั้น (เหมือนเดิม RLS) ไม่ใส่ใน log
   - [ ] เสร็จแล้วบอกฟิล์ม → ฟิล์มเปลี่ยน LINE ให้ส่งเป็น field (และหาที่อยู่จากพิกัดด้วย Longdo ใส่ `address`) แล้วเลิกยัดในข้อความ
- เรื่องคะแนน: เคสนี้ (ติดเตียง + ผู้สูงอายุ + เด็ก + ติดอยู่ + น้ำกำลังขึ้น) ได้ urgency **4** ขณะที่ seed อื่นได้ 5 → เป็นเรื่องกฎของดอนนี่/การตัดสินของทีม ไม่ต้องแก้ใน backend

## ฟิล์มแก้ให้ (18 พ.ย. ดึก): แจ้งผู้แจ้งทาง LINE จริงแล้ว
- `src/integrations/notify.service.ts`: `notifyVictim` ส่ง LINE push จริง (`api.line.me/v2/bot/message/push`) ตอน accept / join / close · ใช้ env **`LINE_CHANNEL_ACCESS_TOKEN`** (ฟิล์มใส่ใน Vercel `phaima-api` แล้ว) · ไม่มี token = log อย่างเดียวเหมือน stub เดิม
- ข้าม `line_user_id` ที่ไม่ใช่ของ LINE จริง (ต้องเป็น `U` + hex 32 ตัว) → เคส demo/beacon ไม่ยิง LINE · ไม่ throw, timeout 5 วิ
- ฝั่งรับเรื่อง: LINE bot ของฟิล์ม (`line/` บน `feat/film-line-liff`, Vercel `phaima-line`) ส่ง `POST /api/cases` + `x-intake-key` · ข้อความมีบรรทัด "(แจ้งแทนผู้ประสบภัย)/(ผู้ประสบภัยแจ้งเอง)" และ "เบอร์ติดต่อ: …" ต่อท้าย เพราะ DTO ยังไม่มีช่อง `reporter_type` / `contact` → **ถ้าอั้มเพิ่ม 2 ช่องนี้ใน DTO (optional) บอกฟิล์ม** จะเปลี่ยนไปส่งเป็น field แทน
- ถ้ารัน local อยากลอง push จริง: ใส่ `LINE_CHANNEL_ACCESS_TOKEN` ใน `.env` (ขอฟิล์มตัวต่อตัว)

## งานใหม่ 18 พ.ย. (2): เครื่องมือหัวหน้า — ทำก่อนเรื่องกล้อง
spec: `.kiro/specs/leader-tools/requirements.md` บน `main` (มีตาราง API ท้ายไฟล์ ใช้ตามนั้น) · หนุนรอ API ชุดนี้อยู่ (`TeamPanel.tsx` เรียก `POST /api/team/members` แล้ว)
- [x] **R2 เพิ่มลูกทีม** (สำคัญสุด): → อั้ม 19 พ.ย. โค้ด + migration `20261119000000_leader_tools_team.sql` เสร็จ (**ยังไม่ `db push`, ยังไม่รัน e2e**) · รายละเอียด API ใน `backend/README.md` · ต่างจาก spec: `teams.code_prefix` (CM-A, BK-A) เพิ่มเพื่อทำรหัสลูกทีม · ลูกทีมเดิมได้รหัสอัตโนมัติ · rate limit อยู่ใน DB (`join_attempts`, เก็บ IP แบบ hash) เพราะ Vercel มีหลาย instance · ⚠️ หนุน: `addMember` ต้องอ่าน `join_code` จาก response (ไม่ใช่ `Member` ตรง ๆ) และไม่ต้องส่ง email · (เดิม) migration `members` เพิ่ม `code text unique`, `active boolean default true` + ตาราง `member_invites(member_id, code_hash, expires_at, used_at)` · ฟังก์ชัน SECURITY DEFINER `add_member` / `regenerate_invite` / `redeem_invite` / `set_member_active` (เช็กหัวหน้าด้วย `_leader` เหมือนเดิม) · รหัสลูกทีมแบบ `CM-A-03` · รหัสเข้าร่วม 6 หลัก เก็บแบบ hash, ใช้ครั้งเดียว, หมดอายุ 24 ชม. · `POST /api/join` สร้าง auth user ด้วย service role (`auth.admin.createUser`) แล้วผูก `auth_user_id` · ใส่ rate limit กันเดารหัส · **ห้ามส่งรหัสผ่านให้หัวหน้า** · ลูกทีมที่ `active=false` ต้องโดน AuthGuard บล็อก
- [x] **R1 จัดการทีม** → อั้ม 19 พ.ย. เสร็จพร้อม R2 (migration เดียวกัน) · PATCH คืน `warnings` เมื่อเอาอุปกรณ์ที่เคสที่ทำอยู่ต้องใช้ออก · ⚠️ **ยังไม่ปิดช่องเบอร์ลูกทีม:** RLS `members` ให้ staff ทุกคนอ่านทุกคอลัมน์ (รวม `phone`) ผ่าน Supabase ตรง ถ้าจะซ่อนต้อง revoke คอลัมน์ `phone` จาก `authenticated` ซึ่งทำให้ dashboard ที่ `select('*')` จาก `members` พัง → รอฟิล์ม/หนุนตัดสิน · `GET /api/team` ส่งเบอร์ให้หัวหน้าเท่านั้นแล้ว: `GET/PATCH /api/team` (status, capabilities, lat/lng) แก้ได้เฉพาะทีมตัวเอง · เบอร์โทรลูกทีมส่งให้หัวหน้าเท่านั้น · ทุกการแก้ลง `audit_log`
- [x] **R3 ขอกำลังเสริมแบบละเอียด**: → อั้ม 19 พ.ย. migration `20261119010000_leader_tools_backup.sql` + `/api/backup-requests` (**ยังไม่ `db push`, ยังไม่รัน e2e**) · body เก่า `{backup_note}` ยังใช้ได้ · แบบใหม่เรียก `request_backup()` เดิมข้างใน (เคสยังเป็น in_progress + `needs_backup`, ปุ่ม join เดิมยังใช้ได้) · คืน `skipped_closer` เพิ่ม (ทีมที่ใกล้กว่าแต่ไม่ถูกแนะนำ + เหตุผล ตาม AC 2) · ทีมตัวเองรับคำขอตัวเอง → 403 `OWN_REQUEST` · ค่า needs/reason/urgency ดู `backend/README.md` · (เดิม) ตาราง `backup_requests` + สถานะ `open → accepted → arrived → closed/cancelled` · `POST /api/cases/{id}/backup` รับ body ใหม่ แต่ body เก่า `{backup_note}` ต้องยังใช้ได้จนหนุนเปลี่ยน · คืน `suggested_teams` 3 ทีม ด้วยกฎเดียวกับการเลือกทีม (มีอุปกรณ์ + ว่าง + ใกล้สุด) พร้อมเหตุผล · `accept` = เพิ่มทีมเป็น `support` ใน `case_units` · ห้ามจ่ายงานอัตโนมัติ
- [ ] `npm run e2e` เพิ่มเคส: member กดเพิ่มลูกทีม → 403, รหัสหมดอายุ/ใช้ซ้ำ → 400, ทีมตัวเองกด accept กำลังเสริมของตัวเองไม่ได้
- [ ] เพิ่ม migration ด้วย `supabase db push --remote` เท่านั้น แล้วบอกฟิล์ม deploy

## งานใหม่ 18 พ.ย.: กล้องวงจรปิดใกล้จุดเกิดเหตุ (ทำหลังงานด่วน)
- อ่าน spec: `.kiro/specs/road-cameras/requirements.md` บน `main` (`git pull origin main`)
- งานของคุณ: endpoint `GET /api/cases/{id}/cameras?radius_km=10` (proxy Longdo, key `LONGDO_API_KEY` ฝั่ง server, cache 10 นาที, timeout 5 วิ → 503 `CAMERAS_UNAVAILABLE`)
- รอฟิล์มยืนยัน Longdo key + มีกล้องเชียงใหม่จริงก่อนเริ่ม

## ⚠️ ด่วนจากฟิล์ม (18 พ.ย.) — build บน Vercel พัง
- commit `b10a18c` (M4/M7/M12) **build ไม่ผ่านบน Vercel**: `src/hazards/hazards.service.ts:58` error TS2352 `GenericStringError[]` → `MergeSuggestion[]` (มักแปลว่า string ใน `.select(...)` ผิดรูป / relation ที่ supabase-js อ่านไม่ออก — ตรวจ select ก่อน อย่าแค่ cast `as unknown as`)
- ตอนนี้ production `phaima-api` = commit **`6082317`** (ก่อน b10a18c) + `CLASSIFY_URL` ใหม่ → ฟีเจอร์ duplicate / hazard zones ยังไม่ขึ้นจริง
- รัน `npm run build` ในเครื่องก่อน push ทุกครั้ง · แก้แล้วบอกฟิล์ม deploy ให้
- [x] **แก้แล้ว (อั้ม 18 พ.ย.):** ในเครื่องเจอ error เดียวกัน · ต้นเหตุ: select string ต่อกันด้วย `+` → TS มองเป็น `string` ธรรมดา supabase-js เลยแปลง type ไม่ได้ · relation/ชื่อ FK ถูกต้อง (`merge_suggestions_case_a_id_fkey` / `_case_b_id_fkey`) · แก้เป็น string ก้อนเดียว ไม่ใช้ cast · ข้อความ query เหมือนเดิมทุกตัวอักษร (runtime ไม่เปลี่ยน) · `npm run build` exit 0 · tests 8/8 · **ฟิล์ม: deploy commit ล่าสุดของ branch นี้ได้เลย** แล้วอั้มจะรัน e2e บน Vercel (ต้องได้ 46/46)
- **ใหม่:** `CLASSIFY_URL = https://phaima-classify.vercel.app/api/classify` (service ของดอนนี่, ใช้กฎล้วน) ตั้งใน Vercel แล้ว · ถ้า service ล่ม backend ใช้ keyword ของตัวเองเหมือนเดิม

## งานจากฟิล์ม (17 พ.ย. ผลทดสอบ dashboard จริง) — ทำก่อนเดโม
- [x] **รัน seed เดโมใหม่ก่อนนำเสนอ** (`supabase/scripts/cleanup_demo.sql` → `seed_demo.sql`) · ตอนนี้เคส [DEMO] สร้างตั้งแต่ 16 พ.ย. เวลารอขึ้น ~1,800 นาที และเคสดินสไลด์ถูกฟิล์มทดสอบปิดไปแล้ว · ถ้าทำได้ ให้ seed ตั้ง `created_at` ย้อนหลังแค่ 5–40 นาที
  → 18 พ.ย. รันแล้ว: 5 เคส `pending` ย้อนหลัง 40/25/15/10/5 นาที (seed ตั้งเวลาแบบนี้อยู่แล้ว) · **เวลาจะเดินต่อ → รัน 2 ไฟล์นี้ซ้ำอีกครั้งก่อนขึ้นเวที 22 พ.ย. ไม่เกิน ~10 นาที** · คำสั่งต้องมี `npx` และรันจากโฟลเดอร์ repo
- [ ] **เปลี่ยนรหัส `leader-a@test.local`** — ถูกวางในแชตแล้ว แจ้งรหัสใหม่ฟิล์ม/หนุนทางแชตส่วนตัว
- [ ] backend cold start บน Vercel ~5–8 วิ (ปุ่มแรกช้า) · ก่อนเดโมเปิด `/api/health` ปลุกไว้ · ถ้าอยากแก้ถาวร ลองลดงานตอน bootstrap
  → 18 พ.ย. ตรวจแล้ว: `main.ts` มีแค่ CORS + ValidationPipe + ErrorFilter, `SupabaseService` แค่ `createClient()` ไม่ต่อ DB ตอนเริ่ม → ไม่มีงานให้ตัด · ช้าเพราะโหลด NestJS + node_modules ตอน function ตื่น · **ไม่แก้โค้ด** · วันเดโม: เปิด https://phaima-api.vercel.app/api/health ก่อนขึ้นเวที 1–2 นาที (ถ้าจะแก้ถาวร ต้องตั้งที่ Vercel บัญชีฟิล์ม ไม่ใช่โค้ด 02)
- ✅ ผลทดสอบ: accept / updates / assign / backup / close ผ่านหมด, audit_log บันทึกครบ
- ข้อสังเกต: ปิดเคสแล้ว `needs_backup` ยังเป็น `true` (ไม่กระทบ เพราะ join เช็ก status) · `add_case_update` ไม่เขียน audit_log (ตั้งใจหรือไม่?)
  → **ตอบ (อั้ม 18 พ.ย.): ตั้งใจ ไม่แก้** · `case_updates` เป็นบันทึกในตัว (`member_id`, `team_id`, `note`, เวลา) ไม่มี function แก้/ลบ และ client เขียนไม่ได้ (RLS อ่านอย่างเดียว) · `audit_log` ใช้กับ action ที่เปลี่ยนสถานะ/สิทธิ์ (accept, backup, join, assign, close, merge, zone) · `needs_backup` ก็ไม่แก้ เพราะเคส `done` ไม่ถูก join

## Notes / Gotchas
- **backend เป็น ESM แล้ว** (`"type": "module"`, 17 พ.ย.): import ไฟล์ในโปรเจกต์ต้องลงท้าย `.js` เช่น `from './cases.service.js'` · ถ้าลืม build จะไม่ผ่าน · เหตุผล: `@nestjs/common` 12 เป็น ESM-only, Vercel runtime ไม่ยอม `require()` ESM → ทุก request ได้ 500 (`ERR_REQUIRE_ESM`)
- Deploy: Vercel โปรเจกต์ `phaima-api` (บัญชีฟิล์ม, Root `backend`, env 5 ตัวฟิล์มใส่แล้ว) · push branch นี้ = preview อัตโนมัติ · production branch = `main` (ตอนนี้ฟิล์ม deploy branch นี้ขึ้น production ด้วยมือ)
- ทุก action เป็น SQL function (atomic) เรียกผ่าน `supabase.rpc()` จาก backend เท่านั้น — revoke จาก anon/authenticated แล้ว
- อย่าใช้ service role key ฝั่ง client เด็ดขาด
- error ใช้ format `{error, code}` ตาม `00_PROJECT.md` (SQL raise `'CODE: message'` → `ApiError.fromDb`)
- schema ใช้ชื่อตาม `lib/types.ts` ของ `feat/aum-supabase-setup` (teams แทน units) + เพิ่ม `members`, `case_assignments`, `case_updates`
- ยังไม่ทำ: PostGIS/`hazard_zones`, `merge_suggestions`, `hazard_profiles` (ไม่อยู่ใน task ของ 02)

## Log
| เวลา | ทำอะไร | commit/PR |
|---|---|---|
| 15 พ.ย. | NestJS backend + migration (Phase 1–2), build + smoke test ผ่าน | feat/aum-nestjs-backend |
| 16 พ.ย. | SOS beacon sync: codec 18 bytes + `beacon_reports` + `POST /api/beacons/sync`, tests 8/8 | feat/aum-nestjs-backend |
| 16 พ.ย. | รัน migration บน Supabase, seed user ทดสอบ 3 คน, e2e ผ่าน 27/27 | feat/aum-nestjs-backend |
| 16 พ.ย. | **ฟิล์ม + Claude รีวิว** (ดู "Review 16 พ.ย." ด้านล่าง): migration `20261116065916_review_fixes.sql` (**รันบน Supabase แล้ว 16 พ.ย. 13:59**, advisor เหลือแค่เตือนที่ไม่ต้องแก้) + `create()` ไม่ทิ้งเคสที่ไม่มี source · build ผ่าน, tests 8/8 · **ยังไม่ได้รัน e2e** | fix/aum-backend-review |
| 16 พ.ย. | ซ่อมประวัติ migration + `db push` `20261116130000` · e2e 27/27 อีกรอบ | feat/aum-nestjs-backend |
| 16 พ.ย. | ลบข้อมูล e2e ใน DB · seed เดโม 5 หน่วย + 5 เคส `[DEMO]` (`supabase/scripts/`) · เพิ่ม `render.yaml` (clean install + build + test ผ่าน, ยังไม่ได้ deploy) | feat/aum-nestjs-backend |
| 16 พ.ย. | merge `fix/aum-backend-review` (ff) · build + tests 8/8 ผ่าน · เพิ่ม migration `20261116130000_beacon_summary.sql` (ยังไม่รัน) · 3 ข้อขัดแย้งยังไม่แตะ รอทีม | feat/aum-nestjs-backend |
| 17 พ.ย. | **ฟิล์ม + Claude:** สร้าง Vercel `phaima-api` + env · แก้ backend เป็น ESM (Vercel ขึ้น 500 `ERR_REQUIRE_ESM`) · build + tests 8/8 + boot ในเครื่องผ่าน · **https://phaima-api.vercel.app/api/health = ok** · ยังไม่ได้รัน e2e บน Vercel | feat/aum-nestjs-backend |
| 17 พ.ย. | pull (ff, ไม่ conflict) · build + tests 8/8 บน ESM ผ่าน · e2e ชี้ Vercel: 20 ผ่าน / 7 ข้าม (key intake/relay ไม่ตรง) / 0 fail · e2e รับรหัสจาก env ได้ + fallback สร้างเคสตรงเมื่อ key ไม่ตรง · ลบข้อมูล e2e แล้ว (เหลือ 5 เคส `[DEMO]`) | feat/aum-nestjs-backend |
| 17 พ.ย. | **ตาม submission:** migration `20261117000000` (M12 `hazard_profiles`, M7 `hazard_zones` + fallback Layer 0, M4 `merge_suggestions` + confirm/reject/unmerge, คิวรอตรวจสอบ) + `20261117010000` (แก้ `round()` ใน `screen_case`) รันบน Supabase แล้ว · endpoint ใหม่ 10 ตัว (endpoint เดิมไม่เปลี่ยน shape; `GET /cases` ซ่อนเคสที่ถูกรวม) · e2e ในเครื่อง 43/46 → แก้ screening แล้ว **ยังไม่ได้รันซ้ำ** · ยังไม่ deploy | feat/aum-nestjs-backend |
| 17 พ.ย. | ได้ key intake/relay ของ Vercel → **e2e บน Vercel 27/27** · ลบข้อมูล e2e แล้ว (เช็ก: เหลือ 5 เคส `[DEMO]`, beacon 0) | feat/aum-nestjs-backend |
| 18 พ.ย. | งานจากฟิล์ม: `cleanup_demo.sql` → `seed_demo.sql` บน Supabase · เช็กแล้ว 5 เคส `[DEMO]` pending, ย้อนหลัง 5–40 นาที · ต้องรันซ้ำก่อนเดโม | feat/aum-nestjs-backend |
| 18 พ.ย. | แก้ build Vercel พัง (TS2352 `hazards.service.ts:58`) · select เป็น literal ก้อนเดียว · build exit 0, tests 8/8 · รอฟิล์ม deploy | feat/aum-nestjs-backend |
| 19 พ.ย. | seed กรุงเทพฯ (ทีม 6 + 2 เคส) + `refresh_demo_times.sql` · ยังไม่รันบน DB | feat/aum-nestjs-backend |
| 19 พ.ย. | `db push` 3 migration (`20261119000000`, `010000`, `020000`) เช็กใน DB แล้ว (ลูกทีมได้รหัสครบ, function ใหม่ครบ) · LINE แชท: `line_drafts` + drafts API + followups · R4 กล้องเปลี่ยนเป็นฟีด iTIC (`camera.longdo.com`) ไม่มีภาพ มี `view_url` · ย้ายหมุดเดโม กทม. ใกล้กล้อง ≤ 0.5 กม. · build exit 0 · tests 23/23 · e2e ยังไม่ได้รัน | feat/aum-nestjs-backend |
| 19 พ.ย. | R4: `/cases/:id/cameras` (รอ `LONGDO_CAMERA_URL`) + `/cases/:id/road-events` (Longdo feed สาธารณะ, ลองกับ feed จริงแล้ว) · build exit 0 · tests 22/22 · ไม่มี migration | feat/aum-nestjs-backend |
| 19 พ.ย. | leader-tools R3: migration `20261119010000` + `/api/backup-requests` (list/accept/status) + backup body ใหม่ (เก่ายังใช้ได้) · build exit 0 · tests 16/16 · e2e เพิ่ม 7 ข้อ · **ยังไม่ db push / ยังไม่รัน e2e** | feat/aum-nestjs-backend |
| 19 พ.ย. | leader-tools R1 + R2: migration `20261119000000` + `src/team/` (6 endpoint) + AuthGuard ปิดลูกทีม inactive · build exit 0 · tests 16/16 · e2e เพิ่ม 14 ข้อ · cleanup_e2e ลบลูกทีม/บัญชี e2e · **ยังไม่ db push / ยังไม่รัน e2e** | feat/aum-nestjs-backend |
| 19 พ.ย. | ข้อ 1–2: `POST /cases` รับ `reporter_type/contact/address` · หัวเรื่องไม่เป็น debug · `reason` → `score_explanation` · Longdo หาที่อยู่ (cases + beacon, ไม่ล้ม) · build exit 0 · tests 16/16 · e2e เพิ่ม 4 ข้อ (ยังไม่ได้รัน) · ไม่มี migration | feat/aum-nestjs-backend |

## Review 16 พ.ย. (ฟิล์ม + Claude) — AI ของอั้มอ่านตรงนี้ก่อนทำต่อ
ตรวจโค้ด branch นี้ + Supabase จริง (`ozgolnurzkgobhwvztrd`) แบบอ่านอย่างเดียว ผล: ไม่มี secret หลุด, RLS เปิดครบ 9 ตาราง,
ฟังก์ชัน action ทุกตัว revoke จาก anon/authenticated แล้ว, ข้อมูลในฐานเป็นข้อมูลทดสอบทั้งหมด

**แก้แล้ว (branch `fix/aum-backend-review` → merge เข้า `feat/aum-nestjs-backend` แล้ว 16 พ.ย., fast-forward)**
- `supabase/migrations/20261116065916_review_fixes.sql` (ไม่เปลี่ยนตาราง/API, **รันบน Supabase แล้ว** ผ่าน Supabase MCP → อยู่ในประวัติ migration แล้ว):
  - `is_staff()` revoke จาก `anon`/`public` (Security Advisor เตือนว่าคนไม่ล็อกอินเรียกผ่าน `/rest/v1/rpc/is_staff` ได้) · ยัง grant ให้ `authenticated` เพราะ RLS policy ใช้
  - `touch_updated_at()` ตั้ง `search_path = public` (lint 0011)
- `backend/src/cases/cases.service.ts` `create()`: ถ้า insert `case_sources` พลาด → ลบเคสที่เพิ่งสร้างแล้ว throw (เคสที่ไม่มีข้อความต้นฉบับจะตรวจสอบ/undo merge ไม่ได้) · ถ้า insert `audit_log` พลาด → log error (เดิมไม่เช็กเลย)

**ต้องทำต่อ (อั้ม)**
- [x] ซ่อมประวัติ migration (16 พ.ย.: `repair --remote` แล้ว `db push --remote` รัน `20261116130000` · `migration list --remote` ตรงครบ 4 ไฟล์ · CLI v3 ต้องใส่ `--remote` ทุกคำสั่ง): 2 ไฟล์แรกถูกวางรันใน SQL Editor ตรง ๆ เลยไม่อยู่ในประวัติ (มีแค่ `20261116065916_review_fixes`) → `supabase link` แล้ว `supabase migration repair --status applied 20261115000000 20261116000000` · ครั้งหน้าใช้ `supabase db push` แทนการวาง SQL
- [x] รัน `npm run e2e` อีกรอบหลังรัน migration — 27/27 ผ่าน (16 พ.ย.)
- [x] (เล็ก) เคส beacon status 3 ขึ้น summary "ติดอยู่ใต้ซากอาคาร" และ `hazard_type='other'` — beacon ไม่รู้ประเภทภัยจริง ควรเขียนกลาง ๆ เช่น "ติดอยู่ ออกเองไม่ได้"
  → `supabase/migrations/20261116130000_beacon_summary.sql` (แก้ข้อความใน `ingest_beacon_reports()` + เคสเดิม, ไม่เปลี่ยนตาราง/API) · รันบน Supabase แล้ว
- [ ] (ไม่แก้ได้) Advisor: `rls_auto_enable()` เป็น event trigger ที่ Supabase สร้างเอง เรียกตรงไม่ได้ · `audit_log`/`case_sources` ไม่มี policy = ตั้งใจ · leaked password protection อยู่ใน Auth settings

**ยังไม่แก้ — รอทีมตัดสิน (ขัดกับ `AGENTS.md` แต่ตรงกับ `00_PROJECT.md` ที่อั้มทำตาม ดู Blockers board)**
1. คิวเรียงตาม `urgency` 1–5 จาก classify (Gemini/keyword) — `AGENTS.md` บอก "rules decide": คะแนน 0–100 จาก `rescue/rules.py` (`urgency_score` มีช่องแล้วแต่ยังว่าง)
2. staff ทุกคนเห็น lat/lng จริงทุกเคส — `AGENTS.md` บอก GPS จริงเฉพาะทีมที่รับเคส · ฟิล์มเอนไปทาง **ให้ staff เห็นพิกัดจริงต่อ** (เคส pending ต้องมีคนตัดสินใจรับ, ทีมเสริมต้องรู้ตำแหน่ง; คนนอกถูก RLS กันแล้ว) แล้วเพิ่ม log การเปิดดู + ซ่อนข้อมูลสุขภาพ/ข้อความดิบที่ไม่จำเป็น
3. leader ทีมไหนก็กดรับได้ ไม่เช็ก capability (ทีมไม่มีเรือรับเคสน้ำท่วมได้) — `AGENTS.md` ให้ระบบแนะนำทีมที่มีอุปกรณ์ตรง + คนกดยืนยัน
| 17 พ.ย. | **ฟิล์ม:** ทีมใช้ Vercel ที่เดียว → ลบ `render.yaml`, แก้หัวข้อ Deploy ใน `backend/README.md` เป็น Vercel | feat/aum-nestjs-backend |
