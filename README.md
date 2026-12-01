# EMBERFALL V2 — Survive the Hollow Vale

Survival sandbox, HTML5 Canvas + modular JavaScript (ES modules). PC + Android.
Vertical slice (Fase 1): the full V1 game rebuilt on the V2 architecture, with the
audit fixes built in (tree/rock collision, no re-charge on owned torch/spear),
plus save/load, XP/level, EventBus, Camera and a unified PC + touch input map.

## Play it

```bash
python3 -m http.server 8000   # in this folder
# open http://localhost:8000/ (ES modules need http, not file://)
```

PC: WASD/arrows move, mouse aim + click/hold to swing, 1-6 craft, Q eat berry,
F eat roast meat, E feed fire, T toggle torch, X axe, P pause, H help, M mute,
V quick-save. Title screen: Enter = new game, C = continue (when a save exists).

Phone: virtual joystick (left), AYUN (auto-aim: nearest object, else last move
direction), API/OBOR/TOMBAK/TEMBOK/SHELTER/MASAK/BERI/DAGING/KAYU/JEDA/LARI/
SUARA/BATAL/?/ULANG. Best played in landscape.

## Layout (dokumen teknis V2 §4)

```
src/
  config.js            all tuned numbers (V1 + SAVE_KEY, XP)
  core/                event.js (EventBus), camera.js, engine.js (fixed loop),
                       renderer.js (V1 visuals, kept), random.js
  entities/            player.js (stats + XP/level + serialize), enemy.js (AI)
  world/               generator.js (seeded layout), world.js (simulation)
  systems/             input.js (unified actions + touch), inventory.js,
                       crafting.js, combat.js, day-night.js, weather.js,
                       sound.js (procedural WebAudio), save.js (localStorage)
  ui/                  hud.js
  dev/                 shots.js (?shot=day|night|craft|storm staging)
  main.js              boot, screens, crafting rules, save wiring
tests/                 smoke.mjs (node, no browser needed)
docs/                  audit.md (Fase 0 audit of the V1 source)
```

## Tests

```bash
for f in $(find src -name '*.js'); do node --check "$f" || exit 1; done
node tests/smoke.mjs
```

## Roadmap

Fase 0 audit done (docs/audit.md). Fase 1 vertical slice = this build.
Next phases per the technical document: biomes, skill tree, quests, bosses,
thirst/temperature, full 50+ recipe set. V1 source stays untouched in the
survival-game-01 repo (commit 8f194a39, frozen).
