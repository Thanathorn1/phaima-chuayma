# Handoff: ภัยมา-ช่วยมา (RescueLink), 15 Nov 2026

**Building:** case triage, our one must-have for the 21 Nov build: a Thai help message in, a case card out
(hazard, fields, urgency 0–100 with every point explained, credibility label, suggested team with the reason).

**Decisions today**
- Must-have feature = case triage (M3 + M5 + the matching part of M6). Spec: `.kiro/specs/case-triage/requirements.md`.
- "LLM อธิบาย, กฎตัดสิน, คนยืนยัน": the agent extracts and explains; `triage.py` scores and matches; a human assigns.
- Bootcamp stack: Python 3.12 + uv, Strands, Bedrock `anthropic.claude-sonnet-5` in ap-southeast-1 (not Gemini/Groq).
- Hazards: flood (full) and earthquake. Seed teams T1–T5 and five Chiang Mai districts, all made up.

**Files that matter**
- `.kiro/steering/product.md`, `tech.md`, `structure.md`, `aws.md`
- `triage.py` (rules), `agent.py` (agent + rule-only mode), `tests/test_triage.py` (12 tests)
- `.kiro/hooks/test-on-save.json` runs `uv run pytest -q` on every `.py` save

**State:** `uv run pytest -q` passes 12/12. `uv run agent.py` scores the sample message 73/100 and suggests ทีม 3.

**Next step:** on 21 Nov, move `agent.py` to AgentCore Runtime (B2 workshop), then add structured output for
the extracted fields (requirement 1.2).
