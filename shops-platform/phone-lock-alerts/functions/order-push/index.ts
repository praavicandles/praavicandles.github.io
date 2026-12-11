// order-push: sends "new order" alerts to the shop owner's phones (Firebase Cloud Messaging, HTTP v1).
// Called only by the database trigger _order_push_hook (header x-push-key). Deploy with "Verify JWT" OFF.
// Secrets (Supabase > Edge Functions > Secrets):
//   ORDER_PUSH_KEY        same random value as Vault secret order_push_key
//   FCM_SERVICE_ACCOUNT   the whole Firebase service-account JSON (Project settings > Service accounts > Generate new private key)
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase automatically.
// The alert shows only the order number and amount: no customer name, phone or address leaves the database.

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const KEY = Deno.env.get("ORDER_PUSH_KEY") ?? "";

type SA = { client_email: string; private_key: string; project_id: string };
let cached: { token: string; exp: number } | null = null;

function b64url(b: ArrayBuffer | Uint8Array | string): string {
  const bytes = typeof b === "string" ? new TextEncoder().encode(b) : new Uint8Array(b);
  let s = ""; for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function googleToken(sa: SA): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cached && cached.exp > now + 60) return cached.token;
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = b64url(JSON.stringify({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(head + "." + body));
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: head + "." + body + "." + b64url(sig) }) });
  const j = await r.json();
  if (!j.access_token) throw new Error("google token: " + r.status);
  cached = { token: j.access_token, exp: now + (j.expires_in ?? 3600) };
  return cached.token;
}

async function rpc(fn: string, args: unknown) {
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: "POST",
    headers: { apikey: SRK, Authorization: `Bearer ${SRK}`, "Content-Type": "application/json" }, body: JSON.stringify(args) });
  return r.ok ? r.json() : null;
}

function same(a: string, b: string) { // constant-time compare
  if (!a || a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

Deno.serve(async (req) => {
  if (req.method !== "POST" || !KEY || !same(req.headers.get("x-push-key") ?? "", KEY)) return new Response("no", { status: 401 });
  let sa: SA;
  try { sa = JSON.parse(Deno.env.get("FCM_SERVICE_ACCOUNT") ?? ""); } catch { return new Response("not set up", { status: 503 }); }
  const { order } = await req.json().catch(() => ({ order: null }));
  if (!Number.isInteger(order)) return new Response("bad", { status: 400 });

  const t = await rpc("_push_targets", { p_order: order });
  if (!t?.ok || !t.tokens?.length) return Response.json({ sent: 0 });

  const rs = (n: number) => "₹" + Number(n || 0).toLocaleString("en-IN");
  const title = t.kind === "custom" ? "🎁 కొత్త custom order" : "🛒 కొత్త order";
  const body = `${t.code} · ${rs(t.total)}` + (t.count > 1 ? ` · మొత్తం ${t.count} కొత్త orders` : "");
  const access = await googleToken(sa);
  const dead: string[] = [];
  let sent = 0;
  await Promise.all((t.tokens as string[]).map(async (tok) => {
    const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, { method: "POST",
      headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
      body: JSON.stringify({ message: { token: tok,
        notification: { title, body },
        data: { kind: "order", code: String(t.code), count: String(t.count) },
        android: { priority: "HIGH", notification: { channel_id: "orders", notification_count: t.count, tag: "new-orders", sound: "default" } } } }) });
    if (r.ok) { sent++; return; }
    const e = await r.json().catch(() => ({}));
    const code = e?.error?.details?.find?.((d: { errorCode?: string }) => d.errorCode)?.errorCode ?? e?.error?.status;
    if (r.status === 404 || code === "UNREGISTERED") dead.push(tok);
  }));
  if (dead.length) await rpc("_push_drop", { p_tokens: dead });
  return Response.json({ sent, dropped: dead.length });
});
