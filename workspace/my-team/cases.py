"""Case store and the human-confirmation step ("คนยืนยัน"). Plain Python, no model calls.
Ported from Aum's backend plan (ai-context/02_AUM_backend.md) to the bootcamp stack: in-memory store, no Supabase.
Rules: a case is created pending with its score and suggested team; only a leader confirms; a case can be
confirmed once (second try = ALREADY_TAKEN); every action goes to the audit log.
Seed data only. Errors use the shared format {"error": message, "code": CODE}.
"""
import threading
from datetime import datetime, timezone
import triage

# Seed members (fake). Only role "leader" may confirm or close.
MEMBERS = {
    "M1": {"id": "M1", "name": "หัวหน้าทีม 1", "team_id": "T1", "role": "leader"},
    "M3": {"id": "M3", "name": "หัวหน้าทีม 3", "team_id": "T3", "role": "leader"},
    "M3b": {"id": "M3b", "name": "สมาชิกทีม 3", "team_id": "T3", "role": "member"},
    "C1": {"id": "C1", "name": "ผู้ประสานงานศูนย์สั่งการ", "team_id": None, "role": "coordinator"},
}
CAN_CONFIRM = ("leader", "coordinator")


class CaseError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code, self.message = code, message

    def to_dict(self) -> dict:
        return {"error": self.message, "code": self.code}


class CaseStore:
    def __init__(self) -> None:
        self._cases: dict[str, dict] = {}
        self._audit: list[dict] = []
        self._lock = threading.Lock()
        self._next = 42

    # ---- helpers ----
    def _log(self, case_id: str, member_id: str | None, action: str, detail: str = "") -> None:
        self._audit.append({"at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "case_id": case_id,
                            "member_id": member_id, "action": action, "detail": detail})

    def _get(self, case_id: str) -> dict:
        case = self._cases.get(case_id)
        if case is None:
            raise CaseError("NOT_FOUND", f"ไม่พบเคส {case_id}")
        return case

    @staticmethod
    def _member(member_id: str) -> dict:
        m = MEMBERS.get(member_id)
        if m is None:
            raise CaseError("NOT_FOUND", f"ไม่พบสมาชิก {member_id}")
        return m

    # ---- API ----
    def create_case(self, message: str, hazard: str, area: str, **score_fields) -> dict:
        """Score the case and suggest a team with the rules. Status starts as pending; nobody is assigned."""
        try:
            score = triage.score_case(hazard, **score_fields)
            suggestion = triage.suggest_team(hazard, area)
        except ValueError as exc:
            raise CaseError("INVALID_INPUT", str(exc)) from exc
        with self._lock:
            case_id = f"RL-{self._next:04d}"
            self._next += 1
            case = {"id": case_id, "message": message, "hazard": hazard, "area": area, "status": "pending",
                    "score": score, "suggestion": suggestion, "assigned_team_id": None, "confirmed_by": None}
            self._cases[case_id] = case
            self._log(case_id, None, "create", f'score {score["total"]}')
        return case

    def list_cases(self, status: str | None = None) -> list[dict]:
        """Highest urgency first, not first-come-first-served."""
        rows = [c for c in self._cases.values() if status is None or c["status"] == status]
        return sorted(rows, key=lambda c: c["score"]["total"], reverse=True)

    def confirm_assignment(self, case_id: str, member_id: str, team_id: str | None = None) -> dict:
        """A leader confirms. Default team = the suggested one. An override must still have the equipment
        and be available. Atomic: two simultaneous confirms give one winner and one ALREADY_TAKEN."""
        member = self._member(member_id)
        if member["role"] not in CAN_CONFIRM:
            raise CaseError("NOT_LEADER", "เฉพาะหัวหน้าทีมหรือผู้ประสานงานเท่านั้นที่ยืนยันได้")
        with self._lock:
            case = self._get(case_id)
            if case["status"] != "pending":
                raise CaseError("ALREADY_TAKEN", f"เคส {case_id} ถูกมอบหมายหรือปิดไปแล้ว")
            if team_id is None:
                team_id = (case["suggestion"]["team"] or {}).get("id")
                if team_id is None:
                    raise CaseError("NO_TEAM", "ไม่มีทีมที่แนะนำ ต้องระบุทีมเอง")
            team = next((t for t in triage.TEAMS if t["id"] == team_id), None)
            if team is None:
                raise CaseError("NOT_FOUND", f"ไม่พบทีม {team_id}")
            need = triage.HAZARD_PROFILES[case["hazard"]]["required_equipment"]
            if need not in team["equipment"]:
                raise CaseError("WRONG_EQUIPMENT", f'{team["name"]} ไม่มี{triage.EQUIPMENT_TH[need]}')
            if not team["available"]:
                raise CaseError("TEAM_BUSY", f'{team["name"]} ไม่ว่าง')
            team["available"] = False
            case.update(status="assigned", assigned_team_id=team_id, confirmed_by=member_id)
            self._log(case_id, member_id, "confirm", f"team {team_id}")
        return case

    def close_case(self, case_id: str, member_id: str) -> dict:
        """Leader closes an assigned case and the team becomes available again."""
        member = self._member(member_id)
        if member["role"] not in CAN_CONFIRM:
            raise CaseError("NOT_LEADER", "เฉพาะหัวหน้าทีมหรือผู้ประสานงานเท่านั้นที่ปิดเคสได้")
        with self._lock:
            case = self._get(case_id)
            if case["status"] != "assigned":
                raise CaseError("INVALID_STATE", f'เคส {case_id} อยู่สถานะ {case["status"]} ปิดไม่ได้')
            for t in triage.TEAMS:
                if t["id"] == case["assigned_team_id"]:
                    t["available"] = True
            case["status"] = "done"
            self._log(case_id, member_id, "close")
        return case

    def audit_log(self) -> list[dict]:
        return list(self._audit)
