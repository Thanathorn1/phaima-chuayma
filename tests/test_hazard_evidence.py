"""Bug 20 Nov (Aum): "ช่วยด้วย ติดอยู่ในอาคาร 3 คน" says nothing about a flood, but Gemini answered flood, so a case in an
earthquake zone became a flood (with the keyword rules it was 'other' and the backend used the zone's hazard, which is right).
Rule now: the LLM's hazard is used only when the keyword rules also found a hazard in the text. No network: the LLM is mocked.
21 Nov: the LLM is Claude on Bedrock only (Gemini removed); the rule and these cases are unchanged."""
import pytest

from phaima import bedrock_llm as B
from phaima import facts as G
from phaima import service as S

TRAPPED = "ช่วยด้วย ติดอยู่ในอาคาร 3 คน"


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    monkeypatch.setenv("PHAIMA_LLM", "bedrock")
    monkeypatch.delenv("LLM_ENABLED", raising=False)
    monkeypatch.delenv("PHAIMA_USE_BEDROCK", raising=False)


def gemini_says(monkeypatch, **facts):  # name kept so the cases read as before: "the LLM says"
    base = {"hazard": "other", "people": None, "vulnerable": [], "water_level": "none", "trapped": False, "injured": False, "place": None}
    ans = {**base, **facts}
    monkeypatch.setattr(B, "_converse", lambda **kw: {"output": {"message": {"content": [{"toolUse": {"name": "answer", "input": ans}}]}}})


def test_no_hazard_words_stays_other_even_if_gemini_says_flood(monkeypatch):
    gemini_says(monkeypatch, hazard="flood", people=3, trapped=True)
    d = S.to_backend(TRAPPED)
    assert d["hazard"] == "other"  # the backend then uses the declared zone's hazard
    assert d["method"] == "bedrock"  # Gemini's other facts are still used
    assert d["people"] == 3 and d["urgency"] >= 4  # trapped people stay urgent
    assert "น้ำ" not in d["summary"]


def test_invented_water_level_is_not_used_without_flood_words(monkeypatch):
    gemini_says(monkeypatch, hazard="flood", water_level="neck", trapped=True)
    d = S.to_backend(TRAPPED)
    assert d["hazard"] == "other"
    assert "น้ำถึง" not in d["summary"] and "น้ำถึง" not in d["reason"]


def test_water_said_without_a_flood_keyword_still_counts(monkeypatch):
    # "น้ำมิดคอ" is not in the keyword list: the strict "keywords must agree" rule would lose this critical case
    gemini_says(monkeypatch, hazard="flood", water_level="neck", trapped=True)
    d = S.to_backend("น้ำมิดคอแล้ว ช่วยด้วย")
    assert d["hazard"] == "flood" and d["urgency"] == 5


def test_earthquake_from_gemini_needs_earthquake_words(monkeypatch):
    gemini_says(monkeypatch, hazard="earthquake", trapped=True)
    assert S.to_backend(TRAPPED)["hazard"] == "other"  # the zone decides
    assert S.to_backend("ตึกถล่ม ติดอยู่ในอาคาร 3 คน")["hazard"] == "earthquake"


@pytest.mark.parametrize("text,label", [
    ("ขอน้ำดื่ม ติดอยู่ในอาคาร 3 คน", "flood"),       # asking for drinking water is not a flood
    ("ห้องน้ำชั้นสอง มีคนติดอยู่", "flood"),
    ("ไม่ไหวแล้ว ติดอยู่ในลิฟต์", "earthquake"),       # "can't hold on" is not an earthquake
    ("ไฟดับทั้งตึก ติดอยู่ชั้น 5", "fire"),           # a power cut is not a fire
])
def test_words_that_only_look_like_evidence(monkeypatch, text, label):
    gemini_says(monkeypatch, hazard=label, trapped=True)
    assert S.to_backend(text)["hazard"] == "other"


def test_flood_words_and_gemini_flood_is_flood(monkeypatch):
    gemini_says(monkeypatch, hazard="flood", water_level="chest", vulnerable=["elderly", "bedridden"])
    assert S.to_backend("ยายติดเตียงอยู่ชั้นล่าง น้ำถึงอกและกำลังขึ้น")["hazard"] == "flood"


def test_rules_found_a_hazard_gemini_may_refine_it(monkeypatch):
    # a message with hazard words: Gemini reads the context ("ดินโคลนไหลลงมาจากเขา" with water) and its label is used
    gemini_says(monkeypatch, hazard="landslide", trapped=True)
    assert S.to_backend("น้ำป่าพาดินโคลนไหลลงมาทับบ้าน ติดอยู่ข้างใน")["hazard"] == "landslide"


def test_gemini_other_with_hazard_words_keeps_the_rules_hazard(monkeypatch):
    gemini_says(monkeypatch, hazard="other")
    assert S.to_backend("แผ่นดินไหว ตึกถล่ม มีคนติดอยู่")["hazard"] == "earthquake"


def test_prompt_tells_gemini_to_answer_other_without_evidence():
    assert "other" in G.SYSTEM and "trapped" in G.SYSTEM.lower()
    assert "not evidence" in G.SYSTEM
