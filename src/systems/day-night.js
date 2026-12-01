// day-night.js — Day/night cycle (dokumen teknis V2 §16.1). Pure functions over the
// day fraction 0..1, taken from the V1 world: dawn 0-0.08, day to 0.58, dusk to 0.68,
// night to 0.96, then dawn again.
import { DAYLIGHT } from '../config.js';
import { smoothstep } from '../core/random.js';

export function daylight(frac) {
  if (frac < DAYLIGHT.dawnEnd) return smoothstep(frac / DAYLIGHT.dawnEnd) * 0.85 + 0.15;
  if (frac < DAYLIGHT.dayEnd) return 1;
  if (frac < DAYLIGHT.duskEnd) return 1 - smoothstep((frac - DAYLIGHT.dayEnd) / (DAYLIGHT.duskEnd - DAYLIGHT.dayEnd)) * 0.85;
  if (frac < DAYLIGHT.nightEnd) return 0.15;
  return 0.15 + smoothstep((frac - DAYLIGHT.nightEnd) / (1 - DAYLIGHT.nightEnd)) * 0.85;
}

export function isNight(frac) {
  return frac >= DAYLIGHT.duskEnd && frac < DAYLIGHT.nightEnd;
}

export function isDusk(frac) {
  return frac >= DAYLIGHT.dayEnd && frac < DAYLIGHT.duskEnd;
}

export function dayName(frac) {
  if (frac < DAYLIGHT.dawnEnd) return 'Dawn';
  if (frac < DAYLIGHT.dayEnd) return 'Day';
  if (frac < DAYLIGHT.duskEnd) return 'Dusk';
  if (frac < DAYLIGHT.nightEnd) return 'Night';
  return 'Dawn';
}

export function clockText(frac) {
  const hours = Math.floor(frac * 24);
  const mins = Math.floor((frac * 24 - hours) * 60);
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}
