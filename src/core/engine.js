// engine.js — Game loop (dokumen teknis V2 §3.3): fixed timestep 60 FPS,
// update dipanggil dengan dt tetap, render sekali per frame.
import { STEP } from '../config.js';

export class Engine {
  constructor(update, render) {
    this.update = update; // (dt) => void — satu fixed step
    this.render = render; // () => void — gambar frame
    this.lastTime = 0;
    this.acc = 0;
    this.running = false;
    this._bound = (t) => this.frame(t);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.acc = 0;
    requestAnimationFrame(this._bound);
  }

  stop() {
    this.running = false;
  }

  frame(now) {
    if (!this.running) return;
    const dt = Math.min(0.1, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.acc += dt;
    let guard = 0;
    while (this.acc >= STEP && guard < 5) {
      this.update(STEP);
      this.acc -= STEP;
      guard += 1;
    }
    this.render();
    requestAnimationFrame(this._bound);
  }
}
