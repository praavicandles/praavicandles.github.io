// Error alerts (Sentry): errors only, no personal data. Tagged with page and shop (slug on shop pages, Shop ID after login).
(function () {
  const seg = (location.pathname.split("/").filter(Boolean)[0] || "").toLowerCase();
  const page = ["app", "admin", "privacy", "bill"].includes(seg) ? seg : (seg ? "shop" : "home");
  window.sentryOnLoad = function () {
    Sentry.init({ sendDefaultPii: false });
    Sentry.setTag("app", "manashops-" + page);
    const sl = page === "shop" ? seg : (new URLSearchParams(location.search).get("s") || "");
    if (sl) Sentry.setTag("shop_slug", sl.replace(/[^a-z0-9-]/g, ""));
  };
  const sc = document.createElement("script");
  sc.src = "https://js.sentry-cdn.com/befab0135d01512af48b32bf91b03a06.min.js"; sc.crossOrigin = "anonymous";
  document.head.appendChild(sc);
})();
// Shared by the shop website, the shop Orders app and the admin dashboard.
const SB_URL = "https://bukxbchcxbgvujlxvyin.supabase.co";
const SB_KEY = "sb_publishable_K76zTZ3fc-xVWwz_9cNffw_iXKQz19c";
// a logo/photo address we accept: our own /logos/ files or the shop-images storage folder
const IMG_OK = /^(\/logos\/[A-Za-z0-9._-]+|https:\/\/bukxbchcxbgvujlxvyin\.supabase\.co\/storage\/v1\/object\/public\/shop-images\/[A-Za-z0-9\/._-]+)$/;
// Security (Phase 1): public order forms and logins go through the "shop-gate" server check.
// Orders/enquiries carry a Cloudflare Turnstile token; logins get per-IP limits. GATE_ON stays false until shop-gate is deployed.
const GATE_ON = true;
const TS_SITEKEY = "0x4AAAAAAGiPeD1My6H261f6"; // public Turnstile site key (the secret key lives only on the server)
const GATED = { place_order: "order", place_enquiry: "enquiry", track_order: "track", shop_login: "shop_login", admin_login: "admin_login", admin_mfa: "admin_mfa" };
const NEEDS_CAPTCHA = { order: 1, enquiry: 1, track: 1 };
let tsLoading = null, tsWidget = null;
function tsLoad() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  return tsLoading || (tsLoading = new Promise((res, rej) => {
    const sc = document.createElement("script");
    sc.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"; sc.async = true;
    sc.onload = () => res(window.turnstile); sc.onerror = () => { tsLoading = null; rej(new Error("captcha load")); };
    document.head.appendChild(sc);
  }));
}
// Speed: get the one-time token in the background while the customer is on the form, so "Place Order" does not wait.
// A token lives 5 minutes and works once; we use one only if it is under 4 minutes old, else we get a fresh one.
let tsPre = null, gateWarm = false;
function tsWarm(action) {
  if (!GATE_ON) return;
  if (!gateWarm) { gateWarm = true; fetch(`${SB_URL}/functions/v1/shop-gate`, { method: "POST", headers: { apikey: SB_KEY, "Content-Type": "application/json" }, body: '{"action":"whoami"}' }).catch(() => {}); }
  if (tsPre && tsPre.action === action && Date.now() - tsPre.at < 240000) return;
  const at = Date.now(), p = tsMake(action).catch(() => "");
  tsPre = { action, at, p }; p.then(t => { if (!t && tsPre && tsPre.at === at) tsPre = null; });
}
async function tsToken(action) {
  if (tsPre && tsPre.action === action && Date.now() - tsPre.at < 240000) { const p = tsPre.p; tsPre = null; const t = await p; if (t) return t; }
  tsPre = null; return tsMake(action);
}
async function tsMake(action) {
  // A fresh one-time token for every try. Usually invisible; a small box shows only if Cloudflare wants a click.
  const ts = await tsLoad();
  let box = document.getElementById("ts-box");
  if (!box) { box = document.createElement("div"); box.id = "ts-box"; box.style.cssText = "position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:9999"; document.body.appendChild(box); }
  if (tsWidget !== null) { try { ts.remove(tsWidget); } catch (e) {} tsWidget = null; }
  return await new Promise(res => {
    const t = setTimeout(() => res(""), 60000);
    tsWidget = ts.render(box, { sitekey: TS_SITEKEY, action, appearance: "interaction-only",
      callback: tok => { clearTimeout(t); res(tok); }, "error-callback": () => { clearTimeout(t); res(""); } });
  });
}
async function gateCall(action, args, tries) {
  for (let i = 0; i < tries; i++) {
    try {
      let captcha = "";
      if (NEEDS_CAPTCHA[action]) { captcha = await tsToken(action).catch(() => ""); if (!captcha) return { ok: false, err: "captcha" }; }
      const r = await fetch(`${SB_URL}/functions/v1/shop-gate`, {
        method: "POST", headers: { apikey: SB_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ action, args: args || {}, captcha }),
      });
      const j = await r.json().catch(() => null);
      if (j && j.ok !== undefined) {
        if (j.shop && j.shop.code && window.Sentry && Sentry.setTag) Sentry.setTag("shop_id", j.shop.code);
        return j;                                  // includes captcha / busy / slow answers
      }
      if (i === tries - 1) return { ok: false, err: "server", status: r.status };
    } catch (e) { if (i === tries - 1) return { ok: false, err: "network" }; await new Promise(r => setTimeout(r, 800)); }
  }
}
async function rpc(fn, args, tries = 2) {
  if (GATE_ON && GATED[fn]) return gateCall(GATED[fn], args, tries);
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(`${SB_URL}/rest/v1/rpc/${fn}`, {
        method: "POST",
        headers: { apikey: SB_KEY, "Content-Type": "application/json" },
        body: JSON.stringify(args || {}),
      });
      if (!r.ok) { if (i === tries - 1) return { ok: false, err: "server", status: r.status }; continue; }
      const j = await r.json();
      if (j && j.shop && j.shop.code && window.Sentry && Sentry.setTag) Sentry.setTag("shop_id", j.shop.code);
      return j;
    } catch (e) { if (i === tries - 1) return { ok: false, err: "network" }; await new Promise(r => setTimeout(r, 800)); }
  }
}
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const rs = n => "₹" + Number(n || 0).toLocaleString("en-IN");
function toast(msg, ms = 2400) {
  let t = $("#toast"); if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
  t.innerHTML = msg; t.classList.add("show"); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove("show"), ms);
}
function fmtDate(d) { if (!d) return ""; const x = new Date(d); return x.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); }
function fmtTime(d) { const x = new Date(d); return x.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }); } // India time with the clock time
function daysLeft(d) { if (!d) return null; const a = new Date(d + "T23:59:59+05:30"); return Math.ceil((a - Date.now()) / 864e5); }
// placeholder art when a product has no photo: soft gradient + initials
function ph(name, color) {
  const c = color || "#8e1b4a"; const init = esc(String(name || "?").trim().split(/\s+/).slice(0, 2).map(w => w[0]).join("").toUpperCase());
  return "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 300'><defs><linearGradient id='g' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${c}' stop-opacity='.16'/><stop offset='1' stop-color='${c}' stop-opacity='.42'/></linearGradient></defs><rect width='300' height='300' fill='url(#g)'/><circle cx='150' cy='150' r='78' fill='none' stroke='${c}' stroke-opacity='.35' stroke-width='14'/><text x='150' y='166' font-family='Georgia,serif' font-size='48' text-anchor='middle' fill='${c}'>${init}</text></svg>`);
}
// Sample bangle pictures for the demo shop, drawn in the browser (no image files).
const DEMO = {
  "red-glass": [["#b01428","#d6283c","#960a1e"], "#fff0ec", "#fad7d2", null, "#ffd778"],
  "green-glass": [["#14783c","#289650","#0a6432"], "#ecfaf0", "#cdecd7", null, "#ffd778"],
  "bridal-gold": [["#c99628","#e1b446","#b4821e"], "#fff6e6", "#f5debe", "#be1432", null],
  "silk-thread": [["#7828a0","#e65a8c","#2878c8"], "#f6f0fc", "#e4d7f5", "#ffd25a", null],
  "lac-kundan": [["#961923","#a8202c"], "#fff0e6", "#f0d2c3", "#3caa78", "#ffdc82"],
  "kids-color": [["#ff783c","#3ca0e6","#f0c828","#78c85a"], "#f0f8ff", "#d7e8fa", null, null],
  "oxidised": [["#6e6e73","#8c8c91"], "#f2f2f4", "#dcdce2", "#28282d", null],
  "pearl-set": [["#d9cfbd","#cbbda5"], "#faf4f0", "#ecded6", "#ffffff", null],
};
function demoSvg(key) {
  const d = DEMO[key]; if (!d) return null; const [cols, c1, c2, dots, stripe] = d, n = cols.length, w = n < 3 ? 23 : 17;
  let g = `<defs><linearGradient id='b' x2='0' y2='1'><stop stop-color='${c1}'/><stop offset='1' stop-color='${c2}'/></linearGradient><filter id='s'><feGaussianBlur stdDeviation='8'/></filter></defs><rect width='400' height='400' fill='url(#b)'/>`;
  cols.forEach((col, i) => {
    const off = (i - (n - 1) / 2) * 35, cx = Math.round(200 + off), cy = Math.round(200 + off * .35), r = 115 - i * 3, C = 2 * Math.PI * r;
    g += `<circle cx='${cx + 8}' cy='${cy + 16}' r='${r}' fill='none' stroke='#000' stroke-opacity='.18' stroke-width='${w}' filter='url(#s)'/><circle cx='${cx}' cy='${cy}' r='${r}' fill='none' stroke='${col}' stroke-width='${w}'/>`;
    g += `<circle cx='${cx}' cy='${cy}' r='${Math.round(r - w * .2)}' fill='none' stroke='#fff' stroke-opacity='.5' stroke-width='${Math.round(w * .25)}' stroke-linecap='round' stroke-dasharray='${Math.round(C * .27)} 999' transform='rotate(200 ${cx} ${cy})'/>`;
    if (stripe) g += `<circle cx='${cx}' cy='${cy}' r='${r}' fill='none' stroke='${stripe}' stroke-width='${Math.round(w * .24)}' stroke-linecap='round' stroke-dasharray='0 ${(C / 30).toFixed(2)}'/>`;
    if (dots) g += `<circle cx='${cx}' cy='${cy}' r='${r}' fill='none' stroke='${dots}' stroke-width='${Math.round(w * .42)}' stroke-linecap='round' stroke-dasharray='0 ${(C / 18).toFixed(2)}'/>`;
  });
  return "data:image/svg+xml;utf8," + encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 400'>${g}</svg>`);
}
function pimg(p, color) { const m = /^\/demo\/([a-z-]+)\.svg$/.exec(p.img || ""); return (m && demoSvg(m[1])) || p.img || ph(p.name, color); }
// Shop page fixes: side padding in the header, and hide the product box while the cart is open.
if (document.querySelector(".wrap.hd")) document.head.insertAdjacentHTML("beforeend", "<style>.wrap.hd{padding-left:16px;padding-right:16px}body:has(#cart.on) #pv{display:none}</style>");
// Privacy link in the shop footer (page: /privacy?s=<shop-link>)
if (document.querySelector("footer #fname")) {
  const sl = (new URLSearchParams(location.search).get("s") || location.pathname.split("/").filter(Boolean)[0] || "").toLowerCase().replace(/[^a-z0-9-]/g, "");
  document.querySelector("footer .wrap").insertAdjacentHTML("beforeend", ` · <a href="/privacy?s=${sl}" style="color:inherit">Privacy</a>`);
}
