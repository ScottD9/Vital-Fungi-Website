/**
 * Vital Fungi catalog — the single source of truth for products and prices.
 *
 * Imported by BOTH the browser (src/) and the Cloudflare Pages Function
 * (functions/api/create-checkout-session.js), so the server always charges
 * from this file and never trusts a price sent by the browser.
 *
 * All money is stored in cents (AUD, GST inclusive) to avoid rounding errors.
 */

export const CURRENCY = 'AUD';

/** Orders at or above this subtotal ship free within Australia. */
export const FREE_SHIPPING_THRESHOLD_CENTS = 100_00;

/**
 * Flat AU shipping fee (in dollars) for orders below the free-shipping
 * threshold. Leave as `null` until the owner confirms the rate — the site then
 * shows "Shipping calculated at checkout" instead of inventing a fee.
 */
export const SHIPPING_FLAT_AUD = null;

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
 * freeShipping: the pack is advertised with "Free AU Shipping", so it ships
 * free even when its Subscribe & Save price falls below the threshold
 * (the 3-Pack is $97.20 on subscription).
 */
export const PRODUCTS = [
  {
    id: 'single',
    name: 'Vitality Blend 60g',
    detail: '1 pouch · 30 servings',
    sku: 'BL-VB-60-P',
    pouches: 1,
    priceCents: 40_00,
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
    priceCents: 76_00,
    badge: '',
    tags: ['Save 5%'],
    freeShipping: false,
  },
  {
    id: 'pack3',
    name: '3-Pack',
    detail: '3 × Vitality Blend 60g',
    sku: 'BL-VB-60-P',
    pouches: 3,
    priceCents: 108_00,
    badge: 'Most Popular',
    tags: ['Save 10%', 'Free AU Shipping'],
    freeShipping: true,
  },
  {
    id: 'pack6',
    name: '6-Pack',
    detail: '6 × Vitality Blend 60g',
    sku: 'BL-VB-60-P',
    pouches: 6,
    priceCents: 204_00,
    badge: 'Best Value',
    tags: ['Save 15%', 'Free AU Shipping'],
    freeShipping: true,
  },
  {
    id: 'starter',
    name: 'Starter Kit',
    detail: 'Vitality Blend 60g + stainless scoop or glass jar',
    // TODO(owner): placeholder SKU — replace once the accessory is confirmed.
    sku: 'BL-SK-TBC',
    pouches: 1,
    priceCents: 54_00,
    badge: '',
    tags: ['Pouch + accessory'],
    freeShipping: false,
  },
];

export function getProduct(id) {
  return PRODUCTS.find((p) => p.id === id) || null;
}

/** Unit price in cents for a product in the given mode. */
export function unitPriceCents(product, mode) {
  return mode === 'subscription'
    ? Math.round(product.priceCents * (1 - SUBSCRIPTION_DISCOUNT))
    : product.priceCents;
}

/**
 * Totals for a list of { id, qty, mode } lines. Unknown ids are ignored.
 * Used by the cart UI and by the checkout function.
 */
export function cartTotals(lines) {
  let subtotalCents = 0;
  let count = 0;
  let hasFreeShippingPack = false;
  let hasSubscription = false;
  for (const line of lines) {
    const product = getProduct(line.id);
    if (!product) continue;
    subtotalCents += unitPriceCents(product, line.mode) * line.qty;
    count += line.qty;
    if (product.freeShipping) hasFreeShippingPack = true;
    if (line.mode === 'subscription') hasSubscription = true;
  }
  const freeShipping =
    count > 0 && (hasFreeShippingPack || subtotalCents >= FREE_SHIPPING_THRESHOLD_CENTS);
  return {
    subtotalCents,
    count,
    hasSubscription,
    freeShipping,
    remainingCents: freeShipping ? 0 : Math.max(0, FREE_SHIPPING_THRESHOLD_CENTS - subtotalCents),
    progress: freeShipping ? 1 : Math.min(1, subtotalCents / FREE_SHIPPING_THRESHOLD_CENTS),
  };
}

/** "month", "2 months", "week" … */
export function intervalPhrase() {
  const { interval, interval_count: n } = SUBSCRIPTION_INTERVAL;
  return n === 1 ? interval : `${n} ${interval}s`;
}
