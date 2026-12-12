"""Agent tools for ภัยมา-ช่วยมา. Thin wrappers around rules.py; no model calls, testable without Bedrock.

The agent can read, score and SUGGEST. It has no tool that assigns a team: assignment is plain code
(confirm_assignment) that the app runs only after a team leader confirms. Seed data only.
"""
import json
from datetime import datetime, timezone

from strands import tool

from rescue import rules

AUDIT_LOG = rules.DATA / "audit_log.json"  # git-ignored, created on the first confirm or cancel

# State for one case at a time. The app (not the model) sets waited_minutes.
STATE: dict = {"case": None, "suggestion": None, "waited_minutes": 0, "busy": set()}


def reset_state() -> None:
    STATE.update({"case": None, "suggestion": None, "waited_minutes": 0, "busy": set()})


def current_teams() -> list[dict]:
    """Seed teams, with teams assigned in this session marked busy."""
    return [{**t, "status": "busy"} if t["id"] in STATE["busy"] else t for t in rules.load_teams()]


@tool
def hazard_questions(hazard: str) -> str:
    """Return the questions to ask the reporter for a hazard, and the allowed severity and threat keys.

    Args:
        hazard: "flood" or "earthquake".
    """
    try:
        p = rules.get_profile(hazard)
    except ValueError as e:
        return f"error: {e}"
    sev = ", ".join(f"{k} ({v['label']})" for k, v in p["severity_levels"].items())
    thr = ", ".join(f"{k} ({v['label']})" for k, v in p["threats"].items())
    qs = "\n".join(f"- {q}" for q in p["questions"])
    return f"{p['display_name']}\nคำถาม:\n{qs}\nseverity keys: {sev}\nthreat keys: {thr}"


@tool
def find_location(place: str) -> str:
    """Look up the approximate coordinates of a Chiang Mai area named in the message (demo gazetteer).

    Args:
        place: The place name as written, for example "ป่าแดด".
    """
    p = rules.find_place(place)
    if p is None:
        return "not found: ask the reporter for the victim's location (pin or address). Do not guess coordinates."
    return f"{p['name']}: lat {p['lat']}, lng {p['lng']} (approximate, simulated)"


@tool
def score_case(hazard: str, vulnerable_people: int, immobile_people: int, severity: str,
               threats: list[str], has_location: bool, has_phone: bool) -> str:
    """Score a case 0-100 with fixed rules. Use only facts stated in the message; never guess numbers.

    Args:
        hazard: "flood" or "earthquake".
        vulnerable_people: Number of elderly, young children, pregnant, disabled or bedridden people. 0 if none stated.
        immobile_people: How many of those cannot walk (bedridden, wheelchair). Part of vulnerable_people.
        severity: One severity key from hazard_questions, for example "chest" or "roof" for flood.
        threats: Threat keys from hazard_questions that the message states, for example ["rising"]. Empty if none.
        has_location: True if the victim's location is known.
        has_phone: True if a contact phone number is given.
    """
    try:
        result = rules.compute_score(hazard, vulnerable_people, immobile_people, severity, threats,
                                     STATE["waited_minutes"])
    except ValueError as e:
        return f"error: {e}"
    cred = rules.credibility_label(has_location, has_phone)
    STATE["case"] = {"hazard": hazard, "score": result["total"], "credibility": cred, "parts": result["parts"]}
    lines = [f"คะแนนความเร่งด่วน {result['total']}/100 · ความน่าเชื่อถือ: {cred} (ป้ายแยก ไม่บวกคะแนน)"]
    lines += [f"- {p['label']}: +{p['points']}/{p['cap']} ({p['detail']})" for p in result["parts"]]
    return "\n".join(lines)


@tool
def suggest_team(hazard: str, lat: float, lng: float) -> str:
    """Suggest the nearest available team with the equipment the hazard needs. This does NOT assign it.

    Args:
        hazard: "flood" or "earthquake".
        lat: Latitude of the victim (from find_location or the reporter's pin).
        lng: Longitude of the victim.
    """
    try:
        r = rules.rank_teams(hazard, lat, lng, teams=current_teams())
    except ValueError as e:
        return f"error: {e}"
    need = " + ".join(r["required"])
    rejected = [f"✗ {t['name']} ห่าง {t['distance_km']} กม. แต่{' และ'.join(t['reasons'])}" for t in r["rejected_closer"]]
    if r["chosen"] is None:
        STATE["suggestion"] = None
        return "\n".join([f"ไม่มีทีมที่ว่างและมี {need}"] + rejected)
    t = r["chosen"]
    STATE["suggestion"] = {"team_id": t["id"], "team_name": t["name"], "distance_km": t["distance_km"], "hazard": hazard}
    lines = [f"เสนอ {t['name']}: มี {need} ✓ · ห่าง {t['distance_km']} กม. ✓ · ว่าง ✓"] + rejected
    lines.append("รอหัวหน้าทีมยืนยันก่อนมอบหมาย")
    return "\n".join(lines)


# Not tools. The app calls these after the leader answers, so the agent can never assign by itself.
def pending_suggestion() -> dict | None:
    return STATE["suggestion"]


def _audit(action: str, entry: dict) -> None:
    try:
        log = json.loads(AUDIT_LOG.read_text(encoding="utf-8"))
    except FileNotFoundError:
        log = []
    log.append({"action": action, "at": datetime.now(timezone.utc).isoformat(timespec="seconds"), **entry})
    AUDIT_LOG.write_text(json.dumps(log, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def confirm_assignment(confirmed_by: str = "หัวหน้าทีม (เดโม)") -> str:
    s = STATE["suggestion"]
    if s is None:
        return "ไม่มีทีมที่รอยืนยัน"
    STATE["busy"].add(s["team_id"])
    _audit("assign", {**s, "case": STATE["case"], "confirmed_by": confirmed_by})
    STATE["suggestion"] = None
    return f"มอบหมาย {s['team_name']} แล้ว"


def cancel_suggestion(cancelled_by: str = "หัวหน้าทีม (เดโม)") -> str:
    s = STATE["suggestion"]
    if s is None:
        return "ไม่มีทีมที่รอยืนยัน"
    _audit("cancel", {**s, "case": STATE["case"], "cancelled_by": cancelled_by})
    STATE["suggestion"] = None
    return "ยกเลิกแล้ว ยังไม่ได้มอบหมายทีม"


TOOLS = [hazard_questions, find_location, score_case, suggest_team]
