"""Tool and confirm-before-assign tests. No model calls."""
import json

import pytest

from rescue import tools


@pytest.fixture(autouse=True)
def reset(monkeypatch, tmp_path):
    monkeypatch.setattr(tools, "AUDIT_LOG", tmp_path / "audit_log.json")  # never write into the real data folder
    tools.reset_state()


def test_score_tool_uses_app_waiting_time_not_the_model():
    tools.STATE["waited_minutes"] = 40
    out = tools.score_case("flood", 1, 1, "chest", ["rising"], True, True)
    assert out.startswith("คะแนนความเร่งด่วน 73/100") and "สูง" in out


def test_score_tool_returns_error_text_instead_of_raising():
    assert tools.score_case("flood", 0, 0, "neck", [], False, False).startswith("error:")


def test_r4_1_suggestion_does_not_assign():
    out = tools.suggest_team("flood", 18.7537, 98.9837)
    assert "ทีม 3" in out and "ทีม 1" in out and "ไม่มี boat" in out
    assert tools.pending_suggestion()["team_id"] == "T3"
    assert tools.STATE["busy"] == set()
    assert not tools.AUDIT_LOG.exists()


def test_r4_2_confirm_assigns_and_writes_audit_log():
    tools.score_case("flood", 1, 1, "chest", ["rising"], True, True)
    tools.suggest_team("flood", 18.7537, 98.9837)
    assert tools.confirm_assignment() == "มอบหมาย ทีม 3 (จำลอง) แล้ว"
    log = json.loads(tools.AUDIT_LOG.read_text(encoding="utf-8"))
    assert log[0]["action"] == "assign" and log[0]["team_id"] == "T3" and log[0]["case"]["score"] is not None
    # the assigned team is now busy, so the next flood case gets another team or none
    assert "ทีม 3" not in tools.suggest_team("flood", 18.7537, 98.9837).splitlines()[0]


def test_r4_3_cancel_does_not_assign_and_is_logged():
    tools.suggest_team("flood", 18.7537, 98.9837)
    assert tools.cancel_suggestion().startswith("ยกเลิกแล้ว")
    assert tools.STATE["busy"] == set()
    assert json.loads(tools.AUDIT_LOG.read_text(encoding="utf-8"))[0]["action"] == "cancel"


def test_r4_4_agent_has_no_assign_tool():
    names = {t.tool_name for t in tools.TOOLS}
    assert names == {"hazard_questions", "find_location", "score_case", "suggest_team"}
    assert not any("assign" in n or "confirm" in n for n in names)


def test_unknown_place_asks_for_location_instead_of_guessing():
    assert tools.find_location("ดาวอังคาร").startswith("not found")
