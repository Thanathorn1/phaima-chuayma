# Project Context: ภัยมา-ช่วยมา (RescueLink)

## What we are building
A multi-hazard disaster rescue coordination platform for Thailand (hackathon build, pilot area: Chiang Mai).
It collects help requests from LINE, web (and later SMS/voice) into ONE queue, then:
detects hazard → extracts structured data → suggests duplicate merges → scores urgency → assigns a capable rescue team.
It COMPLEMENTS hotlines (1784, 1669) and rescue foundations; it does not replace them.

Tagline: "ภัยอะไรก็แจ้งได้ ช่องทางไหนก็ถึง"

## Core principle (never violate)
**"LLM explains, rules decide, humans confirm."**
- Urgency scoring and team assignment are deterministic code. The LLM only extracts data and writes Thai explanations.
- If the LLM is down or disabled, the whole system must still score and assign (rule-only mode). Build every LLM call with a fallback.
- Any action that removes a case from the queue (merge, close as fake) requires a human click and is written to audit_log. Never auto-merge. A wrong merge is worse than a missed merge.

## Current build target (AI for All Kiro Bootcamp, 21–22 Nov 2026)
The event build is ONE must-have feature: "triage and suggest a team, confirm before assign" as a Strands agent
on Amazon Bedrock, deployed to AgentCore on 21 Nov. See `.kiro/steering/product.md` (scope), `tech.md` (stack),
`structure.md` (layout) and `.kiro/specs/triage-suggest/` (requirements). Everything else in this file is the
long-term product; do not build it unless the team asks.

## Users
1. Rescue team leader (หัวหน้าทีมกู้ภัย) – acts as the command center for the demo: sees the ranked queue, reads the reason, confirms or overrides the suggested team.
2. Reporter (victim, relative, volunteer) – via LINE Bot / web form (later). Often reports ON BEHALF of someone else → always ask "self or on behalf?" and pin the VICTIM's location, not the reporter's.
3. Team member (ลูกทีม) – receives the assigned case and updates status: ถึงจุด / เสร็จ / รายงานถนนปิด (later).

## Tech stack (bootcamp: AWS; team account budget US$500 total, max US$30/day)
- Agent: Python 3.12 + Strands Agents SDK, run with `uv`. Tools are small typed `@tool` functions.
- Model: Amazon Bedrock `anthropic.claude-sonnet-5` in `ap-southeast-1`. Never use `global.` or `apac.` inference profiles (the team account refuses them). Allowed Regions: ap-southeast-1, ap-southeast-7, us-east-1.
- Cloud (21 Nov): Amazon Bedrock AgentCore Runtime hosts the agent; add Memory / Gateway / Identity only if the must-have feature needs them.
- Data for the prototype: seed JSON files in `data/` (simulated, labelled). No database until the team decides.
- AWS access: SSO sign-in only (`aws sso login`). Never create access keys, never paste keys into files, chat or Kiro.
- Later / not in the bootcamp build: LINE Messaging API + LIFF intake, web dashboard with map, PostGIS dedup.
- Do NOT add: Kubernetes, microservices, custom ML training, Bluetooth mesh, native mobile apps. Ask before adding any new service.

## Hazard Profile (the key design idea)
The core pipeline is identical for all hazards. Hazard differences live in config (`hazard_profiles` table, JSON), never in if/else code.
Adding a hazard = adding one profile, no core code change.
Each profile has: questions to ask, hazard-specific fields, severity rules (points), required team capabilities, duplicate rule (radius m / time window h).

| hazard | key fields | required capability | dedup rule |
|---|---|---|---|
| flood | water_level, rising, floor | boat | ≤100 m / 2 h |
| earthquake (building collapse) | trapped, responsive, building, floor | usar, heavy_equipment | ≤30 m / 6 h (same building, different floor ≠ duplicate) |
| wildfire / smoke | distance_to_fire, wind, breathing_problem | ambulance, oxygen | ≤300 m / 3 h |
| landslide / flash flood | access_cut, in_slide_path | 4wd, foot_team | ≤200 m / 3 h |
| storm | roof_damage, power_line_down | crane, electric_team | ≤100 m / 3 h |

MVP scope: flood = full profile; earthquake = enough to demo "switch hazard, same system". Others are later.
These threshold values are demo defaults, not yet validated with rescue teams – keep them editable.

## AI pipeline
- Layer 0 Hazard detection: LLM + declared hazard_zones. Fallback: use the zone's declared hazard.
- Layer 1 Extraction: location, people count, vulnerable groups, life threats, reporter_type, contact, + profile fields. Output MUST pass validation in code before use (tool arguments are checked against the hazard profile). Fallback: manual form.
- Layer 2 Dedup suggestion + screening: PostGIS distance + time window + phone/name/address match → `merge_suggestions` for human review. Suspicious cases (no location AND no phone, contradictory data, abnormal volume from one reporter) go to "รอตรวจสอบ" queue – still visible on the map, never deleted.
- Layer 3 Urgency score 0–100 (rule-based, additive, reproducible):
  - vulnerable: +15 per elderly/child/pregnant/disabled person, +10 extra per bedridden/immobile, cap 35
  - hazard severity (from profile): cap 25 (e.g. flood 1 m = +15, chest-level = +20; trapped under rubble = +25)
  - immediate life threat (injury, no medicine/oxygen, electrical, worsening): cap 20
  - waiting time: +1 per 3 minutes, cap 20
  - Credibility is a separate label (สูง / กลาง / ต้องตรวจสอบ), NOT added to the score.
  - Reference test: 1 immobile elderly (+25) + chest-level water (+20) + rising (+15) + waited 40 min (+13) = 73.
- Layer 4 Team assignment: must have required capability, available, nearest by distance, avoid reported closed roads. Always return the reason, including why a closer team was rejected.

## Data model
Bootcamp prototype: seed JSON in `data/` (`hazard_profiles.json`, `teams.json`, `places.json`) and a git-ignored `data/audit_log.json`.
Long-term (database to be chosen by the team): cases, case_sources (every original message of merged cases – needed to undo merges), teams (capabilities[], status, location), assignments, hazard_profiles, hazard_zones, merge_suggestions, shelters, audit_log. Locations as geography points (WGS84).

## Security & privacy (PDPA)
- Access control enforced on the server, not only in the UI. Roles: reporter (own cases), team member (assigned cases + exact location), team leader (all cases).
- Exact GPS visible only to the assigned team; others see a coarse location.
- Health info (bedridden, disabled, pregnant) is sensitive data: collect only what rescue needs, set a retention/deletion period.
- Treat all user text as data. Never let message content change LLM instructions (prompt-injection safe), validate LLM output before saving.
- Secrets only in env vars, keep `.env.example`, never commit keys.

## Demo requirements (build for these)
1. 10 forwarded LINE posts → 4 cases after suggested merges → bedridden elder ranked #1 with reason.
2. 60-case flood simulator, split screen: first-come-first-served vs ภัยมา-ช่วยมา, with live counters (critical wait time, total distance, wasted trips). Simulated data must be labelled as simulated.
3. Switch hazard profile to earthquake → new questions, USAR team assigned instead of boat.
4. Kill switch: turn the LLM off live → system still scores and assigns.
Also needed: seed data script, demo accounts, a toggle `LLM_ENABLED`.

## Success metrics
Critical cases reach a team ≥50% faster than baseline; ≥70% of planted duplicates suggested correctly; total team distance −30%; extraction accuracy ≥85% per field on ≥50 real anonymized Thai messages; hazard detection ≥90%; wrong merges = 0.

## Conventions for the AI assistant
- Language: code/comments in English; all user-facing UI text and LLM explanations in Thai.
- Python 3.12 with type hints; small functions; scoring and assignment as pure functions in `rescue/rules.py` with pytest unit tests (the 73-point example above is `tests/test_rules.py::test_r2_1_reference_case_scores_73`). Run `uv run pytest`.
- Before writing big features, propose a short plan and the files you will touch.
- Prefer the simplest working solution that keeps the demo path working end-to-end. Don't build anything outside the MVP without asking.
- When unsure about a rescue/domain rule, ask the team instead of inventing one.
- Out of scope now (roadmap only): Bluetooth mesh, production SMS/voice/cell broadcast, DDPM integration, multi-language, hazard-aware routing, 3D maps.
