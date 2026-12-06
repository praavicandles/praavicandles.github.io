// shop-gate: Turnstile + IP limits in front of every shop's public order forms, the shop owner login and the platform admin login.
// Secrets (set in Supabase > Edge Functions > Secrets): TURNSTILE_SECRET. SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are built in.
import { createClient } from "npm:@supabase/supabase-js@2";
import { makeHandler, turnstileVerifier, type Route } from "./gate_core.ts";

const routes: Record<string, Route> = {
  order: { fn: "gate_place_order", captcha: "order", args: { p_slug: "text", p_code: "text", p_name: "text", p_phone: "text", p_addr: "text", p_note: "text", p_items: "json", p_pay: "text", p_coupon: "text" } },
  enquiry: { fn: "gate_place_enquiry", captcha: "enquiry", args: { p_slug: "text", p_name: "text", p_phone: "text", p_place: "text", p_need: "text", p_qty: "text", p_when: "text" } },
  shop_login: { fn: "gate_shop_login", args: { p_code: "text", p_pass: "text" } },
  admin_login: { fn: "gate_admin_login", args: { p_pass: "text" } },
};
// Shop sites live on manashops.vercel.app and on each shop's own free *.vercel.app name. Add new shop hostnames here
// and in the Cloudflare Turnstile widget when a shop gets its own name.
const HOSTS = ["manashops.vercel.app", "riyasbangles-studio.vercel.app", "riyas-bangles-studio.vercel.app", "riyabangles-studio.vercel.app", "riyasbanglesstudio.vercel.app", "riyas-bangles-studio-manashops.vercel.app"];
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const handler = makeHandler(routes, {
  rpc: async (fn, args) => { const { data, error } = await sb.rpc(fn, args); return { data, error }; },
  verify: turnstileVerifier(Deno.env.get("TURNSTILE_SECRET"), HOSTS),
}, { origins: HOSTS.map((h) => "https://" + h) });
Deno.serve(handler);
