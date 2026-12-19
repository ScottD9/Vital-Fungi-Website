/**
 * Storefront region (browser side).
 *
 *   au      vitalfunginutrition.com.au — AUD
 *   global  vitalfunginutrition.com    — USD
 *
 * On preview hosts (*.pages.dev, localhost) the region can be chosen with
 * ?region=au / ?region=global; the choice is remembered in the vf_region cookie
 * (the Pages middleware also sets it and strips the query parameter).
 */
import { getRegionConfig, isRegion, regionForHost } from '../../shared/catalog.js';

const PROD = {
  'vitalfunginutrition.com.au': 'au',
  'www.vitalfunginutrition.com.au': 'au',
  'vitalfunginutrition.com': 'global',
  'www.vitalfunginutrition.com': 'global',
};

function readCookie(name) {
  const m = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
  return m ? decodeURIComponent(m[1]) : '';
}

export const HOSTNAME = window.location.hostname.toLowerCase();
export const IS_PREVIEW_HOST = !(HOSTNAME in PROD);

function detect() {
  if (!IS_PREVIEW_HOST) return PROD[HOSTNAME];
  const q = new URLSearchParams(window.location.search).get('region');
  if (isRegion(q)) {
    try {
      document.cookie = `vf_region=${q}; Max-Age=2592000; Path=/; SameSite=Lax${
        window.location.protocol === 'https:' ? '; Secure' : ''
      }`;
    } catch {
      /* ignore */
    }
    return q;
  }
  const c = readCookie('vf_region');
  if (isRegion(c)) return c;
  return regionForHost(HOSTNAME);
}

export const REGION = detect();
export const REGION_CONFIG = getRegionConfig(REGION);
export const CURRENCY = REGION_CONFIG.currency;

document.documentElement.dataset.region = REGION;

/**
 * Region-specific copy. Elements marked data-region-content="au|global" are
 * shown only for that region; elements with data-region-only are removed from
 * the other region. Footer switcher links point at the other region.
 */
export function applyRegionContent() {
  document.querySelectorAll('[data-region-content]').forEach((el) => {
    el.hidden = el.dataset.regionContent !== REGION;
  });
  document.querySelectorAll('[data-region-only]').forEach((el) => {
    if (el.dataset.regionOnly !== REGION) el.remove();
  });

  document.querySelectorAll('[data-region-switch]').forEach((link) => {
    const target = link.dataset.regionSwitch;
    if (!isRegion(target)) return;
    const cfg = getRegionConfig(target);
    const path = window.location.pathname.replace(/\.html$/, '');
    const samePath = path === '/404' ? '/' : path;
    link.href = IS_PREVIEW_HOST
      ? `${samePath}?region=${target}`
      : `${cfg.origin}${samePath}?region=${target}`;
    if (target === REGION) {
      link.setAttribute('aria-current', 'true');
      link.removeAttribute('href');
    }
  });

}
