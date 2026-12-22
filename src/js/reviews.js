/**
 * Progressive enhancement for the reviews grid: every review is in the HTML;
 * with JS the list starts collapsed to the first six behind a "Show all" button.
 */
export function initReviews() {
  const grid = document.querySelector('[data-reviews]');
  const more = document.querySelector('[data-reviews-more]');
  const toggle = more?.querySelector('[data-reviews-toggle]');
  const firstExtra = grid?.querySelector('.review-card--extra');
  if (!grid || !toggle || !firstExtra) return;

  grid.classList.add('is-collapsed');
  more.hidden = false;

  toggle.addEventListener('click', () => {
    grid.classList.remove('is-collapsed');
    more.hidden = true;
    firstExtra.setAttribute('tabindex', '-1');
    firstExtra.focus({ preventScroll: true });
  });
}
