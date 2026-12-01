// hud.js — HUD state helpers (dokumen teknis V2 §14). The canvas HUD is drawn by the
// renderer; this module exposes the same numbers as plain data for the status line,
// the title screen ("Continue" hint) and future DOM overlays.

/** Plain-data snapshot of everything the HUD shows. */
export function hudState(world) {
  const p = world.player;
  return {
    hp: Math.ceil(p.hp),
    maxHp: p.maxHp,
    hunger: Math.ceil(p.hunger),
    stamina: Math.ceil(p.stamina),
    level: p.level,
    xp: p.xp,
    xpToNext: p.xpToNext,
    day: world.day,
    clock: world.clockText(),
    dayName: world.dayName(),
    score: world.score(),
    objective: world.objectiveText(),
    weather: world.weather.kind,
    kills: world.kills,
    gathered: world.gathered,
    built: world.built,
  };
}

/** One-line status for the screen-reader live region. */
export function statusText(world) {
  const s = hudState(world);
  return `Day ${s.day}, ${s.clock}. Health ${s.hp} of ${s.maxHp}, hunger ${s.hunger}. ${s.objective}`;
}
