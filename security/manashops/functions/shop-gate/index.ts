// shop-gate: Turnstile + IP limits in front of every shop's public order forms, order tracking, the shop owner login and the platform admin login.
// Secrets (set in Supabase > Edge Functions > Secrets): TURNSTILE_SECRET. SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are built in.
import { createClient } from "npm:@supabase/supabase-js@2";
import { makeHandler, turnstileVerifier, type Route } from "./gate_core.ts";

const routes: Record<string, Route> = {
  order: { fn: "gate_place_order", captcha: "order", args: { p_slug: "text", p_code: "text", p_name: "text", p_phone: "text", p_addr: "text", p_note: "text", p_items: "json", p_pay: "text", p_coupon: "text" } },
  enquiry: { fn: "gate_place_enquiry", captcha: "enquiry", args: { p_slug: "text", p_name: "text", p_phone: "text", p_place: "text", p_need: "text", p_qty: "text", p_when: "text" } },
  track: { fn: "gate_track_order", captcha: "track", args: { p_slug: "text", p_code: "text", p_phone: "text" } },
  shop_login: { fn: "gate_shop_login", args: { p_code: "text", p_pass: "text" } },
  admin_login: { fn: "gate_admin_login", args: { p_pass: "text" } },
};
// Fixed hostnames (main site + Riya's extra free names). A shop's own free name (<shop>.vercel.app, saved in the
// shop's settings as "site") is allowed automatically. Test copies (Vercel previews of the manashops project) too.
const HOSTS = ["manashops.vercel.app", "riyasbangles-studio.vercel.app", "riyas-bangles-studio.vercel.app", "riyabangles-studio.vercel.app", "riyasbanglesstudio.vercel.app", "riyas-bangles-studio-manashops.vercel.app"];
const PREVIEW = /^manashops-git-(new-shop-form|order-tracking-manashops|owner-app-shared)-dinesh-b03a\.vercel\.app$/; // test copies; remove after going live
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const rpc = async (fn: string, args: Record<string, unknown>) => { const { data, error } = await sb.rpc(fn, args); return { data, error }; };
const known = new Map<string, { ok: boolean; at: number }>();
async function hostOk(host: string): Promise<boolean> {
  if (HOSTS.includes(host) || PREVIEW.test(host)) return true;
  if (!/^[a-z0-9-]{1,63}\.vercel\.app$/.test(host)) return false;
  const c = known.get(host); if (c && Date.now() - c.at < 300_000) return c.ok;
  const { data, error } = await rpc("shop_slug_for_host", { p_host: host });
  const ok = !error && typeof data === "string" && data.length > 0;
  if (!error) { if (known.size > 500) known.clear(); known.set(host, { ok, at: Date.now() }); }
  return ok;
}
const secret = Deno.env.get("TURNSTILE_SECRET");
Deno.serve(async (req) => {
  const origin = req.headers.get("origin") || "";
  const host = origin.startsWith("https://") ? origin.slice(8).toLowerCase() : "";
  const allowed = host && (await hostOk(host).catch(() => false)) ? [host] : [];
  const handler = makeHandler(routes, { rpc, verify: turnstileVerifier(secret, HOSTS.concat(allowed)) },
    { origins: HOSTS.map((h) => "https://" + h).concat(allowed.map((h) => "https://" + h)) });
  return handler(req);
});
