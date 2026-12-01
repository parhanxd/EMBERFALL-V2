// smoke.mjs — headless checks for the V2 vertical slice. No browser needed.
// Run: node tests/smoke.mjs (exit 0 = all pass).
import { World } from '../src/world/world.js';
import { SaveSystem } from '../src/systems/save.js';
import { createPlayer, gainXp } from '../src/entities/player.js';
import { canAfford, payCost } from '../src/systems/crafting.js';
import { daylight, isNight, clockText } from '../src/systems/day-night.js';
import { rollWeather } from '../src/systems/weather.js';
import { calculateDamage, inSwingArc } from '../src/systems/combat.js';

const STEP = 1 / 60;
let failures = 0;
function check(name, cond, extra = '') {
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ` — ${extra}` : ''}`);
  if (!cond) failures += 1;
}

// localStorage shim (SaveSystem reads it at construction, not import).
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)); },
  removeItem: (k) => { store.delete(k); },
};

// 1. movement
const w = new World(20261130);
const x0 = w.player.x;
for (let i = 0; i < 60; i += 1) w.step(STEP, { x: 1, y: 0 }, false, null);
check('player moves right', w.player.x > x0 + 100, `x ${x0.toFixed(0)} -> ${w.player.x.toFixed(0)}`);

// 2. tree collision (audit fix #1): stop distance = node radius 26 + player 16 = 42
const tree = w.nodes.find((n) => n.kind === 'tree' && n.hp > 0);
w.player.x = tree.x - 100;
w.player.y = tree.y;
for (let i = 0; i < 120; i += 1) w.step(STEP, { x: 1, y: 0 }, false, null);
const d = Math.hypot(w.player.x - tree.x, w.player.y - tree.y);
check('tree blocks player (dist >= 42)', d >= 42 - 0.01, `dist ${d.toFixed(2)}`);

// 3. swing harvests an isolated node (no neighbour within 160px, so the hit is unambiguous)
let target = null;
let bestGap = 0;
for (const n of w.nodes) {
  if (n.hp <= 0) continue;
  let gap = Infinity;
  for (const m of w.nodes) {
    if (m === n) continue;
    gap = Math.min(gap, Math.hypot(m.x - n.x, m.y - n.y));
  }
  if (gap > bestGap) { bestGap = gap; target = n; }
}
check('isolated node exists for test', bestGap > 120, `gap ${bestGap.toFixed(0)}`);
if (target) {
  w.player.x = target.x - 40;
  w.player.y = target.y;
  const hp0 = target.hp;
  const yieldKind = Object.keys(target.kind === 'tree' ? { wood: 3 } : target.kind === 'rock' ? { stone: 3 } : target.kind === 'bush' ? { berry: 4 } : { fiber: 2 })[0];
  const before = w.inv[yieldKind];
  w.swing(target.x, target.y, null);
  check('swing hits node', target.hp === hp0 - 1, `hp ${hp0} -> ${target.hp}`);
  for (let i = 0; i < 10 && target.hp > 0; i += 1) { w.player.swingT = 0; w.swing(target.x, target.y, null); }
  check('node depleted yields resources', w.inv[yieldKind] >= before + 2, `${yieldKind} ${before} -> ${w.inv[yieldKind]}`);
}

// 4. XP / level (doc §8.1): 150 XP = level 2 (100) + 50 spare, maxHp 110
const p = createPlayer();
const gained = gainXp(p, 150, null);
check('level up at 100xp', gained === 1 && p.level === 2 && p.maxHp === 110 && p.xp === 50, `level ${p.level} maxHp ${p.maxHp} xp ${p.xp}`);

// 5. save / load round-trip
const save = new SaveSystem();
w.player.x = 1234; w.player.y = 1500; w.inv.wood = 7; w.kills = 3;
save.save(w.serialize());
const w2 = new World(1);
const loaded = w2.deserialize(save.load());
check('save/load restores state', loaded && w2.player.x === 1234 && w2.inv.wood === 7 && w2.kills === 3,
  `x ${w2.player.x} wood ${w2.inv.wood} kills ${w2.kills}`);
check('save/load keeps day', w2.day === w.day && Math.abs(w2.dayFrac - w.dayFrac) < 1e-9, `day ${w2.day}`);

// 6. crafting affordability (pure functions)
check('canAfford true/false', canAfford({ wood: 5, stone: 3 }, { wood: 5, stone: 3 }) && !canAfford({ wood: 4 }, { wood: 5 }));
const inv = { wood: 5, stone: 3 };
payCost(inv, { wood: 2 });
check('payCost deducts', inv.wood === 3, `wood ${inv.wood}`);

// 7. day/night + weather
check('daylight noon = 1', daylight(0.3) === 1);
check('night at 0.8', isNight(0.8) === true);
check('clock text', clockText(0.5) === '12:00', clockText(0.5));
const wr = rollWeather(() => 0.1);
check('weather roll rain at 0.1', wr.kind === 'rain', wr.kind);

// 8. combat math
const roll = calculateDamage(10, 0);
check('calculateDamage in range', roll.damage >= 1 && roll.damage <= 20, `dmg ${roll.damage} crit ${roll.crit}`);
check('inSwingArc ahead/behind', inSwingArc(0, 0, 50, 0, 0, 62, 1.9) && !inSwingArc(0, 0, -50, 0, 0, 62, 1.9));

// 9. world runs a full day cycle without erroring: an idle player with a campfire
// (wolves fear firelight) and clear weather survives to day 2
const w3 = new World(7);
w3.weather = { kind: 'clear', t: 0, dur: 0 };
w3.weatherTimer = 9999;
w3.placeBuild('fire', w3.player.x + 60, w3.player.y, null);
let over = false;
for (let i = 0; i < 180 * 60 && !over; i += 1) {
  w3.step(STEP, { x: 0, y: 0 }, false, null);
  if (w3.over) over = true;
}
check('player with campfire survives a full day cycle', w3.day >= 2 && !over, `day ${w3.day} over ${over} hp ${w3.player.hp.toFixed(0)}`);

console.log(failures === 0 ? 'ALL SMOKE TESTS PASSED' : `${failures} SMOKE TEST(S) FAILED`);
process.exit(failures ? 1 : 0);
