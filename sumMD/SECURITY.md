# Security, cryptography and privacy (ภัยมา-ช่วยมา)

> Also in git as `docs/SECURITY.md` on branch `release/submission`. Last updated 30 Nov 2026. No secret values in this file.

## What we protect and from whom

| Asset | Who must not see it | How it is protected |
|---|---|---|
| CCTV addresses of a centre | Other centres, the public, other staff of the same centre who are not dispatchers (they can view, not read the address) | Encrypted (AES-256-GCM), never returned by any API, RLS + column privileges, snapshot only through the API |
| Case data (location, contact, message, health groups) | The public, other centres | TLS in transit, per-centre RLS, private storage + signed links, no personal data in logs. Field encryption at rest is phase 2 (below) |
| Join codes (6 digits) | Anyone who reads the database | HMAC-SHA256 with a server-side pepper, expiry, per-IP throttle |
| Staff sessions | Everyone else | Supabase Auth JWT, verified on every request (`AuthGuard`) |

## Cameras (`/api/cameras`)

1. **Isolation.** Table `center_cameras`. RLS policy uses `_own_center()`, which matches only the member's own centre. The browser role has `select` only on non-secret columns, so `source_enc` can not be read even with a valid login.
2. **No address leaves the server.** The dashboard asks `GET /api/cameras/:id/snapshot` with its Bearer token and shows the image as a blob URL. The address is decrypted in memory for that one request.
3. **Encryption.** `enc:v1:<keyId>:<iv>:<ciphertext>:<tag>`, AES-256-GCM, random 96-bit IV, AAD = `cam:<centreId>:<cameraId>`.
4. **SSRF.** https only, ports 443/8443/9443, no credentials in the URL, no `localhost`/`.local`/`.internal`, private/loopback/link-local/metadata/mapped-IPv6 ranges blocked (`security/ssrf.ts`), IP re-checked inside the connect-time DNS lookup (DNS rebinding). No redirects, 5 s timeout, 2 MB cap, body must start with JPEG/PNG magic bytes.
5. **Authorisation.** Only a dispatcher can add/delete, only of their own centre. Another centre's camera id answers 404. Rate limit 30 snapshots/min/member. Views go to `audit_log` (`camera_view`).
6. **Fail closed.** No keyring in env = 503 `ENCRYPTION_NOT_CONFIGURED`.

Only still-image HTTPS URLs are supported (no RTSP/HLS).

## Key management

- `DATA_ENC_KEYS` = JSON `{"k1":"<base64 32 bytes>"}`, `DATA_ENC_ACTIVE`, `JOIN_CODE_PEPPER`. Generate with `npm run gen-key` in `backend/`. Store only as Vercel env vars.
- Rotation: add `k2`, set active to `k2`, keep `k1`. A camera is re-encrypted on its next view.
- Lost key = cameras must be re-added. Back up the keyring in a password manager.
- Later: AWS KMS envelope encryption (needs Vercel to AWS OIDC; no long-lived access keys).

## Why these algorithms

- TLS 1.2+ for transit (+ HSTS). AES-256-GCM for stored secrets. HMAC-SHA256 + pepper for 6-digit join codes.
- RSA is not used on purpose: all data is server-side, one symmetric key held by the API is simpler. RSA-OAEP (3072-bit) only if an outside party must send us a secret; RSA-PSS or Ed25519 for signatures.
- Passwords (Argon2id/bcrypt) are handled by Supabase Auth.

## Merge suggestions (AI duplicate check)

Rules decide, a person confirms. `suggest_duplicates` stays inside one centre and stores `verdict` + `evidence`:
- `likely_same`: same LINE/phone within the hazard radius, or pins within 25 m with similar text or people/vulnerable match.
- Auto-merge only for the same LINE user/phone again within 25 m (not on behalf, no floor conflict, newer case pending). Logged `merge_auto`, undoable.
- Suggestion radius: flood 50 m, earthquake 30 m, others 50 m.
- Nearby cameras of a case: staff of the case's centre or a unit on the case only; snapshot within 2 km of the pin; logged with `case_id`.
- `likely_different`: earthquake and texts name different floors.
- `check`: everything else.

## HTTP hardening

API: nosniff, HSTS, X-Frame-Options DENY, CSP `default-src 'none'`, no-store, no X-Powered-By, exact-origin CORS. Dashboard: same plus Report-Only CSP.

## Known gaps

1. `reporter_contact`, `raw_message` are plain text in the DB (phase 2: field encryption + decrypt API).
2. Demo accounts/passwords in `app/login/page.tsx`.
3. Rate limits are per serverless instance.
4. Dashboard CSP is Report-Only.
5. Microsite (CloudFront) has no security-headers policy.
6. PDPA retention period and data owner not decided.
7. Backend must be deployed (`phaima-api`) with the env vars above.
