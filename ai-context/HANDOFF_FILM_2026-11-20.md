# ส่งต่องานฟิล์ม คืน 19→20 พ.ย. 2026 (LINE / หน้าผู้แจ้ง / deploy)

> สำหรับ AI ที่รับงานต่อ: อ่านไฟล์นี้ก่อน แล้วอ่านตามลำดับใน "อ่านตรงไหน" · ตอบฟิล์มเป็นภาษาไทย · **ห้ามใช้อีโมจิใน UI / ข้อความ LINE** (ใช้ไอคอนเส้น SVG หรือข้อความ)
> Branch ทำงาน: `feat/film-line-liff` (โค้ด LINE อยู่ใน `line/`) · deploy ต้องสั่งเอง (Vercel ไม่ deploy ตอน push แล้ว)

## สถานะตอนส่งต่อ (20 พ.ย. ~00:30)

**ขึ้นระบบแล้ว**
- `phaima-line` = commit `247c198` (`dpl_BvMxN53yh364WVZz9Hkz3XvDkh72`): ฟอร์มแจ้งเหตุแบบแท็บ 4 หมวด (เกิดเหตุ/ต้องการ/คนในบ้าน/อันตราย), ไม่ซูมตอนแตะสองครั้ง, บังคับเบอร์, เปิดจากริชเมนูผ่าน LIFF, หน้า `/call/` (ปุ่มโทร 1669/1784/191/199), ส่ง `reporter_type` + `reporter_contact` เป็น field, ข้อความยืนยันมีรหัสเรื่อง + ปุ่มติดตาม (ขึ้นเมื่อ backend ส่ง `track_url`)
- `phaima-api` = commit `d12efb4` (`dpl_53MeG3AZDEcAFVHnMbtajfZ9tZWd`): API ศูนย์สั่งการของอั้มครบ + `/api/health` ส่ง `now`
- PR #22 (เอกสารดอนนี่) merge เข้า main แล้ว (`1c5f273`)

**ทำเสร็จในเครื่อง ยังไม่ commit / ยังไม่ deploy** (บน `feat/film-line-liff`)
- หน้า `/track/` (R10 ติดตามแบบ Grab): `line/public/track/index.html` + `line/public/track/view.js` (logic ล้วน มีเทสต์)
- `line/api/config.js` ส่ง `apiUrl` เพิ่ม · `line/vercel.json` เพิ่ม rewrite `/track/<token>` → หน้า track
- `line/test/track.test.js` · `line/scripts/track_mock.py` (mock ไว้ดูหน้าในเครื่อง)
- `npm test` ใน `line/` ผ่าน 48/48 · ดูในเบราว์เซอร์ขนาดมือถือแล้วครบทุกสถานะ (กำลังเดินทาง, GPS ค้าง, ปิดเรื่อง, รอหน่วย, ลิงก์ผิด)
- ไฟล์รูปโปรไฟล์ LINE OA อยู่ที่ `assets/line-oa-profile/` (ฟิล์มอัปโหลดเองแล้ว ไม่ต้อง commit ก็ได้)

## งานคืนนี้ (เรียงตามลำดับ · ทำได้ทันที)

### 1. ปิดงาน `/track/` ให้ใช้ได้จริง
1. รีวิว diff แล้ว commit (`feat(line): reporter tracking page /track/ (R10)`)
2. **CORS ฝั่ง `phaima-api`:** หน้า track เรียก `GET {API_URL}/track/:token` ตรงจากเบราว์เซอร์ (ไม่ทำ proxy เพราะ backend จำกัด 60 ครั้ง/นาที/IP ถ้า proxy ทุกคนจะใช้ IP เดียวกัน) → ต้องเพิ่ม `https://phaima-line.vercel.app` ใน env `CORS_ORIGINS` ของ `phaima-api` (คั่นด้วย `,` ต่อจากค่าเดิม ซึ่งมี `https://phaima-chuayma.vercel.app` อยู่แล้ว) · ค่าเป็น sensitive อ่านคืนไม่ได้ → ถามอั้ม/ฟิล์มว่าค่าเดิมมีอะไรบ้างก่อนแก้ **อย่าเดา**
3. ตั้ง env `phaima-api`: `TRACK_BASE_URL=https://phaima-line.vercel.app/track/?t=` (backend ต่อ token ท้ายค่าที่ลงท้าย `=` ให้เอง ดู `backend/src/integrations/links.ts`)
4. Deploy `phaima-api` ใหม่ (env มีผลตอน deploy) แล้ว deploy `phaima-line` จาก commit ใหม่ (วิธีด้านล่าง)
5. ทดสอบจริง: แจ้งเคสทดสอบจากฟอร์ม (ข้อความขึ้นต้น "ทดสอบ") → LINE ต้องมีปุ่ม "ดูว่าทีมถึงไหนแล้ว" → เปิดแล้วเห็นขั้น "ได้รับแจ้ง" · เช็ก `curl -H "Origin: https://phaima-line.vercel.app" -D - https://phaima-api.vercel.app/api/track/<token>` ต้องมี `access-control-allow-origin`

### 2. หน้า `/mission/` สำหรับลูกทีม (R3.8)
- API: `GET /api/mission/:mission_token` (token 64 hex, ไม่ต้องล็อกอิน, 60 ครั้ง/นาที/IP) ตอบ `{ended:false, case:{code, summary, message, people_count, vulnerable, address, lat, lng, reporter_contact, …}, team:{name, base_lat, base_lng}, job:{status, label, position}, other_units, eta:{distance_km, duration_min, distance_source}, navigate:{google, longdo}}` · จบแล้ว → `{ended:true, message:"งานนี้จบแล้ว"}`
- หน้าต้องมี (spec R3.8): แผนที่หมุดผู้ประสบภัย + ตำแหน่งหน่วย, ปุ่มใหญ่ "นำทาง" (Google / Longdo จาก `navigate`), ระยะ + ETA, สรุปเคส (ภัย คน กลุ่มเปราะบาง ข้อความ), ที่หน่วยส่งไป (`job.label` เช่น "ไป 2 คน · เรือ 1"), ปุ่มโทรหาผู้แจ้ง (`tel:` เบอร์ 10 หลักใช้ได้ ต่างจากเบอร์สั้น), สถานะสด (poll 15 วิ) · ไม่มีปุ่มแก้เคส · จบแล้วแสดง "งานนี้จบแล้ว"
- ทำตามแบบ `/track/`: `line/public/mission/index.html` + `view.js` + เทสต์ + rewrite `/mission/:token([0-9a-f]{64})` ใน `vercel.json` + เพิ่มกรณีใน `track_mock.py`
- แล้วตั้ง `MISSION_BASE_URL=https://phaima-line.vercel.app/mission/?t=` ที่ `phaima-api` + deploy
- **ตัดสินแล้ว 19 พ.ย.:** ไม่ใช้ `shareTargetPicker` / ไม่ส่งอัตโนมัติ (กินโควตา LINE) → หัวหน้าหน่วยกด "คัดลอกลิงก์ภารกิจ" ในหน้า `/unit` ของดอนนี่ แล้ววางในกลุ่ม LINE ของหน่วยเอง

### 3. งานเอกสาร / ตัดสินใจ (เร็ว)
- แก้ spec `.kiro/specs/command-center/requirements.md` R3.9 ให้ตรงกับข้อตัดสินด้านบน (บน `main`)
- `CHAT_INTAKE` ปิดอยู่บน production (ไม่ได้ตั้ง env) → แชทได้แค่ปุ่มไปฟอร์ม · ถ้าจะเปิด: แชทยังไม่ถามเบอร์ ขัดกับ R11.3 → ต้องเพิ่มขั้นถามเบอร์ใน `line/lib/chat.js` ก่อน · ถามฟิล์ม
- ริชเมนู (ฟิล์มตั้งใน LINE OA Manager เอง): ปุ่มโทร → `https://phaima-line.vercel.app/call/` · ปุ่ม "ติดตามความช่วยเหลือ" ยังไม่มีปลายทาง (ต้องมี API หาเคสล่าสุดของ LINE user → ขออั้ม)

### 4. ตามทีม (ส่งข้อความในกลุ่ม ไม่ใช่งานโค้ด)
- หนุน: แผนที่ กอ.ปภ (R1), ลงทะเบียนหน่วย (R2), ปลายทาง (R6b), รายงานพิมพ์ได้ (R7a) — **ยังไม่มี branch ไหนเรียก API ชุดใหม่** เสี่ยงสุดสำหรับเดโม 22 พ.ย.
- ดอนนี่: push `feat/donnie-dispatch` (หน้า `/unit`) ขึ้น GitHub
- อั้ม: เพิ่ม CORS (ข้อ 1.2) ถ้าฟิล์มไม่ทำเอง · รัน e2e กับ production

### หลัง 22 พ.ย.
R11.1 หน้าแนะนำ + ปุ่ม "วิธีใช้" · แจ้งแทนให้ถามเบอร์ผู้ประสบภัยด้วย (R11.3) · แนบรูป (R11.4) · ฟอร์มสำหรับคนไม่มี LINE (R9.2, backend บังคับ `line_user_id` ต้องให้อั้มแก้ก่อน) · แจ้งซ้ำจาก LINE/เบอร์เดิมเข้าเคสเดิม (R12.2)

## อ่านตรงไหน (ตามลำดับ)
1. ไฟล์นี้
2. Spec: `.kiro/specs/command-center/requirements.md` (บน `main`) — หัวข้อ R3.8, R3.9, R10, R11 และ "ลำดับงานที่แนะนำ"
3. สัญญา API: `git show origin/feat/aum-nestjs-backend:backend/FRONTEND_GUIDE.md` หัวข้อ **8c** (ส่วน "ฟิล์ม")
4. โค้ด backend ที่เกี่ยว (อ่านจาก branch อั้ม ไม่ต้อง checkout): `backend/src/dispatch/public.controller.ts` (track/mission + rate limit), `backend/src/integrations/links.ts` (ต่อ URL), migration `supabase/migrations/20261119070000_fix_track_case.sql` (`track_case`) และ `mission_info` ใน `20261119060000_command_center.sql`
5. โค้ด LINE: `line/public/track/` (แบบอย่างของหน้า mission), `line/public/report/index.html` (ฟอร์ม), `line/api/report.js`, `line/lib/needs.js`, `line/lib/replies.js`, `line/api/webhook.js`
6. กระดาน Blockers: `ai-context/00_PROJECT.md` บน `main` · ตัวอย่างหน้า track ของดอนนี่ (ดูอย่างเดียว ห้าม merge): branch `feat/donnie-tracking` → `app/track/[token]/page.tsx`, `components/track/*`

## วิธี deploy (ใช้ Vercel CLI ที่ล็อกอินไว้แล้วในเครื่องนี้)
Vercel MCP connector เข้า team นี้ไม่ได้ (403) → ใช้ CLI · **deploy จาก commit ที่ push แล้วเท่านั้น** โดย export ไปโฟลเดอร์สะอาด จะได้ไม่เอางานที่ยังไม่ commit (ของใครก็ตาม) ขึ้นไปด้วย

**phaima-line** (root = โฟลเดอร์ `line/`)
```bash
D=$(mktemp -d) && git archive <sha> line | tar -x -C "$D" && mkdir -p "$D/line/.vercel" && cp line/.vercel/project.json "$D/line/.vercel/" && cd "$D/line" && npx -y vercel@65.17.0 deploy --prod --yes --scope nongfilmw8s-projects
```
**phaima-api** (Vercel Root Directory = `backend` → export ทั้ง repo)
```bash
D=$(mktemp -d) && git archive <sha> | tar -x -C "$D" && mkdir -p "$D/.vercel" && printf '{"projectId":"prj_hxC6ykJHZCEzcwcD3botUkEXnx9I","orgId":"team_CvSApMcT7FTGwJSrkqeiDBsA","projectName":"phaima-api"}' > "$D/.vercel/project.json" && cd "$D" && npx -y vercel@65.17.0 deploy --prod --yes --scope nongfilmw8s-projects
```
- env: `npx -y vercel@65.17.0 env add <NAME> production --scope nongfilmw8s-projects` (รันในโฟลเดอร์ที่ link โปรเจกต์นั้น) · ดูชื่อ env: `env ls production`
- ย้อนกลับ: `npx vercel rollback <dpl_id> --scope nongfilmw8s-projects`
  - phaima-api ก่อน `d12efb4`: `dpl_7297KWjKs6S9u5UxZxFw6rbsuerh` (`661d618`)
  - phaima-line ก่อน `247c198`: `dpl_445a46rV2FP1txSpDtj1QVpGPNV5` (`04a45c4`)
- หลัง deploy เช็กเสมอ: `curl https://phaima-api.vercel.app/api/health`, หน้า `/report/`, `/call/`, `/track/` และว่า `/api/report` `/api/webhook` ยังตอบ 401 เมื่อไม่มี token/ลายเซ็น

## ดูหน้าในเครื่อง
- `.claude/launch.json` มี `line-report-static` (port 5178, ฟอร์ม) และ `track-mock` (port 5179) · mock: `python3 -I line/scripts/track_mock.py line/public 5179` แล้วเปิด `http://localhost:5179/track/` + token `a`×64 (กำลังเดินทาง), `b`×64 (GPS ค้าง), `c`×64 (ปิดเรื่อง), `d`×64 (รอหน่วย)
- ทดสอบที่ขนาดมือถือ 375px ทุกครั้ง · เทสต์: `cd line && npm test`

## ข้อควรระวัง
- ข้อความ LINE: ปุ่ม quick reply โชว์เฉพาะข้อความ**สุดท้าย**ที่ส่ง · label ปุ่ม ≤ 20 ตัว · template text ≤ 160 ตัว · LINE ไม่รับ `tel:` เบอร์สั้น (ใช้หน้า `/call/`)
- คำบนปุ่มฟอร์มมีผลกับตัวคัดแยกของ backend (`lib/needs.js` อธิบายไว้) แก้ปุ่มต้องแก้ทั้ง `index.html` และ `needs.js` (เทสต์จับให้)
- PDPA: ห้าม log ข้อความผู้แจ้ง / LINE id / เบอร์ · หน้า track ห้ามแสดงเบอร์
- ห้ามส่ง key ลับในแชทหรือ commit · ห้าม push / deploy / ตั้ง env โดยฟิล์มไม่ได้สั่ง
