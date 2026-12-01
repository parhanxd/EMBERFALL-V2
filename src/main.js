// main.js — boots EMBERFALL V2: the game loop, screens, and every control.
// Vertical slice: the V1 game, rebuilt on the V2 architecture (EventBus, Camera,
// Engine, SaveSystem, unified input) with the audit fixes built in.
// The page opens on the title screen; ?shot=day|night|craft|storm stages a
// screenshot scene instead (see dev/shots.js). Exposes window.__game.
import { STEP, VIEW_W, VIEW_H, AUTOSAVE_EVERY } from './config.js';
import { World, EVENT_OVER } from './world/world.js';
import { Renderer, SCREEN_TITLE, SCREEN_PLAY, SCREEN_OVER } from './core/renderer.js';
import { Input, bindTouchControls } from './systems/input.js';
import { SoundBank } from './systems/sound.js';
import { EventBus } from './core/event.js';
import { Camera } from './core/camera.js';
import { Engine } from './core/engine.js';
import { SaveSystem } from './systems/save.js';
import { stageShot } from './dev/shots.js';
import { statusText } from './ui/hud.js';
import {
  recipeByKey, canAfford, payCost, nearestFire, feedFire,
} from './systems/crafting.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const statusEl = document.getElementById('status');

const events = new EventBus();
const world = new World(20261130, events);
const camera = new Camera(VIEW_W, VIEW_H);
const renderer = new Renderer(canvas);
renderer.camera = camera;
const input = new Input(canvas);
const sounds = new SoundBank();
const save = new SaveSystem();

let screen = SCREEN_TITLE;
let paused = false;
let showHelp = false;
let mouseWorld = { x: world.player.x, y: world.player.y };
let autosaveTimer = 0;

function setStatus(text) {
  if (statusEl) statusEl.textContent = text;
}

/** Camera shake on every hit the player takes (doc §8.1). */
events.on('player:damage', () => { camera.shake = 5; });

function startGame(fromSave) {
  world.reset();
  if (fromSave) {
    const data = save.load();
    if (data && world.deserialize(data)) {
      world.log('Save loaded — welcome back to the Vale.');
    }
  }
  screen = SCREEN_PLAY;
  paused = false;
  showHelp = false;
  autosaveTimer = 0;
  sounds.unlock();
  setStatus('Playing EMBERFALL. Gather wood and stone before nightfall.');
}

function doSave(quiet) {
  const ok = save.save(world.serialize());
  if (ok && !quiet) world.log('Progress saved.');
  return ok;
}

/** Craft a recipe by key: instant ones apply at once, placed ones arm placement.
 *  V1 FIX (audit #2): torch/spear already owned cost nothing — they just
 *  light up / get wielded. */
function tryCraft(recipe) {
  if (!recipe || world.over) return;
  if (recipe.id === 'torch' && world.player.hasTorch) {
    world.player.torchLit = true;
    world.log('Torch lit — carry the light with you.');
    return;
  }
  if (recipe.id === 'spear' && world.player.hasSpear) {
    world.player.tool = 'spear';
    world.log('Ash Spear wielded — click to thrust.');
    return;
  }
  if (!canAfford(world.inv, recipe.cost)) {
    sounds.denied();
    world.log(`Need more: ${recipe.name} costs ${Object.entries(recipe.cost).map(([k, v]) => `${v} ${k}`).join(', ')}.`);
    return;
  }
  if (recipe.id === 'torch') {
    payCost(world.inv, recipe.cost);
    world.player.hasTorch = true;
    world.player.torchLit = true;
    world.crafted += 1;
    world.log('Torch lit — carry the light with you.');
    sounds.craft();
    return;
  }
  if (recipe.id === 'spear') {
    payCost(world.inv, recipe.cost);
    world.player.hasSpear = true;
    world.player.tool = 'spear';
    world.crafted += 1;
    world.log('Ash Spear crafted — press 3 to wield it, click to thrust.');
    sounds.craft();
    return;
  }
  if (recipe.id === 'cook') {
    const fire = nearestFire(world.builds, world.player.x, world.player.y, 150);
    if (!fire) {
      sounds.denied();
      world.log('Cooking needs a campfire nearby — press 1 to build one.');
      return;
    }
    payCost(world.inv, recipe.cost);
    world.inv.cooked += 1;
    world.crafted += 1;
    world.log('Meat roasting on the fire — +1 roast meat.');
    sounds.craft();
    return;
  }
  // Placed buildings: arm the ghost, pay on successful placement.
  world.placing = recipe.id;
  sounds.pickup();
}

function placeAt(wx, wy) {
  const kind = world.placing;
  if (kind !== 'fire' && kind !== 'wall' && kind !== 'shelter') return;
  const key = kind === 'fire' ? '1' : kind === 'wall' ? '4' : '5';
  const r = recipeByKey(key);
  if (world.placeBuild(kind, wx, wy, sounds)) {
    payCost(world.inv, r.cost);
    world.crafted += 1;
  } else {
    sounds.denied();
    world.log('Cannot build there — too close to something.');
  }
  world.placing = null;
}

/** One fixed step of input handling + simulation. */
function stepFrame() {
  const p = world.player;
  mouseWorld = renderer.screenToWorld(input.mouseX, input.mouseY);

  // Global keys.
  if (input.wasPressed('KeyM')) {
    const muted = sounds.toggleMute();
    world.log(muted ? 'Sound muted.' : 'Sound on.');
  }
  if (input.wasPressed('KeyH') && screen === SCREEN_PLAY) showHelp = !showHelp;
  if (input.wasPressed('KeyP') && screen === SCREEN_PLAY) {
    paused = !paused;
    if (paused) doSave(true);
    setStatus(paused ? 'Paused.' : 'Playing EMBERFALL.');
  }
  if (input.wasPressed('KeyV') && screen === SCREEN_PLAY) doSave(false);
  if (screen === SCREEN_OVER && input.wasPressed('KeyR')) startGame(false);
  if (screen === SCREEN_TITLE && input.wasPressed('Enter')) startGame(false);
  if (screen === SCREEN_TITLE && input.wasPressed('KeyC') && save.hasSave()) startGame(true);
  if (screen === SCREEN_TITLE && input.wasClicked()) startGame(false);

  if (screen !== SCREEN_PLAY || paused || world.over) {
    if (screen === SCREEN_PLAY && world.over) screen = SCREEN_OVER;
    return;
  }

  // Auto-save while playing.
  autosaveTimer += STEP;
  if (autosaveTimer >= AUTOSAVE_EVERY) {
    autosaveTimer = 0;
    doSave(true);
  }

  // Placement mode: click places, Esc cancels.
  if (world.placing) {
    let ok = mouseWorld.x > 80 && mouseWorld.x < 3400 - 80 && mouseWorld.y > 80 && mouseWorld.y < 2600 - 80;
    if (ok) {
      for (const pond of world.ponds) if (Math.hypot(mouseWorld.x - pond.x, mouseWorld.y - pond.y) < pond.r + 30) ok = false;
      for (const b of world.builds) if (Math.hypot(mouseWorld.x - b.x, mouseWorld.y - b.y) < 64) ok = false;
      for (const node of world.nodes) if (node.hp > 0 && Math.hypot(mouseWorld.x - node.x, mouseWorld.y - node.y) < 56) ok = false;
    }
    world.placeOk = ok;
    if (input.wasPressed('Escape')) { world.placing = null; }
    else if (input.wasClicked()) placeAt(mouseWorld.x, mouseWorld.y);
    world.step(STEP, { x: 0, y: 0 }, false, sounds);
    return;
  }

  // Craft keys 1-6.
  for (const key of ['1', '2', '3', '4', '5', '6']) {
    if (input.wasPressed(`Digit${key}`)) tryCraft(recipeByKey(key));
  }
  // Tool select: 3 toggles spear when owned; X returns to the axe.
  if (input.wasPressed('Digit3') && p.hasSpear) p.tool = 'spear';
  if (input.wasPressed('KeyX')) p.tool = 'axe';
  if (input.wasPressed('KeyT') && p.hasTorch) {
    p.torchLit = !p.torchLit;
    world.log(p.torchLit ? 'Torch lit.' : 'Torch doused.');
  }
  if (input.wasPressed('KeyQ')) {
    if (!world.eat('berry', sounds)) { sounds.denied(); world.log('No wildberries — pick a berry bush.'); }
  }
  if (input.wasPressed('KeyF')) {
    if (!world.eat('cooked', sounds)) { sounds.denied(); world.log('No roast meat — cook raw meat at a campfire (press 6).'); }
  }
  if (input.wasPressed('KeyE')) {
    const fire = nearestFire(world.builds, p.x, p.y, 130);
    if (fire && fire.fuel < 100) {
      if (feedFire(world.inv, fire)) { world.log('Fed the fire (+fuel).'); sounds.build(); }
      else { sounds.denied(); world.log('No wood to feed the fire.'); }
    }
  }

  // Mouse aim + swing (hold to keep swinging).
  if (input.mouseDown || input.wasClicked()) {
    sounds.unlock();
    world.swing(mouseWorld.x, mouseWorld.y, sounds);
  }

  // Movement + simulation.
  const move = input.moveVector();
  const evts = world.step(STEP, move, input.sprinting(), sounds);
  if (evts & EVENT_OVER) screen = SCREEN_OVER;

  // Fire crackle ambience.
  const nearFire = nearestFire(world.builds, p.x, p.y, 320);
  sounds.updateCrackle(STEP, Boolean(nearFire));
}

const engine = new Engine(stepFrame, () => {
  renderer.draw(world, screen, {
    paused, showHelp, mouseWorldX: mouseWorld.x, mouseWorldY: mouseWorld.y,
  });
  input.endFrame();
});

// Save when the tab is hidden mid-game.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && screen === SCREEN_PLAY && !world.over) doSave(true);
});

// Screenshot staging: ?shot=day|night|craft|storm renders a real played scene.
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  const staged = stageShot(shot, world, sounds);
  screen = staged.screen;
  showHelp = staged.showHelp;
  // Keep the world ticking gently so flames and embers stay alive in the frame.
  setStatus(`EMBERFALL screenshot scene: ${shot}.`);
} else {
  setStatus('EMBERFALL — Survive the Hollow Vale. Click or press Enter to begin.');
}

const game = {
  world, renderer, input, sounds, camera, events, save,
  get screen() { return screen; },
  statusText: () => statusText(world),
};
window.__game = game;
bindTouchControls(game);
engine.start();
