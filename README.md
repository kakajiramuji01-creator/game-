# game- · Bikaner Streets

An NFS-flavoured arcade street racer set on a **real Bikaner old-city circuit**: Station Road →
Bikaner Junction → Jaipur Road → Junagarh Fort (Suraj Pol) → Sadul Singh Circle → Museum Road →
Shiv Bari → Bhandasar → Rampuria Havelis → Kote Gate → back to Station Road.

Built with **Three.js + TypeScript + Vite**, split into proper game systems (world, car, race, UI, audio, settings).
The 3D bird game and the 7-system graphics demo still ship in the same build.

## Play

```bash
npm install
npm run dev
```

| URL | Game |
|---|---|
| `/` | 🏎️ **Bikaner Streets** racer (default) |
| `/?game=bird` | 🐦 Bird 3D (Flappy-style) |
| `/?demo=1` | ⚙️ 7-system engine showcase |

### Modes

| Mode | Laps | Notes |
|---|---|---|
| **Quick Race** | 2 | Full traffic, lap timing and records |
| **Time Trial** | 3 | Empty streets, chase the record board |
| **Free Roam** | ∞ | No timer — cruise the old city |

### Controls

| Key | Action |
|---|---|
| `W` / `↑` | Throttle |
| `S` / `↓` | Brake / reverse |
| `A` `D` / `←` `→` | Steer |
| `Shift` | Handbrake drift |
| `Space` | NOS boost |
| `C` | Camera (chase ↔ hood) |
| `R` | Restart race |
| `Esc` / `P` | Pause menu |

Touch devices get on-screen steer / brake / NOS / gas pads.

## The circuit

The route is built from the **actual lat/lon of Bikaner's landmarks**, projected into a metre-scale
world at 0.4× real distance (so a lap is ~2.4 km instead of ~6 km) and joined with a centripetal
Catmull-Rom curve. Every sector is named after the street or monument it leads to, and the HUD shows
the name of the sector you are in.

- **Junagarh Fort** — red sandstone walls, 8 bastions with domes, palaces and the Suraj Pol gate.
- **Kote Gate** — the triple gateway the road threads through.
- **Bikaner Junction** — station building, platform canopy, tracks and a waiting train.
- **Sadul Singh Circle** — a real roundabout island (solid obstacle: pick a side).
- **Shiv Bari Temple**, **Bhandasar Jain Temple**, **Ganga Golden Jubilee Museum**, **Rampuria Havelis**,
  **Bhujia Bazaar** stalls, plus signboards with the real place names.
- Road widths vary by district (8.6 m half-width on Station Road, 4.6 m at Kote Gate, 13 m at the
  roundabout), left-hand traffic, cow obstacles, auto-rickshaws, trucks, buses and camel carts.

## Systems

| Path | Responsibility |
|---|---|
| `src/app/GameApp.ts` | Orchestrator: renderer, scene, camera, state machine, countdown, results |
| `src/app/Settings.ts` | Persisted quality / sound / camera / minimap presets |
| `src/app/Input.ts` | Keyboard + touch → actions, one-shot key events |
| `src/app/AudioSystem.ts` | Tone.js engine (RPM), tyre screech, wind, NOS, UI blips |
| `src/world/track.ts` | Real route nodes, landmark coordinates, arc sampling, widths, sectors |
| `src/world/city.ts` | Roads, kerbs, city blocks, props, landmarks, signboards, obstacles |
| `src/world/build.ts` | Geometry batching helpers + canvas sign textures |
| `src/car/CarPhysics.ts` | Grip/slip arcade physics, drift, NOS, wall + obstacle collision |
| `src/car/CarModel.ts` | PBR sports car, steering wheels, brake lights, NOS flame |
| `src/car/Traffic.ts` | Left-hand traffic, oncoming vehicles, camel carts |
| `src/race/RaceSystem.ts` | Laps, sector splits, pause-safe clocks, records (pure logic) |
| `src/ui/Hud.ts` | Speedometer, gear, NOS, sector, lap timing, minimap, toasts |
| `src/ui/Menus.ts` | Main menu, settings, pause, results |

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Dev server on port 5173 |
| `npm run build` | Typecheck + production build |
| `npm test` | Track, physics, race, world and installation tests (25) |
| `npm run typecheck` | TypeScript only |
| `npm audit` | Dependency vulnerability check |

See [INSTALLATION.md](INSTALLATION.md) for the 1-by-1 install log of all 7 graphics/audio/physics systems.
