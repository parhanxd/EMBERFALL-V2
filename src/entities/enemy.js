// enemy.js — Enemy entity + AI (dokumen teknis V2 §11). The AI is the V1 behaviour,
// extracted verbatim from world.step: chase, fear firelight, knockback, walls block,
// attack. Only the wiring moved — the numbers did not.
import { WORLD_W, WORLD_H, PLAYER, ENEMIES, NIGHT } from '../config.js';
import { randRange, clamp, dist } from '../core/random.js';
import { nearestFire } from '../systems/crafting.js';
import { calculateDamage } from '../systems/combat.js';

export function createEnemy(kind, x, y, day, rng) {
  const base = ENEMIES[kind];
  return {
    kind, x, y,
    hp: base.hp + (day - 1) * 4, speed: base.speed + (day - 1) * 4,
    radius: base.radius, facing: 0, flash: 0, kx: 0, ky: 0, attackCd: 0,
    phase: rng() * 6.28, dead: false, feared: false,
  };
}

/** Spawn one night enemy at a random bearing from the player (V1 rules). */
export function spawnEnemy(world) {
  const p = world.player;
  const kind = world.rng() < NIGHT.wolfChance ? 'wolf' : 'wisp';
  const ang = world.rng() * Math.PI * 2;
  const r = randRange(world.rng, 520, 680);
  const x = clamp(p.x + Math.cos(ang) * r, 40, WORLD_W - 40);
  const y = clamp(p.y + Math.sin(ang) * r, 40, WORLD_H - 40);
  const e = createEnemy(kind, x, y, world.day, world.rng);
  world.enemies.push(e);
  world.floater(x, y - 24, `${ENEMIES[kind].name} approaches…`, '#c9a7ff');
  return e;
}

/** One fixed step of a single enemy. Mutates the enemy, the player, and walls. */
export function updateEnemy(e, world, dt, sounds) {
  const p = world.player;
  const nightNow = world.isNight();
  if (e.flash > 0) e.flash -= dt;
  const d = dist(e.x, e.y, p.x, p.y);
  // Fire fear, with hysteresis (V2 fix #6): V1 flipped fear on/off at a single
  // radius, so a wisp ping-ponged across the boundary and hit the player on
  // every inward pass. Once frightened, the enemy stays frightened until it is
  // well clear of the fire (fear+60), and a frightened enemy never attacks.
  const fearR = ENEMIES[e.kind].fearOfFire;
  const fireNear = nearestFire(world.builds, e.x, e.y, fearR);
  const litTorch = p.hasTorch && p.torchLit && d < 120;
  if (fireNear || litTorch) e.feared = true;
  else if (e.feared && !nearestFire(world.builds, e.x, e.y, fearR + 60) && !litTorch) e.feared = false;
  let tx = p.x;
  let ty = p.y;
  let spd = e.speed * (nightNow ? 1.12 : 0.9);
  if (e.feared) {
    // circle the light at a wary distance instead of charging in
    const anchorFire = fireNear || nearestFire(world.builds, e.x, e.y, fearR + 60);
    const ax = anchorFire ? anchorFire.x : p.x;
    const ay = anchorFire ? anchorFire.y : p.y;
    const ang = Math.atan2(e.y - ay, e.x - ax);
    tx = ax + Math.cos(ang) * (fearR + 30);
    ty = ay + Math.sin(ang) * (fearR + 30);
    spd *= 0.55;
  }
  const dx = tx - e.x;
  const dy = ty - e.y;
  const dd = Math.hypot(dx, dy) || 1;
  e.x += (dx / dd) * spd * dt;
  e.y += (dy / dd) * spd * dt;
  e.facing = Math.atan2(dy, dx);
  // knockback decay
  if (e.kx || e.ky) {
    e.x += e.kx * dt;
    e.y += e.ky * dt;
    e.kx *= 0.82;
    e.ky *= 0.82;
  }
  e.x = clamp(e.x, 20, WORLD_W - 20);
  e.y = clamp(e.y, 20, WORLD_H - 20);
  // walls block hounds
  for (const b of world.builds) {
    if (b.kind !== 'wall') continue;
    const bd = dist(e.x, e.y, b.x, b.y);
    if (bd < 30) {
      e.x = b.x + ((e.x - b.x) / (bd || 1)) * 30;
      e.y = b.y + ((e.y - b.y) / (bd || 1)) * 30;
      b.hp -= 14 * dt;
      if (b.hp <= 0) {
        b.broken = true;
        world.burst(b.x, b.y, '#8a6a3f', 14, 150);
        world.log('A log wall was smashed!');
      }
    }
  }
  // attack (never while frightened — a scared enemy keeps its distance)
  e.attackCd = Math.max(0, (e.attackCd || 0) - dt);
  if (!e.feared && d < e.radius + PLAYER.radius + 6 && e.attackCd <= 0 && p.hurtT <= 0) {
    e.attackCd = 1.1;
    const { damage: dmg, crit } = calculateDamage(ENEMIES[e.kind].damage, 0);
    p.hp -= dmg;
    p.hurtT = PLAYER.hurtCooldown;
    world.burst(p.x, p.y, '#ff5a4e', 8, 120);
    world.floater(p.x, p.y - 26, crit ? `-${dmg} HP CRIT!` : `-${dmg} HP`, '#ff7b6b');
    if (world.events) world.events.emit('player:damage', { amount: dmg, kind: e.kind });
    if (sounds) sounds.hurt();
    if (e.kind === 'wisp') p.hunger = clamp(p.hunger - 6, 0, PLAYER.maxHunger);
  }
}
