/** Formats cents as dollars. `compact` drops ".00" on whole amounts ($108). */
export function money(cents, { compact = false } = {}) {
  const dollars = cents / 100;
  if (compact && Number.isInteger(dollars)) return `$${dollars}`;
  return `$${dollars.toFixed(2)}`;
}

export function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

/** Polite screen-reader announcement. */
export function announce(message) {
  let region = document.getElementById('vf-live');
  if (!region) {
    region = document.createElement('div');
    region.id = 'vf-live';
    region.className = 'visually-hidden';
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    document.body.append(region);
  }
  region.textContent = '';
  requestAnimationFrame(() => {
    region.textContent = message;
  });
}
