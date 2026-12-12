"""Tests for the case store and human confirmation. No AWS calls."""
import copy
import threading
import pytest
import triage
from cases import CaseStore, CaseError


@pytest.fixture(autouse=True)
def fresh_teams(monkeypatch):
    monkeypatch.setattr(triage, "TEAMS", copy.deepcopy(triage.TEAMS))


def flood(store, **kw):
    fields = dict(vulnerable=1, bedridden=1, severity="chest", life_risks=["water_rising"], wait_minutes=40,
                  has_location=True, has_contact=True)
    fields.update(kw)
    return store.create_case("ข้อความทดสอบ", "flood", "อ.เมือง", **fields)


def test_new_case_is_pending_with_score_and_suggestion_but_nobody_assigned():
    c = flood(CaseStore())
    assert c["status"] == "pending" and c["assigned_team_id"] is None
    assert c["score"]["total"] == 73 and c["suggestion"]["team"]["id"] == "T3"


def test_list_is_sorted_by_urgency_not_arrival():
    s = CaseStore()
    low = flood(s, vulnerable=0, bedridden=0, severity="ankle", life_risks=[], wait_minutes=0)
    high = flood(s)
    assert [c["id"] for c in s.list_cases()] == [high["id"], low["id"]]


def test_member_cannot_confirm():
    s = CaseStore()
    c = flood(s)
    with pytest.raises(CaseError) as e:
        s.confirm_assignment(c["id"], "M3b")
    assert e.value.code == "NOT_LEADER" and s.list_cases("pending")


def test_leader_confirms_and_team_becomes_busy():
    s = CaseStore()
    c = s.confirm_assignment(flood(s)["id"], "M3")
    assert c["status"] == "assigned" and c["assigned_team_id"] == "T3"
    assert next(t for t in triage.TEAMS if t["id"] == "T3")["available"] is False


def test_second_confirm_is_already_taken():
    s = CaseStore()
    cid = flood(s)["id"]
    s.confirm_assignment(cid, "M3")
    with pytest.raises(CaseError) as e:
        s.confirm_assignment(cid, "C1")
    assert e.value.code == "ALREADY_TAKEN"


def test_two_simultaneous_confirms_give_one_winner():
    s = CaseStore()
    cid = flood(s)["id"]
    results = []

    def go(m):
        try:
            s.confirm_assignment(cid, m)
            results.append("ok")
        except CaseError as exc:
            results.append(exc.code)

    ts = [threading.Thread(target=go, args=(m,)) for m in ("M3", "C1")]
    [t.start() for t in ts]
    [t.join() for t in ts]
    assert sorted(results) == ["ALREADY_TAKEN", "ok"]


def test_override_team_without_equipment_is_refused():
    s = CaseStore()
    with pytest.raises(CaseError) as e:
        s.confirm_assignment(flood(s)["id"], "M1", team_id="T1")  # T1 has no boat
    assert e.value.code == "WRONG_EQUIPMENT"


def test_busy_team_is_refused():
    s = CaseStore()
    with pytest.raises(CaseError) as e:
        s.confirm_assignment(flood(s)["id"], "M1", team_id="T2")  # T2 has a boat but is busy
    assert e.value.code == "TEAM_BUSY"


def test_no_suggested_team_needs_a_manual_choice(monkeypatch):
    monkeypatch.setattr(triage, "TEAMS", [t for t in triage.TEAMS if "boat" not in t["equipment"]])
    s = CaseStore()
    with pytest.raises(CaseError) as e:
        s.confirm_assignment(flood(s)["id"], "C1")
    assert e.value.code == "NO_TEAM"


def test_close_frees_the_team_and_only_after_assignment():
    s = CaseStore()
    cid = flood(s)["id"]
    with pytest.raises(CaseError):
        s.close_case(cid, "M3")
    s.confirm_assignment(cid, "M3")
    assert s.close_case(cid, "M3")["status"] == "done"
    assert next(t for t in triage.TEAMS if t["id"] == "T3")["available"] is True


def test_unknown_case_and_bad_hazard_use_error_format():
    s = CaseStore()
    with pytest.raises(CaseError) as e:
        s.confirm_assignment("RL-9999", "M3")
    assert e.value.to_dict() == {"error": "ไม่พบเคส RL-9999", "code": "NOT_FOUND"}
    with pytest.raises(CaseError) as e2:
        s.create_case("x", "volcano", "อ.เมือง")
    assert e2.value.code == "INVALID_INPUT"


def test_audit_log_records_every_action():
    s = CaseStore()
    cid = flood(s)["id"]
    s.confirm_assignment(cid, "M3")
    s.close_case(cid, "M3")
    assert [a["action"] for a in s.audit_log()] == ["create", "confirm", "close"]
