# 🏠 हवेली गली — Haveli Gali

Rajasthani haveliyon se bhari ek 3D gali — **Three.js** + **Rapier** se bana interactive game.

## Chalane ke liye

```bash
npm install
npm run dev
```

Browser mein `http://localhost:5173` kholein, phir screen par **click** karein (mouse lock + audio start).

## Controls

| Key | Kaam |
|---|---|
| `WASD` / Arrow keys | Chalna |
| `Shift` | Daudna |
| `Space` | Koodna |
| `Mouse` | Camera ghoomana |
| `T` | Waqt badalna: सुबह / सुनहरी शाम / संध्या |
| `C` | सिनेमैटिक मोड (letterbox + wide FOV) |
| `M` | आवाज़ चालू / बंद |

## Features

1. **Realistic 3D Geometry** — arches, jharokhe, chabutre, chhat ki jaaliyan, chowk ka ped aur kund
2. **PBR Materials & Textures** — canvas par bane procedural sandstone, lakdi, cobblestone, bump/roughness maps, clearcoat paint aur reflective glass
3. **Global Illumination & Lighting** — gradient sky shader, PMREM IBL + SH LightProbe (diffuse GI), warm wall bounce, baked contact AO, time-of-day presets
4. **Ray Tracing & Reflections** — rain-slicked gali par planar reflections (ripple + Fresnel + puddle mask), water kund, dynamic local cubemap IBL
5. **Physics & Character Animation** — Rapier `KinematicCharacterController` (autostep, snap-to-ground, wall slide, coyote time), procedural walk/run/jump rig, footstep dust
6. **Cinematic Camera & Post Processing** — HDR `EffectComposer`, UnrealBloom, split-toning/grading, vignette, grain, aberration, collision-aware camera, dynamic FOV
7. **Spatial Audio & QC** — Web Audio HRTF panners, procedural hawa/paani/batti/kadam/chirp/bell sounds, strict TypeScript + production build verified
