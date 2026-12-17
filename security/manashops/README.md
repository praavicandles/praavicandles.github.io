# Manashops – Phase 1 security fixes (Dec 6, 2026)

Nothing here is live until the steps below are done, in order, after Dinesh approves.
This branch starts from `manashops-site`. Do not merge PR #29.

## What changes
- **H1 fake orders:** `shop-gate` Edge Function. Every shop's checkout and bulk enquiry need a Cloudflare Turnstile token, checked on the server, used once (Cloudflare + `sec_tokens`), fail closed. Per-IP limits per shop (orders 8 / 10 min, 40 / day; enquiries 5 / 10 min, 20 / day) on top of the existing per-phone and per-shop limits. IP comes only from `cf-connecting-ip` / `x-real-ip`.
- **H2 lockout:** shop owner, platform admin and passcode change no longer lock for up to 24 h. Per shop max 30 s wait; per IP + shop up to 15 min; per IP across all shops up to 1 h. Each shop has its own counter, so one shop cannot slow down another.
- Shop identity still comes only from the session token (unchanged, re-tested).
- `common.js` routes `place_order`, `place_enquiry`, `shop_login`, `admin_login` through the gate when `GATE_ON=true`. CSP allows `challenges.cloudflare.com`.
- Turnstile widget hostnames: manashops.vercel.app and all Riya hostnames. A new shop domain must be added in Cloudflare Turnstile and in `HOSTS` in `functions/shop-gate/index.ts`.

## Deploy order
1. Apply `20261206_phase1_security.sql`. Safe with the current sites and apps.
2. Supabase (shops-platform) → Edge Functions → Secrets: `TURNSTILE_SECRET` (Dinesh sets it).
3. Deploy `functions/shop-gate` (`verify_jwt` off). Check `{"action":"whoami"}` → `ip_found: true`.
4. Merge into `manashops-site` with `GATE_ON=true` in `manashops/common.js`, redeploy Vercel. Test an order and enquiry on Riya's site, owner login, admin login. The Riya APK loads the live app, so it needs no rebuild.
5. Apply `20261206_phase1_enforce.sql`.

## Rollback
- Step 5: `20261206_phase1_enforce_down.sql`. Step 4: `GATE_ON=false` / redeploy previous Vercel deployment. Step 1: `20261206_phase1_security_down.sql` (no shop or order rows touched).

## Tests
Local Postgres copy: `staging_bootstrap.sql`, repo SQL files, `staging_sync_to_production.sql`, then the migration. `deno run -A manashops_test.ts`.
