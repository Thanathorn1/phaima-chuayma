"""Rule tests: one per acceptance criterion in .kiro/specs/triage-suggest/requirements.md. No model calls."""
import pytest

from rescue import rules

PA_DAET = (18.7537, 98.9837)


def test_r2_1_reference_case_scores_73():
    # 1 immobile elder (+25) + chest-deep water (+20) + water rising (+15) + waited 40 min (+13) = 73
    r = rules.compute_score("flood", 1, 1, "chest", ["rising"], 40)
    assert r["total"] == 73
    assert [p["points"] for p in r["parts"]] == [25, 20, 15, 13]


def test_r2_2_each_part_is_capped():
    r = rules.compute_score("flood", 5, 5, "roof", ["rising", "injury", "electrical"], 600)
    assert [p["points"] for p in r["parts"]] == [35, 25, 20, 20]
    assert r["total"] == 100


def test_r2_2_wait_is_one_point_per_three_minutes():
    assert rules.compute_score("flood", 0, 0, "ankle", [], 30)["parts"][3]["points"] == 10
    assert rules.compute_score("flood", 0, 0, "ankle", [], 59)["parts"][3]["points"] == 19
    assert rules.compute_score("flood", 0, 0, "ankle", [], 60)["parts"][3]["points"] == 20


def test_r2_2_repeated_threat_counts_once():
    r = rules.compute_score("flood", 0, 0, "knee", ["rising", "rising"], 0)
    assert r["parts"][2]["points"] == 15


def test_r2_3_same_input_same_score():
    a = rules.compute_score("earthquake", 2, 0, "trapped", ["injury", "responsive"], 120)
    b = rules.compute_score("earthquake", 2, 0, "trapped", ["injury", "responsive"], 120)
    assert a == b and a["total"] == 30 + 25 + 20 + 20


@pytest.mark.parametrize("args", [
    ("fire", 0, 0, "knee", [], 0),          # unknown hazard
    ("flood", 0, 0, "neck", [], 0),         # unknown severity
    ("flood", 0, 0, "knee", ["sharks"], 0),  # unknown threat
    ("flood", 1, 2, "knee", [], 0),         # more immobile than vulnerable
    ("flood", -1, 0, "knee", [], 0),        # negative count
])
def test_r2_4_invalid_input_is_refused(args):
    with pytest.raises(ValueError):
        rules.compute_score(*args)


def test_r2_5_credibility_is_a_separate_label():
    assert rules.credibility_label(False, False) == "ต้องตรวจสอบ"
    assert rules.credibility_label(True, False) == "กลาง"
    assert rules.credibility_label(True, True) == "สูง"
    r = rules.compute_score("flood", 1, 1, "chest", ["rising"], 40)
    assert "credibility" not in r  # never part of the score


def test_r3_1_flood_picks_nearest_available_boat_team():
    r = rules.rank_teams("flood", *PA_DAET)
    assert r["chosen"]["id"] == "T3"
    assert r["chosen"]["distance_km"] == 2.3


def test_r3_2_closer_teams_are_listed_with_reasons():
    r = rules.rank_teams("flood", *PA_DAET)
    rejected = {t["id"]: t for t in r["rejected_closer"]}
    assert rejected["T1"]["distance_km"] == 1.1 and rejected["T1"]["reasons"] == ["ไม่มี boat"]
    assert rejected["T2"]["reasons"] == ["ไม่ว่าง"]  # has a boat but is busy
    assert all(t["distance_km"] <= r["chosen"]["distance_km"] for t in r["rejected_closer"])


def test_r3_3_earthquake_needs_usar_and_heavy_equipment():
    r = rules.rank_teams("earthquake", *PA_DAET)
    assert r["chosen"]["id"] == "T4"
    assert {t["id"]: t["reasons"] for t in r["rejected_closer"]}["T5"] == ["ไม่มี heavy_equipment"]


def test_r3_4_no_capable_team_returns_none():
    teams = [{**t, "status": "busy"} for t in rules.load_teams()]
    r = rules.rank_teams("flood", *PA_DAET, teams=teams)
    assert r["chosen"] is None and len(r["rejected_closer"]) == len(teams)


def test_r1_place_lookup_and_unknown_place():
    assert rules.find_place("บ้านอยู่ป่าแดด ซอย 3")["name"] == "ป่าแดด"
    assert rules.find_place("Mae Rim")["name"] == "แม่ริม"
    assert rules.find_place("ดาวอังคาร") is None
    assert rules.find_place("") is None
