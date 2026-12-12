# Security, cryptography and privacy (ภัยมา-ช่วยมา)

Last updated 30 Nov 2026. No secret values in this file.

## What we protect and from whom

| Asset | Who must not see it | How it is protected |
|---|---|---|
| CCTV addresses of a centre | Other centres, the public, other staff of the same centre who are not dispatchers (they can view, not read the address) | Encrypted (AES-256-GCM), never returned by any API, RLS + column privileges, snapshot only through the API |
| Case data (location, contact, message, health groups) | The public, other centres | TLS in transit, per-centre RLS, private storage + signed links, no personal data in logs. Field encryption at rest is phase 2 (below) |
| Join codes (6 digits) | Anyone who reads the database | HMAC-SHA256 with a server-side pepper, expiry, per-IP throttle |
| Staff sessions | Everyone else | Supabase Auth JWT, verified on every request (`AuthGuard`) |

## Cameras (`/api/cameras`)

1. **Isolation.** Table `center_cameras`. RLS policy uses `_own_center()`, which matches only the member's own centre (stricter than `_center_visible`, which lets leaders read every centre's cases). The browser role has `select` only on non-secret columns, so `source_enc` can not be read even with a valid login.
2. **No address leaves the server.** The dashboard asks `GET /api/cameras/:id/snapshot` with its Bearer token and shows the image as a blob URL. The address is decrypted in memory for that one request.
3. **Encryption.** `enc:v1:<keyId>:<iv>:<ciphertext>:<tag>`, AES-256-GCM, random 96-bit IV, AAD = `cam:<centreId>:<cameraId>`. A ciphertext copied to another row or centre fails the tag check.
4. **SSRF.** The server fetches user-supplied URLs, so: https only, ports 443/8443/9443, no credentials in the URL, no `localhost`/`.local`/`.internal`, private/loopback/link-local/metadata/mapped-IPv6 ranges blocked (`security/ssrf.ts`), and the IP is checked again inside the connect-time DNS lookup (DNS rebinding). No redirects, 5 s timeout, 2 MB cap, body must start with JPEG/PNG magic bytes.
5. **Authorisation.** Only a dispatcher can add/delete, only of their own centre. Another centre's camera id answers 404 (no probing). Rate limit 30 snapshots/min/member. Views are written to `audit_log` (`camera_view`, at most one per 5 min per member and camera).
6. **Fail closed.** No keyring in env = 503 `ENCRYPTION_NOT_CONFIGURED`. Plain text is never stored (`check (source_enc like 'enc:v1:%')`).

Camera streams (RTSP/HLS) are not supported: only still-image HTTPS URLs. A centre whose camera has no HTTPS snapshot needs a small gateway on its side.

## Key management

- `DATA_ENC_KEYS` = JSON `{"k1":"<base64 32 bytes>"}`, `DATA_ENC_ACTIVE` = id for new writes, `JOIN_CODE_PEPPER`. Generate with `npm run gen-key` (prints, writes nothing). Store only as Vercel env vars.
- **Rotation:** add `k2`, set active to `k2`, keep `k1`. A camera is re-encrypted with `k2` the next time it is viewed. Remove `k1` once no row uses it.
- **Lost key = cameras must be re-added.** Back up the keyring in the team's password manager, not in git or chat.
- Later: move the master key to AWS KMS (envelope encryption). Needs Vercel to AWS OIDC, because the project rule forbids long-lived AWS access keys.

## Why these algorithms

- **TLS 1.2+ (HTTPS)** protects everything in transit. Vercel and Supabase terminate it; HSTS makes browsers keep to it.
- **AES-256-GCM** for data we store: fast, authenticated, standard.
- **HMAC-SHA256 + pepper** for join codes: they have only 10^6 values, so a plain hash is reversible in seconds. The pepper is not in the database.
- **RSA is not used, deliberately.** RSA encrypts only tiny payloads and is for exchanging keys or signing with someone outside the system. Everything here is server-side, where one symmetric key held by the API is simpler and safer. If a centre ever has to send us a secret without sharing a key, use RSA-OAEP (3072-bit) to wrap an AES key, and RSA-PSS or Ed25519 for signatures.
- **Argon2id/bcrypt** is handled by Supabase Auth for passwords. We store no passwords of our own.

## Merge suggestions (AI duplicate check)

Rules decide, a person confirms (project principle). `suggest_duplicates` now stays inside one centre and stores `verdict` + `evidence` per pair:

- `likely_same`: same LINE/phone within the hazard radius, or pins within 25 m (phone GPS error) with similar text or people/vulnerable match.
- Auto-merge (no person) only for the same LINE user/phone again within 25 m, not on behalf of someone else, no floor conflict, newer case still pending. Logged as `merge_auto`, undoable.
- Suggestion radius: flood 50 m, earthquake 30 m, others 50 m.
- Nearby cameras of a case (`/api/cases/:id/nearby-cameras`): only staff of the case's centre or a unit on the case; snapshot only for a camera of that centre within 2 km of the pin; views logged with `case_id`.
- `likely_different`: earthquake and the two texts name different floors (`ชั้น 2` vs `ชั้น 5`).
- `check`: everything else, including the same reporter far apart (could be reporting for someone else).

Evidence lines are Thai sentences (`evidence[].th`) with a weight `w`, so the reviewer sees why. Nothing is merged without a click.

## HTTP hardening

API: `nosniff`, HSTS, `X-Frame-Options: DENY`, CSP `default-src 'none'`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, no `X-Powered-By`, CORS exact-origin allowlist with only the verbs/headers the dashboard uses. Dashboard: same set plus a **Report-Only** CSP (switch to enforcing after checking the browser console on every page).

## Known gaps (honest list)

1. Case fields (`reporter_contact`, `raw_message`) are plain text in the database. The dashboard reads `cases` directly and SQL functions use them. Phase 2: encrypt them, add a decrypt API or RPC, change the dashboard reads.
2. Demo accounts and passwords are in `app/login/page.tsx` (client bundle). Remove or rotate before real use.
3. Rate limits are per serverless instance, not global. Use a shared store (Upstash/Redis) or Vercel Firewall for real traffic.
4. CSP on the dashboard is Report-Only.
5. The microsite (CloudFront) has no security-headers policy yet.
6. PDPA: set a retention period for cases and media, and name a data owner. Not decided by the team yet.
7. Backend with the admin, RLS and camera changes must be deployed (`phaima-api`) with the env vars above.

## Reviewed references

The checklists in mukul975/Anthropic-Cybersecurity-Skills and UnitOneAI/SecuritySkills (cryptographic audit, envelope encryption, RSA key management, API security) were read as guidance only. No code from them was installed or run.
