# Fase 0 — Audit source V1 (EMBERFALL, repo survival-game-01)

Tanggal: 1 Des 2026. Basis audit: `~/workspace/makefun/survival-game-01/game/` (2.034 baris, 9 modul + index.html). Seed default 20261130.

## Peta modul V1 -> V2

| V1 | Baris | Isi | Tujuan V2 |
|---|---|---|---|
| config.js | 109 | STEP, VIEW 1280x800, WORLD 3400x2600, DAY_LENGTH 180, PLAYER, NODES (tree 26/rock 24/bush 20/grass 14), WORLD_GEN, RECIPES (6), FOOD, ENEMIES (wolf/wisp), NIGHT, WEATHER, FIRE, COLORS | `src/config.js` (disalin + SAVE_KEY, XP) |
| random.js | 43 | mulberry32, randInt, randRange, pick, clamp, smoothstep, dist | `src/core/random.js` (disalin) |
| input.js | 64 | Input: keyboard/mouse, moveVector, sprinting, endFrame | `src/systems/input.js` (+ ACTIONS map, + TouchControls) |
| crafting.js | 77 | Inventory, canAfford/payCost, recipeByKey, craftBarState, eatItem, nearestFire, feedFire | `src/systems/crafting.js` (disalin) + `src/systems/inventory.js` (re-export) |
| world.js | 502 | World: generate, daylight/isNight, swing, killEnemy, eat, placeBuild, step (gerak, stamina, hunger, fire/shelter regen, respawn, fuel, pickup, night spawn, enemy AI, weather, death), spawnEnemy | `src/world/world.js` (+ generator.js, enemy.js, combat.js, day-night.js, weather.js) |
| render.js | 729 | Renderer: camera, screenToWorld, draw terrain/nodes/builds/pickups/enemies/player/particles/floaters/lighting/weather/placement, HUD, help, paused, title, game over | `src/core/renderer.js` (disalin, visual dipertahankan) |
| audio.js | 101 | SoundBank: WebAudio prosedural (chop, pickup, hit, hurt, eat, craft, build, denied, wolfDie, howl, dawn, nightfall, gameover, crackle) | `src/systems/sound.js` (disalin) |
| main.js | 215 | Boot, tryCraft, placeAt, stepFrame, frame loop, ?shot staging, window.__game | `src/main.js` (+ Engine, Camera, SaveSystem, touch) |
| shots.js | 175 | ?shot=day/night/craft/storm staging (autopilot + simulate) | `src/dev/shots.js` (disalin) |
| index.html | 19 | Canvas + status line | `index.html` (+ wrap 16:10, touch UI, rotate hint) |

## Temuan audit (sudah diverifikasi 1 Des, dibawa sebagai perbaikan ke V2)

1. **Collision (KRITIS, sudah diperbaiki):** V1 `step()` hanya push-out dari ponds + walls. Player bisa jalan menembus pohon/batu. Perbaikan (di `game-fixed/`, diadopsi V2): circle push-out vs tree/rock (radius node + 16). Bush/grass tetap walk-through.
2. **Crafting re-charge (KRITIS, sudah diperbaiki):** V1 `tryCraft` membayar cost tiap tekan tombol, termasuk saat torch/spear sudah dimiliki. Perbaikan (di `game-fixed/`, diadopsi V2): torch dimiliki -> nyalakan saja; spear dimiliki -> wield saja; tanpa bayar.
3. **Rasio canvas (KRITIS, sudah diperbaiki):** shell V1 fullscreen (stretch). V2: wrap 16:10 terpusat (`min(100vw, 100dvh*1.6)`).
4. **AYUN auto-aim (baru 1 Des, diadopsi V2):** AYUN mengarah ke objek terdekat dalam jangkauan (axe 62 / spear 92 + radius target); bila tidak ada, mengikuti arah gerak analog terakhir. Implementasi di TouchControls.
5. **Medium (belum diperbaiki, di luar slice):** shelter tidak benar-benar tidur (hanya regen), celah antar wall, hunger habis saat idle, death-cause bisa salah, build stats double-count, fog hanya visual. Dicatat untuk fase lanjut, bukan slice ini.
6. **Fire-fear ping-pong (BARU, ditemukan + diperbaiki di V2 saat smoke test 1 Des):** V1 menyalakan/mematikan rasa takut musuh pada satu radius saja. Wisp (fear 90) yang mendekat dari sisi pemain bisa masuk jarak serang (90-60=30 < 35) sebelum takut aktif, lalu keluar-masuk radius itu dan memukul pemain tiap ~1,1 detik sampai mati — api unggun tidak melindungi. Perbaikan V2: fear wisp 90 -> 150 (sama dengan wolf), hysteresis (tetap takut sampai fear+60), musuh yang takut tidak menyerang. Terbukti di smoke test: pemain idle di samping api kini selamat semalam penuh.

## Yang TIDAK dibawa dari V1

- Tidak ada save/load di V1 (BARU di V2: `src/systems/save.js`, localStorage, auto-save 60 detik + continue di title).
- Tidak ada XP/level di V1 (BARU minimal di V2: kill/gather memberi XP, naik level +10 max HP).
- Tidak ada EventBus/Camera terpisah di V1 (BARU di V2: `src/core/event.js`, `src/core/camera.js`, `src/core/engine.js` sesuai dokumen teknis §3/§5).

## Keputusan arsitektur slice

- Visual dipertahankan 100% (renderer V1 disalin apa adanya, hanya import + camera yang disesuaikan).
- Simulasi tetap di `World.step` (terbukti), dengan ekstraksi bersih: generator, enemy update, combat check, day/night, weather.
- Satu action map untuk PC + Android (doc §6.3): `ACTIONS` di `src/systems/input.js`.
- Semua modul lolos `node --check`; smoke test di `tests/smoke.mjs`; Playwright untuk verifikasi browser.
