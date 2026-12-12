# Microsite ภัยมา-ช่วยมา: วิธีแก้และ publish (ใครในทีมก็ทำได้)

Address ที่ส่งกรรมการ: https://d2z8qjmeoz6whw.cloudfront.net
- Presentation: `/?lang=th` หรือ `/?lang=en` (เติม `&present` เพื่อเข้าโหมดนำเสนอ)
- Live demo: `/app.html?lang=th` หรือ `/app.html?lang=en`

ทุกอย่างอยู่ใน stack `phaima-web` บัญชี `688933421400` region `ap-southeast-1` (Singapore)

## ต้องมีก่อน
1. AWS CLI v2 และ `uv` (https://docs.astral.sh/uv/)
2. เข้าบัญชี `688933421400` ผ่าน SSO ได้ (https://truecorp.awsapps.com/start ใช้ role ai-hackathon เดียวกับที่ทีมใช้)
3. โค้ดจาก branch `release/submission`

ไม่ต้องใช้ key ใดๆ และห้ามใส่ key ลงในไฟล์ของ `publish/`

## แก้หน้าไหน
| ไฟล์ | คืออะไร |
|---|---|
| `publish/site/index.html` | presentation (มีทั้งไทยและอังกฤษในไฟล์เดียว) |
| `publish/site/app.html` | live demo |
| `publish/site/img/` | รูปและโลโก้ |
| `publish/api/handler.py` | Lambda ที่เรียก AI (Bedrock ผ่าน AgentCore runtime `PhaimaClassify`) |

## Publish
```
aws sso login
uv run --with boto3 python publish/publish.py
uv run --with boto3 python publish/check.py
```
รันจากโฟลเดอร์บนสุดของ repo โดย `check.py` ต้องขึ้น PASS ครบทุกบรรทัด ถ้าไม่มีอะไรเปลี่ยนจะใช้เวลาไม่ถึงนาที

- ถ้าเครื่องไม่มี `publish/.state.json` (มีแค่เครื่องอั้ม และไม่อยู่ใน git) สคริปต์จะใช้ secret เดิมของ stack ต่อเอง ไม่ต้องทำอะไรเพิ่ม
- ถ้ามีคน publish อยู่ สคริปต์จะบอกให้รอ ไม่ต้องรันซ้ำพร้อมกัน
- หลัง publish ให้ commit และ push เข้า `release/submission` ด้วย ทั้ง GitHub และ CodeCommit เพื่อให้ไฟล์บนเว็บตรงกับโค้ดที่ส่ง

## ห้ามทำ
- ห้ามใช้ `--destroy` และห้ามลบ stack `phaima-web`, runtime `PhaimaClassify` หรือ Lambda `phaima-ai-proxy` จนกว่าจะประกาศผล เพราะกติกากำหนดให้ microsite ต้องเปิดอยู่ (`--destroy` จะให้พิมพ์ชื่อ stack ยืนยันก่อน)
- ห้ามใช้ `--no-runtime` เพราะจะทำให้ microsite ไม่เรียก runtime
- ห้าม commit หลังปิดรับผลงาน (เสาร์ 22:00)

## ถ้ามีปัญหา
- `Not signed in to AWS`: ให้รัน `aws sso login` ใหม่
- `/api/ask` ใช้ไม่ได้: ดู log ด้วย `aws logs tail /aws/lambda/phaima-web-api --since 10m --region ap-southeast-1`
- ครั้งแรกหลัง AI ว่างนาน อาจตอบช้า 5–10 วินาที ให้รัน `check.py` อุ่นเครื่องก่อนขึ้นเวที
