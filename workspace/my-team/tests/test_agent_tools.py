"""The agent's tools when the hazard is unknown, and the prompt rules. No AWS calls."""
import agent


def test_unknown_hazard_gets_no_score_and_a_question():
    r = agent.run_score("unknown", vulnerable=0, bedridden=0, severity="none", life_risks=[],
                        wait_minutes=0, has_location=False, has_contact=False)
    assert r["total"] is None and r["hazard"] == "unknown"
    assert "ประเภทภัย" in r["ask"]


def test_unknown_hazard_gets_no_team():
    r = agent.run_suggest("unknown", "อ.เมือง")
    assert r["team"] is None and r["required"] is None
    assert "ประเภทภัย" in r["reason"]


def test_known_hazard_still_uses_the_rules():
    assert agent.run_score("flood", vulnerable=1, bedridden=1, severity="chest", life_risks=["water_rising"],
                           wait_minutes=40, has_location=True, has_contact=True)["total"] == 73
    assert agent.run_suggest("earthquake", "อ.สารภี")["team"]["id"] == "T4"


def test_prompt_allows_unknown_and_forbids_emoji():
    p = agent.SYSTEM_PROMPT
    assert "flood, earthquake or unknown" in p
    assert "not enough on its own" in p
    assert "Do not use emoji" in p


def test_team_reason_has_no_emoji():
    reason = agent.run_suggest("flood", "อ.เมือง")["reason"]
    assert all(ord(ch) < 0x2600 for ch in reason), reason
