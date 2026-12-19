/**
 * Cart store. Lines are { id, mode, qty }, keyed by id + mode, and persisted
 * to localStorage. Nothing here talks to a server.
 */
import { MAX_QTY, MODES, cartTotals, getProduct } from '../../shared/catalog.js';
import { REGION } from './region.js';
import { clamp } from './util.js';

// Separate cart per region/currency, so AUD and USD carts never mix.
const STORAGE_KEY = `vf_cart_v1_${REGION}`;
const listeners = new Set();
let lines = load();

export const lineKey = (line) => `${line.id}:${line.mode}`;

function sanitize(raw) {
  if (!Array.isArray(raw)) return [];
  const merged = new Map();
  for (const item of raw) {
    if (!item || !getProduct(item.id) || !MODES.includes(item.mode)) continue;
    const qty = Number.parseInt(item.qty, 10);
    if (!Number.isFinite(qty) || qty < 1) continue;
    const key = lineKey(item);
    const prev = merged.get(key)?.qty || 0;
    merged.set(key, { id: item.id, mode: item.mode, qty: clamp(prev + qty, 1, MAX_QTY) });
  }
  return [...merged.values()];
}

function load() {
  try {
    return sanitize(JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'));
  } catch {
    return [];
  }
}

function commit(next) {
  lines = sanitize(next);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
  } catch {
    /* storage unavailable (private mode) — cart still works for this page view */
  }
  listeners.forEach((fn) => fn(lines));
}

export const cart = {
  get lines() {
    return lines.map((l) => ({ ...l }));
  },
  get totals() {
    return cartTotals(lines, REGION);
  },
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  add(id, mode, qty = 1) {
    commit([...lines, { id, mode, qty }]);
  },
  setQty(key, qty) {
    commit(
      lines
        .map((l) => (lineKey(l) === key ? { ...l, qty: clamp(qty, 0, MAX_QTY) } : l))
        .filter((l) => l.qty > 0),
    );
  },
  setMode(key, mode) {
    if (!MODES.includes(mode)) return;
    commit(lines.map((l) => (lineKey(l) === key ? { ...l, mode } : l)));
  },
  remove(key) {
    commit(lines.filter((l) => lineKey(l) !== key));
  },
  clear() {
    commit([]);
  },
};

// Keep several open tabs in sync.
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return;
  lines = load();
  listeners.forEach((fn) => fn(lines));
});
