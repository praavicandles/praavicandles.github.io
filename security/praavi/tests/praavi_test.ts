// Praavi Phase 1 tests on local staging. Run: deno run -A praavi_test.ts
import { db, call, gate, post, rec, nt, tok, phone, sql, print, results } from "./harness.ts";
import type { Route } from "../functions/praavi-gate/gate_core.ts";

const routes: Record<string, Route> = {
  order: { fn: "gate_place_order", captcha: "order", args: { p_code: "text", p_name: "text", p_phone: "text", p_addr: "text", p_note: "text", p_items: "json", p_pay: "text", p_coupon: "text" } },
  custom: { fn: "gate_place_custom", captcha: "custom", args: { p_code: "text", p_name: "text", p_phone: "text", p_note: "text" } },
  enquiry: { fn: "gate_place_enquiry", captcha: "enquiry", args: { p_code: "text", p_name: "text", p_phone: "text", p_addr: "text", p_product: "text", p_qty: "int", p_specs: "text", p_needed: "text" } },
  login: { fn: "gate_owner_login", args: { p_pass: "text" } },
};
const c = await db("praavi");
// fresh staging state (local test database only)
await sql(c, "truncate public.praavi_orders, public.praavi_products, public.praavi_owner_sessions, public.praavi_enquiries, public.sec_hits, public.sec_throttle, public.sec_tokens");
await sql(c, "delete from public.praavi_owner_auth");
await sql(c, "insert into public.praavi_owner_auth (id, pass_hash) values (1, extensions.crypt('TESTPASS99', extensions.gen_salt('bf', 6)))");
await sql(c, `insert into public.praavi_settings (id, data) values (1, '{"upi":"test@ybl"}') on conflict (id) do nothing`);
await sql(c, "insert into public.praavi_products (id, name, price) values (1, 'Test candle', 200), (2, 'Jar candle', 350)");
await sql(c, `insert into public.praavi_orders (code, name, phone, addr, items, total, subtotal) values ('PC-OLD1', 'Old Customer', '9876500000', 'House 1, Town, AP - 532201', '[{"id":1,"qty":1,"price":200,"name":"Test candle"}]', 200, 200)`);

const g = gate(c, routes);
const addr = "House 12 Main Road, Nandigam, Andhra Pradesh - 532201";
const order = (p = phone(), code = "") => ({ p_code: code, p_name: "Ravi Kumar", p_phone: p, p_addr: addr, p_note: "", p_items: [{ id: 1, qty: 2 }], p_pay: "cod", p_coupon: "" });

// 1 legit order
let r = await post(g, { action: "order", args: order(), captcha: tok() });
let row = r.body.code ? await sql(c, "select total from public.praavi_orders where code = $1", [r.body.code]) : [];
rec("1. Legitimate customer can place an order", r.status === 200 && r.body.ok === true && row[0]?.total === 400, `status ${r.status}, ok=${r.body.ok}, code ${r.body.code}, total in DB ${row[0]?.total} (server price 200 x 2)`);
// price tampering ignored
r = await post(g, { action: "order", args: { ...order(), p_items: [{ id: 1, qty: 1, price: 1 }], total: 1 }, captcha: tok() });
rec("1b. Price sent by browser is ignored", r.body.ok === true && r.body.total === 200, `browser sent price 1, server charged ${r.body.total}`);
// 2 invalid captcha
r = await post(g, { action: "order", args: order(), captcha: tok("FAKE") });
rec("2. Invalid CAPTCHA is rejected", r.status === 403 && r.body.err === "captcha", `status ${r.status}, ${JSON.stringify(r.body)}`);
// 3 missing captcha
r = await post(g, { action: "order", args: order() });
rec("3. Missing CAPTCHA is rejected", r.status === 403 && r.body.why === "missing", `status ${r.status}, ${JSON.stringify(r.body)}`);
// 4 reused token
const t1 = tok(); const a1 = await post(g, { action: "custom", args: { p_code: "", p_name: "రవి కుమార్", p_phone: phone(), p_note: "Wedding candles 50 pieces gold" }, captcha: t1 });
const a2 = await post(g, { action: "custom", args: { p_code: "", p_name: "రవి కుమార్", p_phone: phone(), p_note: "Wedding candles 50 pieces gold" }, captcha: t1 });
const a3 = await post(g, { action: "order", args: order(), captcha: tok("DUP") });
rec("4. Reused CAPTCHA token is rejected", a1.body.ok === true && a2.status === 403 && a2.body.why === "reused" && a3.status === 403 && a3.body.why === "reused",
  `first use ok=${a1.body.ok}; same token again: ${a2.status} ${a2.body.why}; token Cloudflare says is spent: ${a3.status} ${a3.body.why}`);
// captcha secret missing -> fail closed
const gNo = gate(c, routes, "");
r = await post(gNo, { action: "order", args: order(), captcha: tok() });
rec("4b. Server check unavailable -> order refused (fail closed)", r.status === 503 && r.body.err === "captcha", `no TURNSTILE_SECRET: ${r.status} ${JSON.stringify(r.body)}`);
// 5 automated flood from one IP
let okN = 0, busyAt = 0;
for (let i = 1; i <= 12; i++) { const x = await post(g, { action: "order", args: order(), captcha: tok() }, "198.51.100.7"); if (x.body.ok) okN++; else if (x.body.err === "busy" && !busyAt) busyAt = i; }
rec("5. Repeated automated order requests are throttled", okN === 8 && busyAt === 9, `12 orders from one IP with valid tokens: ${okN} saved, stopped from request #${busyAt}`);
// 6 shared IP: other IPs unaffected; repeat buyer OK
const other = await post(g, { action: "order", args: order(), captcha: tok() }, "198.51.100.8");
const rp = phone(); const rp1 = await post(g, { action: "order", args: order(rp), captcha: tok() }, "192.0.2.50");
const rp2 = await post(g, { action: "order", args: order(rp), captcha: tok() }, "192.0.2.50");
rec("6. Customers sharing an IP are not unnecessarily blocked", other.body.ok === true && rp1.body.ok && rp2.body.ok,
  `8 different customers on one IP all saved (test 5); a different IP right after the flood: ok=${other.body.ok}; same customer ordering twice: ${rp1.body.ok}/${rp2.body.ok}`);
// duplicate submission (same Order ID + phone) -> same order, not a second one
const dp = phone(); const d1 = await post(g, { action: "order", args: order(dp, "PC-DUPTEST1"), captcha: tok() }, "192.0.2.60");
const d2 = await post(g, { action: "order", args: order(dp, "PC-DUPTEST1"), captcha: tok() }, "192.0.2.60");
const dn = await sql(c, "select count(*)::int n from public.praavi_orders where code = 'PC-DUPTEST1'");
rec("6b. Duplicate submission does not create a second order", d1.body.ok && d2.body.dup === true && dn[0].n === 1, `second submit dup=${d2.body.dup}, rows=${dn[0].n}`);
// place_custom validation
const cv = async (name: string, ph: string, note: string) => (await call(c, "anon", "place_custom", { p_code: "", p_name: name, p_phone: ph, p_note: note }));
const v1 = await cv("రవి కుమార్", "9876543210", "పెళ్ళి కోసం 50 candles");
const v2 = await cv("Ravi", "", "Need 50 candles");
const v3 = await cv("<script>x</script>", "9876543210", "Need 50 candles");
const v4 = await cv("Ravi", "12345", "Need 50 candles");
const v5 = await cv("Ravi", "9876543210", "hi");
const v6 = await cv("R", "9876543210", "Need 50 candles");
rec("H1.3 place_custom input checks", v1.ok === true && v2.field === "phone" && v3.field === "name" && v4.field === "phone" && v5.field === "note" && v6.field === "name",
  `Telugu name ok=${v1.ok}; empty phone->${v2.field}; HTML name->${v3.field}; bad phone->${v4.field}; 2-letter note->${v5.field}; 1-letter name->${v6.field}`);
// enquiry through gate
r = await post(g, { action: "enquiry", args: { p_code: "", p_name: "Sita", p_phone: phone(), p_addr: "Srikakulam town 532001", p_product: "Jar candles", p_qty: 100, p_specs: "", p_needed: "" }, captcha: tok() }, "192.0.2.70");
rec("H1.1 Enquiry form works through the gate", r.body.ok === true, JSON.stringify(r.body));

// 7 owner login
r = await post(g, { action: "login", args: { p_pass: "testpass99" } }, "192.0.2.10");
const T = r.body.token;
rec("7. Owner can log in successfully", r.body.ok === true && /^S[0-9a-f]{32}$/.test(T), `gate login ok=${r.body.ok} (passcode is not case sensitive, as before)`);
// 8 lockout: 10 attacker IPs x 5 wrong tries each, with time passing between tries (worst case for the owner)
for (let i = 0; i < 50; i++) {
  await sql(c, "update public.sec_throttle set next_at = null");
  await post(g, { action: "login", args: { p_pass: "WRONG" + i } }, `203.0.113.${100 + (i % 10)}`);
}
const fails = (await sql(c, "select fails from public.sec_throttle where k = 'owner'"))[0]?.fails;
const w = (await sql(c, "select public._login_wait('owner', '192.0.2.10') w"))[0].w;
await sql(c, "update public.sec_throttle set next_at = now() where k = 'owner'");   // simulate the short wait passing
r = await post(g, { action: "login", args: { p_pass: "TESTPASS99" } }, "192.0.2.10");
const lockCols = await sql(c, "select locked_until from public.praavi_owner_auth");
rec("8. Wrong passcodes cannot lock the owner out", w > 0 && w <= 30 && r.body.ok === true && lockCols[0].locked_until === null,
  `after ${fails} counted wrong tries from 10 IPs: owner waits at most ${w}s (old system: locked up to 24 hours); owner then logged in ok=${r.body.ok}`);
// one attacker IP keeps guessing, waiting out every pause (time simulated): that IP is slowed far more than the owner
for (let i = 0; i < 9; i++) { await sql(c, "update public.sec_throttle set next_at = null"); await post(g, { action: "login", args: { p_pass: "BAD" + i } }, "198.51.100.66"); }
await sql(c, "update public.sec_throttle set next_at = null where k = 'owner'");
r = await post(g, { action: "login", args: { p_pass: "WRONGAGAIN" } }, "198.51.100.66");
const own = await post(g, { action: "login", args: { p_pass: "TESTPASS99" } }, "192.0.2.11");
rec("8b. Attacker IP gets throttled, not the owner", r.body.err === "slow" && r.body.wait > 30 && own.body.ok === true, `attacker IP: ${JSON.stringify(r.body)}; owner from own phone at the same moment ok=${own.body.ok}`);
// old direct path still works (backward compatible) and has no lockout
const dl = await call(c, "anon", "owner_login", { p_pass: "TESTPASS99" });
rec("7b. Old direct login (current website) still works", dl.ok === true, `direct owner_login ok=${dl.ok}`);

// 9-10 sessions
const T2 = r.body.ok ? r.body.token : (await call(c, "anon", "owner_login", { p_pass: "TESTPASS99" })).token;
let o = await call(c, "anon", "owner_orders", { p_pass: T2 });
rec("12. Existing orders and dashboard keep working", o.ok === true && o.data.some((x: any) => x.code === "PC-OLD1"), `owner_orders with token: ok=${o.ok}, ${o.data?.length} orders incl. the old order PC-OLD1`);
const st = await call(c, "anon", "owner_set_status", { p_pass: T2, p_code: "PC-OLD1", p_status: "making" });
rec("12b. Dashboard actions with a token keep working", st.ok === true, `owner_set_status ok=${st.ok}`);
const raw = await call(c, "anon", "owner_orders", { p_pass: "TESTPASS99" });
rec("H2.2 Raw passcode no longer opens owner functions", raw.ok === false && raw.err === "expired", `owner_orders with the passcode instead of a token: ${JSON.stringify(raw)}`);
await sql(c, "update public.praavi_owner_sessions set expires_at = now() - interval '1 second' where token_hash = encode(extensions.digest($1, 'sha256'), 'hex')", [T2]);
o = await call(c, "anon", "owner_orders", { p_pass: T2 });
rec("9. Expired session is rejected", o.ok === false && o.err === "expired", JSON.stringify(o));
const T3 = (await call(c, "anon", "owner_login", { p_pass: "TESTPASS99" })).token;
await call(c, "anon", "owner_logout", { p_token: T3 });
o = await call(c, "anon", "owner_orders", { p_pass: T3 });
rec("10. Revoked (logged-out) session is rejected, replay fails", o.ok === false && o.err === "expired", `same token replayed after logout: ${JSON.stringify(o)}`);
o = await call(c, "anon", "owner_orders", { p_pass: "S" + "0".repeat(32) });
const o2 = await call(c, "anon", "owner_orders", { p_pass: "' or 1=1 --" });
rec("10b. Invalid / made-up tokens are rejected", o.err === "expired" && o2.err === "expired", `random token: ${o.err}; SQL-looking text: ${o2.err}`);
const stored = await sql(c, "select count(*)::int n from public.praavi_owner_sessions where token_hash = $1", [T3]);
rec("10c. Only hashed tokens are stored", stored[0].n === 0, "raw token never appears in praavi_owner_sessions");
nt("11. Cross-shop access", "Praavi has one owner and no shops; see Manashops report");
// unauthorized RPC access
const u1 = await call(c, "anon", "gate_place_order", { p_ip: "1.2.3.4", ...order() });
const u2 = await call(c, "anon", "gate_owner_login", { p_ip: "1.2.3.4", p_pass: "x" });
const u3 = await call(c, "authenticated", "_rl_take", { p_k: "x", p_lim: 1, p_win: "1 minute" });
const u4 = await call(c, "anon", "praavi_owner_ok", { p_pass: "x" });
let u5: any; try { await c.query("begin"); await c.query("set local role anon"); await c.query("select * from public.sec_throttle"); await c.query("rollback"); u5 = "readable"; } catch (e) { await c.query("rollback"); u5 = String((e as Error).message); }
rec("Unauthorized RPC / table access is refused", [u1, u2, u3, u4].every((x: any) => /permission denied/.test(x.sqlerror || "")) && /permission denied/.test(u5),
  "public key cannot call gate_* or helper functions directly, cannot read the new tables");
// enforce step
const enf = await Deno.readTextFile("../20261206_phase1_enforce.sql"); await c.query(enf);
const e1 = await call(c, "anon", "place_order", order());
const e2 = await call(c, "anon", "owner_login", { p_pass: "TESTPASS99" });
const e3 = await post(g, { action: "order", args: order(), captcha: tok() }, "192.0.2.80");
rec("Enforce step: direct calls blocked, gate still works", /permission denied/.test(e1.sqlerror) && /permission denied/.test(e2.sqlerror) && e3.body.ok === true,
  `direct place_order: denied; direct owner_login: denied; gate order ok=${e3.body.ok}`);
await c.query(await Deno.readTextFile("../20261206_phase1_enforce_down.sql"));
const e4 = await call(c, "anon", "place_order", order());
rec("Enforce rollback restores the old path", e4.ok === true, `direct place_order after rollback ok=${e4.ok}`);
// whoami
r = await post(g, { action: "whoami" }, "192.0.2.99");
const r2 = await post(g, { action: "whoami" }, "", { "x-forwarded-for": "6.6.6.6" });
rec("Client IP comes only from the trusted header", r.body.ip_found === true && r2.body.ip_found === false, `cf-connecting-ip used; a made-up X-Forwarded-For alone is ignored (ip_found=${r2.body.ip_found})`);
print("PRAAVI");
await Deno.writeTextFile("praavi_results.json", JSON.stringify(results, null, 1));
await c.end();
