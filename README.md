# VECTOR BREACH

A sleek **dark neon vector roguelike arena survival** game built from scratch with **HTML5 Canvas** and **Web Audio API** synthesis — zero dependencies, zero build step, instant play in any modern browser.

## Play

- **Double-click** [index.html](file:///d:/testing_anti/index.html) directly in your browser, **or**
- Serve locally from `d:\testing_anti`:
  ```powershell
  python -m http.server 8000
  ```
  then visit `http://localhost:8000`.

## Controls

### Desktop
| Key | Action |
| --- | --- |
| `WASD` / Arrow Keys | Move interceptor |
| Mouse + Left Click | Aim & fire |
| `F` | Toggle auto-fire (HUD pills are also clickable) |
| `Space` / `Shift` | Phase Dash (invulnerability) |
| `E` / Right Click | EMP Shockwave (clears bullets & blasts enemies) |
| `1` / `2` / `3` or Click | Pick Level-Up Augment |
| `P` / `Esc` | Pause |
| `M` / `N` | Toggle SFX / Synthwave music |
| `F11` | Fullscreen |
| `R` | Quick restart |

### Mobile / Touch
- **Left half of screen** — Floating virtual joystick to move
- **Smart auto-aim & auto-fire** — Enabled automatically (drag on the right side of the arena to manually aim)
- **`DASH`** — Phase Dash button with radial cooldown ring
- **`EMP`** — EMP Blast button (pulses gold when 100% charged)
- **Top-right pills** — `AUTO`, `SFX`, `BGM`, and Pause (`II`)

## Features

- **Reactive neon spring-mass grid** with additive radial glow sprites, chromatic shockwaves, afterimages, lightning arcs, hitstop, and isolated screen shake (HUD stays steady).
- **Polyphonic Web Audio synth engine**: 116 BPM dynamic synthwave soundtrack (shifts darker/faster during boss waves) plus procedural SFX with stereo delay chimes.
- **6 enemy archetypes + multi-phase bosses** (`ARCHON-01`, `PRISM-02`, `OBELISK-03`, `NEBULA-04`, `AEON-05`) every 3rd wave.
- **17 synergistic roguelike upgrades** across Common, Rare, and Epic rarities (Split Shot, Plasma Orbitals, Chain Arc, Blast Rounds, Ricochet Matrix, Micro-Guidance, Aegis Ring, Phase Lance, Rear Counter, Nova Reactor, and more).
- **Persistent high score** via `localStorage`.

## Structure

- [index.html](file:///d:/testing_anti/index.html) — Game shell
- [css/style.css](file:///d:/testing_anti/css/style.css) — Full-viewport responsive framing
- [js/config.js](file:///d:/testing_anti/js/config.js) — Palette, arena geometry, drawing helpers
- [js/audio.js](file:///d:/testing_anti/js/audio.js) — Web Audio synthesizer & synthwave sequencer
- [js/vfx.js](file:///d:/testing_anti/js/vfx.js) — Additive glow cache, reactive grid, particles, shockwaves, arcs
- [js/upgrades.js](file:///d:/testing_anti/js/upgrades.js) — Upgrade pool, rarity rolling, custom vector icons
- [js/entities.js](file:///d:/testing_anti/js/entities.js) — Player, bullets, enemies, boss AI, XP/health pickups
- [js/ui.js](file:///d:/testing_anti/js/ui.js) — HUD, reticle, title, upgrade draft cards, pause & game over overlays
- [js/engine.js](file:///d:/testing_anti/js/engine.js) — State machine, wave director, collisions, main loop
