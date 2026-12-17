// Manashops Phase 1 tests on local staging. Run: deno run -A manashops_test.ts
import { db, call, gate, post, rec, tok, phone, sql, print, results } from "./harness.ts";
import type { Route } from "../functions/shop-gate/gate_core.ts";

const routes: Record<string, Route> = {
  order: { fn: "gate_place_order", captcha: "order", args: { p_slug: "text", p_code: "text", p_name: "text", p_phone: "text", p_addr: "text", p_note: "text", p_items: "json", p_pay: "text", p_coupon: "text" } },
  enquiry: { fn: "gate_place_enquiry", captcha: "enquiry", args: { p_slug: "text", p_name: "text", p_phone: "text", p_place: "text", p_need: "text", p_qty: "text", p_when: "text" } },
  shop_login: { fn: "gate_shop_login", args: { p_code: "text", p_pass: "text" } },
  admin_login: { fn: "gate_admin_login", args: { p_pass: "text" } },
};
const c = await db("shops");
// fresh staging state (local test database only)
await sql(c, "truncate public.orders, public.enquiries, public.coupons, public.products, public.categories, public.shop_sessions, public.admin_sessions, public.sec_hits, public.sec_throttle, public.sec_tokens, public.shops restart identity cascade");
await sql(c, "delete from public.admin_auth");
await sql(c, "insert into public.admin_auth (id, pass_hash) values (1, extensions.crypt('ADMINPASS9', extensions.gen_salt('bf', 6)))");
await sql(c, `insert into public.shops (code, slug, name, whatsapp, settings, pass_hash) values
  ('SHOP-001', 'shop-a', 'Shop A', '9000000001', '{"upi":"a@ybl"}', extensions.crypt('SHOPAPASS1', extensions.gen_salt('bf', 6))),
  ('SHOP-002', 'shop-b', 'Shop B', '9000000002', '{}', extensions.crypt('SHOPBPASS2', extensions.gen_salt('bf', 6)))`);
await sql(c, "insert into public.products (shop_id, name, price) values (1, 'A bangles', 300), (2, 'B bangles', 500)");
await sql(c, `insert into public.orders (shop_id, code, name, phone, addr, items, total, subtotal) values
  (2, 'ORD-BOLD1', 'B Customer', '9876511111', 'House 2, Town, AP - 532214', '[{"id":2,"qty":1,"price":500,"name":"B bangles"}]', 500, 500)`);

const g = gate(c, routes);
const addr = "House 12 Main Road, Rattipeta, Andhra Pradesh - 532214";
const order = (slug = "shop-a", p = phone(), code = "") => ({ p_slug: slug, p_code: code, p_name: "Lakshmi Devi", p_phone: p, p_addr: addr, p_note: "", p_items: [{ id: 1, qty: 2 }], p_pay: "cod", p_coupon: "" });

let r = await post(g, { action: "order", args: order(), captcha: tok() });
const row = r.body.code ? await sql(c, "select total, shop_id from public.orders where code = $1", [r.body.code]) : [];
rec("1. Legitimate customer can place an order", r.status === 200 && r.body.ok === true && row[0]?.total === 600 && row[0]?.shop_id === 1, `ok=${r.body.ok}, ${r.body.code}, total in DB ${row[0]?.total}, shop ${row[0]?.shop_id}`);
r = await post(g, { action: "order", args: { ...order(), p_items: [{ id: 1, qty: 1, price: 1 }] }, captcha: tok() });
rec("1b. Price sent by browser is ignored", r.body.ok === true && r.body.total === 300, `browser sent price 1, server charged ${r.body.total}`);
r = await post(g, { action: "order", args: { ...order(), p_items: [{ id: 2, qty: 1 }] }, captcha: tok() });
rec("1c. Shop A's site cannot order Shop B's product", r.body.ok === false && r.body.err === "unknown", JSON.stringify(r.body));
r = await post(g, { action: "order", args: order(), captcha: tok("FAKE") });
rec("2. Invalid CAPTCHA is rejected", r.status === 403 && r.body.err === "captcha", `${r.status} ${JSON.stringify(r.body)}`);
r = await post(g, { action: "order", args: order() });
rec("3. Missing CAPTCHA is rejected", r.status === 403 && r.body.why === "missing", `${r.status} ${JSON.stringify(r.body)}`);
const t1 = tok(); const a1 = await post(g, { action: "order", args: order(), captcha: t1 }); const a2 = await post(g, { action: "order", args: order(), captcha: t1 });
const a3 = await post(g, { action: "enquiry", args: { p_slug: "shop-a", p_name: "Lakshmi", p_phone: phone(), p_place: "Rattipeta", p_need: "Bridal set 24", p_qty: "2", p_when: "" }, captcha: tok("DUP") });
rec("4. Reused CAPTCHA token is rejected", a1.body.ok && a2.status === 403 && a2.body.why === "reused" && a3.body.why === "reused", `first ok=${a1.body.ok}; reused: ${a2.status} ${a2.body.why}; spent at Cloudflare: ${a3.body.why}`);
r = await post(gate(c, routes, ""), { action: "order", args: order(), captcha: tok() });
rec("4b. Server check unavailable -> refused (fail closed)", r.status === 503, `${r.status} ${JSON.stringify(r.body)}`);
let okN = 0, busyAt = 0;
for (let i = 1; i <= 12; i++) { const x = await post(g, { action: "order", args: order(), captcha: tok() }, "198.51.100.7"); if (x.body.ok) okN++; else if (x.body.err === "busy" && !busyAt) busyAt = i; }
rec("5. Repeated automated order requests are throttled", okN === 8 && busyAt === 9, `12 orders from one IP: ${okN} saved, stopped at #${busyAt}`);
const other = await post(g, { action: "order", args: order(), captcha: tok() }, "198.51.100.8");
const otherShop = await post(g, { action: "order", args: { ...order("shop-b"), p_items: [{ id: 2, qty: 1 }] }, captcha: tok() }, "198.51.100.7");
rec("6. Customers sharing an IP are not unnecessarily blocked", other.body.ok && otherShop.body.ok, `other IP ok=${other.body.ok}; same IP buying from another shop ok=${otherShop.body.ok} (limits are per shop)`);
const dp = phone(); const d1 = await post(g, { action: "order", args: order("shop-a", dp, "ORD-DUPTEST1"), captcha: tok() }, "192.0.2.60");
const d2 = await post(g, { action: "order", args: order("shop-a", dp, "ORD-DUPTEST1"), captcha: tok() }, "192.0.2.60");
const dn = await sql(c, "select count(*)::int n from public.orders where code = 'ORD-DUPTEST1'");
rec("6b. Duplicate submission does not create a second order", d1.body.ok && d2.body.dup === true && dn[0].n === 1, `dup=${d2.body.dup}, rows=${dn[0].n}`);
r = await post(g, { action: "enquiry", args: { p_slug: "shop-a", p_name: "Lakshmi", p_phone: phone(), p_place: "Rattipeta", p_need: "Bridal set 24", p_qty: "2", p_when: "" }, captcha: tok() }, "192.0.2.70");
rec("H1.1 Enquiry form works through the gate", r.body.ok === true, JSON.stringify(r.body));

// 7 logins
const la = await post(g, { action: "shop_login", args: { p_code: "SHOP-001", p_pass: "shopapass1" } }, "192.0.2.10");
const lb = await post(g, { action: "shop_login", args: { p_code: "shop-b", p_pass: "SHOPBPASS2" } }, "192.0.2.11");
const ad = await post(g, { action: "admin_login", args: { p_pass: "ADMINPASS9" } }, "192.0.2.12");
const dl = await call(c, "anon", "shop_login", { p_code: "SHOP-001", p_pass: "SHOPAPASS1" });
rec("7. Shop owner and admin can log in", la.body.ok && lb.body.ok && ad.body.ok && dl.ok, `shop A via gate ${la.body.ok}, shop B ${lb.body.ok}, admin ${ad.body.ok}, old direct path ${dl.ok}`);
// 8 lockout
for (let i = 0; i < 50; i++) { await sql(c, "update public.sec_throttle set next_at = null"); await post(g, { action: "shop_login", args: { p_code: "SHOP-002", p_pass: "WRONG" + i } }, `203.0.113.${100 + (i % 10)}`); }
const wB = (await sql(c, "select public._login_wait('shop:2', '192.0.2.11') w"))[0].w;
const wA = (await sql(c, "select public._login_wait('shop:1', '192.0.2.10') w"))[0].w;
await sql(c, "update public.sec_throttle set next_at = now() where k = 'shop:2'");
const lb2 = await post(g, { action: "shop_login", args: { p_code: "SHOP-002", p_pass: "SHOPBPASS2" } }, "192.0.2.11");
const la2 = await post(g, { action: "shop_login", args: { p_code: "SHOP-001", p_pass: "SHOPAPASS1" } }, "192.0.2.10");
rec("8. Wrong passcodes cannot lock a shop owner out", wB > 0 && wB <= 30 && lb2.body.ok, `50 wrong tries on Shop B from 10 IPs: Shop B owner waits at most ${wB}s (old: up to 24h), then logs in ok=${lb2.body.ok}`);
rec("8c. One shop cannot lock out another shop", wA === 0 && la2.body.ok, `Shop A wait during the attack on Shop B: ${wA}s; Shop A login ok=${la2.body.ok}`);
for (let i = 0; i < 30; i++) { await sql(c, "update public.sec_throttle set next_at = null"); await post(g, { action: "admin_login", args: { p_pass: "BAD" + i } }, `203.0.113.${150 + (i % 6)}`); }
const wAd = (await sql(c, "select public._login_wait('admin', '192.0.2.12') w"))[0].w;
await sql(c, "update public.sec_throttle set next_at = now() where k = 'admin'");
const ad2 = await post(g, { action: "admin_login", args: { p_pass: "ADMINPASS9" } }, "192.0.2.12");
rec("8d. Platform admin login protected separately, no long lockout", wAd <= 30 && ad2.body.ok, `30 wrong admin tries: admin waits at most ${wAd}s, then logs in ok=${ad2.body.ok}`);
for (let i = 0; i < 25; i++) { await sql(c, "update public.sec_throttle set next_at = null"); await post(g, { action: "shop_login", args: { p_code: "SHOP-00" + (1 + (i % 2)), p_pass: "X" + i } }, "198.51.100.99"); }
await sql(c, "update public.sec_throttle set next_at = null where k like 'shop:%'");
r = await post(g, { action: "shop_login", args: { p_code: "SHOP-001", p_pass: "X" } }, "198.51.100.99");
rec("8b. A guessing IP is throttled across shops", r.body.err === "slow" && r.body.wait >= 10, `IP that tried 25 wrong passcodes across shops: ${JSON.stringify(r.body)}`);

// sessions
const TA = la2.body.token, TB = lb2.body.token;
let o = await call(c, "anon", "shop_orders", { p_tok: TB });
rec("12. Existing orders and dashboard keep working", o.ok && o.data.some((x: any) => x.code === "ORD-BOLD1"), `shop_orders for Shop B: ok=${o.ok}, has old order ORD-BOLD1`);
const oa = await call(c, "anon", "shop_orders", { p_tok: TA });
const upd = await call(c, "anon", "shop_update_order", { p_tok: TA, p_code: "ORD-BOLD1", p_status: "cancelled", p_pay: 0, p_mode: "" });
const meA = await call(c, "anon", "shop_me", { p_tok: TA });
const prodB = await call(c, "anon", "shop_save_products", { p_tok: TA, p_rows: [{ id: "2", name: "Hijack", price: "1" }] });
const setB = await sql(c, "select name, price from public.products where id = 2");
rec("11. Cross-shop access is rejected", !oa.data.some((x: any) => x.code === "ORD-BOLD1") && upd.err === "missing" && meA.shop.code === "SHOP-001" && prodB.err === "missing" && setB[0].price === 500,
  `Shop A token: cannot see Shop B order, cannot change it (${upd.err}), cannot edit Shop B product (${prodB.err}), settings show only SHOP-001`);
await sql(c, "update public.shop_sessions set expires_at = now() - interval '1 second' where token_hash = public._h($1)", [TA]);
o = await call(c, "anon", "shop_orders", { p_tok: TA });
rec("9. Expired session is rejected", o.ok === false && o.err === "expired", JSON.stringify(o));
await call(c, "anon", "shop_logout", { p_tok: TB });
o = await call(c, "anon", "shop_orders", { p_tok: TB });
rec("10. Revoked (logged-out) session is rejected, replay fails", o.err === "expired", JSON.stringify(o));
const fake = await call(c, "anon", "shop_orders", { p_tok: "T" + "0".repeat(32) });
const adm = await call(c, "anon", "admin_shops", { p_tok: TA });
rec("10b. Invalid tokens and shop token on admin are rejected", fake.err === "expired" && adm.err === "expired", `made-up token: ${fake.err}; shop token used on admin_shops: ${adm.err}`);
const u1 = await call(c, "anon", "gate_place_order", { p_ip: "1.2.3.4", ...order() });
const u2 = await call(c, "anon", "gate_shop_login", { p_ip: "1.2.3.4", p_code: "SHOP-001", p_pass: "x" });
const u3 = await call(c, "authenticated", "_shop_login", { p_code: "SHOP-001", p_pass: "x", p_ip: "1.2.3.4" });
rec("Unauthorized RPC access is refused", [u1, u2, u3].every((x: any) => /permission denied/.test(x.sqlerror || "")), "public key cannot call gate_* or internal login functions");
await c.query(await Deno.readTextFile("../20261206_phase1_enforce.sql"));
const e1 = await call(c, "anon", "place_order", order());
const e2 = await call(c, "anon", "shop_login", { p_code: "SHOP-001", p_pass: "SHOPAPASS1" });
const e3 = await post(g, { action: "order", args: order(), captcha: tok() }, "192.0.2.80");
rec("Enforce step: direct calls blocked, gate still works", /permission denied/.test(e1.sqlerror) && /permission denied/.test(e2.sqlerror) && e3.body.ok, `direct order denied, direct login denied, gate order ok=${e3.body.ok}`);
await c.query(await Deno.readTextFile("../20261206_phase1_enforce_down.sql"));
const e4 = await call(c, "anon", "shop_login", { p_code: "SHOP-001", p_pass: "SHOPAPASS1" });
rec("Enforce rollback restores the old path", e4.ok === true, `direct shop_login after rollback ok=${e4.ok}`);
print("MANASHOPS");
await Deno.writeTextFile("manashops_results.json", JSON.stringify(results, null, 1));
await c.end();
