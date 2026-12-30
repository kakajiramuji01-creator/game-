import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { Player } from './player';
import type { PresetName } from './world/lighting';

// ---------------------------------------------------------------------------
// Color grading + vignette + grain + aberration + letterbox (linear HDR space)
// ---------------------------------------------------------------------------

const GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uVignette: { value: 0.28 },
    uGrain: { value: 0.012 },
    uAberration: { value: 0.004 },
    uSaturation: { value: 1.08 },
    uContrast: { value: 1.05 },
    uShadowTint: { value: new THREE.Vector3(0.95, 0.97, 1.04) },
    uHighlightTint: { value: new THREE.Vector3(1.06, 0.99, 0.92) },
    uLetterbox: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uGrain, uAberration;
    uniform float uSaturation, uContrast, uLetterbox;
    uniform vec3 uShadowTint, uHighlightTint;
    varying vec2 vUv;

    void main() {
      vec2 d = vUv - 0.5;
      vec2 off = d * uAberration * dot(d, d);
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + off).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - off).b;

      // Split toning: thande shadows, garm highlights
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col *= mix(uShadowTint, uHighlightTint, smoothstep(0.2, 1.3, lum));

      col = (col - 0.45) * uContrast + 0.45;
      col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, uSaturation);

      // Vignette
      col *= 1.0 - smoothstep(0.25, 0.92, length(d) * 1.32) * uVignette;

      // Film grain
      float n = fract(sin(dot(vUv * 850.0 + fract(uTime) * 37.0, vec2(12.9898, 78.233))) * 43758.5453);
      col += (n - 0.5) * uGrain;

      // Cinema bars
      float bar = uLetterbox * 0.105;
      if (vUv.y < bar || vUv.y > 1.0 - bar) col = vec3(0.0);

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

const GRADE: Record<PresetName, {
  bloom: number; threshold: number; shadow: [number, number, number];
  highlight: [number, number, number]; saturation: number;
}> = {
  subah: { bloom: 0.22, threshold: 1.0, shadow: [0.95, 0.98, 1.04], highlight: [1.04, 1.0, 0.95], saturation: 1.05 },
  shaam: { bloom: 0.46, threshold: 0.88, shadow: [0.93, 0.96, 1.06], highlight: [1.1, 0.98, 0.88], saturation: 1.12 },
  sandhya: { bloom: 0.9, threshold: 0.7, shadow: [0.86, 0.93, 1.14], highlight: [1.14, 0.95, 0.8], saturation: 1.08 },
};

export interface PostFX {
  composer: EffectComposer;
  applyPreset(name: PresetName): void;
  setSize(w: number, h: number): void;
  render(dt: number, cinematicBlend: number): void;
}

export function createPostFX(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
): PostFX {
  const rt = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
    type: THREE.HalfFloatType,
    samples: 4,
  });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));

  const bloom = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight), 0.46, 0.55, 0.88,
  );
  composer.addPass(bloom);

  const grade = new ShaderPass(GRADE_SHADER);
  composer.addPass(grade);
  composer.addPass(new OutputPass());
  composer.setSize(window.innerWidth, window.innerHeight);

  function applyPreset(name: PresetName) {
    const g = GRADE[name];
    bloom.strength = g.bloom;
    bloom.threshold = g.threshold;
    grade.uniforms.uShadowTint.value.set(...g.shadow);
    grade.uniforms.uHighlightTint.value.set(...g.highlight);
    grade.uniforms.uSaturation.value = g.saturation;
  }
  applyPreset('shaam');

  return {
    composer,
    applyPreset,
    setSize(w, h) {
      composer.setSize(w, h);
    },
    render(dt, cinematicBlend) {
      grade.uniforms.uTime.value += dt;
      grade.uniforms.uLetterbox.value = cinematicBlend;
      grade.uniforms.uVignette.value = 0.28 + cinematicBlend * 0.18;
      grade.uniforms.uAberration.value = 0.004 + cinematicBlend * 0.003;
      grade.uniforms.uGrain.value = 0.012 + cinematicBlend * 0.008;
      composer.render(dt);
    },
  };
}

// ---------------------------------------------------------------------------
// Cinematic follow camera (collision-aware boom + FOV + shake + lead)
// ---------------------------------------------------------------------------

export class CameraDirector {
  camera: THREE.PerspectiveCamera;
  cinematic = false;
  blend = 0;
  private pos = new THREE.Vector3(0, 4, 31);
  private target = new THREE.Vector3(0, 1.2, 24);
  private shake = 0;
  private fov = 60;
  private world: RAPIER.World;
  private rayOrigin = new THREE.Vector3();
  private rayDir = new THREE.Vector3();
  private desired = new THREE.Vector3();
  private ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 });

  constructor(camera: THREE.PerspectiveCamera, world: RAPIER.World) {
    this.camera = camera;
    this.world = world;
  }

  toggle() {
    this.cinematic = !this.cinematic;
    return this.cinematic;
  }

  impact(strength = 0.25) {
    this.shake = Math.min(0.6, this.shake + strength);
  }

  update(dt: number, player: Player, yaw: number, pitch: number) {
    this.blend += ((this.cinematic ? 1 : 0) - this.blend) * (1 - Math.exp(-4 * dt));
    const p = player.position;
    const speed = player.speed;
    const running = player.isRunning;

    // Motion lead + halka shoulder offset
    const lead = Math.min(speed / 8, 1) * 0.9;
    const fwdX = -Math.sin(yaw), fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
    const shoulder = 0.45 * (1 - this.blend * 0.4);

    this.target.set(
      p.x + fwdX * lead + rightX * shoulder,
      p.y + 1.15,
      p.z + fwdZ * lead + rightZ * shoulder,
    );

    const dist = 6.8 + this.blend * 1.3 + Math.min(speed / 8, 1) * 0.5;
    this.rayOrigin.set(p.x, p.y + 0.65, p.z);
    this.rayDir.set(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch) + 0.12,
      Math.cos(yaw) * Math.cos(pitch),
    ).normalize();

    // Wall clipping se bachne ke liye raycast
    let safeDist = dist;
    this.ray.origin = this.rayOrigin;
    this.ray.dir = this.rayDir;
    const hit = this.world.castRay(this.ray, dist, true, undefined, undefined, player.collider);
    if (hit) safeDist = Math.max(1.6, hit.timeOfImpact - 0.35);

    this.desired.set(
      this.rayOrigin.x + this.rayDir.x * safeDist,
      this.rayOrigin.y + this.rayDir.y * safeDist,
      this.rayOrigin.z + this.rayDir.z * safeDist,
    );
    this.pos.lerp(this.desired, 1 - Math.exp(-10 * dt));

    // Dynamic FOV — daudne aur cinema mode par wider
    const targetFov = 60 + (running ? 6.5 : 0) + this.blend * 5;
    this.fov += (targetFov - this.fov) * (1 - Math.exp(-5 * dt));
    if (Math.abs(this.camera.fov - this.fov) > 0.01) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }

    // Camera shake (landing + running micro-bob)
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const bob = running && player.grounded ? Math.sin(player.strideDistance * 1.8) * 0.035 : 0;
    const amp = this.shake * 0.22;
    this.camera.position.set(
      this.pos.x + (Math.random() - 0.5) * amp,
      this.pos.y + bob + (Math.random() - 0.5) * amp,
      this.pos.z + (Math.random() - 0.5) * amp,
    );
    this.camera.lookAt(this.target);
  }
}
