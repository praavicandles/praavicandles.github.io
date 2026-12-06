// Link-preview card (1200x630) for a shop: the shop's own product photos on the left,
// logo, name, tagline, Telugu line and "Tap to order" on the right, in the shop's colour.
// Used by /api/og. Every shop gets its own card from its own data; nothing here is per-shop.

const W = 1200, H = 630;
const GOLD = "#e8b64c";

function h(type, style, children, extra) {
  const props = { style: { display: "flex", ...style }, ...(extra || {}) };
  if (children !== undefined) props.children = children;
  return { type, props, key: null };
}

function shade(hex, f) {
  // f < 0 darkens, f > 0 lightens
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  const n = m ? parseInt(m[1], 16) : 0x7d0f3f;
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const t = f < 0 ? 0 : 255, p = Math.abs(f);
  r = Math.round(r + (t - r) * p); g = Math.round(g + (t - g) * p); b = Math.round(b + (t - b) * p);
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

function tile(src, x, y, w, ht) {
  return h("div", {
    position: "absolute", left: x, top: y, width: w, height: ht,
    borderRadius: 18, border: `3px solid ${GOLD}`, overflow: "hidden",
    boxShadow: "0 8px 22px rgba(0,0,0,.45)", background: "#fff",
  }, h("img", { width: w - 6, height: ht - 6, objectFit: "cover" }, undefined, { src, width: w - 6, height: ht - 6 }));
}

function photoArea(photos, logo) {
  const L = 36, T = 39, S = 552, G = 12, half = (S - G) / 2;
  const p = photos.slice(0, 4);
  if (p.length === 0) {
    if (!logo) return [];
    return [h("div", { position: "absolute", left: L + 46, top: T + 46, width: 460, height: 460, borderRadius: 230, border: `6px solid ${GOLD}`, overflow: "hidden", background: "#fff" },
      h("img", { width: 448, height: 448, objectFit: "cover" }, undefined, { src: logo, width: 448, height: 448 }))];
  }
  if (p.length === 1) return [tile(p[0], L, T, S, S)];
  if (p.length === 2) return [tile(p[0], L, T, half, S), tile(p[1], L + half + G, T, half, S)];
  if (p.length === 3) return [tile(p[0], L, T, half, S), tile(p[1], L + half + G, T, half, half), tile(p[2], L + half + G, T + half + G, half, half)];
  return [tile(p[0], L, T, half, half), tile(p[1], L + half + G, T, half, half), tile(p[2], L, T + half + G, half, half), tile(p[3], L + half + G, T + half + G, half, half)];
}

function nameSize(name) {
  const n = [...name].length;
  return n <= 14 ? 62 : n <= 18 ? 54 : n <= 22 ? 46 : n <= 28 ? 40 : 34;
}

export function card({ name, tagline, tel, color, logo, photos, domain }) {
  const c = color || "#7d0f3f";
  const right = [];
  if (logo && photos.length) {
    right.push(h("div", { width: 112, height: 112, borderRadius: 56, border: `4px solid ${GOLD}`, overflow: "hidden", background: "#fff", marginBottom: 18 },
      h("img", { width: 104, height: 104, objectFit: "cover" }, undefined, { src: logo, width: 104, height: 104 })));
  }
  right.push(h("div", { fontFamily: "Playfair", fontSize: nameSize(name), color: "#ffe2a3", textAlign: "center", lineHeight: 1.1, justifyContent: "center", textShadow: "0 2px 10px rgba(0,0,0,.4)" }, name));
  if (tagline) right.push(h("div", { fontFamily: "Inter", fontSize: 25, color: "#fff", opacity: 0.92, marginTop: 14, textAlign: "center", justifyContent: "center" }, tagline));
  if (tel) right.push(h("div", { fontFamily: "Telugu", fontSize: 32, color: GOLD, marginTop: 12, textAlign: "center", justifyContent: "center" }, tel));
  right.push(h("div", {
    marginTop: 30, alignItems: "center", gap: 16, padding: "16px 44px", borderRadius: 60,
    backgroundImage: "linear-gradient(180deg,#ffd877,#e0a93a)", color: shade(c, -0.35),
    fontFamily: "Inter", fontSize: 36, boxShadow: "0 6px 16px rgba(0,0,0,.35)",
  }, [
    h("svg", { width: 40, height: 40 }, [
      { type: "path", props: { d: "M3 4h3l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L22 8H7", fill: "none", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round" }, key: null },
      { type: "circle", props: { cx: 10, cy: 20.5, r: 1.6, fill: "currentColor" }, key: null },
      { type: "circle", props: { cx: 18, cy: 20.5, r: 1.6, fill: "currentColor" }, key: null },
    ], { viewBox: "0 0 24 24", width: 40, height: 40 }),
    h("div", {}, "Tap to order"),
  ]));
  if (domain) right.push(h("div", { fontFamily: "Inter", fontSize: 21, color: "#fff", opacity: 0.75, marginTop: 22 }, domain));

  const leftW = photos.length || logo ? 600 : 0;
  return h("div", {
    width: W, height: H, position: "relative",
    backgroundImage: `linear-gradient(135deg, ${shade(c, -0.55)} 0%, ${shade(c, -0.25)} 55%, ${shade(c, -0.45)} 100%)`,
  }, [
    ...photoArea(photos, logo),
    h("div", {
      position: "absolute", left: leftW + 20, top: 0, width: W - leftW - 40, height: H,
      flexDirection: "column", alignItems: "center", justifyContent: "center",
    }, right),
  ]);
}

export const SIZE = { width: W, height: H };
