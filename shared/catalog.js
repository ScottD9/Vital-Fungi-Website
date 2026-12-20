/**
 * Vital Fungi catalog — the single source of truth for products and prices.
 *
 * Imported by BOTH the browser (src/) and the Cloudflare Pages Functions
 * (functions/), so the server always charges from this file and never trusts
 * a price sent by the browser.
 *
 * Two regions:
 *   au      vitalfunginutrition.com.au  AUD, GST inclusive   (Australia & NZ)
 *   global  vitalfunginutrition.com     USD                  (North America & rest of world)
 *
 * All money is stored in cents to avoid rounding errors.
 */

export const REGIONS = ['au', 'global'];

export const REGION_CONFIG = {
  au: {
    id: 'au',
    host: 'vitalfunginutrition.com.au',
    origin: 'https://vitalfunginutrition.com.au',
    currency: 'AUD',
    label: 'Australia & NZ · AUD',
    /** Orders at or above this subtotal ship free. */
    freeShippingThresholdCents: 99_00,
    /** Short phrase used in shipping messages, e.g. "free AU shipping". */
    shippingPhrase: 'AU shipping',
    /** Prices in cents, keyed by product id. */
    prices: {
      single: 55_00,
      pack2: 99_00,
      pack3: 140_00,
      pack6: 264_00,
    },
  },
  global: {
    id: 'global',
    host: 'vitalfunginutrition.com',
    origin: 'https://vitalfunginutrition.com',
    currency: 'USD',
    label: 'North America & Global · USD',
    freeShippingThresholdCents: 90_00,
    shippingPhrase: 'shipping',
    // USD prices — edit here only. Bundle discounts mirror the AUD tiers
    // (10% / 15% / 20% off the single-pouch price).
    prices: {
      single: 49_00,
      pack2: 88_00,
      pack3: 125_00,
      pack6: 235_00,
    },
  },
};

export function isRegion(value) {
  return REGIONS.includes(value);
}

export function getRegionConfig(region) {
  return REGION_CONFIG[isRegion(region) ? region : 'au'];
}

/** Region for a request hostname. Production hosts are fixed; others default to au. */
export function regionForHost(hostname) {
  const h = String(hostname || '').toLowerCase();
  if (h === 'vitalfunginutrition.com' || h === 'www.vitalfunginutrition.com') return 'global';
  return 'au';
}

export function isProductionHost(hostname) {
  const h = String(hostname || '').toLowerCase();
  return (
    h === 'vitalfunginutrition.com' ||
    h === 'www.vitalfunginutrition.com' ||
    h === 'vitalfunginutrition.com.au' ||
    h === 'www.vitalfunginutrition.com.au'
  );
}

/** Backwards-compatible default currency (AUD). */
export const CURRENCY = 'AUD';

/**
 * Flat shipping fee (in whole currency units) for orders below the free
 * threshold, per region. Leave as `null` until the owner confirms the rate —
 * the site then shows "Shipping calculated at checkout".
 */
export const SHIPPING_FLAT = { au: null, global: null };

/** Backwards-compatible alias. */
export const SHIPPING_FLAT_AUD = SHIPPING_FLAT.au;

/** Subscribe & Save discount (0.10 = 10% off). */
export const SUBSCRIPTION_DISCOUNT = 0.1;

/**
 * How often a subscription renews. `interval` is a Stripe interval
 * ('week' | 'month' | 'year'); `interval_count` is how many of them.
 * e.g. { interval: 'month', interval_count: 2 } = every 2 months.
 */
export const SUBSCRIPTION_INTERVAL = { interval: 'month', interval_count: 1 };

/** Maximum quantity of any one line in the cart (validated server-side too). */
export const MAX_QTY = 10;

export const MODES = ['onetime', 'subscription'];

/**
 * freeShipping: the pack is advertised with free shipping, so it ships free
 * even when its Subscribe & Save price falls below the threshold.
 *
 * freeShippingRegions: same, but only in the listed regions. The AU 2-Pack
 * (A$99) meets the A$99 threshold at full price, so it is advertised with
 * free AU shipping and must also ship free on Subscribe & Save (A$89.10).
 * The USD 2-Pack (US$88) is below the US$90 threshold and does not.
 *
 * regionTags: extra tags shown only in the listed region.
 */
const BASE_PRODUCTS = [
  {
    id: 'single',
    name: 'Vitality Blend 60g',
    detail: '1 pouch · 30 servings',
    sku: 'BL-VB-60-P',
    pouches: 1,
    badge: '',
    tags: [],
    freeShipping: false,
  },
  {
    id: 'pack2',
    name: '2-Pack',
    detail: '2 × Vitality Blend 60g',
    sku: 'BL-VB-60-P',
    pouches: 2,
    badge: '',
    tags: ['Save 10%'],
    regionTags: { au: ['Free AU Shipping'] },
    freeShipping: false,
    freeShippingRegions: ['au'],
  },
  {
    id: 'pack3',
    name: '3-Pack',
    detail: '3 × Vitality Blend 60g',
    sku: 'BL-VB-60-P',
    pouches: 3,
    badge: 'Most Popular',
    tags: ['Save 15%', 'Free shipping'],
    freeShipping: true,
  },
  {
    id: 'pack6',
    name: '6-Pack',
    detail: '6 × Vitality Blend 60g',
    sku: 'BL-VB-60-P',
    pouches: 6,
    badge: 'Best Value',
    tags: ['Save 20%', 'Free shipping'],
    freeShipping: true,
  },
];

const PRODUCTS_BY_REGION = Object.fromEntries(
  REGIONS.map((region) => [
    region,
    BASE_PRODUCTS.map((p) => ({
      ...p,
      tags: [
        ...p.tags.map((tag) => (tag === 'Free shipping' && region === 'au' ? 'Free AU Shipping' : tag)),
        ...((p.regionTags || {})[region] || []),
      ],
      freeShipping: p.freeShipping || (p.freeShippingRegions || []).includes(region),
      priceCents: REGION_CONFIG[region].prices[p.id],
    })),
  ]),
);

/** Products with prices for a region ('au' | 'global'). */
export function getProducts(region = 'au') {
  return PRODUCTS_BY_REGION[isRegion(region) ? region : 'au'];
}

/** Backwards-compatible default product list (AUD). */
export const PRODUCTS = getProducts('au');

export function getProduct(id, region = 'au') {
  return getProducts(region).find((p) => p.id === id) || null;
}

/** Unit price in cents for a product in the given mode. */
export function unitPriceCents(product, mode) {
  return mode === 'subscription'
    ? Math.round(product.priceCents * (1 - SUBSCRIPTION_DISCOUNT))
    : product.priceCents;
}

/**
 * Totals for a list of { id, qty, mode } lines in a region. Unknown ids are ignored.
 * Used by the cart UI and by the checkout function.
 */
export function cartTotals(lines, region = 'au') {
  const cfg = getRegionConfig(region);
  let subtotalCents = 0;
  let count = 0;
  let hasFreeShippingPack = false;
  let hasSubscription = false;
  for (const line of lines) {
    const product = getProduct(line.id, cfg.id);
    if (!product) continue;
    subtotalCents += unitPriceCents(product, line.mode) * line.qty;
    count += line.qty;
    if (product.freeShipping) hasFreeShippingPack = true;
    if (line.mode === 'subscription') hasSubscription = true;
  }
  const freeShipping =
    count > 0 && (hasFreeShippingPack || subtotalCents >= cfg.freeShippingThresholdCents);
  return {
    subtotalCents,
    count,
    hasSubscription,
    freeShipping,
    remainingCents: freeShipping ? 0 : Math.max(0, cfg.freeShippingThresholdCents - subtotalCents),
    progress: freeShipping ? 1 : Math.min(1, subtotalCents / cfg.freeShippingThresholdCents),
  };
}

/** "month", "2 months", "week" … */
export function intervalPhrase() {
  const { interval, interval_count: n } = SUBSCRIPTION_INTERVAL;
  return n === 1 ? interval : `${n} ${interval}s`;
}
