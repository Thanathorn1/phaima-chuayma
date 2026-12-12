# สรุป session: Backend ส่วน 02 (อั้ม) · ภัยมา-ช่วยมา (RescueLink)

> ช่วงเวลา: 19 พ.ย. ค่ำ – 21 พ.ย. เช้า 2026 · ต่อจาก session 18–19 พ.ย.
> Repo: https://github.com/F1lmw8/phaima-chuayma
> โฟลเดอร์ในเครื่อง: `C:\Users\Miles\Desktop\hackathon\phaima-chuayma` (ตอนนี้ใน `Desktop\hackathon` มีโฟลเดอร์นี้โฟลเดอร์เดียว)
> เอกสารนี้ไม่มี key หรือรหัสผ่าน ห้ามเติมลงไป

---

## 1. สถานะตอนนี้

| เรื่อง | สถานะ |
|---|---|
| Backend `feat/aum-nestjs-backend` | ✅ push แล้ว `34432c0` · build ผ่าน · unit test 43/43 |
| Dashboard แชทเคส `feat/aum-case-chat` | ✅ push แล้ว `a427ad9` · test 23/23 · tsc + eslint ผ่าน · `next build` ผ่าน |
| LINE รูป/วิดีโอ `feat/aum-line-media` | ✅ push แล้ว `0cbabaf` · test 100/100 |
| Migration บน Supabase | ✅ ขึ้นแล้วทั้งหมด (เพิ่ม 4 ไฟล์ใน session นี้) |
| e2e กับ production | ✅ ล่าสุดผ่าน 112/113 · ข้อที่เหลือเป็นบั๊ก classify ของดอนนี่ (แก้แล้ว `f00c60e`) · ตอนนี้รัน e2e ไม่ได้ เพราะบัญชีทดสอบถูกลบ |
| Deploy | ⏳ **รอฟิล์ม** deploy `phaima-api` จาก `34432c0` และ merge 2 branch ใหม่ |
| ล้างข้อมูลทดสอบ | ⏳ สคริปต์พร้อม ยังไม่ได้รัน รอตัดสินเรื่อง 6 เคสจาก LINE จริง |
| บัญชีล็อกอิน | เหลือ 1 บัญชี: `dispatcher-test@test.local` (กอ.ปภ) |

---

## 2. ไทม์ไลน์

| เวลา | เกิดอะไร |
|---|---|
| 19 พ.ย. ค่ำ | build + unit test ผ่าน · รัน e2e ในเครื่อง fail 2 ข้อ |
| 19 พ.ย. ค่ำ | เจอบั๊ก `track_case` (42804: CASE ปน enum กับ text) หน้าติดตามผู้แจ้งได้ 500 ทุกครั้งที่มีหน่วยรับงาน → แก้ใน migration ใหม่ |
| 19 พ.ย. ค่ำ | `cleanup_e2e.sql` พังเพราะ FK ของบัญชี dispatcher ที่ e2e สร้าง → แก้ให้ล้างครบทุก FK |
| 19 พ.ย. 20:15 | ฟิล์ม deploy `phaima-api` (`661d618`) และตัด GitHub ออกจาก Vercel |
| 19 พ.ย. ค่ำ | e2e กับ production ผ่าน 111/112 · แก้ test เรื่องหัวเรื่องจาก classify |
| 19 พ.ย. ค่ำ | ดอนนี่แจ้งบั๊กอุปกรณ์ตอน `transporting` → เจอเพิ่มว่า `close_case` กับ `withdraw_team` ก็ไม่นับ `transporting` → แก้ทั้ง 3 ฟังก์ชัน · เพิ่ม `now` ใน `/api/health` |
| 20 พ.ย. เช้า | ทำสคริปต์ `make-test-unit` + `seed_unit_test.sql` (3 เคสทดสอบไม่มี LINE id) · เช็กว่า `lib/command.ts` ของฟิล์มตรงกับ API |
| 20 พ.ย. | e2e กับ production ผ่าน 112/113 · `track_url` ใช้ได้ · Gemini ทำงาน · เจอบั๊ก M7 (Gemini เดาภัย) ส่งต่อให้ดอนนี่ |
| 20 พ.ย. | merge `main` (FLOW.md) · เปิดสิทธิ์ dispatcher รวม/ไม่รวม/ยกเลิกรวมเคสซ้ำ · บัญชีทั้งหมดถูกลบ (ไม่ใช่อั้มลบ) |
| 20 พ.ย. ค่ำ | ทำสคริปต์ `reset-test-unit` · ทดสอบ agent ใน `my-team` กับ Bedrock → แก้ไม่ให้เดาภัย + ไม่ใช้อีโมจิ |
| 21 พ.ย. 00:31 | สร้างบัญชี dispatcher + หัวหน้าหน่วยทดสอบ → ภายหลังลบบัญชีหัวหน้าออก ให้เหลือแค่ กอ.ปภ |
| 21 พ.ย. | รวม `my-team` เข้า repo แล้วลบโฟลเดอร์นอก repo · ดึง commit ของฟิล์ม (รหัสผ่านเริ่มต้นของหัวหน้า) และของดอนนี่ (`latest-case`) |
| 21 พ.ย. | ทดสอบกล้องวงจรปิดกับ feed จริง: เห็นรายชื่อกล้อง แต่ดูภาพไม่ได้ |
| 21 พ.ย. | **เอากล้องวงจรปิดออก แทนด้วยระบบรูป/วิดีโอ/รายละเอียด** (backend) |
| 21 พ.ย. | **ระบบแชทเคส** ใน dashboard + รูป/วิดีโอจากผู้แจ้งทางฟอร์มและแชท LINE |
| 21 พ.ย. | ทดสอบ agent หลังแก้: ผ่าน 3/3 |

---

## 3. Commit ใน session นี้

### `feat/aum-nestjs-backend`
| commit | งาน |
|---|---|
| `4b5845c` | fix(db): `track_case` 42804 |
| `431a126` | fix(scripts): `cleanup_e2e` ล้าง FK ที่ไม่ cascade |
| `3757574` | test(e2e): ยอมรับหัวเรื่องจาก classify |
| `d12efb4` | fix(db): นับ `transporting` ใน `_equipment_left`, `close_case`, `withdraw_team` · `/api/health` มี `now` |
| `2ffa245` | สคริปต์ `make-test-unit` |
| `d059ed7` | `seed_unit_test.sql` |
| `efc221a` | dispatcher รวม/ไม่รวม/ยกเลิกรวมเคสซ้ำได้ + e2e |
| `67317d5` | สคริปต์ `reset-test-unit` |
| `f7c7f13` | fix(agent): ภัยไม่ทราบ = ถามก่อน ไม่เดา · ไม่มีอีโมจิ + test |
| `4d15c98` | (ฟิล์ม) รหัสผ่านเริ่มต้นของหัวหน้าตอนลงทะเบียนหน่วย |
| `804956a` | (ดอนนี่) `GET /api/line/latest-case/:uid` |
| `05a09e8` | รูป/วิดีโอ/รายละเอียดของเคส · เอากล้องวงจรปิดออก |
| `34432c0` | API แชทเคส · รูป/วิดีโอจากแชท LINE · แชทในหน้าภารกิจ |

### branch ใหม่
| branch | commit | แตกมาจาก | งาน |
|---|---|---|---|
| `feat/aum-case-chat` | `a427ad9` | `feat/demo-integration` | UI แชทเคสใน `/command`, `/unit`, หน้าเคสทีม · ลบ UI กล้อง |
| `feat/aum-line-media` | `0cbabaf` | `feat/film-line-liff` | รูป/วิดีโอจากแชท LINE และฟอร์ม · แชทในหน้า `/mission/` |

---

## 4. ฐานข้อมูล

### Migration ใหม่ (ทั้งหมดขึ้น Supabase แล้ว)
| ไฟล์ | ทำอะไร |
|---|---|
| `20261119070000_fix_track_case.sql` | `track_case`: `else d.status::text` |
| `20261119080000_fix_transporting.sql` | `_equipment_left`, `close_case`, `withdraw_team` นับ `transporting` |
| `20261120000100_dispatcher_merge.sql` | `_leader_or_dispatcher()` · `confirm_merge`, `reject_merge`, `unmerge_case` ให้ dispatcher ใช้ได้ |
| `20261121000000_case_media.sql` | bucket `case-media` (private) · ตาราง `case_media` (RLS + Realtime) · `add_case_media()` |

### สคริปต์ (`supabase\scripts\`)
| ไฟล์ | ใช้ | สถานะ |
|---|---|---|
| `cleanup_e2e.sql` | ล้างข้อมูล `[E2E]` (แก้ให้ล้าง FK ครบแล้ว) | ใช้ได้ |
| `seed_unit_test.sql` | 3 เคสทดสอบ `[DEMO][ทดสอบหน่วย]` ไม่มี LINE id · รันซ้ำได้ | ใช้ได้ |
| `cleanup_test_21nov.sql` | ลบหน่วยจำลอง กทม. 10 หน่วย, หน่วยทดสอบระบบ 1–3, กู้ภัยทดสอบดินแดง, เคส "ทดสอบ เส้นทางตามถนน" | **ยังไม่ได้รัน** · ทดลองรันแบบ rollback ผ่านแล้ว |
| `seed_demo.sql`, `refresh_demo_times.sql`, `cleanup_demo.sql` | เคส [DEMO] สำหรับพิตช์ | ตอนนี้ไม่มีเคส [DEMO] เหลือ ต้อง seed ใหม่ |

รันทุกไฟล์จาก `C:\Users\Miles\Desktop\hackathon\phaima-chuayma`:
```
npx supabase db query --remote --file supabase/scripts/<ไฟล์>
```
`db push` ต้องใส่ `--remote` เสมอ ถ้าไม่ใส่จะไปต่อ DB ในเครื่อง (Docker)

---

## 5. API ที่เพิ่มหรือเปลี่ยนใน session นี้

สัญญาเต็มอยู่ใน `backend\FRONTEND_GUIDE.md` §8c และ §8d

| กลุ่ม | Endpoint | หมายเหตุ |
|---|---|---|
| เวลา server | `GET /api/health` → `{ok, now}` | ให้ `/unit` นับถอยหลัง 3 นาทีด้วยเวลา server |
| เคสซ้ำ | `POST /merge-suggestions/:id/confirm` · `/reject` · `POST /cases/:id/unmerge` | leader **หรือ dispatcher** |
| ลงทะเบียนหน่วย | `POST /api/command/teams` + `leader_password` (ฟิล์ม) | หัวหน้าล็อกอินด้วยเบอร์ได้ทันที |
| ริชเมนู | `GET /api/line/latest-case/:uid` (ดอนนี่) | `x-intake-key` |
| กล้องวงจรปิด | `GET /cases/:id/cameras` → **404 (เอาออกแล้ว)** | `road-events` ยังอยู่ |
| รูป/วิดีโอ/ข้อความ (staff) | `POST /api/cases/:id/media` → PUT ไฟล์ → `POST /api/media/:id/done` · `GET /api/cases/:id/media` | ต้องอยู่ในเคสหรือเป็น dispatcher |
| รูป/วิดีโอ (ผู้แจ้ง) | `POST /api/track/:token/media` → PUT → `…/:mediaId/done` · `GET /api/track/:token/media` | ไม่ต้องล็อกอิน · เห็นแค่ของตัวเอง |
| รูป/วิดีโอ (LINE server) | `POST /api/line/users/:uid/media` → PUT → `POST /api/line/cases/:caseId/media/:mediaId/done` | หาเคสล่าสุดเอง (เปิดอยู่หรือปิดไม่เกิน 24 ชม.) · ไม่มีเคส = 404 |
| แชทเคส | `GET /api/cases/:id/chat` | สถานะ + ข้อความ + รูป + วิดีโอ เรียงเก่า→ใหม่ · ซ่อน GPS |
| หน้าภารกิจ | `GET /api/mission/:token` มี `media[]` และ `chat[]` | อ่านอย่างเดียว |

**ขนาดไฟล์:** รูปไม่เกิน 10 MB (หน้าเว็บย่อเหลือ 1600 px ก่อนส่ง) · วิดีโอไม่เกิน 25 MB (~30 วินาที 720p) · ข้อความไม่เกิน 1000 ตัว · ต่อเคสไม่เกิน 30 ชิ้น (ผู้แจ้งไม่เกิน 10)
**ความปลอดภัย:** bucket private · ดูผ่าน signed URL อายุ 10 นาที · ตรวจชนิดไฟล์และขนาดที่ server · ไม่รับ svg · path ไม่มีข้อความของผู้ใช้

**error ใหม่:** `TOO_LARGE` 413 · `BAD_FILE_TYPE` 415 · `MEDIA_LIMIT` 409 · `NOT_UPLOADED` 409 · `CASE_CLOSED` 409 · `STORAGE_UNAVAILABLE` 503

---

## 6. หน้าเว็บที่ทำใน session นี้

### Dashboard (`feat/aum-case-chat`)
- `components\chat\CaseChat.tsx`, `components\chat\chat.css`, `lib\case-chat.ts`, `lib\chat-core.ts` (+ test)
- ปุ่ม **"แชทเคส · รูป · วิดีโอ · รายงาน"** ใน `/command` (แผงเคส), `/unit` (การ์ดงาน), หน้าเคสของ dashboard ทีม
- ข้อความของตัวเองอยู่ขวา ของผู้แจ้งมีกรอบแดง สถานะอยู่กลางจอ · ถ่ายรูป/วิดีโอ/เลือกรูป · แถบความคืบหน้า · Realtime
- ลบ `CameraViewer.tsx`, `NearbyCameras.tsx`, `lib\cameras.ts` และกล้องใน `CaseMap.tsx` (โค้ดเดิมแสดง**กล้องจำลอง**เมื่อ API กล้องเรียกไม่สำเร็จ)

### LINE (`feat/aum-line-media`)
- `line\lib\media.js` (+ test): รูป/วิดีโอในแชท → ดาวน์โหลดจาก LINE Content API (รอวิดีโอแปลงไฟล์) → ส่งเข้าเคส → บอทตอบภาษาไทย
- ฟอร์ม `/report/`: ข้อ 6 "รูป / วิดีโอ (ไม่บังคับ)" สูงสุด 5 ไฟล์ ส่งหลังส่งเรื่อง · `api/report.js` คืน `media_token`
- หน้า `/mission/`: การ์ดแชทเคส อ่านอย่างเดียว

---

## 7. Agent (`workspace\my-team`)

- Bedrock `anthropic.claude-sonnet-5` ใน `ap-southeast-1` ใช้ได้ (`check_bedrock.py` = READY) · บัญชี AWS ที่ล็อกอินอยู่ `688933421400`
- แก้แล้ว: ภัยตอบ `unknown` ได้ · ภัยไม่ทราบ = ไม่ให้คะแนน ไม่แนะนำทีม และถามผู้แจ้งก่อน · ไม่ใช้อีโมจิ
- ทดสอบจริงผ่าน 3/3: "ติดอยู่ในอาคาร 3 คน" → ถามกลับ · ยายติดเตียงน้ำถึงอก → 60/100 ทีม 3 · ตึกถล่มติดใต้ซาก → ทีม 4 USAR
- agent ตัวที่จะขึ้น AgentCore น่าจะเป็น `rescue/` บน `feat/film-triage-agent` ของฟิล์ม ซึ่ง prompt ยังบังคับให้เลือก flood/earthquake

ทดสอบ:
```
cd C:\Users\Miles\Desktop\hackathon\phaima-chuayma\workspace\my-team
uv run pytest -q
uv run check_bedrock.py
uv run agent.py
```

---

## 8. บัญชี

| บัญชี | role | สถานะ |
|---|---|---|
| `dispatcher-test@test.local` | `dispatcher` (เจ้าหน้าที่ศูนย์ ทดสอบ) | ใช้ได้ · รหัสถูกส่งในกลุ่มแล้ว **ต้องเปลี่ยนก่อนเดโม** |
| หัวหน้าหน่วย | `leader` | ไม่มีแล้ว · ให้ กอ.ปภ ลงทะเบียนหน่วยใน `/command` (ใส่รหัสผ่านเริ่มต้นได้) |
| `leader-a`, `leader-b`, `member-a` | e2e | ถูกลบแล้ว · e2e รันไม่ได้จนกว่าจะสร้างใหม่ |

แถว `members` ที่ไม่มีบัญชีผูกยังค้างอยู่ เช่น "เจ้าหน้าที่ทดสอบ (ทดสอบ)", หัวหน้าทีม 3/4, หัวหน้าหน่วยทดสอบ

ตั้งรหัสใหม่:
```
cd C:\Users\Miles\Desktop\hackathon\phaima-chuayma\backend
npm run reset-test-unit
```

---

## 9. สคริปต์ใน `backend\`

| คำสั่ง | ใช้ |
|---|---|
| `npm run dev` / `npm test` / `npm run build` | เหมือนเดิม |
| `npm run e2e` | กับ production: `set "E2E_API=https://phaima-api.vercel.app/api" && npm run e2e` |
| `npm run make-dispatcher` | สร้างบัญชี กอ.ปภ |
| `npm run make-test-unit` | dispatcher + หน่วยทดสอบ + หัวหน้า (ครั้งเดียว) |
| `npm run reset-test-unit` | บัญชีใหม่หรือรหัสใหม่ให้หัวหน้าหน่วยทดสอบ (+ dispatcher) · ยกเลิกงานค้างของเคสอื่น |
| `npm run cleanup-media -- --yes` | ลบไฟล์ใน Storage ของเคสที่ถูกลบแล้ว (รันหลังสคริปต์ cleanup ทุกตัว) |

---

## 10. เรื่องที่รอคนอื่น

| รอใคร | อะไร |
|---|---|
| **ฟิล์ม** | ① deploy `phaima-api` จาก `34432c0` ② merge `feat/aum-case-chat` → `feat/demo-integration` แล้ว deploy ③ merge `feat/aum-line-media` → `feat/film-line-liff` แล้ว deploy · เช็ก Max Duration ของ `phaima-line` (วิดีโอจาก LINE) · ตัดสินเรื่องคะแนนตึกถล่ม (ติดใต้ซาก 2 คน = 35/100 ระดับต่ำ) |
| ฟิล์ม | ลบ `GEMINI_API_KEY` ถ้าจะใช้ Bedrock อย่างเดียว · ถาม SA เรื่องเรียก AgentCore โดยไม่ใช้ access key |
| ดอนนี่ | ทดสอบปุ่มแชทใน `/unit` บนมือถือจริง · เอา Gemini ออกจาก classify · เช้าวันเดโม `aws sso login` + `start.sh` |
| หนุน | รับ `/command` ไปดูแลต่อ |

---

## 11. งานค้างฝั่งอั้ม

- [ ] ตัดสินเรื่อง 6 เคสจาก LINE จริง (ก. เก็บ / ข. ลบทั้งหมด / ค. ลบ 2 เคสพิกัดซ้ำ) แล้วรัน `cleanup_test_21nov.sql` + `seed_demo.sql` + `npm run cleanup-media -- --yes`
- [ ] ตัดสินว่าจะลบ "หน่วยทดสอบ (ทดสอบ)" ไหม
- [ ] หลังฟิล์ม deploy: ทดสอบบนมือถือจริง (รูปในฟอร์ม → รูปในแชท LINE → ดูใน `/command` → ส่งรูปจาก `/unit`)
- [ ] (ถ้าต้องการ) แก้ agent ให้เริ่มบทสนทนาใหม่ทุกเคส กันข้อมูลปน
- [ ] (ถ้าต้องการ) ให้ backend ตั้ง timeout ของ classify ผ่าน env ได้ (`CLASSIFY_TIMEOUT_MS`) เผื่อ Bedrock ช้าเกิน 8 วินาที
- [ ] เช้าวันเดโม 22 พ.ย.: `npm run reset-test-unit` (เปลี่ยนรหัส กอ.ปภ) · `refresh_demo_times.sql` · เปิด `/api/health` 1–2 นาทีก่อนขึ้นเวที

---

## 12. ข้อควรระวังเรื่องพิตช์

- **ห้ามพูด:** "AI วิเคราะห์ภาพกล้องวงจรปิด" (กล้องเอาออกแล้ว) · "100 เคสใน 5 วินาที" (ยังไม่ได้วัด) · "รวมเคสซ้ำด้วย AI" (ใช้กฎระยะทาง + เวลา แล้วให้คนยืนยัน)
- **พูดได้:** ผู้แจ้งและหน่วยส่งรูป/วิดีโอเข้าแชทเคส · AI ไม่แน่ใจ = ถามกลับ ไม่เดา · คะแนนและทีมมาจากกฎ คนเป็นคนกดยืนยัน · รับเสียงได้ (ปุ่มไมค์ของดอนนี่)
- Bedrock ใช้ได้กับ agent · classify ของแอปใช้ Bedrock เมื่อ Mac ของดอนนี่เปิดอยู่ ถ้า Mac ปิดจะใช้ Gemini หรือกฎแทน

---

## 13. กติกาที่ต้องจำ (เพิ่มจากเดิม)

- **บอก path เต็มทุกครั้ง** ที่ให้รันคำสั่ง
- คำสั่ง `npm` ต้องรันใน `backend\` ส่วน `npx supabase` ต้องรันใน `phaima-chuayma\`
- `db push` ต้องมี `--remote` · `db query` ที่ต้องยืนยันให้ใส่ `--yes` ถ้ารันแบบไม่โต้ตอบ
- งานหน้าเว็บใหม่: แตก branch จาก `feat/demo-integration` (dashboard) หรือ `feat/film-line-liff` (LINE) · ห้าม push ทับ branch ที่ฟิล์ม deploy
- ก่อนแก้ต่อ `git pull` ทุกครั้ง (ฟิล์มและดอนนี่ push เข้า branch อั้มได้)
- รหัสผ่านทดสอบหลุดในแชทไปแล้วหลายครั้ง: เปลี่ยนก่อนเดโม และห้ามใส่รหัสในไฟล์หรือ repo
