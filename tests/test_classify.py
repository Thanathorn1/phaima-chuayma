"""Donnie's hazard classifier: the rule path and the fallback, with no AWS at all."""
import json
from pathlib import Path

import pytest

from phaima import classify as C

SEED = json.loads((Path(__file__).resolve().parent.parent / "data" / "requests.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("r", SEED, ids=[r["id"] for r in SEED])
def test_rules_label_every_seed_message(r):
    assert C.classify_text(r["text"], use_bedrock=False)["hazard"] == r["expected_hazard"]


def test_disaster_wins_over_injury():
    assert C.classify_keywords("น้ำท่วมสูง มีคนบาดเจ็บ เลือดออก")["hazard"] == "flood"


def test_unknown_message_is_other_with_low_confidence():
    d = C.classify_keywords("สวัสดีครับ")
    assert d["hazard"] == "other" and d["confidence"] < 0.5


def test_bedrock_failure_falls_back_to_rules(monkeypatch):
    def boom(_):
        raise TimeoutError("bedrock down")
    monkeypatch.setattr(C, "_ask_bedrock", boom)
    d = C.classify_text("ไฟไหม้บ้าน มีคนติดข้างใน", use_bedrock=True)
    assert d["hazard"] == "fire" and d["method"] == "keyword" and d["fallback_reason"] == "TimeoutError"


def test_bedrock_label_outside_the_list_is_refused(monkeypatch):
    def bad(_):
        raise ValueError("label outside the list: 'tsunami'")
    monkeypatch.setattr(C, "_ask_bedrock", bad)
    assert C.classify_text("แผ่นดินไหว ตึกถล่ม", use_bedrock=True)["hazard"] == "earthquake"


def test_bedrock_answer_is_used_when_valid(monkeypatch):
    monkeypatch.setattr(C, "_ask_bedrock", lambda _: {"hazard": "storm", "confidence": 0.92, "reason": "หลังคาปลิวจากพายุ"})
    d = C.classify_text("หลังคาปลิว", use_bedrock=True)
    assert d["method"] == "bedrock" and d["hazard"] == "storm" and d["label_th"] == "พายุ/ลมแรง"


def test_tool_returns_json(monkeypatch):
    monkeypatch.setenv("PHAIMA_OFFLINE", "1")  # the tool reads the env; without this the test would call Bedrock for real
    out = json.loads(C.classify_hazard("ดินโคลนถล่ม"))
    assert out["hazard"] == "landslide" and out["method"] == "keyword"


# ---- urgency 1-5 and vulnerable (rules only: same text, same answer) ----
DEMO = "ติดอยู่บนหลังคา น้ำท่วม มีเด็ก 2 คน"
# seed messages whose vulnerable group is not written in the text (the text says "คุณพ่อ", "โรงเรียน", or nothing about age)
KNOWN_UNDETECTED = {"r17", "r23", "r25"}


def rules(text):
    return C.classify_text(text, use_bedrock=False)


def test_demo_message_is_flood_urgency_5_with_child():
    d = rules(DEMO)
    assert (d["hazard"], d["urgency"], d["vulnerable"]) == ("flood", 5, ["child"])
    assert d["urgency_reasons"]


@pytest.mark.parametrize("text", ["ติดหลังคา", "ติดบนหลังคาบ้าน น้ำท่วม", "น้ำท่วม มีคนจมน้ำ", "น้ำท่วมสูง ลูกหมดสติ"])
def test_life_threat_words_give_urgency_5(text):
    assert rules(text)["urgency"] == 5


def test_roof_blown_off_in_a_storm_is_not_a_trapped_on_roof():
    assert rules("พายุเข้า หลังคาปลิว")["urgency"] == 2


def test_urgency_orders_plain_trapped_and_critical():
    plain = rules("น้ำท่วมถนนหน้าบ้าน")["urgency"]
    trapped = rules("น้ำท่วม ติดอยู่ในบ้าน")["urgency"]
    critical = rules("น้ำท่วม ติดอยู่บนหลังคา")["urgency"]
    assert plain == 3 and trapped == 4 and critical == 5


def test_vulnerable_person_raises_a_named_hazard_to_4():
    assert rules("น้ำท่วมบ้าน มีผู้สูงอายุ")["urgency"] == 4


def test_no_hazard_means_urgency_1_even_with_vulnerable_words():
    d = rules("เด็กนักเรียนถามเรื่องการบ้าน")
    assert d["hazard"] == "other" and d["urgency"] == 1


def test_vulnerable_groups_are_detected():
    assert rules("ภรรยาตั้งครรภ์ 8 เดือน และแม่เป็นผู้ป่วยติดเตียง มีเด็ก ผู้สูงอายุ")["vulnerable"] == ["child", "elderly", "pregnant", "sick", "bedridden"]


def test_hail_is_not_a_child():
    assert rules("ลูกเห็บตกหนัก")["vulnerable"] == []


@pytest.mark.parametrize("r", SEED, ids=[r["id"] for r in SEED])
def test_seed_urgency_in_range_and_vulnerable_never_invented(r):
    d = rules(r["text"])
    expected = set(r["vulnerable"])
    assert 1 <= d["urgency"] <= 5
    assert set(d["vulnerable"]) <= expected  # no false positives
    if r["id"] not in KNOWN_UNDETECTED:
        assert set(d["vulnerable"]) == expected


def test_urgency_is_the_same_on_the_bedrock_path(monkeypatch):
    monkeypatch.setattr(C, "_ask_bedrock", lambda _: {"hazard": "flood", "confidence": 0.9, "reason": "x"})
    d = C.classify_text(DEMO, use_bedrock=True)
    assert d["method"] == "bedrock" and d["urgency"] == 5 and d["vulnerable"] == ["child"]


def test_urgency_follows_the_label_bedrock_chose(monkeypatch):
    monkeypatch.setattr(C, "_ask_bedrock", lambda _: {"hazard": "other", "confidence": 0.9, "reason": "x"})
    assert C.classify_text("สวัสดี", use_bedrock=True)["urgency"] == 1


def test_tool_output_has_urgency_and_vulnerable(monkeypatch):
    monkeypatch.setenv("PHAIMA_OFFLINE", "1")
    out = json.loads(C.classify_hazard(DEMO))
    assert out["urgency"] == 5 and out["vulnerable"] == ["child"] and out["urgency_reasons"]


# ---- people count (rules only; None when the text gives no number) ----
@pytest.mark.parametrize("text,n", [
    ("ติดอยู่บนหลังคา น้ำท่วม มีเด็ก 2 คน", 2),
    ("พวกเราติดบนหลังคา 5 คน", 5),
    ("ติดอยู่ 5 คน มีเด็ก 1 คน", 5),
    ("๒ คน", 2),
    ("มี ๑๒ ท่าน", 12),
    ("ผู้ป่วย 3 ราย", 3),
    ("มีเด็กสองคนอยู่ด้วย", 2),
    ("พวกเรา สิบคน", 10),
    ("หนึ่งคน กับ สามคน", 3),
    ("2คนติดอยู่ชั้นบน", 2),
    ("ขอบคุณครับ", None),
    ("รถติดอยู่ 2 คัน", None),
    ("ยาหมดมา 2 วัน", None),
    ("ต้องการ 3 รายการ", None),
    ("ยี่สิบคน", None),
    ("สิบสองคน", None),
    ("คนงานติดอยู่", None),
])
def test_people_count(text, n):
    assert C.find_people(text) == n


def test_people_is_in_the_output_and_does_not_change_urgency():
    d = rules(DEMO)
    assert d["people"] == 2 and d["urgency"] == 5
    assert rules("ขอบคุณครับ")["people"] is None


@pytest.mark.parametrize("r", SEED, ids=[r["id"] for r in SEED])
def test_seed_people_never_exceeds_the_seed_total(r):
    n = C.find_people(r["text"])
    # the seed `people` is the whole group; the text may name only part of it, or no number at all
    assert n is None or n <= r["people"]


# ---- elderly / bedridden words from the reference case (Film, 17 Nov: "ยายติดเตียง" gave child, sick) ----
@pytest.mark.parametrize("text,groups", [
    ("ยายติดเตียง", ["elderly", "bedridden"]),
    ("คุณยายติดเตียง น้ำท่วมถึงอก", ["elderly", "bedridden"]),
    ("ตายายติดอยู่ในบ้าน น้ำท่วม", ["elderly"]),
    ("ตาติดเตียง ลูกสาวแจ้งแทน", ["elderly", "bedridden"]),
    ("ปู่เดินไม่ได้", ["elderly", "bedridden"]),
    ("ลูกสาวแจ้งว่ายายติดเตียง", ["elderly", "bedridden"]),
    ("ลูกหายใจลำบาก", ["child"]),
])
def test_elderly_and_bedridden_words(text, groups):
    assert C.find_vulnerable(text) == groups


@pytest.mark.parametrize("text", ["น้ำท่วมขยายวงกว้าง", "อย่าเพิ่งออกจากบ้าน", "ตามหาทางออก", "ไม่มีใครตาย", "ดวงตาเจ็บ", "ลูกค้าในร้าน", "ลูกทีมกำลังไป"])
def test_kin_words_inside_other_words_are_not_people(text):
    assert C.find_vulnerable(text) == []


def test_reference_case_is_elderly_bedridden_for_the_backend():
    from phaima.service import to_backend
    d = to_backend("น้ำท่วมถึงอกแล้ว น้ำยังขึ้นเรื่อย ๆ ยายติดเตียงอยู่ในบ้าน 1 คน แถวป่าแดด ขอเรือด่วน")
    assert d["hazard"] == "flood" and set(d["vulnerable"]) == {"elderly", "bedridden"} and d["people"] == 1


# ---- flood without the word "น้ำท่วม" (Film, 18 Nov) ----
@pytest.mark.parametrize("text,urgency_at_least", [
    ("ยายติดเตียงอยู่ชั้นล่าง น้ำถึงอกและกำลังขึ้น", 4),
    ("น้ำถึงเอว", 3),
    ("น้ำสูงถึงคอ", 5),
    ("น้ำกำลังขึ้นเรื่อย ๆ", 3),
    ("น้ำเข้าบ้านแล้ว มีเด็ก 2 คน", 4),
    ("ระดับน้ำสูงประมาณเข่า", 3),
])
def test_flood_words_without_nam_tuam(text, urgency_at_least):
    d = rules(text)
    assert d["hazard"] == "flood" and d["urgency"] >= urgency_at_least


@pytest.mark.parametrize("text", ["ขอน้ำดื่มหน่อย", "น้ำขึ้นน้ำลงตามฤดู", "สวัสดีครับ"])
def test_not_a_flood(text):
    assert rules(text)["hazard"] == "other"


def test_film_message_for_the_backend():
    from phaima.service import to_backend
    d = to_backend("ยายติดเตียงอยู่ชั้นล่าง น้ำถึงอกและกำลังขึ้น")
    assert d["hazard"] == "flood" and d["urgency"] >= 4 and set(d["vulnerable"]) == {"elderly", "bedridden"}
