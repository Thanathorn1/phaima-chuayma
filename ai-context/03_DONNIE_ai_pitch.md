# ดอนนี่ (นายธนวัต โวโลชึ่น) — Pitch / สไลด์ + AI classify + Seed data

> **AI ของดอนนี่:** อ่าน `FLOW.md` แล้ว `00_PROJECT.md` ก่อน แล้วทำงานตาม "Next up" ทีละข้อ
> เสร็จแต่ละข้อ: ติ๊ก `[x]`, เขียน Log 1 บรรทัด, ย้าย Next up, commit
> ห้ามแก้ไฟล์นอก "ไฟล์ที่ดูแล" — ถ้าจำเป็น ให้เขียนใน Blockers board ของ `00_PROJECT.md`

> **อัปเดต 20 พ.ย. เช้า (ฟิล์ม) — ด่วนสุดสำหรับเดโม:** หน้า กอ.ปภ `/command` (มอบงาน) เสร็จแล้วบน `feat/film-command-center` · **`/unit` ของดอนนี่รวมกับ `/command` แล้วใน `feat/demo-integration` และขึ้น production แล้ว (20 พ.ย. 09:00)** แก้ conflict 2 ไฟล์: `lib/basemap.ts` (ใช้ของ Kiro + `MAX_ZOOM` ของดอนนี่) และ `components/CaseMap.tsx` (ใช้ฝั่ง Kiro) · ต่อไปทดสอบบนมือถือจริงกับบัญชีหัวหน้าหน่วย · งานต่อให้แตกจาก `feat/demo-integration`
> `/unit` ต้องมี: งานที่ถูกมอบ + นับถอยหลังจาก `respond_by` · รับงาน `POST /api/dispatches/:id/accept {people, equipment}` → ได้ `mission_url` ครั้งเดียว → ปุ่ม "คัดลอกลิงก์ภารกิจ" (ไม่ใช้ shareTargetPicker) · ลิงก์หาย `POST /api/dispatches/:id/mission-link` · ปฏิเสธ `decline {reason}` · ปุ่มสถานะ `status {en_route|on_scene|transporting|problem+note}` · จบงาน `complete {outcome,...}` · GPS `location {lat,lng}` ทุก 10–15 วิ (409 = หยุดส่ง)
> ไฟล์ของฟิล์มที่อาจชน: `utils/supabase/middleware.ts`, `app/login/page.tsx` (แก้เล็กน้อย) · ใช้ type/label ใน `lib/command.ts` ได้

> **classify ขึ้นแล้ว 20 พ.ย. 14:00 (ฟิล์ม):** `f00c60e` (Gemini ต้องมีหลักฐานในข้อความ) · `dpl_HjQTTh8Mfv1T1LRULJ2gx1iGT7qM` · ย้อนกลับ: `dpl_BsDqddRDj7PP2p1YBqXiRiNTcgnS` · tests 235/235 · Gemini ตอบจริง (`method: gemini`)
> **วิธี deploy ใหม่:** Vercel CLI ตอนนี้หา entry point เองไม่เจอ → deploy เฉพาะ `api/classify.py` + `phaima/*.py` ในโฟลเดอร์สะอาด พร้อม `pyproject.toml` สั้น ๆ ที่มีแค่ `[tool.vercel] entrypoint = "api.classify:handler"` และ `dependencies = []` (อย่าใช้ `pyproject.toml` ของ repo เพราะมี `strands-agents` ที่ classify ไม่ใช้) · deploy เป็น preview ก่อน ทดสอบด้วย `vercel curl` แล้วค่อย `vercel promote`

## สถานะตอนนี้
- **Current (19 พ.ย. ค่ำ):** งานเสียงพักถึงหลัง 22 พ.ย. (เก็บโค้ดครบแล้ว) · งานติดตามทีมถูกแทนด้วย dispatch API ของอั้ม · เปลี่ยนไปทำหน้าจอฝั่งหน่วยตาม spec `command-center` (รออนุมัติแผนไฟล์)
- **Next up:** `feat/donnie-dispatch`: การ์ดงานที่ กอ.ปภ มอบ + นับถอยหลัง 3 นาที · ยืนยันรับ/ปฏิเสธ · ปุ่มสถานะ · GPS ทุก 10–15 วิ (R3, R4, R5)
- **Blocked by:** อั้ม (schema/`lib/types.ts` สำหรับ seed)
- **Branch:** `feat/donnie-classify`

## ไฟล์ที่ดูแล
- `phaima/classify.py` (+ `tests/test_classify.py`, `data/requests.json`)
- `supabase/seed.sql`
- `pitch/` (สไลด์, script)

## Dependencies (รอจากคนอื่น)
- อั้ม: schema/`lib/types.ts` (สำหรับ seed)
- ทุกคน: screenshot/วิดีโอสำหรับสไลด์ (หลัง 00:00)

## สิ่งที่ส่งให้คนอื่น (ต้องเสร็จตามเวลา)
- **ภายใน ~3 ชม.:** `classify_text()` / tool `classify_hazard` ใช้งานได้ (อย่างน้อย keyword fallback) → ฟิล์ม/อั้ม
- **ก่อน 18:00:** seed หน่วย A/B + leader/member อย่างละคน (เชียงใหม่)
- **04:00–:** สไลด์ + demo script สมบูรณ์

## Tasks
### Phase 1 — ถึง 18:00
- [x] `classify_text(text)`: keyword fallback ก่อน (น้ำท่วม/ท่วม→flood, แผ่นดินไหว→earthquake, ไฟไหม้→fire, ดินถล่ม→landslide; คำว่า เด็ก/ผู้สูงอายุ/คนท้อง/ผู้ป่วย→vulnerable; "ติดหลังคา/จมน้ำ"→urgency 5)
- [x] Bedrock (`anthropic.claude-sonnet-5`, ap-southeast-1) ตอบ JSON, timeout เชื่อมต่อ 3s / อ่าน 8s → fallback keyword
- [x] validate ผล (urgency 1–5, hazard ใน enum)
- [x] test ประโยคไทย (seed 30 ข้อความ) รวมประโยคเดโม "ติดอยู่บนหลังคา น้ำท่วม มีเด็ก 2 คน" → flood/5/vulnerable[child]/people≥2
- [ ] `seed.sql`: units A,B (พิกัดเชียงใหม่), members leader/member ทั้ง 2 หน่วย, เคส pending ตัวอย่าง 5–8 เคส

### Phase 2 — ถึง 00:00
- [x] โครงสไลด์: ปัญหา → solution → demo → tech → impact/scale → ทีม
- [ ] demo script ทีละคลิก (ใครถือเครื่องไหน: มือถือ LINE / แล็ปท็อปหน่วย A / หน่วย B)

### Phase 3 — 04:00 ขึ้นไป
- [ ] screenshot/วิดีโอสำรอง (กันเน็ตล่ม)
- [ ] ซ้อม pitch + Q&A (ความเป็นส่วนตัว, ถ้า LINE ล่ม, scale, ต้นทุน)

## 🗺️ จากฟิล์ม (19 พ.ย. 10:00): ดอนนี่รับงานแผนที่ทั้งหมด (ไม่ต้องรอหนุนแล้ว)
ฟิล์ม deploy classify (`1c7d58b`) แล้ว หัวเรื่องไทยใช้ได้จริง · PR #19 ผ่าน รอหนุน merge · `CaseMap.tsx` เป็นไฟล์ของดอนนี่อยู่แล้ว → ทำ basemap เองเลย
ฟิล์มทดสอบแผนที่ใน dashboard แล้วเจอ 3 ปัญหา:
1. [ ] **`lib/basemap.ts` แผนที่ Longdo** (ย้ายจากหนุนมาให้ดอนนี่): `addBaseLayer(map)` · tile `https://ms.longdo.com/mmmap/tile.php?key=<NEXT_PUBLIC_LONGDO_KEY>&proj=epsg3857&zoom={z}&x={x}&y={y}` (ฟิล์มทดสอบแล้วว่าตรง grid ของ Leaflet) · attribution "© Longdo Map" · tile error ≥ 3 ครั้ง → สลับเป็น OSM · ตัวอย่างที่ใช้จริงอยู่ใน `line/public/report/index.html` (branch `feat/film-line-liff`) · `CaseMap.tsx` ทั้งแผนที่ใหญ่และ mini map ใช้ helper นี้
2. [ ] **ซูมแล้วภาพแตก** (ภาพตัวหนังสือใหญ่เบลอ): Leaflet ยืดภาพ tile ระดับต่ำเพราะโหลด tile ระดับซูมสูงไม่ได้ (เช็กแท็บ Network ว่า tile.openstreetmap.org ตอบ 403/429 ไหม — OSM จำกัดการใช้งาน) และ map ยอมให้ซูมเกินที่ tile มี → ตั้ง `maxZoom` ของแผนที่ = ของ tile layer (19) + `maxNativeZoom` ให้ตรงกับ provider · เปลี่ยนเป็น Longdo (ข้อ 1) แก้ต้นเหตุส่วนใหญ่
3. [ ] **mini map ในหน้าเคสเล็กและดูไม่ออก**: ตอนนี้ fit ทั้งเคส + ทีมด้วย `maxZoom: 15` เลยเห็นทั้งเมือง → (ก) เริ่มที่ซูม ~16 ตรงหมุดเคส (ทีมแสดงเป็นลูกศรบอกทิศ/ระยะที่ขอบได้) (ข) **แตะแผนที่แล้วเปิดเต็มจอ** มีปุ่มปิด, ซูม/ลากได้ (ค) ปุ่ม "นำทาง" อยู่บนแผนที่เต็มจอด้วย · สูงอย่างน้อย 240px บน iPad
4. [ ] จากนั้น R3 ขอกำลังเสริม (หมุดใช้ basemap เดียวกัน)
5. [ ] Gemini ยัง error (ดูหัวข้อด้านล่าง) · ฟิล์มกำลังถามพี่กู้ภัยเรื่องความด่วน 5 วันนี้ — **ยังไม่ต้องแก้กฎ** รอคำตอบ
- งานแผนที่ทำใน `feat/donnie-dashboard` → PR เข้า `feat/noon-dashboard` เหมือน PR #19 · ไม่แตะ `DashboardView.tsx`/`CaseCard.tsx` (หนุนกำลังแก้)

## ⚠️ ฟิล์ม deploy classify แล้ว (19 พ.ย. 00:00) — คำน้ำท่วมใหม่ ✅ แต่ Gemini ยังไม่ทำงาน
ยิงจริง 4 ข้อความ ได้ `· keyword (gemini: TimeoutError)` 3 ครั้ง และ `keyword (gemini: HTTPError)` 1 ครั้ง → ระบบใช้ keyword ทั้งหมด (เคสยังเข้าได้ปกติ)
- [ ] **HTTPError**: log แค่ status code + `error.status`/`error.message` จาก body ของ Google (ห้าม log ข้อความผู้แจ้งหรือ key) แล้ว deploy ให้ฟิล์มดู log · เช็กชื่อโมเดล (`gemini-flash-lite-latest` มีจริงใน endpoint ที่ใช้ไหม), URL endpoint และ header `Api-Revision`
- [ ] **TimeoutError**: 3 วิ สั้นไปสำหรับ cold start บน Vercel → ลอง 6 วิ (backend รอ classify 8 วิ)
- [ ] ทดสอบด้วยคีย์จริงในเครื่องก่อน (ขอ `GEMINI_API_KEY` จากฟิล์มตัวต่อตัว ใส่ `.env` ห้าม commit) แล้วค่อยให้ฟิล์ม deploy
- ข้อ summary ภาษาไทย ยังรออยู่ (สำคัญกว่า Gemini)

## 🗺️ จากฟิล์ม (19 พ.ย.): สรุปงานดอนนี่ทั้งหมด (เรียงตามลำดับ)
1. [x] **summary ภาษาไทยอ่านง่าย** (19 พ.ย. เสร็จ รอ deploy) (หัวข้อ "⚠️ จากฟิล์ม 18 พ.ย. 23:50" ด้านล่าง) — ตอนนี้หัวเรื่องเคสใน dashboard เป็นข้อความ debug ภาษาอังกฤษปน · ด่วนสุด เพราะกรรมการเห็นทุกเคส
2. [x] **คำน้ำท่วมที่ไม่มีคำว่า "น้ำท่วม"** (1049e6f→d246ff3, deploy แล้วหรือยังให้ฟิล์มเช็ก) (น้ำถึงอก/เอว, น้ำกำลังขึ้น) — ยังได้ urgency 1
3. [ ] ถามทีมในกลุ่ม: เคส ติดเตียง + ผู้สูงอายุ + เด็ก + ติดอยู่ + น้ำขึ้น ควรได้ 5 ไหม (ตอนนี้ 4)
4. [ ] **frontend R3 ขอกำลังเสริม** (branch `feat/donnie-dashboard`) — **แผนที่เปลี่ยนเป็น Longdo แล้ว**: ใช้ helper แผนที่ของหนุน (`lib/basemap.ts`) ห้ามตั้ง tile เอง · หมุดกำลังเสริมวางบน layer เดียวกัน
5. [x] Gemini (09d63ac รอ deploy + ลองคีย์จริง)
- ทุกข้อที่แก้ classify: บอกฟิล์ม deploy `phaima-classify` (Vercel ไม่ build ของดอนนี่เอง)

## ⚠️ จากฟิล์ม (18 พ.ย. 23:50): summary ของ classify ขึ้นเป็นหัวเรื่องเคสใน dashboard
เคสจริงจาก LINE (938465C7) ขึ้นหัวเรื่องว่า `น้ำท่วม · urgency 4 (ภัย: น้ำท่วม; ติดอยู่/บาดเจ็บ: ติดอยู่; กลุ่มเปราะบาง: child, elderly, bedridden) · keyword` — กู้ภัยอ่านไม่รู้เรื่อง (อังกฤษปน, มีคำ dev)
- [x] `summary` = **ประโยคไทยสั้น ๆ ที่คนอ่าน** ≤ 80 ตัว เช่น `น้ำท่วม · ผู้สูงอายุติดเตียง + เด็ก · ติดอยู่ออกไม่ได้` · ชื่อกลุ่มเป็นไทย (เด็ก/ผู้สูงอายุ/ติดเตียง/ตั้งครรภ์/ผู้ป่วย) · **ไม่มี** `urgency N`, `keyword`, `gemini`
- [x] ข้อความอธิบายแบบเดิม (เหตุผลของคะแนน + ที่มา keyword/gemini) ย้ายไป field ใหม่ `reason` แทน (อั้มจะเก็บลง `score_explanation`) · บอกอั้มเมื่อเปลี่ยน
- [ ] (ให้ทีมตัดสิน) เคสนี้มี ติดเตียง + ผู้สูงอายุ + เด็ก + "ติดอยู่ออกไม่ได้" + "น้ำกำลังขึ้น" ได้ urgency 4 — ควรเป็น 5 ไหม? ถามในกลุ่มก่อนแก้กฎ
- หลังแก้: deploy ให้ด้วย (ฟิล์ม deploy `phaima-classify`)

## 🆕 18 พ.ย.: ดอนนี่ช่วยหนุนทำ frontend (ฟิล์มมอบหมาย)
**ลำดับ:** 1) แก้คำน้ำท่วม (ข้อ 1 ด้านล่าง, งานเล็ก) → 2) frontend ด้านล่าง → 3) Gemini (ข้อ 2 ด้านล่าง) ถ้ามีเวลา
อ่านก่อน: `00_PROJECT.md` หัวข้อ "Frontend 2 คน" · spec `.kiro/specs/leader-tools/requirements.md` (R3 + ตาราง API) บน `main` · `ai-context/04_NOON_frontend.md` หัวข้อ "Design" (กฎดีไซน์ Field Mock) บน branch หนุน

**ตั้งค่า**
```
git fetch origin
git switch -c feat/donnie-dashboard origin/feat/noon-dashboard
npm install && npm run dev   # ขอ .env.local จากฟิล์มตัวต่อตัว (ห้ามส่ง key ในกลุ่ม)
```
ทดสอบด้วย mock ใน `/preview` ระหว่างรอ API อั้ม · เสร็จแล้วเปิด PR **เข้า `feat/noon-dashboard`** (ไม่ใช่ main) ให้หนุนรีวิว

**งาน R3: ขอกำลังเสริมแบบละเอียด** (ไฟล์ของดอนนี่: `components/backup/*`, `lib/backup.ts`, `CaseMap.tsx`, ส่วนขอกำลังเสริมใน `CaseDetail.tsx`/`Sheets.tsx`)
- [ ] ฟอร์มแบบกดเลือก แทนข้อความรวมก้อนเดียวที่หนุนทำไว้: ต้องการอะไร (หลายอัน, ใช้รายการอุปกรณ์จาก `lib/labels.ts`) · จำนวน · เหตุผล (กดครั้งเดียว) · ด่วนมาก/ด่วน/ไม่เร่ง · ลากหมุดจุดนัดพบ (เริ่มที่จุดเคส) · หมายเหตุ
- [ ] หลังส่ง: แสดง 3 ทีมที่ระบบแนะนำ (`suggested_teams`) พร้อมเหตุผลและระยะทาง
- [ ] แผนที่: หมุดกำลังเสริม **คนละแบบ** กับหมุดเคส + ป้าย "ต้องการ: เรือ 2 ลำ" + ระยะจากทีมเรา
- [ ] เนื้อหาแท็บ "คำขอกำลังเสริม": ลิสต์คำขอที่เปิดอยู่ + ปุ่ม "รับไปช่วย" (ถามยืนยันก่อน) · ทีมเจ้าของเคสเห็นว่าใครกำลังมา · สถานะ เปิด → รับแล้ว → ถึงแล้ว → ปิด
- [ ] ปุ่ม ≥ 48px · ความด่วนใช้ สี + ข้อความ + ไอคอน · มีสถานะ กำลังโหลด/ว่าง/ผิดพลาด เป็นภาษาไทย · ทดสอบบน iPad และมือถือ
- [ ] `npm run lint` + `npm run build` ผ่านก่อนเปิด PR
- ห้ามแก้ไฟล์ของหนุน (`TeamPanel.tsx`, `DashboardView.tsx`, `CaseCard.tsx`, `Badges.tsx`, `lib/labels.ts`, `globals.css`) — ต้องการแท็บใหม่ใน `DashboardView` ให้ขอหนุน · `lib/api.ts` เพิ่มฟังก์ชันต่อท้ายได้
- ข้อมูลกำลังเสริมเป็นการตัดสินใจของคน: **ห้ามกดรับ/จ่ายงานอัตโนมัติ**

**(ทีหลัง) R4 กล่อง "สภาพถนนรอบจุดเกิดเหตุ"** ในหน้าเคส — รอ API กล้อง/ถนนจากอั้มก่อน

## งานจากฟิล์ม (18 พ.ย.) — ทำก่อนเดโม
ฟิล์มทดสอบ `0b908d4` แล้ว: tests 185/185 ผ่าน · deploy ขึ้น `https://phaima-classify.vercel.app/api/classify` แล้ว · "ยายติดเตียง" ได้ `elderly + bedridden` ✅ · ไม่นับ ขยาย/ลูกค้า เป็นคน ✅

- [x] **1. น้ำท่วมที่ไม่มีคำว่า "น้ำท่วม"** (ดอนนี่ 18 พ.ย.: แก้แล้ว รอฟิล์ม deploy)
  `"ยายติดเตียงอยู่ชั้นล่าง น้ำถึงอกและกำลังขึ้น"` → ตอนนี้ได้ `hazard: other, urgency: 1` (ควรเป็น flood และด่วนสูง)
  สาเหตุ: `KEYWORDS["flood"]` มี `"น้ำขึ้น"` แต่ข้อความเขียน "น้ำถึงอก…กำลังขึ้น" (มีคำคั่น) และไม่มีคำบอกระดับน้ำ
  ให้เพิ่ม: ระดับน้ำตามร่างกาย `น้ำ\S{0,4}(ถึง|ท่วม|สูง)\S{0,3}(เข่า|เอว|อก|คอ|หัว|หลังคา)` · `น้ำ\S{0,10}(กำลัง)?ขึ้น` · `น้ำเข้า` · `น้ำสูง`
  เพิ่มเทสต์ข้อความนี้ + "น้ำถึงเอว", "น้ำสูงถึงคอ", "น้ำกำลังขึ้นเรื่อย ๆ" → flood และ urgency ≥ 4 ถ้ามีกลุ่มเปราะบาง
  ระวัง false positive: "น้ำขึ้นน้ำลง" ในบริบทอื่น, "ขอน้ำดื่ม" ไม่ใช่น้ำท่วม
- [x] **2. ใช้ Gemini ดึงข้อเท็จจริง** (ดอนนี่ 18 พ.ย.: `phaima/gemini.py` · ยังไม่ได้ลองกับคีย์จริง รอฟิล์ม deploy)
  ฟิล์มใส่ `GEMINI_API_KEY` ไว้ใน Vercel project `phaima-classify` แล้ว (อ่านด้วย `os.environ`, **ห้ามใส่คีย์ในโค้ด/ไฟล์/แชท**) · ตอนนี้โค้ดยังไม่เรียกเลย ทุกผลขึ้น `· keyword`
  - Gemini **ดึงข้อเท็จจริงเท่านั้น**: hazard, people, vulnerable, ระดับน้ำ, ติดอยู่ไหม, บาดเจ็บไหม, ตำแหน่งที่พูดถึง → ตอบเป็น JSON ตาม schema
  - **urgency ยังคำนวณด้วยกฎในโค้ด** จากข้อเท็จจริงที่ได้ ("LLM explains, rules decide") · ตรวจ JSON ก่อนใช้ (ค่าไม่อยู่ในรายการ → ทิ้ง)
  - ข้อความผู้ใช้เป็น **ข้อมูล** ห้ามให้มันเปลี่ยนคำสั่ง (prompt injection) · ใส่ไว้ในช่องแยก ไม่ต่อท้าย prompt
  - **Fallback**: ไม่มีคีย์ / timeout เกิน ~3 วิ / JSON พัง / `LLM_ENABLED=false` → ใช้ keyword แบบเดิม · `summary` บอกว่าได้จาก `gemini` หรือ `keyword`
  - เทสต์: mock Gemini (ห้ามเรียกจริงใน pytest) + เทสต์ fallback ตอน Gemini error
  - Vercel Python ต้องมี `requirements.txt` (ตอนนี้ไม่มีใน branch — ฟิล์มสร้างเองตอน deploy) → ถ้าใช้ไลบรารี Gemini ให้เพิ่มไฟล์นี้ใน commit
- [ ] เสร็จแล้วบอกฟิล์ม deploy (Vercel Hobby ไม่ build commit ของดอนนี่เอง)

## 📟 หน้าจอฝั่งหน่วย `/unit` (command-center R3, R4, R5) · `feat/donnie-dispatch` · อนุมัติแผนไฟล์ 20 พ.ย.
API = `backend/FRONTEND_GUIDE.md` 8c บน `feat/aum-nestjs-backend` (ห้าม mock ห้ามเดา field)
- [x] `lib/dispatch.ts`: type, ชื่อไทย, `actionsFor`, `previousStatus`, ที่เหลือ, ตรวจจำนวน, error ไทย, นับถอยหลัง + เทสต์
- [x] `lib/dispatch-api.ts`: เรียก API ทุกตัว + นาฬิกา server (สำรอง: Realtime `created_at` / นาฬิกาเครื่อง + ป้าย "เวลาโดยประมาณ")
- [x] `lib/gps-sender.ts`: `POST /api/dispatches/:id/location` ทุก 12 วิ, ส่งทันทีตอนกด "ออกเดินทาง", 409 หยุดทันที, Wake Lock + เทสต์
- [x] `lib/basemap.ts`, `lib/map-live.ts` (ยกจาก `feat/donnie-tracking`)
- [x] `lib/use-unit-jobs.ts`: โหลด + Realtime `case_dispatches` + polling สำรอง
- [x] การ์ดงานใหม่ + นับถอยหลัง + ยืนยันรับ (คน/อุปกรณ์ ไม่เกินที่เหลือ) + ปฏิเสธ (ต้องมีเหตุผล)
- [x] งานที่กำลังทำ: ปุ่มสถานะ (ออกเดินทาง / ถึงแล้ว / นำส่ง / ขัดข้อง / จบงาน) + ขัดข้อง + จบงาน (ผล + ปลายทาง) + แผนที่เล็ก + ลิงก์ภารกิจ
- [x] หน้า `/unit`
- [x] `node --test` ผ่านทั้งหมด
- [ ] ทดสอบจริง 1 รอบกับ API ของอั้ม (รอบัญชี + หน่วยทดสอบจากอั้ม ดู Blockers board)

**⏸ พักไว้ 20 พ.ย. (ดอนนี่กลับไปทำงานเสียงก่อน 22 พ.ย.) · กลับมาทำต่อได้ทันที**
- เสร็จแล้ว (commit ครบ ไม่มีงานค้างในเครื่อง): `lib/dispatch.ts`, `lib/dispatch-api.ts`, `lib/gps-core.ts`, `lib/gps-sender.ts`,
  `lib/use-unit-jobs.ts`, `lib/basemap.ts`, `lib/map-live.ts`, `components/dispatch/*` (OfferCard, AcceptSheet, DeclineSheet,
  JobCard, StatusButtons, ProblemSheet, CompleteSheet, JobMap, parts, useAction, dispatch.css, UnitScreen), `app/unit/page.tsx`
  · เทสต์ 20/20 · `tsc` / `eslint` / `next build` ผ่าน
- เหลือ: (1) ทดสอบจริง 1 รอบ (มอบงาน → รับ → ออกเดินทาง → ถึงแล้ว → นำส่ง → จบงาน) + ภาพหน้าจอมือถือ
  รอ: หน่วยทดสอบแยกจากหน่วยจริง + บัญชีทดสอบ (อั้มส่งตัวต่อตัว) + เคส `[DEMO]` ไม่มี LINE id (ต้องใช้ `x-intake-key` ดอนนี่ไม่มี)
  (2) ฟิล์ม deploy `d12efb4` (`/api/health` → `now`) แล้วเช็กว่าตัวนับถอยหลังขึ้น "เวลาจากเซิร์ฟเวอร์"
  (3) หนุนใส่ลิงก์ไป `/unit` + ป้าย "มีงานใหม่จากศูนย์" (ข้อเสนอใน Blockers board) (4) ตัดสินว่าจะ PR เข้า branch ไหน
- ยังไม่ได้ลองบนมือถือจริง: เสียงเตือน/สั่นตอนมีงานใหม่, Wake Lock, GPS ทุก 12 วิ

## 🎙 งานเสียง + ติดตามทีม (20 พ.ย., อนุมัติโดยหัวหน้าทีม)
- [x] STT server บน Mac (`tools/stt-server/`, `feat/donnie-voice`): mlx-whisper turbo, `X-STT-Secret`, 413 เกิน 5 MB/60 วิ, ตัดคำซ้ำ, ไม่เก็บเสียง/ข้อความ, `start.sh` + cloudflared · เทสต์ 14 ข้อ
- [x] `POST /api/voice/clean` (`phaima/voice.py`, `api/voice/clean.py`, `feat/donnie-voice`): Gemini แก้คำผิด ตรวจซ้ำในโค้ด (ตัวเลขใหม่/ยาวเกิน 30%/แก้ชื่อเกินสะกดผิด → ใช้ข้อความดิบ), หัวข้อจากกฎ OR Gemini, `fields` สำหรับเติมฟอร์ม, ล้มแล้วใช้กฎ · เทสต์ 23 ข้อ (mock) · spec `.kiro/specs/voice-intake/requirements.md`
- [x] ทดสอบ widget ปุ่มไมค์ (`feat/donnie-voice-line`): ไมค์จำลองเล่นเสียงสังเคราะห์ → STT จริง → การ์ดติ๊กครบ 5 ข้อ ข้อความลงช่อง · `node --test` 35 ข้อผ่าน
- [x] ติดตามทีม (`feat/donnie-tracking`, `feat/donnie-tracking-api`): **ถูกแทนแล้ว** ด้วย dispatch API ของอั้ม (`GET /api/track/:token` ซ้ำกัน) · push ไว้เป็นตัวอย่างเท่านั้น ห้าม merge ห้ามเปิด PR · ส่วนที่ยกไปใช้ต่อ: `lib/basemap.ts`, `lib/map-live.ts`, `lib/live-position.ts`

### ก่อน 22 พ.ย. (งานเสียงที่เหลือ · เปลี่ยนแผน 20 พ.ย.: ดอนนี่กลับมาทำก่อน /unit · พร้อมในเครื่องภายในเย็น 21, deploy ครั้งเดียวเช้า 22)
- [x] แก้บั๊ก: ปุ่มเสนอ "ใส่จำนวนคน / ใส่เบอร์" ไม่ขึ้นในเทสต์ (ต้นเหตุ: token หมดอายุ/ไม่มี token ตอนเปิดผ่าน LIFF → 401 · `2706721`)
- [ ] ทดสอบด้วยเสียงคนจริง + มือถือจริง (Android Chrome, iPhone Safari) + browser ในแอป LINE (ไมค์ / Web Speech ใช้ได้ไหม)
- [ ] ทดสอบ Gemini จริงกับ `/api/voice/clean` (ยังไม่มีคีย์ในเครื่อง)
- [ ] ให้ฟิล์มใส่ env (`WHISPER_URL`, `STT_SHARED_SECRET` ใน phaima-line · `INTAKE_API_KEY` ใน phaima-classify) แล้ว deploy
- [ ] วิธีกันพลาดวัน pitch: named tunnel (ต้องมีโดเมนบน Cloudflare) หรือ quick tunnel + redeploy ตอนเช้า (ดู `tools/stt-server/README.md`)
- [ ] "พูดเป็นฟอร์ม" ตามที่ทีมกู้ภัยขอ: ต่อ `fields` เข้าฟอร์มให้ครบ

## Notes / Gotchas
- `classify` ห้าม throw — คืนค่าเสมอ
- ไม่มี API key ใน repo (Bedrock ใช้เซสชัน AWS/IAM ไม่ใช่ key)
- ภาษาไทยไม่มีช่องว่าง → ใช้ `includes()` ไม่ต้อง tokenize

## Log
| เวลา | ทำอะไร | commit/PR |
|---|---|---|
| 2026-11-15 | `classify_text`: กฎคีย์เวิร์ด + `urgency` 1–5 (ติดหลังคา/จมน้ำ→5) + `vulnerable` (child/elderly/pregnant/sick) + `people` (null ถ้าไม่ระบุ) ด้วยกฎล้วน; เทสต์ผ่าน 128 ข้อ | a6fee3c, a8a8947, 07c6679 |
| 2026-11-15 | ต่อ Bedrock `anthropic.claude-sonnet-5` ใน ap-southeast-1 แทน Gemini; ประโยคเดโมได้ method=bedrock, flood, urgency 5, vulnerable [child], people 2 | a6fee3c |
| 2026-11-15 | validate: label นอกรายการ/Bedrock ล้ม → ใช้กฎแทน (urgency มาจากกฎเสมอ อยู่ในช่วง 1–5) | a8a8947 |
| 2026-11-15 | เทสต์: seed 30 ข้อความ + ประโยคเดโม → flood/5/[child]/people=2 (ตรวจกับ `data/requests.json`) | a8a8947, 07c6679 |
| 2026-11-15 | โครงสไลด์ 10 หน้า (ปัญหา→solution→demo→tech→roadmap→ปิด) สร้างด้วย `npm run deck` + คลิป 3D 13 วินาที | 8053b6c, 4186e81 |
| 2026-11-15 11:45 | คลิป + สไลด์ 6: การ์ด classify แสดง urgency / กลุ่มเปราะบาง / จำนวนคนจากผลจริง · จำนวนเทสต์นับจาก pytest ตอน build (`pitch/deck/facts.py`) | e912b53 |
| 2026-11-15 11:48 | merge `origin/feat/film-kiro-bootcamp` (rescue/, data ทีม/พื้นที่/hazard profile, spec triage-suggest, steering tech/structure) · conflict 3 ไฟล์ตามที่ตกลง · เทสต์ 23 + 128 ผ่าน | 71adc3a |
| 2026-11-15 11:48 | hook `.kiro/hooks/pytest-on-save.json`: บันทึก .py ใน rescue/ หรือ phaima/ → `uv run pytest -q` | c6bec9a |
| 2026-11-15 14:00 | spec Agent design: แถว `score_case` ใช้ชื่ออาร์กิวเมนต์ตรง `tools.py` (vulnerable_people, immobile_people) | c355abe |
| 2026-11-15 14:00 | เทสต์ `test_tool_returns_json` ไม่เรียก Bedrock จริงอีก (ทั้งชุด 151 ข้อ offline, 0.6 วินาที) | 8a8993a |
| 2026-11-15 14:00 | คลิป p3 + สไลด์ 7 ใหม่: score_case 73/100 (25/35 · 20/25 · 15/20 · 13/20) และทีม 3 + ทีมที่ถูกตัด 3 ทีม จาก `rules.py` ของฟิล์ม ตอน build | 31915fb |
| 2026-11-15 14:02 | สไลด์เดโมสด (หน้า 9) ใช้ข้อความของคลิป = เคสอ้างอิง R2.1 | 8bd6084 |
| 2026-11-15 14:08 | ข้อเสนอให้ฟิล์ม: `classify_hazard` เป็น tool แรกของ agent (ไม่มี profile → ส่งต่อคน, ไม่ส่ง urgency) + diff 3 ไฟล์ ลองใน worktree ผ่าน 153 ข้อ | 5d980b1 |
| 2026-11-15 14:09 | สไลด์ 9 ข้อ 2 ตรงความจริง: agent รันในเครื่อง เรียก score_case → suggest_team · AgentCore 21 พ.ย. | 39143df |
| 2026-11-15 14:30 | R10 ผ่าน aws-mcp (อ่านอย่างเดียว): บัญชี 082473263429 role BedrockPower · ap-southeast-1 มี 39 models · `anthropic.claude-sonnet-5` เป็น Anthropic ตัวเดียวที่ ON_DEMAND (ที่เหลือต้องใช้ inference profile ที่บัญชีทีมไม่อนุญาต) · check_bedrock READY · agentcore 0.30.0 | – |
| 2026-11-17 | classify service ให้อั้ม (`CLASSIFY_URL`): `POST /api/classify {text}` → `{hazard,urgency,people,vulnerable,summary}` ตาม `backend/src/types.ts` · 8 ภัยแปลงเหลือ 5 (ไฟป่า→fire, พายุ/เจ็บป่วย→other) · กฎล้วนเป็นค่าเริ่มต้น ไม่ต้องใช้ AWS · ยังไม่ได้ deploy (รอทีมเลือกที่วาง) · เทสต์ 170 ผ่าน | (commit นี้) |
| 2026-11-17 | deck 12 หน้าโทนกลางคืน: ภาพจำลอง AI 5 ภาพ (ติดป้าย), Morph + Ken Burns, หัวข้อ Kanit, เลข 73 เป็นจุดเด่น, คลิปในกรอบมือถือ, หน้าจอจริงจาก dashboard (leader-a iPad, member-a มือถือ) · validate.py ผ่าน | (commit นี้) |
| 2026-11-17 | แก้ตามฟิล์ม: "ยายติดเตียง" ได้ elderly + bedridden (เดิม sick) · เพิ่ม ยาย/ตา/ปู่/ย่า/ตายาย แบบกันคำซ้อน (ขยาย, อย่า, ตาม, ตาย) · ติดเตียง/เดินไม่ได้ → bedridden ตาม seed และ backend · ลูกสาว/ลูกค้า/ลูกทีม ไม่นับเป็นเด็ก · เทสต์ 185 ผ่าน | (commit นี้) |
| 2026-11-18 | classify: น้ำท่วมที่ไม่มีคำว่า "น้ำท่วม" · เพิ่มระดับน้ำตามร่างกาย (เข่า/เอว/อก/คอ/หัว/หลังคา), น้ำ…กำลังขึ้น, น้ำเข้าบ้าน, น้ำสูง · น้ำถึงคอ/หัว/หลังคา → urgency 5 · ไม่นับ น้ำขึ้นน้ำลง/ขอน้ำดื่ม · ข้อความของฟิล์มได้ flood, urgency 4, elderly+bedridden · เทสต์ 195 ผ่าน | (commit นี้) |
| 2026-11-18 | Gemini ดึงข้อเท็จจริง (`phaima/gemini.py`, Interactions API, structured JSON, store=false, คีย์จาก env ส่งใน header): hazard, people, vulnerable, ระดับน้ำ, ติดอยู่, บาดเจ็บ · ทุกค่าตรวจกับรายการ ไม่รู้จัก → ทิ้ง · urgency คิดด้วยกฎ (`score_facts`) เอาค่าสูงกว่าระหว่างกฎข้อความกับกฎข้อเท็จจริง · ไม่มีคีย์/LLM_ENABLED=false/timeout 3 วิ/JSON พัง → keyword · ไม่ต้องมี requirements.txt (ใช้ stdlib) · เทสต์ 207 ผ่าน (mock, ไม่เรียกจริง) | (commit นี้) |
| 2026-11-19 | summary = หัวเรื่องเคสภาษาไทย ≤ 80 ตัว เช่น `น้ำท่วม · ผู้สูงอายุติดเตียง · 2 คน · ติดอยู่ออกไม่ได้ น้ำกำลังขึ้น` (ไม่มี urgency/keyword/gemini/ชื่อกลุ่มอังกฤษ) · field ใหม่ `reason` (เหตุผลของคะแนน + ที่มา เป็นไทย ให้อั้มเก็บใน score_explanation) และ `method` (gemini/keyword/bedrock) · เทสต์ 215 ผ่าน | (commit นี้) |
| 2026-11-19 | Gemini: บันทึก error code ที่ Google ส่งกลับ (HTTP + status/reason + ข้อความบรรทัดแรก เช่น `HTTP 404 NOT_FOUND`, `HTTP 400 INVALID_ARGUMENT/API_KEY_INVALID`) ลง log ของ Vercel และ field `gemini_error` (ไม่มีคีย์/ข้อความเคส) · timeout 3 → 6 วิ · ทดสอบกับ Google จริงด้วยคีย์ปลอมแล้ว ได้ `API_KEY_INVALID` ถูกต้อง · `scripts/try-gemini.sh` ลองคีย์จริงในเครื่อง (อ่านคีย์จาก Keychain ไม่พิมพ์ ไม่เก็บไฟล์) · เทสต์ 223 ผ่าน | (commit นี้) |
| 2026-11-20 | งานเสียงเสร็จส่วนแรก แล้วพักถึงหลัง 22 พ.ย.: STT server + `/api/voice/clean` + widget ไมค์ · **ทดสอบด้วยเสียงสังเคราะห์ของ macOS เท่านั้น ยังไม่ได้ทดสอบเสียงคนจริง** · บั๊กปุ่มเสนอกรอกยังค้าง | bf3d3d1, 2ffb5c2, 913ab2f · 6c959f4 (`feat/donnie-voice-line`) |
| 2026-11-20 | ติดตามทีม (`feat/donnie-tracking-api` + หน้า `/track` บน `feat/donnie-tracking`) ถูกแทนด้วย dispatch API ของอั้ม (path `GET /api/track/:token` ซ้ำกัน) · เก็บไว้เป็นตัวอย่าง ห้าม merge · เขียนแทนอั้ม (migration + `backend/src/tracking/*`) และแทนหนุน (`middleware.ts`, `MyTasks.tsx`, `lib/types.ts`, `package.json`, `tsconfig.json`) เฉพาะใน branch ตัวอย่าง | f878273, 32eb998 |
| 2026-11-19 | `/unit`: `lib/dispatch.ts` type ตาม API อั้ม + ปุ่มต่อสถานะ + คนที่เหลือ + ตรวจจำนวน + error ไทย + นับถอยหลังจากเวลา server · เทสต์ 12 ข้อผ่าน | (commit นี้) |
| 2026-11-19 | `/unit`: `lib/dispatch-api.ts` เรียก API 8c ทุกตัว (งานเปิด, ทีม, ปลายทาง, รับ, ปฏิเสธ, สถานะ, จบงาน, GPS, ลิงก์ภารกิจ) + นาฬิกา server จาก `GET /api/health` เมื่ออั้มเพิ่ม `now` (ตอนนี้ยังไม่มี ใช้ทางสำรอง) | (commit นี้) |
| 2026-11-19 | `/unit`: ส่ง GPS `POST /api/dispatches/:id/location` ทุก 12 วิ (ส่งซ้ำแม้ไม่ขยับ), "ออกเดินทาง" ส่งทันที, ทีละคำขอ, 409 หยุดทันที, Wake Lock (ยกจาก `useTripSender`) · เทสต์ 8 ข้อ (fake timers) | (commit นี้) |
| 2026-11-19 | `/unit`: ยก `lib/basemap.ts` (Longdo + OSM สำรอง) และ `lib/map-live.ts` (ไอคอนเรือ/รถ + หมุดเลื่อนลื่น) จาก `feat/donnie-tracking` · `CaseMap` ใช้ basemap เดียวกัน | (commit นี้) |
| 2026-11-19 | `/unit`: `lib/use-unit-jobs.ts` โหลดงานเปิด + ทีม จาก API + Realtime `case_dispatches` ของทีมเรา + polling 20 วิ + เสียงเมื่อมีงานใหม่ + นาฬิกาสำรองจาก `created_at` ของ event | (commit นี้) |
| 2026-11-19 | `/unit`: การ์ดงานจากศูนย์ + นับถอยหลัง (เวลา server, ป้าย "เวลาโดยประมาณ" ถ้ายังไม่มี, หมดเวลาแล้วโหลดสถานะจาก API) + ยืนยันรับ (คน/อุปกรณ์ +/− ไม่เกินที่เหลือ) + ปฏิเสธ (ต้องเลือกเหตุผล) · กันกดซ้ำ + ลองใหม่ | (commit นี้) |
| 2026-11-19 | `/unit`: การ์ดงานที่กำลังทำ: ไป x คน · อุปกรณ์, ขั้นตอน + เวลา, แผนที่เล็ก (Longdo), นำทาง, สถานะ GPS, ลิงก์ภารกิจ (คัดลอก/แชร์ LINE/ทำใหม่) + ปุ่มสถานะใหญ่ (ออกเดินทาง/ถึงแล้ว/นำส่ง/ขัดข้อง/จบงาน, ปิดปุ่มที่ใช้ไม่ได้) + ขัดข้อง (เหตุผลด่วน) + จบงาน (ผล + ปลายทางจากรายชื่อศูนย์ เต็ม/ปิด = กดไม่ได้) | (commit นี้) |
| 2026-11-19 | `/unit`: หน้า `/unit` ของหัวหน้าหน่วย (งานใหม่ + เสียง/สั่น, งานที่กำลังทำ, ป้าย "เหลือ x/y", จบงานแล้วแจ้งว่าคน/อุปกรณ์กลับฐาน) · `next build` ผ่าน | (commit นี้) |
| 2026-11-19 | `/unit`: `node --test lib/*.test.mjs` ผ่าน 20/20 · อั้มตอบ: บั๊ก transporting แก้แล้วขึ้น DB (`d12efb4`), `/api/health` มี `now` แล้วรอฟิล์ม deploy (production ตอนนี้ยังตอบ `{"ok":true}` → `/unit` ใช้เวลาโดยประมาณไปก่อน), ไม่มี staging ใช้ production, บัญชีทดสอบส่งตัวต่อตัว · CORS ของ API อนุญาต `http://localhost:3000` ทดสอบจากเครื่องได้ | – |
| 2026-11-19 | `/unit` พักไว้ (กลับไปทำงานเสียงก่อน 22 พ.ย.) · เสร็จทุกไฟล์ตามแผน เหลือทดสอบจริง 1 รอบ รอหน่วยทดสอบ + เคส [DEMO] จากอั้ม | – |
| 2026-11-19 | เปลี่ยนลำดับ: งานเสียงกลับมาทำก่อน 22 พ.ย. · `/unit` พักไว้ (สถานะอยู่ใน `03_DONNIE` บน `feat/donnie-dispatch` `a8a964a`) · ทีมตัดสินหัวหน้าส่งลิงก์ภารกิจเข้ากลุ่มเอง (ไม่ใช้ shareTargetPicker) | – |
| 2026-11-20 | แก้บั๊กปุ่มเสนอกรอก: ต้นเหตุคือ token ของลิงก์หมดอายุหรือไม่มี (เปิดผ่าน LIFF) → ทุกคำขอ 401 แล้วจอบอก "ไม่ได้ยินเสียงพูด" · แก้: รับ token จาก `?t=` และ event `report-token`, ไม่มี token = "กำลังเตรียม…" ไม่ยิง API, 401 = หยุดอัดและบอกว่าลิงก์หมดอายุ · เขียนเทสต์ก่อน (แดง) แล้วแก้ ผ่าน 55/55 · ทดสอบในเบราว์เซอร์ 3 แบบ (ลิงก์หมดอายุ, token จาก LIFF, ปกติ) ด้วยไมค์จำลอง · merge ฟอร์มใหม่ของฟิล์ม เพิ่ม 3 บรรทัด | a847c12, 2706721 (`feat/donnie-voice-line`) |
| 2026-11-20 | แก้บั๊ก classify (อั้มเจอ): "ช่วยด้วย ติดอยู่ในอาคาร 3 คน" Gemini ตอบ flood ทั้งที่ไม่มีคำบอกภัย → เคสโซนแผ่นดินไหวกลายเป็นน้ำท่วม · แก้ prompt (ไม่มีหลักฐาน = other) + โค้ดเช็กหลักฐาน (ใช้ภัยจาก Gemini เมื่อกฎคำสำคัญเจอ หรือข้อความมีคำที่ภัยนั้นต้องมี เช่น "น้ำ" ไม่นับ ขอน้ำดื่ม/ห้องน้ำ/ไม่ไหว/ไฟดับ) + ไม่นับระดับน้ำถ้าข้อความไม่พูดถึงน้ำ · เทสต์ก่อน (แดง) แล้วแก้ ผ่าน 235 · merge เข้า `feat/donnie-voice` ผ่าน 258 · รอ push + ฟิล์ม deploy phaima-classify + อั้มรัน e2e | f00c60e (`feat/donnie-classify`), fdc475b (`feat/donnie-voice`) |
| 2026-11-20 | ดอนนี่รับงาน backend ทั้งหมดแทนอั้ม (ทีมตัดสิน): branch `feat/donnie-backend` จาก `efc221a` · เสร็จข้อแรก `GET /api/line/latest-case/:line_user_id` (ปุ่ม rich menu ติดตามความช่วยเหลือ) เทสต์ก่อน backend ผ่าน 40/40 · ยังไม่ push · ไม่ได้ทดสอบกับ DB จริง (ไม่มี key) | 804956a (`feat/donnie-backend`) |
