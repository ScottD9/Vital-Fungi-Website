# Vital Fungi Nutrition — storefront

Static, mobile-first storefront for **Vital Fungi Nutrition** (Gold Coast, QLD), built with Vite and hosted on **Cloudflare Pages**, with checkout through **Stripe**.

Primary domain: **https://vitalfunginutrition.com.au** (`vitalfunginutrition.com` and `www` redirect to it).

## Stack

- Vite multi-page static site (vanilla HTML/CSS/JS). Shared partials (`src/partials/`) are inlined at build time by a small plugin in `vite.config.js`.
- Build output: `dist/`.
- Cloudflare Pages Function: `functions/api/create-checkout-session.js` → `POST /api/create-checkout-session`.
- No external fonts, CDNs or trackers.

## Local development

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # outputs dist/
npm run preview    # serve dist/ locally
```

To test the Pages Function locally: `npx wrangler pages dev dist` (set `STRIPE_SECRET_KEY` in a local `.dev.vars`, never committed). Without the function, Checkout shows the "Online checkout is coming soon" notice.

## Catalog (AUD, GST inclusive)

Prices and product data live in one place: `shared/catalog.js` (used by both the browser and the checkout function, so the server never trusts prices sent by the browser).

| id | Product | One-time | Subscribe & Save (10%) |
|---|---|---|---|
| `single` | Vitality Blend 60g (30 servings, SKU `BL-VB-60-P`) | $55 | $49.50 |
| `pack2` | 2-Pack (save ~5%) | $104 | $93.60 |
| `pack3` | 3-Pack (most popular, save ~10%, free AU shipping) | $148 | $133.20 |
| `pack6` | 6-Pack (best value, save ~15%, free AU shipping) | $280 | $252.00 |
| `starter` | Starter Kit (Vitality Blend 60g + stainless scoop or glass jar) | $69 | $62.10 |

Free AU shipping on orders over $100 and on every 3-Pack/6-Pack.

Owner settings in `shared/catalog.js`:

- `SHIPPING_FLAT_AUD` — flat AU shipping fee for orders under $100. `null` until confirmed; the site then says "Shipping calculated at checkout".
- `SUBSCRIPTION_INTERVAL` — renewal frequency (default every month). **Confirm the intended frequency.**

## Deploy to Cloudflare Pages

1. Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git → `ScottD9/Vital-Fungi-Website`.
2. Build command: `npm run build`. Build output directory: `dist`. Root directory: `/`.
3. The `functions/` directory is picked up automatically.
4. Custom domains: add `vitalfunginutrition.com.au` (and `www.vitalfunginutrition.com.au`) to the Pages project.

## Stripe

Two routes are supported; either is enough.

**A. Checkout Sessions (recommended, supports any cart)**

1. Pages project → Settings → Variables and Secrets → add `STRIPE_SECRET_KEY` (secret; use a test key first).
2. Optional: `STRIPE_SHIPPING_RATE_ID` (`shr_…`) for a Stripe Shipping Rate charged on one-time orders under $100. Alternatively set `SHIPPING_FLAT_AUD` in `shared/catalog.js`.
3. Optional: fill Stripe Price IDs in `STRIPE_PRICE_IDS` inside the function. If left empty, prices are created inline from `shared/catalog.js`.

**B. Payment Links (single item, quantity 1 only)**

Paste `https://buy.stripe.com/...` links into `src/config/stripe.js` (`PAYMENT_LINKS`). Other carts fall through to the Checkout Session function.

If neither route is configured, the Checkout button shows an accessible notice: "Online checkout is coming soon — email support@vitalfunginutrition.com to order." The site never marks anything as paid.

Before going live, test with Stripe test keys: one-time order under $100, order over $100, 3-Pack, subscription, and a mixed cart.

## Domain redirects

Cloudflare Pages `_redirects` cannot match on hostname, so set domain-level redirects in the Cloudflare dashboard (both domains must be on Cloudflare):

- **Bulk Redirect** (or a Redirect Rule) — `cloudflare-bulk-redirects.csv`:
  `vitalfunginutrition.com` → `https://vitalfunginutrition.com.au`, 301, preserve path and query string. Add the same for `www.vitalfunginutrition.com`.
- **Redirect Rule** for `www.vitalfunginutrition.com.au/*` → `https://vitalfunginutrition.com.au/${1}` 301.

`public/_redirects` maps old Shopify URLs (`/products/*`, `/collections/*`, `/pages/faqs`, `/pages/our-story-1`, `/pages/contact-us`) to the new pages.

## Content notes for the owner (please review before launch)

- Copy is written to avoid therapeutic/health claims (Australian TGA/FSANZ). Keep it that way when editing.
- Product imagery shows the **rebrand concept mockups** (sleek matte-black with tealish-green accents), not printed labels. Swap in photos of the final printed pouches when available.
- Starter Kit accessory (stainless scoop **or** glass jar) and its SKU (`BL-SK-TBC`) are placeholders.
- Shipping, returns, privacy and terms pages are **drafts**. The 30-day contact window for returns is carried over loosely from the old store's "30-day postage paid returns" and needs confirmation. Shipping rates and delivery timeframes are not stated because they are unconfirmed.
- No reviews, customer counts, lab-testing or certification badges are included.

## Staging

The site can be deployed to Cloudflare Pages before launch. `functions/_middleware.js` adds `X-Robots-Tag: noindex, nofollow` on every hostname except `vitalfunginutrition.com.au` / `www.vitalfunginutrition.com.au`, and serves `Disallow: /` robots.txt there, so `*.pages.dev` URLs stay out of search engines. No code change is needed at domain cutover.

## Two regions: .com.au (AUD) and .com (USD)

Both domains are served by this Pages project.

| Region | Domain | Currency | Visitors |
|---|---|---|---|
| `au` | vitalfunginutrition.com.au | AUD (GST inclusive) | Australia & NZ |
| `global` | vitalfunginutrition.com | USD | North America & rest of world |

| Product | AUD one-time | AUD Subscribe & Save | USD one-time | USD Subscribe & Save |
|---|---|---|---|---|
| Vitality Blend 60g | $55 | $49.50 | $39 | $35.10 |
| 2-Pack | $104 | $93.60 | $74 | $66.60 |
| 3-Pack | $148 | $133.20 | $105 | $94.50 |
| 6-Pack | $280 | $252.00 | $199 | $179.10 |
| Starter Kit | $69 | $62.10 | $49 | $44.10 |

Free shipping: orders over $100 AUD (.com.au) / over $90 USD (.com), and every 3-Pack/6-Pack. All prices, thresholds and flat shipping fees live in `shared/catalog.js` (`REGION_CONFIG`).

- Preview both on `*.pages.dev` or localhost with `/?region=au` and `/?region=global`.
- `functions/_middleware.js` handles `?region=` (sets `vf_region` cookie, 30 days), geo-routing (AU/NZ on .com → .com.au; other countries on .com.au → .com; 302), bot bypass, the footer region switcher target, host-matching canonical/OG/JSON-LD/sitemap/robots on .com, and staging noindex.
- The checkout function picks the currency from the production host (preview hosts may pass `region`), charges server-side prices, and returns to the active domain.
- Global checkout offers shipping addresses in US, CA, GB, NZ and AU (`SHIPPING_COUNTRIES` in `functions/api/create-checkout-session.js`) — confirm the list. Optional USD shipping rate: `STRIPE_SHIPPING_RATE_ID_USD`.
- International shipping rates, duties/taxes and delivery destinations for .com orders still need owner confirmation.

### Pricing rationale (19 Dec 2026)

- AU comparables (official stores): SuperFeast Mason's Mushrooms 50g A$46 / 100g A$70; Teelixir Organic Mushroom Immunity 50g A$46 / 100g A$73.
- US comparables: BlackGold Elixir 60g US$32.99; Real Mushrooms 5 Defenders 45g US$39.95.
- Australia Post International Standard to US/Canada (from 1 Jul 2026): A$23.05 up to 250g, A$29.95 up to 500g.
- USD free-shipping threshold US$90 means only the 3-Pack (US$105) and 6-Pack ship free; a 2-Pack (US$74) pays shipping, covering postage.
