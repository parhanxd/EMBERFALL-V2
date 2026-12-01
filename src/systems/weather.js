// weather.js — Weather system (dokumen teknis V2 §16.2). Rolls a new weather every
// WEATHER.rollEvery seconds: rain 30%, fog 22%, otherwise clear. Rain burns fires
// faster; fog is visual (V1 behaviour, kept).
import { WEATHER } from '../config.js';
import { randRange } from '../core/random.js';

/** Roll the next weather from a seeded RNG. Returns { kind, t, dur }. */
export function rollWeather(rng) {
  const roll = rng();
  if (roll < WEATHER.rainChance) {
    return { kind: 'rain', t: 0, dur: randRange(rng, WEATHER.duration[0], WEATHER.duration[1]) };
  }
  if (roll < WEATHER.rainChance + WEATHER.fogChance) {
    return { kind: 'fog', t: 0, dur: randRange(rng, WEATHER.duration[0], WEATHER.duration[1]) };
  }
  return { kind: 'clear', t: 0, dur: 0 };
}
