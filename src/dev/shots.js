// shots.js: the screenshot scenes behind ?shot=day|night|craft|storm. Each one plays
// the real rules forward from a fresh world with a simple autopilot (walk to the
// nearest harvestable node, swing when in range), then sets the scene up — builds
// a camp, stocks the inventory, places the threats — so every frame is what a real
// game looks like, and the same seed always gives the same frame.
import { STEP, DAYLIGHT } from '../config.js';
import { dist } from '../core/random.js';
import { addItem } from '../systems/crafting.js';

const SAMPLE = STEP;

/** Nearest living node to the player. */
function nearestNode(world) {
  let best = null;
  let bestD = Infinity;
  for (const node of world.nodes) {
    if (node.hp <= 0) continue;
    const d = dist(world.player.x, world.player.y, node.x, node.y);
    if (d < bestD) { bestD = d; best = node; }
  }
  return best;
}

/** Steer toward a node and swing when close; returns the move vector. */
function autopilot(world, sounds) {
  const target = nearestNode(world);
  if (!target) return { x: 0, y: 0 };
  const dx = target.x - world.player.x;
  const dy = target.y - world.player.y;
  const d = Math.hypot(dx, dy) || 1;
  if (d < 52) world.swing(target.x, target.y, sounds);
  return { x: dx / d, y: dy / d };
}

/** Run the world forward `seconds` with the autopilot, at fixed steps. */
function simulate(world, seconds, sounds) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    const move = autopilot(world, null);
    world.step(SAMPLE, move, false, sounds);
    if (world.over) break;
  }
}

/** Re-grow any node the autopilot cleared near the player, so the scene stays lush.
 * Nodes inside the camp ring (200px) stay cleared — that is where walls go. */
function regrowNearPlayer(world, radius) {
  const p = world.player;
  for (const node of world.nodes) {
    const d = dist(p.x, p.y, node.x, node.y);
    if (node.hp <= 0 && d < radius && d > 200) {
      node.hp = node.maxHp;
      node.respawn = 0;
    }
  }
}

/** Place a building at (x, y), nudging to nearby spots when the first is blocked. */
function tryPlace(world, kind, x, y) {
  const offsets = [[0, 0], [44, 0], [-44, 0], [0, 44], [0, -44], [64, 32], [-64, -32], [32, 64], [-32, -64]];
  for (const [dx, dy] of offsets) {
    if (world.placeBuild(kind, x + dx, y + dy, null)) return true;
  }
  return false;
}

/** Raise a little camp around the player: fire, walls, and (at night) a shelter. */
function buildCamp(world, withShelter) {
  const p = world.player;
  world.inv.wood = Math.max(world.inv.wood, 30);
  world.inv.stone = Math.max(world.inv.stone, 12);
  tryPlace(world, 'fire', p.x + 90, p.y + 40);
  tryPlace(world, 'wall', p.x + 150, p.y - 60);
  tryPlace(world, 'wall', p.x + 150, p.y + 110);
  tryPlace(world, 'wall', p.x + 30, p.y - 120);
  if (withShelter) tryPlace(world, 'shelter', p.x - 130, p.y + 70);
}

/** Stock the inventory so the HUD shows a real, mid-game haul. */
function stockInventory(world) {
  const inv = world.inv;
  inv.wood = Math.max(inv.wood, 14);
  inv.stone = Math.max(inv.stone, 9);
  inv.berry = Math.max(inv.berry, 6);
  inv.fiber = Math.max(inv.fiber, 5);
  inv.meat = Math.max(inv.meat, 2);
  inv.cooked = Math.max(inv.cooked, 1);
}

function spawnThreat(world, kind, dx, dy) {
  const p = world.player;
  const base = kind === 'wolf'
    ? { hp: 34, speed: 132, radius: 17 }
    : { hp: 18, speed: 96, radius: 13 };
  world.enemies.push({
    kind, x: p.x + dx, y: p.y + dy, hp: base.hp, speed: base.speed,
    radius: base.radius, facing: Math.atan2(-dy, -dx), flash: 0,
    kx: 0, ky: 0, attackCd: 0, phase: world.rng() * 6.28, dead: false,
  });
}

/**
 * Set `world` to the named scene and return the screen to draw. The scene names:
 * day (cover: bright play with camp, wolf and full HUD), night (firelight + pack),
 * craft (dusk, build bar in focus, spear in hand), storm (rain, shelter, chopping).
 */
export function stageShot(name, world, sounds) {
  world.reset();
  const p = world.player;
  if (name === 'night') {
    simulate(world, 30, null);
    regrowNearPlayer(world, 550);
    world.dayFrac = 0.82; // deep night
    world.wasNight = true; // already night: don't re-log the nightfall line
    world.weather = { kind: 'clear', t: 0, dur: 0 };
    world.weatherTimer = 60;
    buildCamp(world, true);
    stockInventory(world);
    p.hasTorch = true;
    p.torchLit = true;
    spawnThreat(world, 'wolf', 240, -130);
    spawnThreat(world, 'wolf', -220, 170);
    spawnThreat(world, 'wolf', 190, 220);
    spawnThreat(world, 'wisp', -160, -200);
    world.objective = 'Survive the night — stay near firelight';
    world.log('Night falls. Gloomhounds stir in the dark…');
    return { screen: 'play', showHelp: false };
  }
  if (name === 'craft') {
    simulate(world, 35, null);
    regrowNearPlayer(world, 550);
    world.dayFrac = 0.62; // dusk — the light is turning
    world.weather = { kind: 'clear', t: 0, dur: 0 };
    world.weatherTimer = 60;
    buildCamp(world, false);
    stockInventory(world);
    p.hasSpear = true;
    p.tool = 'spear';
    p.hasTorch = true;
    p.torchLit = true;
    spawnThreat(world, 'wisp', 260, -110);
    spawnThreat(world, 'wolf', -260, 150);
    world.objective = 'Dusk — craft before the dark';
    world.log('Dusk — craft before the dark. Press 1-6 to build.');
    return { screen: 'play', showHelp: false };
  }
  if (name === 'storm') {
    simulate(world, 25, null);
    regrowNearPlayer(world, 550);
    world.dayFrac = 0.45; // grey afternoon
    world.weather = { kind: 'rain', t: 2, dur: 26 };
    world.weatherTimer = 30;
    buildCamp(world, true);
    stockInventory(world);
    spawnThreat(world, 'wolf', 380, 120);
    world.objective = 'Rain moves in — fires burn faster';
    world.log('Rain moves in — fires burn faster.');
    return { screen: 'play', showHelp: false };
  }
  // day (default, the cover)
  simulate(world, 30, null);
  regrowNearPlayer(world, 550);
  world.dayFrac = 0.3; // bright late morning
  world.weather = { kind: 'clear', t: 0, dur: 0 };
  world.weatherTimer = 60;
  buildCamp(world, false);
  stockInventory(world);
  spawnThreat(world, 'wolf', 320, -160);
  spawnThreat(world, 'wisp', -280, 200);
  world.objective = 'Gather wood and stone before nightfall';
  world.log('Gather wood and stone — night is coming.');
  return { screen: 'play', showHelp: false };
}

export { DAYLIGHT };
