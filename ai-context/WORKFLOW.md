# WORKFLOW — RescueLink (Flow Charts)

> AI อ่านไฟล์นี้เพื่อดูว่างานของเราต้องรอใคร และส่งต่อให้ใคร

## 1. Team dependency flow (ใครส่งงานให้ใคร)
```mermaid
flowchart LR
  F0[ฟิล์ม: Scaffold Next.js + Vercel + ENV]:::film
  A1[อั้ม: Schema + lib/types.ts]:::aum
  A2[อั้ม: POST/GET /api/cases + accept]:::aum
  A3[อั้ม: backup / join / assign / updates / close]:::aum
  D1[ดอนนี่: classify keyword + Gemini]:::don
  D2[ดอนนี่: seed.sql หน่วย A/B]:::don
  D3[ดอนนี่: สไลด์ + demo script]:::don
  F1[ฟิล์ม: webhook + LIFF form]:::film
  F2[ฟิล์ม: notifyVictim lib/line.ts]:::film
  N1[หนุน: คิว + แผนที่ + ปุ่มรับเคส]:::noon
  N2[หนุน: แท็บขอกำลังเสริม + หลายหน่วยบนแผนที่ + หน้าลูกทีม]:::noon
  C1{{✅ 18:00}}
  C2{{✅ 00:00}}
  C3{{🧊 04:00 Freeze}}

  F0 --> A1 & D1 & N1 & F1
  A1 --> A2 & D2 & N1
  D1 --> A2 & F1
  F2 --> A2
  A2 --> F1 & N1
  F1 & A2 & N1 --> C1
  C1 --> A3 --> N2
  D2 --> N2
  A3 & N2 --> C2 --> C3 --> D3

  classDef film fill:#fde68a,stroke:#b45309
  classDef aum fill:#bfdbfe,stroke:#1d4ed8
  classDef don fill:#bbf7d0,stroke:#15803d
  classDef noon fill:#fbcfe8,stroke:#be185d
```
สี: 🟨 ฟิล์ม · 🟦 อั้ม · 🟩 ดอนนี่ · 🟪 หนุน
**ห้ามรอ:** ถ้าของที่รอยังไม่เสร็จ ให้ใช้ stub/mock ตาม `00_PROJECT.md` ไปก่อน

## 2. Case status flow
```mermaid
stateDiagram-v2
  [*] --> pending: ชาวบ้านแจ้งผ่าน LINE/LIFF
  pending --> accepted: leader กดรับ (lead unit)\nUPDATE WHERE status='pending'
  accepted --> in_progress: ขอกำลังเสริม / มอบงาน
  in_progress --> in_progress: หน่วยอื่น join (support)\n+ case_updates
  in_progress --> done: lead leader ปิดเคส
  accepted --> done: lead ปิดเคส
  done --> [*]
```

## 3. System flow (ฉากเดโม)
```mermaid
sequenceDiagram
  actor V as ชาวบ้าน (LINE)
  participant L as LINE / LIFF
  participant W as /api/line/webhook + /api/cases
  participant AI as classify (Gemini/keyword)
  participant DB as Supabase (+Realtime)
  participant A as Dashboard หน่วย A (leader)
  participant B as Dashboard หน่วย B (leader)

  V->>L: "ติดอยู่บนหลังคา น้ำท่วม มีเด็ก 2 คน" + location
  L->>W: POST
  W->>AI: classify(text)
  AI-->>W: flood, urgency 5, vulnerable [child]
  W->>DB: insert case (pending)
  DB-->>A: realtime → เคสขึ้นแผนที่
  DB-->>B: realtime → เคสขึ้นแผนที่
  A->>W: POST /accept
  W->>DB: UPDATE WHERE status='pending' + case_units(lead)
  W->>L: notifyVictim "หน่วย A รับเรื่องแล้ว"
  A->>W: POST /backup "เรือ 2 ลำ"
  DB-->>B: แท็บ "ขอกำลังเสริม"
  B->>W: POST /join
  W->>DB: case_units(support)
  W->>L: notifyVictim "มีหน่วย B มาช่วยเพิ่ม"
  DB-->>A: แผนที่แสดง A + B ในเคสเดียว
```

## 4. Permission flow (accept / join)
```mermaid
flowchart TD
  R[Request accept/join] --> Auth{login แล้ว?}
  Auth -- ไม่ --> E401[401]
  Auth -- ใช่ --> Role{members.role = leader?}
  Role -- ไม่ --> E403[403 NOT_LEADER]
  Role -- ใช่ --> T{accept หรือ join?}
  T -- accept --> U{"UPDATE ... WHERE status='pending'<br/>ได้ 1 row?"}
  U -- 0 row --> E409[409 ALREADY_TAKEN]
  U -- 1 row --> Lead[insert case_units role=lead → notify]
  T -- join --> NB{needs_backup และหน่วยเรายังไม่อยู่ในเคส?}
  NB -- ไม่ --> E409b[409]
  NB -- ใช่ --> Sup[insert case_units role=support → notify]
```

## 5. AI work loop (ทุกคนทำแบบนี้)
```mermaid
flowchart LR
  P[git pull] --> R[อ่าน 00_PROJECT + ไฟล์ตัวเอง + Log เพื่อน]
  R --> Q{ของที่รอเสร็จหรือยัง?}
  Q -- ยัง --> S[ใช้ stub/mock<br/>เขียน Blockers board]
  Q -- เสร็จ --> W[ทำ Next up]
  S --> W
  W --> T[ทดสอบ local]
  T --> U[ติ๊ก checkbox + Log]
  U --> C[commit + push feat/ชื่อ-งาน]
  C --> PR[เปิด PR → ฟิล์ม merge main]
  PR --> P
```

## 6. Git / PR flow
```mermaid
flowchart LR
  M[(main)] --> B[feat/ชื่อ-งาน]
  B --> PR[PR เล็ก ๆ บ่อย ๆ]
  PR --> CK{build ผ่าน + Vercel preview OK?}
  CK -- ไม่ --> B
  CK -- ใช่ --> FM[ฟิล์ม merge] --> M
  M --> V[Vercel auto deploy production]
```
กฎ: ห้าม push ตรง `main` (ยกเว้น `ai-context/`) · ไฟล์ใน `00_PROJECT.md` แก้ได้ต่อเมื่อแจ้งกลุ่มแล้ว · หลัง 04:00 แก้บั๊กอย่างเดียว
