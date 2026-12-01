// combat.js — Combat math (dokumen teknis V2 §11.3).
// calculateDamage: base damage, 10% critical hit for double, armor reduction,
// minimum 1. inArc/inRange: the swing hit test shared by player swings.

/** Damage roll: 10% crit (2x), armor reduces, minimum 1. */
export function calculateDamage(base, armor) {
  let damage = base || 10;
  let crit = false;
  if (Math.random() < 0.1) {
    damage *= 2;
    crit = true;
  }
  damage = Math.max(1, damage - (armor || 0));
  return { damage: Math.floor(damage), crit };
}

/** True when (tx,ty) lies within `range` of (px,py) and inside the swing arc. */
export function inSwingArc(px, py, tx, ty, facing, range, arc) {
  const dx = tx - px;
  const dy = ty - py;
  const d = Math.hypot(dx, dy);
  if (d > range) return false;
  const ang = Math.atan2(dy, dx);
  let diff = Math.abs(ang - facing);
  if (diff > Math.PI) diff = Math.PI * 2 - diff;
  return diff <= arc;
}
