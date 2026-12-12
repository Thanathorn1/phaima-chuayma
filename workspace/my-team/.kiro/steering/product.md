# Product: ภัยมา-ช่วยมา (RescueLink)

## Vision
An AI coordination layer for disaster rescue in Thailand. It takes help requests from any channel (LINE, web, SMS,
phone) and any hazard (flood, earthquake, wildfire, landslide, storm), turns them into one queue, flags possible
duplicates, scores urgency with a reason anyone can check, and suggests the rescue team that has the right equipment.
It adds to the 1784/1669 hotlines and rescue foundations; it does not replace them.

Tagline: "ภัยอะไรก็แจ้งได้ ช่องทางไหนก็ถึง"

## Design principle (applies to every feature)
**"LLM อธิบาย, กฎตัดสิน, คนยืนยัน"**: the LLM extracts and explains, deterministic rules decide, a human confirms.
- Scoring and team assignment are deterministic code. The system must work fully with the LLM switched off.
- Any action that removes a case from the queue (merging duplicates, closing a fake case) needs a human to confirm.
  A wrong merge is more dangerous than no merge.
- Credibility is shown as a label (สูง / กลาง / ต้องตรวจสอบ). It is never added to the urgency score.

## Target users
- **Reporters:** people in danger, relatives reporting for someone else, volunteers forwarding posts. Often panicked,
  on a phone, writing free Thai text with no location.
- **Rescue teams:** foundations and volunteer teams. They work in LINE.
- **Command centre:** local government (อปท.) and incident command. They need a map, the queue and a SITREP.

## Problems we solve
Unstructured requests that sink in chat feeds; the reporter is often not the person trapped (wrong location);
the same case posted 3–4 times; first-come-first-served instead of urgency; teams with the right equipment never
see the case; managers get slow, manual reports.

## Locked parameters
| Parameter | Value |
|---|---|
| Pillar | 6. Resilient Communities |
| Hazards in the MVP | Flood (full) + earthquake (to show switching hazards) |
| Must channels | LINE Bot (reporter), LINE for rescue teams, Web Command Center, Web Intake |
| Pilot area | Chiang Mai |
| Language | Thai first (English and Burmese are roadmap) |
| Urgency score | 0–100, additive rules: vulnerable people ≤35, hazard severity ≤25, immediate life risk ≤20, wait time ≤20 |
| Vulnerable people | +15 per person, +10 more if bedridden or cannot walk, capped at 35 |
| Wait time | +1 per 3 minutes, capped at 20 |
| Data | Seed or simulated data only in the prototype. No real personal data. Say clearly what is simulated. |

## Must-have scope (from the submission, M1–M12)
LINE Bot intake, Web intake, AI Layer 0–1 (hazard detection + extraction), Layer 2 (dedup suggestion + screening),
Layer 3 (urgency scoring), Layer 4 (team assignment), Command Center + map, LLM fallback, RBAC + audit log,
60-case demo simulator, LINE for rescue teams, Hazard Profile engine.

**Bootcamp must-have feature (21 Nov build):** case triage. See `.kiro/specs/case-triage/requirements.md`.

## Out of scope for the hackathon
3D maps, Bluetooth mesh, DDPM integration, production SMS/voice/Cell Broadcast, hazard-aware routing,
multi-language.
