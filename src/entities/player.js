// player.js — Player entity (dokumen teknis V2 §8). V1 fields kept, plus XP/level
// (doc §8.1) and serialize/deserialize for the save system (doc §13).
import { PLAYER, WORLD_W, WORLD_H, XP } from '../config.js';
import { clamp } from '../core/random.js';

export function createPlayer() {
  return {
    x: WORLD_W / 2, y: WORLD_H / 2, vx: 0, vy: 0,
    hp: PLAYER.maxHp, hunger: PLAYER.maxHunger, stamina: PLAYER.maxStamina,
    facing: -Math.PI / 2, swing: 0, swingT: 0, hurtT: 0,
    hasTorch: false, hasSpear: false, torchLit: false, tool: 'axe',
    moving: false, sprinting: false,
    // V2: level & XP
    level: 1, xp: 0, xpToNext: XP.levelBase, maxHp: PLAYER.maxHp,
  };
}

/**
 * Grant XP; levels up as needed. On level-up max HP grows and the player heals
 * to full (doc §8.1). Returns how many levels were gained.
 */
export function gainXp(player, amount, onLevelUp) {
  player.xp += amount;
  let gained = 0;
  while (player.xp >= player.xpToNext) {
    player.xp -= player.xpToNext;
    player.level += 1;
    player.xpToNext = Math.floor(player.xpToNext * XP.levelMult);
    player.maxHp += XP.hpPerLevel;
    player.hp = player.maxHp;
    gained += 1;
    if (onLevelUp) onLevelUp(player.level);
  }
  return gained;
}

export function serializePlayer(p) {
  return {
    x: p.x, y: p.y, hp: p.hp, hunger: p.hunger, stamina: p.stamina,
    facing: p.facing, hasTorch: p.hasTorch, hasSpear: p.hasSpear,
    torchLit: p.torchLit, tool: p.tool,
    level: p.level, xp: p.xp, xpToNext: p.xpToNext, maxHp: p.maxHp,
  };
}

export function deserializePlayer(p, data) {
  Object.assign(p, {
    x: data.x, y: data.y, hp: data.hp, hunger: data.hunger, stamina: data.stamina,
    facing: data.facing, hasTorch: data.hasTorch, hasSpear: data.hasSpear,
    torchLit: data.torchLit, tool: data.tool,
    level: data.level || 1, xp: data.xp || 0,
    xpToNext: data.xpToNext || XP.levelBase,
    maxHp: data.maxHp || PLAYER.maxHp,
  });
  p.hp = clamp(p.hp, 0, p.maxHp);
  p.swingT = 0; p.hurtT = 0; p.moving = false; p.sprinting = false;
}
