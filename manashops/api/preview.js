// Link preview for WhatsApp / Facebook / Telegram etc.
// Only link-preview bots are sent here (see vercel.json); people still get the normal shop page.
// Serves the shop page with the shop's own title, line and preview picture in the <head>.
const SB_URL = "https://bukxbchcxbgvujlxvyin.supabase.co";
const SB_KEY = "sb_publishable_K76zTZ3fc-xVWwz_9cNffw_iXKQz19c";
const IMG_OK = /^(\/logos\/[A-Za-z0-9._-]+|https:\/\/bukxbchcxbgvujlxvyin\.supabase\.co\/storage\/v1\/object\/public\/shop-images\/[A-Za-z0-9\/._-]+)$/;
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

module.exports = async (req, res) => {
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "manashops.vercel.app").replace(/[^a-z0-9.:-]/gi, "").toLowerCase();
  const own = (m => !m || /^manashops(-|$)/.test(m[1]) ? "" : m[1].replace(/-manashops$/, ""))(/^([a-z0-9-]+)\.vercel\.app$/.exec(host));
  const slug = String(req.query.slug || own || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40);
  const origin = "https://" + host;
  let page = "";
  try { page = require("fs").readFileSync(require("path").join(process.cwd(), "shop.html"), "utf8"); } catch (e) {}
  if (!page) try { const r = await fetch(origin + "/shop"); if (r.ok) page = await r.text(); } catch (e) {}
  let meta = "";
  try {
    const r = await fetch(SB_URL + "/rest/v1/rpc/shop_public", { method: "POST", headers: { apikey: SB_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ p_slug: slug }) });
    const d = await r.json();
    if (d && d.ok && !d.paused && d.shop) {
      const s = d.shop.settings || {};
      const pics = (d.products || []).map(p => p.img).filter(u => u && IMG_OK.test(u));
      let img = [s.og, ...(s.photos || []), ...pics, s.logo].find(u => u && IMG_OK.test(u)) || "";
      if (img.startsWith("/")) img = origin + img;
      const title = d.shop.name + (s.tagline ? " – " + s.tagline : "");
      const desc = [s.tel, "Tap to order on WhatsApp."].filter(Boolean).join(" · ");
      const url = origin + (req.query.root || (own && !req.query.slug) ? "/" : "/" + slug);
      meta = `<meta property="og:type" content="website"><meta property="og:site_name" content="${esc(d.shop.name)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(url)}">`
        + (img ? `<meta property="og:image" content="${esc(img)}"><meta property="og:image:alt" content="${esc(d.shop.name)}">` + (s.og === img ? `<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">` : "") + `<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${esc(img)}">` : "")
        + `<meta name="description" content="${esc(desc)}"><title>${esc(title)}</title>`;
    }
  } catch (e) {}
  if (!page) page = `<!doctype html><html><head><meta charset="utf-8"></head><body><a href="/${esc(slug)}">Open shop</a></body></html>`;
  page = page.replace(/<title>[^<]*<\/title>/i, "").replace(/<head>/i, "<head>" + meta);
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=0, s-maxage=600");
  res.status(200).send(page);
};
