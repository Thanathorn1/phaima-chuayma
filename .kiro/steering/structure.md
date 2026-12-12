# Structure — ภัยมา-ช่วยมา
> `.kiro/steering/structure.md`. Where things live and how we name them. Completes the steering triad with
> `product.md` and `tech.md`.

## Project root layout
```
phaima-chuayma/
├── rescue/
│   ├── agent.py            # builds the Strands agent, the CLI loop, rule-only mode (later: AgentCore entrypoint)
│   ├── tools.py            # the four @tool functions; confirm_assignment / cancel_suggestion (plain code)
│   ├── rules.py            # score, credibility, team ranking, place lookup: pure Python, no model calls
│   └── prompts.py          # the system prompt, one sentence per behaviour
├── data/
│   ├── hazard_profiles.json  # scoring caps + flood / earthquake profiles (demo defaults)
│   ├── teams.json            # simulated rescue teams around Chiang Mai
│   ├── places.json           # simulated gazetteer of Chiang Mai areas
│   └── audit_log.json        # confirms and cancels; created on first use, git-ignored
├── tests/
│   ├── test_rules.py       # scoring and ranking acceptance criteria
│   └── test_tools.py       # tools and confirm-before-assign
├── docs/
│   └── submission.md       # our Quick submission (source for steering)
├── .kiro/
│   ├── settings/mcp.json   # aws-mcp, strands-agents, agentcore-docs (from the playground)
│   ├── steering/           # product.md, tech.md, structure.md, aws.md
│   └── specs/
│       └── triage-suggest/ # the ONE must-have feature built on 21 Nov
│           └── requirements.md   # EARS criteria + the agent design (job, prompt, tools)
├── ai-context/             # team coordination notes (older 24h plan; see AGENTS.md "Current build target")
├── agent.py, check_bedrock.py  # organiser starter files, kept for the setup checks
├── AGENTS.md               # long-term product rules; always loaded by Kiro
└── pyproject.toml          # dependencies, run with uv
```

## Module boundaries
| Module | Owns | Must not |
|---|---|---|
| `rescue/rules.py` | every number and decision | import Strands or call Bedrock |
| `rescue/tools.py` | tool wrappers, Thai tool output, state, audit log | compute scores itself (call rules) |
| `rescue/agent.py` | the model, the prompt, the CLI, the kill switch | contain scoring or ranking logic |
| `data/` | seed data and profiles | hold real personal data |

**Dependency rule:** `agent.py` → `tools.py` → `rules.py`. Never the other way. That keeps the rules testable
without a model.

## Naming conventions
- **Python:** `snake_case`. Tools are verbs: `score_case`, `suggest_team`.
- **Profile keys:** lowercase English keys (`chest`, `rising`, `usar`), Thai text only in `label` fields.
- **Specs:** one folder per feature under `.kiro/specs/`, kebab-case, with `requirements.md`, then `design.md` and `tasks.md`.
- **Tests:** `tests/test_<module>.py`, functions named `test_r<req>_<n>_<behaviour>` to match the requirement number.
- **Team IDs:** `T1`, `T2`, … ; names end with "(จำลอง)" while the data is simulated.
