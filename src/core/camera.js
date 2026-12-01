// camera.js — Camera (dokumen teknis V2 §5.3), disesuaikan dengan renderer V1.
// V1 memakai camX/camY langsung (sudut kiri-atas viewport dalam koordinat dunia);
// kelas ini membungkus angka yang sama supaya engine + renderer bicara satu bahasa.
import { VIEW_W, VIEW_H, WORLD_W, WORLD_H } from '../config.js';
import { clamp } from './random.js';

export class Camera {
  constructor(width, height) {
    this.width = width || VIEW_W;
    this.height = height || VIEW_H;
    this.x = 0; // == camX V1: sudut kiri-atas viewport
    this.y = 0; // == camY V1
    this.zoom = 1;
    this.target = null;
    this.shake = 0;
  }

  follow(target) {
    this.target = target;
  }

  update(dt) {
    if (this.target) {
      const targetX = this.target.x - this.width / 2;
      const targetY = this.target.y - this.height / 2;
      // V1: kamera snap langsung ke pemain (tanpa lerp) — dipertahankan.
      this.x = clamp(targetX, 0, WORLD_W - this.width);
      this.y = clamp(targetY, 0, WORLD_H - this.height);
    }
    if (this.shake > 0) {
      this.x += (Math.random() - 0.5) * this.shake;
      this.y += (Math.random() - 0.5) * this.shake;
      this.shake *= 0.9;
    }
  }

  worldToScreen(x, y) {
    return { x: (x - this.x) * this.zoom, y: (y - this.y) * this.zoom };
  }

  screenToWorld(x, y) {
    return { x: x / this.zoom + this.x, y: y / this.zoom + this.y };
  }
}
