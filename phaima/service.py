"""The classify service for Aum's backend (CLASSIFY_URL): one Thai help message in, one Classification out.

Contract (backend/src/types.ts on feat/aum-nestjs-backend):
    POST {"text": "..."}  →  {"hazard": flood|earthquake|fire|landslide|other, "urgency": 1-5, "people": int|null,
                              "vulnerable": [str], "summary": str, "reason": str, "method": keyword|bedrock}
    summary  the case title on the dashboard: short plain Thai (≤ 80), no developer words (Film, 18 Nov)
    reason   why that urgency and how the message was read, in Thai, for score_explanation (new 19 Nov; the backend may ignore it)
The backend validates the answer and falls back to its own keywords if this service is slow (8 s) or wrong, so this
service only has to be correct, never clever.

Our classifier knows 8 hazards; the backend knows 5. The extra three are mapped down here, in one place:
    wildfire_haze → fire   (the backend's own keywords already treat ไฟป่า as fire)
    storm, medical → other (no team profile for them yet; a person decides)
Facts: Claude on Amazon Bedrock reads them where PHAIMA_LLM=bedrock is set (a host with an AWS sign-in) and LLM_ENABLED is
not false; see phaima/llm.py and phaima/facts.py. 21 Nov: Gemini removed, all AI goes through Bedrock. Urgency is always
computed by rules: the higher of the keyword rules on the text and the fact rules (classify.score_facts). If Bedrock is off
or fails for any reason, the keyword rules answer alone, as before. Never put an AWS access key in the host.
"""
from __future__ import annotations

import os
import re

from phaima import facts, llm
from phaima.classify import HAZARDS, classify_text, score_facts

BACKEND_HAZARDS = {"flood", "earthquake", "fire", "landslide", "other"}
HAZARD_MAP = {"wildfire_haze": "fire", "storm": "other", "medical": "other"}
MAX_TEXT = 2000


# ---- the case title the dashboard shows (Film, 18 Nov): short Thai for a rescuer, no developer words ----
SUMMARY_MAX = 80
VUL_TH = {"child": "เด็ก", "elderly": "ผู้สูงอายุ", "pregnant": "คนท้อง", "sick": "ผู้ป่วย", "bedridden": "ติดเตียง"}
WATER_TH = {"ankle": "ข้อเท้า", "knee": "เข่า", "waist": "เอว", "chest": "อก", "neck": "คอ", "head": "หัว", "roof": "หลังคา"}
# danger cues read from the message, in the order a rescuer needs them; each gives one short Thai phrase
DANGER = [
    (r"ติด\S{0,6}หลังคา", "ติดบนหลังคา"),
    (r"จมน้ำ", "มีคนจมน้ำ"),
    (r"หมดสติ", "มีคนหมดสติ"),
    (r"หายใจไม่ออก|หายใจลำบาก", "หายใจลำบาก"),
    (r"ติดใต้ซาก", "ติดใต้ซาก"),
    (r"ติดอยู่|ออกไม่ได้|ออกไปไหนไม่ได้|หนีไม่ทัน|หนีออกมาไม่ทัน|ออกเองไม่ได้", "ติดอยู่ออกไม่ได้"),
    (r"บาดเจ็บ|เลือดออก|ไฟลวก|ขาหัก", "มีคนบาดเจ็บ"),
    (r"น้ำ\S{0,12}กำลังขึ้น|น้ำขึ้นเร็ว|น้ำขึ้นเรื่อย|น้ำยังขึ้น", "น้ำกำลังขึ้น"),
]
WATER_RE = re.compile(r"น้ำ\S{0,4}(?:ถึง|ท่วม|สูง|ประมาณ)\S{0,3}?(ตาตุ่ม|ข้อเท้า|เข่า|เอว|สะโพก|อก|คอ|หัว|ศีรษะ|หลังคา)")


def who_th(vulnerable: list[str], people: int | None) -> str:
    """"ผู้สูงอายุติดเตียง + เด็ก · 2 คน", "" — the people to rescue, in Thai."""
    v = list(vulnerable)
    parts = []
    if "bedridden" in v:
        parts.append("ผู้สูงอายุติดเตียง" if "elderly" in v else "ผู้ป่วยติดเตียง" if "sick" in v else "คนติดเตียง")
        v = [g for g in v if g not in ("bedridden", "elderly") and not (g == "sick" and "elderly" not in vulnerable)]
    parts += [VUL_TH[g] for g in v if g in VUL_TH]
    s = " + ".join(parts)
    if people:  # the number the message gives; it may count only some of the people (e.g. "หลาน 2 คน"), so never "รวม"
        s = f"{s} · {people} คน" if s else f"{people} คน"
    return s


def dangers_th(text: str, facts: dict | None = None) -> list[str]:
    """Short Thai danger phrases from the message (and from the LLM's facts when there are any), no duplicates."""
    t, out = text.lower(), []
    m = WATER_RE.search(t)
    level = m.group(1).replace("ตาตุ่ม", "ข้อเท้า").replace("ศีรษะ", "หัว").replace("สะโพก", "เอว") if m else None
    if not level and facts and facts.get("water_level") in WATER_TH:
        level = WATER_TH[facts["water_level"]]
    if level:
        out.append(f"น้ำถึง{level}")
    for pat, th in DANGER:
        if re.search(pat, t) and th not in out and not (th == "ติดอยู่ออกไม่ได้" and "ติดบนหลังคา" in out):
            out.append(th)
    if facts:
        if facts.get("trapped") and not {"ติดอยู่ออกไม่ได้", "ติดบนหลังคา", "ติดใต้ซาก"} & set(out):
            out.append("ติดอยู่ออกไม่ได้")
        if facts.get("injured") and "มีคนบาดเจ็บ" not in out and "มีคนหมดสติ" not in out:
            out.append("มีคนบาดเจ็บ")
    return out


def human_summary(label: str, vulnerable: list[str], people: int | None, dangers: list[str]) -> str:
    """"น้ำท่วม · ผู้สูงอายุติดเตียง + เด็ก · ติดอยู่ออกไม่ได้ น้ำกำลังขึ้น" — at most SUMMARY_MAX characters, cut at a phrase."""
    head = [label] + ([w] if (w := who_th(vulnerable, people)) else [])
    out = " · ".join(head)
    for i, d in enumerate(dangers):
        nxt = out + (" · " if i == 0 else " ") + d
        if len(nxt) > SUMMARY_MAX:
            break
        out = nxt
    return out[:SUMMARY_MAX]


SOURCE_TH = {"bedrock": "อ่านข้อความด้วย Bedrock", "keyword": "อ่านข้อความด้วยกฎคำสำคัญ"}


def reason_th(urgency: int, reasons: list[str], method: str) -> str:
    """The score's explanation for score_explanation (Aum): why this urgency, and how the message was read. Thai only."""
    why = "; ".join(r.replace("ติดอยู่/บาดเจ็บ: ", "ติดอยู่หรือบาดเจ็บ: ") for r in reasons)
    for en, th in VUL_TH.items():
        why = re.sub(rf"\b{en}\b", th, why)
    src = SOURCE_TH.get(method.split(" ")[0], SOURCE_TH["keyword"])
    failed = method.split("(", 1)[1].split(":", 1)[0] if "(" in method else ""
    if failed:
        who = {"bedrock": "Bedrock"}.get(failed, "AI")
        src += f" ({who} ไม่ตอบ จึงใช้กฎแทน)"
    return f"ความด่วน {urgency} จากกฎ: {why} · {src}"[:500]


# The least a message must say before the LLM's hazard label is believed (checked in code, not left to the model).
EVIDENCE = {
    "flood": r"น้ำ|flood|water",
    "landslide": r"ดิน|โคลน|หิน|landslide|mud",
    "fire": r"ไฟ|ไหม้|เพลิง|ควัน|ระเบิด|แก๊ส|fire|smoke",
    "wildfire_haze": r"ไฟป่า|หมอกควัน|ควัน|ฝุ่น|เผา|pm ?2\.?5|haze|smoke|wildfire",
    "storm": r"พายุ|ลม|ต้นไม้|หลังคาปลิว|ฟ้าผ่า|ลูกเห็บ|storm|wind",
    "earthquake": r"แผ่นดินไหว|ดินไหว|สั่นไหว|ถล่ม|ร้าว|ซาก|อาฟเตอร์|earthquake|quake|collapse",
    "medical": r"เจ็บ|ป่วย|หมดสติ|เลือด|หายใจ|คลอด|ยา|หัก|sick|injur|unconscious|bleed",
}


# words that contain an evidence word but are not about the hazard: removed before checking
NOT_EVIDENCE = r"น้ำดื่ม|ขอน้ำ|น้ำเปล่า|น้ำกิน|ห้องน้ำ|น้ำมัน|น้ำตา|น้ำใจ|ไม่ไหว|ไหวไหม|ลมหายใจ|ไฟฉาย|ไฟดับ|ไฟฟ้า"


def has_evidence(hazard: str, text: str) -> bool:
    pat = EVIDENCE.get(hazard)
    return bool(pat and re.search(pat, re.sub(NOT_EVIDENCE, " ", text.lower())))


class BadRequest(ValueError):
    """The request body is not {"text": "<non-empty string>"}."""


def to_backend(text: str) -> dict:
    """Classify one message and shape the result for the backend. Never raises on any text."""
    use_bedrock = os.environ.get("PHAIMA_USE_BEDROCK") == "1"
    d = classify_text(text[:MAX_TEXT], use_bedrock=use_bedrock)
    hazard, urgency, people, vulnerable, reasons, method = d["hazard"], d["urgency"], d["people"], list(d["vulnerable"]), list(d.get("urgency_reasons", [])), d["method"]
    f, llm_error, engine = None, None, None
    try:
        f, engine = llm.extract_facts(text[:MAX_TEXT])  # Bedrock (PHAIMA_LLM=bedrock) → rules
    except llm.Unavailable as e:
        if llm.any_enabled():
            method, llm_error = f"keyword ({'+'.join(e.tried) or 'llm'}: {e})", str(e)
    if f:
        # The LLM's hazard counts only with evidence in the text (Aum, 20 Nov: "ติดอยู่ในอาคาร 3 คน" came back as flood and an
        # earthquake-zone case became a flood). Evidence = the keyword rules found that hazard, or the text has at least a
        # word that hazard needs (water for a flood). Without it the answer stays "other" and the backend uses the zone's hazard.
        if f["hazard"] != "other" and (hazard != "other" or has_evidence(f["hazard"], text[:MAX_TEXT])):
            hazard = f["hazard"]
        f["hazard"] = hazard
        if not has_evidence("flood", text[:MAX_TEXT]):
            f["water_level"] = "none"  # a water level in a message that never mentions water is a guess: never score it
        fu, freasons = score_facts({**f, "vulnerable": sorted(set(vulnerable) | set(f["vulnerable"]))})
        if fu > urgency or (fu == urgency and len(freasons) > len(reasons)):
            urgency, reasons = fu, freasons
        people = f["people"] if f["people"] is not None else people
        vulnerable = [g for g in facts.VULNERABLE if g in set(vulnerable) | set(f["vulnerable"])]
        method = engine
    label = HAZARDS.get(hazard, HAZARDS["other"])
    hazard = HAZARD_MAP.get(hazard, hazard)
    if hazard not in BACKEND_HAZARDS:
        hazard = "other"
    urgency = int(min(5, max(1, urgency)))
    # summary is the case title on the dashboard (plain Thai); reason carries the score's explanation and the source
    summary = human_summary(label, vulnerable, people, dangers_th(text[:MAX_TEXT], f))
    out = {"hazard": hazard, "urgency": urgency, "people": people, "vulnerable": vulnerable,
           "summary": summary, "reason": reason_th(urgency, reasons, method), "method": method.split(" ")[0]}
    if llm_error:
        out["llm_error"] = llm_error  # why Bedrock failed (AWS error code), for debugging; the backend ignores unknown fields
    return out


def handle(body: object) -> dict:
    """Validate a parsed JSON body and classify it. Raises BadRequest for anything but {"text": "..."}."""
    if not isinstance(body, dict) or not isinstance(body.get("text"), str) or not body["text"].strip():
        raise BadRequest('body must be {"text": "<the help message>"}')
    return to_backend(body["text"])
