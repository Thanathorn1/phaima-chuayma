# คู่มือเรียก Backend สำหรับ Dashboard (หนุน · 04)

> เขียนโดยอั้ม (02) · อ้างอิงโค้ดใน branch `feat/aum-nestjs-backend` · ถ้าไม่ตรงกับที่เจอจริง บอกอั้ม
> AI ของหนุน: อ่านไฟล์นี้แทนการเดา API · **ห้ามใช้ service role key ฝั่ง client**

## 1. URL และ port

| ใช้ตอน | Base URL | หมายเหตุ |
|---|---|---|
| **ใช้งานจริง / ทดสอบบนมือถือ** | `https://phaima-api.vercel.app/api` | ไม่มี port (HTTPS 443) · เช็ก `/api/health` → `{"ok":true}` |
| รัน backend บนเครื่องตัวเอง (ไม่จำเป็น) | `http://localhost:3001/api` | port ตั้งด้วย env `PORT` ค่าเริ่มต้น `3001` |

- ทุก path ขึ้นต้นด้วย `/api`
- dashboard ตั้งค่าใน `.env.local`:
  ```
  NEXT_PUBLIC_API_URL=https://phaima-api.vercel.app/api
  NEXT_PUBLIC_SUPABASE_URL=https://ozgolnurzkgobhwvztrd.supabase.co
  NEXT_PUBLIC_SUPABASE_ANON_KEY=<publishable key: Supabase → Project Settings → API Keys>
  ```
- **CORS:** API บน Vercel อนุญาต `https://phaima-chuayma.vercel.app` แล้ว ถ้า dev ที่ `http://localhost:3000` แล้ว
  browser ขึ้น CORS error → ให้ฟิล์มเพิ่ม `http://localhost:3000` ใน `CORS_ORIGINS` บน Vercel (คั่นด้วย `,`)
  · ถ้ารัน backend เองบนเครื่อง ค่าเริ่มต้นอนุญาต `http://localhost:3000` อยู่แล้ว

## 2. Login และ header

1. ล็อกอินด้วย Supabase Auth (email/password) ฝั่ง client ด้วย publishable key
2. ทุก request ไป API ส่ง `Authorization: Bearer <session.access_token>` และ `Content-Type: application/json`
3. ไม่ต้องส่ง member id — backend หาเองจาก token → แถวใน `members` (`auth_user_id`)

```ts
// lib/api.ts
import { createClient } from '@/utils/supabase/client';

const API = process.env.NEXT_PUBLIC_API_URL!;

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const { data } = await createClient().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ApiError(401, 'UNAUTHORIZED', 'ยังไม่ได้ล็อกอิน');

  const res = await fetch(API + path, {
    method: init.method ?? 'GET',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, json.code ?? 'ERROR', json.error ?? res.statusText);
  return json as T;
}

// ตัวอย่าง
// await api(`/cases/${id}/accept`, { method: 'POST' });
// await api(`/cases/${id}/backup`, { method: 'POST', body: { backup_note: 'ต้องการ: เรือเพิ่ม' } });
```

**ข้อมูลของคนที่ล็อกอิน** (ใช้ซ่อน/แสดงปุ่ม) — อ่านตรงจาก Supabase ได้ ไม่ต้องผ่าน API:
```ts
const { data: { user } } = await supabase.auth.getUser();
const { data: me } = await supabase.from('members')
  .select('id, name, role, team_id, team:teams(id, name, capabilities, lat, lng)')
  .eq('auth_user_id', user!.id).single();
// me.role = 'leader' | 'member'
```
ถ้าไม่เจอแถว = บัญชีนี้ยังไม่ได้ผูกกับหน่วย (API จะตอบ 403 `NOT_STAFF`)

## 3. Endpoints ที่ dashboard ใช้

`:id` ต้องเป็น UUID ของเคส (ไม่ใช่ ทำให้ได้ 400 `VALIDATION`)

| Method | Path | ใครกดได้ | Body | สำเร็จ | Error ที่ต้องจัดการ |
|---|---|---|---|---|---|
| GET | `/cases` หรือ `/cases?status=pending` | ทุก staff | – | 200 `Case[]` | 401, 403 `NOT_STAFF` |
| POST | `/cases/:id/accept` | leader · เคส `pending` | – | 200 `Case` | 403 `NOT_LEADER` · 409 `ALREADY_TAKEN` |
| POST | `/cases/:id/backup` | leader ของ**หน่วย lead** | `{ "backup_note": "1–500 ตัวอักษร" }` | 200 `Case` (→ `in_progress`, `needs_backup=true`) | 403 `NOT_LEAD_TEAM` · 409 `INVALID_STATE` |
| POST | `/cases/:id/join` | leader **หน่วยอื่น** · เคสขอกำลังเสริม | – | 200 `CaseUnit` (`role:'support'`) | 409 `ALREADY_JOINED` · 409 `NO_BACKUP_REQUEST` |
| POST | `/cases/:id/assign` | leader ที่หน่วยอยู่ในเคส | `{ "member_id": "<uuid>" }` (ต้องเป็นลูกทีมหน่วยตัวเอง) | 200 `Assignment` | 403 `NOT_IN_CASE` · 409 `ALREADY_ASSIGNED` |
| POST | `/cases/:id/updates` | ทุกคนที่หน่วยอยู่ในเคส | `{ "note": "1–2000 ตัวอักษร" }` | **201** `Update` | 403 `NOT_IN_CASE` |
| POST | `/cases/:id/close` | leader ของ**หน่วย lead** | – | 200 `Case` (`done`) | 403 `NOT_LEAD_TEAM` · 409 `INVALID_STATE` |
| GET | `/health` | ไม่ต้องล็อกอิน | – | 200 `{"ok":true}` | – |

- `?status=` รับได้: `pending` · `accepted` · `in_progress` · `done` · ไม่ใส่ = ทุกสถานะ
- `GET /cases` เรียง **`urgency` มาก→น้อย แล้ว `created_at` เก่า→ใหม่** (สูงสุด 500 เคส) และแนบหน่วยในเคสมาให้:
  `case_units: [{ id, team_id, role: 'lead'|'support', assigned_at, ..., team: { id, name } }]`
- body ห้ามมี field เกิน (ได้ 400 `VALIDATION`)
- `POST /api/cases` (สร้างเคส) และ `POST /api/beacons/sync` **ไม่ใช่ของ dashboard** (ใช้ key ของ server/แอป)

## 4. เงื่อนไขซ่อน/แสดงปุ่ม (ตรงกับกฎใน DB)

ซ่อนปุ่มเป็นแค่ UX — ถ้ากดผิดเงื่อนไข API จะปฏิเสธเองอยู่แล้ว

| ปุ่ม | แสดงเมื่อ |
|---|---|
| รับเคส | `me.role==='leader'` และ `case.status==='pending'` |
| ขอกำลังเสริม | `me.role==='leader'` และ `case.lead_team_id===me.team_id` และ status เป็น `accepted`/`in_progress` |
| เข้าร่วม (แท็บกำลังเสริม) | `me.role==='leader'` และ `case.needs_backup` และ status `accepted`/`in_progress` และ**ไม่มี** `case_units` ที่ `team_id===me.team_id` |
| มอบงาน | `me.role==='leader'` และมี `case_units` ของหน่วยเรา (ลูกทีมให้เลือกจาก `members` ที่ `team_id===me.team_id`) |
| อัปเดตงาน | มี `case_units` ของหน่วยเรา (ทั้ง leader และ member) |
| ปิดเคส | `me.role==='leader'` และ `case.lead_team_id===me.team_id` และ status ไม่ใช่ `pending`/`done` · ต้องยืนยันก่อน (ย้อนกลับไม่ได้) |

ผลข้างเคียงที่ UI ควรรู้: `backup` และ `assign` ครั้งแรกเปลี่ยนสถานะเป็น `in_progress` · `close` → `done`

## 5. ข้อความ error ที่แนะนำ

ทุก error เป็น `{ "error": "ข้อความภาษาอังกฤษ", "code": "..." }` → แสดงข้อความไทยตาม `code`

| HTTP | code | แสดงให้ผู้ใช้ |
|---|---|---|
| 401 | `UNAUTHORIZED` | หมดเวลาเข้าสู่ระบบ → พาไปหน้า login |
| 403 | `NOT_STAFF` | บัญชีนี้ยังไม่ได้ผูกกับหน่วยกู้ภัย ติดต่อผู้ดูแล |
| 403 | `NOT_LEADER` | เฉพาะหัวหน้าหน่วยเท่านั้น |
| 403 | `NOT_LEAD_TEAM` | เฉพาะหัวหน้าหน่วยที่รับเคสนี้ |
| 403 | `NOT_IN_CASE` | หน่วยของคุณไม่ได้อยู่ในเคสนี้ |
| 404 | `NOT_FOUND` | ไม่พบเคส (อาจถูกลบ) → รีเฟรชคิว |
| 409 | `ALREADY_TAKEN` | หน่วยอื่นรับเคสนี้ไปแล้ว → รีเฟรช |
| 409 | `ALREADY_JOINED` | หน่วยของคุณอยู่ในเคสนี้แล้ว |
| 409 | `NO_BACKUP_REQUEST` | เคสนี้ไม่ได้ขอกำลังเสริมแล้ว |
| 409 | `ALREADY_ASSIGNED` | มอบงานให้คนนี้ไปแล้ว |
| 409 | `INVALID_STATE` | สถานะเคสเปลี่ยนไปแล้ว → รีเฟรช |
| 400 | `VALIDATION` | ข้อมูลไม่ครบ/ไม่ถูกต้อง (ดู `error`) |
| 500 | `INTERNAL` | ระบบขัดข้อง ลองใหม่อีกครั้ง |

## 6. อ่านข้อมูล + Realtime ตรงจาก Supabase

staff ที่ล็อกอินแล้ว**อ่าน**ได้ (RLS) แต่**เขียนไม่ได้** — การเปลี่ยนข้อมูลทุกอย่างต้องผ่าน API ข้างบน

| ตาราง | อ่านได้ | Realtime |
|---|---|---|
| `cases` | ✅ | ✅ |
| `case_units` | ✅ | ✅ |
| `case_updates` | ✅ | ✅ |
| `beacon_reports` | ✅ | ✅ |
| `teams`, `members`, `case_assignments` | ✅ | – |
| `case_sources`, `audit_log` | ❌ (ตั้งใจ) | – |

```ts
supabase.channel('queue')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'cases' }, () => refetch())
  .on('postgres_changes', { event: '*', schema: 'public', table: 'case_units' }, () => refetch())
  .subscribe();
```
ต้อง subscribe **หลังล็อกอิน** (RLS ใช้ token ของ user) · ง่ายสุด: เห็น event แล้วเรียก `GET /cases` ใหม่

timeline ของเคส: `supabase.from('case_updates').select('*, member:members(name)').eq('case_id', id).order('created_at')`

## 7. รูปร่าง `Case` (field ที่ใช้บ่อย)

```ts
type Case = {
  id: string; created_at: string; updated_at: string;
  status: 'pending' | 'accepted' | 'in_progress' | 'done';
  hazard_type: 'flood' | 'earthquake' | 'wildfire' | 'landslide' | 'storm' | 'other';
  urgency: number;                 // 1–5 ใช้เรียงคิวและสี (5 วิกฤต · 4 ด่วน · 3 ปกติ)
  urgency_score: number | null;    // 0–100 ยังว่าง (รอทีมตัดสิน ข้อขัดแย้ง #1)
  summary: string | null; raw_message: string | null;
  lat: number | null; lng: number | null; address: string | null;
  people_count: number | null;
  vulnerable: string[];            // เช่น 'child' 'elderly' 'bedridden' 'pregnant' 'disabled'
  reporter_type: 'self' | 'on_behalf' | null;   // on_behalf = พิกัดอาจเป็นของคนแจ้ง ไม่ใช่ผู้ประสบภัย
  credibility: 'high' | 'medium' | 'needs_review';
  lead_team_id: string | null;
  needs_backup: boolean; backup_reason: string | null;
  closed_at: string | null;
  // เคสจาก SOS beacon (Bluetooth): beacon_user_id ไม่ว่าง · hazard_type='other' · credibility='needs_review' เสมอ
  beacon_user_id: string | null; beacon_status: 1 | 2 | 3 | null;  // 2 บาดเจ็บ · 3 ติดอยู่ ออกเองไม่ได้
  beacon_battery: number | null; beacon_last_seen_at: string | null;
  case_units: { id: string; team_id: string; role: 'lead' | 'support'; assigned_at: string; team: { id: string; name: string } }[];
};
```
type เต็มอยู่ใน `backend/src/types.ts` · ไม่มี field "รอแล้วกี่นาที" หรือ "ระยะทาง" — คำนวณฝั่ง client
(`now - created_at` และ haversine จาก `me.team.lat/lng` → `case.lat/lng`)

## 8. ข้อมูลสำหรับทดสอบ

- ใน DB มี 5 หน่วยในเชียงใหม่ + 5 เคส `[DEMO]` สถานะ `pending` (น้ำท่วม 3 · แผ่นดินไหว 1 · ดินสไลด์ 1)
- บัญชีทดสอบ 3 คน (ขอรหัสจากอั้มทางแชทส่วนตัว **ห้ามใส่ในไฟล์/กลุ่ม**):

| email | role | หน่วย |
|---|---|---|
| `leader-a@test.local` | leader | ทีม 3 กู้ภัยสารภี (มีเรือ) |
| `leader-b@test.local` | leader | ทีม 4 USAR เชียงใหม่ (ไม่มีเรือ) |
| `member-a@test.local` | member | ทีม 3 กู้ภัยสารภี |

- ฉากเดโม: `leader-b` รับเคส "ติดอยู่บนหลังคา…" → ขอกำลังเสริม (เรือ) → `leader-a` เห็นในแท็บกำลังเสริม → เข้าร่วม → แผนที่แสดง 2 หน่วย
- ทดสอบเร็ว ๆ ด้วย curl:
  ```
  curl https://phaima-api.vercel.app/api/health
  curl -H "Authorization: Bearer <access_token>" https://phaima-api.vercel.app/api/cases?status=pending
  ```
- ทดสอบเสร็จแล้วอยากรีเซ็ตเคสเดโม → บอกอั้ม (มีสคริปต์ `supabase/scripts/cleanup_demo.sql` + `seed_demo.sql`)

## 8b. หน้าที่เพิ่มตาม submission (17 พ.ย.) — Command Center

| หน้าจอ | เรียก | ใครกด |
|---|---|---|
| คิว "อาจซ้ำ" | `GET /merge-suggestions?status=pending` → แต่ละแถวมี `case_a` (เคสเก่า เก็บไว้), `case_b` (เคสใหม่), `distance_m`, `time_diff_min`, `match_reasons[]` | ทุก staff ดู |
| ปุ่ม "ยืนยันรวม" / "ไม่ใช่เคสเดียวกัน" | `POST /merge-suggestions/:id/confirm` / `reject` | leader · 409 `INVALID_STATE` = มีคนตัดสินไปแล้ว หรือเคสใหม่มีทีมรับแล้ว → รีเฟรช |
| ปุ่ม "ยกเลิกการรวม" | `POST /cases/:id/unmerge` (id ของเคสที่ถูกรวม) | leader |
| คิว "รอตรวจสอบ" | `GET /cases/screening` → `screening_reasons[]` | ทุก staff ดู · เคสพวกนี้**ยังอยู่ในคิวหลัก** ให้แสดงป้าย ไม่ใช่ซ่อน |
| ปุ่ม "ตรวจแล้ว" | `POST /cases/:id/clear-review` | leader |
| ประกาศภัยรายพื้นที่ | `GET /hazard-zones` · `POST /hazard-zones {name, hazard_type, lat, lng, radius_m 100–100000}` · `POST /hazard-zones/:id/end` | leader ประกาศ/ยกเลิก |
| คำถามตามภัย | `GET /hazard-profiles` → `questions[]`, `required_capabilities[]` | ทุก staff |

- `GET /cases` **ไม่แสดงเคสที่ถูกรวมแล้ว** (`merged_into` ไม่ว่าง) · field ใหม่ใน `Case`: `merged_into`, `merged_at`, `screening_status` (`none`/`pending`/`cleared`), `screening_reasons`
- Realtime เพิ่ม: `merge_suggestions`, `hazard_zones` (staff อ่านได้) · `hazard_profiles` อ่านได้ ไม่มี realtime
- หลัก submission: ระบบ**เสนอ** คน**ยืนยัน** · การรวมผิดอันตรายกว่าไม่รวม → ปุ่มยืนยันรวมควรมี sheet ยืนยันก่อน

## 8c. ศูนย์สั่งการ กอ.ปภ (19 พ.ย.) — สัญญา API ตาม `.kiro/specs/command-center`

> อั้ม 19 พ.ย. · migration `20261119040000` + `050000` + `060000` **อยู่บน Supabase แล้ว** · โค้ด API อยู่บน branch `feat/aum-nestjs-backend` (รอฟิล์ม deploy `phaima-api`)
> ทุก endpoint ต้องมี `Authorization: Bearer <token>` ยกเว้น `/api/track/*` และ `/api/mission/*` · สิทธิ์เช็กใน SQL
> คำว่า "งาน" (dispatch) = แถว `case_dispatches` = 1 หน่วย × 1 เคส (spec เรียก deployment)

### บทบาทและสถานะ
- บทบาทใหม่ `dispatcher` (กอ.ปภ) · สร้างบัญชี: `cd backend` แล้ว `npm run make-dispatcher` (ใช้ `.env` ที่มี service role)
- **สถานะเคส (`cases.status`):** `pending` (รอหน่วย) → `dispatched` (ส่งหน่วยแล้ว รอยืนยัน) → `accepted` (กำลังเดินทาง) → `on_scene` (ถึงแล้ว) → `transporting` (นำส่ง) → `done` · `problem` (ขัดข้อง) · `in_progress` = ทางเดิม backup ยังมีอยู่
- **สถานะงาน (`case_dispatches.status`):** `offered` (ศูนย์มอบ) · `requested` · `accepted` · `en_route` · `on_scene` · `transporting` · `problem` · `completed` · `declined` · `cancelled`
- สถานะเคสคำนวณจากงานของหน่วย lead ให้อัตโนมัติ dashboard ไม่ต้องตั้งเอง
- `cases` มีเพิ่ม: `code` (`เชียงใหม่ · สันทราย · หนองหาร · 017`), `self_picked` (ป้าย "หน่วยรับเอง"), `declined_at` + `declined_reason` (ป้ายแดง "ถูกปฏิเสธ" เมื่อกลับเป็น `pending`), `outcome`, `destination` (+ `_id`, `_lat`, `_lng`), `people_helped`, `track_token`
- `teams` มีเพิ่ม: `kind`, `org_name` (มาจากไหน), `people_total`, `command_center_id`

### หนุน: แผนที่ กอ.ปภ (R1, R6a)
| ทำอะไร | เรียก | ได้อะไร |
|---|---|---|
| โหลดแผนที่ + แถบข้าง | `GET /api/command/overview` | `{center, cases:{status:n}, problems, overdue_offers:[…], teams:[{id,name,org_name,kind,status,lat,lng,capacity:{people_total,people_out,people_left,equipment:[{item,total,in_use,left}],label},jobs:[{dispatch_id,case_id,case_code,status,self_pick,label,position:{lat,lng,at},respond_by}]}]}` |
| เลือกเคส → รายชื่อหน่วย | `GET /api/cases/:id/teams-eta` | ต่อหน่วย: `distance_km`, `duration_min`, `distance_source` (`road`/`straight`), **`capacity.label` = "เหลือ 6/8 คน · เรือ 2/3"**, `missing` (อุปกรณ์ที่ภัยต้องใช้แต่ไม่เหลือ → เตือน ไม่บล็อก), `no_people_left` (ทำสีเทา) |
| กดชื่อหน่วย = มอบงาน | `POST /api/cases/:id/dispatch {team_id, note?}` | 201 งาน `offered` + `respond_by` (+3 นาที) · 409 `ALREADY_DISPATCHED` / `TEAM_OFFLINE` / `ALREADY_JOINED` |
| เตือนหน่วยไม่ตอบใน 3 นาที (R3.4) | `overview.overdue_offers` หรือดู `respond_by < now` จาก Realtime `case_dispatches` | ไม่ย้ายเคสเอง |
| ยกเลิกงานที่ยังไม่รับ | `POST /api/dispatches/:id/cancel {reason?}` | |
| ลงทะเบียนหน่วย (R2) | `POST /api/command/teams {name, org_name?, zone?, kind?, people_total?, equipment?:[{item,qty}], lat?, lng?, leader_name, leader_phone?}` | 201 `{team, leader, capacity, join_code, join_expires_at}` · **`join_code` ได้ครั้งเดียว** ให้หัวหน้าไป `/join` |
| +/− คนและอุปกรณ์ (R6a.5) | `PATCH /api/teams/:id/counts {people_total?, equipment?:[{item, qty: ยอดใหม่ (0=ลบ)}], reason, note?}` | `reason` = `supported` (ได้รับสนับสนุนเพิ่ม) / `returned` (ส่งคืน) / `damaged` (เสียหาย) / `fix` (แก้ตัวเลขผิด) / `other` · ได้ capacity ใหม่ · 400 ถ้าลดต่ำกว่าที่ออกไปอยู่ · หัวหน้าแก้ได้แค่หน่วยตัวเอง (audit มี `by_unit`) |
| ปลายทาง (R6b) | `GET /api/destinations` · `POST /api/destinations {name, kind, lat?, lng?, phone?, capacity?}` · `PATCH /api/destinations/:id {status: open\|full\|closed, status_note?, …}` | `kind` = `hospital`, `shelter`, `supply_point`, `other` · list มี `people_today` |
| รายงานสรุป (R7a) | `GET /api/reports/summary?from=YYYY-MM-DD&to=YYYY-MM-DD&team_id=&hazard=` · `&format=csv` (Excel) · `&format=text` (คัดลอกลงกลุ่ม LINE) | `{totals, by_outcome, by_unit, by_hazard, by_urgency, open_cases, generated_at, printed_by, center}` · ไม่มีเบอร์/LINE id · เฉพาะ dispatcher |

`item` ที่ใช้ (แสดงไทยได้เลย): `boat` เรือ · `vehicle` รถ · `life_jacket` เสื้อชูชีพ · `stretcher` เปล · `pump` เครื่องสูบน้ำ · `ambulance` รถพยาบาล · `oxygen` ออกซิเจน · `usar` ชุด USAR · `4x4` รถ 4x4 · `other` อื่น ๆ

### ดอนนี่: หน้าจอฝั่งหน่วย (R3, R4, R5)
| ทำอะไร | เรียก | หมายเหตุ |
|---|---|---|
| การ์ดงานที่ถูกมอบ + นับถอยหลัง | `GET /api/dispatches?state=open` (ของหน่วยตัวเอง) + Realtime `case_dispatches` filter `team_id=eq.<ทีม>` | นับถอยหลังจาก `respond_by` · ดึง "เหลือ" ของหน่วยจาก `GET /api/team` (`equipment`) หรือ `capacity` |
| ยืนยันรับ | `POST /api/dispatches/:id/accept {people, equipment?:[{item,qty}]}` | 409 `NOT_ENOUGH_LEFT` ถ้าเกินที่เหลือ · ได้ `{dispatch, case, role, label:"ไป 2 คน · เรือ 1", capacity, mission_token, mission_url}` → ส่ง `mission_url` ให้ปุ่ม "ส่งเข้ากลุ่มหน่วย" ของฟิล์ม · **mission_token ได้ครั้งเดียว** |
| ปฏิเสธ | `POST /api/dispatches/:id/decline {reason: no_equipment\|no_people\|busy\|other, note?}` | `other` ต้องมี note |
| รับเคสเอง (ข้อยกเว้น) | `POST /api/cases/:id/accept {people?, equipment?}` | ได้ Case เดิม + `dispatch`, `label`, `capacity`, `mission_token` · 409 `ALREADY_DISPATCHED` ถ้าศูนย์มอบหน่วยอื่นแล้ว · ถ้าศูนย์มอบให้หน่วยเราอยู่ = ยืนยันงานนั้น |
| ปุ่มสถานะ | `POST /api/dispatches/:id/status {status: en_route\|on_scene\|transporting\|problem, note?}` | `problem` ต้องมี note (เรือเสีย / ถนนขาด / น้ำแรงเข้าไม่ได้ / คนเจ็บเพิ่ม / …) · ลง timeline ให้เอง |
| จบงาน | `POST /api/dispatches/:id/complete {outcome, destination_id? \| destination? + destination_lat/lng?, people_helped?, note?}` | `outcome` = `rescued` ช่วยเหลือสำเร็จ · `hospital` นำส่ง รพ. · `evacuated` ศูนย์พักพิง · `supplies` ส่งเสบียง · `not_found` ไม่พบ · `false_report` แจ้งซ้ำ/เท็จ · `handed_over` · `other` · hospital/evacuated/handed_over ต้องมีปลายทาง · ปลายทางที่ `full`/`closed` → 400 · คนและอุปกรณ์กลับมาทันที |
| ส่ง GPS | `POST /api/dispatches/:id/location {lat, lng, accuracy_m?, heading?}` ทุก 10–15 วิ (`watchPosition`) | เฉพาะตอนงานเปิดอยู่ ไม่งั้น 409 (ให้หยุดส่ง) · ตำแหน่งล่าสุดอยู่ที่ `case_dispatches.last_lat/last_lng/last_seen_at` (Realtime) · เกิน 2 นาที = ทำมาร์กเกอร์สีเทา |
| ทำลิงก์ภารกิจใหม่ (ยกเลิกอันเก่า) | `POST /api/dispatches/:id/mission-link` | `{mission_token, mission_url}` |
| ถอนตัว | `POST /api/team/withdraw` | 409 `HAS_ACTIVE_JOB` ถ้ายังมีงาน · กลับมา `PATCH /api/team {status:"available"}` |

### ฟิล์ม: หน้าไม่ต้องล็อกอิน (R3.8, R10) + LINE
| หน้า | เรียก | ได้อะไร |
|---|---|---|
| ติดตามแบบ Grab (ผู้แจ้ง) | `GET /api/track/:track_token` | `{code, status, step: 1–5, lat, lng, outcome_th, destination, units:[{name, kind, status, base:{lat,lng}, position:{lat,lng,at}, eta:{distance_km, duration_min, distance_source}}]}` · ไม่มีเบอร์ ไม่มีเคสอื่น · ลิงก์หมดอายุ 7 วันหลังปิด · `problem` แสดงเป็น en_route/on_scene |
| ลิงก์ภารกิจ (ลูกทีม) | `GET /api/mission/:mission_token` | `{ended:false, case:{code, summary, message, people_count, vulnerable, address, lat, lng, reporter_contact, …}, team:{name, base_lat, base_lng}, job:{status, label, position}, other_units, eta, navigate:{google, longdo}}` · จบแล้ว → `{ended:true, message:"งานนี้จบแล้ว"}` ไม่มีเบอร์ |
- จำกัด 60 ครั้ง/นาที/IP (429 `RATE_LIMITED`)
- `POST /api/cases` ตอบ `track_token` + `track_url` กลับไป → ส่งลิงก์ให้ผู้แจ้งได้ทันที (R10.1)
- ตั้ง env ใน Vercel `phaima-api`: `TRACK_BASE_URL` (เช่น `https://phaima-line.vercel.app/track/`) และ `MISSION_BASE_URL` · ไม่ตั้ง = ได้แค่ token
- backend ส่ง LINE ให้ผู้แจ้ง **2 ข้อความต่อเคส** (ฟิล์มตัดสิน 20 พ.ย. ประหยัดโควตา): ① หน่วยหลักกดรับ (มีปุ่ม "ดูว่าหน่วยถึงไหนแล้ว") ② จบงาน (ผล + ปลายทาง) · ส่งหน่วย / เดินทาง / ถึง / นำส่ง / หน่วยเสริม ดูในหน้า `/track/` แทน · ไม่ส่งตอน `problem` · ข้อความอยู่ใน `backend/src/dispatch/dispatch.service.ts` ฟิล์มแก้ได้
- **บังคับเบอร์ (R11.3) อยู่ที่ฟอร์ม/แชทของฟิล์ม** backend ยังรับเคสที่ไม่มีเบอร์ (beacon, แชทเก่า)

## 8d. รูป / วิดีโอ / รายละเอียดของเคส (21 พ.ย.) — แทนกล้องวงจรปิด

> อั้ม 21 พ.ย. · migration `20261121000000_case_media.sql` **อยู่บน Supabase แล้ว** · โค้ดอยู่บน `feat/aum-nestjs-backend` (รอฟิล์ม deploy `phaima-api`)
> **กล้องวงจรปิดเอาออกแล้ว:** `GET /api/cases/:id/cameras` → 404 · `lib/cameras.ts` บน `feat/demo-integration` คืน `null` อยู่แล้วเมื่อ 404 (กล่องกล้องหายเอง) แต่ควรลบ `CameraViewer`, `NearbyCameras` และการเรียกใน `CaseMap` ออก

**ไม่บังคับทุกขั้น** ผู้แจ้งและหน่วยส่งรูป วิดีโอ หรือข้อความรายละเอียดเมื่อสะดวก

| | รูป | วิดีโอ | ข้อความ |
|---|---|---|---|
| ชนิด | `image/jpeg` `png` `webp` `heic` `heif` | `video/mp4` `quicktime` (iPhone) `webm` `3gpp` (Android) | – |
| ขนาด | ≤ 10 MB · **ย่อเหลือด้านยาว 1600 px ก่อนส่ง** (canvas → jpeg 0.8 ≈ 300 KB, ลบ EXIF/พิกัดในรูปไปในตัว) | ≤ 25 MB (~30 วิ 720p) · บอกผู้ใช้ "วิดีโอสั้น ไม่เกิน 30 วินาที" | ≤ 1000 ตัว |
| ต่อเคส | รวมทุกชนิด ≤ 30 ชิ้น · ผู้แจ้ง ≤ 10 ชิ้น | | |

**ขั้นตอนอัปโหลด (3 ขั้น)** ไฟล์วิ่งตรงจากมือถือเข้า Storage ไม่ผ่าน API (Vercel รับ body ไม่เกิน ~4.5 MB)
1. `POST …/media {kind: "photo"|"video", content_type, size_bytes, note?}` → 201 `{media:{id,…}, upload:{method:"PUT", url, headers, expires_in:7200}}`
2. `fetch(upload.url, {method:"PUT", headers: upload.headers, body: file})` → 200
3. `POST …/media/:id/done` → 200 `{id, kind, note, sender, by_reporter, team_name, content_type, size_bytes, created_at, url}` (`url` = ลิงก์ดู อายุ 10 นาที)
- ข้อความอย่างเดียว: `POST …/media {kind:"note", note}` → 201 `{media}` จบในขั้นเดียว
- เรียก done ก่อนอัปเสร็จ = 409 `NOT_UPLOADED` (ลองใหม่) · ไฟล์ไม่ตรงชนิด/ใหญ่เกิน → ระบบลบทิ้ง + 415/413

| ใคร | เริ่ม (ขั้น 1) | เสร็จ (ขั้น 3) | ดูรายการ |
|---|---|---|---|
| **หน่วย / กอ.ปภ** (Bearer token) · ดอนนี่ `/unit`, ฟิล์ม `/command` | `POST /api/cases/:id/media` | `POST /api/media/:mediaId/done` | `GET /api/cases/:id/media` (ทุก staff) |
| **ผู้แจ้ง** (ไม่ต้องล็อกอิน · ใช้ `track_token` ที่ได้จาก `POST /api/cases`) · ฟิล์ม ฟอร์ม `/report/` + `/track/` | `POST /api/track/:token/media` | `POST /api/track/:token/media/:mediaId/done` | `GET /api/track/:token/media` (เห็นแค่ของตัวเอง) |
| **LINE server** (`x-intake-key`) · รูป/วิดีโอที่ผู้แจ้งส่งในแชท | `POST /api/line/cases/:id/media` | `POST /api/line/cases/:id/media/:mediaId/done` | – |
| **ลูกทีม** (ลิงก์ภารกิจ) | – | – | `GET /api/mission/:token` มี field ใหม่ `media: [...]` |

- หน่วยส่งได้เมื่อหน่วยรับงานเคสนั้นแล้ว (หรืออยู่ใน `case_units`) · อื่น ๆ → 403 `NOT_IN_CASE` · เคสปิดเกิน 24 ชม. → 409 `CASE_CLOSED` · เกินจำนวน → 409 `MEDIA_LIMIT`
- `sender` เป็นข้อความไทยพร้อมแสดง: `ผู้แจ้ง` / `หน่วย <ชื่อ>` / `เจ้าหน้าที่` · ไม่มีชื่อหรือเบอร์ผู้แจ้ง
- Realtime: ตาราง `case_media` (staff อ่านได้) → เห็น event แล้วเรียก `GET /api/cases/:id/media` ใหม่ (ลิงก์หมดอายุ 10 นาที ให้ขอใหม่ตอนเปิดดู)

**แชทเคส (21 พ.ย.)** — รวมสถานะ + ข้อความ + รูป + วิดีโอ ไว้ในไทม์ไลน์เดียว เรียงเก่า→ใหม่ เหมือน LINE
- `GET /api/cases/:id/chat` (staff) → `[{id, source: "update"|"media", type: "status"|"note"|"photo"|"video", text, sender, by_reporter, team_name, member_id, url, content_type, at}]`
  - `type: "status"` = บรรทัดสถานะที่ระบบเขียนเอง (`[ถึงแล้ว] …`, `[จบงาน] …`, ขอกำลังเสริม) แสดงกลางจอ · ตำแหน่ง GPS ไม่อยู่ในแชท (ดูบนแผนที่)
  - `member_id` = ใครส่ง → ข้อความของตัวเองอยู่ขวา · `by_reporter` = มาจากผู้แจ้ง (ฟอร์ม/LINE)
  - ส่งในแชท = `POST /api/cases/:id/media` เดิม (ข้อความหรือรูป/วิดีโอ)
- `GET /api/mission/:token` มี `chat: [...]` (อ่านอย่างเดียว) ให้ลูกทีมเห็นรูปจากผู้แจ้ง
- **รูป/วิดีโอในแชท LINE:** `POST /api/line/users/:lineUserId/media` (`x-intake-key`) — ระบบหาเคสล่าสุดของคนนั้นเอง (เปิดอยู่ หรือปิดไม่เกิน 24 ชม.) · ตอบ `{case_id, media, upload}` → PUT → `POST /api/line/cases/:case_id/media/:mediaId/done` · ไม่มีเคส = 404
- หน้าเว็บที่ทำแล้ว: dashboard `feat/aum-case-chat` (`components/chat/CaseChat.tsx`, `lib/case-chat.ts`) · LINE `feat/aum-line-media` (`line/lib/media.js`, ฟอร์มข้อ 6, หน้า `/mission/`)
- แสดงรูป: `<img src={url}>` · วิดีโอ: `<video src={url} controls playsinline preload="metadata">` · `<input type="file" accept="image/*,video/*" capture="environment">` เปิดกล้องมือถือได้เลย
- error ที่ต้องแปลไทย: `TOO_LARGE` ไฟล์ใหญ่เกิน · `BAD_FILE_TYPE` ไฟล์ชนิดนี้ส่งไม่ได้ · `MEDIA_LIMIT` ส่งครบจำนวนแล้ว · `NOT_UPLOADED` ยังอัปไม่เสร็จ ลองอีกครั้ง · `CASE_CLOSED` เคสปิดแล้ว · `STORAGE_UNAVAILABLE` ที่เก็บไฟล์ขัดข้อง

## 8e. พื้นที่ศูนย์ + หน้า Super admin (28 พ.ย.)

> migration `20261128130000_admin_area_out_of_area.sql` · โค้ด API ในโฟลเดอร์ `backend/src/admin/` · แทนที่ร่างที่รอการ merge ของดอนนี่ (ทำงานเดียวกัน)

**พื้นที่ศูนย์**
- `command_centers.area_name` เป็นรูปสั้น `อ.เมืองสุพรรณบุรี จ.สุพรรณบุรี` / `จ.เชียงใหม่` · ศูนย์ใหม่ที่ใส่ `อำเภอ…จังหวัด…` ระบบแปลงให้เอง (trigger) · `overview.center.area_name` ส่งมาให้แล้ว · ขึ้นต้น `อ.` = ศูนย์ระดับอำเภอ แผนที่เปิดที่หมุดศูนย์
- เคสใหม่เข้าศูนย์ตามหมุด (trigger ในฐานข้อมูล ทุกช่องทาง): หมุดอยู่ในขอบเขตศูนย์ไหน → ศูนย์นั้น · ไม่อยู่ในขอบเขตไหน → ศูนย์ของหน่วยที่ใกล้สุด · ไม่มีหมุด → ศูนย์นำร่อง · ขอบเขต จ.เชียงใหม่ ใส่ให้ศูนย์นำร่องแล้ว (OpenStreetMap ย่อ ~2 กม.)
- **`cases.out_of_area` (boolean):** `true` = ไม่มีหมุด หรือหมุดอยู่นอกขอบเขตของทุกศูนย์ → แสดงป้าย "นอกพื้นที่ / ยังไม่มีศูนย์รับผิดชอบ" · เคสยังเข้าคิวของศูนย์สำรอง ไม่หาย · เคสเก่าไม่ถูกย้ายและค่าเป็น `false`
- `GET /cases`, `GET /cases/screening`, `GET /dispatches` ของ กอ.ปภ. **กรองตามศูนย์ของผู้เรียกที่เซิร์ฟเวอร์** แล้ว (เดิม `/dispatches` เห็นงานทุกศูนย์)
- `GET /dispatches` → `case.raw_message` (ข้อความที่ผู้แจ้งพิมพ์เอง) + `case.command_center_id`

**กอ.ปภ. เห็นเฉพาะศูนย์ตัวเอง (29 พ.ย.)** — migration `20261129000000_rls_dispatcher_own_centre.sql` (apply แล้ว)
- ฐานข้อมูล (RLS): บัญชี `dispatcher` อ่าน `cases`, `case_dispatches`, `case_media`, `case_updates`, `case_units`, `case_assignments`, `backup_requests`, `merge_suggestions`, `teams`, `team_equipment`, `team_positions` และ `members` ได้เฉพาะของศูนย์ตัวเอง (แถวของตัวเองอ่านได้เสมอ) · หัวหน้าหน่วย / ลูกทีมเห็นเหมือนเดิม · มีผลกับ Realtime ด้วย · backend ใช้ service role จึงไม่ถูกกระทบ
- API: เส้นทางที่รับ id ของเคส (`/cases/:id/media`, `/cases/:id/chat`, `POST /cases/:id/media`, `/cases/:id/teams-eta`, `/cases/:id/road-events`, `/cases/:id/clear-review`, `/cases/:id/unmerge`, `/merge-suggestions` list / confirm / reject) ตอบ 404 `NOT_FOUND` เมื่อ กอ.ปภ. ถามถึงเคสของศูนย์อื่น (ตอบเหมือนไม่มีเคสนั้น) · `GET /merge-suggestions` ส่งเฉพาะคู่ของศูนย์ตัวเอง
- ข้อควรรู้ของหน้าเว็บ: หน้า `/closed` และ Realtime ของ กอ.ปภ. จะเห็นเฉพาะศูนย์ตัวเองโดยอัตโนมัติ · ประวัติงานของหน่วย (`unit-history`) แสดงเฉพาะงานของเคสในศูนย์ตัวเอง

**Super admin** — เฉพาะทีมพัฒนา ตรวจที่เซิร์ฟเวอร์ทุกครั้ง (ตาราง `super_admins`) · กอ.ปภ. / หัวหน้า / ลูกทีม ได้ 403 `NOT_SUPER_ADMIN`
- ให้สิทธิ์: `cd backend` → `npm run make-super-admin` (ใส่อีเมลหรือเบอร์ของบัญชีที่ล็อกอินได้อยู่แล้ว · ไม่ถามรหัสผ่าน)

| เรียก | ได้อะไร |
|---|---|
| `GET /admin/me` | `{super_admin:true, id}` · ไม่ใช่ super admin → 403 `NOT_SUPER_ADMIN` |
| `GET /admin/centers` | `{centers:[{id, name, area_name, units:[{id, name}]}]}` (units = หน่วยกู้ภัยของศูนย์ ไม่รวมแถว command) |
| `GET /admin/users` | `{users:[{id, name, role, login, phone, org, center_id, active, created_at}]}` · `login` = เบอร์ (ล็อกอินด้วยเบอร์) หรืออีเมล · `null` = ยังไม่ใช้รหัสเข้าร่วม · `org` = ชื่อหน่วย (กอ.ปภ. = null) |
| `POST /admin/users` | body `{name, role: dispatcher\|leader\|member, center_id, team_id?, phone?, email?, password?}` → `AdminUser + {join_code, join_expires_at}` |
| `PATCH /admin/users/:id` | `{active?, role?: leader\|member}` → `AdminUser` |
| `DELETE /admin/users/:id` | `{ok:true}` |

กติกา `POST /admin/users`
- `leader` / `member`: ต้องมี `team_id` (หน่วยของ `center_id` นั้น ไม่งั้น 404 `NOT_FOUND`) และ `phone` 9–10 หลัก → ได้ `join_code` 6 หลัก **แสดงครั้งเดียว ใช้ได้ 24 ชม.** ที่ `/join`
- `dispatcher`: ใส่ `phone` → ได้ `join_code` เหมือนกัน · หรือใส่ `email` + `password` (≥ 8 ตัว) → สร้างล็อกอินให้เลย `join_code = null`
- เบอร์ซ้ำกับบัญชีอื่น → 409 `PHONE_TAKEN` · อีเมลซ้ำ → 409 `EMAIL_TAKEN`
- `PATCH`: เปลี่ยนบทบาทได้แค่ `leader` ↔ `member` · กอ.ปภ. ↔ หน่วย → 400 `VALIDATION` (ให้เพิ่มบัญชีใหม่) · ปิดใช้งาน = บล็อกการล็อกอินด้วย (เปิดกลับได้)
- `PATCH` / `DELETE` บัญชีของตัวเอง → 403 `SELF_CHANGE`
- `DELETE` ลบได้เฉพาะบัญชีที่ยังไม่มีประวัติ · มีประวัติ (เคส งาน log) → 409 `HAS_HISTORY` ให้ปิดใช้งานแทน
- ทุกการเปลี่ยนลง `audit_log` (`admin_member_add` / `_update` / `_delete`) · ไม่มีเบอร์ในล็อก (PDPA)

## 8f. กล้องวงจรปิดของแต่ละศูนย์ + หลักฐานการรวมเคส (30 พ.ย.)

> migration `20261129100000_cameras_merge_evidence.sql` **อยู่บน Supabase แล้ว** · โค้ด API: `backend/src/cameras/` (รอฟิล์ม deploy `phaima-api` และตั้ง env `DATA_ENC_KEYS`, `DATA_ENC_ACTIVE`) · รายละเอียดความปลอดภัย: `docs/SECURITY.md`

**กล้อง** (เห็นเฉพาะกล้องของศูนย์ตัวเอง · ไม่มี API ไหนส่งที่อยู่กล้องกลับมา)

| เรียก | ใครทำได้ | ผล |
|---|---|---|
| `GET /api/cameras` | ทุกคนในศูนย์ | `[{ id, name, lat, lng, source_host, active, created_at, last_ok_at }]` |
| `POST /api/cameras` `{ name, url, lat?, lng? }` | กอ.ปภ. ของศูนย์ | แถวเดียวกับข้างบน · `url` ต้องเป็น `https://` พอร์ต 443/8443/9443 ชี้ไปที่ภาพนิ่ง JPEG/PNG · ห้ามมี user:pass · ได้สูงสุด 20 กล้อง/ศูนย์ |
| `DELETE /api/cameras/:id` | กอ.ปภ. ของศูนย์ | `{ ok: true }` |
| `GET /api/cameras/:id/snapshot` | ทุกคนในศูนย์ | ไบนารีรูป (`image/jpeg` หรือ `image/png`) |

- `<img src>` ใส่ header ไม่ได้ → ใช้ `fetch(url, { headers: { Authorization } })` แล้ว `URL.createObjectURL(await res.blob())` และ `revokeObjectURL` เมื่อเปลี่ยนรูป · รีเฟรชทุก 5–10 วินาทีก็พอ (จำกัด 30 ครั้ง/นาที/คน)
- error ที่ต้องแปลไทย: `VALIDATION` ที่อยู่กล้องไม่ผ่าน (ข้อความอังกฤษบอกเหตุผล) · `NOT_DISPATCHER` เฉพาะ กอ.ปภ. · `NO_CENTER` บัญชีนี้ยังไม่สังกัดศูนย์ · `NOT_FOUND` ไม่พบกล้อง (กล้องของศูนย์อื่นก็ขึ้นแบบนี้) · `CAMERA_UNAVAILABLE` ดึงภาพไม่ได้ · `ENCRYPTION_NOT_CONFIGURED` ระบบยังไม่ตั้งคีย์ · `RATE_LIMITED`
- ไม่รองรับสตรีม (RTSP/HLS) ตอนนี้ ต้องเป็นลิงก์ภาพนิ่ง HTTPS

**หลักฐานของข้อเสนอรวมเคส** — แถวใน `merge_suggestions` มี 2 ฟิลด์ใหม่

```
verdict:  'likely_same' | 'check' | 'likely_different'
evidence: [{ k: 'distance'|'time'|'same_line'|'same_phone'|'text'|'people'|'vulnerable'|'floor', w: number, th: string }]
```

- `th` เป็นประโยคไทยพร้อมแสดงได้เลย (เช่น "ปักหมุดห่างกันแค่ 3 ม. ถือเป็นจุดเดียวกัน") · `w` คือน้ำหนัก (ลบ = ชวนให้เป็นคนละเคส)
- แสดง badge: `likely_same` น่าจะซ้ำ · `check` ตรวจดูเอง · `likely_different` น่าจะคนละเคส (แผ่นดินไหวที่ระบุคนละชั้น) · **ปุ่มยืนยันรวมยังต้องกดโดยคนเสมอ**
- ข้อเสนอรวมจะเกิดเฉพาะเคสในศูนย์เดียวกัน

## 8g. ระยะรวมเคส + รายละเอียดหลังรวม + กล้องใกล้เคส (2 ธ.ค.)

> migration `20261202000000_merge_details_distances.sql` **ยังไม่ได้ apply** · branch `feat/merge-nearby-cameras`

**ระยะ (เส้นตรง)**

| ระยะ | ผล |
|---|---|
| ≤ 25 ม. + ข้อความ/จำนวนคน+กลุ่มเปราะบางตรงกัน | `likely_same` (GPS มือถือคลาดได้ 10–30 ม.) |
| ≤ 25 ม. + LINE/เบอร์เดียวกัน + ไม่ได้แจ้งแทน + ไม่ระบุคนละชั้น + เคสใหม่ยัง pending | **รวมอัตโนมัติ** (audit `merge_auto`, `reviewed_by = null`) |
| 25–50 ม. | `check` "อาจเป็นอาคาร/บ้านเดียวกันหรือบ้านติดกัน" |
| เกินรัศมีภัย (น้ำท่วม 50 ม. เดิม 100 · แผ่นดินไหว 30 ม. · อื่น ๆ 50 ม.) | ไม่เสนอ ยกเว้น LINE/เบอร์เดียวกัน |

**หลังรวม เคสหลักแสดงภาพรวมทุกรายงาน** (คำนวณใหม่ทุกครั้งที่รวม/แยก)
- `people_count` = มากที่สุด · `vulnerable` = รวมทุกกลุ่ม · `urgency`, `urgency_score` = สูงสุด
- `own_details` = ค่าเดิมของเคสหลักก่อนรวม (null = ยังไม่มีอะไรรวมเข้ามา) · ถ้ามีค่า แสดงป้าย "รวม N รายงาน"
- `GET /api/cases/:id/merged` → `[{ id, code, created_at, merged_at, summary, raw_message, people_count, vulnerable, urgency, lat, lng, address, reporter_type }]` รายงานที่รวมเข้ามา เรียงเก่าก่อน (ไม่มีเบอร์ติดต่อ) · แยกคืนด้วย `POST /api/cases/:childId/unmerge` เดิม

**ความปลอดภัย (2 ธ.ค. เย็น, migration `20261202010000`) สิ่งที่หน้าบ้านต้องรู้**
- อ่าน Supabase ตรง: หัวหน้าหน่วย/ลูกทีม เห็นเฉพาะเคสศูนย์ตัวเอง + เคสที่หน่วยอยู่หรือถูกส่งไป + เคสที่กำลังขอกำลังเสริม (เดิมเห็นทุกศูนย์) · `members` เห็นเฉพาะทีม/ศูนย์ตัวเอง
- `GET /api/cases`, `/cases/screening`: ไม่มี `track_token` แล้ว · role `member` ได้ `reporter_contact`, `reporter_line_uid` = null · บัญชีไม่มีศูนย์ได้ `[]`
- `GET /api/cases/:id/merged`: หน่วยศูนย์อื่นที่มาช่วยได้ `raw_message: null`
- `POST /api/cases` (LINE) ได้ `RATE_LIMITED` เมื่อ LINE user/เบอร์เดียวกันส่งเกิน 5 เคสใน 1 ชม.
- `/preview/*` เปิดเป็นค่าเริ่ม (microsite ลิงก์มาที่นี่ ต้องเปิดจนประกาศผล) ปิดด้วย `NEXT_PUBLIC_PREVIEW_OFF=1` หลังประกาศผล

**กล้องใกล้เคส** (ในหน้ารายละเอียดเคส ทั้ง กอ.ปภ. หัวหน้าหน่วย และลูกทีม)

| เรียก | ผล |
|---|---|
| `GET /api/cases/:id/nearby-cameras?radius_m=500` (50–2000, ค่าเริ่ม 500) | `[{ id, name, lat, lng, distance_m, bearing_deg, direction_th, last_ok_at }]` ใกล้สุดก่อน สูงสุด 10 |
| `GET /api/cases/:id/nearby-cameras/:cameraId/snapshot` | ไบนารีรูป (ใช้ fetch + blob URL เหมือน §8f) |

- ใครเห็น: คนในศูนย์เจ้าของเคส หรือหน่วยจากศูนย์อื่นที่อยู่ในเคสนี้ (หลัก/สนับสนุน) · คนอื่นได้ `NOT_FOUND`
- เคสไม่มีพิกัด → `NO_LOCATION` (ซ่อนแผง) · ลิสต์ว่าง → แสดง "ไม่มีกล้องในรัศมี 500 ม." และปุ่มขยายเป็น 2 กม.
- กล้องที่ไม่ได้ใส่ lat/lng ตอนเพิ่มจะไม่ขึ้นในลิสต์นี้ (ยังดูได้ที่ `/api/cameras`)

## 9. ที่ API ยังไม่มี (อย่าเพิ่งทำ / ถามก่อน)

- **ยกเลิกรับเคส (un-accept)** — ไม่มี
- **รูปฐาน, แชทในเคส, scene report แบบกดเลือก (R5.3a), ขอบเขตพื้นที่ศูนย์ (นอกพื้นที่)** — ทำหลัง 22 พ.ย. (แนบรูป/วิดีโอในเคสมีแล้ว §8d)
- **แจ้งหัวหน้าหน่วยทาง LINE ตอนถูกมอบงาน** — หัวหน้ายังไม่มี LINE id ในระบบ ใช้เสียง/Realtime บน dashboard ไปก่อน
