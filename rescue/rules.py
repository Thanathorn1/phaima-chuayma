"""Deterministic rules: urgency score, credibility label and team ranking.

Pure Python, no model calls and no Strands import, so every decision is reproducible and unit-tested.
All numbers come from data/hazard_profiles.json (demo defaults, editable there, never hard-coded here).
"""
import json
import math
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"


def load_json(name: str) -> dict:
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def load_config() -> dict:
    return load_json("hazard_profiles.json")


def load_teams() -> list[dict]:
    return load_json("teams.json")["teams"]


def load_places() -> list[dict]:
    return load_json("places.json")["places"]


def get_profile(hazard: str, config: dict | None = None) -> dict:
    config = config or load_config()
    profiles = config["profiles"]
    if hazard not in profiles:
        raise ValueError(f"unknown hazard '{hazard}'. Allowed: {', '.join(profiles)}")
    return profiles[hazard]


def compute_score(
    hazard: str,
    vulnerable_people: int,
    immobile_people: int,
    severity: str,
    threats: list[str],
    waited_minutes: int,
    config: dict | None = None,
) -> dict:
    """Additive urgency score 0-100 with a per-part breakdown. Raises ValueError on invalid input."""
    config = config or load_config()
    s = config["scoring"]
    profile = get_profile(hazard, config)

    if vulnerable_people < 0 or immobile_people < 0 or waited_minutes < 0:
        raise ValueError("counts and minutes must be 0 or more")
    if immobile_people > vulnerable_people:
        raise ValueError("immobile_people is part of vulnerable_people, so it cannot be larger")
    if severity not in profile["severity_levels"]:
        raise ValueError(f"unknown severity '{severity}' for {hazard}. Allowed: {', '.join(profile['severity_levels'])}")
    unknown = [t for t in threats if t not in profile["threats"]]
    if unknown:
        raise ValueError(f"unknown threats {unknown} for {hazard}. Allowed: {', '.join(profile['threats'])}")

    vuln_raw = vulnerable_people * s["vulnerable_per_person"] + immobile_people * s["immobile_extra_per_person"]
    vuln = min(vuln_raw, s["vulnerable_cap"])

    level = profile["severity_levels"][severity]
    sev = min(level["points"], s["severity_cap"])

    unique_threats = list(dict.fromkeys(threats))
    threat_raw = sum(profile["threats"][t]["points"] for t in unique_threats)
    threat = min(threat_raw, s["threat_cap"])

    wait = min(waited_minutes // s["wait_minutes_per_point"], s["wait_cap"])

    parts = [
        {"key": "vulnerable", "label": "กลุ่มเปราะบาง", "points": vuln, "cap": s["vulnerable_cap"],
         "detail": f"{vulnerable_people} คน, เดินไม่ได้/ติดเตียง {immobile_people} คน"},
        {"key": "severity", "label": "ความรุนแรงของภัย", "points": sev, "cap": s["severity_cap"],
         "detail": level["label"]},
        {"key": "threat", "label": "ความเสี่ยงเฉพาะหน้า", "points": threat, "cap": s["threat_cap"],
         "detail": ", ".join(profile["threats"][t]["label"] for t in unique_threats) or "ไม่มี"},
        {"key": "wait", "label": "เวลารอ", "points": wait, "cap": s["wait_cap"],
         "detail": f"รอ {waited_minutes} นาที (+1 ทุก {s['wait_minutes_per_point']} นาที)"},
    ]
    return {"hazard": hazard, "total": sum(p["points"] for p in parts), "parts": parts}


def credibility_label(has_location: bool, has_phone: bool) -> str:
    """Shown next to the score, never added to it."""
    if not has_location and not has_phone:
        return "ต้องตรวจสอบ"
    if has_location and has_phone:
        return "สูง"
    return "กลาง"


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = math.radians(lat2 - lat1), math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def rank_teams(hazard: str, lat: float, lng: float, teams: list[dict] | None = None,
               config: dict | None = None) -> dict:
    """Pick the nearest available team that has every capability the hazard needs.

    Returns the chosen team (or None), its distance, and every closer team with the reason it was rejected.
    """
    profile = get_profile(hazard, config)
    required = profile["required_capabilities"]
    teams = teams if teams is not None else load_teams()

    by_distance = sorted(
        ({**t, "distance_km": round(haversine_km(lat, lng, t["lat"], t["lng"]), 1)} for t in teams),
        key=lambda t: t["distance_km"],
    )
    rejected = []
    for team in by_distance:
        missing = [c for c in required if c not in team["capabilities"]]
        reasons = []
        if missing:
            reasons.append("ไม่มี " + ", ".join(missing))
        if team["status"] != "available":
            reasons.append("ไม่ว่าง")
        if not reasons:
            return {"required": required, "chosen": team, "rejected_closer": rejected}
        rejected.append({**team, "reasons": reasons})
    return {"required": required, "chosen": None, "rejected_closer": rejected}


def find_place(name: str, places: list[dict] | None = None) -> dict | None:
    q = name.strip().lower()
    if not q:
        return None
    for p in places if places is not None else load_places():
        names = [p["name"].lower(), *[a.lower() for a in p["aliases"]]]
        if any(q == n or n in q or (len(q) >= 3 and q in n) for n in names):
            return p
    return None
