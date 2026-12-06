// Security gate shared by praavi-gate and shop-gate (Phase 1, Dec 2026).
// Public order forms and owner/admin logins go through here instead of calling the database directly:
//  - order forms must carry a Cloudflare Turnstile token, checked on the server (never trusted from the browser)
//  - each token works once (Cloudflare check + our own used-token list)
//  - the client IP comes only from the trusted proxy header, then the database applies per-IP limits
//  - anything unexpected fails closed (the order is NOT saved)
export type Kind = "text" | "int" | "json";
export interface Route { fn: string; captcha?: string; args: Record<string, Kind> }
export interface Deps {
  rpc(fn: string, args: Record<string, unknown>): Promise<{ data: unknown; error: unknown }>;
  verify(token: string, ip: string | null, action: string): Promise<{ ok: boolean; reason?: string }>;
}
export interface Opts { origins: string[] }

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const IPV6 = /^[0-9a-fA-F:]{2,39}$/;
// Only headers set by Supabase's edge proxy (Cloudflare) are used. X-Forwarded-For can be typed by anyone, so it is ignored.
export function clientIp(h: Headers): { ip: string | null; src: string } {
  for (const name of ["cf-connecting-ip", "x-real-ip"]) {
    const v = (h.get(name) || "").trim();
    if (IPV4.test(v) || (v.includes(":") && IPV6.test(v))) return { ip: v.toLowerCase(), src: name };
  }
  return { ip: null, src: "none" };
}

export async function sha256(s: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function pick(spec: Record<string, Kind>, raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const a = raw as Record<string, unknown>, out: Record<string, unknown> = {};
  for (const [k, kind] of Object.entries(spec)) {
    const v = a[k];
    if (v === undefined || v === null) continue;
    if (kind === "text") { if (typeof v !== "string" && typeof v !== "number") return null; const s = String(v); if (s.length > 2000) return null; out[k] = s; }
    else if (kind === "int") { const n = Number(v); if (!Number.isInteger(n) || Math.abs(n) > 1e9) return null; out[k] = n; }
    else { if (!Array.isArray(v) || JSON.stringify(v).length > 20000) return null; out[k] = v; }
  }
  return out;
}

export function makeHandler(routes: Record<string, Route>, deps: Deps, opts: Opts) {
  return async (req: Request): Promise<Response> => {
    const origin = req.headers.get("origin") || "";
    const cors: Record<string, string> = {
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Vary": "Origin",
    };
    if (opts.origins.includes(origin)) cors["Access-Control-Allow-Origin"] = origin;
    const json = (b: unknown, status = 200) =>
      new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });

    if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
    if (req.method !== "POST") return json({ ok: false, err: "method" }, 405);
    const len = Number(req.headers.get("content-length") || "0");
    if (len > 64_000) return json({ ok: false, err: "size" }, 413);

    let body: { action?: unknown; args?: unknown; captcha?: unknown };
    try { const t = await req.text(); if (t.length > 64_000) return json({ ok: false, err: "size" }, 413); body = JSON.parse(t); }
    catch { return json({ ok: false, err: "bad_request" }, 400); }

    const { ip, src } = clientIp(req.headers);
    if (body.action === "whoami") return json({ ok: true, ip_found: ip !== null, ip_source: src }); // safe check after deploy, never shows the IP

    const route = typeof body.action === "string" ? routes[body.action] : undefined;
    if (!route) return json({ ok: false, err: "action" }, 400);
    const args = pick(route.args, body.args);
    if (!args) return json({ ok: false, err: "bad_request" }, 400);

    if (route.captcha) {
      const tok = typeof body.captcha === "string" ? body.captcha : "";
      if (tok.length < 20 || tok.length > 2048) return json({ ok: false, err: "captcha", why: "missing" }, 403);
      const once = await deps.rpc("gate_token_once", { p_h: await sha256(tok) });
      if (once.error) return json({ ok: false, err: "server" }, 503);
      if (once.data !== true) return json({ ok: false, err: "captcha", why: "reused" }, 403);
      let v: { ok: boolean; reason?: string };
      try { v = await deps.verify(tok, ip, route.captcha); } catch { v = { ok: false, reason: "unavailable" }; }
      if (!v.ok) return json({ ok: false, err: "captcha", why: v.reason || "invalid" }, v.reason === "unavailable" ? 503 : 403);
    }

    const r = await deps.rpc(route.fn, { p_ip: ip ?? "", ...args });
    if (r.error) return json({ ok: false, err: "server" }, 500);
    return json(r.data);
  };
}

// Cloudflare Turnstile server check. Fails closed: no secret, network error or timeout = not verified.
export function turnstileVerifier(secret: string | undefined, hostnames: string[], fetchFn: typeof fetch = fetch) {
  return async (token: string, ip: string | null, action: string) => {
    if (!secret) return { ok: false, reason: "unavailable" };
    const form = new FormData();
    form.append("secret", secret); form.append("response", token);
    if (ip) form.append("remoteip", ip);
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
    try {
      const r = await fetchFn("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form, signal: ctl.signal });
      if (!r.ok) return { ok: false, reason: "unavailable" };
      const j = await r.json() as { success?: boolean; action?: string; hostname?: string; "error-codes"?: string[] };
      const codes = j["error-codes"] || [];
      // A wrong or missing secret is a server setup problem, not the visitor's fault: answer 503 so it shows up at once.
      if (codes.includes("invalid-input-secret") || codes.includes("missing-input-secret")) return { ok: false, reason: "unavailable" };
      if (!j.success) return { ok: false, reason: codes.includes("timeout-or-duplicate") ? "reused" : "invalid" };
      if (j.action && j.action !== action) return { ok: false, reason: "action" };
      if (hostnames.length && j.hostname && !hostnames.includes(j.hostname)) return { ok: false, reason: "hostname" };
      return { ok: true };
    } catch { return { ok: false, reason: "unavailable" }; }
    finally { clearTimeout(t); }
  };
}
