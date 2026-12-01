// render.js: everything the player sees — the Vale, its creatures, the firelight,
// the weather, and the HUD in the same hand-drawn art as the world. All canvas 2D.
import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, COLORS, PLAYER, NODES, FIRE, RECIPES } from '../config.js';
import { clamp, smoothstep } from './random.js';
import { craftBarState, ITEM_NAMES } from '../systems/crafting.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const ITEM_COLOR = { wood: '#a4713a', stone: '#b9b9c0', berry: '#c94f6d', fiber: '#7fb069', meat: '#d98a7a', cooked: '#e8a34c' };

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camX = 0;
    this.camY = 0;
    this.camera = null; // optional Camera (src/core/camera.js); mirrors camX/camY
    // Offscreen layer for night darkness: holes are punched in this layer only,
    // so the world beneath is never erased (destination-out on the main canvas
    // would punch through the terrain itself).
    this.lightCanvas = document.createElement('canvas');
    this.lightCanvas.width = VIEW_W;
    this.lightCanvas.height = VIEW_H;
    this.lightCtx = this.lightCanvas.getContext('2d');
    this.grassTufts = [];
    // Pre-scattered grass tufts so the ground never looks flat.
    let seed = 42;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < 900; i += 1) {
      this.grassTufts.push({ x: rnd() * WORLD_W, y: rnd() * WORLD_H, s: 0.6 + rnd() * 0.9, ph: rnd() * 6.28 });
    }
  }

  /** Centre the camera on the player, clamped to the world. */
  updateCamera(px, py) {
    if (this.camera) {
      this.camera.target = { x: px, y: py };
      this.camera.update(0);
      this.camX = this.camera.x;
      this.camY = this.camera.y;
      return;
    }
    this.camX = clamp(px - VIEW_W / 2, 0, WORLD_W - VIEW_W);
    this.camY = clamp(py - VIEW_H / 2, 0, WORLD_H - VIEW_H);
  }

  screenToWorld(sx, sy) {
    if (this.camera) return this.camera.screenToWorld(sx, sy);
    return { x: sx + this.camX, y: sy + this.camY };
  }

  draw(world, screen, state) {
    const ctx = this.ctx;
    const p = world.player;
    this.updateCamera(p.x, p.y);
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    this.drawTerrain(world, ctx);
    this.drawNodes(world, ctx);
    this.drawBuilds(world, ctx);
    this.drawPickups(world, ctx);
    this.drawEnemies(world, ctx);
    if (!world.over) this.drawPlayer(world, ctx);
    this.drawParticles(world, ctx);
    this.drawFloaters(world, ctx);
    this.drawLighting(world, ctx);
    this.drawWeather(world, ctx);
    if (world.placing) this.drawPlacement(world, ctx, state);
    if (screen === SCREEN_PLAY) this.drawHud(world, ctx, state);
    if (screen === SCREEN_TITLE) this.drawTitle(world, ctx);
    if (screen === SCREEN_OVER) this.drawGameOver(world, ctx);
    if (state.paused && screen === SCREEN_PLAY) this.drawPaused(ctx);
  }

  // ---- terrain -------------------------------------------------------------

  drawTerrain(world, ctx) {
    const { camX, camY } = this;
    // Base grass with a soft checker of two greens.
    const tile = 170;
    const x0 = Math.max(0, Math.floor(camX / tile) * tile);
    const y0 = Math.max(0, Math.floor(camY / tile) * tile);
    for (let y = y0; y < Math.min(WORLD_H, camY + VIEW_H + tile); y += tile) {
      for (let x = x0; x < Math.min(WORLD_W, camX + VIEW_W + tile); x += tile) {
        const even = (Math.floor(x / tile) + Math.floor(y / tile)) % 2 === 0;
        ctx.fillStyle = even ? COLORS.grassA : COLORS.grassB;
        ctx.fillRect(x - camX, y - camY, tile, tile);
      }
    }
    // Dirt patches near the spawn clearing.
    ctx.fillStyle = COLORS.dirt;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.ellipse(WORLD_W / 2 - camX, WORLD_H / 2 - camY, 190, 130, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Ponds.
    for (const pond of world.ponds) {
      const sx = pond.x - camX;
      const sy = pond.y - camY;
      if (sx < -pond.r || sx > VIEW_W + pond.r || sy < -pond.r || sy > VIEW_H + pond.r) continue;
      ctx.fillStyle = COLORS.waterDeep;
      ctx.beginPath(); ctx.ellipse(sx, sy, pond.r, pond.r * 0.72, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = COLORS.water;
      ctx.beginPath(); ctx.ellipse(sx, sy, pond.r * 0.86, pond.r * 0.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(sx - pond.r * 0.2, sy - pond.r * 0.1, pond.r * 0.4, pond.r * 0.16, -0.3, 0, Math.PI * 2); ctx.stroke();
    }
    // Flowers, stumps, pebbles, grass tufts — only what is on screen.
    for (const f of world.flowers) {
      const sx = f.x - camX;
      const sy = f.y - camY;
      if (sx < 0 || sx > VIEW_W || sy < 0 || sy > VIEW_H) continue;
      ctx.fillStyle = ['#e8e36a', '#e89ac0', '#f2f2f2', '#c9a7ff'][f.hue];
      ctx.beginPath(); ctx.arc(sx, sy, 3, 0, Math.PI * 2); ctx.fill();
    }
    for (const s of world.stumps) {
      const sx = s.x - camX;
      const sy = s.y - camY;
      if (sx < -20 || sx > VIEW_W + 20 || sy < -20 || sy > VIEW_H + 20) continue;
      ctx.fillStyle = '#6b4a26';
      ctx.beginPath(); ctx.arc(sx, sy, s.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#a4713a';
      ctx.beginPath(); ctx.arc(sx, sy, s.r * 0.7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(30,60,25,0.55)';
    ctx.lineWidth = 1.6;
    for (const t of this.grassTufts) {
      const sx = t.x - camX;
      const sy = t.y - camY;
      if (sx < 0 || sx > VIEW_W || sy < 0 || sy > VIEW_H) continue;
      const sway = Math.sin(world.time * 1.4 + t.ph) * 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 3 * t.s + sway, sy - 8 * t.s);
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + sway, sy - 10 * t.s);
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 3 * t.s + sway, sy - 8 * t.s);
      ctx.stroke();
    }
  }

  // ---- gather nodes --------------------------------------------------------

  drawNodes(world, ctx) {
    const { camX, camY } = this;
    for (const node of world.nodes) {
      if (node.hp <= 0) continue;
      const sx = node.x - camX;
      const sy = node.y - camY;
      if (sx < -60 || sx > VIEW_W + 60 || sy < -80 || sy > VIEW_H + 60) continue;
      const sway = Math.sin(world.time * 1.1 + node.phase) * 2;
      const hurt = node.hp < node.maxHp;
      if (node.kind === 'tree') {
        ctx.fillStyle = '#5e3d1e';
        ctx.fillRect(sx - 5, sy - 6, 10, 26);
        ctx.fillStyle = hurt ? '#3a7d33' : COLORS.leaf;
        ctx.beginPath(); ctx.arc(sx + sway, sy - 26, 24, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = COLORS.leafLight;
        ctx.beginPath(); ctx.arc(sx - 8 + sway, sy - 34, 15, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(sx + 9 + sway, sy - 32, 12, 0, Math.PI * 2); ctx.fill();
      } else if (node.kind === 'rock') {
        ctx.fillStyle = '#6f6f78';
        ctx.beginPath(); ctx.ellipse(sx, sy, 24, 17, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = COLORS.stone;
        ctx.beginPath(); ctx.ellipse(sx - 4, sy - 4, 17, 11, -0.3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath(); ctx.ellipse(sx - 8, sy - 8, 7, 4, -0.4, 0, Math.PI * 2); ctx.fill();
      } else if (node.kind === 'bush') {
        ctx.fillStyle = '#2c5c26';
        ctx.beginPath(); ctx.arc(sx, sy - 4, 18, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(sx - 12, sy + 2, 12, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(sx + 12, sy + 2, 12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = COLORS.berry;
        for (let i = 0; i < 5; i += 1) {
          const a = node.phase + (i * Math.PI * 2) / 5;
          ctx.beginPath(); ctx.arc(sx + Math.cos(a) * 11, sy - 2 + Math.sin(a) * 7, 3.2, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        ctx.strokeStyle = '#7fb069';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx - 6, sy + 4); ctx.lineTo(sx - 8 + sway, sy - 10);
        ctx.moveTo(sx, sy + 4); ctx.lineTo(sx + sway, sy - 14);
        ctx.moveTo(sx + 6, sy + 4); ctx.lineTo(sx + 8 + sway, sy - 9);
        ctx.stroke();
      }
      // Damage pips so a swing reads instantly.
      if (hurt) {
        ctx.fillStyle = 'rgba(12,18,12,0.75)';
        ctx.fillRect(sx - 16, sy - (node.kind === 'tree' ? 62 : 40), 32, 5);
        ctx.fillStyle = '#ffd23f';
        ctx.fillRect(sx - 16, sy - (node.kind === 'tree' ? 62 : 40), 32 * (node.hp / node.maxHp), 5);
      }
    }
  }

  // ---- buildings -----------------------------------------------------------

  drawBuilds(world, ctx) {
    const { camX, camY } = this;
    for (const b of world.builds) {
      const sx = b.x - camX;
      const sy = b.y - camY;
      if (sx < -120 || sx > VIEW_W + 120 || sy < -120 || sy > VIEW_H + 120) continue;
      if (b.kind === 'fire') {
        // Stone ring.
        ctx.fillStyle = '#7d7d84';
        for (let i = 0; i < 7; i += 1) {
          const a = (i / 7) * Math.PI * 2 + b.phase;
          ctx.beginPath(); ctx.arc(sx + Math.cos(a) * 20, sy + Math.sin(a) * 14, 6, 0, Math.PI * 2); ctx.fill();
        }
        if (b.fuel > 0) {
          const flick = 1 + Math.sin(world.time * 9 + b.phase) * 0.12 + Math.sin(world.time * 23) * 0.06;
          ctx.fillStyle = COLORS.fireEdge;
          ctx.beginPath(); ctx.ellipse(sx, sy - 8, 15 * flick, 20 * flick, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = COLORS.fireMid;
          ctx.beginPath(); ctx.ellipse(sx, sy - 6, 10 * flick, 14 * flick, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = COLORS.fireCore;
          ctx.beginPath(); ctx.ellipse(sx, sy - 4, 5.5 * flick, 8 * flick, 0, 0, Math.PI * 2); ctx.fill();
          // Embers rising.
          ctx.fillStyle = 'rgba(255,190,80,0.85)';
          for (let i = 0; i < 4; i += 1) {
            const t = ((world.time * 0.7 + i * 0.27 + b.phase) % 1);
            ctx.beginPath(); ctx.arc(sx + Math.sin(i * 9 + world.time * 2) * 8, sy - 14 - t * 46, 2, 0, Math.PI * 2); ctx.fill();
          }
        } else {
          ctx.fillStyle = '#3a3a3a';
          ctx.beginPath(); ctx.ellipse(sx, sy - 2, 12, 6, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#c9c9c9';
          ctx.font = '11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('fire out — feed it wood (E)', sx, sy + 30);
        }
        // Fuel bar.
        ctx.fillStyle = 'rgba(12,18,12,0.75)';
        ctx.fillRect(sx - 20, sy + 18, 40, 5);
        ctx.fillStyle = b.fuel > 25 ? '#ff7b24' : '#ff5a4e';
        ctx.fillRect(sx - 20, sy + 18, 40 * (b.fuel / 100), 5);
      } else if (b.kind === 'wall') {
        ctx.fillStyle = '#6b4a26';
        ctx.fillRect(sx - 22, sy - 14, 44, 26);
        ctx.fillStyle = '#8a6a3f';
        for (let i = -1; i <= 1; i += 1) {
          ctx.fillRect(sx + i * 15 - 5, sy - 16, 10, 30);
          ctx.fillStyle = '#a4713a';
          ctx.beginPath(); ctx.arc(sx + i * 15, sy - 16, 5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#8a6a3f';
        }
        if (b.hp < 60) {
          ctx.fillStyle = 'rgba(12,18,12,0.75)';
          ctx.fillRect(sx - 20, sy - 26, 40, 4);
          ctx.fillStyle = '#ffd23f';
          ctx.fillRect(sx - 20, sy - 26, 40 * (b.hp / 60), 4);
        }
      } else if (b.kind === 'shelter') {
        ctx.fillStyle = '#5e3d1e';
        ctx.fillRect(sx - 34, sy - 6, 6, 22);
        ctx.fillRect(sx + 28, sy - 6, 6, 22);
        ctx.fillStyle = '#7a5230';
        ctx.beginPath();
        ctx.moveTo(sx - 40, sy - 4); ctx.lineTo(sx, sy - 34); ctx.lineTo(sx + 40, sy - 4);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#4c8a35';
        ctx.beginPath();
        ctx.moveTo(sx - 34, sy - 8); ctx.lineTo(sx, sy - 30); ctx.lineTo(sx + 34, sy - 8);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#3a2a16';
        ctx.fillRect(sx - 16, sy - 2, 32, 16);
      }
    }
  }

  drawPickups(world, ctx) {
    const { camX, camY } = this;
    for (const pk of world.pickups) {
      const sx = pk.x - camX;
      const sy = pk.y - camY + Math.sin(world.time * 3 + pk.x) * 2;
      if (sx < 0 || sx > VIEW_W || sy < 0 || sy > VIEW_H) continue;
      ctx.fillStyle = ITEM_COLOR[pk.kind] || '#ffd23f';
      ctx.beginPath(); ctx.arc(sx, sy, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`+${pk.n}`, sx, sy - 12);
    }
  }

  // ---- enemies + player ----------------------------------------------------

  drawEnemies(world, ctx) {
    const { camX, camY } = this;
    for (const e of world.enemies) {
      const sx = e.x - camX;
      const sy = e.y - camY;
      if (sx < -60 || sx > VIEW_W + 60 || sy < -60 || sy > VIEW_H + 60) continue;
      const bob = Math.sin(world.time * 6 + e.phase) * 2;
      if (e.kind === 'wolf') {
        // Gloomhound: dark body, bristling back, glowing eyes.
        ctx.fillStyle = e.flash > 0 ? '#8a8aff' : COLORS.wolf;
        ctx.beginPath(); ctx.ellipse(sx, sy + bob, 22, 13, e.facing * 0.12, 0, Math.PI * 2); ctx.fill();
        const hx = sx + Math.cos(e.facing) * 20;
        const hy = sy + bob + Math.sin(e.facing) * 8;
        ctx.beginPath(); ctx.arc(hx, hy, 10, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(hx - 6, hy - 8); ctx.lineTo(hx - 3, hy - 15); ctx.lineTo(hx, hy - 8); ctx.fill();
        ctx.beginPath(); ctx.moveTo(hx + 2, hy - 8); ctx.lineTo(hx + 5, hy - 15); ctx.lineTo(hx + 8, hy - 8); ctx.fill();
        ctx.fillStyle = COLORS.wolfEye;
        ctx.beginPath(); ctx.arc(hx + Math.cos(e.facing) * 4 - 2, hy - 2, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(hx + Math.cos(e.facing) * 4 + 3, hy - 1, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#3a3a4a';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(sx - 16, sy + 8 + bob); ctx.lineTo(sx - 22, sy - 4 + bob); ctx.stroke();
      } else {
        // Mire Wisp: floating glow with a hollow face.
        ctx.fillStyle = 'rgba(127,224,195,0.25)';
        ctx.beginPath(); ctx.arc(sx, sy + bob, 20, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = e.flash > 0 ? '#ffffff' : COLORS.wisp;
        ctx.beginPath(); ctx.arc(sx, sy + bob, 11, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#123b32';
        ctx.beginPath(); ctx.arc(sx - 3.5, sy - 2 + bob, 2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(sx + 3.5, sy - 2 + bob, 2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(sx, sy + 4 + bob, 2.5, 0, Math.PI); ctx.fill();
      }
      // Health bar when hurt.
      const maxHp = e.kind === 'wolf' ? 34 + (world.day - 1) * 4 : 18 + (world.day - 1) * 4;
      if (e.hp < maxHp) {
        ctx.fillStyle = 'rgba(12,18,12,0.8)';
        ctx.fillRect(sx - 16, sy - 26 + bob, 32, 4);
        ctx.fillStyle = '#ff5a4e';
        ctx.fillRect(sx - 16, sy - 26 + bob, 32 * Math.max(0, e.hp / maxHp), 4);
      }
    }
  }

  drawPlayer(world, ctx) {
    const p = world.player;
    const sx = p.x - this.camX;
    const sy = p.y - this.camY;
    const bob = p.moving ? Math.sin(world.time * 11) * 2 : Math.sin(world.time * 2) * 1;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(sx, sy + 14, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
    // Cloak body.
    ctx.fillStyle = p.hurtT > 0 && Math.floor(world.time * 12) % 2 === 0 ? '#ff8a7a' : COLORS.playerCloak;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 14 + bob);
    ctx.lineTo(sx - 12, sy + 12);
    ctx.lineTo(sx + 12, sy + 12);
    ctx.closePath(); ctx.fill();
    // Hood + face.
    ctx.fillStyle = COLORS.playerHood;
    ctx.beginPath(); ctx.arc(sx, sy - 12 + bob, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2c9a0';
    ctx.beginPath(); ctx.arc(sx + Math.cos(p.facing) * 3, sy - 11 + bob + Math.sin(p.facing) * 2, 5.5, 0, Math.PI * 2); ctx.fill();
    // Tool in hand, swung with the attack.
    const swingA = p.swingT > 0 ? Math.sin((1 - p.swingT / PLAYER.swingTime) * Math.PI) * 1.5 : 0;
    const toolA = p.facing + swingA;
    const hx = sx + Math.cos(toolA) * 20;
    const hy = sy + bob + Math.sin(toolA) * 16;
    ctx.strokeStyle = '#5e3d1e';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(sx + Math.cos(p.facing) * 8, sy + bob + Math.sin(p.facing) * 6); ctx.lineTo(hx, hy); ctx.stroke();
    if (p.tool === 'spear' && p.hasSpear) {
      ctx.strokeStyle = '#c9c9c9';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + Math.cos(toolA) * 14, hy + Math.sin(toolA) * 14); ctx.stroke();
    } else {
      ctx.fillStyle = '#9aa0a8';
      ctx.beginPath(); ctx.arc(hx, hy, 6, 0, Math.PI * 2); ctx.fill();
    }
    // Torch flame when lit.
    if (p.hasTorch && p.torchLit) {
      const tx = sx - Math.cos(p.facing) * 14;
      const ty = sy + bob - 4 - Math.sin(p.facing) * 8;
      ctx.fillStyle = COLORS.fireMid;
      ctx.beginPath(); ctx.ellipse(tx, ty, 6, 9 + Math.sin(world.time * 10) * 1.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = COLORS.fireCore;
      ctx.beginPath(); ctx.ellipse(tx, ty + 1, 3, 5, 0, 0, Math.PI * 2); ctx.fill();
    }
    // Swing arc flash.
    if (p.swingT > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(sx, sy + bob, 46, p.facing - 0.9, p.facing + 0.9);
      ctx.stroke();
    }
  }

  drawParticles(world, ctx) {
    for (const pt of world.particles) {
      const a = 1 - pt.t / pt.life;
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x - this.camX, pt.y - this.camY, pt.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawFloaters(world, ctx) {
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    for (const f of world.floaters) {
      ctx.globalAlpha = 1 - f.t / 1.4;
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x - this.camX, f.y - this.camY);
    }
    ctx.globalAlpha = 1;
  }

  // ---- light, weather, placement -------------------------------------------

  drawLighting(world, ctx) {
    const light = world.daylight();
    const dark = 1 - light;
    if (dark <= 0.02) return;
    const lctx = this.lightCtx;
    lctx.clearRect(0, 0, VIEW_W, VIEW_H);
    lctx.globalCompositeOperation = 'source-over';
    lctx.fillStyle = `rgba(8,10,26,${(dark * 0.66).toFixed(3)})`;
    lctx.fillRect(0, 0, VIEW_W, VIEW_H);
    lctx.globalCompositeOperation = 'destination-out';
    const holes = [];
    const p = world.player;
    holes.push({ x: p.x - this.camX, y: p.y - this.camY, r: 150 });
    if (p.hasTorch && p.torchLit) holes.push({ x: p.x - this.camX, y: p.y - this.camY, r: 220 });
    for (const b of world.builds) {
      if (b.kind === 'fire' && b.fuel > 0) holes.push({ x: b.x - this.camX, y: b.y - this.camY, r: FIRE.lightRadius });
    }
    for (const h of holes) {
      const g = lctx.createRadialGradient(h.x, h.y, 10, h.x, h.y, h.r);
      g.addColorStop(0, 'rgba(0,0,0,0.96)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.6)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath(); lctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); lctx.fill();
    }
    lctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.lightCanvas, 0, 0);
  }

  drawWeather(world, ctx) {
    if (world.weather.kind === 'rain') {
      ctx.strokeStyle = 'rgba(180,200,230,0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const p = world.player;
      for (const d of world.rainDrops) {
        const sx = d.x - this.camX;
        const sy = d.y - this.camY;
        if (sx < 0 || sx > VIEW_W || sy < 0 || sy > VIEW_H) continue;
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx - 3, sy + 14);
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(40,60,90,0.08)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    } else if (world.weather.kind === 'fog') {
      ctx.fillStyle = 'rgba(200,210,200,0.13)';
      for (let i = 0; i < 6; i += 1) {
        const fx = ((world.time * 12 + i * 260) % (VIEW_W + 400)) - 200;
        const fy = 80 + ((i * 137) % 620);
        ctx.beginPath(); ctx.ellipse(fx, fy, 260, 60, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  drawPlacement(world, ctx, state) {
    const wx = state.mouseWorldX;
    const wy = state.mouseWorldY;
    if (wx === undefined) return;
    const recipe = RECIPES.find((r) => r.id === world.placing);
    if (!recipe) return;
    const ok = world.placeOk;
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = ok ? '#8fe388' : '#ff5a4e';
    ctx.beginPath(); ctx.arc(wx - this.camX, wy - this.camY, 26, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#f2e8c9';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ok ? `Click to place ${recipe.name}` : 'Too close to something — move away', wx - this.camX, wy - this.camY - 36);
  }

  // ---- HUD -------------------------------------------------------------------

  bar(ctx, x, y, w, h, frac, color, label, text) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x + 1, y + 1, (w - 2) * clamp(frac, 0, 1), h - 2);
    ctx.strokeStyle = 'rgba(216,198,144,0.7)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = '#f2e8c9';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 4, y + h - 4);
    if (text !== undefined) {
      ctx.textAlign = 'right';
      ctx.fillText(text, x + w - 4, y + h - 4);
    }
  }

  drawHud(world, ctx, state) {
    const p = world.player;
    const inv = world.inv;
    // Top-left vitals panel.
    ctx.fillStyle = COLORS.hudBg;
    ctx.fillRect(12, 12, 250, 108);
    ctx.strokeStyle = COLORS.hudLine;
    ctx.lineWidth = 1;
    ctx.strokeRect(12, 12, 250, 108);
    this.bar(ctx, 22, 22, 230, 18, p.hp / PLAYER.maxHp, '#c94f4f', '❤ HEALTH', `${Math.ceil(p.hp)}`);
    this.bar(ctx, 22, 48, 230, 18, p.hunger / PLAYER.maxHunger, '#e8a34c', '🍖 HUNGER', `${Math.ceil(p.hunger)}`);
    this.bar(ctx, 22, 74, 230, 18, p.stamina / PLAYER.maxStamina, '#6fb3e8', '⚡ STAMINA', `${Math.ceil(p.stamina)}`);
    ctx.fillStyle = '#f2e8c9';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Tool: ${p.tool === 'spear' && p.hasSpear ? 'Ash Spear' : 'Woodaxe'}${p.hasTorch ? (p.torchLit ? '  •  Torch lit' : '  •  Torch (T)') : ''}`, 22, 112);

    // Top-right day / time dial.
    ctx.fillStyle = COLORS.hudBg;
    ctx.fillRect(VIEW_W - 262, 12, 250, 108);
    ctx.strokeStyle = COLORS.hudLine;
    ctx.strokeRect(VIEW_W - 262, 12, 250, 108);
    const cx = VIEW_W - 222;
    const cy = 62;
    ctx.strokeStyle = '#d8c690';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, 30, 0, Math.PI * 2); ctx.stroke();
    const sunA = -Math.PI / 2 + world.dayFrac * Math.PI * 2;
    const sunX = cx + Math.cos(sunA) * 30;
    const sunY = cy + Math.sin(sunA) * 30;
    ctx.fillStyle = world.isNight() ? '#d8d8f2' : '#ffd23f';
    ctx.beginPath(); ctx.arc(sunX, sunY, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2e8c9';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`DAY ${world.day} — ${world.dayName()}`, VIEW_W - 178, 44);
    ctx.font = '13px sans-serif';
    ctx.fillText(`🕐 ${world.clockText()}`, VIEW_W - 178, 66);
    ctx.fillText(`☁ ${world.weather.kind === 'clear' ? 'Clear' : world.weather.kind === 'rain' ? 'Rain' : 'Fog'}`, VIEW_W - 178, 86);
    ctx.fillText(`⚔ ${world.kills} slain   ★ ${world.score()} pts`, VIEW_W - 178, 106);

    // Objective banner.
    ctx.fillStyle = 'rgba(12,18,12,0.6)';
    const obj = world.objectiveText();
    if (obj) {
      ctx.font = 'bold 14px sans-serif';
      const w = ctx.measureText(obj).width + 24;
      ctx.fillRect((VIEW_W - w) / 2, 12, w, 26);
      ctx.fillStyle = '#ffd23f';
      ctx.textAlign = 'center';
      ctx.fillText(obj, VIEW_W / 2, 30);
    }

    // Messages.
    ctx.font = '13px sans-serif';
    ctx.textAlign = 'left';
    world.messages.forEach((m, i) => {
      ctx.globalAlpha = clamp(1.4 - m.t / 7, 0, 1);
      ctx.fillStyle = '#f2e8c9';
      ctx.fillText(m.text, 22, 150 + i * 18);
    });
    ctx.globalAlpha = 1;

    // Bottom inventory bar.
    const items = ['wood', 'stone', 'berry', 'fiber', 'meat', 'cooked'];
    const bw = 74;
    const totalW = items.length * bw + (items.length - 1) * 6;
    let ix = (VIEW_W - totalW) / 2;
    const iy = VIEW_H - 132;
    ctx.fillStyle = '#d8c690';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('INVENTORY — walk over drops to pick them up', VIEW_W / 2, iy - 8);
    ctx.font = 'bold 12px sans-serif';
    items.forEach((kind) => {
      ctx.fillStyle = COLORS.hudBg;
      ctx.fillRect(ix, iy, bw, 52);
      ctx.strokeStyle = COLORS.hudLine;
      ctx.strokeRect(ix, iy, bw, 52);
      ctx.fillStyle = ITEM_COLOR[kind];
      ctx.beginPath(); ctx.arc(ix + 16, iy + 18, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f2e8c9';
      ctx.textAlign = 'left';
      ctx.fillText(String(inv[kind]), ix + 30, iy + 22);
      ctx.font = '10px sans-serif';
      ctx.fillStyle = '#d8c690';
      ctx.fillText(ITEM_NAMES[kind], ix + 8, iy + 42);
      ctx.font = 'bold 12px sans-serif';
      ix += bw + 6;
    });

    // Craft bar.
    const crafts = craftBarState(inv);
    const cw = 204;
    const cTotal = crafts.length * cw + (crafts.length - 1) * 6;
    let cx2 = (VIEW_W - cTotal) / 2;
    const cy2 = VIEW_H - 66;
    crafts.forEach((c) => {
      ctx.fillStyle = c.affordable ? 'rgba(60,90,40,0.85)' : 'rgba(40,40,40,0.8)';
      ctx.fillRect(cx2, cy2, cw, 28);
      ctx.strokeStyle = c.affordable ? '#8fe388' : 'rgba(216,198,144,0.5)';
      ctx.strokeRect(cx2, cy2, cw, 28);
      ctx.fillStyle = '#f2e8c9';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`[${c.key}] ${c.name}`, cx2 + 6, cy2 + 18);
      ctx.fillStyle = c.affordable ? '#ffd23f' : '#9a9a9a';
      ctx.textAlign = 'right';
      ctx.fillText(c.costText, cx2 + cw - 6, cy2 + 18);
      cx2 += cw + 6;
    });
    if (world.placing) {
      ctx.fillStyle = '#ffd23f';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Placing — click the ground, Esc to cancel', VIEW_W / 2, VIEW_H - 76);
    }

    // One-line controls hint along the very bottom (title screen + H carry the rest).
    ctx.fillStyle = '#d8c690';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WASD move · Shift sprint · Click swing / gather / fight · Q eat berry · F eat roast · E feed fire · T torch · P pause · M mute · H help', VIEW_W / 2, VIEW_H - 14);

    if (state.showHelp) this.drawHelp(ctx);
  }

  drawHelp(ctx) {
    ctx.fillStyle = 'rgba(8,12,8,0.88)';
    ctx.fillRect(240, 120, VIEW_W - 480, 520);
    ctx.strokeStyle = COLORS.hudLine;
    ctx.lineWidth = 2;
    ctx.strokeRect(240, 120, VIEW_W - 480, 520);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HOW TO SURVIVE THE HOLLOW VALE', VIEW_W / 2, 160);
    ctx.fillStyle = '#f2e8c9';
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'left';
    const lines = [
      '• By day, chop pines for wood, smash boulders for stone,',
      '  pick berries to eat and tall grass for fiber.',
      '• Press 1 to craft a campfire before dark — its light heals',
      '  you and keeps Gloomhounds at bay. Feed it wood with E.',
      '• Press 2 for a torch, 3 for an Ash Spear, 4 for log walls,',
      '  5 for a lean-to shelter, 6 to cook meat at a fire.',
      '• At night, Gloomhounds and Mire Wisps hunt you. Fight with',
      '  clicks, or stay inside the firelight and let them circle.',
      '• Hunger always drains. Berries help; roast meat heals more.',
      '  Starving drains your health — never let hunger hit zero.',
      '• Rain makes fires burn faster. Fog hides the hounds.',
      '• Survive as many days as you can. Your score grows with',
      '  every day lived, hound slain and thing built.',
      '',
      'Press H to close this help.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, 280, 196 + i * 24));
  }

  drawPaused(ctx) {
    ctx.fillStyle = 'rgba(8,12,8,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 8);
    ctx.fillStyle = '#f2e8c9';
    ctx.font = '15px sans-serif';
    ctx.fillText('Press P to keep surviving', VIEW_W / 2, VIEW_H / 2 + 24);
  }

  // ---- title + game over -----------------------------------------------------

  drawTitle(world, ctx) {
    ctx.fillStyle = 'rgba(8,12,8,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 64px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('EMBERFALL', VIEW_W / 2, 210);
    ctx.fillStyle = '#f2e8c9';
    ctx.font = 'italic 22px Georgia, serif';
    ctx.fillText('Survive the Hollow Vale', VIEW_W / 2, 248);
    ctx.font = '15px sans-serif';
    const lines = [
      'One survivor. One valley. Days of gathering, nights of teeth.',
      'Chop wood, raise a campfire, craft a spear — and see the dawn again.',
      '',
      'WASD move · Mouse aim · Click to swing, gather and fight',
      'Q eat berry · F eat roast meat · 1–6 craft & build · E feed the fire',
      'T torch · P pause · M mute · H help',
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 300 + i * 26));
    const pulse = 0.6 + Math.sin(world.time * 3) * 0.4;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('— CLICK OR PRESS ENTER TO BEGIN —', VIEW_W / 2, 480);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#d8c690';
    ctx.font = '13px sans-serif';
    ctx.fillText('An original game — no part of it is copied from another game.', VIEW_W / 2, 520);
    ctx.fillText('Best played with keyboard and mouse, sound on.', VIEW_W / 2, 542);
  }

  drawGameOver(world, ctx) {
    ctx.fillStyle = 'rgba(10,6,6,0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#ff7b6b';
    ctx.font = 'bold 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('THE VALE CLAIMS YOU', VIEW_W / 2, 240);
    ctx.fillStyle = '#f2e8c9';
    ctx.font = 'italic 20px Georgia, serif';
    ctx.fillText(world.causeOfDeath, VIEW_W / 2, 278);
    ctx.font = '17px sans-serif';
    const rows = [
      `Days survived: ${world.day}`,
      `Gloomhounds & wisps slain: ${world.kills}`,
      `Resources gathered: ${world.gathered}`,
      `Things crafted & built: ${world.crafted + world.built}`,
      `Final score: ${world.score()}`,
    ];
    rows.forEach((row, i) => ctx.fillText(row, VIEW_W / 2, 330 + i * 30));
    const pulse = 0.6 + Math.sin(world.time * 3) * 0.4;
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffd23f';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('— PRESS R TO TRY AGAIN —', VIEW_W / 2, 520);
    ctx.globalAlpha = 1;
  }
}
