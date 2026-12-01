// input.js — Input system (dokumen teknis V2 §6). One unified action map for PC and
// Android: keyboard/mouse on PC, virtual joystick + action buttons on touch.
// The V1 Input class is kept verbatim; TouchControls ports the proven phone layer
// (joystick, AYUN auto-aim, action grid) into a proper module.
import { PLAYER, NODES } from '../config.js';

/** Unified action map: one action, every binding that triggers it (doc §6.3). */
export const ACTIONS = {
  MOVE_UP: ['KeyW', 'ArrowUp'],
  MOVE_DOWN: ['KeyS', 'ArrowDown'],
  MOVE_LEFT: ['KeyA', 'ArrowLeft'],
  MOVE_RIGHT: ['KeyD', 'ArrowRight'],
  ATTACK: ['Space', 'MouseLeft'],
  INTERACT: ['KeyE'],
  INVENTORY: ['KeyI', 'Tab'],
  CRAFT: ['KeyC'],
  BUILD: ['KeyB'],
  RUN: ['ShiftLeft', 'ShiftRight'],
  JUMP: ['Space'],
  PAUSE: ['Escape', 'KeyP'],
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.mouseX = 0;
    this.mouseY = 0;
    this.mouseDown = false;
    this.mouseClicked = false;
    this.wheelDelta = 0;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.mouseDown = false; });
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouseX = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouseY = (e.clientY - r.top) * (canvas.height / r.height);
    });
    canvas.addEventListener('mousedown', (e) => {
      if (e.button === 0) { this.mouseDown = true; this.mouseClicked = true; }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.mouseDown = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => { this.wheelDelta += e.deltaY; e.preventDefault(); }, { passive: false });
  }

  held(code) { return this.keys.has(code); }

  /** True only on the frame the key went down. */
  wasPressed(code) { return this.pressed.has(code); }

  /** True only on the frame the mouse was clicked. */
  wasClicked() { return this.mouseClicked; }

  /** True when any binding of an action is held. */
  actionHeld(action) {
    return (ACTIONS[action] || []).some((c) => this.keys.has(c));
  }

  /** WASD / arrows as a normalized -1..1 movement vector. */
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.held('KeyA') || this.held('ArrowLeft')) x -= 1;
    if (this.held('KeyD') || this.held('ArrowRight')) x += 1;
    if (this.held('KeyW') || this.held('ArrowUp')) y -= 1;
    if (this.held('KeyS') || this.held('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    return { x, y };
  }

  sprinting() { return this.held('ShiftLeft') || this.held('ShiftRight'); }

  /** Clear edge-triggered state; call once at the end of every frame. */
  endFrame() {
    this.pressed.clear();
    this.mouseClicked = false;
    this.wheelDelta = 0;
  }
}

/**
 * TouchControls — virtual joystick + action buttons + AYUN auto-aim.
 * `game` is { world, renderer, input, screen }. No-ops when the touch DOM is
 * absent (PC). Ranges come from config.js, so aim always matches the real rules.
 */
export function bindTouchControls(game) {
  const input = game.input;
  const canvas = document.getElementById('game');
  const ui = document.getElementById('touch-ui');
  if (!canvas || !ui) return false;

  // --- AYUN auto-aim: swing at the nearest hittable object, else last move dir ---
  const lastMove = { x: 0, y: -1 }; // last non-zero move direction; default up
  let ayunHeld = false;
  function aimSwing() {
    const world = game.world;
    if (!world || game.screen !== 'play' || world.placing || world.over) return;
    const p = world.player;
    const range = (p.tool === 'spear' && p.hasSpear) ? PLAYER.spearRange : PLAYER.axeRange;
    let best = null;
    let bestD = Infinity;
    function consider(x, y, r) {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d <= range + r && d < bestD) { bestD = d; best = { x, y }; }
    }
    for (const n of world.nodes) {
      if (n.hp > 0) consider(n.x, n.y, (NODES[n.kind] && NODES[n.kind].radius) || 16);
    }
    for (const e of world.enemies) {
      if (!e.dead) consider(e.x, e.y, e.radius || 16);
    }
    const r = game.renderer;
    if (best) {
      // aim in canvas pixels: screen = world - camera
      input.mouseX = best.x - r.camX;
      input.mouseY = best.y - r.camY;
    } else {
      const px = p.x - r.camX;
      const py = p.y - r.camY;
      input.mouseX = px + lastMove.x * 120;
      input.mouseY = py + lastMove.y * 120;
    }
  }

  // --- analog stick feeds the movement vector ---
  const joy = { x: 0, y: 0 };
  const origMove = input.moveVector.bind(input);
  input.moveVector = function () {
    const b = origMove();
    let x = b.x + joy.x;
    let y = b.y + joy.y;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    if (Math.hypot(x, y) > 0.05) { lastMove.x = x; lastMove.y = y; }
    if (ayunHeld) aimSwing(); // keep the swing aimed while AYUN is held
    return { x, y };
  };

  function press(code) {
    input.pressed.add(code);
    input.keys.add(code);
    setTimeout(() => { input.keys.delete(code); }, 120);
  }
  function canvasPos(t) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (t.clientX - r.left) * (canvas.width / r.width),
      y: (t.clientY - r.top) * (canvas.height / r.height),
    };
  }

  // --- canvas touch: tap/drag = aim + swing; tap starts game / places building ---
  let aimTouch = null;
  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const p = canvasPos(t);
      input.mouseX = p.x; input.mouseY = p.y;
      input.mouseClicked = true;
      if (game.screen === 'over') press('KeyR');
      input.mouseDown = true;
      aimTouch = t.identifier;
    }
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === aimTouch) {
        const p = canvasPos(t);
        input.mouseX = p.x; input.mouseY = p.y;
      }
    }
  }, { passive: false });
  function endAim(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === aimTouch) { aimTouch = null; input.mouseDown = false; }
    }
  }
  canvas.addEventListener('touchend', endAim);
  canvas.addEventListener('touchcancel', endAim);

  // --- analog stick ---
  const stick = document.getElementById('stick');
  const knob = document.getElementById('knob');
  let stickTouch = null;
  function stickMove(t) {
    const r = stick.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    let dx = (t.clientX - cx) / (r.width / 2);
    let dy = (t.clientY - cy) / (r.height / 2);
    const l = Math.hypot(dx, dy);
    if (l > 1) { dx /= l; dy /= l; }
    joy.x = dx; joy.y = dy;
    knob.style.transform = `translate(${dx * 32}px,${dy * 32}px)`;
  }
  stick.addEventListener('touchstart', (e) => {
    e.preventDefault(); e.stopPropagation();
    stickTouch = e.changedTouches[0].identifier;
    stickMove(e.changedTouches[0]);
  }, { passive: false });
  stick.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === stickTouch) stickMove(t);
    }
  }, { passive: false });
  function stickEnd(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === stickTouch) {
        stickTouch = null; joy.x = 0; joy.y = 0;
        knob.style.transform = 'translate(0px,0px)';
      }
    }
  }
  stick.addEventListener('touchend', stickEnd);
  stick.addEventListener('touchcancel', stickEnd);

  // --- action buttons ---
  document.querySelectorAll('#touch-ui [data-key]').forEach((btn) => {
    btn.addEventListener('touchstart', (e) => {
      e.preventDefault(); e.stopPropagation();
      press(btn.getAttribute('data-key'));
      btn.classList.add('on');
      setTimeout(() => { btn.classList.remove('on'); }, 150);
    }, { passive: false });
    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      press(btn.getAttribute('data-key'));
    });
  });
  // AYUN = hold to swing (auto-aimed: nearest object, else last move dir)
  const ayun = document.getElementById('btn-ayun');
  ayun.addEventListener('touchstart', (e) => {
    e.preventDefault(); e.stopPropagation();
    ayunHeld = true;
    aimSwing();
    input.mouseDown = true;
    ayun.classList.add('on');
  }, { passive: false });
  function ayunEnd() { ayunHeld = false; input.mouseDown = false; ayun.classList.remove('on'); }
  ayun.addEventListener('touchend', ayunEnd);
  ayun.addEventListener('touchcancel', ayunEnd);
  ayun.addEventListener('mousedown', (e) => { e.preventDefault(); ayunHeld = true; aimSwing(); input.mouseDown = true; });
  ayun.addEventListener('mouseup', () => { ayunHeld = false; input.mouseDown = false; });
  // LARI = sprint toggle
  const lari = document.getElementById('btn-lari');
  function toggleLari(e) {
    e.preventDefault();
    if (input.keys.has('ShiftLeft')) { input.keys.delete('ShiftLeft'); lari.classList.remove('on'); }
    else { input.keys.add('ShiftLeft'); lari.classList.add('on'); }
  }
  lari.addEventListener('touchstart', (e) => { e.stopPropagation(); toggleLari(e); }, { passive: false });
  lari.addEventListener('mousedown', toggleLari);

  return true;
}
