// inventory.js — Inventory (dokumen teknis V2 §9.1). The inventory itself lives in
// crafting.js (V1, proven); this module re-exports it under the doc's file name so
// systems import inventory from here and recipes from crafting.js.
export {
  emptyInventory, addItem, canAfford, payCost, eatItem, ITEM_NAMES,
} from './crafting.js';
