// praavi-gate: Turnstile + IP limits in front of Praavi's public order forms and the owner login.
// Secrets (set in Supabase > Edge Functions > Secrets): TURNSTILE_SECRET. SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are built in.
import { createClient } from "npm:@supabase/supabase-js@2";
import { makeHandler, turnstileVerifier, type Route } from "./gate_core.ts";

const routes: Record<string, Route> = {
  order: { fn: "gate_place_order", captcha: "order", args: { p_code: "text", p_name: "text", p_phone: "text", p_addr: "text", p_note: "text", p_items: "json", p_pay: "text", p_coupon: "text" } },
  custom: { fn: "gate_place_custom", captcha: "custom", args: { p_code: "text", p_name: "text", p_phone: "text", p_note: "text" } },
  enquiry: { fn: "gate_place_enquiry", captcha: "enquiry", args: { p_code: "text", p_name: "text", p_phone: "text", p_addr: "text", p_product: "text", p_qty: "int", p_specs: "text", p_needed: "text" } },
  track: { fn: "gate_track_order", captcha: "track", args: { p_code: "text", p_phone: "text" } },
  login: { fn: "gate_owner_login", args: { p_pass: "text" } },
};
const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const handler = makeHandler(routes, {
  rpc: async (fn, args) => { const { data, error } = await sb.rpc(fn, args); return { data, error }; },
  verify: turnstileVerifier(Deno.env.get("TURNSTILE_SECRET"), ["praavicandles.github.io"]),
}, { origins: ["https://praavicandles.github.io"] });
Deno.serve(handler);
