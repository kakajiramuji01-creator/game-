import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';
import { MeshoptSimplifier } from 'meshoptimizer';
import { acceleratedRaycast, computeBoundsTree, MeshBVH } from 'three-mesh-bvh';
import { GLTFLoader, RoundedBoxGeometry, TeapotGeometry } from 'three-stdlib';
import * as RAPIER from '@dimforge/rapier3d-compat';
import * as CANNON from 'cannon-es';
import { BloomEffect, EffectComposer, ToneMappingEffect } from 'postprocessing';
import CameraControls from 'camera-controls';
import { GradientEquirectTexture, ShapedAreaLight } from 'three-gpu-pathtracer';

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

const expected = [
  ['01 Realistic 3D Geometry', ['three', 'three-stdlib', 'meshoptimizer']],
  ['02 PBR Materials & Textures', ['@pmndrs/assets', 'simplex-noise']],
  ['03 Global Illumination & Lighting', ['three-gpu-pathtracer']],
  ['04 Ray Tracing & Reflections', ['three-mesh-bvh']],
  ['05 Physics & Character Animation', ['@dimforge/rapier3d-compat', 'cannon-es']],
  ['06 Cinematic Camera & Post Processing', ['postprocessing', 'camera-controls']],
  ['07 Spatial Audio & Final QC', ['tone', 'stats.js', 'vitest']],
] as const;

describe('1-by-1 installation of all 7 systems', () => {
  for (const [system, packages] of expected) {
    it(`${system} packages are declared and resolvable`, () => {
      for (const name of packages) {
        expect(pkg.dependencies[name] ?? pkg.devDependencies[name], `missing ${name}`).toBeTruthy();
      }
    });
  }
});

describe('Installed library runtime smoke checks', () => {
  it('three + three-stdlib generate high-detail geometry', () => {
    const teapot = new TeapotGeometry(0.8, 5, true, true, true, true, 1);
    const plinth = new RoundedBoxGeometry(2, 0.4, 2, 3, 0.08);
    expect(teapot.attributes.position.count).toBeGreaterThan(100);
    expect(plinth.attributes.position.count).toBeGreaterThan(0);
    expect(new GLTFLoader()).toBeInstanceOf(GLTFLoader);
  });

  it('simplex-noise and meshoptimizer are functional', async () => {
    expect(typeof createNoise2D()).toBe('function');
    expect(typeof MeshoptSimplifier.simplify).toBe('function');
    await MeshoptSimplifier.ready;
    expect(MeshoptSimplifier.supported).toBe(true);
  });

  it('three-gpu-pathtracer and three-mesh-bvh exports exist', () => {
    expect(typeof computeBoundsTree).toBe('function');
    expect(typeof acceleratedRaycast).toBe('function');
    expect(typeof MeshBVH).toBe('function');
    expect(new GradientEquirectTexture(16)).toBeInstanceOf(THREE.DataTexture);
    expect(new ShapedAreaLight(0xffffff, 5, 2, 2)).toBeInstanceOf(THREE.RectAreaLight);
  });

  it('rapier and cannon-es physics engines load', async () => {
    await RAPIER.init();
    const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    expect(world.timestep).toBeGreaterThan(0);
    expect(new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0) })).toBeInstanceOf(CANNON.World);
  });

  it('postprocessing and camera-controls exports exist', () => {
    expect(typeof EffectComposer).toBe('function');
    expect(typeof BloomEffect).toBe('function');
    expect(typeof ToneMappingEffect).toBe('function');
    expect(typeof CameraControls).toBe('function');
  });
});
