# แผนย้ายทุกอย่างไป AWS (ตัดสิน 4 ธ.ค. 2026: ย้ายทั้งหมด · แข่ง 9 ธ.ค.)

Region ap-southeast-1 · บัญชี sandbox 688933421400 · งบ US$500 (ใช้ไป ~US$9) · ไม่เกิน US$30/วัน

## ย้ายอะไรไปไหน
| ของเดิม | AWS | ประมาณค่าใช้จ่าย (เช็กราคาจริงก่อน deploy) |
|---|---|---|
| API NestJS (Vercel) | Lambda + CloudFront | แทบ 0 |
| LINE webhook + LIFF (Vercel) | Lambda + S3 + CloudFront | แทบ 0 |
| Dashboard Next.js (Vercel) | Amplify Hosting (ถ้า Next 16 ไม่รองรับ → Lambda + CloudFront) | ไม่กี่ดอลลาร์ |
| Supabase Postgres | Aurora PostgreSQL Serverless v2 + Data API (auto-pause) | ก้อนใหญ่สุด ประมาณ US$1-2/วันถ้าเปิดตลอด, น้อยกว่านั้นถ้าหยุดเองได้ |
| Supabase Auth | Cognito + Lambda user-migration trigger (ผู้ใช้เดิมล็อกอินด้วยรหัสเดิมครั้งแรก ระบบย้ายให้เอง) | ฟรีในโควตา |
| Supabase Storage | S3 private + presigned URL | แทบ 0 |
| Supabase Realtime | AppSync Events (ทางสำรอง: polling ทุก 10 วิ ซึ่งมีอยู่แล้ว 30 วิ) | แทบ 0 |
| STT Whisper บน Mac | Amazon Transcribe (th-TH) | คิดตามนาทีเสียง |
| Longdo แผนที่/ที่อยู่/เส้นทาง | Amazon Location Service (ทดสอบที่อยู่ไทยก่อน ถ้าแย่กว่า Longdo มาก คง Longdo) | ฟรีในโควตา |
| Lambda AI proxy | ลบ · API เรียก AgentCore ตรง | ลดลง |
| คีย์ | Secrets Manager | ~US$0.40/คีย์/เดือน |
| กันโจมตี | WAF บน CloudFront | ~US$5/เดือน + US$1/rule |
| งบ | AWS Budgets (เตือน US$400 และ US$20/วัน) | ฟรี |
| ย้ายไม่ได้ | LINE, feed จราจร Longdo | – |

## ตาราง (Supabase + Vercel เปิดเป็นตัวสำรองจนหลังแข่ง)
| วัน | งาน |
|---|---|
| 4-5 ธ.ค. | CDK ฐาน: Secrets, Budgets, Aurora, Cognito, S3, AppSync, WAF · ย้าย schema + ทดสอบฟังก์ชัน SQL ด้วยเคส `[DEMO]` |
| 5-6 ธ.ค. | Backend: เปลี่ยน supabase-js → SQL ผ่าน Data API, S3, Cognito ใน AuthGuard · deploy Lambda + CloudFront |
| 6-7 ธ.ค. | Frontend: อ่านผ่าน API แทน Supabase ตรง, login Cognito, realtime · deploy Amplify · LINE → Lambda · STT → Transcribe |
| 8 ธ.ค. | สลับ: copy ข้อมูล + ไฟล์ล่าสุด → เปลี่ยน URL LINE → ทดสอบครบ → **freeze** · ถ้าไม่ผ่าน demo ด้วยระบบเดิม |
| 9 ธ.ค. | แข่ง |

## ต้องการ
1. อีเมลรับแจ้งเตือนงบ
2. คนถือคีย์จริงใส่ลง Secrets Manager เอง (Supabase service key ชั่วคราวสำหรับย้ายข้อมูล, LINE secret/token, `INTAKE_API_KEY`, `DATA_ENC_KEYS`, `JOIN_CODE_PEPPER`, Longdo key)
3. AWS SSO ต้อง login ไว้ระหว่างทำ
