# PROJECT_CONTEXT.md
Summary docs live permanently in `C:\Users\Miles\Desktop\hackathon\phaima-chuayma\sumMD\`. Read this first each session; update it after each task.
## What it is
ภัยมา-ช่วยมา (RescueLink): Thai disaster-rescue coordination. Next.js dashboard (repo root) + NestJS API (`backend/`, Vercel `phaima-api`) + Supabase (project `ozgolnurzkgobhwvztrd`) + AWS microsite/AgentCore/Bedrock. Rule: LLM explains, rules decide, humans confirm.
## Current status (2 Dec 2026)
- Work happens in `hackathon/phaima-chuayma` (user's choice). Branch `feat/merge-nearby-cameras`, made from `release/submission` (`47d75118`). Not committed / pushed yet.
- The old untracked `.gitignore` of this folder was moved to `sumMD/old.gitignore.bak` (it only had `node_modules`).
- Applied on Supabase: per-centre RLS, cameras + merge evidence. NOT applied: `20261202000000_merge_details_distances.sql`.
- Backend tests 72/72 (`cd backend && npm test`), `tsc --noEmit` clean.
## Security fixes (2 Dec evening, pushed on feat/merge-nearby-cameras, NOT applied/deployed)
- Migration `20261202010000_centre_scope_all_roles.sql`: `_case_visible` = own centre / unit on case or dispatched / open backup call (non-dispatcher); members own team+centre; merge/reject/unmerge/clear_screening check centre; `recent_cases_by_reporter` (5/hour cap in API).
- API: `caseVisibleTo` + `mayReadReporter` + `redactCase` (no `track_token` ever, crew no phone/LINE uid); null centre = empty lists; XFF right-most IP; pepper/CORS fail closed in production; keyword urgency max 4.
- LINE webhook: dedupe `webhookEventId`, 30 events/min/user. AI: `<report>` wrapping + guard sentence. Proxy script: reserved concurrency 10. Login demo accounts removed. `/preview` now opt-in `NEXT_PUBLIC_PREVIEW_ON=1`.
- Tests: backend 75/75, line 131/131.
## Recent changes (2 Dec)
- Merge distances: 25 m = same spot (likely_same needs text / people+vulnerable / reporter to agree), 25-50 m = check, flood radius 100 -> 50 m, earthquake 30 m.
- Auto-merge only: same LINE/phone again, <= 25 m, not on_behalf, no floor conflict, newer case pending (`merge_auto`).
- After merge the main case = max people, union vulnerable, max urgency/score; own values in `cases.own_details`, restored on unmerge. `GET /api/cases/:id/merged`.
- Nearby cameras: `GET /api/cases/:id/nearby-cameras?radius_m=` (default 500, max 2000) + `/:cameraId/snapshot`. Access: case centre staff or a unit on the case (`backend/src/cameras/nearby.ts`).
- Contract: `backend/FRONTEND_GUIDE.md` section 8g.
## Architecture notes
- Backend uses the service role, so each endpoint scopes by the caller's centre itself (`member.command_center_id`).
- Test-loaded modules must have no runtime `.js` imports and no TS parameter properties.
- Secrets only in env: `DATA_ENC_KEYS`, `DATA_ENC_ACTIVE`, `JOIN_CODE_PEPPER`.
## Working rules (user)
- After every task, add a summary at the top of `sumMD/สรุปงาน.md`: what was done, status, and a "who must do what" table (roles: Film = lead/LINE/deploy/keys, Aum = backend/Supabase, Noon = frontend, Donnie = AI/pitch + helps frontend).
- EVERY task (code, review, deploy, plan): add an entry at the top of `sumMD/รายงาน.md` (date, what, result, files, open items + owner).
- Summaries for people are PLAIN TEXT (no markdown tables/headers/bold), one copy-paste block, short, no repetition, owner on every open item. Save in `sumMD/สรุปสั้น.md` (or a topic file) and show the same text in chat. Full rules: `sumMD/วิธีเขียนสรุป.md`.
- 2 Dec: ON HOLD. The team will move services to AWS. Do not apply, commit or deploy until the AWS plan is decided.
## Security review 2 Dec (read-only, `sumMD/SECURITY_REVIEW_2026-12-02.md`)
- Biggest gap: leaders/members of any centre read every centre's cases, contact, LINE uid, raw text, media, chat (RLS `_center_visible` + `assertCaseVisible` only check dispatchers); `select('*')` leaks `track_token`; merge/unmerge do not check centre; null centre = sees all.
- Missing: shared rate limit, AI spend cap (Lambda URL auth NONE), LINE spam/replay limits, enforced CSP, WAF.
- Full ordered to-do with owners: top of `sumMD/สรุปงาน.md`.
## Next steps / known issues
1. Apply migration `20261202000000` on Supabase (not tested against a real DB yet), commit + push the branch.
2. Dashboard: nearby-camera panel in case detail, "รวม N รายงาน" + merged list, verdict/evidence badges (8f, 8g).
3. Film: env vars on `phaima-api`, deploy API + dashboard, `npm run make-super-admin`, rotate demo passwords.
4. Phase 2: encrypt case fields, KMS, shared rate limiter, enforce CSP.
