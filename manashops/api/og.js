// GET /api/og?s=<shop-link>  ->  1200x630 JPEG card (~200 KB, small enough for WhatsApp) for WhatsApp / Facebook link previews.
// Built from the shop's own data (name, tagline, Telugu line, colour, logo, product photos), so every
// shop gets its own card automatically. Read-only: it only calls the public shop_public RPC.
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
import { card, SIZE } from "./_card.js";
import { decode as pngDecode } from "fast-png";
import jpeg from "jpeg-js";

const SB_URL = "https://bukxbchcxbgvujlxvyin.supabase.co";
const SB_KEY = "sb_publishable_K76zTZ3fc-xVWwz_9cNffw_iXKQz19c"; // public key, same as the website uses

// @vercel/og's Node build expects CommonJS globals; harfbuzz (Telugu shaping) finds hb.wasm via __dirname.
const req = createRequire(import.meta.url);
const ogReq = createRequire(req.resolve("@vercel/og"));
globalThis.require ??= req;
globalThis.__dirname ??= path.dirname(ogReq.resolve("harfbuzzjs/hb.wasm"));
const { ImageResponse } = await import("@vercel/og");

const here = path.dirname(new URL(import.meta.url).pathname);
const font = f => fs.readFileSync(path.join(here, "fonts", f));
const FONTS = [
  { name: "Playfair", data: font("playfair-700.woff"), weight: 700, style: "normal" },
  { name: "Inter", data: font("inter-700.woff"), weight: 700, style: "normal" },
  { name: "Telugu", data: font("telugu-600.woff"), weight: 600, style: "normal" },
];

async function get(url, ms = 4000, init) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try { return await fetch(url, { ...init, signal: ac.signal }); } finally { clearTimeout(t); }
}

// Card images must be PNG or JPEG; anything else (e.g. a .webp logo) is tried as a .png twin, then skipped.
async function asDataUrl(url) {
  for (const u of /\.webp($|\?)/i.test(url) ? [url.replace(/\.webp($|\?)/i, ".png$1")] : [url]) {
    try {
      const r = await get(u, 5000);
      if (!r.ok) continue;
      const type = (r.headers.get("content-type") || "").split(";")[0];
      if (!/^image\/(png|jpe?g)$/.test(type)) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > 6 * 1024 * 1024) continue;
      return `data:${type};base64,${buf.toString("base64")}`;
    } catch { /* skip this image */ }
  }
  return null;
}

// A logo kept in this site's own /logos folder is read from disk (bundled with the function),
// using its .png twin because the card can't draw .webp.
function localImage(p) {
  if (!/^\/logos\/[a-z0-9._-]+$/i.test(p)) return null;
  const png = p.replace(/\.webp$/i, ".png");
  if (!/\.(png|jpe?g)$/i.test(png)) return null;
  try {
    const buf = fs.readFileSync(path.join(here, "..", png));
    return `data:image/${/\.png$/i.test(png) ? "png" : "jpeg"};base64,${buf.toString("base64")}`;
  } catch { return null; }
}

export async function GET(request) {
  const url = new URL(request.url);
  const slug = (url.searchParams.get("s") || "").toLowerCase();
  if (!/^[a-z0-9-]{2,60}$/.test(slug)) return new Response("bad shop", { status: 400 });

  let d;
  try {
    const r = await get(`${SB_URL}/rest/v1/rpc/shop_public`, 5000, {
      method: "POST", headers: { apikey: SB_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ p_slug: slug }),
    });
    d = r.ok ? await r.json() : null;
  } catch { d = null; }
  if (!d || !d.ok || !d.shop) return new Response("shop not found", { status: 404 });

  const s = d.shop, st = s.settings || {};
  const origin = st.site ? st.site.replace(/\/+$/, "") : url.origin;
  const abs = u => (u ? (/^https:\/\//i.test(u) ? u : new URL(u, url.origin).href) : null);

  // Main photo of each product first, then extra photos, up to 4 real photos.
  const prods = (d.products || []).filter(p => p && p.img);
  const want = [...prods.map(p => p.img), ...prods.flatMap(p => p.imgs || [])].map(abs).filter(Boolean);
  const photos = [];
  for (const u of [...new Set(want)].slice(0, 8)) {
    if (photos.length >= 4) break;
    const du = await asDataUrl(u);
    if (du) photos.push(du);
  }
  const logo = st.logo ? (localImage(st.logo) || await asDataUrl(abs(st.logo))) : null;

  const el = card({
    name: s.name || "Shop",
    tagline: st.tagline || st.banner || "",
    tel: st.tel || "",
    color: st.color || "#7d0f3f",
    logo, photos,
    domain: origin.replace(/^https?:\/\//, ""),
  });
  const img = new ImageResponse(el, { ...SIZE, fonts: FONTS });
  // PNG of photos is ~900 KB, too big for WhatsApp previews; re-encode as JPEG.
  const png = pngDecode(new Uint8Array(await img.arrayBuffer()));
  let px = png.data;
  if (png.channels === 3) {
    const o = new Uint8Array(png.width * png.height * 4);
    for (let i = 0, j = 0; i < px.length; i += 3, j += 4) { o[j] = px[i]; o[j + 1] = px[i + 1]; o[j + 2] = px[i + 2]; o[j + 3] = 255; }
    px = o;
  }
  const body = jpeg.encode({ data: px, width: png.width, height: png.height }, 84).data;
  if (url.searchParams.get("b64")) return new Response(Buffer.from(body).toString("base64") + "|" + photos.length + "|" + !!logo);
  return new Response(body, {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
    },
  });
}
