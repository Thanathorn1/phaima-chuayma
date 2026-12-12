"""The classify service for Aum's backend: the contract in backend/src/types.ts and the HTTP edge. No AWS."""
import json
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

import pytest

from api.classify import handler
from phaima import service as S

DEMO = "ติดอยู่บนหลังคา น้ำท่วม มีเด็ก 2 คน"


@pytest.fixture(autouse=True)
def offline(monkeypatch):
    monkeypatch.delenv("PHAIMA_USE_BEDROCK", raising=False)
    monkeypatch.delenv("PHAIMA_LLM", raising=False)


def valid_for_backend(d: dict) -> bool:
    """The same checks as ClassifyService.validate() in the backend."""
    return (d["hazard"] in S.BACKEND_HAZARDS and isinstance(d["urgency"], int) and 1 <= d["urgency"] <= 5
            and (d["people"] is None or (isinstance(d["people"], int) and d["people"] >= 0))
            and all(isinstance(v, str) for v in d["vulnerable"]) and isinstance(d["summary"], str) and len(d["summary"]) <= 500)


def test_demo_message_matches_the_backend_contract():
    d = S.to_backend(DEMO)
    assert (d["hazard"], d["urgency"], d["people"], d["vulnerable"]) == ("flood", 5, 2, ["child"])
    assert valid_for_backend(d)


@pytest.mark.parametrize("text,hazard", [
    ("ไฟป่าลามมาใกล้บ้าน", "fire"),          # wildfire_haze → fire
    ("พายุเข้า หลังคาปลิว", "other"),          # storm → other
    ("คุณพ่อเจ็บหน้าอก หายใจไม่ออก", "other"),  # medical → other
    ("แผ่นดินไหว ตึกถล่ม", "earthquake"),
    ("ดินโคลนถล่มทับบ้าน", "landslide"),
    ("สวัสดีครับ", "other"),
])
def test_extra_hazards_are_mapped_to_the_backend_five(text, hazard):
    d = S.to_backend(text)
    assert d["hazard"] == hazard and valid_for_backend(d)


def test_every_seed_message_is_valid_for_the_backend():
    from tests.test_classify import SEED
    assert all(valid_for_backend(S.to_backend(r["text"])) for r in SEED)


@pytest.mark.parametrize("body", [None, [], {}, {"text": ""}, {"text": "   "}, {"text": 5}, {"message": "น้ำท่วม"}])
def test_bad_bodies_are_refused(body):
    with pytest.raises(S.BadRequest):
        S.handle(body)


def test_very_long_text_is_cut_not_refused():
    assert valid_for_backend(S.to_backend("น้ำท่วม " * 5000))


@pytest.fixture
def server():
    srv = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{srv.server_address[1]}/api/classify"
    srv.shutdown()


def post(url, raw: bytes):
    req = urllib.request.Request(url, data=raw, method="POST", headers={"content-type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read())


def test_http_post_returns_the_classification(server):
    status, d = post(server, json.dumps({"text": DEMO}).encode())
    assert status == 200 and d["hazard"] == "flood" and d["urgency"] == 5


def test_http_rejects_bad_json_and_huge_bodies(server):
    assert post(server, b"not json")[0] == 400
    assert post(server, json.dumps({"text": "x" * 20000}).encode())[0] == 413


def test_http_get_is_a_health_check(server):
    with urllib.request.urlopen(server, timeout=5) as r:
        assert json.loads(r.read())["ok"] is True


# ---- the case title (Film, 18 Nov): plain Thai, no developer words ----
REAL_LINE_CASE = "ช่วยด้วย ที่บ้านมียายติดเตียง กับหลาน 2 คน ติดอยู่ออกไม่ได้ น้ำกำลังขึ้น"
DEV_WORDS = ("urgency", "keyword", "gemini", "bedrock", "child", "elderly", "bedridden", "sick", "pregnant")


@pytest.mark.parametrize("text", [REAL_LINE_CASE, DEMO, "ยายติดเตียงอยู่ชั้นล่าง น้ำถึงอกและกำลังขึ้น", "แผ่นดินไหว ตึกถล่ม มีคนติดใต้ซาก", "สวัสดีครับ", "น้ำท่วม " * 300])
def test_summary_is_short_plain_thai(text):
    s = S.to_backend(text)["summary"]
    assert 0 < len(s) <= S.SUMMARY_MAX and not any(w in s.lower() for w in DEV_WORDS) and "(" not in s


def test_summary_examples():
    assert S.to_backend("ยายติดเตียงอยู่ชั้นล่าง น้ำถึงอกและกำลังขึ้น")["summary"] == "น้ำท่วม · ผู้สูงอายุติดเตียง · น้ำถึงอก น้ำกำลังขึ้น"
    assert S.to_backend(DEMO)["summary"] == "น้ำท่วม · เด็ก · 2 คน · ติดบนหลังคา"
    assert S.to_backend("สวัสดีครับ")["summary"] == "อื่น ๆ"


def test_reason_carries_the_explanation_in_thai():
    d = S.to_backend(REAL_LINE_CASE)
    assert d["reason"].startswith(f"ความด่วน {d['urgency']} จากกฎ") and "กฎคำสำคัญ" in d["reason"]
    assert not any(w in d["reason"] for w in ("child", "elderly", "bedridden", "keyword"))
