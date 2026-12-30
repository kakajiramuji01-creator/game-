# game- · Bikaner Streets

An NFS-flavoured arcade street racer set in a procedurally built **Bikaner old city** — sandstone
havelis, jharokha balconies, gateway arches, street lamps, camels in the dust and the Junagarh-style
fort on the horizon at sunset. Built with **Three.js + TypeScript + Vite**.

Bonus: a 3D bird game and the 7-system graphics engine showcase live in the same build.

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

### Bikaner Streets controls

| Key | Action |
|---|---|
| `W` / `↑` | Throttle |
| `S` / `↓` | Brake / reverse |
| `A` `D` / `←` `→` | Steer |
| `Shift` | Handbrake drift |
| `Space` | NOS boost |
| `R` | Restart race |
| `Enter` | Start race |

Touch devices get on-screen gas / brake / steer / NOS pads.

**Race:** 3 laps of the 627 m old-city circuit. Lap time, best lap (saved in `localStorage`) and a live
minimap are on the HUD; dodge the rickshaws, trucks and oncoming buses.

## What's inside

- `src/car/track.ts` — closed Catmull-Rom circuit, arc-length sampling, fast lateral projection.
- `src/car/scenery.ts` — procedural havelis, arches, lamps, trees, camels, dunes, fort and sky; every
  static prop is merged per material (≈72k tris in ~15 merged meshes, plus dunes and the fort).
- `src/car/CarController.ts` — arcade grip/slip physics, drift, NOS, soft wall constraint.
- `src/car/CarModel.ts` — PBR sports car with steerable/spinning wheels, brake lights, NOS flame, headlights.
- `src/car/Traffic.ts` — auto-rickshaws, vans, trucks and buses cruising (and oncoming) around the loop.
- `src/car/CarAudio.ts` — Tone.js engine that follows RPM, tyre screech, wind and NOS whoosh.
- `src/car/CarGame.ts` — renderer, chase camera, sun shadows, post-processing (bloom/ACES/vignette), race logic.
- `src/car/hud.ts` — speedo gauge, NOS bar, lap timing, minimap, results card.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Dev server on port 5173 |
| `npm run build` | Typecheck + production build |
| `npm test` | Physics, track, scenery and installation tests (17) |
| `npm run typecheck` | TypeScript only |
| `npm audit` | Dependency vulnerability check |

See [INSTALLATION.md](INSTALLATION.md) for the 1-by-1 install log of all 7 graphics/audio/physics systems.
