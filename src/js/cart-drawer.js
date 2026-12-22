import {
  MAX_QTY,
  SUBSCRIPTION_DISCOUNT,
  getProduct,
  intervalPhrase,
  unitPriceCents,
} from '../../shared/catalog.js';
import { CURRENCY, REGION } from './region.js';
import { cart, lineKey } from './cart.js';
import { startCheckout } from './checkout.js';
import { shippingCostLabel, shippingProgressMarkup, updateShippingProgress } from './shipping.js';
import { announce, money } from './util.js';

const DISCOUNT_PCT = Math.round(SUBSCRIPTION_DISCOUNT * 100);

// Compact secure-checkout strip (inline SVG only; mirrors the one in index.html).
const BADGE_FONT = `font-family="system-ui,-apple-system,'Segoe UI',Arial,sans-serif" fill="currentColor" text-anchor="middle"`;
const badge = (label, width, inner) =>
  `<li><svg viewBox="0 0 ${width} 24" width="${width}" height="24" role="img" aria-label="${label}"><rect x=".5" y=".5" width="${width - 1}" height="23" rx="4" fill="none" stroke="currentColor" stroke-opacity=".45"/>${inner}</svg></li>`;
const PAY_TRUST = `
      <div class="pay-trust pay-trust--compact">
        <p class="pay-secure"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>SSL encrypted checkout</p>
        <ul class="pay-badges" aria-label="Accepted payment methods">
          ${badge('Stripe', 46, `<text x="23" y="16" ${BADGE_FONT} font-size="11" font-weight="700" letter-spacing="-.2">stripe</text>`)}
          ${badge('Visa', 40, `<text x="20" y="16.5" ${BADGE_FONT} font-size="11.5" font-weight="800" font-style="italic" letter-spacing=".4">VISA</text>`)}
          ${badge('Mastercard', 40, `<circle cx="16.5" cy="12" r="6" fill="currentColor" fill-opacity=".85"/><circle cx="23.5" cy="12" r="6" fill="none" stroke="currentColor" stroke-width="1.3"/>`)}
          ${badge('American Express', 42, `<text x="21" y="16" ${BADGE_FONT} font-size="10" font-weight="800" letter-spacing=".5">AMEX</text>`)}
          ${badge('Apple Pay', 60, `<text x="30" y="16" ${BADGE_FONT} font-size="10.5" font-weight="600">Apple Pay</text>`)}
          ${badge('Google Pay', 64, `<text x="32" y="16" ${BADGE_FONT} font-size="10.5" font-weight="600">Google Pay</text>`)}
        </ul>
      </div>`;

let drawer;
let body;
let foot;
let ship;

function build() {
  drawer = document.createElement('dialog');
  drawer.className = 'drawer';
  drawer.id = 'cart-drawer';
  drawer.setAttribute('aria-labelledby', 'cart-title');
  drawer.innerHTML = `
    <div class="drawer-panel">
      <header class="drawer-head">
        <h2 id="cart-title">Your cart</h2>
        <button type="button" class="icon-btn" data-cart-close aria-label="Close cart">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
        </button>
      </header>
      <div class="ship-progress drawer-ship" data-cart-ship>${shippingProgressMarkup()}</div>
      <div class="drawer-body" data-cart-body></div>
      <footer class="drawer-foot" data-cart-foot></footer>
    </div>`;
  document.body.append(drawer);

  body = drawer.querySelector('[data-cart-body]');
  foot = drawer.querySelector('[data-cart-foot]');
  ship = drawer.querySelector('[data-cart-ship]');

  drawer.addEventListener('click', onClick);
  drawer.addEventListener('change', onChange);
}

function lineMarkup(line) {
  const product = getProduct(line.id, REGION);
  const key = lineKey(line);
  const unit = unitPriceCents(product, line.mode);
  const isSub = line.mode === 'subscription';
  const was = isSub ? `<s class="cart-line-was"><span class="visually-hidden">One-time price </span>${money(product.priceCents * line.qty)}</s>` : '';
  return `
    <li class="cart-line">
      <div class="cart-line-top">
        <div>
          <p class="cart-line-name">${product.name}</p>
          <p class="cart-line-detail">${product.detail}</p>
        </div>
        <p class="cart-line-price">${was}<span>${money(unit * line.qty)}</span></p>
      </div>
      <div class="cart-line-mode">
        <label class="visually-hidden" for="mode-${key}">Purchase type for ${product.name}</label>
        <select id="mode-${key}" class="select" data-line-mode="${key}" data-focus="mode-${key}">
          <option value="onetime"${isSub ? '' : ' selected'}>One-time purchase</option>
          <option value="subscription"${isSub ? ' selected' : ''}>Subscribe &amp; save ${DISCOUNT_PCT}% · every ${intervalPhrase()}</option>
        </select>
      </div>
      <div class="cart-line-bottom">
        <div class="stepper" role="group" aria-label="Quantity for ${product.name}">
          <button type="button" class="stepper-btn" data-line-dec="${key}" data-focus="dec-${key}" aria-label="Decrease quantity">−</button>
          <span class="stepper-value" aria-live="polite">${line.qty}</span>
          <button type="button" class="stepper-btn" data-line-inc="${key}" data-focus="inc-${key}" aria-label="Increase quantity"${line.qty >= MAX_QTY ? ' disabled' : ''}>+</button>
        </div>
        <button type="button" class="link-btn" data-line-remove="${key}" aria-label="Remove ${product.name} from cart">Remove</button>
      </div>
    </li>`;
}

function render() {
  const lines = cart.lines;
  const totals = cart.totals;
  const focusId = drawer.contains(document.activeElement)
    ? document.activeElement.getAttribute('data-focus')
    : null;

  updateShippingProgress(ship, totals);

  if (!lines.length) {
    body.innerHTML = `
      <div class="cart-empty">
        <p>Your cart is empty.</p>
        <a class="btn btn--ghost" href="/#bundles" data-cart-close>Shop bundles</a>
      </div>`;
    foot.innerHTML = '';
    foot.hidden = true;
  } else {
    body.innerHTML = `<ul class="cart-lines">${lines.map(lineMarkup).join('')}</ul>`;
    foot.hidden = false;
    foot.innerHTML = `
      <dl class="cart-summary">
        <div><dt>Subtotal</dt><dd>${money(totals.subtotalCents)} ${CURRENCY}</dd></div>
        <div><dt>Shipping</dt><dd>${totals.freeShipping ? (REGION === 'au' ? 'Free (AU)' : 'Free') : shippingCostLabel()}</dd></div>
      </dl>
      ${totals.hasSubscription ? `<p class="cart-note">Subscription items renew every ${intervalPhrase()}. Cancel or pause anytime.</p>` : ''}
      <button type="button" class="btn btn--primary btn--block" data-checkout data-focus="checkout">Checkout</button>
      ${PAY_TRUST}
      <p class="cart-note">Prices in ${CURRENCY}${REGION === 'au' ? ', GST included' : ''}. Secure payment by Stripe.</p>`;
  }

  if (focusId) {
    const target = drawer.querySelector(`[data-focus="${focusId}"]:not([disabled])`);
    (target || drawer.querySelector('[data-cart-close]')).focus();
  }

  document.querySelectorAll('[data-cart-count]').forEach((el) => {
    el.textContent = String(totals.count);
    el.hidden = totals.count === 0;
  });
  document.querySelectorAll('[data-cart-open]').forEach((el) => {
    el.setAttribute(
      'aria-label',
      totals.count ? `Open cart, ${totals.count} ${totals.count === 1 ? 'item' : 'items'}` : 'Open cart, empty',
    );
  });
}

function findLine(key) {
  return cart.lines.find((l) => lineKey(l) === key);
}

async function onClick(event) {
  if (event.target === drawer) return closeCart(); // backdrop

  const el = event.target.closest('button, a');
  if (!el) return;

  if (el.hasAttribute('data-cart-close')) return closeCart();

  if (el.dataset.lineInc) {
    const line = findLine(el.dataset.lineInc);
    if (line) cart.setQty(el.dataset.lineInc, line.qty + 1);
  } else if (el.dataset.lineDec) {
    const line = findLine(el.dataset.lineDec);
    if (line) cart.setQty(el.dataset.lineDec, line.qty - 1);
  } else if (el.dataset.lineRemove) {
    const line = findLine(el.dataset.lineRemove);
    cart.remove(el.dataset.lineRemove);
    if (line) announce(`${getProduct(line.id, REGION).name} removed from cart`);
    drawer.querySelector('[data-cart-close]').focus();
  } else if (el.hasAttribute('data-checkout')) {
    el.disabled = true;
    el.textContent = 'Starting checkout…';
    const redirecting = await startCheckout(cart.lines);
    if (!redirecting) {
      el.disabled = false;
      el.textContent = 'Checkout';
    }
  }
}

function onChange(event) {
  const select = event.target.closest('[data-line-mode]');
  if (!select) return;
  const key = select.dataset.lineMode;
  const [id] = key.split(':');
  // Re-focus the select under its new key after the re-render.
  select.setAttribute('data-focus', `mode-${id}:${select.value}`);
  cart.setMode(key, select.value);
}

export function openCart() {
  if (!drawer.open) drawer.showModal();
}

export function closeCart() {
  if (drawer.open) drawer.close();
}

export function initCartDrawer() {
  build();
  render();
  cart.subscribe(render);
  document.addEventListener('click', (event) => {
    const opener = event.target.closest('[data-cart-open]');
    if (opener) {
      event.preventDefault();
      openCart();
    }
  });
}
