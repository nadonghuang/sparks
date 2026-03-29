#!/usr/bin/env node

'use strict';

const { EventEmitter } = require('events');
const os = require('os');
const path = require('path');

// ─── ANSI Helpers ────────────────────────────────────────────────
const ESC = '\x1b[';
const cursor = {
  hide: () => `${ESC}?25l`,
  show: () => `${ESC}?25h`,
  moveTo: (x, y) => `${ESC}${y};${x}H`,
  clearScreen: () => `${ESC}2J`,
  reset: () => `${ESC}0m`,
  up: (n = 1) => `${ESC}${n}A`,
  down: (n = 1) => `${ESC}${n}B`,
  eraseLine: () => `${ESC}2K`,
};

const rgb = (r, g, b) => `${ESC}38;2;${r};${g};${b}m`;
const hsl2rgb = (h, s, l) => {
  h /= 360; s /= 100; l /= 100;
  let r, g, b;
  if (s === 0) { r = g = b = l; }
  else {
    const hue2rgb = (p, q, t) => {
      if (t < 0) t += 1; if (t > 1) t -= 1;
      if (t < 1/6) return p + (q - p) * 6 * t;
      if (t < 1/2) return q;
      if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1/3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1/3);
  }
  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
};

// ─── Terminal Size ───────────────────────────────────────────────
function termSize() {
  const envW = parseInt(process.env.COLUMNS, 10);
  const envH = parseInt(process.env.LINES, 10);
  if (envW > 0 && envH > 0) return { cols: envW, rows: envH };
  if (process.stdout.isTTY) return { cols: process.stdout.columns || 80, rows: process.stdout.rows || 24 };
  return { cols: 80, rows: 24 };
}

// ─── Engine ──────────────────────────────────────────────────────
class SparksEngine extends EventEmitter {
  constructor(opts = {}) {
    super();
    this.particles = [];
    this.running = false;
    this.interval = null;
    this.cols = opts.cols || termSize().cols;
    this.rows = opts.rows || termSize().rows;
    this.fps = opts.fps || 30;
    this.duration = opts.duration || 0; // 0 = infinite
    this.startTime = 0;
    this.bgColor = opts.bgColor || null;
    this._exiting = false;
  }

  start() {
    this.running = true;
    this.startTime = Date.now();
    process.stdout.write(cursor.hide());
    this._resizeHandler = () => {
      const s = termSize();
      this.cols = s.cols;
      this.rows = s.rows;
    };
    process.stdout.on('resize', this._resizeHandler);
    process.on('SIGINT', () => this.stop());
    this._loop();
  }

  _loop() {
    if (!this.running) return;
    if (this.duration > 0 && Date.now() - this.startTime > this.duration) {
      this.stop();
      return;
    }
    this.update();
    this.render();
    this.interval = setTimeout(() => this._loop(), 1000 / this.fps);
  }

  update() { /* override */ }
  render() { /* override */ }

  stop() {
    if (this._exiting) return;
    this._exiting = true;
    this.running = false;
    if (this.interval) clearTimeout(this.interval);
    process.stdout.removeListener('resize', this._resizeHandler);
    process.stdout.write(cursor.show() + cursor.reset() + '\n');
    this.emit('stop');
  }
}

// ─── Particle base ───────────────────────────────────────────────
class Particle {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.vx = 0; this.vy = 0;
    this.life = 1;
    this.decay = 0;
    this.char = '*';
    this.color = rgb(255, 255, 255);
    this.dead = false;
  }
  update() {
    this.x += this.vx;
    this.y += this.vy;
    this.life -= this.decay;
    if (this.life <= 0) this.dead = true;
  }
}

// ─── Effects ─────────────────────────────────────────────────────

// 🎆 Fireworks
class FireworksEngine extends SparksEngine {
  constructor(opts = {}) {
    super(opts);
    this.rockets = [];
    this.spawnRate = opts.spawnRate || 0.04;
    this.trailChar = opts.trailChar || '·';
  }
  update() {
    if (Math.random() < this.spawnRate) this._launchRocket();
    for (const r of this.rockets) {
      r.y += r.vy;
      r.x += r.vx;
      r.vy += r.gravity || 0.03;
      if (r.vy >= 0 || r.y <= 2) {
        this._explode(r.x, Math.max(2, r.y), r.hue);
        r.dead = true;
      }
    }
    this.rockets = this.rockets.filter(r => !r.dead);
    for (const p of this.particles) {
      p.vy += 0.04; // gravity
      p.vx *= 0.99;
      p.vy *= 0.99;
      p.update();
    }
    this.particles = this.particles.filter(p => !p.dead);
  }
  _launchRocket() {
    const x = Math.floor(Math.random() * (this.cols - 10)) + 5;
    this.rockets.push({
      x, y: this.rows,
      vx: (Math.random() - 0.5) * 0.5,
      vy: -(Math.random() * 1.2 + 0.8),
      hue: Math.random() * 360,
      dead: false,
    });
  }
  _explode(x, y, hue) {
    const count = 30 + Math.floor(Math.random() * 30);
    const chars = ['*', '✦', '✧', '·', '+', '×'];
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 / count) * i + Math.random() * 0.3;
      const speed = Math.random() * 1.5 + 0.3;
      const p = new Particle(x, y);
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.decay = 0.012 + Math.random() * 0.015;
      p.char = chars[Math.floor(Math.random() * chars.length)];
      const [r, g, b] = hsl2rgb((hue + Math.random() * 60) % 360, 90, 55 + Math.random() * 20);
      p.color = rgb(r, g, b);
      this.particles.push(p);
    }
  }
  render() {
    const buf = [];
    buf.push(cursor.moveTo(1, 1) + cursor.clearScreen);
    // Draw rockets
    for (const r of this.rockets) {
      const px = Math.round(r.x);
      const py = Math.round(r.y);
      if (px >= 1 && px <= this.cols && py >= 1 && py <= this.rows) {
        buf.push(cursor.moveTo(px, py) + '▲');
      }
    }
    // Draw particles (batch by color for efficiency)
    const cells = new Map();
    for (const p of this.particles) {
      const px = Math.round(p.x);
      const py = Math.round(p.y);
      const key = `${px},${py}`;
      if (!cells.has(key) || cells.get(key).life < p.life) {
        cells.set(key, p);
      }
    }
    for (const [, p] of cells) {
      const px = Math.round(p.x);
      const py = Math.round(p.y);
      if (px >= 1 && px <= this.cols && py >= 1 && py <= this.rows) {
        const brightness = Math.max(0.3, p.life);
        buf.push(cursor.moveTo(px, py) + p.color + p.char + cursor.reset);
      }
    }
    process.stdout.write(buf.join(''));
  }
}

// 🌧️ Rain
class RainEngine extends SparksEngine {
  constructor(opts = {}) {
    super(opts);
    this.drops = [];
    this.intensity = opts.intensity || 0.6;
    this.wind = opts.wind || 0.2;
    this.splashes = [];
  }
  update() {
    // Spawn new drops
    for (let i = 0; i < Math.ceil(this.cols * this.intensity * 0.1); i++) {
      if (Math.random() < this.intensity) {
        this.drops.push({
          x: Math.random() * this.cols,
          y: 0,
          speed: Math.random() * 2 + 1.5,
          length: Math.floor(Math.random() * 3) + 1,
          brightness: Math.random() * 80 + 175,
        });
      }
    }
    // Update drops
    for (const d of this.drops) {
      d.y += d.speed;
      d.x += this.wind;
      if (d.y >= this.rows - 1) {
        // Splash
        for (let s = 0; s < 2; s++) {
          this.splashes.push({
            x: d.x, y: this.rows - 1,
            vx: (Math.random() - 0.5) * 1.5,
            vy: -(Math.random() * 0.5 + 0.2),
            life: 1,
          });
        }
        d.dead = true;
      }
      if (d.x < 0 || d.x > this.cols) d.dead = true;
    }
    this.drops = this.drops.filter(d => !d.dead);
    // Update splashes
    for (const s of this.splashes) {
      s.x += s.vx;
      s.y += s.vy;
      s.vy += 0.1;
      s.life -= 0.08;
      if (s.life <= 0) s.dead = true;
    }
    this.splashes = this.splashes.filter(s => !s.dead);
  }
  render() {
    const buf = [];
    buf.push(cursor.moveTo(1, 1) + cursor.clearScreen);
    const c = (b) => rgb(100, Math.floor(b * 0.6), b);
    for (const d of this.drops) {
      const px = Math.round(d.x);
      const py = Math.round(d.y);
      for (let l = 0; l < d.length; l++) {
        const dy = py - l;
        if (dy >= 1 && dy <= this.rows && px >= 1 && px <= this.cols) {
          const a = d.brightness * (1 - l / d.length);
          buf.push(cursor.moveTo(px, dy) + c(Math.floor(a)) + '│' + cursor.reset);
        }
      }
    }
    for (const s of this.splashes) {
      const px = Math.round(s.x);
      const py = Math.round(s.y);
      if (px >= 1 && px <= this.cols && py >= 1 && py <= this.rows) {
        buf.push(cursor.moveTo(px, py) + rgb(150, 180, 220) + '·' + cursor.reset);
      }
    }
    process.stdout.write(buf.join(''));
  }
}

// ❄️ Snow
class SnowEngine extends SparksEngine {
  constructor(opts = {}) {
    super(opts);
    this.flakes = [];
    this.intensity = opts.intensity || 0.5;
    this.wind = opts.wind || 0.3;
  }
  update() {
    for (let i = 0; i < Math.ceil(this.cols * this.intensity * 0.05); i++) {
      if (Math.random() < this.intensity) {
        this.flakes.push({
          x: Math.random() * this.cols,
          y: 0,
          speed: Math.random() * 0.4 + 0.2,
          drift: (Math.random() - 0.5) * 0.3,
          size: Math.random() < 0.3 ? '❄' : (Math.random() < 0.5 ? '✻' : '·'),
          brightness: Math.floor(Math.random() * 60 + 195),
        });
      }
    }
    for (const f of this.flakes) {
      f.y += f.speed;
      f.x += Math.sin(f.y * 0.1 + f.drift * 10) * 0.2 + this.wind * 0.1;
      f.drift += (Math.random() - 0.5) * 0.05;
      f.drift *= 0.95;
      if (f.y >= this.rows || f.x < 0 || f.x > this.cols) f.dead = true;
    }
    this.flakes = this.flakes.filter(f => !f.dead);
  }
  render() {
    const buf = [];
    buf.push(cursor.moveTo(1, 1) + cursor.clearScreen);
    for (const f of this.flakes) {
      const px = Math.round(f.x);
      const py = Math.round(f.y);
      if (px >= 1 && px <= this.cols && py >= 1 && py <= this.rows) {
        const b = f.brightness;
        buf.push(cursor.moveTo(px, py) + rgb(b, b, Math.min(255, b + 20)) + f.size + cursor.reset);
      }
    }
    process.stdout.write(buf.join(''));
  }
}

// 🌌 Matrix
class MatrixEngine extends SparksEngine {
  constructor(opts = {}) {
    super(opts);
    this.streams = [];
    this.charSet = opts.charSet || 'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン0123456789';
    this.speed = opts.speed || 1;
    this._initStreams();
  }
  _initStreams() {
    const count = Math.floor(this.cols * 0.3);
    for (let i = 0; i < count; i++) {
      this.streams.push({
        x: Math.floor(Math.random() * this.cols),
        y: Math.random() * this.rows * -1,
        length: Math.floor(Math.random() * 15) + 5,
        speed: (Math.random() * 0.5 + 0.3) * this.speed,
      });
    }
  }
  update() {
    for (const s of this.streams) {
      s.y += s.speed;
      if (s.y - s.length > this.rows) {
        s.y = -s.length;
        s.x = Math.floor(Math.random() * this.cols);
        s.speed = (Math.random() * 0.5 + 0.3) * this.speed;
      }
    }
  }
  render() {
    const buf = [];
    buf.push(cursor.moveTo(1, 1) + rgb(0, 8, 0) + ' '.repeat(this.cols * this.rows).slice(0, this.cols * this.rows));
    buf.push(cursor.moveTo(1, 1));
    // Build grid
    const grid = Array.from({ length: this.rows }, () => Array(this.cols).fill(null));
    for (const s of this.streams) {
      for (let i = 0; i < s.length; i++) {
        const py = Math.round(s.y - i);
        if (py >= 1 && py <= this.rows && s.x >= 1 && s.x <= this.cols) {
          const brightness = i === 0 ? 'head' : (i < 3 ? 'bright' : (i < 6 ? 'mid' : 'dim'));
          grid[py - 1][s.x - 1] = {
            char: this.charSet[Math.floor(Math.random() * this.charSet.length)],
            brightness,
            col: s.x, row: py,
          };
        }
      }
    }
    for (const row of grid) {
      for (const cell of row) {
        if (!cell) { buf.push(' '); continue; }
        switch (cell.brightness) {
          case 'head':
            buf.push(rgb(200, 255, 200) + cell.char + cursor.reset);
            break;
          case 'bright':
            buf.push(rgb(0, 255, 70) + cell.char + cursor.reset);
            break;
          case 'mid':
            buf.push(rgb(0, 180, 50) + cell.char + cursor.reset);
            break;
          default:
            buf.push(rgb(0, 100, 30) + cell.char + cursor.reset);
            break;
        }
      }
    }
    process.stdout.write(buf.join(''));
  }
}

// 🌌 Starfield
class StarfieldEngine extends SparksEngine {
  constructor(opts = {}) {
    super(opts);
    this.stars = [];
    this.speed = opts.speed || 1;
    this.count = opts.count || 100;
    this._initStars();
  }
  _initStars() {
    for (let i = 0; i < this.count; i++) {
      this.stars.push({
        x: (Math.random() - 0.5) * this.cols * 2,
        y: (Math.random() - 0.5) * this.rows * 2,
        z: Math.random() * this.cols,
        pz: 0,
      });
    }
  }
  update() {
    for (const s of this.stars) {
      s.pz = s.z;
      s.z -= 0.5 * this.speed;
      if (s.z <= 0) {
        s.x = (Math.random() - 0.5) * this.cols * 2;
        s.y = (Math.random() - 0.5) * this.rows * 2;
        s.z = this.cols;
        s.pz = s.z;
      }
    }
  }
  render() {
    const buf = [];
    buf.push(cursor.moveTo(1, 1) + cursor.clearScreen);
    const cx = Math.floor(this.cols / 2);
    const cy = Math.floor(this.rows / 2);
    for (const s of this.stars) {
      const sx = Math.floor((s.x / s.z) * this.cols / 2 + cx);
      const sy = Math.floor((s.y / s.z) * this.rows / 2 + cy);
      const px = Math.floor((s.x / s.pz) * this.cols / 2 + cx);
      const py = Math.floor((s.y / s.pz) * this.rows / 2 + cy);
      if (sx >= 1 && sx <= this.cols && sy >= 1 && sy <= this.rows) {
        const dist = 1 - s.z / this.cols;
        const bright = Math.floor(dist * 255);
        const chars = ['.', '+', '*', '✦'];
        const ci = Math.min(3, Math.floor(dist * 4));
        buf.push(cursor.moveTo(sx, sy) + rgb(bright, bright, Math.min(255, bright + 30)) + chars[ci] + cursor.reset);
        // Draw trail
        if (px >= 1 && px <= this.cols && py >= 1 && py <= this.rows && Math.abs(sx - px) < 5 && Math.abs(sy - py) < 5) {
          const tb = Math.floor(bright * 0.3);
          buf.push(cursor.moveTo(px, py) + rgb(tb, tb, Math.min(255, tb + 10)) + '·' + cursor.reset);
        }
      }
    }
    process.stdout.write(buf.join(''));
  }
}

// 🔥 Fire
class FireEngine extends SparksEngine {
  constructor(opts = {}) {
    super(opts);
    this.intensity = opts.intensity || 1;
    this.width = opts.width || this.cols;
    this.buffer = [];
    for (let i = 0; i < this.rows; i++) {
      this.buffer.push(new Float32Array(this.width));
    }
  }
  update() {
    const w = this.width;
    const h = this.rows;
    const buf = this.buffer;
    // Set bottom row on fire
    for (let x = 0; x < w; x++) {
      buf[h - 1][x] = Math.random() * 255 * this.intensity;
    }
    // Propagate upward
    for (let y = 0; y < h - 1; y++) {
      for (let x = 0; x < w; x++) {
        const xl = Math.max(0, x - 1);
        const xr = Math.min(w - 1, x + 1);
        const below = y + 1;
        const avg = (buf[below][xl] + buf[below][x] + buf[below][xr] + buf[Math.min(h - 1, below + 1)][x]) / 4.04;
        buf[y][x] = Math.max(0, avg - Math.random() * 8);
      }
    }
  }
  render() {
    const buf = [];
    buf.push(cursor.moveTo(1, 1) + cursor.clearScreen);
    const chars = ' .:-=+*#%@█';
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.width; x++) {
        const val = Math.min(255, Math.max(0, this.buffer[y][x]));
        const ci = Math.floor(val / 256 * chars.length);
        const char = chars[Math.min(ci, chars.length - 1)];
        // Color gradient: black → red → orange → yellow → white
        let r, g, b;
        if (val < 64) {
          r = val * 4; g = 0; b = 0;
        } else if (val < 128) {
          r = 255; g = (val - 64) * 4; b = 0;
        } else if (val < 192) {
          r = 255; g = 255; b = (val - 128) * 4;
        } else {
          r = 255; g = 255; b = 255;
        }
        if (char !== ' ') {
          buf.push(cursor.moveTo(x + 1, y + 1) + rgb(r, g, b) + char + cursor.reset);
        }
      }
    }
    process.stdout.write(buf.join(''));
  }
}

// ⌨️ Typewriter
class TypewriterEngine extends SparksEngine {
  constructor(opts = {}) {
    super(opts);
    this.text = opts.text || 'Welcome to sparks — terminal particle effects engine! ✨';
    this.charDelay = opts.charDelay || 80;
    this.cursorChar = opts.cursorChar || '█';
    this.cursorBlink = true;
    this._pos = 0;
    this._lastChar = 0;
  }
  update() {
    const now = Date.now();
    if (this._pos < this.text.length && now - this._lastChar > this.charDelay) {
      this._pos++;
      this._lastChar = now;
    }
  }
  render() {
    const buf = [];
    buf.push(cursor.moveTo(1, 1) + cursor.clearScreen);
    const displayed = this.text.slice(0, this._pos);
    // Word wrap
    const wrapped = this._wrap(displayed, this.cols - 4);
    const lines = wrapped.split('\n');
    const startY = Math.max(1, Math.floor((this.rows - lines.length) / 2));
    for (let i = 0; i < lines.length; i++) {
      const startX = Math.max(1, Math.floor((this.cols - lines[i].length) / 2));
      buf.push(cursor.moveTo(startX, startY + i) + rgb(200, 220, 255) + lines[i] + cursor.reset);
    }
    // Blinking cursor
    if (this.cursorBlink || Math.floor(Date.now() / 500) % 2 === 0) {
      const lastLine = lines[lines.length - 1] || '';
      const cursorX = Math.max(1, Math.floor((this.cols - (lastLine.length + 1)) / 2) + lastLine.length);
      buf.push(cursor.moveTo(cursorX, startY + lines.length - 1) + rgb(100, 200, 255) + this.cursorChar + cursor.reset);
    }
    process.stdout.write(buf.join(''));
  }
  _wrap(text, maxLen) {
    const words = text.split(' ');
    const lines = [];
    let current = '';
    for (const word of words) {
      if (current.length + word.length + 1 > maxLen) {
        lines.push(current);
        current = word;
      } else {
        current = current ? current + ' ' + word : word;
      }
    }
    if (current) lines.push(current);
    return lines.join('\n');
  }
}

// ⏳ Loading
class LoadingEngine extends SparksEngine {
  constructor(opts = {}) {
    super(opts);
    this.style = opts.style || 'dots';
    this.label = opts.label || 'Loading';
    this.totalFrames = 100;
    this._frame = 0;
  }
  update() {
    this._frame++;
    if (this._frame >= this.totalFrames) this._frame = 0;
  }
  render() {
    const buf = [];
    buf.push(cursor.moveTo(1, 1) + cursor.clearScreen);
    const cy = Math.floor(this.rows / 2);
    const cx = Math.floor(this.cols / 2);
    const progress = this._frame / this.totalFrames;
    const barWidth = Math.min(40, this.cols - 20);
    const filled = Math.floor(barWidth * progress);
    const bar = '█'.repeat(filled) + '░'.repeat(barWidth - filled);
    const percent = Math.floor(progress * 100);

    buf.push(cursor.moveTo(cx - Math.floor(barWidth / 2) - 1, cy - 1) + cursor.reset + this.label);
    buf.push(cursor.moveTo(cx - Math.floor(barWidth / 2) - 1, cy) + rgb(80, 180, 255) + bar + cursor.reset);
    buf.push(cursor.moveTo(cx - Math.floor(barWidth / 2) - 1, cy + 1) + `${percent}%`);

    // Animated dots
    const dots = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';
    const dot = dots[Math.floor(this._frame / (this.totalFrames / dots.length)) % dots.length];
    buf.push(cursor.moveTo(cx + barWidth / 2 + 2, cy) + rgb(80, 180, 255) + dot + cursor.reset);
    process.stdout.write(buf.join(''));
  }
}

// 🎉 Celebrate — auto celebration sequence (fireworks + banner text)
class CelebrateEngine extends SparksEngine {
  constructor(opts = {}) {
    super(opts);
    this.text = opts.text || opts.label || 'SUCCESS!';
    this.phase = 'fireworks'; // fireworks → banner → done
    this.phaseStart = Date.now();
    this.fireworksDuration = opts.fireworksDuration || 4000;
    this.bannerDuration = opts.bannerDuration || 3000;
    this.fireworksEngine = new FireworksEngine({ ...opts, duration: this.fireworksDuration });
    this._done = false;
  }
  update() {
    const elapsed = Date.now() - this.phaseStart;
    if (this.phase === 'fireworks') {
      this.fireworksEngine.cols = this.cols;
      this.fireworksEngine.rows = this.rows;
      this.fireworksEngine.update();
      if (elapsed > this.fireworksDuration) {
        this.phase = 'banner';
        this.phaseStart = Date.now();
      }
    } else if (this.phase === 'banner') {
      if (elapsed > this.bannerDuration) {
        this.phase = 'done';
        this._done = true;
      }
    }
  }
  render() {
    if (this.phase === 'fireworks') {
      this.fireworksEngine.cols = this.cols;
      this.fireworksEngine.rows = this.rows;
      this.fireworksEngine.render();
    } else if (this.phase === 'banner') {
      const buf = [];
      buf.push(cursor.moveTo(1, 1) + cursor.clearScreen);
      const lines = this._bannerLines();
      const startY = Math.max(1, Math.floor((this.rows - lines.length) / 2));
      for (let i = 0; i < lines.length; i++) {
        const startX = Math.max(1, Math.floor((this.cols - lines[i].replace(/\x1b\[[0-9;]*m/g, '').length) / 2));
        buf.push(cursor.moveTo(startX, startY + i) + lines[i] + cursor.reset);
      }
      process.stdout.write(buf.join(''));
    }
  }
  _bannerLines() {
    const text = this.text;
    const w = text.length + 4;
    const top = '╔' + '═'.repeat(w) + '╗';
    const mid = '║  ' + text + '  ║';
    const bot = '╚' + '═'.repeat(w) + '╝';
    // Rainbow-ish colors
    const c1 = rgb(255, 215, 0);   // gold
    const c2 = rgb(255, 100, 100); // red
    const c3 = rgb(100, 255, 150); // green
    return [
      c1 + top,
      c2 + mid,
      c1 + bot,
      '',
      c3 + '🎉🎊 Congratulations! 🎊🎉',
    ];
  }
}

// 🖥️ Screensaver — cycles through all effects endlessly
class ScreensaverEngine extends SparksEngine {
  constructor(opts = {}) {
    super(opts);
    this.effectNames = opts.effects || Object.keys(EFFECTS).filter(n => n !== 'screensaver' && n !== 'celebrate');
    this.currentIdx = Math.floor(Math.random() * this.effectNames.length);
    this.effectDuration = opts.effectDuration || 15000;
    this._switchEffect();
  }
  _switchEffect() {
    const name = this.effectNames[this.currentIdx % this.effectNames.length];
    const EngineClass = EFFECTS[name] ? EFFECTS[name].Engine : FireworksEngine;
    this.currentName = name;
    this.inner = new EngineClass({ fps: this.fps });
    this.inner.cols = this.cols;
    this.inner.rows = this.rows;
    this.phaseStart = Date.now();
  }
  update() {
    if (Date.now() - this.phaseStart > this.effectDuration) {
      this.currentIdx = (this.currentIdx + 1) % this.effectNames.length;
      this._switchEffect();
    }
    this.inner.cols = this.cols;
    this.inner.rows = this.rows;
    this.inner.update();
  }
  render() {
    this.inner.cols = this.cols;
    this.inner.rows = this.rows;
    // Draw effect name label in top-right corner
    const label = ` ✦ ${this.currentName.toUpperCase()} ✦ `;
    this.inner.render();
    const lx = Math.max(1, this.cols - label.length - 1);
    process.stdout.write(cursor.moveTo(lx, 1) + rgb(100, 100, 100) + label + cursor.reset);
  }
}

// 💬 Message — custom animated text with particle effects
class MessageEngine extends SparksEngine {
  constructor(opts = {}) {
    super(opts);
    this.text = opts.text || opts.label || 'Hello!';
    this.phase = 'assemble'; // assemble → display → sparkle → hold
    this.phaseStart = Date.now();
    this.particles = [];
    this.revealedChars = 0;
    this.totalChars = this.text.length;
    this.style = opts.style || 'neon'; // neon, glitch, glow
  }
  update() {
    const elapsed = Date.now() - this.phaseStart;
    if (this.phase === 'assemble') {
      this.revealedChars = Math.min(this.totalChars, Math.floor(elapsed / 60));
      if (this.revealedChars >= this.totalChars) {
        this.phase = 'display';
        this.phaseStart = Date.now();
      }
      // Spawn sparkle particles around revealed text
      if (Math.random() < 0.3 && this.revealedChars > 0) {
        const charIdx = Math.floor(Math.random() * this.revealedChars);
        const px = Math.floor((this.cols - this.totalChars) / 2) + charIdx + 1;
        const py = Math.floor(this.rows / 2);
        const p = new Particle(px, py);
        p.vx = (Math.random() - 0.5) * 0.8;
        p.vy = (Math.random() - 0.5) * 0.8 - 0.3;
        p.decay = 0.03 + Math.random() * 0.02;
        p.char = ['✦', '·', '*', '✧'][Math.floor(Math.random() * 4)];
        const [r, g, b] = hsl2rgb(Math.random() * 360, 80, 60);
        p.color = rgb(r, g, b);
        this.particles.push(p);
      }
    } else if (this.phase === 'display') {
      // Ongoing sparkle particles
      if (Math.random() < 0.4) {
        const charIdx = Math.floor(Math.random() * this.totalChars);
        const px = Math.floor((this.cols - this.totalChars) / 2) + charIdx + 1;
        const py = Math.floor(this.rows / 2);
        const p = new Particle(px, py);
        p.vx = (Math.random() - 0.5) * 0.5;
        p.vy = -(Math.random() * 0.5 + 0.1);
        p.decay = 0.02;
        p.char = ['✦', '·', '*'][Math.floor(Math.random() * 3)];
        const [r, g, b] = hsl2rgb((charIdx / this.totalChars) * 360, 80, 65);
        p.color = rgb(r, g, b);
        this.particles.push(p);
      }
    }
    for (const p of this.particles) p.update();
    this.particles = this.particles.filter(p => !p.dead);
  }
  render() {
    const buf = [];
    buf.push(cursor.moveTo(1, 1) + cursor.clearScreen);
    const cy = Math.floor(this.rows / 2);
    const startX = Math.max(1, Math.floor((this.cols - this.totalChars) / 2));

    // Draw text
    const revealed = this.text.slice(0, this.revealedChars);
    for (let i = 0; i < revealed.length; i++) {
      const hue = this.style === 'neon' ? 200 + (i / this.totalChars) * 60
        : this.style === 'glitch' ? (Math.random() < 0.1 ? 0 : 120 + (i / this.totalChars) * 120)
        : 40 + (i / this.totalChars) * 30; // glow
      const [r, g, b] = hsl2rgb(hue, 90, 65);
      buf.push(cursor.moveTo(startX + i, cy) + rgb(r, g, b) + revealed[i] + cursor.reset);
    }

    // Blinking cursor during assembly
    if (this.phase === 'assemble' && Math.floor(Date.now() / 400) % 2 === 0) {
      buf.push(cursor.moveTo(startX + this.revealedChars, cy) + rgb(200, 200, 255) + '▌' + cursor.reset);
    }

    // Draw particles
    for (const p of this.particles) {
      const px = Math.round(p.x);
      const py = Math.round(p.y);
      if (px >= 1 && px <= this.cols && py >= 1 && py <= this.rows) {
        buf.push(cursor.moveTo(px, py) + p.color + p.char + cursor.reset);
      }
    }

    process.stdout.write(buf.join(''));
  }
}

// ─── Registry ────────────────────────────────────────────────────
const EFFECTS = {
  fireworks: { label: '🎆 Fireworks', Engine: FireworksEngine },
  rain: { label: '🌧️ Rain', Engine: RainEngine },
  snow: { label: '❄️ Snow', Engine: SnowEngine },
  matrix: { label: '💻 Matrix', Engine: MatrixEngine },
  starfield: { label: '🌌 Starfield', Engine: StarfieldEngine },
  fire: { label: '🔥 Fire', Engine: FireEngine },
  typewriter: { label: '⌨️ Typewriter', Engine: TypewriterEngine },
  loading: { label: '⏳ Loading', Engine: LoadingEngine },
  celebrate: { label: '🎉 Celebrate', Engine: CelebrateEngine },
  screensaver: { label: '🖥️ Screensaver', Engine: ScreensaverEngine },
  message: { label: '💬 Message', Engine: MessageEngine },
};

// ─── CLI ─────────────────────────────────────────────────────────
function printHelp() {
  const effectsList = Object.entries(EFFECTS).map(([k, v]) => `  ${k.padEnd(12)} ${v.label}`).join('\n');
  console.log(`
sparks — terminal particle effects engine 🎆

USAGE
  sparks <effect> [options]
  sparks --celebrate [--text "MSG"]       Celebration sequence
  sparks --screensaver                    Cycle all effects as screensaver
  sparks --message "Hello World"          Custom text animation
  npx sparks <effect> [options]

EFFECTS
${effectsList}

OPTIONS
  -d, --duration <ms>     Run for a specific duration (default: infinite)
  -f, --fps <number>      Target frame rate (default: 30)
  -t, --text <string>     Custom text for typewriter/message effect
  -i, --intensity <0-1>   Intensity for rain/snow/fire (default: 0.6)
  -w, --wind <-1 to 1>    Wind direction for rain/snow (default: 0.2)
  -s, --speed <number>    Speed multiplier (default: 1)
  -l, --label <string>    Label for loading/celebrate animation
  --style <name>          Style preset (neon, glitch, glow)
  --celebrate             Launch celebration sequence (fireworks + banner)
  --screensaver           Screensaver mode: cycle through all effects
  -m, --message <text>    Custom animated text with sparkle effects
  --effect-duration <ms>  Duration per effect in screensaver mode (default: 15000)
  --list                  List all available effects
  --help                  Show this help message

EXAMPLES
  sparks fireworks                        Launch fireworks display
  sparks rain --intensity 0.8             Heavy rain
  sparks snow --wind -0.5                 Snow blowing left
  sparks matrix --speed 2                 Fast matrix rain
  sparks typewriter --text "Hello!"       Custom typewriter text
  sparks fire --duration 10000            Fire for 10 seconds
  sparks --celebrate --text "v2.0!"       Celebrate with custom text
  sparks --screensaver                    Start screensaver mode
  sparks --message "Deployed!"            Animated message with sparkles
  sparks --message "GLITCH" --style glitch  Glitch-style message

EMBED IN YOUR SCRIPTS
  const { createEffect } = require('sparks');
  const engine = createEffect('celebrate', { text: 'Ship it!' });
  engine.start();

  engine.on('stop', () => {
    console.log('Effect finished!');
  });
`);
}

function printList() {
  console.log('\nAvailable effects:\n');
  for (const [name, { label }] of Object.entries(EFFECTS)) {
    console.log(`  ${name.padEnd(14)} ${label}`);
  }
  console.log();
}

function parseArgs(args) {
  const opts = { _effect: null };
  let i = 0;
  while (i < args.length) {
    const arg = args[i];
    switch (arg) {
      case '-d': case '--duration': opts.duration = parseInt(args[++i], 10); break;
      case '-f': case '--fps': opts.fps = parseInt(args[++i], 10); break;
      case '-t': case '--text': opts.text = args[++i]; break;
      case '-i': case '--intensity': opts.intensity = parseFloat(args[++i]); break;
      case '-w': case '--wind': opts.wind = parseFloat(args[++i]); break;
      case '-s': case '--speed': opts.speed = parseFloat(args[++i]); break;
      case '-l': case '--label': opts.label = args[++i]; break;
      case '--style': opts.style = args[++i]; break;
      case '--celebrate': opts._celebrate = true; break;
      case '--screensaver': opts._screensaver = true; break;
      case '-m': case '--message': opts._message = true; if (args[i + 1] && !args[i + 1].startsWith('-')) { opts.text = args[++i]; } break;
      case '--effect-duration': opts.effectDuration = parseInt(args[++i], 10); break;
      case '--list': opts._list = true; break;
      case '--help': case '-h': opts._help = true; break;
      default:
        if (!arg.startsWith('-')) {
          if (!opts._effect) opts._effect = arg;
          else { console.error(`Unknown argument: ${arg}`); process.exit(1); }
        } else {
          console.error(`Unknown option: ${arg}`); process.exit(1);
        }
    }
    i++;
  }
  return opts;
}

// ─── Public API ──────────────────────────────────────────────────
function createEffect(name, opts = {}) {
  const effect = EFFECTS[name];
  if (!effect) throw new Error(`Unknown effect: "${name}". Available: ${Object.keys(EFFECTS).join(', ')}`);
  return new effect.Engine(opts);
}

// Export for programmatic use
module.exports = { createEffect, EFFECTS, SparksEngine, Particle };

// ─── Main ────────────────────────────────────────────────────────
if (require.main === module) {
  const opts = parseArgs(process.argv.slice(2));

  // Handle shortcut flags
  if (opts._celebrate) opts._effect = 'celebrate';
  if (opts._screensaver) opts._effect = 'screensaver';
  if (opts._message) opts._effect = 'message';

  if (opts._help || (opts._effect === null && !opts._list)) {
    printHelp();
    process.exit(0);
  }
  if (opts._list) {
    printList();
    process.exit(0);
  }
  const effectName = opts._effect.toLowerCase();
  const effect = EFFECTS[effectName];
  if (!effect) {
    console.error(`\n❌ Unknown effect: "${opts._effect}"\n`);
    console.error(`Available effects: ${Object.keys(EFFECTS).join(', ')}\n`);
    console.error('Run sparks --list for details.\n');
    process.exit(1);
  }

  // Remove internal opts
  const engineOpts = { ...opts };
  delete engineOpts._effect;
  delete engineOpts._help;
  delete engineOpts._list;
  delete engineOpts._celebrate;
  delete engineOpts._screensaver;
  delete engineOpts._message;

  const engine = createEffect(effectName, engineOpts);
  engine.start();
  engine.on('stop', () => {
    process.exit(0);
  });
}
