import * as THREE from 'three';
import {
  UNIT_BOX,
  UNIT_CONE,
  UNIT_CYL,
  UNIT_DOME,
  UNIT_SPHERE,
  MeshBucket,
  box,
  compose,
  createSignTexture,
  frameAt,
  localToWorld,
  mulberry32,
} from './build';
import { KERB_WIDTH, LANDMARKS, type LandmarkSpec, type Track, latLonToWorld } from './track';

export interface CircleObstacle {
  x: number;
  z: number;
  radius: number;
}

export interface LandmarkMarker {
  id: string;
  name: string;
  x: number;
  z: number;
}

export interface BuiltWorld {
  group: THREE.Group;
  obstacles: CircleObstacle[];
  landmarks: LandmarkMarker[];
}

interface LandmarkAnchor {
  spec: LandmarkSpec;
  world: THREE.Vector3;
  arc: number;
  lateral: number;
  heading: number;
  keepOut: number;
}

function ribbon(
  bucket: MeshBucket,
  track: Track,
  edgeA: (half: number) => number,
  edgeB: (half: number) => number,
  y: number,
  vScale = 30,
): void {
  const samples = track.samples;
  const n = samples.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    const a = edgeA(s.halfWidth);
    const b = edgeB(s.halfWidth);
    positions.push(s.x + s.rx * a, y, s.z + s.rz * a);
    positions.push(s.x + s.rx * b, y, s.z + s.rz * b);
    const v = (i / n) * vScale;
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

export function buildWorld(track: Track): BuiltWorld {
  const group = new THREE.Group();
  group.name = 'bikaner';
  const rand = mulberry32(8128);
  const obstacles: CircleObstacle[] = [];

  // ---------- materials ----------------------------------------------------
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x33343c, roughness: 0.95 });
  const paint = new THREE.MeshStandardMaterial({ color: 0xe9e3d1, roughness: 0.75 });
  const kerbMat = new THREE.MeshStandardMaterial({ color: 0xc9ab84, roughness: 0.85 });
  const paving = new THREE.MeshStandardMaterial({ color: 0xb69a76, roughness: 0.9 });
  const redSandstone = new THREE.MeshStandardMaterial({ color: 0xb4644a, roughness: 0.82 });
  const sandstone = new THREE.MeshStandardMaterial({ color: 0xd9ab6f, roughness: 0.78 });
  const sandstoneDark = new THREE.MeshStandardMaterial({ color: 0xbb8a53, roughness: 0.8 });
  const cream = new THREE.MeshStandardMaterial({ color: 0xecd3ab, roughness: 0.86 });
  const whitewash = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.7 });
  const bluePlaster = new THREE.MeshStandardMaterial({ color: 0x7089a8, roughness: 0.84 });
  const timber = new THREE.MeshStandardMaterial({ color: 0x4e3524, roughness: 0.72 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x2b2018,
    roughness: 0.35,
    metalness: 0.1,
    emissive: 0xffb055,
    emissiveIntensity: 1.1,
  });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9a94b, roughness: 0.35, metalness: 0.75 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x363b43, roughness: 0.45, metalness: 0.7 });
  const foliage = new THREE.MeshStandardMaterial({ color: 0x49713f, roughness: 0.9 });
  const sand = new THREE.MeshStandardMaterial({ color: 0xd9b884, roughness: 0.95 });
  const sandLight = new THREE.MeshStandardMaterial({ color: 0xe8cfa2, roughness: 0.95 });
  const clothRed = new THREE.MeshStandardMaterial({ color: 0xb8433a, roughness: 0.9, side: THREE.DoubleSide });
  const clothYellow = new THREE.MeshStandardMaterial({ color: 0xe0a83c, roughness: 0.9, side: THREE.DoubleSide });

  const roadBucket = new MeshBucket();
  const paintBucket = new MeshBucket();
  const kerbBucket = new MeshBucket();
  const sidewalkBucket = new MeshBucket();
  const redBucket = new MeshBucket();
  const sandstoneBucket = new MeshBucket();
  const darkBucket = new MeshBucket();
  const plasterBucket = new MeshBucket();
  const blueBucket = new MeshBucket();
  const whiteBucket = new MeshBucket();
  const woodBucket = new MeshBucket();
  const windowBucket = new MeshBucket();
  const goldBucket = new MeshBucket();
  const metalBucket = new MeshBucket();
  const treeBucket = new MeshBucket();
  const livestockBucket = new MeshBucket();
  const clothBucket = new MeshBucket();

  // ---------- roadway ------------------------------------------------------
  ribbon(roadBucket, track, (hw) => -hw, (hw) => hw, 0);
  ribbon(kerbBucket, track, (hw) => hw, (hw) => hw + KERB_WIDTH, 0.14);
  ribbon(kerbBucket, track, (hw) => -hw - KERB_WIDTH, (hw) => -hw, 0.14);
  ribbon(sidewalkBucket, track, (hw) => hw + KERB_WIDTH, (hw) => hw + KERB_WIDTH + 3.2, 0.2, 6);
  ribbon(sidewalkBucket, track, (hw) => -hw - KERB_WIDTH - 3.2, (hw) => -hw - KERB_WIDTH, 0.2, 6);
  ribbon(paintBucket, track, (hw) => hw - 0.55, (hw) => hw - 0.35, 0.015);
  ribbon(paintBucket, track, (hw) => -hw + 0.35, (hw) => -hw + 0.55, 0.015);

  for (let d = 10; d < track.length - 6; d += 12) {
    const s = track.atArc(d);
    const frame = frameAt(s.x, s.z, Math.atan2(s.tx, s.tz));
    box(paintBucket, frame, 0, 0.014, 0, 0.16, 0.02, 4.4);
  }

  // ---------- landmarks ----------------------------------------------------
  const anchors = new Map<string, LandmarkAnchor>();
  for (const spec of LANDMARKS) {
    const world = latLonToWorld(spec.lat, spec.lon);
    const proj = track.project(world.x, world.z);
    anchors.set(spec.id, {
      spec,
      world: new THREE.Vector3(world.x, 0, world.z),
      arc: proj.arc,
      lateral: proj.lateral,
      heading: Math.atan2(proj.sample.tx, proj.sample.tz),
      keepOut:
        spec.kind === 'fort' ? 86 : spec.kind === 'station' ? 52 : spec.kind === 'museum' ? 34 : 30,
    });
  }

  const landmarkMarkers: LandmarkMarker[] = [];

  const addSign = (anchor: LandmarkAnchor, side: 1 | -1): void => {
    const s = track.atArc(anchor.arc);
    const heading = Math.atan2(s.tx, s.tz);
    const world = localToWorld(frameAt(s.x, s.z, heading), side * (s.halfWidth + 4.2), 0);
    const texture = createSignTexture({
      title: anchor.spec.name,
      subtitle: anchor.spec.subtitle,
      background: anchor.spec.kind === 'fort' ? '#7d2b22' : anchor.spec.kind === 'station' ? '#1b3f6b' : '#1d5c37',
    });
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(7.4, 2.3),
      new THREE.MeshStandardMaterial({ map: texture, roughness: 0.7, side: THREE.DoubleSide }),
    );
    sign.position.set(world.x, 4.6, world.z);
    sign.rotation.y = heading + (side > 0 ? Math.PI : 0) + Math.PI / 2;
    group.add(sign);

    const postFrame = frameAt(s.x, s.z, heading);
    box(metalBucket, postFrame, side * (s.halfWidth + 4.2), 2.3, 0, 0.18, 4.6, 0.18);
    landmarkMarkers.push({ id: anchor.spec.id, name: anchor.spec.name, x: world.x, z: world.z });
  };

  // ---------- landmark placement helper -----------------------------------
  interface Placed {
    frame: THREE.Matrix4;
    s: ReturnType<Track['atArc']>;
    side: 1 | -1;
    ox: number;
  }

  // Buildings are anchored to the street (never on the asphalt), on the side
  // where the real monument actually sits.
  const placedKeepOuts: { x: number; z: number; r: number }[] = [];
  const place = (id: string, setback: number, keepOut = 0): Placed => {
    const anchor = anchors.get(id)!;
    const s = track.atArc(anchor.arc);
    const heading = Math.atan2(s.tx, s.tz);
    const side: 1 | -1 = Math.abs(anchor.lateral) > 2 ? (Math.sign(anchor.lateral) as 1 | -1) : 1;
    const frame = frameAt(s.x, s.z, heading);
    const ox = side * (s.halfWidth + setback);
    if (keepOut > 0) {
      const world = localToWorld(frame, ox, 0);
      placedKeepOuts.push({ x: world.x, z: world.z, r: keepOut });
    }
    return { frame, s, side, ox };
  };

  // --- Junagarh Fort (redBucket sandstone, 12 m walls, bastions, Suraj Pol) -----
  {
    const { frame, ox } = place('junagarh', 52 + 16, 66);
    const half = 52;
    const wallH = 13;
    const wallT = 4;

    for (const zSide of [-1, 1]) {
      box(redBucket, frame, ox, wallH / 2, zSide * half, half * 2, wallH, wallT);
      for (let i = -half + 3; i <= half - 3; i += 3.4) {
        box(redBucket, frame, ox + i, wallH + 0.7, zSide * half, 1.5, 1.4, wallT * 0.6);
      }
    }
    for (const xSide of [-1, 1]) {
      box(redBucket, frame, ox + xSide * half, wallH / 2, 0, wallT, wallH, half * 2);
      for (let i = -half + 3; i <= half - 3; i += 3.4) {
        box(redBucket, frame, ox + xSide * half, wallH + 0.7, i, wallT * 0.6, 1.4, 1.5);
      }
    }

    for (const [bx, bz] of [
      [-half, -half],
      [half, -half],
      [-half, half],
      [half, half],
      [0, -half],
      [0, half],
      [-half, 0],
      [half, 0],
    ]) {
      redBucket.add(UNIT_CYL, frame.clone().multiply(compose([ox + bx, 6.5, bz], [13, 15, 13])));
      redBucket.add(UNIT_DOME, frame.clone().multiply(compose([ox + bx, 14, bz], [13, 5.5, 13])));
      goldBucket.add(UNIT_CONE, frame.clone().multiply(compose([ox + bx, 17.5, bz], [1.4, 3, 1.4])));
    }

    box(redBucket, frame, ox - 6, 7, 0, 34, 14, 30);
    box(sandstoneBucket, frame, ox - 6, 14.6, 0, 30, 1.6, 26);
    for (const [cx, cz] of [
      [ox - 20, -20],
      [ox + 6, 18],
      [ox + 18, -16],
    ]) {
      redBucket.add(UNIT_SPHERE, frame.clone().multiply(compose([cx, 17, cz], [6, 4, 6])));
      goldBucket.add(UNIT_DOME, frame.clone().multiply(compose([cx, 19, cz], [4.4, 3.2, 4.4])));
    }

    // Suraj Pol: the east-facing gate that the street runs past
    box(redBucket, frame, ox + half + 2, 8, 0, 9, 16, 24);
    box(sandstoneBucket, frame, ox + half + 2, 16.6, 0, 11, 2, 26);
    box(woodBucket, frame, ox + half + 7, 5, 0, 0.8, 10, 8);
    goldBucket.add(UNIT_DOME, frame.clone().multiply(compose([ox + half + 2, 18.2, 0], [7, 3.2, 7])));
    addSign(anchors.get('junagarh')!, -1);
  }

  // --- Kote Gate (triple gateway straddling the street) -------------------
  {
    const { frame, s } = place('kote', 0);
    const span = 13.5;
    for (const side of [-1, 1]) {
      box(sandstoneBucket, frame, side * span, 6.5, 0, 4.4, 13, 5.2);
      box(darkBucket, frame, side * span, 13.4, 0, 5.4, 0.8, 6);
      goldBucket.add(UNIT_DOME, frame.clone().multiply(compose([side * span, 14.2, 0], [4.4, 3.2, 4.4])));
      for (const zz of [-1, 1]) {
        box(darkBucket, frame, side * (span - 4.4), 6, zz * 2.7, 1.2, 11, 0.5);
      }
    }
    box(sandstoneBucket, frame, 0, 11.8, 0, span * 2, 4.4, 5);
    box(darkBucket, frame, 0, 14.2, 0, span * 2 + 1, 0.9, 5.6);
    for (let i = -4; i <= 4; i++) box(sandstoneBucket, frame, i * 3.1, 15.2, 0, 1.4, 1.2, 3.2);

    const texture = createSignTexture({ title: 'Kote Gate', subtitle: 'Old City', background: '#7a4a1c' });
    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 2.8),
      new THREE.MeshStandardMaterial({ map: texture, roughness: 0.7, side: THREE.DoubleSide }),
    );
    signMesh.position.set(s.x, 9.4, s.z);
    signMesh.rotation.y = Math.atan2(s.tx, s.tz) + Math.PI / 2;
    group.add(signMesh);
    landmarkMarkers.push({ id: 'kote', name: 'Kote Gate', x: s.x, z: s.z });
  }

  // --- Bikaner Junction railway station -----------------------------------
  {
    const { frame, ox, side } = place('station', 15, 42);
    box(plasterBucket, frame, ox, 5, 0, 15, 10, 62);
    box(sandstoneBucket, frame, ox, 10.6, 0, 16, 1.2, 64);
    box(redBucket, frame, ox, 11.8, 0, 10, 2.4, 30);
    const facadeX = ox - side * 7.6;
    for (let i = -6; i <= 6; i++) {
      box(whiteBucket, frame, facadeX, 4.4, i * 4.6, 1.1, 8.2, 1.1);
      box(woodBucket, frame, facadeX - side * 1, 9.2, i * 4.6, 2.4, 0.6, 4.2);
      box(windowBucket, frame, facadeX - side * 0.2, 5.6, i * 4.6, 0.2, 2.6, 2.2);
    }
    // platform canopy behind the building
    box(metalBucket, frame, ox + side * 9, 8.6, 0, 12, 0.5, 70);
    for (let i = -7; i <= 7; i++) box(metalBucket, frame, ox + side * 9, 4.3, i * 5, 0.3, 8.6, 0.3);
    // tracks and a waiting train further back
    for (let i = 0; i < 4; i++) {
      box(metalBucket, frame, ox + side * (18 + i * 4.4), 0.12, 0, 0.2, 0.2, 96);
    }
    for (let c = 0; c < 5; c++) {
      box(blueBucket, frame, ox + side * 22, 3.4, -34 + c * 17, 3.4, 4.2, 15);
      box(whiteBucket, frame, ox + side * 22, 5.7, -34 + c * 17, 3.6, 0.5, 15.4);
      for (let w = -3; w <= 3; w++) {
        box(windowBucket, frame, ox + side * 20.2, 3.6, -34 + c * 17 + w * 2.1, 0.15, 1.4, 1.2);
      }
    }
    box(sandstoneBucket, frame, ox + side * 17, 8, 40, 6, 16, 6);
    addSign(anchors.get('station')!, side);
  }

  // --- Sadul Singh Circle (roundabout island) -----------------------------
  {
    const anchor = anchors.get('sadul')!;
    const s = track.atArc(anchor.arc);
    const frame = frameAt(s.x, s.z, Math.atan2(s.tx, s.tz));
    kerbBucket.add(UNIT_CYL, frame.clone().multiply(compose([0, 0.3, 0], [12, 0.6, 12])));
    treeBucket.add(UNIT_CYL, frame.clone().multiply(compose([0, 0.36, 0], [10, 0.72, 10])));
    for (const [px, pz] of [
      [-3, 2],
      [3.4, -1.6],
      [0.6, -3.6],
      [-2.4, -3],
    ]) {
      treeBucket.add(UNIT_SPHERE, frame.clone().multiply(compose([px, 2.2, pz], [3.4, 2.4, 3.4])));
    }
    whiteBucket.add(UNIT_CYL, frame.clone().multiply(compose([0, 2.2, 0], [3.4, 4.4, 3.4])));
    livestockBucket.add(UNIT_SPHERE, frame.clone().multiply(compose([0, 5.6, 0], [2.2, 3.4, 2.2])));
    goldBucket.add(UNIT_CONE, frame.clone().multiply(compose([0, 7.6, 0], [1.1, 2.4, 1.1])));
    obstacles.push({ x: s.x, z: s.z, radius: 6.4 });
    landmarkMarkers.push({ id: 'sadul', name: 'Sadul Singh Circle', x: s.x, z: s.z });

    const zebra = track.atArc(anchor.arc - 24);
    const zf = frameAt(zebra.x, zebra.z, Math.atan2(zebra.tx, zebra.tz));
    for (let i = -5; i <= 5; i++) box(paintBucket, zf, i * 1.7, 0.016, 0, 1.0, 0.02, 5);
  }

  // --- Ganga Golden Jubilee Museum ---------------------------------------
  {
    const { frame, ox, side } = place('museum', 12, 22);
    box(plasterBucket, frame, ox, 5, 0, 16, 10, 26);
    box(sandstoneBucket, frame, ox, 10.4, 0, 18, 1.2, 28);
    box(sandstoneBucket, frame, ox - side * 8.4, 7.6, 0, 3, 1, 22);
    for (let i = -5; i <= 5; i++) {
      box(whiteBucket, frame, ox - side * 8.6, 3.6, i * 2.4, 0.9, 7.2, 0.9);
      box(windowBucket, frame, ox - side * 8.1, 4.6, i * 2.4, 0.18, 2.2, 1.4);
    }
    treeBucket.add(UNIT_SPHERE, frame.clone().multiply(compose([ox - side * 16, 3, -14], [7, 5, 7])));
    treeBucket.add(UNIT_SPHERE, frame.clone().multiply(compose([ox - side * 15, 3.2, 15], [8, 5.4, 8])));
    addSign(anchors.get('museum')!, side);
  }

  // --- Shiv Bari Temple ---------------------------------------------------
  {
    const { frame, ox, side } = place('shivbari', 15 + 3, 22);
    box(whiteBucket, frame, ox, 0.6, 0, 30, 1.2, 30);
    box(whiteBucket, frame, ox, 5, 0, 14, 9, 14);
    whiteBucket.add(UNIT_DOME, frame.clone().multiply(compose([ox, 9.6, 0], [15, 9, 15])));
    goldBucket.add(UNIT_CONE, frame.clone().multiply(compose([ox, 15.4, 0], [1.4, 3, 1.4])));
    box(whiteBucket, frame, ox - side * 8.4, 3.6, 0, 3, 6, 7);
    box(woodBucket, frame, ox - side * 10, 3, 0, 0.5, 5.4, 3.4);

    const tankWorld = localToWorld(frame, ox, 22);
    const water = new THREE.Mesh(
      new THREE.CircleGeometry(7, 28),
      new THREE.MeshStandardMaterial({ color: 0x2f6f86, roughness: 0.12, metalness: 0.5 }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(tankWorld.x, 0.24, tankWorld.z);
    group.add(water);
    addSign(anchors.get('shivbari')!, side);
  }

  // --- Bhandasar Jain Temple ---------------------------------------------
  {
    const { frame, ox, side } = place('bhandasar', 12 + 4, 20);
    box(whiteBucket, frame, ox, 1, 0, 24, 2, 24);
    for (let tier = 0; tier < 3; tier++) {
      const size = 16 - tier * 3.4;
      box(whiteBucket, frame, ox, 3 + tier * 3.4, 0, size, 3.4, size);
    }
    whiteBucket.add(UNIT_DOME, frame.clone().multiply(compose([ox, 12.4, 0], [7, 6, 7])));
    goldBucket.add(UNIT_CONE, frame.clone().multiply(compose([ox, 15.6, 0], [1, 3, 1])));
    for (const [dx, dz] of [
      [-7, -7],
      [7, -7],
      [-7, 7],
      [7, 7],
    ]) {
      whiteBucket.add(UNIT_DOME, frame.clone().multiply(compose([ox + dx, 4.6, dz], [4, 3.4, 4])));
      goldBucket.add(UNIT_CONE, frame.clone().multiply(compose([ox + dx, 6.6, dz], [0.7, 1.6, 0.7])));
    }
    addSign(anchors.get('bhandasar')!, side);
  }

  // --- Rampuria havelis ---------------------------------------------------
  {
    const { frame, ox, side } = place('rampuria', 9, 22);
    const palette = [darkBucket, redBucket, blueBucket, sandstoneBucket];
    for (let i = 0; i < 4; i++) {
      const bucket = palette[i % palette.length];
      const z = (i - 1.5) * 12;
      const height = 17 + (i % 2) * 5;
      box(bucket, frame, ox, height / 2, z, 13, height, 10);
      box(darkBucket, frame, ox, height + 0.4, z, 13.6, 0.8, 10.6);
      const facadeX = ox - side * 6.6;
      for (let f = 0; f < 3; f++) {
        const fy = 4 + f * 4.4;
        box(woodBucket, frame, facadeX, fy, z, 1.2, 1.9, 3.2);
        box(plasterBucket, frame, facadeX - side * 0.1, fy + 1.15, z, 1.8, 0.3, 4);
        box(windowBucket, frame, facadeX - side * 0.7, fy + 0.2, z, 0.16, 1.1, 2.2);
      }
      for (let w = -1; w <= 1; w++) {
        box(windowBucket, frame, facadeX - side * 0.05, height - 4, z + w * 3.1, 0.16, 1.8, 1.4);
      }
      goldBucket.add(UNIT_DOME, frame.clone().multiply(compose([ox, height + 1.1, z], [3.6, 2.4, 3.6])));
    }
    addSign(anchors.get('rampuria')!, side);
  }

  // --- Bhujia Bazaar stalls ----------------------------------------------
  {
    const { frame, ox, side, s } = place('bazaar', 6, 14);
    for (let i = 0; i < 7; i++) {
      const z = (i - 3) * 7;
      box(woodBucket, frame, ox, 1.2, z, 3.4, 2.4, 5.4);
      const canopy = new THREE.Mesh(
        new THREE.PlaneGeometry(4.6, 6.2),
        i % 2 === 0 ? clothRed : clothYellow,
      );
      const world = localToWorld(frame, ox - side * 0.9, z);
      canopy.position.set(world.x, 3.1, world.z);
      canopy.rotation.set(-0.32, Math.atan2(s.tx, s.tz), 0);
      group.add(canopy);
      clothBucket.add(UNIT_BOX, frame.clone().multiply(compose([ox, 0.6, z], [3, 1.2, 5])));
    }
    const texture = createSignTexture({
      title: 'Bhujia Bazaar',
      subtitle: 'Bikaneri namkeen since 1887',
      background: '#8a3a16',
    });
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 2.4),
      new THREE.MeshStandardMaterial({ map: texture, roughness: 0.7, side: THREE.DoubleSide }),
    );
    const signWorld = localToWorld(frame, ox - side * 1, 0);
    sign.position.set(signWorld.x, 5.2, signWorld.z);
    sign.rotation.y = Math.atan2(s.tx, s.tz) + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
    group.add(sign);
    landmarkMarkers.push({ id: 'bazaar', name: 'Bhujia Bazaar', x: s.x, z: s.z });
  }

  // ---------- start / finish gantry ---------------------------------------
  {
    const s = track.start;
    const frame = frameAt(s.x, s.z, Math.atan2(s.tx, s.tz));
    for (const side of [-1, 1]) {
      box(metalBucket, frame, side * (s.halfWidth + 1.6), 4.4, 0, 0.7, 8.8, 0.7);
    }
    box(metalBucket, frame, 0, 8.7, 0, (s.halfWidth + 1.6) * 2, 0.8, 0.8);
    const banner = createSignTexture({ title: 'Bikaner Streets', subtitle: 'Start / Finish', background: '#101418' });
    const bannerMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 2.6),
      new THREE.MeshStandardMaterial({ map: banner, roughness: 0.7, side: THREE.DoubleSide }),
    );
    bannerMesh.position.set(s.x, 7.2, s.z);
    bannerMesh.rotation.y = Math.atan2(s.tx, s.tz) + Math.PI / 2;
    group.add(bannerMesh);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 16; col++) {
        if ((row + col) % 2 === 0) continue;
        box(
          paintBucket,
          frame,
          -s.halfWidth + 0.45 + col * ((s.halfWidth * 2 - 0.9) / 15),
          0.018,
          row * 0.9 - 0.45,
          (s.halfWidth * 2 - 0.9) / 15,
          0.02,
          0.85,
        );
      }
    }
  }

  // ---------- city blocks --------------------------------------------------
  const hasLandmarkClose = (x: number, z: number): boolean => {
    for (const anchor of anchors.values()) {
      if (Math.hypot(anchor.world.x - x, anchor.world.z - z) < anchor.keepOut) return true;
    }
    for (const keepOut of placedKeepOuts) {
      if (Math.hypot(keepOut.x - x, keepOut.z - z) < keepOut.r) return true;
    }
    return false;
  };

  const clearOfRoad = (frame: THREE.Matrix4, points: [number, number][], arc: number): boolean =>
    points.every(([lx, lz]) => {
      const w = localToWorld(frame, lx, lz);
      return Math.abs(track.project(w.x, w.z, track.indexForArc(arc)).lateral) > 12.5;
    });

  for (let arc = 16; arc < track.length - 12; arc += 11 + rand() * 5) {
    const s = track.atArc(arc);
    const frame = frameAt(s.x, s.z, Math.atan2(s.tx, s.tz));
    const oldCity = s.halfWidth < 6.4;
    for (const side of [-1, 1]) {
      const depth = oldCity ? 8 + rand() * 5 : 10 + rand() * 8;
      const width = oldCity ? 7 + rand() * 4 : 9 + rand() * 7;
      const height = oldCity ? 7 + rand() * 6 : 6 + rand() * 10;
      const laneOffset = s.halfWidth + KERB_WIDTH + 3.2 + rand() * 1.6;
      const centreX = side * (laneOffset + depth / 2);
      if (!clearOfRoad(frame, [[centreX, 0], [centreX, width / 2 + 1], [centreX, -width / 2 - 1]], s.arc)) {
        continue;
      }
      const centre = localToWorld(frame, centreX, 0);
      if (hasLandmarkClose(centre.x, centre.z)) continue;

      const pick = rand();
      const wallBucket = oldCity
        ? pick < 0.4 ? blueBucket : pick < 0.7 ? darkBucket : pick < 0.9 ? plasterBucket : sandstoneBucket
        : pick < 0.45 ? sandstoneBucket : pick < 0.75 ? darkBucket : pick < 0.9 ? plasterBucket : blueBucket;
      box(wallBucket, frame, centreX, height / 2, 0, depth, height, width);
      box(darkBucket, frame, centreX, height + 0.24, 0, depth + 0.5, 0.48, width + 0.5);

      const facadeX = centreX - side * (depth / 2 + 0.05);
      box(plasterBucket, frame, facadeX, height * 0.42, 0, 0.3, 0.5, width * 0.9);
      box(woodBucket, frame, facadeX - side * 0.4, 1.5, -width * 0.2, 1.6, 2.9, 1.3);

      const balconies = 1 + Math.floor(rand() * 2);
      for (let b = 0; b < balconies; b++) {
        const by = Math.min(height - 1.6, 4 + rand() * Math.max(1, height - 6));
        const bz = (rand() - 0.5) * width * 0.6;
        box(woodBucket, frame, facadeX - side * 0.55, by, bz, 1.4, 1.6, 1.8);
        box(darkBucket, frame, facadeX - side * 0.62, by + 0.85, bz, 1.8, 0.2, 2.15);
        box(windowBucket, frame, facadeX - side * 1, by + 0.05, bz, 0.14, 0.95, 1.15);
      }

      const cols = Math.max(2, Math.round(width / 3.6));
      for (let c = 0; c < cols; c++) {
        const wz = -width / 2 + (width / cols) * (c + 0.5);
        for (let r = 0; r < 2; r++) {
          if (rand() < 0.28) continue;
          const wy = 2.1 + r * 3.1 + rand() * 0.4;
          if (wy > height - 1) continue;
          box(windowBucket, frame, facadeX - side * 0.12, wy, wz, 0.16, 1.2, 0.9);
          box(darkBucket, frame, facadeX - side * 0.1, wy + 0.75, wz, 0.22, 0.18, 1.1);
        }
      }

      if (height > 10 && rand() < 0.55) {
        const cx = centreX + (rand() - 0.5) * depth * 0.35;
        const cz = (rand() - 0.5) * width * 0.35;
        for (const [dx, dz] of [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ]) {
          box(darkBucket, frame, cx + dx, height + 1.3, cz + dz, 0.3, 2.4, 0.3);
        }
        box(darkBucket, frame, cx, height + 2.6, cz, 2.8, 0.3, 2.8);
        goldBucket.add(UNIT_DOME, frame.clone().multiply(compose([cx, height + 2.7, cz], [2.5, 2.8, 2.5])));
      }

      if (rand() < 0.3) {
        clothBucket.add(
          UNIT_BOX,
          frame.clone().multiply(compose([facadeX - side * 0.9, 3.4, 0], [1.9, 0.12, width * 0.7])),
        );
      }
    }
  }

  // ---------- street furniture --------------------------------------------
  for (let arc = 26, i = 0; arc < track.length - 14; arc += 34, i++) {
    const s = track.atArc(arc);
    const frame = frameAt(s.x, s.z, Math.atan2(s.tx, s.tz));
    const side = i % 2 === 0 ? 1 : -1;
    const x = side * (s.halfWidth + KERB_WIDTH + 0.6);
    box(metalBucket, frame, x, 3.4, 0, 0.16, 6.8, 0.16);
    box(metalBucket, frame, x - side * 0.7, 6.7, 0, 1.4, 0.14, 0.14);
    metalBucket.add(UNIT_SPHERE, frame.clone().multiply(compose([x - side * 1.35, 6.5, 0], [0.46, 0.46, 0.46])));
    windowBucket.add(UNIT_SPHERE, frame.clone().multiply(compose([x - side * 1.35, 6.5, 0], [0.36, 0.36, 0.36])));
  }

  // power poles with sagging wires
  for (let arc = 40, i = 0; arc < track.length - 20; arc += 46, i++) {
    const s = track.atArc(arc);
    const frame = frameAt(s.x, s.z, Math.atan2(s.tx, s.tz));
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (s.halfWidth + KERB_WIDTH + 2.4);
    box(woodBucket, frame, x, 5, 0, 0.3, 10, 0.3);
    box(metalBucket, frame, x, 9.4, 0, 2.6, 0.12, 0.12);
    box(metalBucket, frame, x, 8.2, 0, 3.4, 0.1, 0.1);
  }

  for (let arc = 34; arc < track.length - 24; arc += 52) {
    const s = track.atArc(arc + rand() * 8);
    const frame = frameAt(s.x, s.z, Math.atan2(s.tx, s.tz));
    const side = rand() < 0.5 ? 1 : -1;
    const x = side * (s.halfWidth + KERB_WIDTH + 4.5 + rand() * 3);
    const h = 3.6 + rand() * 2;
    box(woodBucket, frame, x, h / 2, 0, 0.36, h, 0.36);
    treeBucket.add(UNIT_SPHERE, frame.clone().multiply(compose([x, h + 1, 0], [4.6, 2.6, 4.6])));
    treeBucket.add(UNIT_SPHERE, frame.clone().multiply(compose([x + 0.8, h + 1.9, 0.6], [2.8, 1.9, 2.8])));
  }

  // parked autos & cows (cows are solid obstacles — this is Bikaner)
  for (const [arcFrac, laneOffset, kind] of [
    [0.06, 1, 'auto'],
    [0.21, -1, 'auto'],
    [0.34, 1, 'cow'],
    [0.47, -1, 'cow'],
    [0.63, 1, 'auto'],
    [0.72, -1, 'cow'],
    [0.88, 0.6, 'cow'],
  ] as [number, number, 'auto' | 'cow'][]) {
    const arc = arcFrac * track.length;
    const s = track.atArc(arc);
    const frame = frameAt(s.x, s.z, Math.atan2(s.tx, s.tz));
    if (kind === 'auto') {
      const lateral = laneOffset * (s.halfWidth - 2.6);
      box(clothBucket, frame, lateral, 0.8, 0, 1.3, 0.9, 2.4);
      box(metalBucket, frame, lateral, 1.6, -0.2, 1.2, 0.7, 1.4);
      obstacles.push({ x: s.x + s.rx * lateral, z: s.z + s.rz * lateral, radius: 1.9 });
    } else {
      const lateral = laneOffset * (s.halfWidth - 3.2);
      const cow = frame.clone().multiply(compose([lateral, 0, 0], [1, 1, 1], rand()));
      livestockBucket.add(UNIT_SPHERE, cow.clone().multiply(compose([0, 1.5, 0], [2.6, 1.3, 1.2])));
      livestockBucket.add(UNIT_BOX, cow.clone().multiply(compose([1.35, 2, 0], [1.1, 0.5, 0.5])));
      livestockBucket.add(UNIT_BOX, cow.clone().multiply(compose([1.85, 2.6, 0], [0.5, 0.9, 0.9])));
      for (const [lx, lz] of [
        [-0.8, -0.4],
        [-0.8, 0.4],
        [0.8, -0.4],
        [0.8, 0.4],
      ]) {
        livestockBucket.add(UNIT_BOX, cow.clone().multiply(compose([lx, 0.6, lz], [0.22, 1.2, 0.22])));
      }
      obstacles.push({ x: s.x + s.rx * lateral, z: s.z + s.rz * lateral, radius: 1.8 });
    }
  }

  // ---------- terrain, dunes and sky --------------------------------------
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), sandLight);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.14;
  floor.receiveShadow = true;
  group.add(floor);

  for (let i = 0; i < 40; i++) {
    const angle = (i / 40) * Math.PI * 2 + rand() * 0.08;
    const radius = 460 + rand() * 460;
    const dune = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), sand);
    const size = 80 + rand() * 120;
    dune.scale.set(size, size * (0.14 + rand() * 0.12), size * 0.8);
    dune.position.set(Math.cos(angle) * radius, -0.4, Math.sin(angle) * radius);
    dune.rotation.y = rand() * Math.PI;
    dune.matrixAutoUpdate = false;
    dune.updateMatrix();
    group.add(dune);
  }

  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 8;
  skyCanvas.height = 256;
  const ctx = skyCanvas.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0, 0, 0, 256);
  gradient.addColorStop(0, '#27507c');
  gradient.addColorStop(0.34, '#6d9ac4');
  gradient.addColorStop(0.6, '#d8bb95');
  gradient.addColorStop(0.8, '#f1ca98');
  gradient.addColorStop(1, '#e6b781');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 8, 256);
  const skyTexture = new THREE.CanvasTexture(skyCanvas);
  skyTexture.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1800, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTexture, side: THREE.BackSide, depthWrite: false, fog: false }),
  );
  sky.name = 'sky';
  group.add(sky);

  // ---------- merge --------------------------------------------------------
  const add = (bucket: MeshBucket, material: THREE.Material, name: string, cast = true): void => {
    const mesh = bucket.toMesh(material, name, cast);
    if (mesh) group.add(mesh);
  };
  add(roadBucket, asphalt, 'road', false);
  add(paintBucket, paint, 'road-paint', false);
  add(kerbBucket, kerbMat, 'kerbBucket', false);
  add(sidewalkBucket, paving, 'sidewalkBucket', false);
  add(redBucket, redSandstone, 'junagarh');
  add(sandstoneBucket, sandstone, 'havelis-sandstone');
  add(darkBucket, sandstoneDark, 'havelis-terracotta');
  add(plasterBucket, cream, 'plasterBucket');
  add(blueBucket, bluePlaster, 'havelis-blueBucket');
  add(whiteBucket, whitewash, 'temples');
  add(woodBucket, timber, 'timber');
  add(windowBucket, glass, 'windowBucket', false);
  add(goldBucket, gold, 'domes');
  add(metalBucket, metal, 'metal');
  add(treeBucket, foliage, 'treeBucket');
  add(livestockBucket, sandstoneDark, 'livestock');
  add(clothBucket, clothRed, 'awnings');

  return { group, obstacles, landmarks: landmarkMarkers };
}
