import { SHIPPING_FLAT } from '../../shared/catalog.js';
import { REGION, REGION_CONFIG } from './region.js';
import { money } from './util.js';

const THRESHOLD = money(REGION_CONFIG.freeShippingThresholdCents, { compact: true });
const PHRASE = REGION_CONFIG.shippingPhrase;
// AU: the A$99 2-Pack sits exactly on the threshold, so say "$99 or more".
const THRESHOLD_PHRASE = REGION === 'au' ? `of ${THRESHOLD} or more` : `over ${THRESHOLD}`;

/** What to say about the shipping cost when it is not free. */
export function shippingCostLabel() {
  return typeof SHIPPING_FLAT[REGION] === 'number'
    ? `${money(Math.round(SHIPPING_FLAT[REGION] * 100))} flat-rate shipping`
    : 'Shipping calculated at checkout';
}

export function shippingProgressMarkup() {
  return `
    <p class="ship-text" data-ship-text></p>
    <div class="ship-bar" role="progressbar" aria-label="Progress towards free shipping"
         aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" data-ship-bar>
      <span class="ship-bar-fill" data-ship-fill></span>
    </div>
    <p class="ship-note" data-ship-note></p>`;
}

/** Updates a progress block (created with shippingProgressMarkup) from cart totals. */
export function updateShippingProgress(root, totals) {
  const text = root.querySelector('[data-ship-text]');
  const bar = root.querySelector('[data-ship-bar]');
  const fill = root.querySelector('[data-ship-fill]');
  const note = root.querySelector('[data-ship-note]');
  const pct = Math.round(totals.progress * 100);

  root.classList.toggle('is-unlocked', totals.freeShipping);
  bar.setAttribute('aria-valuenow', String(pct));
  fill.style.transform = `scaleX(${totals.progress})`;

  let message;
  let noteText = '';
  if (totals.count === 0) {
    message = `Free ${PHRASE} on orders ${THRESHOLD_PHRASE}`;
  } else if (totals.freeShipping) {
    message = `You’ve unlocked free ${PHRASE}`;
  } else {
    message = `You’re ${money(totals.remainingCents)} away from free ${PHRASE}`;
    noteText = shippingCostLabel();
  }
  text.textContent = message;
  bar.setAttribute('aria-valuetext', message);
  note.textContent = noteText;
  note.hidden = noteText === '';
}
