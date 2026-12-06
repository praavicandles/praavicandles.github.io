# Praavi Candles – Phase 1 security fixes (Dec 6, 2026)

Nothing here is live until the steps below are done, in order, after Dinesh approves.

## What changes
- **H1 fake orders:** `praavi-gate` Edge Function. Checkout, custom requests and bulk enquiries need a Cloudflare Turnstile token, checked on the server (`siteverify`), used once (Cloudflare + `sec_tokens`), fail closed. Per-IP limits (orders 8 / 10 min and 40 / day per IP; custom and enquiry 5 / 10 min, 20 / day) on top of the existing per-phone limits. IP comes only from `cf-connecting-ip` / `x-real-ip`, never `x-forwarded-for`.
- **H1 input checks:** `place_custom` now validates name (2+ letters, any script, no `<` `>`), Indian mobile number, request text (5–300 chars).
- **H2 lockout:** the account lockout (up to 24 h) is replaced by short throttling: per account max 30 s wait; per IP + account up to 15 min; per IP across accounts up to 1 h. Old `fails / locked_until / lock_count` columns are kept but ignored.
- **H2 sessions:** owner functions accept only the session token from `owner_login` (the raw passcode no longer works there). New passcodes are hashed with bcrypt cost 10.
- Website (`index.html`) and Orders app (`orders/index.html`) can use the gate; both have `GATE_ON=false` until step 4.

## Deploy order
1. Apply `20261206_phase1_security.sql` (Supabase SQL / migration). Safe with the current website.
2. Supabase → Edge Functions → Secrets: `TURNSTILE_SECRET` (Dinesh sets it himself).
3. Deploy `functions/praavi-gate` (both files, `verify_jwt` off, like `praavi-upload`). Check: POST `{"action":"whoami"}` must answer `ip_found: true`.
4. Merge this branch with `GATE_ON=true` in `index.html` and `orders/index.html`. Test one real order, one custom request, one enquiry, owner login.
5. Apply `20261206_phase1_enforce.sql` (direct calls from the browser stop working; only the gate works).

## Rollback
- Undo step 5: `20261206_phase1_enforce_down.sql`.
- Undo step 4: set `GATE_ON=false` (or revert the merge).
- Undo step 1: `20261206_phase1_security_down.sql` (puts back the Dec 5 functions, drops the new tables; orders untouched).

## Tests
`tests/` runs against a local Postgres copy (`staging_bootstrap.sql`, `staging_schema.sql`, then the migration): `deno run -A praavi_test.ts`.
