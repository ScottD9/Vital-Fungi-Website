/**
 * Cloudflare Pages Function — POST /api/create-checkout-session
 *
 * Body:    { "items": [ { "id": "pack3", "qty": 1, "mode": "onetime" | "subscription" } ],
 *            "affiliateRef": "healthspan" }   (optional; the vf_ref cookie wins)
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
  MAX_QTY,
  MODES,
  SHIPPING_FLAT,
  getRegionConfig,
  isProductionHost,
  isRegion,
  regionForHost,
  SUBSCRIPTION_INTERVAL,
  cartTotals,
  getProduct,
  unitPriceCents,
} from '../../shared/catalog.js';
import {
  AFFILIATE_COMMISSION_RATE,
  AFFILIATE_COOKIE_DAYS,
  affiliateRefFromCookieString,
  sanitizeAffiliateRef,
} from '../../shared/affiliate.js';

/**
 * Region resolution:
 *   - On a production host (.com.au / .com) the host decides the region, so the
 *     browser can never switch currency by sending a different region.
 *   - On preview hosts (*.pages.dev, localhost) a validated `region` field in
 *     the request body is honoured; otherwise the vf_region cookie; else 'au'.
 */
export function resolveRegion(request, body) {
  const url = new URL(request.url);
  if (isProductionHost(url.hostname)) return regionForHost(url.hostname);
  if (body && isRegion(body.region)) return body.region;
  const cookie = request.headers.get('Cookie') || '';
  const m = cookie.match(/(?:^|;\s*)vf_region=(au|global)(?:;|$)/);
  return m ? m[1] : 'au';
}

/**
 * Affiliate attribution: the vf_ref cookie (set by the middleware for 90 days)
 * wins; otherwise a string `affiliateRef` in the body. Both are sanitised;
 * returns '' when there is no valid slug.
 */
export function resolveAffiliateRef(request, body) {
  const fromCookie = affiliateRefFromCookieString(request.headers.get('Cookie'));
  if (fromCookie) return fromCookie;
  return body && typeof body.affiliateRef === 'string' ? sanitizeAffiliateRef(body.affiliateRef) : '';
}

function siteUrlFor(request, region) {
  const url = new URL(request.url);
  // Return shoppers to the host they checked out from (preview hosts included).
  if (!isProductionHost(url.hostname)) return url.origin;
  return getRegionConfig(region).origin;
}

/** Countries offered for shipping addresses, per region. */
const SHIPPING_COUNTRIES = {
  au: ['AU'],
  // TODO(owner): confirm which countries international orders can ship to.
  global: ['US', 'CA', 'GB', 'NZ', 'AU'],
};

const ALLOWED_ORIGINS = new Set([
  'https://vitalfunginutrition.com.au',
  'https://vitalfunginutrition.com',
]);

function corsOrigin(request) {
  const origin = request.headers.get('Origin');
  return origin && ALLOWED_ORIGINS.has(origin) ? origin : 'https://vitalfunginutrition.com.au';
}
const STRIPE_API = 'https://api.stripe.com/v1/checkout/sessions';
const MAX_LINES = 10;

/**
 * Optional Stripe Price IDs (price_…). When a slot is filled, that Price is
 * used for the line; when empty, the line is created inline from the catalog
 * amount, so the function works with only STRIPE_SECRET_KEY configured.
 * If you fill these in, keep the Stripe amounts identical to shared/catalog.js.
 */
const STRIPE_PRICE_IDS = {
  au: {
  single: { onetime: '', subscription: '' },
  pack2: { onetime: '', subscription: '' },
  pack3: { onetime: '', subscription: '' },
  pack6: { onetime: '', subscription: '' },
  starter: { onetime: '', subscription: '' },
  },
  global: {
    single: { onetime: '', subscription: '' },
    pack2: { onetime: '', subscription: '' },
    pack3: { onetime: '', subscription: '' },
    pack6: { onetime: '', subscription: '' },
    starter: { onetime: '', subscription: '' },
  },
};

const BASE_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'no-store',
  Vary: 'Origin',
};

function jsonHeaders(request) {
  return { ...BASE_HEADERS, 'Access-Control-Allow-Origin': corsOrigin(request) };
}

function json(body, status = 200, extra = {}, request = null) {
  const headers = { ...(request ? jsonHeaders(request) : BASE_HEADERS), ...extra };
  return new Response(JSON.stringify(body), { status, headers });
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

/**
 * Builds the form-encoded Stripe Checkout Session parameters.
 * `options.affiliateRef` (optional) adds affiliate metadata to the session
 * and, in subscription mode, to the subscription.
 */
export function buildSessionParams(
  lines,
  env = {},
  region = 'au',
  siteUrl = getRegionConfig(region).origin,
  options = {},
) {
  const totals = cartTotals(lines, region);
  const cfg = getRegionConfig(region);
  const currency = cfg.currency.toLowerCase();
  const mode = totals.hasSubscription ? 'subscription' : 'payment';
  const p = new URLSearchParams();

  p.set('mode', mode);
  p.set('success_url', `${siteUrl}/success?session_id={CHECKOUT_SESSION_ID}`);
  p.set('cancel_url', `${siteUrl}/cancel`);
  p.set('billing_address_collection', 'auto');
  // Lets shoppers enter promo codes (e.g. HEALTHSPAN10, PROTOCOL20) at checkout.
  p.set('allow_promotion_codes', 'true');
  SHIPPING_COUNTRIES[cfg.id].forEach((c, i) => {
    p.set(`shipping_address_collection[allowed_countries][${i}]`, c);
  });

  lines.forEach((line, i) => {
    const product = getProduct(line.id, region);
    const base = `line_items[${i}]`;
    p.set(`${base}[quantity]`, String(line.qty));

    const priceId = STRIPE_PRICE_IDS[cfg.id]?.[line.id]?.[line.mode];
    if (priceId) {
      p.set(`${base}[price]`, priceId);
      return;
    }
    p.set(`${base}[price_data][currency]`, currency);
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
      setFixedShipping(p, 0, cfg.id === 'au' ? 'Free AU shipping' : 'Free shipping', currency);
    } else if (cfg.id === 'au' && env.STRIPE_SHIPPING_RATE_ID) {
      p.set('shipping_options[0][shipping_rate]', env.STRIPE_SHIPPING_RATE_ID);
    } else if (cfg.id === 'global' && env.STRIPE_SHIPPING_RATE_ID_USD) {
      p.set('shipping_options[0][shipping_rate]', env.STRIPE_SHIPPING_RATE_ID_USD);
    } else if (typeof SHIPPING_FLAT[cfg.id] === 'number') {
      setFixedShipping(p, Math.round(SHIPPING_FLAT[cfg.id] * 100), 'Shipping', currency);
    }
  }

  p.set('metadata[region]', cfg.id);
  p.set('metadata[cart]', lines.map((l) => `${l.id}:${l.mode}:${l.qty}`).join(',').slice(0, 500));

  const affiliateRef = sanitizeAffiliateRef(options?.affiliateRef);
  if (affiliateRef) {
    const affiliate = {
      affiliate_ref: affiliateRef,
      affiliate_commission_rate: AFFILIATE_COMMISSION_RATE,
      affiliate_cookie_days: String(AFFILIATE_COOKIE_DAYS),
    };
    for (const [key, value] of Object.entries(affiliate)) {
      p.set(`metadata[${key}]`, value);
      if (mode === 'subscription') p.set(`subscription_data[metadata][${key}]`, value);
    }
  }
  return p;
}

function productLabel(product) {
  return product.id === 'single' ? `Vital Fungi ${product.name}` : `Vital Fungi Vitality Blend — ${product.name}`;
}

function setFixedShipping(p, amountCents, name, currency = 'aud') {
  const base = 'shipping_options[0][shipping_rate_data]';
  p.set(`${base}[type]`, 'fixed_amount');
  p.set(`${base}[display_name]`, name);
  p.set(`${base}[fixed_amount][amount]`, String(amountCents));
  p.set(`${base}[fixed_amount][currency]`, currency);
}

export async function onRequestPost({ request, env }) {
  if (!env.STRIPE_SECRET_KEY) {
    return json({ error: 'stripe_not_configured' }, 503, {}, request);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'invalid_json' }, 400, {}, request);
  }

  const { lines, error } = parseItems(body);
  if (error) return json({ error }, 400, {}, request);

  const region = resolveRegion(request, body);
  if (body.region !== undefined && !isRegion(body.region)) {
    return json({ error: 'invalid_region' }, 400, {}, request);
  }

  const affiliateRef = resolveAffiliateRef(request, body);

  let stripeRes;
  try {
    stripeRes = await fetch(STRIPE_API, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: buildSessionParams(lines, env, region, siteUrlFor(request, region), { affiliateRef }).toString(),
    });
  } catch (err) {
    console.error('Stripe request failed', err?.message);
    return json({ error: 'stripe_unreachable' }, 502, {}, request);
  }

  const session = await stripeRes.json().catch(() => null);
  if (!stripeRes.ok || !session?.url) {
    console.error('Stripe error', stripeRes.status, session?.error?.type, session?.error?.message);
    return json({ error: 'stripe_error' }, 502, {}, request);
  }

  return json({ url: session.url }, 200, {}, request);
}

export function onRequestOptions({ request }) {
  return new Response(null, {
    status: 204,
    headers: {
      Allow: 'POST, OPTIONS',
      'Access-Control-Allow-Origin': corsOrigin(request),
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
