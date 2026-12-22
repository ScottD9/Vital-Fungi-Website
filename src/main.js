import { applyRegionContent } from './js/region.js';
import { initAffiliate } from './js/affiliate.js';
import { cart } from './js/cart.js';
import { initCartDrawer } from './js/cart-drawer.js';
import { initNav, initStickyCta } from './js/nav.js';
import { initSelector } from './js/selector.js';
import { initReviews } from './js/reviews.js';

document.documentElement.classList.add('js');
applyRegionContent();
initAffiliate();

initCartDrawer();
initNav();
if (initSelector()) initStickyCta();
initReviews();

// Stripe redirects to /success?session_id=… after a completed checkout;
// only then is the saved cart cleared.
if (document.body.dataset.page === 'success') {
  const sessionId = new URLSearchParams(window.location.search).get('session_id');
  if (sessionId) cart.clear();
}
