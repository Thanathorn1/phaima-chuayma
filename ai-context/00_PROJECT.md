# RescueLink (ภัยมา-ช่วยมา) — Shared Context สำหรับ AI ทุกคน

> **อ่าน `FLOW.md` ก่อน** (workflow ที่ตกลงแล้ว 20 พ.ย.): ผู้ประสบภัยแจ้งทาง LINE → กอ.ปภ มอบงานที่ `/command` → หน่วยที่ลงทะเบียนกดรับที่ `/unit` → ได้ลิงก์ภารกิจแชร์เข้ากลุ่มหน่วย ลูกทีมเปิดได้ไม่ต้องล็อกอิน → ผู้แจ้งเห็นใน LINE ว่าหน่วยรับแล้ว อยู่ตรงไหน ปลายทางที่ไหน
> **AI อ่านก่อนทำงาน:** อ่านไฟล์นี้ + ไฟล์ของเจ้าของงาน (`01-04_*.md`) + ไฟล์ของคนที่เราพึ่งพา (ดู "Dependencies")
> ทำงานเสร็จ 1 ชิ้น → อัปเดต checkbox + "Log" ในไฟล์ของตัวเอง → commit `docs(ai): update <ชื่อ>`

Repo: https://github.com/F1lmw8/phaima-chuayma · Branch: `main` (ฟิล์ม merge) · feature branch: `feat/<ชื่อ>-<งาน>`

## อัปเดต 21 พ.ย. 02:00 (ฟิล์ม) — สถานะล่าสุด + งานก่อนเดโมอยู่ใน `FLOW.md` หัวข้อ "สถานะตอนนี้"
- ทำเพิ่มคืนนี้: เส้นทางตามถนน (Longdo) บนทุกแผนที่ + ป้ายบนไอคอน · ปุ่มติดตามกดครั้งเดียว · จบงาน = "ช่วยเหลือสำเร็จแล้ว" · กอ.ปภ รวมเคสซ้ำได้ · ลงทะเบียนหน่วยใส่รหัสผ่านหัวหน้าได้ (ล็อกอินด้วยเบอร์ทันที) · แก้ตามรีวิวหนุน (ปุ่ม 48px, ตัวเล็กสุด 14px, แผนที่เปิดที่เคสรอหน่วย, ไม่มีข้อความอังกฤษในคิว, หมุดซ้อน)
- branch ที่ deploy: dashboard `feat/demo-integration` · LINE `feat/film-line-liff` · API `feat/aum-nestjs-backend` · classify `feat/donnie-classify` → **ก่อนแก้ต่อ `git pull` ทุกครั้ง** (ฟิล์ม push เข้า branch ของอั้มและดอนนี่ด้วย)
- **ติดอยู่ 1 อย่าง:** ยังไม่มีบัญชีหัวหน้าหน่วยที่ล็อกอินได้ → `/unit` กับ LINE 2 ข้อความยังไม่เคยทดสอบจริง

## อัปเดต 20 พ.ย. เช้า (ฟิล์ม) — อ่านก่อนกล่อง 19 พ.ย.
**ขึ้นระบบแล้ว**
- `phaima-api` = `d12efb4` (`dpl_5nyAyk1hKnbGnnPSo6uBmSH3HhMR`) · `CORS_ORIGINS` มี phaima-chuayma, localhost:3000, preview ของหนุน, phaima-line · ตั้ง `TRACK_BASE_URL` / `MISSION_BASE_URL` แล้ว (`CORS_ORIGINS` เป็น Sensitive อ่านคืนไม่ได้ ก่อนแก้ให้ยิง curl เช็ก origin ที่อนุญาตอยู่ ห้ามเขียนทับมั่ว)
- `phaima-line` = `7c31915` (`dpl_5w8ctR5YtsCFvdgTfacMY8vpGuvv`, 20 พ.ย. 10:15) · หน้า `/track/` (ผู้แจ้ง) และ `/mission/` (ลูกทีม) ขึ้นแล้ว · `/track/` ลิงก์ผิดแสดงแค่ข้อความแล้ว · ย้อนกลับ: `dpl_8aZPs6irzUJo1mzs6nFefhFhNizS`
- `phaima-chuayma` = `ef9642a` บน `feat/demo-integration` (`dpl_HxAvLJYCk9FxfsT3qGb6sYsRyKQn`, 20 พ.ย. 10:14 · แก้ 11 ข้อจากรีวิว: หน่วยใกล้สุดเอาหน่วยว่างก่อน, บังคับปักฐานตอนลงทะเบียน, แผนที่ไม่กระตุก, รหัสเข้าร่วมไม่หาย, กันบัญชีที่ไม่ใช่ dispatcher, กัน open redirect ที่ login) = `/command` + `/join` ของฟิล์ม **รวมกับ `/unit` ของดอนนี่แล้ว** · ทดสอบกับ API จริงแล้ว: แผนที่ 7 หน่วย, คิวเคส, หน่วยใกล้สุดตามถนน, **มอบงานจริงผ่าน** (เคส ป่าไผ่ 001 → หน่วยทดสอบ) + แถบเตือนหน่วยไม่ตอบเกิน 3 นาทีขึ้นถูกต้อง · ยังไม่ได้ทดสอบฝั่ง `/unit` กดรับกับ API จริง · ย้อนกลับ: `npx vercel rollback dpl_3vu3vhYzrnUPSEdFMRWodpjBTRGG`

**20 พ.ย. 11:00 (ฟิล์ม): บทบาท กอ.ปภ** · บัญชี dispatcher เข้า `/` แล้วเด้งไป `/command` อัตโนมัติ (เดิมขึ้น dashboard ทีมว่า "ลูกทีม") · `/command` มีแท็บ "อาจซ้ำ" เปิดดูทั้งสองเคสได้ (`9d8b196`, `dpl_6T8XhipNijHy1M93v5L2GRZAcRGP`) · แนวคิด: กอ.ปภ 1 บัญชีลงทะเบียนหน่วย → ได้รหัสให้หัวหน้าหน่วย → หัวหน้าตั้งบัญชีที่ `/join` → รับงานที่ `/unit`
- **ขออั้ม:** ให้ dispatcher กดยืนยัน/ไม่ใช่เคสซ้ำได้ด้วย (ตอนนี้ `confirm_merge` / `reject_merge` / `unmerge_case` ใช้ `_leader` = หัวหน้าหน่วยเท่านั้น) → migration ใหม่ให้รับ role `leader` หรือ `dispatcher` แล้วบอกฟิล์ม จะใส่ปุ่มใน `/command` ให้

**แก้แล้ว 20 พ.ย. 10:40: dashboard หน้า "งานของฉัน" ขึ้น "โหลดข้อมูลไม่สำเร็จ" ทุกบัญชี** · สาเหตุ: migration `20261119060000` เพิ่ม `teams.registered_by → members` ทำให้ `members.select("*, team:teams(*)")` กำกวม (Supabase ตอบ `PGRST201`) · แก้เป็น `team:teams!members_team_id_fkey(*)` ใน `lib/use-dashboard.ts` และ `lib/closed.ts` (`445ba84`, `dpl_3FAhgWH2kDvXNGwB9ad6BBGA9tjv`) · **ใครเขียน query ที่ embed `teams` จาก `members` (หรือกลับกัน) ต้องระบุชื่อ FK เสมอ** · branch ไหนยังไม่มี fix นี้ให้ merge `feat/demo-integration`

**ฟิล์มทำหน้า กอ.ปภ ให้แล้ว** (`feat/film-command-center`, แตกจาก `feat/kiro-ui-longdo`) เพราะตรวจทุก branch แล้วยังไม่มีหน้าไหนเรียก API ศูนย์สั่งการชุดใหม่
- `/command` (บัญชี dispatcher): แผนที่ทุกหน่วย + สถานะ + "เหลือ 6/8 คน · เรือ 2/3" (`GET /command/overview`) · คิวเคส (รอหน่วยก่อน แล้วความด่วน) · เลือกเคส → หน่วยใกล้สุดตามถนน (`GET /cases/:id/teams-eta`) → กดมอบงาน (`POST /cases/:id/dispatch`) · นับถอยหลัง 3 นาที + แถบเตือนหน่วยไม่ตอบ + ยกเลิกงาน · ลงทะเบียนหน่วย (`POST /command/teams`) คน + อุปกรณ์ + ปักฐานบนแผนที่ → โชว์รหัสเข้าร่วมครั้งเดียว + ปุ่มคัดลอก
- `/join`: หัวหน้า/ลูกทีมใส่รหัส 6 หลัก ตั้งอีเมล + รหัสผ่านเอง (`POST /api/join`)
- `/preview/command` (dev เท่านั้น) ข้อมูลจำลอง ไม่ต้องล็อกอิน: `npm run dev` แล้วเปิด `http://localhost:3000/preview/command`
- ไฟล์ใหม่ทั้งหมด: `app/command/`, `app/join/`, `app/preview/command/`, `components/command/*`, `lib/command.ts`, `lib/command-mock.ts` · แก้ไฟล์ร่วม 2 จุดเล็ก: `utils/supabase/middleware.ts` (ให้ `/join` ผ่านโดยไม่ล็อกอิน + `?next=`) และ `app/login/page.tsx` (กลับไปหน้า `?next=` หลังล็อกอิน)

**ยังขาดสำหรับเดโม 22 พ.ย.**
| ใคร | ทำ |
|---|---|
| ดอนนี่ | `/unit` push แล้วและ**ขึ้น production แล้ว** (รวมใน `feat/demo-integration`) · ต่อไป: ทดสอบกับ API จริงบนมือถือ (เสียง, Wake Lock, GPS) · ถ้าแก้ ให้แก้บน `feat/demo-integration` หรือ merge เข้าไป · งานที่ถูกมอบ (`GET /dispatches?state=open`) · รับงาน `POST /dispatches/:id/accept {people, equipment}` → ปุ่ม "คัดลอกลิงก์ภารกิจ" จาก `mission_url` (ไม่ใช้ shareTargetPicker) · ปฏิเสธ · ปุ่มสถานะ en_route / on_scene / transporting / problem · จบงาน · GPS `POST /dispatches/:id/location` ทุก 10–15 วิ |
| หนุน | รีวิว `/command` แล้วรับไปดูแลต่อ (merge เข้า branch dashboard ของหนุน) · ถ้าจะแก้ ทำต่อในไฟล์ `components/command/*` ได้เลย |
| อั้ม | รัน e2e กับ production · ช่วยสร้างบัญชี dispatcher/หัวหน้าหน่วยเพิ่มถ้าทีมขอ · (ถ้าทัน) API หาเคสล่าสุดของ LINE user สำหรับปุ่ม "ติดตามความช่วยเหลือ" |
| ฟิล์ม | ~~deploy `phaima-chuayma`~~ เสร็จแล้ว · ทดสอบ flow เต็มด้วยบัญชีทดสอบ (อยู่ในกลุ่ม LINE ทุกคนใช้ได้) |

ลำดับเดโม: ฟอร์ม LINE → เคสขึ้นใน `/command` → กดมอบหน่วย → หน่วยกดรับใน `/unit` → ผู้แจ้งเห็นหน่วยขยับใน `/track/` → ลูกทีมเปิด `/mission/` → จบงาน → ผู้แจ้งได้ผล

## 🚨 อัปเดต 19 พ.ย. (ฟิล์ม) — ลงพื้นที่หน่วยกู้ชีพเทศบาลเมืองแม่โจ้ · อ่านก่อนทุกอย่าง
**Spec ใหม่:** `.kiro/specs/command-center/requirements.md` (อยู่บน `main` แล้ว) · AI อ่าน spec นี้ทั้งไฟล์ก่อนเริ่มงาน โดยเฉพาะหัวข้อ "ลำดับงานที่แนะนำ"
**ก่อนเริ่ม:** `git fetch origin && git merge origin/main` เข้า branch ของตัวเอง
**API ขึ้นแล้ว (19 พ.ย. 20:15):** backend command-center ของอั้ม (`661d618`) อยู่บน https://phaima-api.vercel.app/api แล้ว · สัญญา API = `backend/FRONTEND_GUIDE.md` หัวข้อ 8c บน `feat/aum-nestjs-backend` (แยกส่วนหนุน / ดอนนี่ / ฟิล์ม) · **เลิก mock ใช้ API จริงได้เลย** · ยังไม่ได้รัน e2e ชุดใหม่กับ production (อั้ม)

### เปลี่ยนอะไร (สำคัญ)
- **กอ.ปภ เป็นคนมอบงาน** (บทบาทใหม่ `dispatcher`) ไม่ใช่หัวหน้าทีมแย่งกดรับแล้ว → กอ.ปภ เห็นแผนที่ + หน่วยใกล้สุด (ใช้ `teams-eta` ที่มีอยู่) → กดชื่อหน่วย = มอบงาน → **หน่วยต้องกดยืนยันภายใน 3 นาที** (ไม่ตอบ = เตือน กอ.ปภ ไม่ย้ายเอง)
- หัวหน้ารับเคสเองได้เป็น **ข้อยกเว้น** (เคสที่ยังไม่ถูกมอบ) → ขึ้นป้าย "หน่วยรับเอง" · เคสที่มอบให้หน่วยอื่นแล้ว → 409 `ALREADY_DISPATCHED`
- **กอ.ปภ ลงทะเบียนหน่วยให้:** ชื่อหน่วย, มาจากไหน, หัวหน้า, **จำนวนคน (ตัวเลข)**, **อุปกรณ์ + จำนวน** (เรือ 3 ลำ ฯลฯ), หมุดฐาน · มีแค่หัวหน้าที่มีบัญชี ลูกทีมไม่ต้องมี
- **ตอนกดยืนยันรับเคส** หน่วยกรอก **ส่งไปกี่คน + อุปกรณ์อะไรกี่ชิ้น** → กอ.ปภ เห็น **"เหลือ 6/8 คน · เรือ 2/3"** สด ๆ · จบงานแล้วกลับมาเต็ม · กอ.ปภ กด +/− แก้จำนวนได้ (เช่น มีเรือสนับสนุนมาเพิ่ม) ต้องใส่เหตุผล
- สถานะเคสใหม่: `pending → dispatched → accepted → on_scene → (transporting) → done` + `problem` (เกิดเหตุขัดข้อง)
- ปิดเคสต้องเลือกผล + ปลายทาง (โรงพยาบาล / ศูนย์พักพิง ที่ **กอ.ปภ ตั้งรายชื่อเอง** เปิด/เต็ม/ปิด)
- ผู้แจ้งได้ LINE อัตโนมัติตอนหน่วยรับ + **ลิงก์ติดตามแบบ Grab** (เห็นค่าย + หน่วยขยับ + ระยะ/ETA) · ลูกทีมได้ **ลิงก์ภารกิจ** (แผนที่ + ปุ่มนำทาง) ที่หัวหน้ากดส่งเข้ากลุ่มเอง (ไม่ใช้บอทในกลุ่ม เปลืองโควตา)
- ช่อง "อัปเดตความคืบหน้า" ใน dashboard = **ใช้ภายใน ไม่ส่งถึงผู้แจ้ง**
- ศูนย์ กอ.ปภ ช่วงนำร่อง = **ศูนย์เดียว** (เช่น อบจ.เชียงใหม่) แต่ใส่ `command_center_id` ไว้ตั้งแต่แรก
- ✗ ยกเลิกกฎเดิม "หัวหน้าทีมไหนก็กดรับได้" (17 พ.ย.) → ใช้กฎใหม่ด้านบน

### งานจากฟิล์ม 19 พ.ย. — เดโม 22 พ.ย. (flow เดียวให้ครบ)
แจ้งเหตุ (บังคับเบอร์) → กอ.ปภ เห็นหน่วยใกล้สุด + กม. → กดมอบ → หน่วยยืนยัน + ใส่คน/อุปกรณ์ → ผู้แจ้งเห็นหน่วยขยับบนแผนที่ → ปิดเคส "นำส่ง รพ." → ผู้แจ้งได้ผล

| ใคร | ทำ (ข้อใน spec) | หมายเหตุ |
|---|---|---|
| **อั้ม** (ทำก่อน คนอื่นรอ API) | 1) role `dispatcher` + RLS + `command_centers` (seed 1 แถว) · R0, R1 2) `register_unit` (people_total + `team_equipment`) · R2 3) status ใหม่ + `dispatch` + accept พร้อม `deployments` (people_sent, equipment) + countdown 3 นาที + self-accept 409 · R3 4) "เหลือ x/y" ต่อหน่วย (คำนวณ) + `PATCH` แก้จำนวนพร้อมเหตุผล · R6a 5) `deployment_positions` + endpoint รับ GPS · R4 6) `GET /api/track/{token}` + `GET /api/mission/{token}` (อ่านอย่างเดียว, rate limit) · R3.8, R10 7) ปิดเคส outcome/destination · R6 | เขียนสัญญา API ลง `FRONTEND_GUIDE.md` ก่อน แล้วบอกในกลุ่ม · migration ใหม่ ห้ามแก้ของเก่า |
| **หนุน** | หน้า กอ.ปภ: แผนที่เคส + หน่วย (สีตามสถานะ) · เลือกเคส → รายชื่อหน่วยจาก `teams-eta` (กม., ETA, **"เหลือ 6/8 คน · เรือ 2/3"**, เตือนถ้าของไม่พอ) → กดชื่อหน่วย = มอบงาน · R1.2–R1.4, R6a.2 | ใช้ mock ไปก่อนจนกว่า API อั้มเสร็จ |
| **ดอนนี่** | ฝั่งหน่วย: การ์ดเคสที่ถูกมอบ + นับถอยหลัง 3 นาที → ปุ่มยืนยันรับ (ใส่จำนวนคน + อุปกรณ์ ไม่เกินที่เหลือ) / ปฏิเสธ (เลือกเหตุผล) · ปุ่มสถานะใหญ่ (ถึงแล้ว / นำส่ง / ขัดข้อง / จบงาน) · `watchPosition` ส่ง GPS ทุก 10–15 วิ ระหว่างทำเคส · R3, R4, R5 | ไฟล์ใหม่ `components/dispatch/*` ไม่ชนไฟล์หนุน |
| **ฟิล์ม** | บังคับเบอร์ในฟอร์ม/แชท · หน้าติดตามแบบ Grab · หน้าลิงก์ภารกิจ + ปุ่ม "ส่งเข้ากลุ่มหน่วย" (shareTargetPicker) · ข้อความ LINE ใหม่ · R3.9, R10, R11.3 | `line/` บน `feat/film-line-liff` |
| ถ้ามีเวลา | รายงานสรุปประจำวัน พิมพ์ A4 + CSV + คัดลอกเป็นข้อความ · R7a | อั้ม query เดียว + หน้าเดียว |

ทำหลัง 22 พ.ย.: รูปฐาน + ถอนตัว, แชทในเคส/ขัดข้อง, Tutorial, ปุ่มเลือกความช่วยเหลือ, แนบรูป, พูดเป็นฟอร์ม, หน้าเคสซ้ำ, กล้อง

## 📢 อัปเดตทีม 17 พ.ย. (ฟิล์ม) — อ่านก่อนทำงาน
### URL ที่ใช้งานจริง
| อะไร | URL | หมายเหตุ |
|---|---|---|
| Dashboard (หนุน) | https://phaima-chuayma.vercel.app | ล็อกอินด้วยบัญชีทดสอบ (ฟิล์มส่งไว้ในกลุ่ม LINE · dispatcher ใช้ `/command`, หัวหน้าหน่วยใช้ `/unit`) · ทดสอบบน iPad/มือถือ |
| Backend API (อั้ม) | https://phaima-api.vercel.app/api | health: `/api/health` → `{"ok":true}` · 19 พ.ย. 20:15 = `661d618` (command-center) · ถ้าพัง ย้อนกลับ: `npx vercel rollback dpl_AbMVFDWBYPwfTjsP5jFczt2bRBdn` (= `e84670a`, 18 พ.ย.) |
| AI (classify + voice clean) | `https://wblt4vvgqu4qzkt6lwgilqm3ly0qedhr.lambda-url.ap-southeast-1.on.aws` (`/classify`, `/voice/clean`, header `x-classify-key`) | **21 พ.ย.: ใช้ตัวนี้** Lambda `phaima-ai-proxy` → AgentCore Runtime `PhaimaClassify` → Claude บน Bedrock · deploy โดยอั้มคนเดียว (`PhaimaClassify/`, `tools/aws/`) |
| ~~Classify (ดอนนี่, เดิม)~~ | https://phaima-classify.vercel.app/api/classify | **เลิกใช้ 21 พ.ย.** (ยังมี Gemini) · 20 พ.ย. 14:00 = `f00c60e` (`dpl_HjQTTh8Mfv1T1LRULJ2gx1iGT7qM`) · วิธี deploy ใหม่ดู `03_DONNIE` · เดิม: กฎล้วน ไม่ใช้ AWS · backend ใช้ผ่าน `CLASSIFY_URL` (18 พ.ย.) · deploy ด้วยมือจาก `feat/donnie-classify` |
| LINE (ฟิล์ม) | LINE OA **@586xkbmk** "ภัยมา ช่วยมา" · bot https://phaima-line.vercel.app (webhook `/api/webhook`, ฟอร์ม `/report/`) | 18 พ.ย. ใช้งานได้ · ทักแชท → ปุ่ม "แจ้งเหตุ" → ฟอร์มปักหมุด → `POST /api/cases` · ทีมรับ/ปิดเคส → LINE แจ้งผู้แจ้ง · โค้ด `line/` บน `feat/film-line-liff` · ทดสอบให้ขึ้นต้นข้อความว่า "ทดสอบ" |
| Supabase | https://ozgolnurzkgobhwvztrd.supabase.co | DB/Auth/Realtime, RLS ทุกตาราง |
| ดีไซน์ (Figma) | https://www.figma.com/design/3xcWY59h0zgV2wFSadUFTV | ชุด "Field Mock" 7 จอ · HTML ใน `docs/design/` (branch หนุน) |

### ตัดสินแล้ว
- Deploy ทั้งหมดบน **Vercel (บัญชีฟิล์ม, ฟรี)** · **ไม่ใช้ Render** · ฐานข้อมูล = **Supabase**
- ผู้ใช้หลักคือกู้ภัยที่ใช้ **iPad + มือถือ** รับเคส
- Vercel ฟรี **ไม่ build commit ของคนอื่นให้อัตโนมัติ** → push แล้วบอกฟิล์มให้ deploy หรือรอฟิล์ม merge เข้า `main`
- **19 พ.ย. 20:00: ตัด GitHub ออกจาก Vercel แล้ว** (`phaima-api`, `phaima-chuayma`) — ที่ตั้ง "ปิด deploy อัตโนมัติ" ไว้ตอนเที่ยงไม่ได้ผลจริง ทุก push ยังสร้าง deploy 2 ครั้ง (2 โปรเจกต์ผูก repo เดียวกัน) · 24 ชม. นับได้ 169 ครั้ง ใช้ได้จริงแค่ ~40 ที่เหลือ error (`phaima-api` หาโฟลเดอร์ `backend/` ไม่เจอบน branch อื่น) / ยกเลิก / บล็อก (commit ของคนที่ไม่ใช่เจ้าของบัญชี) จนโควตา 100/วันเต็มช่วง 11:40–12:50 · ตอนนี้ push ได้ตามปกติ **ไม่มี deploy และไม่มี check แดงใน PR แล้ว** · **จะขึ้นระบบ = บอกฟิล์ม** (ฟิล์มสั่ง `vercel --prod` เอง) · ไม่มีลิงก์ preview ต่อ branch ทดสอบในเครื่องด้วย `npm run dev`
- ~~**รับเคส (ตัดสิน 17 พ.ย.):** หัวหน้าทีมไหนก็กดรับได้~~ **ยกเลิก 19 พ.ย. ดูกล่องด้านบน** แต่ถ้าทีมไม่มีอุปกรณ์ที่ภัยต้องใช้ หน้าจอขึ้นป้ายเตือน + บอกทีมที่เหมาะ (ไม่บล็อก) → หนุนทำ
- **บัญชีทดสอบ (อีเมล/รหัสผ่านล็อกอิน) ส่งในกลุ่ม LINE ได้ ทุกคนต้องทดสอบ (ฟิล์ม 20 พ.ย.)** แต่อย่า commit ลง repo · key ลับ (API key, service role, Gemini) อยู่ใน Vercel เท่านั้น · **ห้ามส่ง key ในกลุ่ม** ถ้าต้องใช้ทดสอบ ขอฟิล์มตัวต่อตัว

### แต่ละคน — ดูรายละเอียดในไฟล์ของตัวเองบน branch ของตัวเอง
| ใคร | Branch | สถานะ | ต้องทำต่อ |
|---|---|---|---|
| อั้ม | `feat/aum-nestjs-backend` | **19 พ.ย. 20:15: command-center ขึ้น production แล้ว** (`661d618`, งานอั้มข้อ 1–7 + รายงานสรุป) · ESM (import ไฟล์ในโปรเจกต์ต้องลงท้าย `.js`) | รัน e2e ชุดใหม่กับ production: `E2E_API=https://phaima-api.vercel.app/api npm run e2e` แล้วรัน `supabase/scripts/cleanup_e2e.sql` · แจ้งผลในกลุ่ม · ตอบคำถาม API ของหนุน/ดอนนี่ |
| หนุน | `feat/noon-dashboard` | dashboard ขึ้น production แล้ว · ฟิล์มทดสอบจริงผ่าน 5/5 ปุ่ม | **leader-tools R1 + R2 + R5** (ทีมของฉัน, เพิ่มลูกทีม, `/join`, แก้บั๊ก, แท็บ) · รีวิว PR ของดอนนี่ที่เข้า branch หนุน |
| ดอนนี่ | `feat/donnie-classify` → `feat/donnie-dashboard` | classify ขึ้น Vercel แล้ว (18 พ.ย.) · **18 พ.ย. ฟิล์มให้ช่วยหนุนทำ frontend** | 1) แก้คำน้ำท่วม (`03_DONNIE` "งานจากฟิล์ม") 2) **frontend: R3 ขอกำลังเสริม + หมุดบนแผนที่** ใน branch ใหม่ `feat/donnie-dashboard` 3) Gemini ถ้ามีเวลา |
| ฟิล์ม | `feat/film-triage-agent`, `feat/film-line-liff` | **LINE ใช้งานได้แล้ว (18 พ.ย.)**: รับแจ้งผ่านฟอร์ม + แจ้งผู้แจ้งตอนทีมรับ/ปิดเคส | ทดสอบบนมือถือจริง · ตัดสินเรื่องค้าง · (ทีหลัง) รับข้อความ/ตำแหน่งตรงในแชทโดยไม่ต้องเปิดฟอร์ม |

### ฟีเจอร์ใหม่ 18 พ.ย.: กล้องวงจรปิดใกล้จุดเกิดเหตุ
- **งานใหม่ 18 พ.ย. (ฟิล์ม): เครื่องมือหัวหน้า** · spec `.kiro/specs/leader-tools/requirements.md` · R1 หัวหน้าจัดการทีม · R2 เพิ่มลูกทีม (ชื่อ + รหัสลูกทีม + รหัสเข้าร่วม 6 หลักใช้ครั้งเดียว ลูกทีมตั้งรหัสผ่านเอง) · R3 ขอกำลังเสริมแบบละเอียด + หมุดบนแผนที่ + ทีมอื่นกด "รับไปช่วย" · R4 กล้อง/สภาพถนน (Longdo feed, GISTDA) · R5 ปรับ UI/UX · อั้มทำ API ก่อน → หนุนต่อหน้าจอ · คำถามค้าง 3 ข้อท้าย spec
- spec: `.kiro/specs/road-cameras/requirements.md` (EARS) · ฟิล์มขอ Longdo key → อั้มทำ `GET /api/cases/{id}/cameras` → หนุนทำกล่องในหน้าเคส · ทำ**หลัง** LINE webhook + บั๊ก classify · **เดโมฟีเจอร์นี้ที่กรุงเทพฯ** (กล้องเยอะ) ด้วยเคส [DEMO] + ทีมจำลองในกรุงเทพฯ (อั้ม seed) · พื้นที่นำร่องยังเป็นเชียงใหม่

### Frontend 2 คน (18 พ.ย.) — แบ่งตามไฟล์ ห้ามแก้ไฟล์ของอีกคน
| ใคร | งาน (spec `leader-tools`) | ไฟล์ |
|---|---|---|
| หนุน | R1 ทีมของฉัน · R2 เพิ่มลูกทีม + `/join` · R5 แก้บั๊ก + โครงแท็บ/เลย์เอาต์ | `TeamPanel.tsx`, `app/join/`, `DashboardView.tsx`, `CaseCard.tsx`, `Badges.tsx`, `lib/labels.ts`, `app/globals.css` |
| ดอนนี่ | R3 ขอกำลังเสริมแบบละเอียด + หมุดบนแผนที่ + แท็บคำขอกำลังเสริม · (ทีหลัง) R4 กล่องสภาพถนน | ใหม่: `components/backup/*`, `lib/backup.ts` · แก้: `CaseMap.tsx`, ส่วนขอกำลังเสริมใน `CaseDetail.tsx` / `Sheets.tsx` |
- ดอนนี่แตก branch `feat/donnie-dashboard` จาก `origin/feat/noon-dashboard` → เปิด PR **เข้า `feat/noon-dashboard`** ให้หนุนรีวิว (ไม่เข้า main ตรง)
- ต้องแก้ไฟล์ของอีกคน (เช่น เพิ่มแท็บใน `DashboardView.tsx`) → ขอในกลุ่มก่อน ให้เจ้าของไฟล์ใส่ให้ · `lib/api.ts` แก้ได้ทั้งคู่ แต่เพิ่มฟังก์ชันใหม่ต่อท้าย ไม่แก้ของเดิม

### งานจากการทดสอบ dashboard (19 พ.ย. 10:00)
- **หนุน:** เมนู "ปิดแล้ว" (merge PR #19), จุดแดง "ใหม่" ที่การ์ด, แถบ + เสียงแจ้งเตือนเมื่อมีเคสใหม่ (Realtime)
- **ดอนนี่:** แผนที่ทั้งหมด — Longdo basemap, แก้ซูมแล้วภาพแตก, mini map แตะแล้วเต็มจอ (ย้ายงาน basemap จากหนุน)
- **อั้ม:** reseed [DEMO] ก่อนเดโม (คำสั่งเดียว), เก็บ `reason` จาก classify
- **ฟิล์ม:** ลงพื้นที่ถามพี่กู้ภัย (ความด่วน 5?, ใครเห็นพิกัด, เคสไม่มีตำแหน่ง) · LINE แบบพิมพ์ในแชทแล้วเป็นเคส (รอ spec)

### ตัดสิน 19 พ.ย.: แผนที่ = Longdo Map
- ภาพแผนที่ (dashboard + ฟอร์ม LINE) และค้นหา/หาที่อยู่จากพิกัด ใช้ **Longdo Map** · OpenStreetMap เป็นตัวสำรองตอน Longdo ล่ม · พิกัดในฐานข้อมูลไม่เปลี่ยน
- key นักศึกษาจำกัดโดเมน `phaima-line` / `phaima-chuayma` / `phaima-api` (.vercel.app) · ฟิล์มใส่ env: `LONGDO_API_KEY` (line, api), `NEXT_PUBLIC_LONGDO_KEY` (dashboard)
- งานที่ต้องแก้หลังทดสอบ LINE จริง (เคส 938465C7): ดูหัวข้อ "🗺️ จากฟิล์ม (19 พ.ย.)" ในไฟล์ของแต่ละคน — อั้ม: API รับเบอร์/ประเภทผู้แจ้ง/ที่อยู่ · ดอนนี่: summary ไทย · หนุน: หน้าเคส + แผนที่ Longdo

### ยังรอฟิล์มตัดสิน (อย่าแก้เองในโค้ด)
1. คิวเรียงด้วย `urgency` 1–5 (classify) หรือคะแนน 0–100 จากกฎ · 2. staff เห็น GPS จริงทุกเคส หรือเฉพาะทีมที่รับ
3. ขอบเขต SOS beacon

## แนวคิด
รับแจ้งขอความช่วยเหลือช่วงภัยพิบัติผ่าน LINE (OA + LIFF) → หน่วยกู้ภัยรับเคส/ประสานงานผ่าน Web Dashboard
นำร่องเชียงใหม่ · งบ ฿0–1,000 (free tier เท่านั้น)

## Tech stack
Next.js (App Router, route handlers) + Tailwind + shadcn/ui · Vercel · Supabase (DB/Auth/Realtime/RLS)
LINE Messaging API + LIFF · Amazon Bedrock (Claude) ผ่าน AgentCore Runtime `PhaimaClassify` + keyword fallback (21 พ.ย.: เดิมใช้ Gemini เอาออกแล้ว) · Leaflet + OSM

## Roles
- **leader**: ดูเคส, รับเคส, ขอกำลังเสริม, เข้าร่วมเคสหน่วยอื่น, มอบงาน, ปิดเคส
- **member**: ดูเคส (รับไม่ได้), อัปเดตงานที่ได้รับมอบ

## Status flow
`pending → accepted → in_progress → done`
- accept: leader คนแรก → หน่วยนั้นเป็น lead (`case_units.role='lead'`)
- backup/assign → `in_progress` · ปิดเคสได้เฉพาะ leader ของ lead unit

## Data model (Supabase) — **Source of truth: อั้ม**
```
units(id, name, zone, lat, lng, phone)
members(id, unit_id, name, phone, role['leader'|'member'], auth_user_id)
cases(id, line_user_id, message, hazard, urgency int 1-5, people int, vulnerable text[],
      lat, lng, status, lead_unit_id, needs_backup bool, backup_note, created_at)
case_units(id, case_id, unit_id, role['lead'|'support'], joined_by, joined_at)  UNIQUE(case_id, unit_id)
case_assignments(case_id, member_id, unit_id, assigned_at)
case_updates(case_id, member_id, unit_id, note, created_at)
```
กฎ: กันรับซ้ำ `UPDATE cases SET ... WHERE id=$1 AND status='pending'` (0 rows → 409)
accept/join ได้เฉพาะ `members.role='leader'` — เช็กทั้ง API **และ** RLS

## API contract — **ห้ามเปลี่ยนโดยไม่แจ้งในกลุ่ม + แก้ไฟล์นี้**
| Method | Path | ใคร | Body | Response |
|---|---|---|---|---|
| POST | /api/line/webhook | LINE | LINE event | 200 |
| POST | /api/cases | LIFF/webhook | `{line_user_id,message,lat,lng,people?,vulnerable?}` | `Case` 201 |
| GET | /api/cases?status= | dashboard | – | `Case[]` (+units) |
| POST | /api/cases/{id}/accept | leader | – | `Case` / 409 / 403 |
| POST | /api/cases/{id}/backup | lead leader | `{backup_note}` | `Case` |
| POST | /api/cases/{id}/join | leader หน่วยอื่น | – | `CaseUnit` / 409 |
| POST | /api/cases/{id}/assign | lead/support leader | `{member_id}` | `Assignment` |
| POST | /api/cases/{id}/updates | member/leader ในเคส | `{note}` | `Update` |
| POST | /api/cases/{id}/close | lead leader | – | `Case` (done) |

Error format: `{ "error": "message", "code": "NOT_LEADER|ALREADY_TAKEN|NOT_FOUND|..." }`

## Classify output (ดอนนี่ → ใช้โดยฟิล์ม/อั้ม)
```json
{"hazard":"flood|earthquake|fire|landslide|other","urgency":1,"people":3,"vulnerable":["child","elderly"],"summary":"..."}
```
ฟังก์ชัน: `lib/classify.ts` → `export async function classify(text: string): Promise<Classification>` (ห้าม throw — fallback keyword เสมอ)

## LINE notify (ฟิล์ม → เรียกจาก API ของอั้ม)
`lib/line.ts` → `notifyVictim(lineUserId: string, text: string): Promise<void>`
- accept: "หน่วย {X} รับเรื่องแล้ว กำลังเดินทาง"
- join: "มีหน่วย {Y} มาช่วยเพิ่ม"
- done: "ปิดเคสแล้ว ขอให้ปลอดภัย"

## Folder structure (ตกลงร่วมกัน)
```
app/(dashboard)/...        หนุน
app/liff/report/page.tsx   ฟิล์ม
app/api/line/webhook       ฟิล์ม
app/api/cases/**           อั้ม
lib/supabase/*  types.ts   อั้ม
lib/classify.ts            ดอนนี่
lib/line.ts                ฟิล์ม
supabase/migrations, seed.sql   อั้ม / ดอนนี่(seed)
```

## URL ที่ใช้งานจริง (อัปเดต 17 พ.ย.)
| อะไร | URL | หมายเหตุ |
|---|---|---|
| Backend API (NestJS) | https://phaima-api.vercel.app/api | Vercel `phaima-api`, Root `backend` · health: `/api/health` |
| Dashboard (แอปของหนุน) | https://phaima-chuayma.vercel.app | Vercel `phaima-chuayma` · ขึ้น production 17 พ.ย. จาก `feat/noon-dashboard` (Hobby ไม่ build commit ของคนอื่น → ฟิล์มสั่ง deploy) · mock ดีไซน์เดิมดูใน Figma หรือ `docs/design/` |
| Supabase | https://ozgolnurzkgobhwvztrd.supabase.co | DB/Auth/Realtime |
| Figma | https://www.figma.com/design/3xcWY59h0zgV2wFSadUFTV | ชุด "Field Mock" 7 จอ (iPad + มือถือ) |

Deploy ทั้งหมดอยู่บน **Vercel (บัญชีฟิล์ม, Hobby)** · **ไม่ใช้ Render** · key ลับ (`SUPABASE_SERVICE_ROLE_KEY`, `INTAKE_API_KEY`, `RELAY_API_KEY`) ฟิล์มใส่ใน Vercel แล้ว ห้ามส่งในกลุ่ม ถ้าต้องใช้ทดสอบให้ขอฟิล์มตัวต่อตัว

## ENV (.env.local — ฟิล์มดูแลบน Vercel, ห้าม commit)
`NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,
LINE_CHANNEL_SECRET, LINE_CHANNEL_ACCESS_TOKEN, NEXT_PUBLIC_LIFF_ID`
backend (`phaima-api`) เพิ่ม: `CLASSIFY_URL` (= Lambda `phaima-ai-proxy` `/classify`), `CLASSIFY_KEY` (ค่าลับ ส่งตัวต่อตัว), `CLASSIFY_TIMEOUT_MS` (ไม่ใส่ = 12 วินาที)
**21 พ.ย.: ไม่ใช้ Gemini แล้ว** (กติกา: AI ทุกครั้งต้องผ่าน Amazon Bedrock) · ลบ `GEMINI_API_KEY` ออกจาก Vercel ทุก project · AI อยู่ที่ AgentCore Runtime `PhaimaClassify` (ap-southeast-1)

## Checkpoints
- [ ] **18:00** LIFF แจ้งเหตุ → เคสขึ้น Dashboard → หัวหน้ากดรับ → LINE แจ้งกลับ
- [ ] **00:00** เดโมน้ำท่วมทั้งหมู่บ้าน (หน่วย A รับ → ขอเรือ → หน่วย B เข้าร่วม)
- [ ] **04:00** Feature freeze (หลังจากนี้แก้บั๊ก/สไลด์เท่านั้น)

## ฉากเดโม
"ติดอยู่บนหลังคา น้ำท่วม มีเด็ก 2 คน" + location → AI: flood, urgency 5 → ขึ้นแผนที่
→ หน่วย A รับ → LINE แจ้งชาวบ้าน → A ขอเรือ → หน่วย B เข้าร่วม → แผนที่แสดง 2 หน่วยในเคสเดียว

## Blockers board (ใครติด เขียนที่นี่)
| เวลา | ใคร | ติดอะไร | รอใคร | สถานะ |
|---|---|---|---|---|
| 15 พ.ย. | อั้ม | backend ย้ายจาก Next.js route handlers ไป NestJS (`backend/`, prefix `/api`, path/body เหมือน contract เดิม) · `POST /api/cases` ต้องส่ง header `x-intake-key` · dashboard ส่ง `Authorization: Bearer <supabase token>` · schema ใช้ `teams`/`team_id` แทน `units`/`unit_id` → ต้องแก้ Tech stack, Data model, Folder structure ในไฟล์นี้ | ฟิล์ม (อนุมัติ + แก้ไฟล์นี้) | รอ |
| 16 พ.ย. | ฟิล์ม | ไฟล์นี้กับ `AGENTS.md` ขัดกัน 3 เรื่อง: (1) คิวเรียงด้วย `urgency` 1–5 จาก AI vs คะแนน 0–100 จาก rules (2) staff เห็น GPS จริงทุกเคส vs เฉพาะทีมที่รับ (3) leader คนแรกกดรับ vs ระบบแนะนำทีมที่มีอุปกรณ์ตรงแล้วคนยืนยัน · รายละเอียด: `02_AUM_backend.md` → "Review 16 พ.ย." · **ระหว่างนี้ห้ามเปลี่ยน API contract** | ทั้งทีม (ฟิล์มตัดสิน) | รอ |
| 17 พ.ย. | อั้ม | **แจ้งเพิ่ม API (ไม่แก้ของเดิม)** ตาม submission M4/M7/M12: `GET /api/merge-suggestions`, `POST .../:id/confirm|reject`, `POST /api/cases/:id/unmerge`, `GET /api/cases/screening`, `POST /api/cases/:id/clear-review`, `GET|POST /api/hazard-zones`, `POST /api/hazard-zones/:id/end`, `GET /api/hazard-profiles` · `GET /api/cases` ไม่แสดงเคสที่ถูกรวมแล้ว · รายละเอียด `backend/FRONTEND_GUIDE.md` §8b | ฟิล์ม (รับทราบ + deploy), หนุน (หน้าจอ) | รอ |
| 2026-11-20 | ดอนนี่ → อั้ม | **ขอสำหรับทดสอบหน้าจอฝั่งหน่วย (`/unit`, `feat/donnie-dispatch`) กับ API จริง:** (1) บัญชี dispatcher ทดสอบ 1 + บัญชีหัวหน้า **"หน่วยทดสอบ"** แยกจากหน่วยจริง (ชื่อลงท้าย "(ทดสอบ)", คน 4, เรือ 2) ส่งรหัสตัวต่อตัว ห้ามส่งในกลุ่ม (2) **มีฐานข้อมูล dev/staging ไหม** ถ้ามีจะใช้อันนั้นแทน · ถ้าใช้ฐานจริง: ดอนนี่ใช้เฉพาะหน่วยทดสอบ เคสขึ้นต้น `[DEMO]` ไม่มี LINE id/เบอร์/ชื่อจริง พิกัดจำลอง ไม่แตะเคสหรืองานของคนอื่น ไม่รัน migration และปิดทุกงานด้วย complete แล้วเขียน code เคส + dispatch id ลง Log ให้อั้มลบ/ซ่อน | อั้ม | อั้ม 19 พ.ย.: ไม่มี staging ใช้ production ตัวเดียว · บัญชีทดสอบส่งตัวต่อตัว · รอยืนยันว่าเป็น "หน่วยทดสอบ" แยกจากหน่วยจริง |
| 2026-11-20 | ดอนนี่ → อั้ม | **ข้อเสนอ: เวลา server สำหรับนับถอยหลัง 3 นาที** · หน่วยยังไม่มีทางรู้เวลา server ก่อนกดรับ (`GET /api/dispatches` ไม่มีเวลา, header `Date` ข้าม origin อ่านไม่ได้) ถ้านาฬิกามือถือเพี้ยน ตัวนับก็เพี้ยน · ขอ `GET /api/health` → `{ "ok": true, "now": "<ISO>" }` (เพิ่ม field ไม่ทำของเดิมพัง) diff: `health() { return { ok: true, now: new Date().toISOString() }; }` ใน `backend/src/app.module.ts` · ระหว่างรอ: หน้า `/unit` ประมาณจาก `created_at` ตอนได้ event Realtime ของงานใหม่ หรือใช้นาฬิกาเครื่อง และติดป้าย "เวลาโดยประมาณ" | อั้ม | แก้แล้ว `d12efb4` (`/api/health` → `{ok, now}`) · **ขึ้นแล้ว** (ฟิล์มเช็ก 20 พ.ย.: `https://phaima-api.vercel.app/api/health` ตอบ `now`) · `/unit` ใช้ `now` ได้เลย · ปิด |
| 2026-11-20 | ดอนนี่ → อั้ม | **บั๊ก: อุปกรณ์ "เหลือ" กลับมาเต็มตอนหน่วยกำลังนำส่ง** · `_equipment_left` (migration `20261119060000_command_center.sql`) นับที่ใช้อยู่เฉพาะ `status in (accepted, en_route, on_scene, problem)` ไม่มี `transporting` แต่ `_capacity` นับคนรวม `transporting` · ทำซ้ำ: หน่วยมีเรือ 3 → รับงานส่งเรือ 1 → `GET /api/team` ได้ `boat left 2` → `POST /api/dispatches/:id/status {"status":"transporting"}` → `GET /api/team` ได้ `boat left 3` (ควรเป็น 2) และ `capacity.label` ใน `teams-eta` เป็น "เรือ 3/3" ทั้งที่เรือยังอยู่นอกฐาน → ศูนย์อาจมอบเรือที่ไม่มีจริง · แก้ใน migration ใหม่: เพิ่ม `transporting` ใน `used` ของ `_equipment_left` · ดอนนี่ไม่ได้แก้ SQL | อั้ม | แก้แล้ว ขึ้น DB แล้ว (`20261119080000_fix_transporting.sql`, `d12efb4`) · อั้มแก้ `close_case` + `withdraw_team` ที่ไม่นับ transporting ไปด้วย |
| 2026-11-20 | ดอนนี่ → หนุน | **ข้อเสนอ (ไม่ได้แก้ไฟล์หนุน):** (1) ลิงก์/แท็บ "งานจากศูนย์" ไป `/unit` ใน `DashboardView.tsx` เฉพาะหัวหน้า (2) ป้ายแดง "มีงานใหม่จากศูนย์" เมื่อมีแถว `case_dispatches` ของทีมเราที่ `status = offered` (Realtime `case_dispatches` filter `team_id=eq.<ทีม>`) (3) `package.json` เพิ่ม `"test": "node --test lib/*.test.mjs"` · หน้า `/unit` เป็นไฟล์ใหม่ของดอนนี่ทั้งหมด (`app/unit/`, `components/dispatch/*`, `lib/dispatch*.ts`, `lib/gps-sender.ts`) | หนุน | รอ |
| 2026-11-20 | ดอนนี่ → ฟิล์ม | ปุ่ม **"ส่งเข้ากลุ่มหน่วย"** (`liff.shareTargetPicker`) ใช้ได้เฉพาะในหน้า LIFF ของฟิล์ม · หน้า `/unit` (dashboard ไม่ใช่ LIFF) มีแค่ "คัดลอกลิงก์ภารกิจ" + ลิงก์แชร์ LINE ธรรมดาเป็นทางสำรอง · ถ้าจะให้หัวหน้ากดจาก `/unit` แล้วเปิดหน้า LIFF ของฟิล์มพร้อม `mission_url` บอก URL ที่ต้องเปิดได้ | ฟิล์ม | **ฟิล์มตัดสินแล้ว (19 พ.ย.): ไม่ใช้ `shareTargetPicker` และไม่ส่งเข้า LINE อัตโนมัติ** (เปลือง quota OA) · หัวหน้ากด "คัดลอกลิงก์ภารกิจ" ใน `/unit` แล้ววางในกลุ่ม LINE ของหน่วยเอง · ไม่ต้องทำหน้า LIFF เพิ่ม · ปิด |
| 2026-11-20 | ดอนนี่ | งานเสียง (STT + /api/voice/clean) พักถึงหลัง 22 พ.ย. โค้ดอยู่ที่ `feat/donnie-voice` และ `feat/donnie-voice-line` | – | พัก |
| 2026-11-20 | ดอนนี่ → ฟิล์ม | **ดอนนี่รับงาน backend ทั้งหมดแล้ว (ทีมตัดสิน 20 พ.ย.)** · branch `feat/donnie-backend` (แตกจาก `feat/aum-nestjs-backend` `efc221a`) ไม่แตะ branch อั้ม · ทำแล้ว: `GET /api/line/latest-case/:line_user_id` (`804956a`) สำหรับปุ่ม rich menu "ติดตามความช่วยเหลือ" · header `x-intake-key` · ตอบ 200 `{code, status, hazard_type, created_at, closed_at, closed, track_url}` (เคสล่าสุดของ LINE user นั้น ไม่มีข้อความ/เบอร์/พิกัด) · 404 ถ้าไม่มีเคสหรือปิดเกิน 7 วัน · `track_url` ต้องตั้ง env `TRACK_BASE_URL` บน phaima-api (ตั้งไว้แล้ว) · ฟิล์มจะเรียกจากบอทเมื่อกดปุ่ม: ตอบข้อความ + ปุ่มเปิด `track_url` · **ยังไม่ได้ push / deploy · ยังไม่ได้ทดสอบกับฐานข้อมูลจริง** (ไม่มี service role key ในเครื่องดอนนี่ และไม่ควรมี) · ใครรัน migration / deploy backend: ต้องมีคนถือ key (อั้มหรือฟิล์ม) · endpoint นี้ไม่มี migration | ฟิล์ม (ตัดสินว่าจะเรียกใช้) | รอ |
| 2026-11-20 | ดอนนี่ → ฟิล์ม | **ปุ่มไมค์ในฟอร์ม: เพิ่ม 3 บรรทัดใน `line/public/report/index.html` (ฟิล์มเป็นคนตัดสิน** รับเข้า `feat/film-line-liff` หรือเขียนเอง) · ดูได้ที่ `feat/donnie-voice-line` merge `a847c12` (ฟอร์มของฟิล์มครบทุกบรรทัด) + แก้ `2706721` · 3 บรรทัด: (1) `<div id="voice"></div>` ก่อน `<textarea id="message">` (2) `window.dispatchEvent(new CustomEvent('report-token', { detail: token }));` ต่อจาก `token = d.t;` ใน `signInWithLine()` (3) `<script type="module" src="voice.js"></script>` ก่อน `</body>` (ต้องเป็น module เพราะ import `segmenter.js`) · **ทำไมต้องมีบรรทัด token:** เปิดฟอร์มผ่าน LIFF ไม่มี `?t=` ใน URL token อยู่ในตัวแปรของฟิล์ม ปุ่มไมค์จึงไม่มี token ยิง `/api/transcribe` แล้วได้ 401 ทุกครั้ง (เป็นต้นเหตุบั๊ก "ปุ่มเสนอกรอกไม่ขึ้น" ด้วย) · ไม่มี token ปุ่มขึ้น "กำลังเตรียม…" และไม่ยิง API · โค้ดไมค์ทั้งหมดอยู่ในไฟล์ของดอนนี่ (`voice.js`, `voice-core.js`, `segmenter.js`, `voice.css`, `api/transcribe.js`, `api/voice-clean.js`, `lib/voice-proxy.js`) | ฟิล์ม (ตัดสิน) | รอ |
| 2026-11-20 | ดอนนี่ → ฟิล์ม | **deploy งานเสียงได้วันไหน?** (คืนนี้ / 21 / เช้า 22) · ระหว่างนี้ดอนนี่วางแผนตาม "deploy ครั้งเดียวเช้า 22": ทุกอย่างพร้อมและผ่านเทสต์ในเครื่องภายในเย็น 21 · ต้อง deploy: (1) **phaima-line** (ปุ่มไมค์ `public/report/voice.js` + proxy `api/transcribe.js`, `api/voice-clean.js`) (2) **phaima-classify** (`api/voice/clean.py`) · env (ชื่อเท่านั้น): phaima-line → `WHISPER_URL`, `STT_SHARED_SECRET`, `INTAKE_API_KEY` · phaima-classify → `INTAKE_API_KEY`, `GEMINI_API_KEY` (มีแล้ว) · ค่าลับดอนนี่ให้ตัวต่อตัว · เช็กลิสต์ deploy + curl จะตามมาในแถวนี้ | ฟิล์ม | รอ |
| 2026-11-20 | ดอนนี่ → ฟิล์ม | **ลำดับงานเปลี่ยน:** ดอนนี่กลับมาทำ "พูดเป็นฟอร์ม" (Whisper) ก่อน 22 พ.ย. · หน้า `/unit` (`feat/donnie-dispatch`) ทำไปถึง: ครบทุกไฟล์ตามแผน (การ์ดงานจากศูนย์ + นับถอยหลัง, รับ/ปฏิเสธ, ปุ่มสถานะ, ขัดข้อง, จบงาน + ปลายทาง, ส่ง GPS ทุก 12 วิ) เทสต์ 20/20 + build ผ่าน · **ยังไม่ได้ทดสอบจริง** (รอหน่วยทดสอบ + เคส [DEMO] จากอั้ม) · ยังไม่ push · งานเสียงอยู่ที่ `feat/donnie-voice` (STT + `/api/voice/clean`) และ `feat/donnie-voice-line` (ปุ่มไมค์) | ฟิล์ม (รับทราบ) | กำลังทำ |
| 2026-11-20 | ดอนนี่ → ฟิล์ม | หน้าติดตามแบบ Grab: มีตัวอย่างให้ดู (**ตัวอย่างเท่านั้น ห้าม merge** ถูกแทนด้วย dispatch API ของอั้มแล้ว) · branch `feat/donnie-tracking`: `app/track/[token]/page.tsx` + `components/track/TrackScreen.tsx` (สถานะเป็นขั้น + เวลา, "อีก X.X กม. · ประมาณ Y นาที", ป้าย "ระยะเส้นตรง"), `components/track/TrackMap.tsx` (หมุดผู้ประสบภัย + หมุดหน่วยเลื่อนลื่น + เส้นทาง), `lib/map-live.ts` (ไอคอนเรือ/รถ + `glideTo`), `lib/basemap.ts` (Longdo + OSM สำรอง), ดูแบบจำลองที่ `/preview/track?v=boat` · branch `feat/donnie-tracking-api`: `backend/src/tracking/eta.ts` (เรือ = เส้นตรง, รถ = ตามถนน, ETA จากความเร็วสมมติ) | ฟิล์ม (ดูเป็นตัวอย่าง) | ฟิล์มทำหน้า `/track/` ของผู้แจ้งเองแล้ว (`14b268b` บน `feat/film-line-liff`, ใช้ `GET /api/track/:token` ของอั้ม) · ขอบคุณสำหรับตัวอย่าง · ปิด |
| 17 พ.ย. | หนุน | เอกสารนี้ยังเขียน schema เก่า (`units`, `hazard`, `lead_unit_id`, `backup_note`) แต่ DB จริงตาม migration `20261115000000_init.sql` ใช้ `teams`, `hazard_type`, `lead_team_id`, `backup_reason` (API body ยังเป็น `backup_note`) ช่วยแก้ section "Data model" | อั้ม/ฟิล์ม | เปิด |
| 17 พ.ย. | หนุน | `case_sources` และ `audit_log` client อ่านไม่ได้ (RLS) → timeline แสดง "รับเคส/มอบงาน" ไม่ได้ ต้องการให้ backend เพิ่มแถวใน `case_updates` ตอน accept/assign หรือเปิด view อ่านอย่างเดียว | อั้ม | เปิด |
| 17 พ.ย. | หนุน | ไม่มี API ตั้ง `case_units.arrived_at` / `completed_at` ของทีมเสริม ("ถึงจุด 13:18", "ทีม 4 ยังไม่ได้กดเสร็จ" ในดีไซน์) | อั้ม | เปิด |
| 17 พ.ย. | หนุน | `cases.vulnerable` เป็น `text[]` ไม่มีจำนวน ดีไซน์ต้องการ "เด็ก 2" ตอนนี้โชว์แค่ชนิด | อั้ม/ดอนนี่ | เปิด |
| 17 พ.ย. | หนุน | เคส SOS จาก beacon ไม่มี `address` (ดีไซน์โชว์ "ซ.วัดอุโมงค์") ตอนนี้โชว์พิกัด | อั้ม | เปิด |
| 18 พ.ย. | หนุน | **หน้า "เพิ่มลูกทีม" พร้อมแล้ว รอ API** `POST /api/team/members` body `{name, phone, email, role}` → 201 `Member` · 403 `NOT_LEADER` (สร้าง auth user ด้วย service role + ส่งอีเมลเชิญ + insert `members` ด้วย `team_id` ของหัวหน้า) · ตอนนี้ได้ 404 → UI ขึ้น "ยังไม่มี API" (ดู `lib/api.ts`) | อั้ม | เปิด |
| 18 พ.ย. | หนุน | ตำแหน่ง + ขั้นของลูกทีมตอนนี้ส่งเป็น `case_updates` (note `ตำแหน่งล่าสุด: lat, lng` และ 4 ขั้นมาตรฐาน) ใช้ได้กับ API ปัจจุบัน · ถ้าจะทำจริงควรมี field (`case_assignments.step`, `members.last_lat/lng/at`) แล้วแก้ที่เดียวใน `lib/progress.ts` | อั้ม/ฟิล์ม | เปิด |
| 18 พ.ย. | หนุน | ลูกทีมเห็นทุกแท็บเหมือนหัวหน้า (คิว/ขอกำลังเสริม/ทีมเรา/แผนที่) แต่กดรับ/เข้าร่วมไม่ได้ ตามที่ทีมขอ · เกี่ยวกับเรื่องรอตัดสิน "staff เห็นพิกัดจริงทุกเคสไหม" ถ้าฟิล์มตัดสินว่าไม่ ต้องปิดที่ RLS ไม่ใช่แค่ UI | ฟิล์ม | รอตัดสิน |
| 17 พ.ย. | หนุน | ~~ต้องรู้ URL ของ API~~ ได้แล้ว `https://phaima-api.vercel.app/api` · เหลือ: `CORS_ORIGINS` ยังไม่มี `http://localhost:3000` (preflight ไม่คืน `access-control-allow-origin`) ทดสอบปุ่มบนเครื่องไม่ได้ | ฟิล์ม | ปิดแล้ว (ฟิล์มเพิ่ม localhost + preview ใน CORS 17 พ.ย.) |
| 19 พ.ย. | Kiro (ช่วยหนุน/ฟิล์ม) | **แจ้งดอนนี่:** branch `feat/kiro-ui-longdo` แก้ `components/CaseMap.tsx` (ไฟล์ของดอนนี่): เปลี่ยน tile เป็น `addBaseLayer` (`lib/basemap.ts` Longdo + fallback OSM), เพิ่มชั้นหมุดกล้อง + ปุ่มเต็มจอ ช่วยดูก่อน merge · branch นี้รวม PR #19 (`/closed`) ไว้ด้วย · **แจ้งหนุน:** รวมแถบแจ้งเตือนเคสใหม่ + โลโก้/แถบบน + แก้มือถือ · **แจ้งอั้ม:** หมุดกล้องเรียก `GET /api/cases/:id/cameras` (ตรงกับ `feat/aum-nestjs-backend`) ถ้าล่มใช้กล้องจำลอง (ติดป้ายชัด) · `image_url` ที่เป็น `http://` หน้า HTTPS โหลดไม่ได้ ต้อง proxy · **อัปเดต 19 พ.ย.:** คิวรอรับเรียง**ความด่วนก่อน** (ตามที่ฟิล์มตัดสิน) + ปุ่มสลับ "เวลารอ (รอน้อย → มาก)" · แผนที่เล็กในหน้าเคสเลื่อน/ซูมได้ · มีกล่อง "กล้องจราจรใกล้จุดเกิดเหตุ" ในหน้าเคส (กล้องจริงที่ไม่มีภาพ = ปุ่มลิงก์ `view_url` เปิดแท็บใหม่ ตามฟิล์ม; กล้องจำลองเปิดภาพในแอป) · ข้อความผู้แจ้งเป็นสีดำ · เสียง/แจ้งเตือนระบบปลดล็อกเองตอนแตะหน้าจอครั้งแรก ไม่มีปุ่ม (ต่างจากที่ฟิล์มเขียนว่า "ขอด้วยปุ่ม" ฟิล์มช่วยยืนยัน) · แจ้งเตือนเคสใหม่เป็นการ์ดมุมขวาบน | ดอนนี่/หนุน/อั้ม | เปิด (ยังไม่ได้เปิด PR: token ของ Kiro มองไม่เห็น repo นี้) |
| 19 พ.ย. | Kiro (ความเห็นกู้ภัยตัวจริง) | สรุปความเห็น 15 ข้อ + สิ่งที่ทำแล้ว/ต้องมีเพิ่ม/ต้องตัดสินใจ อยู่ที่ ``.kiro/specs/field-feedback/requirements.md`` · **ต้องตัดสินใจ:** (1) โมเดล กอ.→สถานี→ทีม + role operator (2) ความเป็นส่วนตัวของลิงก์ติดตามทีมสำหรับผู้ประสบภัย · **ต้อง API เพิ่ม (อั้ม):** ตำแหน่งสดของสมาชิก (ตอนนี้ลง ``case_updates`` ทุก 20 วิ), ข้อความ กอ.→ทีม, ``closure_reports``, ``GET /cases/nearby``, ``GET /track/:token``, ที่เก็บรูป ``case_photos``, endpoint แจ้งเหตุสาธารณะ · ``GET /cases/:id/cameras``, ``/team``, ``/backup-requests`` ยังได้ 404 บน production (branch ``feat/aum-nestjs-backend`` ยังไม่ deploy) | ฟิล์ม/อั้ม/ดอนนี่ | เปิด |
| 2026-11-15 | ดอนนี่ | `00_PROJECT.md` ยังเขียน stack เป็น Gemini/Supabase และ `lib/classify.ts` แต่ classify จริงอยู่ที่ `phaima/classify.py` (Bedrock, Python/Strands) · output มี `urgency_reasons`, `people` เป็น null ได้, hazard มี 8 ค่า (เพิ่ม wildfire_haze, storm, medical) ไม่ใช่ 5 · ขอให้ฟิล์มแก้ไฟล์นี้ + ตกลง enum กับอั้ม/หนุน | ฟิล์ม (เจ้าของ 00_PROJECT) | รอ |
| 2026-11-15 | ดอนนี่ | ข้อเสนอ: ต่อ `classify_hazard` (phaima/classify.py) เข้า `rescue/tools.py` TOOLS · `tools.py` เป็นไฟล์ของฟิล์ม ดอนนี่ไม่ได้แก้ · รายละเอียด + diff อยู่ใต้ตารางนี้ | ฟิล์ม (ตัดสิน) | รอ |

### ข้อเสนอ (ดอนนี่ → ฟิล์ม): `classify_hazard` เป็น tool ตัวแรกของ agent
ยังไม่ได้แก้ `rescue/` เลย ฟิล์มเลือกได้: รับตามนี้ / แก้ / ไม่รับ

**ทำไม:** ตอนนี้ agent "ตัดสินประเภทภัยเอง" (prompt ข้อ R1.1) · `classify_hazard` ให้ hazard จาก Bedrock พร้อมกฎสำรองที่ทดสอบแล้ว (seed 30/30) และทำงานได้แม้ Bedrock ล่ม

**หลัก 3 ข้อ**
1. **hazard 8 ค่า แต่ `hazard_profiles.json` มีแค่ `flood` / `earthquake`:** ถ้า hazard ไม่มี profile → agent ต้องบอกหัวหน้าทีมตรง ๆ ว่า "ยังไม่มีเกณฑ์ให้คะแนนภัยนี้ ส่งต่อให้คนตัดสิน" และ **ไม่เรียก** `score_case` / `suggest_team` (ตรงกับ R2.4 ที่ปฏิเสธ hazard ที่ไม่รู้จักอยู่แล้ว)
2. **`urgency` / `vulnerable` / `people` ของ classify เป็น "สิ่งที่อ่านได้จากข้อความ" ไม่ใช่คะแนน:** ให้ agent ใช้เป็นตัวช่วยเติมอาร์กิวเมนต์ของ `score_case` (เช่น `vulnerable` ไม่ว่าง → ต้องถามหรือกรอก `vulnerable_people` ให้ครบ; `people` = null → ถามจำนวนคน) · **ห้ามแสดง `urgency` 1–5 เป็นคะแนนที่สองข้างคะแนน 0–100** คะแนนมีที่มาเดียวคือ `score_case`
3. **classify ไม่ตัดสินอะไร:** ไม่เลือกทีม ไม่มอบหมาย · ผลบอก `via bedrock` หรือ `via keyword` ให้หัวหน้าทีมเห็นว่าใช้อะไรอ่าน

**ทางเลือกที่พิจารณา:** (ก) ส่งผล classify ให้ agent แบบเต็ม — ง่าย แต่เสี่ยงให้ agent อ้าง urgency เป็นคะแนน · (ข) ส่งแค่ hazard + ข้อเท็จจริงที่อ่านได้ โดยตัด `urgency` ออก — ปลอดภัยกว่า แนะนำ **(ข)**

**diff ที่เสนอ** (ยังไม่ได้ใช้ · ต้องแก้ R4.4 ใน `test_tools.py` ด้วย ดู diff ที่ 3)
```diff
--- a/rescue/tools.py
+++ b/rescue/tools.py
@@
 from strands import tool
 from rescue import rules
+from phaima.classify import classify_text
@@
+@tool
+def classify_hazard(message: str) -> str:
+    """Read the hazard type and the facts a help message states. Call this first. It does NOT score the case.
+    Args:
+        message: The help request exactly as written.
+    """
+    d = classify_text(message)  # Bedrock first, keyword rules if Bedrock is slow, down or answers outside the list
+    profiles = rules.load_config()["profiles"]
+    facts = {"vulnerable_groups_mentioned": d["vulnerable"], "people_mentioned": d["people"]}  # read from text, not a score
+    if d["hazard"] not in profiles:
+        return (f"hazard: {d['hazard']} ({d['label_th']}) via {d['method']} · ยังไม่มีเกณฑ์ให้คะแนนภัยนี้ "
+                f"(มีแค่ {', '.join(profiles)}) · อย่าเรียก score_case / suggest_team · ส่งต่อให้หัวหน้าทีมตัดสิน · facts: {facts}")
+    return f"hazard: {d['hazard']} ({d['label_th']}) via {d['method']} · ต่อไปเรียก hazard_questions('{d['hazard']}') · facts: {facts}"
@@
-TOOLS = [hazard_questions, find_location, score_case, suggest_team]
+TOOLS = [classify_hazard, hazard_questions, find_location, score_case, suggest_team]
```
```diff
--- a/rescue/prompts.py
+++ b/rescue/prompts.py
@@
-    "First decide the hazard (flood or earthquake) and call hazard_questions to get the allowed keys. "  # R1.1
+    "First call classify_hazard with the message. If it says there is no scoring profile for that hazard, tell the "
+    "leader so in Thai, do not call score_case or suggest_team, and hand the case to the leader. "
+    "Otherwise call hazard_questions for that hazard to get the allowed keys. "  # R1.1
+    "facts from classify_hazard are hints read from the text: use them to fill score_case, never show them as a score. "
```
```diff
--- a/tests/test_tools.py
+++ b/tests/test_tools.py
@@ def test_r4_4_agent_has_no_assign_tool():
-    assert names == {"hazard_questions", "find_location", "score_case", "suggest_team"}
+    assert names == {"classify_hazard", "hazard_questions", "find_location", "score_case", "suggest_team"}
     assert not any("assign" in n or "confirm" in n for n in names)
+
+def test_classify_hazard_without_a_profile_hands_over(monkeypatch):
+    monkeypatch.setenv("PHAIMA_OFFLINE", "1")
+    out = tools.classify_hazard("ไฟไหม้บ้าน")
+    assert "ยังไม่มีเกณฑ์" in out and "urgency" not in out
+
+def test_classify_hazard_with_a_profile_points_to_hazard_questions(monkeypatch):
+    monkeypatch.setenv("PHAIMA_OFFLINE", "1")
+    out = tools.classify_hazard("น้ำท่วมถึงอก")
+    assert "hazard_questions('flood')" in out and "urgency" not in out
```
**ลองแล้วใน worktree ชั่วคราว (ไม่ได้ commit):** ใช้ทั้ง 3 diff แล้ว `PHAIMA_OFFLINE=1 uv run pytest -q` ผ่าน 153 ข้อ (เดิม 151 + ใหม่ 2) · R4.4 ต้องแก้ชุดชื่อ tool ที่คาดไว้ตามด้านบน แต่เงื่อนไข "ไม่มี tool ที่ assign/confirm" ยังเหมือนเดิม
ผลข้างเคียง: `rescue/` จะ import `phaima/` (ต้องอยู่ใน repo เดียวกัน ซึ่ง merge แล้วบน `feat/donnie-classify`) · agent เรียก Bedrock เพิ่ม 1 ครั้งต่อเคส (ถ้า Bedrock ล่ม ใช้กฎ ไม่ช้าเกิน ~11 วินาที: connect 3 + read 8)
