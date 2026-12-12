# Voice intake: say it instead of typing it
Status: Donnie, 20 Nov 2026 (plan approved by the team lead). Owners: Donnie (STT server, `/api/voice/clean`, web mic
button), Film (LINE voice clips, uses the same two calls).
Why: older people and people in panic do not type. Rescue teams told us the form is too slow for them. Speech becomes
text, the text is checked for the five things a team needs, and the form is pre-filled. **A person always reads, can
edit, and presses send.** Nothing is sent automatically.

## The five topics (cards), in this order — `data/voice_topics.json`
| key | card | question when missing |
|---|---|---|
| `where` | อยู่ที่ไหน / จุดสังเกต | บอกจุดสังเกตใกล้บ้านหน่อยค่ะ เช่น ใกล้วัด โรงเรียน หรือซอยอะไร |
| `people` | กี่คน | ตอนนี้มีกี่คนที่ต้องช่วยคะ |
| `vulnerable` | มีเด็ก ผู้สูงอายุ ผู้ป่วยติดเตียง หรือคนท้องไหม | มีเด็ก ผู้สูงอายุ คนป่วยติดเตียง หรือคนท้องอยู่ด้วยไหมคะ |
| `water` | น้ำสูงแค่ไหน กำลังขึ้นไหม | น้ำสูงแค่ไหนแล้วคะ ถึงเข่า เอว หรืออก แล้วยังขึ้นอยู่ไหม |
| `contact` | เบอร์ติดต่อกลับ | ขอเบอร์โทรที่ติดต่อกลับได้ค่ะ |
Demo defaults for floods. `water` is flood-specific; another hazard swaps that entry. Edit the JSON, not code.

## 1. Speech to text — STT server (Donnie's Mac, `tools/stt-server/`, not deployed)
`POST {WHISPER_URL}/transcribe` · multipart field **`audio`** · header **`X-STT-Secret: <STT_SHARED_SECRET>`**
→ `200 {"text": "...", "seconds": 7.4}`
- Accepts webm/opus (Android), mp4/aac (iPhone), **m4a (LINE)**, ogg, wav. ffmpeg converts.
- `413` if the file is over **5 MB** or the audio is over **60 s** · `401` wrong/missing secret · `415` not audio ·
  `503` busy (queue full) · `GET /health` → `{"ok": true, "model": "...", "ready": true}` (no secret needed).
- `text` may be `""` (silence). Whisper's made-up repetition on silence (same word ≥ 5 times in a row) is removed.
- One request at a time (queue). Keeps nothing: audio is a temp file deleted in `finally`; no text in logs.
- `WHISPER_URL` changes every time a quick tunnel starts (see `tools/stt-server/README.md`): **the Mac must be on
  during the demo**. Callers must treat it as unreliable: timeout ~20 s, then fall back.

## 2. Clean + topics + form fields — `POST /api/voice/clean` (phaima-classify project)
Server to server only: header **`x-intake-key`** (same value as the LINE service uses for Aum's API). Never from a
browser: the web button calls our own server, which adds the key.
Body `{"text": "<raw STT text>", "source": "line_audio" | "web_mic", "mode"?: "full" | "topics"}`
(`mode: "topics"` = rules only, no Gemini, for ticking cards while the person is still speaking.)
```json
{ "raw_text": "...", "clean_text": "...",
  "corrections": [{"from": "นามท่วม", "to": "น้ำท่วม"}],
  "topics": {"where": false, "people": true, "vulnerable": true, "water": true, "contact": false},
  "missing": ["where", "contact"],
  "ask": "บอกจุดสังเกตใกล้บ้านหน่อยค่ะ เช่น ใกล้วัด โรงเรียน หรือซอยอะไร",
  "engine": "gemini",
  "fields": {"people": 1, "vulnerable": ["elderly", "bedridden"], "phone": null, "water_level": "waist",
             "rising": false, "reporter_type": null, "place": null} }
```
- `ask` = question for the first missing topic, `""` when nothing is missing. `engine` = `gemini` | `keyword`.
- `fields` (added 20 Nov, after the rescue teams' feedback "speech → form"): what the form can be **pre-filled** with.
  The person confirms each one. `water_level` ∈ none, ankle, knee, waist, chest, neck, head, roof.
  `vulnerable` ⊆ child, elderly, pregnant, sick, bedridden. `phone` = digits only.
- Errors: `401 UNAUTHORIZED` (key), `400 BAD_REQUEST` (shape), `413` (> 32 KB), `503 NOT_CONFIGURED` (no key on the
  server). Gemini problems are **never** an error: you get `engine: "keyword"`.

### Rules for Gemini (in the system prompt AND checked again in `phaima/voice.py`)
1. Fix only misheard/misspelled words and add punctuation. Never add a fact. Unsure word → keep it + `[?]`.
2. Never change numbers (people, house numbers, phones) or place names, except an obvious misspelling.
3. JSON by schema only. `store: false`, key in a header, the text alone in its own input slot (prompt-injection safe).
Code checks (any failure → `clean_text = raw_text`, `corrections = []`):
- a number in `clean_text` that is not in `raw_text` (Thai digits and spoken phone digits count as the same number);
- length changed by more than 30 %;
- a "correction" that rewrites a word into something unlike it (similarity < 0.5).
Topics = keyword rules **OR** Gemini. Fields = keyword rules first; a Gemini field is kept only if it can be found in
what was said (number said, phone digits said, place copied word for word).
Fallback (no key, `LLM_ENABLED=false`, timeout `GEMINI_TIMEOUT` (default 6 s), HTTP error, bad JSON) → raw text,
keyword topics and fields, `engine: "keyword"`. Logs: engine, status, source, guard code. Never the text.

### curl (placeholders, not real keys)
```sh
curl -s -X POST "$CLASSIFY_BASE/api/voice/clean" \
  -H "x-intake-key: $INTAKE_API_KEY" -H 'content-type: application/json' \
  -d '{"text":"น้ำท่วมถึงเอว มียายติดเตียงหนึ่งคน","source":"line_audio"}'

curl -s -X POST "$WHISPER_URL/transcribe" -H "X-STT-Secret: $STT_SHARED_SECRET" -F "audio=@clip.m4a"
```

## 3. Web mic button (report form, Donnie) — `line/public/report/voice.js`
- Big mic button, tap to start / tap to stop (holding while talking tires older hands). Large text, one hand.
- Before speaking: the five cards. While speaking: a level bar, "กำลังฟัง…" / "กำลังแปลงเสียง…", text appears piece
  by piece in order.
- Recording: Web Audio RMS every ~50 ms; MediaRecorder with a supported mimeType; a piece ends after ~0.8 s silence or
  15 s; pieces under 0.5 s of speech are dropped; the next piece records while the last one is being converted.
- Each piece → our server `POST /api/transcribe` (adds `X-STT-Secret`) → text. Cards tick from
  `POST /api/voice-clean` (our server adds `x-intake-key`); both need the form's report token `t`.
- STT down → Web Speech API (`th-TH`) if the browser has it, else typing. Inside LINE's in-app browser the mic or Web
  Speech may not work: the page offers "เปิดใน Safari / Chrome" and typing, clearly.
- After stop: the cleaned text goes into the message box; found fields are offered as "ใส่ให้" buttons (people, phone,
  self/on behalf). The person edits and presses the form's own big send button.

## Done when
- `น้ำท่วมถึงเอว มียายติดเตียงหนึ่งคน` → cards people ✓ vulnerable ✓ water ✓, where ✗ contact ✗, ask = landmark
  question, `fields.people = 1`, `fields.vulnerable = [elderly, bedridden]`, `fields.water_level = waist`, with Gemini
  on or off (`tests/test_voice.py`).
- A Gemini answer with a new number, a changed place or a 30 % longer text is never shown.
- A LINE m4a clip under 60 s comes back as text; over 60 s or 5 MB → 413.
- With the STT server off, the web button still works through Web Speech or typing, and says which one it uses.
