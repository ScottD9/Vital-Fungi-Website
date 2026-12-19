/**
 * Stripe Payment Links (optional, client-side).
 *
 * HOW TO FILL IN
 * 1. In the Stripe Dashboard create a Product + Price for each row below
 *    (one-time price, and a recurring price at 10% off for Subscribe & Save).
 * 2. For each price create a Payment Link (Dashboard → Payment Links → New).
 *    - Collect a shipping address (Australia).
 *    - After payment: "Don't show confirmation page" → redirect to
 *      https://vitalfunginutrition.com.au/success?session_id={CHECKOUT_SESSION_ID}
 * 3. Paste each link (https://buy.stripe.com/…) into the matching slot.
 *
 * WHEN A PAYMENT LINK IS USED
 * A Payment Link sells exactly one product, so it is only used when the cart
 * holds a single line with quantity 1 and that slot has a link. Every other
 * cart (mixed items, quantity 2+) goes through the Checkout Session function
 * at /api/create-checkout-session, which needs STRIPE_SECRET_KEY set in
 * Cloudflare Pages. If neither route is available the shopper sees an
 * "online checkout is coming soon" notice — the site never fakes a payment.
 *
 * Product ids must match shared/catalog.js.
 */
export const PAYMENT_LINKS = {
  single: { onetime: '', subscription: '' }, // Vitality Blend 60g — $40.00 / $36.00
  pack2: { onetime: '', subscription: '' }, // 2-Pack — $76.00 / $68.40
  pack3: { onetime: '', subscription: '' }, // 3-Pack — $108.00 / $97.20
  pack6: { onetime: '', subscription: '' }, // 6-Pack — $204.00 / $183.60
  starter: { onetime: '', subscription: '' }, // Starter Kit — $54.00 / $48.60
};

/** Endpoint of the Cloudflare Pages Function that creates Checkout Sessions. */
export const CHECKOUT_ENDPOINT = '/api/create-checkout-session';

const isStripeLink = (url) => typeof url === 'string' && /^https:\/\/\S+$/.test(url.trim());

/** True as soon as at least one Payment Link has been filled in. */
export const STRIPE_ENABLED = Object.values(PAYMENT_LINKS).some(
  (modes) => isStripeLink(modes.onetime) || isStripeLink(modes.subscription),
);

/** Returns the Payment Link for a product/mode, or '' if not configured. */
export function getPaymentLink(id, mode) {
  const url = PAYMENT_LINKS[id]?.[mode];
  return isStripeLink(url) ? url.trim() : '';
}
