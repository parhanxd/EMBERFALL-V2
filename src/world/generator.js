// generator.js — World generation (dokumen teknis V2 §7.1). The V1 scatter logic,
// extracted verbatim: nodes spread with a minimum gap and a clear ring around spawn,
// plus ponds, flowers, stumps and decorative rocks.
import { WORLD_W, WORLD_H, NODES, WORLD_GEN } from '../config.js';
import { randInt, randRange, dist } from '../core/random.js';

function scatter(rng, count, minEdge, minSpawn, cx, cy) {
  const pts = [];
  let guard = 0;
  while (pts.length < count && guard < count * 40) {
    guard += 1;
    const x = randRange(rng, minEdge, WORLD_W - minEdge);
    const y = randRange(rng, minEdge, WORLD_H - minEdge);
    if (dist(x, y, cx, cy) <= minSpawn) continue;
    if (pts.some((p) => dist(p.x, p.y, x, y) < 70)) continue;
    pts.push({ x, y });
  }
  return pts;
}

function scatterNodes(rng, kind, count, minEdge, minSpawn, cx, cy) {
  return scatter(rng, count, minEdge, minSpawn, cx, cy).map((p) => ({
    kind, x: p.x, y: p.y,
    hp: NODES[kind].hp, maxHp: NODES[kind].hp, respawn: 0, phase: rng() * 6.28,
  }));
}

/** Generate a fresh world layout from a seeded RNG. Deterministic per seed. */
export function generateWorld(rng) {
  const cx = WORLD_W / 2;
  const cy = WORLD_H / 2;
  const nodes = [
    ...scatterNodes(rng, 'tree', WORLD_GEN.trees, 60, 220, cx, cy),
    ...scatterNodes(rng, 'rock', WORLD_GEN.rocks, 60, 200, cx, cy),
    ...scatterNodes(rng, 'bush', WORLD_GEN.bushes, 60, 180, cx, cy),
    ...scatterNodes(rng, 'grass', WORLD_GEN.grass, 50, 140, cx, cy),
  ];
  const ponds = scatter(rng, WORLD_GEN.ponds, 260, 420, cx, cy)
    .map((p) => ({ x: p.x, y: p.y, r: randRange(rng, 90, 150) }));
  const flowers = scatter(rng, WORLD_GEN.flowers, 40, 120, cx, cy)
    .map((p) => ({ x: p.x, y: p.y, hue: randInt(rng, 0, 3) }));
  const stumps = scatter(rng, WORLD_GEN.stumps, 60, 160, cx, cy)
    .map((p) => ({ x: p.x, y: p.y, r: randRange(rng, 10, 16) }));
  const decorRocks = scatter(rng, 40, 50, 120, cx, cy)
    .map((p) => ({ x: p.x, y: p.y, r: randRange(rng, 6, 14) }));
  return { nodes, ponds, flowers, stumps, decorRocks };
}
