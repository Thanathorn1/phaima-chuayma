# Structure: ภัยมา-ช่วยมา (RescueLink)

```
my-team/
├── agent.py             # the Strands triage agent and its @tool functions; CLI loop
├── triage.py            # (planned) deterministic rules: hazard profiles, urgency score, team matching
├── check_bedrock.py     # Bedrock access test
├── pyproject.toml       # dependencies (strands-agents; pytest for tests)
├── tests/               # pytest, one test per acceptance criterion, no AWS calls
├── docs/
│   ├── submission.md    # our Quick submission (source of truth for the idea)
│   └── handoff.md       # where we stopped and the next step
└── .kiro/
    ├── settings/mcp.json
    ├── steering/        # aws.md, product.md, tech.md, structure.md
    ├── specs/case-triage/requirements.md
    └── hooks/
```

## Naming rules
- Python: snake_case for files, functions and variables; UPPER_CASE for constants such as `HAZARD_PROFILES`.
- Tools are verbs: `get_hazard_profile`, `score_case`, `find_possible_duplicates`, `suggest_team`.
- Case IDs look like `RL-0042`. Team IDs look like `T1`.
- Hazard keys are English lowercase: `flood`, `earthquake`, `wildfire`, `landslide`, `storm`.
- User-facing text is Thai. Code, comments and identifiers are English.

## Where things go
- A new hazard: one new entry in the hazard profile data, nothing else.
- A rule (scoring, matching, screening): a plain function outside the agent, with a test.
- Anything the LLM does (extracting fields, explaining a score): the agent's system prompt or a tool docstring.
