// EMBERFALL — Survive the Hollow Vale. config.js: every tuned number in one place.
// Balance goal: a first day that teaches gathering, a first night that threatens,
// and a loop where every craft answers a danger (fire answers dark + cold, spear
// answers hounds, shelter answers the long night, cooked meat answers hunger).
export const STEP = 1 / 60;
export const VIEW_W = 1280;
export const VIEW_H = 800;
export const WORLD_W = 3400;
export const WORLD_H = 2600;

export const DAY_LENGTH = 180; // seconds per full day/night cycle
export const DAYLIGHT = { dawnEnd: 0.08, dayEnd: 0.58, duskEnd: 0.68, nightEnd: 0.96 };

export const PLAYER = {
  radius: 16,
  speed: 205,
  sprintSpeed: 305,
  maxHp: 100,
  maxHunger: 100,
  maxStamina: 100,
  hungerDrain: 100 / 260, // per second while awake and moving about
  starveDps: 2.2,
  fireRegen: 2.5, // hp per second while warm beside a campfire
  shelterRegen: 4.0,
  sprintDrain: 26,
  staminaRegen: 16,
  axeDamage: 12,
  axeRange: 62,
  axeArc: 1.9,
  swingTime: 0.34,
  spearDamage: 26,
  spearRange: 92,
  spearArc: 1.2,
  hurtCooldown: 0.6,
};

export const NODES = {
  tree: { hp: 3, yield: { wood: 3 }, radius: 26, respawn: 90 },
  rock: { hp: 4, yield: { stone: 3 }, radius: 24, respawn: 120 },
  bush: { hp: 2, yield: { berry: 4 }, radius: 20, respawn: 70 },
  grass: { hp: 1, yield: { fiber: 2 }, radius: 14, respawn: 45 },
};

export const WORLD_GEN = {
  trees: 46, rocks: 26, bushes: 24, grass: 60, ponds: 3, flowers: 90, stumps: 14,
};

// Recipes: id, name, cost, what it does. Craft keys 1-6 in the build bar.
export const RECIPES = [
  { id: 'fire', key: '1', name: 'Campfire', cost: { wood: 5, stone: 3 },
    desc: 'Warm light. Heals you, holds the dark back, cooks meat.', place: true, kind: 'fire' },
  { id: 'torch', key: '2', name: 'Torch', cost: { wood: 2, fiber: 1 },
    desc: 'Carry light with you. Wolves keep their distance.', place: false, kind: 'torch' },
  { id: 'spear', key: '3', name: 'Ash Spear', cost: { wood: 3, stone: 1 },
    desc: 'Long reach, heavy hits. Press 3, then click to thrust.', place: false, kind: 'spear' },
  { id: 'wall', key: '4', name: 'Log Wall', cost: { wood: 4 },
    desc: 'Blocks hounds. Build a ring around your fire.', place: true, kind: 'wall' },
  { id: 'shelter', key: '5', name: 'Shelter', cost: { wood: 8, fiber: 4 },
    desc: 'Sleep the night away: fast heals, hunger drains slower.', place: true, kind: 'shelter' },
  { id: 'cook', key: '6', name: 'Cook Meat', cost: { meat: 1 },
    desc: 'Needs a campfire nearby. +40 hunger, +10 health.', place: false, kind: 'cook' },
];

export const FOOD = {
  berry: { hunger: 18, hp: 4, label: 'Wildberry' },
  cooked: { hunger: 42, hp: 12, label: 'Roast Meat' },
  meat: { hunger: 8, hp: 0, label: 'Raw Meat (cook it!)' },
};

export const ENEMIES = {
  wolf: { name: 'Gloomhound', hp: 34, speed: 132, damage: 11, radius: 17,
    drop: { meat: 2 }, score: 10, fearOfFire: 150 },
  wisp: { name: 'Mire Wisp', hp: 18, speed: 96, damage: 7, radius: 13,
    drop: { fiber: 2, berry: 1 }, score: 6, fearOfFire: 150 },
};

export const NIGHT = {
  spawnEvery: 11, // seconds between night spawns (shrinks as days pass)
  spawnShrink: 0.85, // per day
  maxPack: 3, // +1 per day, capped
  maxPackCap: 8,
  wolfChance: 0.72,
};

export const WEATHER = {
  rollEvery: 42,
  rainChance: 0.3,
  fogChance: 0.22,
  duration: [18, 30],
};

export const FIRE = {
  lightRadius: 340,
  repelRadius: 170,
  fuelMax: 100,
  fuelBurn: 100 / 240, // a full fire burns ~4 minutes; feed it wood (E near fire)
  feedAmount: 45,
};

export const COLORS = {
  grassA: '#4a7c3a', grassB: '#557f3d', grassC: '#3f6d33',
  dirt: '#6b5433', water: '#2e6f8e', waterDeep: '#245a75',
  wood: '#7a5230', leaf: '#2f6b2a', leafLight: '#4c8a35',
  stone: '#8d8d94', berry: '#c94f6d',
  playerCloak: '#b3541e', playerHood: '#7a3a12',
  wolf: '#23232e', wolfEye: '#ffcf3f',
  wisp: '#7fe0c3', fireCore: '#ffd23f', fireMid: '#ff7b24', fireEdge: '#e63e12',
  hudBg: 'rgba(12,18,12,0.72)', hudLine: '#d8c690', text: '#f2e8c9',
};

// ---- V2 additions (dokumen teknis §8, §13) ----
export const SAVE_KEY = 'emberfall_v2_save';
export const AUTOSAVE_EVERY = 60; // seconds between auto-saves while playing
export const XP = {
  kill: 10, // base XP per kill (x enemy score/10)
  gather: 2, // XP when a node is fully harvested
  levelBase: 100, // XP for level 2
  levelMult: 1.5, // XP growth per level
  hpPerLevel: 10, // max HP gained per level
};
