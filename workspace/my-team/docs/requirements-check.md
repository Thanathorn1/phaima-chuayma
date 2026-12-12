# สรุปแชท: ตรวจ R1, R4, R7, R9, R10, R11 กับโปรเจกต์ RescueLink

วันที่: 19 พ.ย. 2026

## แต่ละข้อหมายถึงอะไร และสถานะ

| ข้อ | ความหมาย | สถานะในโปรเจกต์ |
|---|---|---|
| R1 | ทุกคนในทีมติดตั้งและเปิด Kiro บนแล็ปท็อปตัวเองได้ | ต้องให้เพื่อนในทีมยืนยันเอง |
| R4 | มี `product.md` ที่บอกว่าผลิตภัณฑ์คืออะไร ใครใช้ และขอบเขตฟีเจอร์ที่จำเป็น | มีแล้ว: `my-team/.kiro/steering/product.md` และ `phaima-chuayma/.kiro/steering/product.md` |
| R7 | เลือกฟีเจอร์หลักเพียง 1 ฟีเจอร์ | มีแล้ว: triage เคส (ดึงข้อมูลจากข้อความ, ให้คะแนนความเร่งด่วน, แนะนำทีม) |
| R9 | ออกแบบ agent โดยระบุหน้าที่ system prompt และ tools | มีแล้ว: `my-team/agent.py` และ `my-team/.kiro/specs/case-triage/requirements.md` |
| R10 | ทุกคนเรียก AWS และ Amazon Bedrock จากเครื่องตัวเองได้ | มีสคริปต์ตรวจ `my-team/check_bedrock.py` ต้องรันบนเครื่องแต่ละคน |
| R11 | agent รันบนเครื่องตัวเอง และเรียก tool ที่เขียนเองอย่างน้อย 1 ตัว | มีในโค้ดแล้ว: tool 2 ตัว คือ `score_case` และ `suggest_team` (ยังไม่ได้รันทดสอบ) |

## agent ที่มีอยู่ (`my-team/agent.py`)

- ใช้ Strands Agents SDK ร่วมกับ Amazon Bedrock
- หน้าที่: อ่านคำขอช่วยเหลือภาษาไทย ดึงข้อมูล แล้วสรุปเป็นการ์ดเคส
- System prompt: ตัวแปร `SYSTEM_PROMPT`
- Tools (ติดตัวตกแต่ง `@tool`):
  - `score_case`: ให้คะแนน 0-100 ด้วยกฎใน `triage.py`
  - `suggest_team`: แนะนำทีมที่มีอุปกรณ์ตรงกับภัย
- โมเดล: `BedrockModel(model_id="anthropic.claude-sonnet-5", region_name="ap-southeast-1")`
- หลักการ: LLM อธิบาย, กฎตัดสิน, คนยืนยัน
- มี rule-only mode เมื่อ Bedrock ล่ม (พิมพ์ `rules`)

## วิธีสร้าง agent แบบเดียวกัน

1. เขียนฟังก์ชัน Python ธรรมดา ใส่ `@tool` และ docstring อธิบายพารามิเตอร์
2. เขียน system prompt ที่ระบุหน้าที่และข้อห้าม
3. สร้าง `Agent(model=BedrockModel(...), system_prompt=..., tools=[...])`

## สิ่งที่ควรทำต่อ

1. รัน `uv run check_bedrock.py` ใน `my-team` เพื่อทดสอบ R10 (ยังไม่ได้ตรวจว่า model id `anthropic.claude-sonnet-5` มีอยู่จริงและเปิดสิทธิ์ในบัญชีแล้ว)
2. รัน `uv run agent.py` แล้ววางข้อความขอความช่วยเหลือ 1 ข้อความ เพื่อดูว่า agent เรียก tool ได้จริง (R11)
3. เลือกว่าจะส่งโฟลเดอร์ `my-team` หรือ `phaima-chuayma` เป็นงานของ R4-R11 เพื่อไม่ให้สับสน

## ข้อจำกัดของการตรวจครั้งนี้

อ่านไฟล์เท่านั้น ยังไม่ได้รันโค้ดหรือเรียก Bedrock จึงยืนยันไม่ได้ว่า R1, R10 และ R11 ใช้งานได้จริงบนเครื่อง
