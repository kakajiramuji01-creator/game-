import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { streetAlbedoTexture } from './textures';

// ---------------------------------------------------------------------------
// 1. Planar (ray-traced plane) reflections on rain-slicked gali stone
// ---------------------------------------------------------------------------

const WET_SHADER = {
  name: 'WetStreetReflector',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    tStone: { value: null },
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.8, 0.4, 0.4) },
    uSunColor: { value: new THREE.Color(0xffcf8a) },
    uWetness: { value: 0.85 },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vReflectUv;
    varying vec2 vUv;
    varying vec3 vWorldPos;
    void main() {
      vUv = uv;
      vReflectUv = textureMatrix * vec4(position, 1.0);
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform sampler2D tStone;
    uniform float uTime;
    uniform vec3 uSunDir;
    uniform vec3 uSunColor;
    uniform float uWetness;
    varying vec4 vReflectUv;
    varying vec2 vUv;
    varying vec3 vWorldPos;

    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                 mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }

    void main() {
      vec3 stone = texture2D(tStone, vUv * vec2(2.0, 14.0)).rgb;

      // Puddle mask — gali ke beech mein zyada geela, kinaron par patthar sookha
      float n = noise(vWorldPos.xz * 0.55) * 0.7 + noise(vWorldPos.xz * 1.45) * 0.3;
      float puddle = smoothstep(0.32, 0.7, n);
      float center = 1.0 - smoothstep(2.8, 7.2, abs(vWorldPos.x));
      float wet = uWetness * puddle * (0.45 + 0.55 * center);

      // Halki rain ripples — reflection UV ko perturb karte hain
      vec2 ripple = vec2(
        sin(vWorldPos.z * 4.5 + uTime * 1.3),
        cos(vWorldPos.x * 5.2 - uTime * 1.0)
      ) * 0.0032 * wet;
      ripple += (vec2(noise(vWorldPos.xz * 3.2 + uTime * 0.3),
                      noise(vWorldPos.xz * 3.2 - uTime * 0.25)) - 0.5) * 0.0022 * wet;

      vec2 ruv = vReflectUv.xy / max(vReflectUv.w, 0.001) + ripple;
      vec3 sharp = texture2D(tDiffuse, ruv).rgb;
      // Rough stone = blurred reflection, puddle = sharp mirror
      vec3 soft = (
        texture2D(tDiffuse, ruv + vec2(0.004, 0.0)).rgb +
        texture2D(tDiffuse, ruv - vec2(0.004, 0.0)).rgb +
        texture2D(tDiffuse, ruv + vec2(0.0, 0.004)).rgb +
        texture2D(tDiffuse, ruv - vec2(0.0, 0.004)).rgb
      ) * 0.25;
      vec3 refl = mix(soft, sharp, smoothstep(0.25, 0.85, wet));

      // Fresnel — side se dekhne par reflection zyada tez
      vec3 V = normalize(cameraPosition - vWorldPos);
      float fresnel = 0.04 + 0.96 * pow(1.0 - clamp(V.y, 0.0, 1.0), 4.0);
      float mixAmt = clamp(wet * (0.35 + 0.65 * fresnel), 0.0, 0.82);

      vec3 base = stone * (1.0 - 0.32 * wet);
      vec3 col = mix(base, refl * mix(vec3(1.0), color, 0.18), mixAmt);

      // Geeli jagah par suraj ki chamak
      vec3 N = normalize(vec3(ripple.x * 70.0, 1.0, ripple.y * 70.0));
      vec3 H = normalize(normalize(uSunDir) + V);
      float spec = pow(max(dot(N, H), 0.0), 110.0) * wet;
      col += uSunColor * spec * 0.9;

      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

export interface WetStreet {
  reflector: Reflector;
  update(time: number, sunDir: THREE.Vector3, sunColor: THREE.Color): void;
}

export function createWetStreet(scene: THREE.Scene): WetStreet {
  const reflector = new Reflector(new THREE.PlaneGeometry(15, 100), {
    textureWidth: 512,
    textureHeight: 1024,
    clipBias: 0.003,
    color: 0x9fb4c8,
    multisample: 2,
    shader: WET_SHADER,
  });
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.set(0, 0.025, -5);
  const mat = reflector.material as THREE.ShaderMaterial;
  mat.uniforms.tStone.value = streetAlbedoTexture();
  scene.add(reflector);

  return {
    reflector,
    update(time, sunDir, sunColor) {
      const u = mat.uniforms;
      u.uTime.value = time;
      u.uSunDir.value.copy(sunDir);
      u.uSunColor.value.copy(sunColor);
      // Sandhya mein battiyon ki chamak zyada dikhe
      u.uWetness.value = sunDir.y < 0.1 ? 0.95 : 0.8;
    },
  };
}

// ---------------------------------------------------------------------------
// 2. Chowk ka water kund — dynamic cubemap + animated ripple normals
// ---------------------------------------------------------------------------

function rippleNormalMap() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(S, S);
  const h = (x: number, y: number) => {
    const u = (x / S) * Math.PI * 2;
    const v = (y / S) * Math.PI * 2;
    return Math.sin(u * 3 + v * 2) * 0.5
      + Math.sin(u * 5 - v * 4) * 0.28
      + Math.cos(u * 9 + v * 7) * 0.12;
  };
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = h((x + 1) % S, y) - h((x + S - 1) % S, y);
      const dy = h(x, (y + 1) % S) - h(x, (y + S - 1) % S);
      const n = new THREE.Vector3(-dx * 0.6, -dy * 0.6, 1).normalize();
      const i = (y * S + x) * 4;
      img.data[i] = (n.x * 0.5 + 0.5) * 255;
      img.data[i + 1] = (n.y * 0.5 + 0.5) * 255;
      img.data[i + 2] = (n.z * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  return t;
}

export function createWaterKund(scene: THREE.Scene, world: RAPIER.World) {
  const cx = 0, cz = -7, r = 1.65;

  // Kund ka pathar kinara (aht-kona ring)
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xc08a72, roughness: 0.95 });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.22, 8, 8), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.rotation.z = Math.PI / 8;
  rim.position.set(cx, 0.18, cz);
  rim.castShadow = rim.receiveShadow = true;
  scene.add(rim);

  const normals = rippleNormalMap();
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x245766,
    roughness: 0.04,
    metalness: 0.08,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    envMapIntensity: 2.4,
    normalMap: normals,
    normalScale: new THREE.Vector2(0.18, 0.18),
    transparent: true,
    opacity: 0.92,
  });
  const water = new THREE.Mesh(new THREE.CircleGeometry(r - 0.05, 8), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.rotation.z = Math.PI / 8;
  water.position.set(cx, 0.2, cz);
  water.receiveShadow = true;
  scene.add(water);

  world.createCollider(
    RAPIER.ColliderDesc.cuboid(r, 0.22, r).setTranslation(cx, 0.22, cz),
  );

  return {
    update(dt: number) {
      normals.offset.x += dt * 0.035;
      normals.offset.y += dt * 0.022;
    },
  };
}

// ---------------------------------------------------------------------------
// 3. Dynamic local cubemap — asli havelis khidkiyon / paani / metal mein dikhte hain
// ---------------------------------------------------------------------------

export function createDynamicEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  exclude: THREE.Object3D[] = [],
) {
  const cubeRT = new THREE.WebGLCubeRenderTarget(128, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const cubeCam = new THREE.CubeCamera(0.2, 300, cubeRT);
  cubeCam.position.set(0, 3.4, -4);
  scene.add(cubeCam);

  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT: THREE.WebGLRenderTarget | null = null;
  let timer = 0;

  function refresh() {
    const tm = renderer.toneMapping;
    const vis = exclude.map((o) => o.visible);
    exclude.forEach((o) => { o.visible = false; });
    renderer.toneMapping = THREE.NoToneMapping;
    cubeCam.update(renderer, scene);
    renderer.toneMapping = tm;
    exclude.forEach((o, i) => { o.visible = vis[i]; });

    const next = pmrem.fromCubemap(cubeRT.texture);
    if (envRT) envRT.dispose();
    envRT = next;
    scene.environment = next.texture;
  }

  return {
    refresh,
    update(dt: number) {
      timer += dt;
      if (timer > 1.5) { timer = 0; refresh(); }
    },
  };
}
