# Tech: ภัยมา-ช่วยมา (RescueLink)

## Bootcamp build target (what we build on 21 Nov)
- Language: Python 3.12, managed with uv.
- Agent: Strands Agents SDK, `@tool` functions, one Agent per request.
- Model: Amazon Bedrock in ap-southeast-1, `anthropic.claude-sonnet-5`. Never `global.` or `apac.` model IDs.
- Deploy (21 Nov): Amazon Bedrock AgentCore with the AgentCore CLI pinned at 0.30.0.
- Tests: pytest, one test per acceptance criterion. Tests never call AWS.
- (assumption) The submission's stack (Supabase, Gemini/Groq, Render, Next.js, Vercel) is the long-term plan.
  For the bootcamp the LLM is Bedrock Claude and data is seed data in Python or JSON files.

## Commands (run in the project folder)
- `uv sync`: install the dependencies from pyproject.toml.
- `uv run pytest -q`: run the tests.
- `uv run agent.py`: chat with the triage agent in the terminal.
- `uv run check_bedrock.py`: check that Bedrock answers (prints READY).
- `aws sso login`: renew the AWS sign-in when it expires.

## Key technical decisions
- **Rules decide, the LLM explains.** Urgency scoring and team matching are plain Python functions with no model call.
  The agent calls them as tools and explains the result in Thai. If Bedrock fails, the rules still run (rule-only mode).
- **Hazard Profile as data.** Each hazard is one JSON/dict entry: extra questions, severity levels, required equipment,
  duplicate radius and time window. Adding a hazard must not change the core code.
- **No automatic merge.** Dedup returns suggestions only; merging is a human action outside the agent.
- **Tool output is the source of truth.** The agent quotes scores, teams and duplicates only from tool results.
- **Prompt-injection safety.** Message text from reporters is data, never instructions. Extracted fields are
  validated against a schema in code before use.
- **Privacy.** Exact location is shown only to the assigned team. Seed data only; never real names or phone numbers.

## Risks and assumptions
- Thai extraction accuracy is unproven (target SC4 ≥ 85% per field). (assumption)
- Hazard Profile defaults are not yet confirmed by rescue teams. (assumption)
- Budget: stay under US$30 a day in the team AWS account; delete what we do not need.
