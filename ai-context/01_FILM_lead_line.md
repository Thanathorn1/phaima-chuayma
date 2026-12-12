# ฟิล์ม (นายอภิไช โฉมทอง) — หัวหน้าทีม · LINE OA / Webhook / LIFF / Repo / Vercel

> **AI ของฟิล์ม:** อ่าน `FLOW.md` แล้ว `00_PROJECT.md` ก่อน แล้วทำงานตาม "Next up" ทีละข้อ
> เสร็จแต่ละข้อ: ติ๊ก `[x]`, เขียน Log 1 บรรทัด, ย้าย Next up, commit
> ห้ามแก้ไฟล์นอก "ไฟล์ที่ดูแล" — ถ้าจำเป็น ให้เขียนใน Blockers board ของ `00_PROJECT.md`

> **อัปเดต 20 พ.ย. เช้า:** handoff คืน 19→20 ข้อ 1–2 เสร็จ · `/track/` + `/mission/` ขึ้นแล้ว · ฟิล์มทำหน้า กอ.ปภ `/command` + `/join` บน `feat/film-command-center` (`becfa12`) deploy แล้ว (รวม `/unit` ของดอนนี่ใน `feat/demo-integration`) · ดูกล่อง 20 พ.ย. ใน `00_PROJECT.md`
> ค้าง: ทดสอบ flow เต็มบนมือถือจริง (แจ้งเคส "ทดสอบ" → `/command` มอบ → `/unit` รับ → `/track/`) · แก้ spec R3.9 บน main (branch `docs/spec-r3-9-mission-link` มีแล้ว) · ~~หน้า `/track/` ลิงก์ผิดโชว์แผนที่~~ แก้แล้ว (`7c31915`)

## สถานะตอนนี้
- **Current:** _(ยังไม่เริ่ม)_
- **Next up:** ข้อแรกที่ยังไม่ติ๊กด้านล่าง
- **Blocked by:** –
- **Branch:** `feat/...`

## ไฟล์ที่ดูแล
- `app/api/line/webhook/route.ts`
- `app/liff/report/page.tsx`
- `lib/line.ts`
- `.env.example`, Vercel settings, merge `main`

## Dependencies (รอจากคนอื่น)
- อั้ม: `POST /api/cases` + `lib/supabase/server.ts` (ก่อน ~16:00)
- ดอนนี่: `lib/classify.ts` (ใช้ stub ไปก่อนได้)

## สิ่งที่ส่งให้คนอื่น (ต้องเสร็จตามเวลา)
- **ด่วนสุด (ชม.แรก):** repo + Next.js scaffold + Vercel deploy + env ครบ → ทุกคนเริ่มได้
- `notifyVictim()` ใน `lib/line.ts` ให้อั้มเรียก (ก่อน 17:00)

## Tasks
### Phase 0 — Setup (ชม.แรก)
- [ ] สร้าง Next.js + Tailwind + shadcn/ui, push `main`
- [ ] Deploy Vercel, ใส่ ENV ทั้งหมด, แชร์ `.env.local` ในกลุ่ม (ไม่ commit)
- [ ] สร้าง LINE OA + Messaging API channel + LIFF app (size: full)
- [ ] ตั้ง branch protection / ตกลง PR flow

### Phase 1 — ถึง 18:00
- [ ] webhook: verify `x-line-signature` (HMAC-SHA256 ด้วย channel secret)
- [ ] webhook: รับ text/location message → `classify()` → insert case → reply "ได้รับแจ้งแล้ว"
- [ ] Rich menu: ปุ่ม "แจ้งเหตุ" เปิด LIFF
- [ ] LIFF form: ข้อความ, จำนวนคน, กลุ่มเปราะบาง (checkbox), location (geolocation / ปักหมุด) → `POST /api/cases` พร้อม `liff.getProfile().userId`
- [ ] `lib/line.ts` → `notifyVictim()` (push message)
- [ ] ทดสอบ end-to-end กับอั้ม+หนุน ✅ **Checkpoint 18:00**

### Phase 2 — ถึง 00:00
- [ ] ข้อความ notify กรณี join / done
- [ ] Merge ทุก feature, ทดสอบเดโมน้ำท่วมบน production ✅ **Checkpoint 00:00**

### Phase 3 — ถึง 04:00
- [ ] Hardening: webhook ตอบ 200 เสมอ (ทำงานหนักแบบ try/catch), log error
- [ ] Feature freeze, tag `v1-demo`

## Notes / Gotchas
- webhook ต้องตอบ 200 ไว (LINE timeout) — อย่ารอ Gemini นานเกิน ~5s
- LIFF ต้องใช้ HTTPS → ทดสอบบน Vercel preview หรือ ngrok
- push message free tier มีโควตา/เดือน — ใช้ reply token เมื่อทำได้

## Log
| เวลา | ทำอะไร | commit/PR |
|---|---|---|
