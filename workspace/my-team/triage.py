"""RescueLink triage rules. Plain Python, no model calls ("กฎตัดสิน").

Spec: .kiro/specs/case-triage/requirements.md (Requirements 2 and 3).
Seed data only. Teams, areas and distances are made up for the demo.
Hazard Profile values are demo defaults from docs/submission.md, not yet confirmed by rescue teams.
"""
import math

# ---------- Hazard Profiles: one entry per hazard, no code change to add one ----------
HAZARD_PROFILES = {
    "flood": {
        "name_th": "น้ำท่วม",
        "questions": ["ระดับน้ำ", "น้ำกำลังขึ้นไหม", "อยู่ชั้นไหน"],
        "severity": {"none": 0, "ankle": 5, "knee": 10, "waist": 15, "1m": 15, "chest": 20, "neck": 25, "roof": 25},
        "severity_th": {"ankle": "น้ำระดับข้อเท้า", "knee": "น้ำระดับเข่า", "waist": "น้ำระดับเอว", "1m": "น้ำสูง 1 เมตร",
                        "chest": "น้ำระดับอก", "neck": "น้ำระดับคอ", "roof": "น้ำถึงหลังคา"},
        "life_risks": {"water_rising": 15, "injured": 10, "no_medicine_or_oxygen": 10, "electrical_hazard": 10},
        "required_equipment": "boat",
        "duplicate_rule": {"radius_m": 100, "window_h": 2},
    },
    "earthquake": {
        "name_th": "แผ่นดินไหว / ตึกถล่ม",
        "questions": ["ติดใต้ซากไหม", "ได้ยินเสียงตอบไหม", "ชั้น/ตำแหน่งในอาคาร"],
        "severity": {"none": 0, "building_unsafe": 15, "trapped": 25},
        "severity_th": {"building_unsafe": "อาคารเสี่ยงถล่มซ้ำ", "trapped": "ติดใต้ซาก"},
        "life_risks": {"injured": 10, "voice_heard": 10, "no_medicine_or_oxygen": 10},
        "required_equipment": "usar",
        "duplicate_rule": {"radius_m": 30, "window_h": 6},
    },
}

LIFE_RISK_TH = {"water_rising": "น้ำกำลังขึ้น", "injured": "มีผู้บาดเจ็บ", "no_medicine_or_oxygen": "ขาดยา/ออกซิเจน",
                "electrical_hazard": "อันตรายจากไฟฟ้า", "voice_heard": "ยังได้ยินเสียงตอบ"}
EQUIPMENT_TH = {"boat": "เรือ", "usar": "ทีมค้นหา USAR", "stretcher": "เปล", "4x4": "รถขับเคลื่อน 4 ล้อ"}

# ---------- Seed data: areas (lat, lng) and teams ----------
AREAS = {
    "อ.เมือง": (18.7883, 98.9853),
    "อ.แม่ริม": (18.9136, 98.9443),
    "อ.สารภี": (18.7097, 99.0386),
    "อ.หางดง": (18.6878, 98.9205),
    "อ.สันทราย": (18.8494, 99.0410),
}
TEAMS = [
    {"id": "T1", "name": "ทีม 1 มูลนิธิสว่างเมือง", "pos": (18.7950, 98.9900), "equipment": ["stretcher"], "available": True},
    {"id": "T2", "name": "ทีม 2 อาสาแม่ริม", "pos": (18.9100, 98.9500), "equipment": ["boat", "stretcher"], "available": False},
    {"id": "T3", "name": "ทีม 3 กู้ภัยสารภี", "pos": (18.7700, 99.0050), "equipment": ["boat", "stretcher"], "available": True},
    {"id": "T4", "name": "ทีม 4 USAR เชียงใหม่", "pos": (18.8100, 98.9700), "equipment": ["usar", "stretcher"], "available": True},
    {"id": "T5", "name": "ทีม 5 อาสาสันทราย", "pos": (18.8500, 99.0400), "equipment": ["4x4", "boat"], "available": True},
]


def _km(a: tuple[float, float], b: tuple[float, float]) -> float:
    """Straight-line distance in km (haversine). The MVP has no road routing (W7)."""
    lat1, lng1, lat2, lng2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


def score_case(hazard: str, vulnerable: int = 0, bedridden: int = 0, severity: str = "none",
               life_risks: list[str] | None = None, wait_minutes: int = 0,
               has_location: bool = False, has_contact: bool = False, confirmations: int = 0,
               trapped_people: int = 0) -> dict:
    """Urgency 0-100 by the submission's additive formula. Credibility is a separate label, never added."""
    profile = HAZARD_PROFILES.get(hazard)
    if profile is None:
        raise ValueError(f"Unknown hazard: {hazard}. Known: {', '.join(HAZARD_PROFILES)}")
    vulnerable, bedridden, wait_minutes = max(0, int(vulnerable)), max(0, int(bedridden)), max(0, int(wait_minutes))
    trapped_people = max(0, int(trapped_people))
    bedridden = min(bedridden, vulnerable)
    parts = []

    v = min(35, 15 * vulnerable + 10 * bedridden)
    if v:
        label = f"กลุ่มเปราะบาง {vulnerable} คน" + (f" (ติดเตียง/เดินไม่ได้ {bedridden} คน)" if bedridden else "")
        parts.append({"part": "vulnerable", "label": label, "points": v})

    s = min(25, profile["severity"].get(severity, 0))
    if s:
        parts.append({"part": "severity", "label": profile["severity_th"].get(severity, severity), "points": s})

    risks = [r for r in dict.fromkeys(life_risks or []) if r in profile["life_risks"]]
    r_total = min(20, sum(profile["life_risks"][r] for r in risks))
    if r_total:
        parts.append({"part": "life_risk", "label": " + ".join(LIFE_RISK_TH.get(r, r) for r in risks), "points": r_total})

    # People who cannot get out by themselves (under debris, cut off in a building). +15 each, max 30.
    t = min(30, 15 * trapped_people)
    if t:
        parts.append({"part": "trapped", "label": f"ติดอยู่ออกเองไม่ได้ {trapped_people} คน", "points": t})
    w = min(20, wait_minutes // 3)
    if w:
        parts.append({"part": "wait", "label": f"รอมาแล้ว {wait_minutes} นาที", "points": w})

    if not has_location and not has_contact:
        credibility = "ต้องตรวจสอบ"
    elif confirmations >= 2 and has_location:
        credibility = "สูง"
    else:
        credibility = "กลาง"

    total = min(100, v + s + r_total + t + w)
    return {"hazard": hazard, "total": total, "parts": parts, "credibility": credibility,
            "explanation": ", ".join(f'{p["label"]} (+{p["points"]})' for p in parts) + f" = {total}/100"}


def suggest_team(hazard: str, area: str) -> dict:
    """Nearest available team that has the equipment the hazard needs. A suggestion; a human assigns."""
    profile = HAZARD_PROFILES.get(hazard)
    if profile is None:
        raise ValueError(f"Unknown hazard: {hazard}")
    need = profile["required_equipment"]
    key = next((k for k in AREAS if k in area or k.replace("อ.", "") in area), None)
    if key is None:
        return {"team": None, "reason": f"ไม่ทราบพื้นที่ '{area}' ต้องขอตำแหน่งเพิ่มก่อนจับคู่ทีม",
                "required": need, "skipped": []}
    here = AREAS[key]
    ranked = sorted(TEAMS, key=lambda t: _km(here, t["pos"]))
    chosen, skipped = None, []
    for t in ranked:
        d = round(_km(here, t["pos"]), 1)
        if need not in t["equipment"]:
            skipped.append(f'{t["name"]} ห่าง {d} กม. แต่ไม่มี{EQUIPMENT_TH[need]}')
        elif not t["available"]:
            skipped.append(f'{t["name"]} ห่าง {d} กม. มี{EQUIPMENT_TH[need]} แต่ไม่ว่าง')
        else:
            chosen = {"id": t["id"], "name": t["name"], "distance_km": d}
            break
    if chosen is None:
        return {"team": None, "reason": f"ไม่มีทีมว่างที่มี{EQUIPMENT_TH[need]}", "required": need, "skipped": skipped}
    # plain text, no emoji (ai-context/FLOW.md: no emoji in UI / LINE text)
    reason = f'{chosen["name"]}: มี{EQUIPMENT_TH[need]} · ห่าง {chosen["distance_km"]} กม. · ว่าง'
    if skipped:
        reason += " — ข้าม: " + "; ".join(skipped)
    return {"team": chosen, "reason": reason, "required": need, "skipped": skipped, "area": key}
