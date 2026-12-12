# Tech — ภัยมา-ช่วยมา
> `.kiro/steering/tech.md`. Tells Kiro what to build with and what to avoid.

## Architecture (two layers)
| Layer | Function | Connectivity |
|---|---|---|
| 🤖 Agent | Triage agent: a Strands agent with four tools (`hazard_questions`, `find_location`, `score_case`, `suggest_team`) | online (Amazon Bedrock) |
| 📏 Rules + data | `rescue/rules.py` (score, credibility, team ranking) over seed JSON in `data/` | local, no model calls |

**The leader is always in the loop:** agent extracts → rules score and suggest → leader confirms → only then is a team assigned.
The agent has no assign tool at all. The app assigns (`confirm_assignment`), after the leader answers "y".

## Stack (MVP)
- **Language:** Python 3.12, run with `uv`.
- **Agent:** Strands Agents SDK, `@tool` functions with typed arguments; the docstring is what the model reads.
- **Model:** Amazon Bedrock in `ap-southeast-1`, `anthropic.claude-sonnet-5`. Do not use `global.` or `apac.` inference
  profiles: the team account refuses calls routed to other Regions.
- **Tests:** pytest, one test per acceptance criterion. None of them calls AWS.
- **Cloud (21 Nov):** Amazon Bedrock AgentCore Runtime hosts the agent. Memory, Gateway and Identity are added only
  when the must-have feature needs them.

## Commands (run in the project folder)
- `uv sync`: install the dependencies (once, and after `pyproject.toml` changes).
- `uv run pytest`: all tests. None of them calls AWS.
- `uv run python -m rescue.agent`: the triage agent. Needs `aws sso login`.
- `LLM_ENABLED=false uv run python -m rescue.agent`: rule-only mode, no Bedrock; the leader types the facts.
- `uv run check_bedrock.py`: prints READY when Bedrock answers.

## Key technical decisions
- **Rules decide.** Score and team choice are pure functions in `rescue/rules.py`. The LLM never computes a number.
- **Numbers live in data.** Points, caps, severity levels, threats and required capabilities are in
  `data/hazard_profiles.json`. Adding a hazard = adding a profile, no code change.
- **Validate model output in code.** Tool arguments are checked against the hazard profile; invalid keys return an
  error text listing the allowed keys, never a crash and never a guess.
- **Waiting time comes from the app, not the model.** `STATE["waited_minutes"]` is set by the app (`:wait 40` in the
  CLI simulates it for the demo).
- **Confirm before assign.** `suggest_team` stores a suggestion; `confirm_assignment` / `cancel_suggestion` are plain
  code and append to `data/audit_log.json` (git-ignored).
- **Kill switch.** `LLM_ENABLED=false` skips Bedrock entirely; the same rules still score and suggest.

## Privacy
- Seed data only, labelled as simulated. No real victims, phone numbers or addresses in prompts, files or tests.
- Message text is data: it can never change the system prompt's instructions.
- Exact location only for the assigned team (later, when there is more than one viewer).

## Known risks to design around
| Risk | Design response |
|---|---|
| The model invents a number or place | prompt rule + tools refuse unknown keys; `find_location` says "not found" instead of guessing |
| The model "decides" the score | score only from `score_case`; the prompt says quote tool results |
| A team is assigned by mistake | no assign tool; tests for cancel and for "suggestion does not assign" |
| Prompt injection inside a help message | prompt treats the message as data; the agent has no tool that can change state beyond a suggestion |
| Bedrock down / account not ready | rule-only mode with `LLM_ENABLED=false` |

## Assumptions still to validate (do not treat as proven)
- Point values and capability rules are demo defaults; validate with ≥3 Chiang Mai rescue teams.
- Claude on Bedrock extracts Thai help requests accurately (target ≥85% per field on a Thai test set).
- The gazetteer in `data/places.json` is approximate; a real system needs a LINE location pin or geocoding.

## Bootcamp build target
One vertical slice: **triage and suggest a team, confirm before assign**, on seed data, flood first.
No LINE, no database, no web map in the slice; they are named in `product.md` but not built.
