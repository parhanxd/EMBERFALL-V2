// world.js — The Hollow Vale itself (dokumen teknis V2 §7, §12, §16). Generation,
// the survival simulation, day/night, weather, and the messages the player reads.
// The V1 simulation, kept behaviour-identical, with the systems extracted:
// generator.js (layout), enemy.js (AI + spawns), combat.js (hit math),
// day-night.js (clock), weather.js (rolls). Plus the two V1 fixes built in:
// tree/rock circle collision, and XP/level (doc §8.1).
import {
  STEP, WORLD_W, WORLD_H, DAY_LENGTH, PLAYER, NODES,
  ENEMIES, NIGHT, WEATHER, FIRE, FOOD, XP,
} from '../config.js';
import { mulberry32, randRange, clamp, dist } from '../core/random.js';
import { EventBus } from '../core/event.js';
import { emptyInventory, addItem, nearestFire } from '../systems/crafting.js';
import { createPlayer, gainXp, serializePlayer, deserializePlayer } from '../entities/player.js';
import { spawnEnemy, updateEnemy } from '../entities/enemy.js';
import { inSwingArc, calculateDamage } from '../systems/combat.js';
import { daylight, isNight, dayName, clockText } from '../systems/day-night.js';
import { rollWeather } from '../systems/weather.js';
import { generateWorld } from './generator.js';

export const EVENT_OVER = 1;
export const EVENT_DAY = 2;
export const EVENT_NIGHT = 4;

const KIND_LABEL = { tree: 'Pine', rock: 'Boulder', bush: 'Berry Bush', grass: 'Tall Grass' };

export class World {
  constructor(seed, events) {
    this.seed = seed || 1337;
    this.events = events || new EventBus();
    this.reset();
  }

  reset() {
    const rng = mulberry32(this.seed);
    this.rng = rng;
    this.time = 0;
    this.day = 1;
    this.dayFrac = 0.06; // start just after dawn
    this.wasNight = false;
    this.spawnTimer = 8;
    this.weatherTimer = WEATHER.rollEvery;
    this.weather = { kind: 'clear', t: 0, dur: 0 };
    this.rainDrops = [];
    this.player = createPlayer();
    this.inv = emptyInventory();
    const layout = generateWorld(rng);
    this.nodes = layout.nodes;
    this.ponds = layout.ponds;
    this.flowers = layout.flowers;
    this.stumps = layout.stumps;
    this.decorRocks = layout.decorRocks;
    this.builds = [];
    this.enemies = [];
    this.pickups = [];
    this.particles = [];
    this.floaters = [];
    this.messages = [];
    this.kills = 0;
    this.gathered = 0;
    this.crafted = 0;
    this.built = 0;
    this.over = false;
    this.causeOfDeath = '';
    this.placing = null; // recipe id being placed, or null
    this.placeOk = false;
    this.objective = 'Gather wood and stone before nightfall';
  }

  // ---- derived state -------------------------------------------------------

  daylight() { return daylight(this.dayFrac); }
  isNight() { return isNight(this.dayFrac); }
  isDusk() { return this.dayFrac >= 0.58 && this.dayFrac < 0.68; }
  dayName() { return dayName(this.dayFrac); }
  clockText() { return clockText(this.dayFrac); }

  score() { return (this.day - 1) * 100 + this.kills * 10 + this.gathered + this.built * 5; }

  log(text) {
    this.messages.unshift({ text, t: 0 });
    if (this.messages.length > 5) this.messages.pop();
  }

  floater(x, y, text, color) {
    this.floaters.push({ x, y, text, color: color || '#f2e8c9', t: 0 });
  }

  burst(x, y, color, n, speed) {
    for (let i = 0; i < (n || 8); i += 1) {
      const a = this.rng() * Math.PI * 2;
      const s = randRange(this.rng, 30, speed || 120);
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: randRange(this.rng, 0.3, 0.7), color, size: randRange(this.rng, 2, 4.5) });
    }
  }

  /** XP award with a level-up message. */
  awardXp(amount, label) {
    const gained = gainXp(this.player, amount, (level) => {
      this.log(`Level ${level}! Max HP up to ${this.player.maxHp}.`);
      this.floater(this.player.x, this.player.y - 30, `LEVEL ${level}!`, '#ffd23f');
      this.events.emit('player:levelup', { level });
    });
    void gained;
    void label;
  }

  // ---- actions -------------------------------------------------------------

  /** Swing the equipped tool toward (wx, wy). Harvests nodes, hits enemies. */
  swing(wx, wy, sounds) {
    const p = this.player;
    if (p.swingT > 0 || this.over) return;
    p.facing = Math.atan2(wy - p.y, wx - p.x);
    p.swingT = PLAYER.swingTime;
    p.swing = 1;
    const range = p.tool === 'spear' && p.hasSpear ? PLAYER.spearRange : PLAYER.axeRange;
    const dmg = p.tool === 'spear' && p.hasSpear ? PLAYER.spearDamage : PLAYER.axeDamage;
    const arc = p.tool === 'spear' && p.hasSpear ? PLAYER.spearArc : PLAYER.axeArc;
    let hitSomething = false;
    for (const node of this.nodes) {
      if (node.hp <= 0) continue;
      if (!inSwingArc(p.x, p.y, node.x, node.y, p.facing, range + NODES[node.kind].radius, arc)) continue;
      node.hp -= 1;
      hitSomething = true;
      this.burst(node.x, node.y - 10, node.kind === 'tree' ? '#8a6a3f' : node.kind === 'rock' ? '#b9b9c0' : '#c94f6d', 6, 90);
      if (sounds) sounds.chop();
      if (node.hp <= 0) {
        node.respawn = NODES[node.kind].respawn;
        const yields = NODES[node.kind].yield;
        for (const [k, v] of Object.entries(yields)) {
          addItem(this.inv, k, v);
          this.gathered += v;
          this.floater(node.x, node.y - 24, `+${v} ${k}`, '#ffd23f');
        }
        this.awardXp(XP.gather);
        if (sounds) sounds.pickup();
      }
      break;
    }
    if (!hitSomething) {
      for (const e of this.enemies) {
        if (!inSwingArc(p.x, p.y, e.x, e.y, p.facing, range + e.radius, arc)) continue;
        const { damage, crit } = calculateDamage(dmg, 0);
        e.hp -= damage;
        e.flash = 0.15;
        const ang = Math.atan2(e.y - p.y, e.x - p.x);
        e.kx = Math.cos(ang) * 260;
        e.ky = Math.sin(ang) * 260;
        hitSomething = true;
        this.burst(e.x, e.y, '#ff5a4e', 10, 140);
        if (crit) this.floater(e.x, e.y - 28, `CRIT ${damage}!`, '#ffd23f');
        if (sounds) sounds.hit();
        if (e.hp <= 0) this.killEnemy(e, sounds);
        break;
      }
    }
    if (!hitSomething && sounds) this.whoosh(sounds);
  }

  whoosh(sounds) { sounds.noise(0.07, 0.08, 1600); }

  killEnemy(e, sounds) {
    e.dead = true;
    this.kills += 1;
    const drop = ENEMIES[e.kind].drop;
    for (const [k, v] of Object.entries(drop)) {
      this.pickups.push({ kind: k, x: e.x + randRange(this.rng, -14, 14), y: e.y + randRange(this.rng, -14, 14), n: v, t: 0 });
    }
    this.floater(e.x, e.y - 20, `${ENEMIES[e.kind].name} slain  +${ENEMIES[e.kind].score}`, '#ffd23f');
    this.burst(e.x, e.y, '#9a8cff', 16, 180);
    this.awardXp(Math.round(XP.kill * ENEMIES[e.kind].score / 10));
    this.events.emit('enemy:killed', { kind: e.kind });
    if (sounds) sounds.wolfDie();
  }

  eat(kind, sounds) {
    if (this.over) return false;
    const p = this.player;
    if (kind === 'berry' && this.inv.berry > 0) {
      this.inv.berry -= 1;
      p.hunger = clamp(p.hunger + FOOD.berry.hunger, 0, PLAYER.maxHunger);
      p.hp = clamp(p.hp + FOOD.berry.hp, 0, p.maxHp);
      this.floater(p.x, p.y - 26, `+${FOOD.berry.hunger} hunger`, '#8fe388');
      if (sounds) sounds.eat();
      return true;
    }
    if (kind === 'cooked' && this.inv.cooked > 0) {
      this.inv.cooked -= 1;
      p.hunger = clamp(p.hunger + FOOD.cooked.hunger, 0, PLAYER.maxHunger);
      p.hp = clamp(p.hp + FOOD.cooked.hp, 0, p.maxHp);
      this.floater(p.x, p.y - 26, `+${FOOD.cooked.hunger} hunger  +${FOOD.cooked.hp} HP`, '#8fe388');
      if (sounds) sounds.eat();
      return true;
    }
    return false;
  }

  /** Place a building at (x, y) if the spot is legal. Returns true on success. */
  placeBuild(kind, x, y, sounds) {
    if (x < 80 || x > WORLD_W - 80 || y < 80 || y > WORLD_H - 80) return false;
    for (const pond of this.ponds) if (dist(x, y, pond.x, pond.y) < pond.r + 30) return false;
    for (const b of this.builds) if (dist(x, y, b.x, b.y) < 64) return false;
    for (const node of this.nodes) if (node.hp > 0 && dist(x, y, node.x, node.y) < 56) return false;
    const build = { kind, x, y, fuel: kind === 'fire' ? FIRE.fuelMax : 0, hp: kind === 'wall' ? 60 : 100, phase: this.rng() * 6.28 };
    this.builds.push(build);
    this.built += 1;
    this.burst(x, y, '#ffd23f', 12, 110);
    if (sounds) sounds.build();
    if (kind === 'fire') this.log('Campfire lit — its light holds the hounds back.');
    if (kind === 'shelter') this.log('Shelter built — rest here to heal through the night.');
    if (kind === 'wall') this.log('Log wall raised.');
    return true;
  }

  // ---- save/load -----------------------------------------------------------

  /** Plain-data snapshot for the save system (doc §13.1). */
  serialize() {
    return {
      seed: this.seed,
      time: this.time,
      day: this.day,
      dayFrac: this.dayFrac,
      player: serializePlayer(this.player),
      inv: { ...this.inv },
      builds: this.builds.map((b) => ({ kind: b.kind, x: b.x, y: b.y, fuel: b.fuel, hp: b.hp })),
      nodes: this.nodes.map((n) => ({ hp: n.hp, respawn: n.respawn })),
      kills: this.kills, gathered: this.gathered, crafted: this.crafted, built: this.built,
      weather: { ...this.weather },
    };
  }

  /** Restore a snapshot. The layout is regenerated from the seed, then state applied. */
  deserialize(data) {
    if (!data) return false;
    this.seed = data.seed || this.seed;
    this.reset();
    this.time = data.time || 0;
    this.day = data.day || 1;
    this.dayFrac = data.dayFrac || 0.06;
    this.wasNight = this.isNight();
    deserializePlayer(this.player, data.player || {});
    Object.assign(this.inv, data.inv || {});
    this.builds = (data.builds || []).map((b) => ({ ...b, phase: this.rng() * 6.28 }));
    (data.nodes || []).forEach((saved, i) => {
      if (this.nodes[i]) { this.nodes[i].hp = saved.hp; this.nodes[i].respawn = saved.respawn; }
    });
    this.kills = data.kills || 0;
    this.gathered = data.gathered || 0;
    this.crafted = data.crafted || 0;
    this.built = data.built || 0;
    if (data.weather) this.weather = { ...data.weather };
    this.over = false;
    this.causeOfDeath = '';
    this.objective = `Day ${this.day} — continue surviving`;
    return true;
  }

  // ---- simulation ----------------------------------------------------------

  /** Advance the world one fixed step. `move` is {x,y} -1..1, `sprint` bool. */
  step(dt, move, sprint, sounds) {
    if (this.over) {
      this.updateFx(dt);
      return 0;
    }
    let events = 0;
    this.time += dt;
    this.dayFrac += dt / DAY_LENGTH;
    if (this.dayFrac >= 1) {
      this.dayFrac -= 1;
      this.day += 1;
      events |= EVENT_DAY;
      this.log(`Day ${this.day} — the Vale wakes again.`);
      if (sounds) sounds.dawn();
      this.events.emit('day:changed', { day: this.day });
      this.objective = this.day === 2 ? 'Night is coming — build a campfire (press 1)' : `Survive day ${this.day} — fortify your camp`;
    }
    const nightNow = this.isNight();
    if (nightNow && !this.wasNight) {
      events |= EVENT_NIGHT;
      this.log('Night falls. Gloomhounds stir in the dark…');
      if (sounds) { sounds.nightfall(); sounds.howl(); }
      this.events.emit('night', { day: this.day });
      this.objective = 'Survive the night — stay near firelight';
    }
    this.wasNight = nightNow;

    const p = this.player;
    // movement
    const speed = sprint && p.stamina > 1 ? PLAYER.sprintSpeed : PLAYER.speed;
    p.sprinting = sprint && p.stamina > 1 && (move.x !== 0 || move.y !== 0);
    p.moving = move.x !== 0 || move.y !== 0;
    if (p.moving) p.facing = Math.atan2(move.y, move.x);
    p.x = clamp(p.x + move.x * speed * dt, 30, WORLD_W - 30);
    p.y = clamp(p.y + move.y * speed * dt, 30, WORLD_H - 30);
    // collide with ponds (shallow: slow, not blocked) and walls/nodes (soft push)
    for (const pond of this.ponds) {
      const d = dist(p.x, p.y, pond.x, pond.y);
      if (d < pond.r - 10) { p.x = pond.x + ((p.x - pond.x) / (d || 1)) * (pond.r - 10); p.y = pond.y + ((p.y - pond.y) / (d || 1)) * (pond.r - 10); }
    }
    for (const b of this.builds) {
      if (b.kind !== 'wall') continue;
      const d = dist(p.x, p.y, b.x, b.y);
      if (d < 34) { p.x = b.x + ((p.x - b.x) / (d || 1)) * 34; p.y = b.y + ((p.y - b.y) / (d || 1)) * 34; }
    }
    // V1 FIX (audit #1): solid nodes — trees and rocks block the player.
    // Bushes and grass stay walk-through so gathering never gets stuck.
    for (const node of this.nodes) {
      if (node.hp <= 0) continue;
      if (node.kind !== 'tree' && node.kind !== 'rock') continue;
      const r = NODES[node.kind].radius + PLAYER.radius;
      const d = dist(p.x, p.y, node.x, node.y);
      if (d < r) {
        p.x = node.x + ((p.x - node.x) / (d || 1)) * r;
        p.y = node.y + ((p.y - node.y) / (d || 1)) * r;
      }
    }

    // stamina
    if (p.sprinting) p.stamina = clamp(p.stamina - PLAYER.sprintDrain * dt, 0, PLAYER.maxStamina);
    else p.stamina = clamp(p.stamina + PLAYER.staminaRegen * dt, 0, PLAYER.maxStamina);

    // hunger + starvation
    const nearShelter = this.builds.some((b) => b.kind === 'shelter' && dist(p.x, p.y, b.x, b.y) < 90);
    const hungerRate = PLAYER.hungerDrain * (nearShelter ? 0.55 : 1) * (nightNow ? 1.15 : 1);
    p.hunger = clamp(p.hunger - hungerRate * dt, 0, PLAYER.maxHunger);
    if (p.hunger <= 0) {
      p.hp -= PLAYER.starveDps * dt;
      if (Math.floor(this.time * 2) !== Math.floor((this.time - dt) * 2)) this.floater(p.x, p.y - 26, 'Starving!', '#ff7b6b');
    }

    // warmth / healing near fire and shelter
    const fire = nearestFire(this.builds, p.x, p.y, 130);
    if (fire) p.hp = clamp(p.hp + PLAYER.fireRegen * dt, 0, p.maxHp);
    if (nearShelter && nightNow) p.hp = clamp(p.hp + PLAYER.shelterRegen * dt, 0, p.maxHp);

    // swing + hurt timers
    if (p.swingT > 0) p.swingT -= dt;
    if (p.hurtT > 0) p.hurtT -= dt;

    // nodes respawn
    for (const node of this.nodes) {
      if (node.hp <= 0) {
        node.respawn -= dt;
        if (node.respawn <= 0) { node.hp = node.maxHp; }
      }
    }

    // campfires burn down; rain hurries them
    const raining = this.weather.kind === 'rain';
    for (const b of this.builds) {
      if (b.kind !== 'fire') continue;
      b.fuel -= FIRE.fuelBurn * dt * (raining ? 1.8 : 1);
      if (b.fuel <= 0) { b.fuel = 0; }
    }

    // pickups
    for (const pk of this.pickups) {
      pk.t += dt;
      if (dist(p.x, p.y, pk.x, pk.y) < 34) {
        addItem(this.inv, pk.kind, pk.n);
        this.gathered += pk.n;
        this.floater(pk.x, pk.y - 18, `+${pk.n} ${pk.kind}`, '#ffd23f');
        if (sounds) sounds.pickup();
        pk.taken = true;
      }
    }
    this.pickups = this.pickups.filter((pk) => !pk.taken && pk.t < 60);

    // night spawns
    if (nightNow) {
      this.spawnTimer -= dt;
      const cap = Math.min(NIGHT.maxPack + (this.day - 1), NIGHT.maxPackCap);
      if (this.spawnTimer <= 0 && this.enemies.length < cap) {
        this.spawnTimer = Math.max(5, NIGHT.spawnEvery * Math.pow(NIGHT.spawnShrink, this.day - 1));
        spawnEnemy(this);
      }
    } else {
      this.spawnTimer = Math.max(this.spawnTimer, 4);
    }

    // enemies
    for (const e of this.enemies) {
      if (e.dead) continue;
      updateEnemy(e, this, dt, sounds);
    }
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.builds = this.builds.filter((b) => !b.broken);

    // weather
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.weatherTimer = WEATHER.rollEvery;
      const next = rollWeather(this.rng);
      this.weather = next;
      if (next.kind === 'rain') this.log('Rain moves in — fires burn faster.');
      if (next.kind === 'fog') this.log('Fog rolls across the Vale.');
    }
    if (this.weather.kind !== 'clear') {
      this.weather.t += dt;
      if (this.weather.t > this.weather.dur) { this.weather = { kind: 'clear', t: 0, dur: 0 }; }
    }

    // rain drops (visual only)
    if (this.weather.kind === 'rain') {
      for (let i = 0; i < 3; i += 1) {
        this.rainDrops.push({ x: p.x + randRange(this.rng, -700, 700), y: p.y + randRange(this.rng, -450, 450), s: randRange(this.rng, 500, 800) });
      }
    }
    for (const drop of this.rainDrops) drop.y += drop.s * dt;
    if (this.rainDrops.length > 400) this.rainDrops.splice(0, this.rainDrops.length - 400);

    // death
    if (p.hp <= 0) {
      p.hp = 0;
      this.over = true;
      this.causeOfDeath = p.hunger <= 0 ? 'Starved in the Hollow Vale' : 'Torn down by the dark';
      if (sounds) sounds.gameover();
      return EVENT_OVER;
    }

    this.updateFx(dt);
    for (const m of this.messages) m.t += dt;
    this.messages = this.messages.filter((m) => m.t < 7);
    return events;
  }

  updateFx(dt) {
    for (const pt of this.particles) {
      pt.t += dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.96;
      pt.vy *= 0.96;
    }
    this.particles = this.particles.filter((pt) => pt.t < pt.life);
    for (const f of this.floaters) { f.t += dt; f.y -= 22 * dt; }
    this.floaters = this.floaters.filter((f) => f.t < 1.4);
  }

  /** Objective hint shown under the HUD. */
  objectiveText() {
    if (this.over) return '';
    return this.objective;
  }

  nodeLabel(kind) { return KIND_LABEL[kind] || kind; }
}
