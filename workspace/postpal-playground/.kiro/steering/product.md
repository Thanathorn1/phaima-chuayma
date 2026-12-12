# Product — PostPal
> Worked example for the AI for All Thailand bootcamp. PostPal is a made-up sample, chosen on purpose to sit
> outside the six hackathon themes. It is not a participant submission. This is `.kiro/steering/product.md`:
> the always-on "who / why" context Kiro reads every session.
## Vision
PostPal is an AI helper inside a micro-blogging site. An author can ask about their own past posts
("what did I write about running?") and get a draft for a new post. Nothing is posted until the author
says yes.
Design principle: **"The author decides, PostPal drafts."**
## Why now
Short posts pile up quickly, and authors forget what they have already said. Drafting tools that publish
by themselves cost trust. (Made-up background for training; there are no real users behind it.)
## Target users
- **Primary: the author.** Writes short posts, often from a phone, in Thai or English.
- **Secondary: readers.** They never see a draft, only what the author confirms.
## Problem
1. **Lost posts** — authors cannot find what they posted last month.
2. **Blank page** — starting a new post takes longer than writing it.
3. **Trust** — a helper that invents posts or publishes without asking is worse than no helper.
## Core capabilities (MVP)
- Find posts: the author asks about a topic, PostPal searches their posts and answers from what it finds.
- Draft a post: PostPal writes a draft of at most 280 characters in the author's tone.
- Confirm before publish: the draft is shown and only goes out when the author confirms.
## Locked parameters (non-negotiable constraints)
These are decisions for the sample. Treat them as hard constraints in every spec:
| Parameter | Decision |
|---|---|
| Post length | at most 280 characters |
| Language | Thai and English; answer in the language of the question |
| Publishing | never without an explicit confirmation from the author |
| Truthfulness | only quote posts the search tool returned; never invent one |
| Sign-in | only the signed-in author sees their own posts |
| Data | seed data only; no real people, no real personal data |
| Platform | a Python agent on Amazon Bedrock; moves to AgentCore on 21 Nov |
## MVP scope (MoSCoW)
- **Must have** (P0 in a Quick submission): find posts by topic; draft a post of at most 280 characters; confirm or cancel
  before publishing; say so honestly when no post matches.
- **Should have, later** (P1): hashtag suggestions; remember the author's tone between sessions.
- **Could have, later** (P2): weekly summary of what the author posted.
- **Out of scope:** a real publishing API, analytics, moderation, images.
## Success criteria (measurable, so they become acceptance criteria)
- Every draft is **280 characters or fewer** (100%).
- **Zero** invented posts in a test set of 20 questions.
- **Zero** posts published without a confirmation.
- An answer arrives in **under 5 seconds**.
## Bootcamp note
For the 21 Nov build, scope to **one must-have feature**: find and draft with confirm-before-publish. The spec in
`.kiro/specs/post-helper/` is that slice.
