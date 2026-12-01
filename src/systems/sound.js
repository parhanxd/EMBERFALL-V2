// audio.js: every sound is synthesized with WebAudio — no audio files, no network.
// Short oscillator/noise bursts: chops, pickups, hits, crafting chimes, wolf howls,
// and a soft fire crackle that follows the nearest campfire.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.crackleTimer = 0;
  }

  /** Must be called from a user gesture at least once; safe to call again. */
  unlock() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.35;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch (err) {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      gain.gain.setValueAtTime(vol || 0.2, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch (err) { /* audio is cosmetic */ }
  }

  noise(dur, vol, lowpass) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const gain = this.ctx.createGain();
      gain.gain.value = vol || 0.2;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = lowpass || 1200;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      src.start(t0);
    } catch (err) { /* audio is cosmetic */ }
  }

  chop() { this.noise(0.09, 0.3, 900); this.tone(140, 0.08, 'triangle', 0.18, 70); }
  pickup() { this.tone(660, 0.09, 'sine', 0.16, 990); }
  hit() { this.noise(0.12, 0.25, 500); this.tone(90, 0.12, 'square', 0.12, 50); }
  hurt() { this.tone(220, 0.25, 'sawtooth', 0.2, 90); }
  eat() { this.tone(300, 0.07, 'triangle', 0.15, 380); this.tone(420, 0.07, 'triangle', 0.12, 500); }
  craft() { this.tone(523, 0.12, 'sine', 0.18); setTimeout(() => this.tone(784, 0.16, 'sine', 0.18), 90); }
  build() { this.noise(0.15, 0.22, 700); this.tone(180, 0.14, 'triangle', 0.18, 120); }
  denied() { this.tone(160, 0.14, 'square', 0.12, 110); }
  wolfDie() { this.tone(320, 0.3, 'sawtooth', 0.14, 60); }
  howl() {
    // A rising-falling sine howl, two voices apart.
    this.tone(420, 1.1, 'sine', 0.07, 640);
    setTimeout(() => this.tone(520, 0.9, 'sine', 0.05, 700), 160);
  }
  dawn() { this.tone(392, 0.3, 'sine', 0.12, 523); setTimeout(() => this.tone(523, 0.4, 'sine', 0.12, 659), 180); }
  nightfall() { this.tone(330, 0.4, 'sine', 0.1, 196); }
  gameover() { this.tone(392, 0.4, 'triangle', 0.16, 370); setTimeout(() => this.tone(311, 0.5, 'triangle', 0.16, 262), 300); }

  /** Soft crackle pops while a campfire burns near the player. Call each frame. */
  updateCrackle(dt, nearFire) {
    if (!this.ctx || this.muted || !nearFire) return;
    this.crackleTimer -= dt;
    if (this.crackleTimer <= 0) {
      this.crackleTimer = 0.12 + Math.random() * 0.35;
      this.noise(0.03, 0.05 + Math.random() * 0.05, 2400);
    }
  }
}
