import { addSelectionToCart, onSelectionChange } from './selector.js';
import { money } from './util.js';

/** Mobile menu toggle. */
export function initNav() {
  const toggle = document.querySelector('[data-nav-toggle]');
  const nav = document.getElementById('site-nav');
  if (!toggle || !nav) return;

  const setOpen = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('is-open', open);
  };

  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', (event) => {
    if (event.target.closest('a')) setOpen(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      setOpen(false);
      toggle.focus();
    }
  });
}

/**
 * Sticky mobile CTA. Before the shopper has reached the bundle selector it
 * scrolls there ("Choose your bundle"); afterwards it adds the selected
 * bundle to the cart.
 */
export function initStickyCta() {
  const bar = document.querySelector('[data-sticky-cta]');
  const hero = document.querySelector('.hero');
  const bundles = document.getElementById('bundles');
  const footer = document.querySelector('.site-footer');
  if (!bar || !hero || !bundles || !('IntersectionObserver' in window)) return;

  const label = bar.querySelector('[data-sticky-label]');
  const button = bar.querySelector('[data-sticky-button]');
  const visible = new Map();
  let reachedBundles = false;

  const refresh = () => {
    const show = !visible.get(hero) && !visible.get(bundles) && !visible.get(footer);
    bar.classList.toggle('is-visible', show);
    bar.inert = !show;
    document.body.classList.toggle('has-sticky-cta', show);
    button.textContent = reachedBundles ? 'Add to cart' : 'Choose your bundle';
  };

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        visible.set(entry.target, entry.isIntersecting);
        if (entry.target === bundles && entry.isIntersecting) reachedBundles = true;
      });
      refresh();
    },
    { threshold: 0.05 },
  );
  [hero, bundles, footer].filter(Boolean).forEach((el) => {
    visible.set(el, el === hero);
    observer.observe(el);
  });

  onSelectionChange(({ product, qty, mode, totalCents }) => {
    label.textContent = `${product.name}${qty > 1 ? ` × ${qty}` : ''} · ${money(totalCents)}${
      mode === 'subscription' ? ' subscription' : ''
    }`;
  });

  button.addEventListener('click', () => {
    if (reachedBundles) addSelectionToCart();
    else bundles.scrollIntoView();
  });
  bar.inert = true;
}
