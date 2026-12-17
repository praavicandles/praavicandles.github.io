// Gives a shop its own free address on this Vercel project: <shop-link>-manashops.vercel.app.
// Only for a signed-in admin.
// Needs the project setting VERCEL_TOKEN (a Vercel access token made by the owner). No token = "setup".
const SB_URL = "https://bukxbchcxbgvujlxvyin.supabase.co";
const SB_KEY = "sb_publishable_K76zTZ3fc-xVWwz_9cNffw_iXKQz19c";
const PROJECT = process.env.VERCEL_PROJECT_ID || "prj_A7NqubtyoGxMPhOGsyih9A0Ce9Zt";
const TEAM = process.env.VERCEL_TEAM_ID || "team_O54zYdVW8plaj2PoGB1JT1mj";

module.exports = async (req, res) => {
  const out = (code, body) => { res.setHeader("Cache-Control", "no-store"); res.status(code).json(body); };
  if (req.method !== "POST") return out(405, { ok: false, err: "method" });
  let b = req.body; if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  const tok = String(b?.tok || ""), slug = String(b?.slug || "").toLowerCase();
  if (!/^A[0-9a-f]{32}$/.test(tok)) return out(401, { ok: false, err: "expired" });
  if (!/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug)) return out(400, { ok: false, err: "slug" });
  try {
    const r = await fetch(SB_URL + "/rest/v1/rpc/admin_check", { method: "POST", headers: { apikey: SB_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ p_tok: tok }) });
    if ((await r.json()) !== true) return out(401, { ok: false, err: "expired" });
  } catch (e) { return out(502, { ok: false, err: "server" }); }
  const VT = String(process.env.VERCEL_TOKEN || "").trim();
  if (!VT) return out(200, { ok: false, err: "setup", why: "no-token" });
  const api = (path, opt = {}) => fetch(`https://api.vercel.com${path}${path.includes("?") ? "&" : "?"}teamId=${TEAM}`, { ...opt, headers: { Authorization: "Bearer " + VT, "Content-Type": "application/json" } });
  const chk = await api(`/v9/projects/${PROJECT}`).catch(() => null);
  // "why" says what Vercel answered (never the token itself), so a setup failure can be fixed
  if (!chk || !chk.ok) {
    const j = chk ? await chk.json().catch(() => ({})) : {};
    return out(200, { ok: false, err: "setup", why: chk ? `${chk.status} ${j?.error?.code || ""}`.trim() : "request-failed", clean: /^[A-Za-z0-9_-]+$/.test(VT) });
  }
  const tried = [];
  for (const name of [slug.replace(/-manashops$/, "") + "-manashops"]) {
    const domain = name + ".vercel.app"; tried.push(domain);
    const r = await api(`/v10/projects/${PROJECT}/domains`, { method: "POST", body: JSON.stringify({ name: domain }) }).catch(() => null);
    if (r && r.ok) return out(200, { ok: true, site: "https://" + domain });
    const j = r ? await r.json().catch(() => ({})) : {};
    const mine = await api(`/v9/projects/${PROJECT}/domains/${domain}`).catch(() => null); // already ours?
    if (mine && mine.ok) return out(200, { ok: true, site: "https://" + domain });
    void j;
  }
  return out(200, { ok: false, err: "taken", tried });
};
