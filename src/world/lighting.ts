import * as THREE from 'three';
import { LightProbeGenerator } from 'three/examples/jsm/lights/LightProbeGenerator.js';

export type PresetName = 'subah' | 'shaam' | 'sandhya';

interface Preset {
  sunDir: THREE.Vector3;
  sunColor: number;
  sunIntensity: number;
  zenith: number;
  horizon: number;
  ground: number;
  fog: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  bounceColor: number;
  bounceIntensity: number;
  lampIntensity: number;
  exposure: number;
  envIntensity: number;
  sunGlow: number;
}

const PRESETS: Record<PresetName, Preset> = {
  subah: {
    sunDir: new THREE.Vector3(0.45, 0.78, 0.44).normalize(),
    sunColor: 0xfff3dc, sunIntensity: 2.7,
    zenith: 0x3f86d4, horizon: 0xc9dfec, ground: 0xb08e70,
    fog: 0xc9dfec, hemiSky: 0xd2e8ff, hemiGround: 0xa87d5c, hemiIntensity: 0.75,
    bounceColor: 0xdba07e, bounceIntensity: 0.45,
    lampIntensity: 0, exposure: 1.08, envIntensity: 0.6, sunGlow: 0.35,
  },
  shaam: { // golden hour — default
    sunDir: new THREE.Vector3(0.82, 0.34, 0.46).normalize(),
    sunColor: 0xffcf8a, sunIntensity: 3.3,
    zenith: 0x3d6eaa, horizon: 0xf2b985, ground: 0xa86347,
    fog: 0xe3b48a, hemiSky: 0xbcd4f2, hemiGround: 0xb56542, hemiIntensity: 0.62,
    bounceColor: 0xd97c52, bounceIntensity: 0.7,
    lampIntensity: 2.5, exposure: 1.12, envIntensity: 0.65, sunGlow: 1.0,
  },
  sandhya: { // blue hour — battiyan jalTI hain
    sunDir: new THREE.Vector3(0.9, -0.06, 0.42).normalize(),
    sunColor: 0xff9d63, sunIntensity: 0.6,
    zenith: 0x142544, horizon: 0x5a5071, ground: 0x3a2a2a,
    fog: 0x2e344f, hemiSky: 0x4f6b9e, hemiGround: 0x5a392d, hemiIntensity: 0.42,
    bounceColor: 0xa85c44, bounceIntensity: 0.3,
    lampIntensity: 14, exposure: 1.2, envIntensity: 0.4, sunGlow: 1.3,
  },
};

const SKY_VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SKY_FRAG = /* glsl */ `
  varying vec3 vDir;
  uniform vec3 uZenith, uHorizon, uGround, uSunDir, uSunColor;
  uniform float uSunGlow;
  void main() {
    vec3 d = normalize(vDir);
    float h = d.y;
    vec3 col = h > 0.0
      ? mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.55))
      : mix(uHorizon, uGround, pow(clamp(-h, 0.0, 1.0), 0.45));
    float s = max(dot(d, normalize(uSunDir)), 0.0);
    col += uSunColor * (pow(s, 1200.0) * 4.0 + pow(s, 18.0) * 0.4 * uSunGlow);
    gl_FragColor = vec4(col, 1.0);
  }
`;

export interface LightingRig {
  preset: PresetName;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  lamps: THREE.PointLight[];
  applyPreset(name: PresetName): void;
  cyclePreset(): PresetName;
  followPlayer(x: number, z: number): void;
}

export function setupLighting(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  lamps: THREE.PointLight[],
): LightingRig {
  // ---- Aasman (gradient sky + suraj) ----
  const uniforms = {
    uZenith: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uGround: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3() },
    uSunColor: { value: new THREE.Color() },
    uSunGlow: { value: 1 },
  };
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(220, 32, 20), skyMat);
  scene.add(sky);

  // Environment scene for IBL + SH probes: upar aasman, neeche garm sandstone bounce
  const envScene = new THREE.Scene();
  const envSky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), skyMat);
  envScene.add(envSky);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const cubeRT = new THREE.WebGLCubeRenderTarget(64, { type: THREE.HalfFloatType });
  const cubeCam = new THREE.CubeCamera(0.1, 100, cubeRT);

  let probe: THREE.LightProbe | null = null;
  let envRT: THREE.WebGLRenderTarget | null = null;
  let bakeId = 0;

  function bakeGI() {
    const id = ++bakeId;
    const tm = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    cubeCam.update(renderer, envScene);
    renderer.toneMapping = tm;
    LightProbeGenerator.fromCubeRenderTarget(renderer, cubeRT).then((p) => {
      // QC: tez preset switching mein purana async probe kabhi na lage
      if (id !== bakeId) { p.dispose(); return; }
      if (probe) { scene.remove(probe); probe.dispose(); }
      p.intensity = 0.85;
      scene.add(p);
      probe = p;
    });

    const next = pmrem.fromScene(envScene, 0.04);
    if (envRT) envRT.dispose();
    envRT = next;
    scene.environment = next.texture;
  }

  // ---- Direct + indirect lighting ----
  const sun = new THREE.DirectionalLight(0xffcf8a, 3.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 120;
  sun.shadow.camera.left = -26;
  sun.shadow.camera.right = 26;
  sun.shadow.camera.top = 26;
  sun.shadow.camera.bottom = -26;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 2.5;
  scene.add(sun);
  scene.add(sun.target);

  // Sky/ground bounce (hemisphere) + wall bounce fill (no shadow) + cool sky fill
  const hemi = new THREE.HemisphereLight(0xbcd4f2, 0xb56542, 0.62);
  scene.add(hemi);

  const wallBounce = new THREE.DirectionalLight(0xd97c52, 0.7);
  wallBounce.position.set(-30, 9, -25);
  scene.add(wallBounce);

  const skyFill = new THREE.DirectionalLight(0xa8c8f0, 0.35);
  skyFill.position.set(-10, 40, 25);
  scene.add(skyFill);

  let current: PresetName = 'shaam';

  function applyPreset(name: PresetName) {
    current = name;
    const p = PRESETS[name];
    uniforms.uZenith.value.setHex(p.zenith);
    uniforms.uHorizon.value.setHex(p.horizon);
    uniforms.uGround.value.setHex(p.ground);
    uniforms.uSunDir.value.copy(p.sunDir);
    uniforms.uSunColor.value.setHex(p.sunColor);
    uniforms.uSunGlow.value = p.sunGlow;

    sun.color.setHex(p.sunColor);
    sun.intensity = p.sunIntensity;
    hemi.color.setHex(p.hemiSky);
    hemi.groundColor.setHex(p.hemiGround);
    hemi.intensity = p.hemiIntensity;
    wallBounce.color.setHex(p.bounceColor);
    wallBounce.intensity = p.bounceIntensity;
    skyFill.intensity = name === 'sandhya' ? 0.18 : 0.35;

    const lampLevel = Math.min(1, p.lampIntensity / 14);
    for (const l of lamps) {
      l.intensity = p.lampIntensity;
      const glow = l.userData.glow as THREE.Sprite | undefined;
      if (glow) (glow.material as THREE.SpriteMaterial).opacity = 0.12 + lampLevel * 0.75;
    }
    if (scene.fog instanceof THREE.Fog) scene.fog.color.setHex(p.fog);
    renderer.toneMappingExposure = p.exposure;
    scene.environmentIntensity = p.envIntensity;

    bakeGI();
  }

  applyPreset(current);

  return {
    get preset() { return current; },
    sun, hemi, lamps,
    applyPreset,
    cyclePreset() {
      const order: PresetName[] = ['subah', 'shaam', 'sandhya'];
      const next = order[(order.indexOf(current) + 1) % order.length];
      applyPreset(next);
      return next;
    },
    followPlayer(x: number, z: number) {
      // Shadow camera khiladi ke aas-paas rakhein taaki gali bhar mein tez shadows rahein
      sun.target.position.set(x, 0, z);
      const d = PRESETS[current].sunDir;
      sun.position.set(x + d.x * 55, d.y * 55, z + d.z * 55);
      sun.target.updateMatrixWorld();
    },
  };
}
