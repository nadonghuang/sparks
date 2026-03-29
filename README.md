<p align="center">
  <img src="https://img.shields.io/badge/version-1.0.0-blue?style=flat-square" alt="Version">
  <img src="https://img.shields.io/badge/node-%3E%3D14.0.0-green?style=flat-square" alt="Node">
  <img src="https://img.shields.io/badge/dependencies-0-brightgreen?style=flat-square" alt="Zero Dependencies">
  <img src="https://img.shields.io/badge/license-MIT-yellow?style=flat-square" alt="License">
  <img src="https://img.shields.io/badge/effects-8-orange?style=flat-square" alt="8 Effects">
  <br>
  <strong>🎆 sparks</strong> — Terminal Particle Effects Engine
</p>

<p align="center">
  Beautiful particle effects in your terminal. Zero dependencies. Pure Node.js.
</p>

---

## ✨ Features

| Effect | Command | Description |
|--------|---------|-------------|
| 🎆 Fireworks | `sparks fireworks` | Colorful rockets that explode into particle showers |
| 🌧️ Rain | `sparks rain` | Realistic rain drops with wind and splash effects |
| ❄️ Snow | `sparks snow` | Gentle snowfall with drifting flakes |
| 💻 Matrix | `sparks matrix` | The classic Matrix digital rain |
| 🌌 Starfield | `sparks starfield` | Warp-speed starfield (like screensavers of old) |
| 🔥 Fire | `sparks fire` | Real-time fire simulation with heat propagation |
| ⌨️ Typewriter | `sparks typewriter` | Typing text animation with blinking cursor |
| ⏳ Loading | `sparks loading` | Animated progress bar with spinner |

### General Features

- 🚀 **Zero dependencies** — pure Node.js, no npm packages needed
- 🎨 **Full RGB color support** — 16 million colors via ANSI true color
- ⚡ **Configurable** — speed, intensity, duration, wind, custom text
- 🔌 **Embeddable** — use as a module in any Node.js script
- 🧹 **Clean exit** — restores cursor on Ctrl+C
- 📦 **Lightweight** — single file, ~400 lines

---

## 📦 Installation

### npm (global)
```bash
npm install -g sparks
```

### npx (no install)
```bash
npx sparks fireworks
```

### Clone
```bash
git clone https://github.com/nanoclf/sparks.git
cd sparks
npm link
```

---

## 🚀 Usage

### Basic
```bash
# Launch a fireworks display
sparks fireworks

# Watch the rain fall
sparks rain

# Matrix digital rain
sparks matrix

# Snowy terminal
sparks snow

# Warp speed!
sparks starfield

# Real-time fire
sparks fire

# Typewriter animation
sparks typewriter

# Loading bar
sparks loading
```

### With Options
```bash
# Heavy rain with strong wind
sparks rain --intensity 0.9 --wind 0.8

# Snow blowing left, faster
sparks snow --wind -0.6 --speed 2

# Fast matrix rain
sparks matrix --speed 3

# Fire for 10 seconds only
sparks fire --duration 10000

# Custom typewriter text
sparks typewriter --text "Hello World! 🌍" --fps 60

# Loading with custom label
sparks loading --label "Deploying..." --fps 40
```

### Embed in Your Scripts
```js
const { createEffect } = require('sparks');

// Celebrate after a successful build!
const celebration = createEffect('fireworks', { duration: 5000 });
celebration.on('stop', () => {
  console.log('🎉 Build successful!');
});
celebration.start();

// Show a loading animation while working
const loader = createEffect('loading', { label: 'Compiling...' });
loader.start();

// Stop it when done
setTimeout(() => {
  loader.stop();
  console.log('Done!');
}, 3000);
```

### All Options
```bash
sparks <effect> [options]

Options:
  -d, --duration <ms>   Run for a specific duration (default: infinite)
  -f, --fps <number>    Target frame rate (default: 30)
  -t, --text <string>   Custom text for typewriter effect
  -i, --intensity <0-1> Intensity for rain/snow/fire (default: 0.6)
  -w, --wind <-1 to 1>  Wind direction for rain/snow (default: 0.2)
  -s, --speed <number>  Speed multiplier (default: 1)
  -l, --label <string>  Label for loading animation
  --style <name>        Style preset (dots, minimal, etc.)
  --list                List all available effects
  --help                Show help
```

---

## 🎨 ASCII Demo

```
    .  *  .    ✦       *    .      🎆
  *    .    *     ✦    .   *   ✦
    ✦      *   .    ✦      *
  .    ✦    .   *    ✦   .    *

  ╷ ╷ ╷ │ ╷ ╷ ╷ │ ╷ ╷ ╷    🌧️
  │ │ │ │ │ │ │ │ │ │ │
  ╵ ╵ ╵ │ ╵ · ╵ │ ╵ ╵ ╵

    ❄  ✻     ·       ❄        ❄️
  ·       ❄     ✻    ·   ❄
      ✻    ·   ❄        ·  ✻

  ア  イ  ウ  エ  オ  カ  キ  ク   💻
  |  |  |  |  |  |  |  |  |
  ケ  コ  サ  シ  ス  セ  ソ  タ

        ·  *    ✦             .      🌌
    *       ·        ✦    *
  ✦    .       *         ·

  ░░░░████████████████████░░░░   🔥
  ░██████████████████████████░
  ██████████████████████████
  ████████████████████████████
```

---

## 📁 Project Structure

```
sparks/
├── bin/
│   └── sparks.js        # Main engine & CLI (single file!)
├── src/                  # (reserved for future modular effects)
├── package.json          # npm package config
├── LICENSE               # MIT License
└── README.md             # You are here ✨
```

---

## 🔧 How It Works

`sparks` uses **ANSI escape codes** to create real-time animations in your terminal:

- **Cursor control** — move cursor to any position, hide/show cursor
- **True color (24-bit)** — 16 million colors via `\x1b[38;2;R;G;Bm`
- **Screen clearing** — efficient full-screen redraw at target FPS
- **Signal handling** — graceful cleanup on SIGINT (Ctrl+C)

Each effect extends the `SparksEngine` base class:

```
SparksEngine
├── FireworksEngine    # Rocket launch → explosion → gravity
├── RainEngine         # Drop physics + splash particles
├── SnowEngine         # Flake drift + sinusoidal movement
├── MatrixEngine       # Column streams with character sets
├── StarfieldEngine    # 3D projection (z-depth)
├── FireEngine         # Heat diffusion simulation
├── TypewriterEngine   # Character-by-character reveal
└── LoadingEngine      # Progress bar + braille spinner
```

---

## 🤝 Contributing

1. Fork the repo
2. Create a new effect by extending `SparksEngine`
3. Add it to the `EFFECTS` registry
4. Open a PR!

---

## 📄 License

MIT © 2026 [sparks contributors](https://github.com/nanoclf/sparks/graphs/contributors)

---

<p align="center">
  Made with ⚡ by <a href="https://github.com/nanoclf">nanoclf</a>
</p>
