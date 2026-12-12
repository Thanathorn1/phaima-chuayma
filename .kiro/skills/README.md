# Kiro skills for team 11 (pitch work)

Two third-party Agent Skills, copied as-is so everyone on the team gets the same version when they pull.
Kiro loads them automatically when a request matches their description, or type `/` in chat and pick one.
Open a new chat after pulling so Kiro picks them up.

| Skill | Use it for | Source (pinned) | License |
|---|---|---|---|
| `pptx/` | Checking our deck: `python scripts/office/validate.py pitch/out/phaima-pitch.pptx` (PowerPoint XML faults), `python scripts/slide_text.py …` (all slide text, for a spell or number check) | [anthropics/skills](https://github.com/anthropics/skills/tree/e4bb5d9/skills/pptx) @ `e4bb5d9` | `pptx/LICENSE.txt` (Anthropic) |
| `unslop/` | A design pass on the deck and the p3 team-lead screen in the clip, so they stop looking AI-made | [heydamir/unslop](https://github.com/heydamir/unslop/tree/620163e/skills/unslop) @ `620163e` | CC BY 4.0, by Damir Sokolovsky (`unslop/LICENSE`) |

Run the pptx scripts with uv, no install needed:
`uv run --no-project --python 3.12 --with defusedxml --with lxml --with python-pptx python .kiro/skills/pptx/scripts/office/validate.py pitch/out/phaima-pitch.pptx`

Rules that still win over any skill (see `.kiro/steering/pitch.md`):
- The deck is built by `pitch/deck/build_deck.cjs`. Change that source and run `npm run deck`; never hand-edit `pitch/out/`.
- Numbers on slides come from our code, tests or seed data only. A skill must not add statistics.
- Label simulated content as simulated.
- Kiro asks before running any script a skill mentions. `unslop/scripts/story.mjs` needs Playwright and ffmpeg; we do not need it.

Not installed, on purpose: GSAP (the deck uses PowerPoint animation and the clip has its own time-based easing),
ComfyUI (needs a GPU and large models), Impeccable (its launcher downloads a native binary from GitHub on first run; ask the
team before adding it).
