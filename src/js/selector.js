import {
  MAX_QTY,
  getProducts,
  cartTotals,
  getProduct,
  intervalPhrase,
  unitPriceCents,
} from '../../shared/catalog.js';
import { CURRENCY, REGION } from './region.js';
import { cart } from './cart.js';
import { openCart } from './cart-drawer.js';
import { shippingProgressMarkup, updateShippingProgress } from './shipping.js';
import { announce, clamp, money } from './util.js';

const DEFAULT_ID = 'pack3';
const state = { id: DEFAULT_ID, mode: 'onetime', qty: 1 };
const listeners = new Set();

let form;

function priceRow(product, mode, label) {
  const unit = unitPriceCents(product, mode);
  const perPouch =
    product.pouches > 1
      ? `<span class="price-per">${money(Math.round(unit / product.pouches), { compact: true })}/pouch</span>`
      : '';
  const perServing = `<span class="price-per price-serving">${money(Math.round(unit / (product.pouches * 30)))}/serving</span>`;
  return `
    <span class="price price--${mode}">
      <span class="price-label">${label}</span>
      <span class="price-value">${money(unit, { compact: true })}</span>
      ${perPouch}
      ${perServing}
    </span>`;
}

function cardMarkup(product) {
  const sku = product.id === 'single' ? ` · <span class="sku">SKU ${product.sku}</span>` : '';
  return `
    <label class="bundle-card${product.badge ? ' has-badge' : ''}">
      <input class="visually-hidden" type="radio" name="bundle" value="${product.id}"${product.id === state.id ? ' checked' : ''}>
      ${product.badge ? `<span class="bundle-badge">${product.badge}</span>` : ''}
      <span class="bundle-name">${product.name}</span>
      <span class="bundle-detail">${product.detail}${sku}</span>
      <span class="bundle-tags">${product.tags.map((t) => `<span class="tag">${t}</span>`).join('')}</span>
      <span class="bundle-prices">
        ${priceRow(product, 'onetime', 'One-time')}
        ${priceRow(product, 'subscription', 'Subscribe')}
      </span>
    </label>`;
}

function update() {
  const product = getProduct(state.id, REGION);
  const unit = unitPriceCents(product, state.mode);
  const total = unit * state.qty;
  const isSub = state.mode === 'subscription';

  form.dataset.mode = state.mode;
  form.querySelector('[data-qty-value]').textContent = String(state.qty);
  form.querySelector('[data-qty-dec]').disabled = state.qty <= 1;
  form.querySelector('[data-qty-inc]').disabled = state.qty >= MAX_QTY;

  form.querySelector('[data-summary-name]').textContent =
    `${product.name}${state.qty > 1 ? ` × ${state.qty}` : ''}`;
  form.querySelector('[data-summary-mode]').textContent = isSub
    ? `Subscription · renews every ${intervalPhrase()} · cancel or pause anytime`
    : 'One-time purchase';
  form.querySelector('[data-summary-price]').textContent = `${money(total)} ${CURRENCY}`;
  const was = form.querySelector('[data-summary-was]');
  was.hidden = !isSub;
  form.querySelector('[data-summary-was-value]').textContent = money(product.priceCents * state.qty);

  // Progress reflects the cart as it would be after adding this selection.
  const cartLines = cart.lines;
  const projected = cartTotals([...cartLines, { ...state }], REGION);
  updateShippingProgress(form.querySelector('[data-selector-ship]'), projected);
  form.querySelector('[data-ship-context]').hidden = cartLines.length === 0;

  listeners.forEach((fn) => fn({ ...state, product, totalCents: total }));
}

export function selectBundle(id) {
  if (!form || !getProduct(id, REGION)) return;
  state.id = id;
  const input = form.querySelector(`input[name="bundle"][value="${id}"]`);
  if (input) input.checked = true;
  update();
}

export function addSelectionToCart() {
  const product = getProduct(state.id, REGION);
  cart.add(state.id, state.mode, state.qty);
  announce(`${product.name} added to cart`);
  openCart();
}

/** Lets other UI (the sticky mobile bar) follow the current selection. */
export function onSelectionChange(fn) {
  listeners.add(fn);
  if (form) update();
}

export function initSelector() {
  form = document.querySelector('[data-selector]');
  if (!form) return false;

  form.querySelector('[data-bundle-options]').innerHTML = getProducts(REGION).map(cardMarkup).join('');
  form.querySelector('[data-selector-ship]').innerHTML = shippingProgressMarkup();

  form.addEventListener('change', (event) => {
    const { name, value } = event.target;
    if (name === 'bundle') state.id = value;
    if (name === 'purchase-mode') state.mode = value;
    update();
  });

  form.addEventListener('click', (event) => {
    const btn = event.target.closest('button');
    if (!btn) return;
    if (btn.hasAttribute('data-qty-dec')) state.qty = clamp(state.qty - 1, 1, MAX_QTY);
    else if (btn.hasAttribute('data-qty-inc')) state.qty = clamp(state.qty + 1, 1, MAX_QTY);
    else return;
    update();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    addSelectionToCart();
  });

  // Links such as the hero "Build your ritual" CTA can pre-select a bundle.
  document.addEventListener('click', (event) => {
    const link = event.target.closest('[data-select-bundle]');
    if (link) selectBundle(link.dataset.selectBundle);
  });

  cart.subscribe(update);
  form.classList.add('is-ready');
  update();
  return true;
}
