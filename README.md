# Praavi Candles (old address)

Praavi Candles moved on 10 Dec 2026. It is now shop **SHOP-004** inside Manashops.

- New website: https://praavi-candles.vercel.app/
- Owner orders app: https://manashops.vercel.app/app (Shop ID SHOP-004)
- All code now lives in the `praavicandles/Manashops` repo.

## What is still here on `main`, and why

| Path | Why it stays |
|---|---|
| `index.html`, `privacy.html` | Send old links to the new website |
| `sitemap.xml`, `google81f40ff8bc50c982.html` | Google Search Console for the old address |
| `orders/` | The old Praavi Orders Android app opens this page; it shows "moved to Manashops" (`moved.html`). The old dashboard still opens with `?old=1` |
| `invoice/` | Invoice links already sent to customers |
| `images/` | The new website and product photos still load pictures from here |
| `products-template.csv` | Used by the old dashboard's "Upload sheet" |
| `android-orders/`, `.github/workflows/android-orders.yml` | Source and build for the old Praavi Orders APK (release `orders-app`) |

## Do not delete in this repo

- Branch `manashops-site`: Vercel builds the live Manashops site from it.
- Branch `praavi-site`: Vercel builds the new Praavi website from it.
- Releases / tags `shop-app`, `admin-app`, `riya-app`, `orders-app`: the apps download their APKs from them.
- Branches named `backup/...`: restore points.

Removed on 10 Dec 2026 (copies are in the Manashops repo): `bird.js`, `qr.js`, `crm/`, `security/praavi/`.
To undo: restore them from branch `backup/main-before-cleanup-2026-12-10`.
