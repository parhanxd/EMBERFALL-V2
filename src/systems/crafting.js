// crafting.js: the inventory, the six recipes from config, and build placement.
// Every craft is a trade: wood and stone spent now buy light, safety or food later.
import { RECIPES, FOOD } from '../config.js';

export const ITEM_NAMES = {
  wood: 'Wood', stone: 'Stone', berry: 'Wildberry', fiber: 'Fiber',
  meat: 'Raw Meat', cooked: 'Roast Meat',
};

export function emptyInventory() {
  return { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0, cooked: 0 };
}

export function addItem(inv, kind, n) {
  if (inv[kind] === undefined) return;
  inv[kind] += n;
}

export function canAfford(inv, cost) {
  return Object.entries(cost).every(([k, v]) => (inv[k] || 0) >= v);
}

export function payCost(inv, cost) {
  for (const [k, v] of Object.entries(cost)) inv[k] -= v;
}

export function recipeById(id) {
  return RECIPES.find((r) => r.id === id);
}

export function recipeByKey(key) {
  return RECIPES.find((r) => r.key === key);
}

/** What the craft bar shows: id, name, cost text, affordable flag. */
export function craftBarState(inv) {
  return RECIPES.map((r) => ({
    id: r.id,
    key: r.key,
    name: r.name,
    desc: r.desc,
    costText: Object.entries(r.cost).map(([k, v]) => `${v} ${ITEM_NAMES[k]}`).join(' + '),
    affordable: canAfford(inv, r.cost),
  }));
}

/**
 * Eat from the inventory. Returns the food eaten, or null when there is nothing
 * of that kind (or raw meat, which must be cooked first).
 */
export function eatItem(inv, kind) {
  if (kind === 'meat') return null; // raw meat is never eaten: cook it at a fire
  if ((inv[kind] || 0) <= 0) return null;
  if (!FOOD[kind]) return null;
  inv[kind] -= 1;
  return FOOD[kind];
}

/** Is there a campfire close enough to cook at / warm up by? */
export function nearestFire(builds, x, y, range) {
  let best = null;
  let bestD = range;
  for (const b of builds) {
    if (b.kind !== 'fire' || b.fuel <= 0) continue;
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < bestD) { bestD = d; best = b; }
  }
  return best;
}

/** Feed a campfire one wood for fuel. Returns true when it ate. */
export function feedFire(inv, fire) {
  if (!fire || inv.wood <= 0) return false;
  inv.wood -= 1;
  fire.fuel = Math.min(100, fire.fuel + 45);
  return true;
}
