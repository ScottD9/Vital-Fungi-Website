/**
 * Affiliate attribution — shared by the Pages middleware, the checkout
 * function and the browser fallback so all three apply identical rules.
 *
 * A visitor arriving with ?ref=<slug> (or ?via= / ?aff=) is attributed to that
 * partner for 90 days, last click wins. Known partners today: healthspan,
 * protocol. Any slug that passes sanitisation is accepted, so new partners
 * need no code change.
 */
export const AFFILIATE_COOKIE = 'vf_ref';
export const AFFILIATE_TS_COOKIE = 'vf_ref_ts';
export const AFFILIATE_COOKIE_DAYS = 90;
export const AFFILIATE_MAX_AGE = AFFILIATE_COOKIE_DAYS * 24 * 60 * 60; // 7776000
export const AFFILIATE_COMMISSION_RATE = '20%';
export const AFFILIATE_PARAMS = ['ref', 'via', 'aff']; // precedence order
export const KNOWN_AFFILIATES = ['healthspan', 'protocol'];

const SLUG_RE = /^[a-z0-9_-]{1,40}$/;

/** Trimmed, lowercased slug — or '' if it is not a clean slug (never partially stripped). */
export function sanitizeAffiliateRef(value) {
  if (typeof value !== 'string') return '';
  const slug = value.trim().toLowerCase();
  return SLUG_RE.test(slug) ? slug : '';
}

/**
 * Affiliate slug from URLSearchParams: the first of ref / via / aff that is
 * present decides; if its value is invalid the result is ''.
 */
export function affiliateRefFromParams(params) {
  for (const name of AFFILIATE_PARAMS) {
    const value = params.get(name);
    if (value !== null) return sanitizeAffiliateRef(value);
  }
  return '';
}

/** The two cookie strings (vf_ref, vf_ref_ts) that record an attribution. */
export function affiliateCookies(slug, secure = true, now = new Date()) {
  const attrs = `; Max-Age=${AFFILIATE_MAX_AGE}; Path=/; SameSite=Lax${secure ? '; Secure' : ''}`;
  return [
    `${AFFILIATE_COOKIE}=${slug}${attrs}`,
    `${AFFILIATE_TS_COOKIE}=${encodeURIComponent(now.toISOString())}${attrs}`,
  ];
}

/** Reads and re-validates vf_ref from a Cookie header / document.cookie string. */
export function affiliateRefFromCookieString(cookie) {
  const m = String(cookie || '').match(/(?:^|;\s*)vf_ref=([^;]*)/);
  return m ? sanitizeAffiliateRef(m[1]) : '';
}
