"""Numbers and examples for the pitch, taken from our own code on every build (nothing typed by hand).

Run from the repo root:  uv run --python 3.12 --with pytest --with boto3 python pitch/deck/facts.py
Prints one JSON line: pytest result (total and per test file), how many seed messages the rules label correctly, the real
classify output for the demo sentence and for the sentence shown in the 3D clip (Bedrock first, rules if Bedrock is
unreachable), and Film's rescue/rules.py result (score_case parts, suggest_team choice and rejected closer teams) for the
reference case of spec R2.1 / tests/test_rules.py.
Exits 1 if any test fails, so a deck can never say "all tests pass" when they do not.
"""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from phaima.classify import classify_text  # noqa: E402
from rescue import rules  # noqa: E402

DEMO = "ติดอยู่บนหลังคา น้ำท่วม มีเด็ก 2 คน"  # the demo scene in 00_PROJECT.md
CLIP = re.search(r"const MSG = '([^']*)'", (ROOT / "pitch/animation/site/pp/shots-phaima.js").read_text(encoding="utf-8")).group(1)
# spec R2.1 reference case (tests/test_r2_1_reference_case_scores_73), placed at ป่าแดด as in tests/test_rules.py (PA_DAET).
# These are the facts the agent should extract from the clip message; waited_minutes is set by the app, not the message (simulated).
REF = {"hazard": "flood", "vulnerable_people": 1, "immobile_people": 1, "severity": "chest", "threats": ["rising"],
       "waited_minutes": 40, "place": "ป่าแดด", "has_phone": False}
KEYS = ("hazard", "label_th", "method", "confidence", "urgency", "vulnerable", "people")


def run_tests() -> dict:
    """Run the whole suite offline once; count passed tests per file from the JUnit XML pytest writes."""
    import tempfile
    import xml.etree.ElementTree as ET
    with tempfile.TemporaryDirectory() as tmp:
        xml = Path(tmp) / "junit.xml"
        p = subprocess.run([sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider", f"--junitxml={xml}"], cwd=ROOT,
                           capture_output=True, text=True, env={**os.environ, "PHAIMA_OFFLINE": "1"})
        cases = ET.parse(xml).getroot().iter("testcase") if xml.exists() else []
        by_file, failed = {}, 0
        for c in cases:
            f = c.get("classname", "").split(".")[-1] + ".py"
            bad = any(ch.tag in ("failure", "error") for ch in c)
            failed += bad
            if not bad and not any(ch.tag == "skipped" for ch in c):
                by_file[f] = by_file.get(f, 0) + 1
    last = p.stdout.strip().splitlines()[-1] if p.stdout.strip() else ""
    return {"passed": sum(by_file.values()), "failed": failed, "by_file": by_file, "exit": p.returncode, "summary": last}


def reference_case() -> dict:
    place = rules.find_place(REF["place"])
    score = rules.compute_score(REF["hazard"], REF["vulnerable_people"], REF["immobile_people"], REF["severity"], REF["threats"],
                                REF["waited_minutes"])
    rank = rules.rank_teams(REF["hazard"], place["lat"], place["lng"])
    team = lambda t: {"name": t["name"], "distance_km": t["distance_km"], **({"reasons": t["reasons"]} if "reasons" in t else {})}
    return {"inputs": REF, "place": place["name"], "total": score["total"], "parts": score["parts"],
            "credibility": rules.credibility_label(True, REF["has_phone"]), "required": rank["required"],
            "chosen": team(rank["chosen"]) if rank["chosen"] else None, "rejected_closer": [team(t) for t in rank["rejected_closer"]]}


def main() -> int:
    tests = run_tests()
    seed = json.loads((ROOT / "data/requests.json").read_text(encoding="utf-8"))
    rules_ok = sum(classify_text(r["text"], use_bedrock=False)["hazard"] == r["expected_hazard"] for r in seed)
    out = {"tests": tests, "seed": {"total": len(seed), "rules_correct": rules_ok}, "case": reference_case()}
    for name, text in (("demo", DEMO), ("clip", CLIP)):
        d = classify_text(text)
        out[name] = {"text": text, **{k: d.get(k) for k in KEYS}}
    print(json.dumps(out, ensure_ascii=False))
    return 0 if tests["exit"] == 0 and tests["failed"] == 0 and tests["passed"] > 0 else 1


if __name__ == "__main__":
    sys.exit(main())
