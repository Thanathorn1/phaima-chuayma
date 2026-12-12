---
inclusion: fileMatch
fileMatchPattern: "pitch/**"
---
# Pitch deck and demo clip (ภัยมา-ช่วยมา · team 11)

Everything for the 22 Nov pitch is generated from source in `pitch/`. Never hand-edit the outputs in `pitch/out/`; change the source and rebuild.

## The deck: `npm run deck` (inside `pitch/`)
- Source: `pitch/deck/build_deck.cjs` (pptxgenjs). One block per slide, in order; slide text, colours (`C`), the font (Tahoma: it has Thai on
  Windows and macOS PowerPoint) and the speaker notes (`s.addNotes`) live there. The notes are the 10-minute demo script with timings.
- `pitch/deck/animate.cjs` runs after it: slide transitions, and every shape whose `objectName` starts with `anim` fades/rises in by itself
  in the order it was added. Give new shapes `anim: true` (text) or use `card(...)`/`dot(...)` so they animate.
- Output: `pitch/out/phaima-pitch.pptx`. Slide 3 embeds `pitch/out/demo-clip.mp4` if it exists (run `npm run clip` first).
- Numbers on slides must come from our own code, tests or seed data (`data/requests.json`, `tests/`). No made-up statistics.
- Label anything simulated as simulated (the 3D clip says "ภาพจำลอง").

## The demo clip: `npm run clip` (inside `pitch/`)
- `pitch/animation/site/pp/shots-phaima.js`: the three shots. `p1` the flood in the home (water level, people, camera), `p2` the phone chat
  (the message text `MSG`, the agent's reply), `p3` the team-lead screen (classify_hazard / score_case / suggest_team / the confirm button).
- `pitch/animation/site/cues.json`: which shot plays when (`scenes[{ id, shot, start }]`, `duration` in seconds). `record.mjs` rewrites
  the scene modules from it on every run.
- `pitch/animation/record.mjs`: renders 1080×1920 at 30 fps into `pitch/out/demo-clip.mp4` (+ `demo-poster.png`). Quick part check:
  `node animation/record.mjs --from 7.4 --to 9 --out out/test.mp4`. Needs ffmpeg (`brew install ffmpeg`) and Chromium for
  playwright-core (`npx playwright install chromium`).
- Every frame is a pure function of its time: never keep state between frames (no counters, no Math.random in shots).
- Keep the people and the story made up. The p3 numbers should match what our real `score_case` / `suggest_team` return once they exist.

## The backup demo video (21 Nov, by 16:30)
This is a screen recording of the REAL deployed agent (macOS: Cmd+Shift+5), not the 3D clip. Save it as `pitch/out/backup-demo.mp4`.
