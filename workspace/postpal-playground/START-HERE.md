![PostPal logo](postpal-logo.svg)

# Meet PostPal

PostPal is the sample app for the whole workshop. It is made up: an AI helper inside a micro-blogging site, chosen to sit
outside the six hackathon themes. It is nobody's idea, so you can change it and break it freely.

![How PostPal works: ask, find, draft, then confirm or cancel](postpal-flow.svg)

## Who it is for

An author who writes short posts, often from a phone, in Thai or English.

## What it does

- **Find my posts.** Ask about a topic ("what did I write about running?") and see up to three of your own posts, newest first.
- **Draft a post.** Ask for a draft of a new post, at most 280 characters, in your own tone.
- **Confirm or cancel.** Nothing is published until you say yes. A confirmed post is saved, so the next search finds it.

## The rule that shapes everything

**The agent drafts, the author decides.** The agent has no publish tool. Publishing is plain code that runs only after the
author confirms, so no prompt can talk the agent into posting.

## How it fits together

```
Author --question--> Agent (Strands, Claude Haiku 4.5 on Amazon Bedrock)
                       |-- find_posts --> seed posts (data/posts.json)
                       '-- save_draft --> one draft, waiting
Author --Confirm--> save to data/published.json (plain code)    Author --Cancel--> nothing is published
```

## What you do with it in the workshop

Today PostPal runs in a terminal. During the workshop you give it a web page with Confirm and Cancel buttons, one step at a
time with Kiro: steering in P2, a spec in P4, Kiro builds the page in P5a, a hook runs the tests in P5b, and in P7 the page
talks to the real agent. Every trainer shows the same steps on the same project, so what you see on screen is what you do.

## Open it

1. In Kiro choose **File > Open Folder** and pick this folder (`postpal-playground`).
2. Open the **Kiro** icon in the left bar and find **MCP Servers**. After a minute `aws-mcp` and `strands-agents` should say
   **Connected**. `agentcore-docs` says **Disabled** until 21 Nov.
3. In a terminal inside this folder: `uv sync`, then `uv run pytest` (12 tests pass), then `cd starter` and `uv run check_bedrock.py`
   (prints READY once you are signed in to AWS).

The full step-by-step, with pictures, is on the bootcamp site: **Set up first**, tabs 4 and 5.

## What is in here

| Path | What it is |
|---|---|
| `.kiro/settings/mcp.json` | The three MCP servers Kiro connects to. Read it, then copy it into your own team folder. |
| `.kiro/steering/` | `aws.md` (how Kiro should work with AWS) and PostPal's `product.md`, `tech.md`, `structure.md`: an example of steering. |
| `.kiro/specs/post-helper/` | An example `requirements.md` written in EARS form. |
| `agent/`, `data/`, `tests/` | The finished PostPal agent: two tools, a confirm-before-publish rule, 12 tests. |
| `starter/` | The three files P7 uses: `agent.py` (one tool), `agent_team.py` (stretch) and `check_bedrock.py`. |
| `scripts/new_team_folder.py` | Makes your own team folder next to this one, with the MCP connection and starter files already in it. |

## Rules of the room

- Sign in with the link the organisers sent. Never create an access key or paste one anywhere.
- Seed data only. PostPal's posts are invented.
- This folder is for practice. Do not put your team's submission or your real idea in it.
