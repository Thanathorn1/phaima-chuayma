# Tech — PostPal
> `.kiro/steering/tech.md`. Tells Kiro what to build with and what to avoid.
## Architecture (two layers)
| Layer | Function | Connectivity |
|---|---|---|
| 🤖 Agent | PostPal: a Strands agent with two tools (`find_posts`, `save_draft`) | online (Amazon Bedrock) |
| 🗄 Data | Seed posts in `data/posts.json` | local file; a real store is named, not built |
**The author is always in the loop:** agent drafts → author confirms → only then is a post published.
The agent has no publish tool at all. The app publishes, after the author confirms.
## Stack (MVP)
- **Language:** Python 3.12, run with `uv`.
- **Agent:** Strands Agents SDK, `@tool` functions, one `Agent` per request.
- **Model:** Amazon Bedrock in ap-southeast-1, `anthropic.claude-sonnet-5` (runs in Singapore itself). Do not use `global.` or `apac.` inference profiles: the team account refuses calls routed to other Regions.
- **Tests:** pytest, one test per acceptance criterion.
- **Cloud (21 Nov):** Amazon Bedrock AgentCore. Runtime hosts the agent; Memory, Gateway and Identity are
  added only when the feature needs them.
## Commands (run in the project folder)
- `uv sync`: install the dependencies (once, and after `pyproject.toml` changes).
- `uv run pytest`: the 12 tests. None of them calls AWS.
- `uv run python -m agent.agent`: chat with PostPal. Needs your AWS sign-in (`aws sso login`).
- `cd starter && uv run check_bedrock.py`: prints READY when Bedrock answers.
## Key technical decisions
- **Confirm before publish.** `save_draft` stores a draft and never posts. Publishing is plain code in the
  app, run only when the author answers "y". A prompt cannot talk the agent into publishing, because it has
  no tool for it.
- **Tool output is the source of truth.** The system prompt says to quote only what `find_posts` returned.
- **Seed data only.** No real names, no real posts.
- **Published posts stay local.** Confirm saves the draft to `data/published.json` (git-ignored, created on the first
  publish) and `find_posts` reads it with the seed posts. Delete the file to start again. There is no real publishing API.
- **Small tools, typed arguments.** The docstring is what the model reads, so keep it exact.
## Privacy
- Posts are the author's own content. Even so, prototypes use seed data only, and `global.*` Bedrock
  profiles may process prompts outside APAC. Never send real personal data.
## Known risks to design around
| Risk | Design response |
|---|---|
| The model invents a post | quote-only rule in the prompt, a test with a topic that has no match |
| A draft goes out by mistake | the agent has no publish tool; a test for cancel and a test for no confirmation |
| Draft longer than the limit | check length in code, not in the prompt |
| Reply in the wrong language | prompt rule plus one Thai and one English test |
## Assumptions still to validate (do not treat as proven)
- Haiku 4.5 writes natural Thai drafts at 280 characters (test with a native speaker).
- Five seed posts are enough to show the search; real feeds are larger.
## Bootcamp build target
One vertical slice: **find posts, draft, confirm before publish**, on seed data. No real publishing, no
real auth; stub both.
