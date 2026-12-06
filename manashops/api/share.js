// Link-preview page for WhatsApp / Facebook / Telegram etc. Their preview robots don't run JavaScript,
// so they can't read the shop name and photos from shop.html. vercel.json sends only those robots
// (by user-agent) here; real customers always get the normal shop page.
const SB_URL = "https://bukxbchcxbgvujlxvyin.supabase.co";
const SB_KEY = "sb_publishable_K76zTZ3fc-xVWwz_9cNffw_iXKQz19c"; // public key, same as the website uses

// Keep in step with HOSTS in shop.html: a shop's own free address -> shop link.
const HOSTS = {
  "riyasbangles-studio.vercel.app": "riya-bangles-studio",
  "riyabangles-studio.vercel.app": "riya-bangles-studio",
  "riyasbanglesstudio.vercel.app": "riya-bangles-studio",
  "riyas-bangles-studio-manashops.vercel.app": "riya-bangles-studio",
  "riyas-bangles-studio.vercel.app": "riya-bangles-studio",
};

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function hash(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export async function GET(request) {
  const url = new URL(request.url);
  const host = (request.headers.get("x-forwarded-host") || request.headers.get("host") || url.host).toLowerCase();
  const origin = `https://${host}`;
  const slug = ((url.searchParams.get("s") || HOSTS[host] || "") + "").toLowerCase();

  let d = null;
  if (/^[a-z0-9-]{2,60}$/.test(slug)) {
    try {
      const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 5000);
      const r = await fetch(`${SB_URL}/rest/v1/rpc/shop_public`, {
        method: "POST", headers: { apikey: SB_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ p_slug: slug }), signal: ac.signal,
      });
      clearTimeout(t);
      d = r.ok ? await r.json() : null;
    } catch { d = null; }
  }

  let title = "Mana Shops", desc = "Order online from local shops.", image = "", pageUrl = origin + "/";
  if (d && d.ok && d.shop) {
    const s = d.shop, st = s.settings || {};
    title = s.name || title;
    desc = [st.tel, st.tagline || st.banner, "Tap to order online."].filter(Boolean).join(" · ");
    pageUrl = HOSTS[host] ? origin + "/" : `${origin}/${slug}`;
    const v = hash(JSON.stringify([s.name, st.tagline, st.tel, st.color, st.logo, (d.products || []).map(p => p.img)]));
    image = `${origin}/api/og?s=${encodeURIComponent(slug)}&v=${v}`;
  }

  const meta = [
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${esc(title)}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:url" content="${esc(pageUrl)}">`,
    `<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}">`,
    `<meta name="twitter:title" content="${esc(title)}">`,
    `<meta name="twitter:description" content="${esc(desc)}">`,
  ];
  if (image) meta.push(
    `<meta property="og:image" content="${esc(image)}">`,
    `<meta property="og:image:secure_url" content="${esc(image)}">`,
    `<meta property="og:image:type" content="image/jpeg">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${esc(title)} products">`,
    `<meta name="twitter:image" content="${esc(image)}">`,
  );

  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(pageUrl)}">
${meta.join("\n")}
</head><body><p><a href="${esc(pageUrl)}">${esc(title)}</a></p></body></html>`;
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=600, s-maxage=600" },
  });
}
