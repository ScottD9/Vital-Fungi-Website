/**
 * Checkout flow:
 *   1. Stripe Payment Link, when the cart is one line × 1 and a link exists.
 *   2. Otherwise POST the cart to the Pages Function, which returns a Stripe
 *      Checkout URL.
 *   3. If neither is available (static preview, function returns 404/503,
 *      network error) show an honest "coming soon" notice. Nothing is ever
 *      submitted or marked as paid from the browser.
 */
import { CHECKOUT_ENDPOINT, getPaymentLink } from '../config/stripe.js';
import { REGION } from './region.js';
import { getAffiliateRef } from './affiliate.js';

export const SUPPORT_EMAIL = 'support@vitalfunginutrition.com';
const MAILTO = `mailto:${SUPPORT_EMAIL}?subject=Vital%20Fungi%20order`;

function paymentLinkFor(lines) {
  if (lines.length !== 1 || lines[0].qty !== 1) return '';
  return getPaymentLink(lines[0].id, lines[0].mode);
}

async function createSessionUrl(lines) {
  const payload = {
    region: REGION,
    items: lines.map(({ id, qty, mode }) => ({ id, qty, mode })),
  };
  // The function prefers the vf_ref cookie; this is the fallback copy.
  const affiliateRef = getAffiliateRef();
  if (affiliateRef) payload.affiliateRef = affiliateRef;

  const res = await fetch(CHECKOUT_ENDPOINT, {
    method: 'POST',
    credentials: 'same-origin', // send the vf_ref / vf_region cookies
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) return '';
  const data = await res.json();
  return typeof data?.url === 'string' && data.url.startsWith('https://') ? data.url : '';
}

/** Resolves true when the browser is being redirected to Stripe. */
export async function startCheckout(lines) {
  if (!lines.length) return false;

  const link = paymentLinkFor(lines);
  if (link) {
    window.location.assign(link);
    return true;
  }

  try {
    const url = await createSessionUrl(lines);
    if (url) {
      window.location.assign(url);
      return true;
    }
  } catch {
    /* fall through to the notice */
  }

  showCheckoutNotice();
  return false;
}

let notice;

export function showCheckoutNotice() {
  if (!notice) {
    notice = document.createElement('dialog');
    notice.className = 'notice';
    notice.setAttribute('aria-labelledby', 'notice-title');
    notice.setAttribute('aria-describedby', 'notice-body');
    notice.innerHTML = `
      <p class="eyebrow">Checkout</p>
      <h2 id="notice-title">Online checkout is coming soon.</h2>
      <p id="notice-body">
        Email <a href="${MAILTO}">${SUPPORT_EMAIL}</a> to order.
        Your cart stays saved on this device.
      </p>
      <div class="notice-actions">
        <a class="btn btn--primary" href="${MAILTO}">Email us to order</a>
        <button type="button" class="btn btn--ghost" data-notice-close>Close</button>
      </div>`;
    notice.querySelector('[data-notice-close]').addEventListener('click', () => notice.close());
    notice.addEventListener('click', (event) => {
      if (event.target === notice) notice.close();
    });
    document.body.append(notice);
  }
  if (!notice.open) notice.showModal();
  notice.querySelector('[data-notice-close]').focus();
}
