# PROJECT_CONTEXT.md (memory for AI sessions, no secrets)

Read this first each session, update it after each task. Product rules are in `AGENTS.md`.

## What it is
ภัยมา-ช่วยมา (RescueLink): Thai disaster-rescue coordination. Next.js dashboard (repo root) + NestJS API (`backend/`, Vercel `phaima-api`) + Supabase (project `ozgolnurzkgobhwvztrd`) + AWS microsite/AgentCore/Bedrock. Rule: LLM explains, rules decide, humans confirm.

## Current status (30 Nov 2026)
- Branch `release/submission`. Remotes `origin` (GitHub) and `codecommit`.
- Applied on Supabase: per-centre RLS (`20261129000000`), cameras + merge evidence (`20261129100000`), merge-evidence fix for far same-reporter pairs.
- Backend tests: 67/67 (`cd backend && npm test`), `npx tsc --noEmit -p tsconfig.json` clean. Root `tsc` has 4 old errors in `components/RoadCamViewer.tsx` (`hls.js` not installed), not from this work.

## Recent changes
- Security push: `backend/src/security/{crypto,ssrf,safe-fetch,image-sniff,headers}.ts`, `backend/src/cameras/*` (`GET/POST /api/cameras`, `DELETE /api/cameras/:id`, `GET /api/cameras/:id/snapshot`), join-code HMAC pepper (old hash still accepted), API + Next security headers, `.gitignore` key patterns, `npm run gen-key`, `docs/SECURITY.md`.
- `suggest_duplicates`: same centre only; each suggestion has `verdict` (`likely_same` | `check` | `likely_different`) and `evidence` (jsonb list of `{k, w, th}`).
- Admin API (`/api/admin/*`), `cases.out_of_area`, `assertCaseVisible` on case sub-resources.

## Architecture notes
- Backend uses the service role (`supabase.admin`), so every endpoint must scope by the caller's centre itself (`member.command_center_id`, `common/case-scope.ts`, `case-access.ts`). The dashboard also reads some tables directly with RLS.
- Test-loaded modules (`test/*.test.mts` import `.ts` directly) must have no runtime `.js` imports and no TS parameter properties.
- Secrets only in env (Vercel). Keys: `DATA_ENC_KEYS`, `DATA_ENC_ACTIVE`, `JOIN_CODE_PEPPER` (see `backend/.env.example`).

## Next steps / known issues
1. Film: set the three env vars on `phaima-api` (`npm run gen-key`), deploy `phaima-api` and the dashboard, run `npm run make-super-admin`, rotate the demo passwords in `app/login/page.tsx`.
2. Dashboard: camera panel (fetch snapshot with Bearer, show blob URL), show `verdict`/`evidence` in the "อาจซ้ำ" tab. Contract in `backend/FRONTEND_GUIDE.md` section 8f.
3. Phase 2: encrypt `reporter_contact` / `raw_message` at rest + decrypt API; KMS master key; shared rate limiter; enforce CSP.
4. Not now: Bluetooth mesh, native app, SMS.
