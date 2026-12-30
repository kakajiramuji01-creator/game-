# Installation Log — 7 Systems (1 by 1)

Stack chosen for this empty repo + browser live preview: **Three.js 0.187.0 + TypeScript + Vite 7**.
`three@0.187.0` is pinned because `postprocessing@6.39.6` requires `three < 0.188` while
`three-gpu-pathtracer@0.0.31` requires `three >= 0.187`.

Base tooling (step 0):

```bash
npm install -D vite@^7.3.8 typescript@^5.9.3 @types/node@^22.0.0
```

---

## 1. Realistic 3D Geometry ✅

```bash
npm install three@0.187.0 three-stdlib meshoptimizer
npm install -D @types/three@0.187.0
```

| Package | Version | Role |
|---|---|---|
| `three` | 0.187.0 | Core renderer, BufferGeometry, AnimationMixer |
| `three-stdlib` | 2.36.1 | `TeapotGeometry`, `RoundedBoxGeometry`, `GLTFLoader`, `DRACOLoader`, `MeshoptDecoder` |
| `meshoptimizer` | 1.3.0 | WASM `MeshoptSimplifier` for LOD / mesh optimization |

Module: `src/modules/01-geometry/GeometryModule.ts`

## 2. PBR Materials & Textures ✅

```bash
npm install @pmndrs/assets simplex-noise
```

| Package | Version | Role |
|---|---|---|
| `@pmndrs/assets` | 1.7.0 | CC0 normal maps, textures & EXR HDRIs |
| `simplex-noise` | 4.0.3 | Procedural albedo / roughness / normal map synthesis |

Module: `src/modules/02-pbr/PBRModule.ts` (MeshPhysicalMaterial: clearcoat, iridescence, transmission, IOR)

## 3. Global Illumination & Lighting ✅

```bash
npm install three-gpu-pathtracer
```

| Package | Version | Role |
|---|---|---|
| `three-gpu-pathtracer` | 0.0.31 | `GradientEquirectTexture`, `ShapedAreaLight`, `PhysicalSpotLight`; WebGPU path tracing available under `three-gpu-pathtracer/webgpu` |

Combined with `PMREMGenerator` + `EXRLoader` for image-based global illumination (`studio.exr`),
soft shadow mapping and physically based area lights.

Module: `src/modules/03-gi/LightingModule.ts`

## 4. Ray Tracing & Reflections ✅

```bash
npm install three-mesh-bvh@0.10.1 --save-exact
```

| Package | Version | Role |
|---|---|---|
| `three-mesh-bvh` | 0.10.1 | `MeshBVH`, `acceleratedRaycast`, `computeBoundsTree` — BVH-accelerated ray tracing |

Combined with `Reflector` (real-time planar mirror reflections) and secondary-bounce BVH ray queries.

Module: `src/modules/04-raytracing/RayTracingModule.ts`

## 5. Physics & Character Animation ✅

```bash
npm install @dimforge/rapier3d-compat cannon-es
```

| Package | Version | Role |
|---|---|---|
| `@dimforge/rapier3d-compat` | 0.21.0 | Primary Rust/WASM rigid-body physics |
| `cannon-es` | 0.20.0 | Pure-JS physics fallback solver |

Combined with `THREE.AnimationMixer` + `AnimationClip` idle/walk cycles on an articulated character rig.

Module: `src/modules/05-physics/PhysicsAnimationModule.ts`

## 6. Cinematic Camera & Post Processing ✅

```bash
npm install postprocessing camera-controls
```

| Package | Version | Role |
|---|---|---|
| `postprocessing` | 6.39.6 | HDR `EffectComposer`, Bloom, ACES Filmic ToneMapping, Vignette, SMAA |
| `camera-controls` | 3.1.2 | Damped cinematic camera rig with dolly / orbit / presets |

Module: `src/modules/06-cinematic/CinematicModule.ts`

## 7. Spatial Audio & Final Quality Control ✅

```bash
npm install tone stats.js
npm install -D @types/stats.js vitest@^5.1.2
```

| Package | Version | Role |
|---|---|---|
| `tone` | 15.1.22 | `Panner3D` (HRTF spatial audio) + `Reverb` + `Synth` |
| `stats.js` | 0.17.0 | Live FPS / frame-time profiler |
| `vitest` | 5.1.2 | Automated installation & runtime smoke tests (upgraded from 3.x to clear 3 audit findings) |

Module: `src/modules/07-audio-qc/AudioQCModule.ts`

---

## Verification

| Check | Command | Result |
|---|---|---|
| Typecheck | `npm run typecheck` | ✅ pass |
| Production build | `npm run build` | ✅ pass |
| Installation smoke tests | `npm test` | ✅ 12/12 pass |
| Dependency audit | `npm audit` | ✅ 0 vulnerabilities |
| Live preview | `npm run dev` | ✅ http://localhost:5173 (host allowlist enabled) |
