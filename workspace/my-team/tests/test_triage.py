"""Tests for the triage rules (.kiro/specs/case-triage/requirements.md). No AWS calls."""
import pytest

import triage


def test_rl_0042_example_scores_73():
    # Submission example: 1 elderly who cannot walk (+25), chest-deep (+20), rising (+15), waited 40 min (+13).
    r = triage.score_case("flood", vulnerable=1, bedridden=1, severity="chest",
                          life_risks=["water_rising"], wait_minutes=40, has_location=True, has_contact=True)
    assert r["total"] == 73
    assert [p["points"] for p in r["parts"]] == [25, 20, 15, 13]


def test_flood_example_scores_70():
    r = triage.score_case("flood", vulnerable=2, severity="1m", life_risks=["water_rising"], wait_minutes=30)
    assert r["total"] == 70


def test_earthquake_example_scores_65():
    r = triage.score_case("earthquake", severity="trapped", life_risks=["injured", "voice_heard"], wait_minutes=120)
    assert r["total"] == 65


def test_each_part_is_capped_and_total_never_exceeds_100():
    r = triage.score_case("flood", vulnerable=5, bedridden=5, severity="roof",
                          life_risks=["water_rising", "injured", "electrical_hazard"], wait_minutes=600)
    assert {p["part"]: p["points"] for p in r["parts"]} == {"vulnerable": 35, "severity": 25, "life_risk": 20, "wait": 20}
    assert r["total"] == 100


def test_no_location_and_no_contact_needs_checking_but_still_scores():
    r = triage.score_case("flood", vulnerable=1, severity="knee")
    assert r["credibility"] == "ต้องตรวจสอบ"
    assert r["total"] == 25


def test_credibility_is_not_added_to_the_score():
    a = triage.score_case("flood", vulnerable=1, has_location=False, has_contact=False)
    b = triage.score_case("flood", vulnerable=1, has_location=True, has_contact=True, confirmations=3)
    assert a["total"] == b["total"]
    assert (a["credibility"], b["credibility"]) == ("ต้องตรวจสอบ", "สูง")


def test_unknown_hazard_is_refused():
    with pytest.raises(ValueError):
        triage.score_case("volcano")


def test_flood_team_must_have_a_boat_and_skips_nearer_team_without_one():
    r = triage.suggest_team("flood", "อ.เมือง")
    assert r["team"]["id"] == "T3"
    assert "boat" in next(t for t in triage.TEAMS if t["id"] == "T3")["equipment"]
    assert any("ไม่มีเรือ" in s for s in r["skipped"])


def test_earthquake_gets_the_usar_team():
    assert triage.suggest_team("earthquake", "อ.สารภี")["team"]["id"] == "T4"


def test_no_suitable_team_suggests_nothing(monkeypatch):
    monkeypatch.setattr(triage, "TEAMS", [t for t in triage.TEAMS if "usar" not in t["equipment"]])
    r = triage.suggest_team("earthquake", "อ.เมือง")
    assert r["team"] is None


def test_unknown_area_asks_for_location():
    r = triage.suggest_team("flood", "unknown")
    assert r["team"] is None
    assert "ตำแหน่ง" in r["reason"]


def test_agent_module_loads():
    import agent  # the main module imports without errors (no AWS call at import time)
    assert agent.build_agent is not None


def test_two_people_trapped_under_debris_is_high():
    r = triage.score_case("earthquake", severity="trapped", life_risks=["injured"], trapped_people=2)
    assert {p["part"]: p["points"] for p in r["parts"]} == {"severity": 25, "life_risk": 10, "trapped": 30}
    assert r["total"] == 65


def test_trapped_points_cap_and_total_never_over_100():
    r = triage.score_case("flood", vulnerable=3, severity="roof", life_risks=["water_rising", "injured"],
                          wait_minutes=120, trapped_people=5)
    assert {p["part"]: p["points"] for p in r["parts"]}["trapped"] == 30
    assert r["total"] == 100
