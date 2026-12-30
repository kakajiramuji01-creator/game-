import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { KERB_WIDTH, ROAD_HALF_WIDTH, type Track, type TrackSample } from './track';

/**
 * Procedural Bikaner old-city scenery: sandstone havelis with jharokhas,
 * market archways, a desert fort on the horizon, dunes and palm-ish trees.
 * Every static prop is merged per material so the whole city costs only a
 * handful of draw calls.
 */

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_SPHERE = new THREE.SphereGeometry(0.5, 14, 10);
const UNIT_DOME = new THREE.SphereGeometry(0.5, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2);
const UNIT_CONE = new THREE.ConeGeometry(0.5, 1, 12);

class MeshBucket {
  private readonly parts: THREE.BufferGeometry[] = [];

  add(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4): void {
    const clone = geometry.clone();
    clone.applyMatrix4(matrix);
    this.parts.push(clone);
  }

  addRaw(geometry: THREE.BufferGeometry): void {
    this.parts.push(geometry);
  }

  toMesh(material: THREE.Material, name: string, castShadow = true): THREE.Mesh | null {
    if (this.parts.length === 0) return null;
    const merged = mergeGeometries(this.parts, false);
    for (const part of this.parts) part.dispose();
    this.parts.length = 0;
    if (!merged) return null;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    return mesh;
  }
}

function compose(
  position: [number, number, number],
  scale: [number, number, number],
  rotationY = 0,
): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotationY, 0)),
    new THREE.Vector3(...scale),
  );
}

function trackFrame(s: TrackSample): THREE.Matrix4 {
  const m = new THREE.Matrix4().makeRotationY(Math.atan2(s.tx, s.tz));
  m.setPosition(s.x, 0, s.z);
  return m;
}

/** Box in the local frame of the track (local +X = right, local +Z = forward). */
function boxLocal(
  bucket: MeshBucket,
  frame: THREE.Matrix4,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  ry = 0,
): void {
  bucket.add(UNIT_BOX, frame.clone().multiply(compose([x, y, z], [sx, sy, sz], ry)));
}

function addRibbon(
  bucket: MeshBucket,
  track: Track,
  from: number,
  to: number,
  y: number,
): void {
  const samples = track.samples;
  const n = samples.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    positions.push(s.x + s.rx * from, y, s.z + s.rz * from);
    positions.push(s.x + s.rx * to, y, s.z + s.rz * to);
    const v = (i / n) * 24;
    uvs.push(0, v, 1, v);
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  bucket.addRaw(geo);
}

/** Signed distance from the street centre line, searching near a known arc. */
function lateralAt(track: Track, x: number, z: number, arc: number): number {
  return track.project(x, z, track.indexForArc(arc)).lateral;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildScenery(track: Track): THREE.Group {
  const group = new THREE.Group();
  group.name = 'bikaner-streets';
  const rand = mulberry32(20251230);

  // ---- materials -----------------------------------------------------------
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x2f3038, roughness: 0.94, metalness: 0.02 });
  const paint = new THREE.MeshStandardMaterial({ color: 0xe8e2cf, roughness: 0.7 });
  const kerbMat = new THREE.MeshStandardMaterial({ color: 0xc3a279, roughness: 0.85 });
  const sandstone = new THREE.MeshStandardMaterial({ color: 0xd7a86b, roughness: 0.78 });
  const sandstoneDark = new THREE.MeshStandardMaterial({ color: 0xbb8a53, roughness: 0.8 });
  const plaster = new THREE.MeshStandardMaterial({ color: 0xe9cfa6, roughness: 0.86 });
  const plasterBlue = new THREE.MeshStandardMaterial({ color: 0x7d9bb8, roughness: 0.82 });
  const timber = new THREE.MeshStandardMaterial({ color: 0x4f3524, roughness: 0.72 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x2b2018,
    roughness: 0.35,
    metalness: 0.1,
    emissive: 0xffb055,
    emissiveIntensity: 1.1,
  });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9a94b, roughness: 0.35, metalness: 0.75 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x33383f, roughness: 0.45, metalness: 0.7 });
  const foliage = new THREE.MeshStandardMaterial({ color: 0x4b7442, roughness: 0.9 });
  const sand = new THREE.MeshStandardMaterial({ color: 0xd9b884, roughness: 0.95 });
  const sandLight = new THREE.MeshStandardMaterial({ color: 0xe8cfa2, roughness: 0.95 });
  const cloth = new THREE.MeshStandardMaterial({ color: 0xc8443a, roughness: 0.9 });

  const road = new MeshBucket();
  const roadPaint = new MeshBucket();
  const kerbs = new MeshBucket();
  const wallsA = new MeshBucket();
  const wallsB = new MeshBucket();
  const cream = new MeshBucket();
  const blue = new MeshBucket();
  const wood = new MeshBucket();
  const windows = new MeshBucket();
  const goldParts = new MeshBucket();
  const metalParts = new MeshBucket();
  const trees = new MeshBucket();
  const sandParts = new MeshBucket();
  const clothParts = new MeshBucket();

  // ---- road surface --------------------------------------------------------
  addRibbon(road, track, -ROAD_HALF_WIDTH, ROAD_HALF_WIDTH, 0);
  addRibbon(kerbs, track, ROAD_HALF_WIDTH, ROAD_HALF_WIDTH + KERB_WIDTH, 0.12);
  addRibbon(kerbs, track, -ROAD_HALF_WIDTH - KERB_WIDTH, -ROAD_HALF_WIDTH, 0.12);
  addRibbon(roadPaint, track, -ROAD_HALF_WIDTH + 0.42, -ROAD_HALF_WIDTH + 0.62, 0.015);
  addRibbon(roadPaint, track, ROAD_HALF_WIDTH - 0.62, ROAD_HALF_WIDTH - 0.42, 0.015);

  // dashed lane dividers
  for (let d = 6; d < track.length; d += 9) {
    const s = track.atArc(d);
    const frame = trackFrame(s);
    boxLocal(roadPaint, frame, -3.6, 0.016, 0, 0.14, 0.02, 3.1);
    boxLocal(roadPaint, frame, 3.6, 0.016, 0, 0.14, 0.02, 3.1);
  }

  // chequered start / finish line
  const startFrame = trackFrame(track.start);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 16; col++) {
      if ((row + col) % 2 === 0) continue;
      boxLocal(
        roadPaint,
        startFrame,
        -ROAD_HALF_WIDTH + 0.45 + col * ((ROAD_HALF_WIDTH * 2 - 0.9) / 15),
        0.018,
        row * 0.9 - 0.45,
        (ROAD_HALF_WIDTH * 2 - 0.9) / 15,
        0.02,
        0.85,
      );
    }
  }

  // ---- havelis -------------------------------------------------------------
  const ARCHES = [0.17, 0.5, 0.79];
  const archArcs = ARCHES.map((f) => f * track.length);
  const nearArch = (arc: number): boolean =>
    archArcs.some((a) => {
      const d = Math.abs(arc - a) % track.length;
      return Math.min(d, track.length - d) < 16;
    });

  for (let arc = 14; arc < track.length - 8; arc += 12.5 + rand() * 4) {
    if (arc < 26 || arc > track.length - 26) continue;
    for (const side of [-1, 1]) {
      if (nearArch(arc)) continue;
      const s = track.atArc(arc + rand() * 4);
      const frame = trackFrame(s);
      const depth = 9 + rand() * 7;
      const width = 8 + rand() * 6;
      const height = 5.5 + rand() * 8.5;
      const laneOffset = ROAD_HALF_WIDTH + KERB_WIDTH + 2.4 + rand() * 1.8;
      const centreX = side * (laneOffset + depth / 2);

      // never let a haveli spill onto the asphalt (tight inner corners)
      const footprint: [number, number][] = [
        [centreX, 0],
        [centreX, width / 2 + 0.8],
        [centreX, -width / 2 - 0.8],
        [centreX - side * (depth / 2 + 0.8), 0],
      ];
      const clear = footprint.every(([lx, lz]) => {
        const w = new THREE.Vector3(lx, 0, lz).applyMatrix4(frame);
        return Math.abs(lateralAt(track, w.x, w.z, s.arc)) > ROAD_HALF_WIDTH + KERB_WIDTH + 1.2;
      });
      if (!clear) continue;

      const pick = rand();
      const wallBucket = pick < 0.45 ? wallsA : pick < 0.75 ? wallsB : pick < 0.9 ? cream : blue;
      boxLocal(wallBucket, frame, centreX, height / 2, 0, depth, height, width);

      // roof parapet
      boxLocal(
        wallsB,
        frame,
        centreX,
        height + 0.22,
        0,
        depth + 0.5,
        0.44,
        width + 0.5,
      );

      // facade band + jharokha balconies facing the street
      const facadeX = centreX - side * (depth / 2 + 0.06);
      boxLocal(cream, frame, facadeX, height * 0.42, 0, 0.28, 0.5, width * 0.92);
      boxLocal(wood, frame, facadeX - side * 0.35, 2.1, -width * 0.22, 1.5, 2.6, 1.2);

      const balconies = 1 + Math.floor(rand() * 2);
      for (let b = 0; b < balconies; b++) {
        const by = Math.min(height - 1.4, 3.8 + rand() * (height - 5.5));
        const bz = (rand() - 0.5) * width * 0.6;
        boxLocal(wood, frame, facadeX - side * 0.55, by, bz, 1.35, 1.5, 1.7);
        boxLocal(wallsB, frame, facadeX - side * 0.62, by + 0.82, bz, 1.7, 0.18, 2.05);
        boxLocal(windows, frame, facadeX - side * 0.95, by + 0.05, bz, 0.14, 0.9, 1.1);
      }

      // windows grid
      const cols = Math.max(2, Math.round(width / 3.4));
      for (let c = 0; c < cols; c++) {
        const wz = -width / 2 + (width / cols) * (c + 0.5);
        for (let r = 0; r < 2; r++) {
          if (rand() < 0.3) continue;
          const wy = 1.9 + r * 2.9 + rand() * 0.4;
          if (wy > height - 1) continue;
          boxLocal(windows, frame, facadeX - side * 0.12, wy, wz, 0.16, 1.15, 0.85);
          boxLocal(wallsB, frame, facadeX - side * 0.1, wy + 0.72, wz, 0.22, 0.18, 1.05);
        }
      }

      // rooftop chhatri on the taller havelis
      if (height > 10 && rand() < 0.7) {
        const cx = centreX + (rand() - 0.5) * depth * 0.4;
        const cz = (rand() - 0.5) * width * 0.4;
        for (const [dx, dz] of [
          [-0.9, -0.9],
          [0.9, -0.9],
          [-0.9, 0.9],
          [0.9, 0.9],
        ]) {
          boxLocal(wallsB, frame, cx + dx, height + 1.2, cz + dz, 0.28, 2.2, 0.28);
        }
        boxLocal(wallsB, frame, cx, height + 2.45, cz, 2.6, 0.28, 2.6);
        goldParts.add(
          UNIT_DOME,
          frame
            .clone()
            .multiply(compose([cx, height + 2.5, cz], [2.4, 2.6, 2.4])),
        );
        goldParts.add(
          UNIT_CONE,
          frame.clone().multiply(compose([cx, height + 4.1, cz], [0.28, 0.9, 0.28])),
        );
      }

      // occasional awning over the street
      if (rand() < 0.35) {
        boxLocal(clothParts, frame, facadeX - side * 0.8, 3.1, 0, 1.7, 0.12, width * 0.7, 0.12);
      }
    }
  }

  // ---- gateway arches ------------------------------------------------------
  for (const arc of archArcs) {
    const s = track.atArc(arc);
    const frame = trackFrame(s);
    const span = ROAD_HALF_WIDTH + 2.2;
    for (const side of [-1, 1]) {
      boxLocal(wallsA, frame, side * span, 3.6, 0, 1.7, 7.2, 1.7);
      boxLocal(wallsB, frame, side * span, 7.4, 0, 2.3, 0.5, 2.3);
      boxLocal(windows, frame, side * (span - 0.86), 5.4, 0, 0.1, 1.2, 0.9);
    }
    boxLocal(wallsA, frame, 0, 7.9, 0, span * 2 + 1.7, 1.1, 1.9);
    boxLocal(wallsB, frame, 0, 8.55, 0, span * 2 + 2.1, 0.4, 2.2);
    // crenellations
    for (let i = -4; i <= 4; i++) {
      boxLocal(wallsA, frame, i * 2.6, 9.1, 0, 1.1, 0.8, 1.4);
    }
    // hanging sign
    boxLocal(goldParts, frame, 0, 6.7, 0, 4.6, 1.0, 0.22);
    for (const side of [-1, 1]) {
      boxLocal(metalParts, frame, side * 2.2, 7.35, 0, 0.08, 0.8, 0.08);
    }
  }

  // ---- street lamps --------------------------------------------------------
  for (let arc = 20, i = 0; arc < track.length - 10; arc += 38, i++) {
    const s = track.atArc(arc);
    const frame = trackFrame(s);
    const side = i % 2 === 0 ? 1 : -1;
    const x = side * (ROAD_HALF_WIDTH + KERB_WIDTH + 0.7);
    boxLocal(metalParts, frame, x, 3.2, 0, 0.16, 6.4, 0.16);
    boxLocal(metalParts, frame, x - side * 0.65, 6.3, 0, 1.3, 0.14, 0.14);
    metalParts.add(UNIT_SPHERE, frame.clone().multiply(compose([x - side * 1.25, 6.1, 0], [0.44, 0.44, 0.44])));
    windows.add(UNIT_SPHERE, frame.clone().multiply(compose([x - side * 1.25, 6.1, 0], [0.34, 0.34, 0.34])));
  }

  // ---- trees & camels along the roadside ----------------------------------
  for (let arc = 30; arc < track.length - 20; arc += 47) {
    const s = track.atArc(arc + rand() * 12);
    const frame = trackFrame(s);
    const side = rand() < 0.5 ? 1 : -1;
    const x = side * (ROAD_HALF_WIDTH + KERB_WIDTH + 4.5 + rand() * 4);
    const h = 3.4 + rand() * 2.2;
    boxLocal(wood, frame, x, h / 2, 0, 0.34, h, 0.34);
    trees.add(
      UNIT_SPHERE,
      frame.clone().multiply(compose([x, h + 0.9, 0], [4.2, 2.4, 4.2])),
    );
    trees.add(
      UNIT_SPHERE,
      frame.clone().multiply(compose([x + 0.7, h + 1.7, 0.5], [2.6, 1.8, 2.6])),
    );
  }

  // a few camels loafing in the dust outside the circuit
  const camelSpots: [number, number, number][] = [
    [60, -125, 0.5],
    [-120, 40, -0.8],
    [130, 70, 2.2],
  ];
  for (const [x, z, ry] of camelSpots) {
    const base = new THREE.Matrix4().makeRotationY(ry);
    base.setPosition(x, 0, z);
    const camel = (dx: number, dz: number, s: number): void => {
      const m = base.clone().multiply(compose([dx, 0, dz], [s, s, s]));
      sandParts.add(UNIT_SPHERE, m.clone().multiply(compose([0, 1.5, 0], [2.4, 1.2, 1.0])));
      sandParts.add(UNIT_SPHERE, m.clone().multiply(compose([-0.2, 2.15, 0], [1.1, 0.9, 0.9])));
      sandParts.add(UNIT_BOX, m.clone().multiply(compose([1.35, 2.35, 0], [0.5, 1.7, 0.5], -0.42)));
      sandParts.add(UNIT_BOX, m.clone().multiply(compose([1.9, 3.05, 0], [0.95, 0.42, 0.42], -0.1)));
      for (const [lx, lz] of [
        [-0.75, -0.32],
        [-0.75, 0.32],
        [0.75, -0.32],
        [0.75, 0.32],
      ]) {
        sandParts.add(UNIT_BOX, m.clone().multiply(compose([lx, 0.55, lz], [0.22, 1.1, 0.22])));
      }
      sandParts.add(UNIT_BOX, m.clone().multiply(compose([-1.35, 1.75, 0], [0.15, 0.9, 0.15], 0.3)));
    };
    camel(0, 0, 1);
    camel(3.4, 1.4, 0.85);
  }

  // ---- desert floor --------------------------------------------------------
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(2400, 2400),
    sandLight,
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.12;
  floor.receiveShadow = true;
  group.add(floor);

  // ---- distant dunes -------------------------------------------------------
  for (let i = 0; i < 34; i++) {
    const angle = (i / 34) * Math.PI * 2 + rand() * 0.1;
    const radius = 300 + rand() * 320;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const dune = new THREE.Mesh(
      new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      sand,
    );
    const size = 60 + rand() * 90;
    dune.scale.set(size, size * (0.16 + rand() * 0.14), size * 0.8);
    dune.position.set(x, -0.4, z);
    dune.rotation.y = rand() * Math.PI;
    dune.matrixAutoUpdate = false;
    dune.updateMatrix();
    group.add(dune);
  }

  // ---- Junagarh-style fort on the horizon ---------------------------------
  const fort = new THREE.Group();
  fort.position.set(35, 0, -235);
  fort.rotation.y = 0.12;
  const fortWalls = new THREE.Mesh(new THREE.BoxGeometry(130, 26, 78), sandstone);
  fortWalls.position.y = 13;
  fortWalls.matrixAutoUpdate = false;
  fortWalls.updateMatrix();
  fort.add(fortWalls);

  const fortInner = new THREE.Mesh(new THREE.BoxGeometry(92, 34, 48), sandstoneDark);
  fortInner.position.y = 17;
  fortInner.matrixAutoUpdate = false;
  fortInner.updateMatrix();
  fort.add(fortInner);

  for (let i = 0; i < 8; i++) {
    const bastion = new THREE.Mesh(new THREE.CylinderGeometry(10, 11, 34, 14), sandstone);
    const angle = (i / 8) * Math.PI * 2;
    bastion.position.set(Math.cos(angle) * 62, 17, Math.sin(angle) * 37);
    bastion.matrixAutoUpdate = false;
    bastion.updateMatrix();
    fort.add(bastion);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(6.5, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), gold);
    dome.position.set(bastion.position.x, 34, bastion.position.z);
    dome.matrixAutoUpdate = false;
    dome.updateMatrix();
    fort.add(dome);
  }
  const keep = new THREE.Mesh(new THREE.BoxGeometry(26, 46, 26), sandstone);
  keep.position.y = 23;
  keep.matrixAutoUpdate = false;
  keep.updateMatrix();
  fort.add(keep);
  const keepDome = new THREE.Mesh(new THREE.SphereGeometry(9, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), gold);
  keepDome.position.y = 46;
  keepDome.matrixAutoUpdate = false;
  keepDome.updateMatrix();
  fort.add(keepDome);
  fort.traverse((child) => {
    child.castShadow = false;
    child.receiveShadow = false;
  });
  group.add(fort);

  // ---- sky dome ------------------------------------------------------------
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 8;
  skyCanvas.height = 256;
  const ctx = skyCanvas.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, '#2f5d8f');
  gradient.addColorStop(0.35, '#6f9bc4');
  gradient.addColorStop(0.62, '#d9b98f');
  gradient.addColorStop(0.8, '#f0c896');
  gradient.addColorStop(1, '#e7b982');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 8, 256);
  const skyTexture = new THREE.CanvasTexture(skyCanvas);
  skyTexture.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1200, 24, 16),
    new THREE.MeshBasicMaterial({
      map: skyTexture,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    }),
  );
  sky.name = 'sky';
  group.add(sky);

  // ---- merge & attach ------------------------------------------------------
  const add = (bucket: MeshBucket, material: THREE.Material, name: string, cast = true): void => {
    const mesh = bucket.toMesh(material, name, cast);
    if (mesh) group.add(mesh);
  };
  add(road, asphalt, 'road', false);
  add(roadPaint, paint, 'road-paint', false);
  add(kerbs, kerbMat, 'kerbs', false);
  add(wallsA, sandstone, 'havelis-sandstone');
  add(wallsB, sandstoneDark, 'havelis-terracotta');
  add(cream, plaster, 'havelis-plaster');
  add(blue, plasterBlue, 'havelis-blue');
  add(wood, timber, 'timber');
  add(windows, glass, 'windows', false);
  add(goldParts, gold, 'gold-domes');
  add(metalParts, metal, 'metal');
  add(trees, foliage, 'trees');
  add(sandParts, sandstoneDark, 'camels');
  add(clothParts, cloth, 'awnings');

  return group;
}
