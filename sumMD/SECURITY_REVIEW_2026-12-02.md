# Security review 2 Dec 2026 (skill: agent-security-defense)

อ่านโค้ดอย่างเดียว ไม่ได้แก้ ไม่ได้ต่อ Supabase / AWS / LINE · ขอบเขต: backend API, AI/LINE pipeline, RLS + secrets + dashboard
ไม่พบ Critical · ปัญหาหลักคือ **ข้อมูลผู้ประสบภัยรั่วข้ามศูนย์ผ่านบัญชีหัวหน้าหน่วย/ลูกทีม**

> **อัปเดตเย็น 2 ธ.ค.:** แก้ในโค้ดแล้ว 1–12, 14, 16, 18–21 (branch `feat/merge-nearby-cameras`) แต่ **ยังไม่ apply migration / ไม่ deploy** ระบบที่ใช้งานจริงยังมีช่องเหล่านี้อยู่ · ที่เหลือ 13, 15, 17, 22 + ส่วนที่ต้องทำใน console ดูตารางใน `สรุปงาน.md`

## สรุปความเสี่ยง
- กันรั่ว API: **ยังไม่ครบ** dispatcher ถูกจำกัดศูนย์แล้ว แต่ leader/member ของศูนย์ไหนก็อ่านเคส เบอร์ LINE uid ข้อความ รูป แชท ของทุกศูนย์ได้ (ทั้ง API และ RLS)
- กันโจมตี: พื้นฐานมีแล้ว (auth, HMAC LINE, SSRF, เข้ารหัสกล้อง, schema LLM, headers) ที่ยังขาด: rate limit ส่วนกลาง, จำกัดค่าใช้จ่าย AI, CSP บังคับ, WAF
- "ป้องกันทุกรูปแบบ" ทำไม่ได้ 100% เป้าคือปิดช่องที่รู้ จำกัดความเสียหาย และตรวจจับได้

## Findings (เรียงตามความสำคัญ)
| # | ระดับ | ปัญหา | หลักฐาน | วิธีแก้ |
|---|---|---|---|---|
| 1 | High | leader/member ทุกศูนย์อ่านเคสทุกศูนย์ได้ รวม `reporter_contact`, `reporter_line_uid`, `raw_message`, พิกัด (RLS ตั้งใจเปิดไว้สำหรับขอกำลังเสริม) | `20261129000000_rls_dispatcher_own_centre.sql:3-31`, `case-scope.ts:8` | จำกัดเป็นศูนย์ตัวเอง + เคสที่ทีมอยู่ใน `case_units`/`case_dispatches`; ขอกำลังเสริมให้ผ่าน API ที่ส่งเฉพาะข้อมูลจำเป็น |
| 2 | High | ตารางลูก (chat, `case_media`, `case_updates`, `case_dispatches`, `merge_suggestions`) ใช้ `_case_visible` เดียวกัน รั่วแบบเดียวกัน | migration เดียวกัน `:17-45` | แก้พร้อม #1 |
| 3 | High | API `assertCaseVisible` เช็กเฉพาะ dispatcher: `/cases/:id/media`, `/chat`, `/merged`, `teams-eta`, `road-events` เปิดให้ leader/member ทุกศูนย์ | `common/case-access.ts:11` | เช็กศูนย์ทุก role (หรือทีมอยู่ในเคส) |
| 4 | High | `confirm_merge`/`reject_merge`/`unmerge_case`/`clear_screening` เช็กแค่ role ไม่เช็กศูนย์ ศูนย์ B แก้การรวมของศูนย์ A ได้ถ้ารู้ id | `20261120000100_dispatcher_merge.sql:6`, `hazards.controller.ts:41-49` | SQL เช็ก `command_center_id` = ศูนย์ผู้เรียก + `assertCaseVisible` ใน controller |
| 5 | High | `GET /cases`, `/cases/screening` ใช้ `select('*')` ส่ง `track_token` + เบอร์ + LINE uid ให้ลูกทีม; ถือ `track_token` = สวมรอยผู้แจ้งได้ (อัปโหลดสื่อ, ดูตำแหน่งหน่วย) | `cases.service.ts:142,195` | ระบุคอลัมน์ชัด ตัด token/เบอร์/uid ยกเว้น dispatcher ศูนย์นั้น |
| 6 | High | กรองศูนย์แบบ fail-open: บัญชีที่ `command_center_id` เป็น null เห็นทุกเคส (`list`, `screening`, dispatches) | `cases.service.ts:147,203`, `dispatch.service.ts:323` | null = คืนว่าง / `NO_CENTER` |
| 7 | High | ค่าใช้จ่าย AI: Lambda URL `phaima-ai-proxy` auth NONE กันด้วย key เดียว ไม่มี reserved concurrency / budget | `tools/aws/make_classify_proxy.py:110-113` | reserved concurrency + AWS Budget alarm + IAM auth หรือ WAF |
| 8 | High | ไม่มี rate limit ที่ LINE webhook / `/api/report` / `POST /cases`: สแปมสร้างเคสท่วมคิว + เรียก LLM ทุกข้อความ | `line/api/webhook.js:86-92`, `line/api/report.js:50-70` | จำกัดต่อ LINE user (เช่น 5 เคส/ชม.) + cap ต่อวัน |
| 9 | Medium | rate limit เชื่อ `x-forwarded-for` ตัวซ้ายสุด (ปลอมได้) และนับรายอินสแตนซ์ | `common/rate-limit.ts:11-12` | ใช้ IP จาก platform + ที่เก็บกลาง (DynamoDB/Redis/WAF rate rule) |
| 10 | Medium | `members` อ่านข้ามศูนย์ได้ รวม `phone`, `code` | `20261129000000...sql:55-59` | จำกัดศูนย์/ทีม หรือ view ไม่มี phone |
| 11 | Medium | LINE webhook ไม่กัน replay/redelivery → เคสซ้ำ + LLM ซ้ำ | `line/api/webhook.js:24-60` | dedupe `webhookEventId` |
| 12 | Medium | urgency ตอน AI ล่ม (keyword fallback) ไม่ถูก cap; เขียนคำว่า "ด่วน/หลังคา" ได้ 5 | `classify.service.ts:62-88` | fallback สูงสุด 4, 5 ต้องคนยืนยัน |
| 13 | Medium | `x-relay-key` ฝังในแอป → `/beacons/sync` เปิดจริง สร้างเคสจำนวนมากได้ | `relay-key.guard.ts:7` | จำกัดต่ออุปกรณ์/ต่อ sync |
| 14 | Medium | บัญชีเดโม + รหัสจริงในหน้า login | `app/login/page.tsx:9-15` | ลบ + เปลี่ยนรหัส + revoke session |
| 15 | Medium | CSP ยัง Report-Only, `unsafe-inline`, `connect-src https:` | `next.config.ts:9-29` | บังคับใช้ + จำกัด host |
| 16 | Medium | `/preview/*` เปิดใน production | `lib/preview.ts:6` | ตั้ง `NEXT_PUBLIC_PREVIEW_OFF=1` |
| 17 | Medium | `backend/.env` มี service-role key จริงในเครื่อง (ไม่ได้ track) | `backend/.env` | ถ้าเคยแชร์โฟลเดอร์ ให้ rotate; บน AWS ใช้ Secrets Manager |
| 18 | Low | reporter text ส่ง LLM ไม่มี delimiter `<report>`; prompt ใน `classify.py` ไม่มีบรรทัดกัน injection | `facts.py:19-21`, `classify.py:81-84` | ห่อ `<report>…</report>` + เพิ่มกฎ |
| 19 | Low | `JOIN_CODE_PEPPER` ไม่ตั้ง = fallback hash เก่า (fail-open); `CORS_ORIGINS` ไม่ตั้ง = localhost | `join-code.ts:13`, `main.ts:16` | production ไม่มีค่า = ไม่ยอม start |
| 20 | Low | mission link ส่ง `member_id` + พิกัดฐานละเอียด; track link อยู่ 7 วันหลังปิด | `public.controller.ts:50-56` | ตัด `member_id`, ปัดพิกัด, ลดอายุ |
| 21 | Low | ไฟล์ `_*.log/_*.cmd/_*.txt`, `backend/supabase/.temp/` ไม่อยู่ใน `.gitignore` | root | เพิ่มใน `.gitignore` แล้วลบ |
| 22 | Low | AgentCore ใช้ session id เดียวทุกคน, role ที่ CDK สร้างยังไม่ได้ตรวจ least privilege | `handler.py`, `cdk-stack.ts` | session ต่อ request, จำกัด role ให้ InvokeModel โมเดลเดียว |

## มีแล้ว (ไม่ต้องทำซ้ำ)
- ทุก endpoint มี guard ยกเว้น `/track/:token`, `/mission/:token`, `/join` (token 244-bit, rate limit, 404)
- dispatcher ถูกจำกัดศูนย์ทั้ง DB และ API · anon อ่านตารางไม่ได้ · `case_sources`, `audit_log`, `line_drafts` อ่านได้เฉพาะ service role
- ฟังก์ชันที่รับ `p_member_id` ให้เฉพาะ service role · SECURITY DEFINER ตั้ง `search_path` ครบ
- bucket สื่อ private, signed URL 10 นาที, ตรวจชนิด/ขนาดไฟล์
- กล้อง: AES-256-GCM, ไม่คืนที่อยู่, SSRF guard, ศูนย์ใครศูนย์มัน
- LINE: HMAC ตรวจ constant-time, LIFF id token ตรวจฝั่ง server, report token AES-GCM มีอายุ
- AI: LLM ไม่มี tool, output ผ่าน schema/enum, urgency คิดจากกฎ ไม่ใช่ LLM, timeout + จำกัดขนาด, ไม่ log ข้อความ/เบอร์
- ValidationPipe whitelist, CORS ระบุ origin, security headers, error ไม่ส่ง stack
- ไม่พบ key ฝังในไฟล์ที่ track ใน git

## ยังไม่ได้ตรวจ
- ประวัติ git (secret ที่เคย commit แล้วลบ) · log ที่ไม่ได้ track มีข้อมูลส่วนตัวไหม · IAM role จริงบน AWS console · `line/lib/store.js`, `chat.js`
