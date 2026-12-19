/**
 * Affiliate attribution — browser fallback.
 *
 * functions/_middleware.js normally sets the vf_ref / vf_ref_ts cookies when a
 * visitor lands with ?ref=<slug> (or ?via= / ?aff=). This repeats the same
 * logic client-side for cases where the middleware did not run (static
 * preview, cached HTML). Rules live in shared/affiliate.js.
 */
import {
  affiliateCookies,
  affiliateRefFromCookieString,
  affiliateRefFromParams,
} from '../../shared/affiliate.js';

/** Stores a valid ?ref / ?via / ?aff slug for 90 days (last click wins). */
export function initAffiliate() {
  try {
    const slug = affiliateRefFromParams(new URLSearchParams(window.location.search));
    if (!slug) return;
    const secure = window.location.protocol === 'https:';
    for (const cookie of affiliateCookies(slug, secure)) document.cookie = cookie;
  } catch {
    /* cookies unavailable — attribution is best-effort */
  }
}

/** The stored affiliate slug, re-validated, or '' when there is none. */
export function getAffiliateRef() {
  try {
    return affiliateRefFromCookieString(document.cookie);
  } catch {
    return '';
  }
}
