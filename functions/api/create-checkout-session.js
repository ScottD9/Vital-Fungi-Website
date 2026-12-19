/**
 * Cloudflare Pages Function — POST /api/create-checkout-session
 *
 * Body:    { "items": [ { "id": "pack3", "qty": 1, "mode": "onetime" | "subscription" } ] }
 * Returns: { "url": "https://checkout.stripe.com/…" }
 *
 * Environment (Pages → Settings → Variables and Secrets):
 *   STRIPE_SECRET_KEY        required. Without it this returns 503 stripe_not_configured.
 *   STRIPE_SHIPPING_RATE_ID  optional. A Stripe Shipping Rate (shr_…) charged on one-time
 *                            orders below the free-shipping threshold.
 *
 * Prices are never taken from the browser: every line is rebuilt from
 * shared/catalog.js (or from the Stripe Price IDs below, if filled in).
 */
import {
  CURRENCY,
  MAX_QTY,
  MODES,
  SHIPPING_FLAT_AUD,
  SUBSCRIPTION_INTERVAL,
  cartTotals,
  getProduct,
  unitPriceCents,
} from '../../shared/catalog.js';

const SITE_URL = 'https://vitalfunginutrition.com.au';
const STRIPE_API = 'https://api.stripe.com/v1/checkout/sessions';
const MAX_LINES = 10;

/**
 * Optional Stripe Price IDs (price_…). When a slot is filled, that Price is
 * used for the line; when empty, the line is created inline from the catalog
 * amount, so the function works with only STRIPE_SECRET_KEY configured.
 * If you fill these in, keep the Stripe amounts identical to shared/catalog.js.
 */
const STRIPE_PRICE_IDS = {
  single: { onetime: '', subscription: '' },
  pack2: { onetime: '', subscription: '' },
  pack3: { onetime: '', subscription: '' },
  pack6: { onetime: '', subscription: '' },
  starter: { onetime: '', subscription: '' },
};

const BASE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  'Access-Control-Allow-Origin': SITE_URL,
  Vary: 'Origin',
};

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...BASE_HEADERS, ...extra } });
}

/** Validates the request body. Returns { lines } or { error }. */
export function parseItems(body) {
  if (!body || typeof body !== 'object' || !Array.isArray(body.items)) {
    return { error: 'invalid_items' };
  }
  if (body.items.length < 1 || body.items.length > MAX_LINES) {
    return { error: 'invalid_items' };
  }
  const merged = new Map();
  for (const item of body.items) {
    if (!item || typeof item !== 'object') return { error: 'invalid_items' };
    const { id, qty, mode } = item;
    if (typeof id !== 'string' || !getProduct(id)) return { error: 'unknown_product' };
    if (!MODES.includes(mode)) return { error: 'invalid_mode' };
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) return { error: 'invalid_quantity' };
    const key = `${id}:${mode}`;
    const total = (merged.get(key)?.qty || 0) + qty;
    if (total > MAX_QTY) return { error: 'invalid_quantity' };
    merged.set(key, { id, mode, qty: total });
  }
  return { lines: [...merged.values()] };
}

/** Builds the form-encoded Stripe Checkout Session parameters. */
export function buildSessionParams(lines, env = {}) {
  const totals = cartTotals(lines);
  const mode = totals.hasSubscription ? 'subscription' : 'payment';
  const p = new URLSearchParams();

  p.set('mode', mode);
  p.set('success_url', `${SITE_URL}/success?session_id={CHECKOUT_SESSION_ID}`);
  p.set('cancel_url', `${SITE_URL}/cancel`);
  p.set('billing_address_collection', 'auto');
  p.set('shipping_address_collection[allowed_countries][0]', 'AU');

  lines.forEach((line, i) => {
    const product = getProduct(line.id);
    const base = `line_items[${i}]`;
    p.set(`${base}[quantity]`, String(line.qty));

    const priceId = STRIPE_PRICE_IDS[line.id]?.[line.mode];
    if (priceId) {
      p.set(`${base}[price]`, priceId);
      return;
    }
    p.set(`${base}[price_data][currency]`, CURRENCY.toLowerCase());
    p.set(`${base}[price_data][unit_amount]`, String(unitPriceCents(product, line.mode)));
    p.set(`${base}[price_data][product_data][name]`, productLabel(product));
    p.set(`${base}[price_data][product_data][description]`, product.detail);
    p.set(`${base}[price_data][product_data][metadata][product_id]`, product.id);
    p.set(`${base}[price_data][product_data][metadata][sku]`, product.sku);
    if (line.mode === 'subscription') {
      p.set(`${base}[price_data][recurring][interval]`, SUBSCRIPTION_INTERVAL.interval);
      p.set(
        `${base}[price_data][recurring][interval_count]`,
        String(SUBSCRIPTION_INTERVAL.interval_count),
      );
    }
  });

  // Stripe only supports shipping_options on one-time ("payment") sessions.
  if (mode === 'payment') {
    if (totals.freeShipping) {
      setFixedShipping(p, 0, 'Free AU shipping');
    } else if (env.STRIPE_SHIPPING_RATE_ID) {
      p.set('shipping_options[0][shipping_rate]', env.STRIPE_SHIPPING_RATE_ID);
    } else if (typeof SHIPPING_FLAT_AUD === 'number') {
      setFixedShipping(p, Math.round(SHIPPING_FLAT_AUD * 100), 'AU shipping');
    }
  }

  p.set('metadata[cart]', lines.map((l) => `${l.id}:${l.mode}:${l.qty}`).join(',').slice(0, 500));
  return p;
}

function productLabel(product) {
  return product.id === 'single' ? `Vital Fungi ${product.name}` : `Vital Fungi Vitality Blend — ${product.name}`;
}

function setFixedShipping(p, amountCents, name) {
  const base = 'shipping_options[0][shipping_rate_data]';
  p.set(`${base}[type]`, 'fixed_amount');
  p.set(`${base}[display_name]`, name);
  p.set(`${base}[fixed_amount][amount]`, String(amountCents));
  p.set(`${base}[fixed_amount][currency]`, CURRENCY.toLowerCase());
}

export async function onRequestPost({ request, env }) {
  if (!env.STRIPE_SECRET_KEY) {
    return json({ error: 'stripe_not_configured' }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }

  const { lines, error } = parseItems(body);
  if (error) return json({ error }, 400);

  let stripeRes;
  try {
    stripeRes = await fetch(STRIPE_API, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: buildSessionParams(lines, env).toString(),
    });
  } catch (err) {
    console.error('Stripe request failed', err?.message);
    return json({ error: 'stripe_unreachable' }, 502);
  }

  const session = await stripeRes.json().catch(() => null);
  if (!stripeRes.ok || !session?.url) {
    console.error('Stripe error', stripeRes.status, session?.error?.type, session?.error?.message);
    return json({ error: 'stripe_error' }, 502);
  }

  return json({ url: session.url });
}

export function onRequestOptions() {
  return new Response(null, {
    status: 204,
    headers: {
      Allow: 'POST, OPTIONS',
      'Access-Control-Allow-Origin': SITE_URL,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    },
  });
}

/** Any other method (GET, PUT, …). */
export function onRequest() {
  return json({ error: 'method_not_allowed' }, 405, { Allow: 'POST, OPTIONS' });
}
