// Phase 1 staging tests. Runs against the LOCAL staging Postgres only (socket /tmp/stg). Never production.
import pg from "npm:pg@8";
import { makeHandler, turnstileVerifier, type Route } from "../functions/praavi-gate/gate_core.ts";

export async function db(name: string) {
  const c = new pg.Client({ host: "/tmp/stg", port: 54329, user: "postgres", database: name });
  await c.connect(); return c;
}
// Call a SQL function as a given role (like PostgREST does), with named arguments.
export async function call(c: pg.Client, role: string, fn: string, args: Record<string, unknown> = {}) {
  const keys = Object.keys(args), vals: unknown[] = [];
  const parts = keys.map((k, i) => {
    const v = args[k]; const obj = typeof v === "object" && v !== null;
    vals.push(obj ? JSON.stringify(v) : v);
    return `${k} => $${i + 1}${obj ? "::jsonb" : ""}`;
  });
  await c.query("begin"); await c.query(`set local role ${role}`);
  try { const r = await c.query(`select public.${fn}(${parts.join(", ")}) as r`, vals); await c.query("commit"); return r.rows[0].r; }
  catch (e) { await c.query("rollback"); return { sqlerror: String((e as Error).message) }; }
}
// Fake Cloudflare siteverify that behaves like Cloudflare's documented test secrets:
// token "PASS-*" = valid, "DUP-*" = already spent at Cloudflare, anything else = invalid.
export const fakeCloudflare: typeof fetch = async (_u, init) => {
  const f = init!.body as FormData; const t = String(f.get("response"));
  const ok = t.startsWith("PASS-"), dup = t.startsWith("DUP-");
  return new Response(JSON.stringify({ success: ok, "error-codes": ok ? [] : dup ? ["timeout-or-duplicate"] : ["invalid-input-response"] }));
};
export function gate(c: pg.Client, routes: Record<string, Route>, secret: string | undefined = "test-secret") {
  return makeHandler(routes, {
    rpc: async (fn, args) => { const r = await call(c, "service_role", fn, args); return r && (r as any).sqlerror ? { data: null, error: r } : { data: r, error: null }; },
    verify: turnstileVerifier(secret, [], fakeCloudflare),
  }, { origins: ["https://example.test"] });
}
export async function post(h: (r: Request) => Promise<Response>, body: unknown, ip = "203.0.113.10", extra: Record<string, string> = {}) {
  const r = await h(new Request("https://gate.test/", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": ip, ...extra }, body: JSON.stringify(body) }));
  return { status: r.status, body: await r.json() };
}
export const results: { n: string; status: "PASS" | "FAIL" | "NOT TESTED"; ev: string }[] = [];
export function rec(n: string, pass: boolean, ev: string) { results.push({ n, status: pass ? "PASS" : "FAIL", ev }); }
export function nt(n: string, ev: string) { results.push({ n, status: "NOT TESTED", ev }); }
let k = 0; export const tok = (p = "PASS") => `${p}-${Date.now()}-${++k}-${"x".repeat(30)}`;
export const phone = () => String(6 + Math.floor(Math.random() * 4)) + String(Math.floor(Math.random() * 1e9)).padStart(9, "0");
export async function sql(c: pg.Client, q: string, v: unknown[] = []) { return (await c.query(q, v)).rows; }
export function print(title: string) {
  console.log("\n=== " + title + " ===");
  for (const r of results) console.log(`${r.status.padEnd(10)} ${r.n} :: ${r.ev}`);
}
