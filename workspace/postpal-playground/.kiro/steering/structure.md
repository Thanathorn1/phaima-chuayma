# Structure — PostPal
> `.kiro/steering/structure.md`. The always-on "where things live / how we name them" context Kiro reads
> every session. It completes the steering triad with `product.md` and `tech.md`.
## Project root layout
```
postpal-playground/
├── agent/
│   ├── agent.py            # builds the Strands agent, the CLI loop (later: the AgentCore entrypoint)
│   ├── tools.py            # find_posts and save_draft (tools); publish and cancel (plain code)
│   └── prompts.py          # the system prompt, one string per behaviour
├── data/
│   ├── posts.json          # seed posts (made up)
│   └── published.json      # posts the author confirmed; created on the first publish, git-ignored
├── tests/
│   └── test_tools.py       # one test per acceptance criterion
├── .kiro/
│   ├── steering/
│   │   ├── product.md      # who / why
│   │   ├── tech.md         # what to build with
│   │   └── structure.md    # this file
│   └── specs/
│       └── post-helper/    # the ONE must-have feature built on 21 Nov
│           └── requirements.md
├── starter/                # the P7 starter: agent.py, agent_team.py, check_bedrock.py
├── scripts/
│   └── new_team_folder.py  # makes a team folder next to this one
├── pyproject.toml          # dependencies, run with uv
└── START-HERE.md
```
## Module boundaries
| Module | Owns | Must not |
|---|---|---|
| `agent/tools.py` | the two tools and the publish step, pure Python, no model calls | call Bedrock |
| `agent/agent.py` | the model, the prompt, wiring the tools | contain search or length logic |
| `data/` | seed posts | hold real personal data |
**Dependency rule:** `agent.py` imports `tools.py` and `prompts.py`; `tools.py` imports nothing from
`agent.py`. That keeps the tools testable without a model.
## Where the MVP slice lives
The 21 Nov build target from `product.md` lives across:
- **Spec:** `.kiro/specs/post-helper/requirements.md`.
- **Search and draft logic:** `agent/tools.py`.
- **Wiring and prompt:** `agent/agent.py`, `agent/prompts.py`.
- **Seed data:** `data/posts.json`.
Everything outside this slice (hashtags, tone memory, weekly summary, a real publishing API) is named in
steering but not built.
## Naming conventions
- **Python files and functions:** `snake_case`. Tools are verbs: `find_posts`, `save_draft`.
- **Specs:** one folder per feature under `.kiro/specs/`, kebab-case (`post-helper`), each with
  `requirements.md`, then `design.md` and `tasks.md`.
- **Tests:** `tests/test_<module>.py`, functions named `test_<behaviour>`.
- **IDs:** posts use `p1`, `p2`, and so on.
## Steering ↔ spec relationship
Steering is the always-on "who / why / with-what"; the spec is "what we build first, and how we know it
works". The one spec at `.kiro/specs/post-helper/` is the must-have slice a team should have in hand at the end of
the pre-bootcamp.
