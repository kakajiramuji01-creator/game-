import * as THREE from 'three';

/**
 * The circuit follows the real streets around Bikaner's walled old city:
 * Station Road → Bikaner Junction → Jaipur Road → Junagarh Fort (Suraj Pol) →
 * Sadul Singh Circle → Museum Road → Shiv Bari → Bhandasar → Rampuria Havelis →
 * Kote Gate → back to Station Road.
 *
 * Landmark coordinates are the real lat/lon of the monuments, projected to a
 * metres-based game world (1 unit = 1 m) at 0.4× the real distance so a lap
 * stays a sensible length.
 */

export const WORLD_SCALE = 0.4;
export const MAP_CENTER = { lat: 28.023, lon: 73.316 };
export const KERB_WIDTH = 1.4;

const METERS_PER_DEG_LAT = 110574;
const METERS_PER_DEG_LON = 98290;

export function latLonToWorld(lat: number, lon: number): { x: number; z: number } {
  return {
    x: (lon - MAP_CENTER.lon) * METERS_PER_DEG_LON * WORLD_SCALE,
    z: -(lat - MAP_CENTER.lat) * METERS_PER_DEG_LAT * WORLD_SCALE,
  };
}

export interface RouteNode {
  name: string;
  x: number;
  z: number;
  /** Half width of the carriageway here (metres). Old-city lanes are tight. */
  half: number;
  note?: string;
}

export const ROUTE: RouteNode[] = [
  { name: 'Station Road', x: -165, z: 336, half: 8.6, note: 'Start / finish straight' },
  { name: 'Bikaner Junction', x: 12, z: 367, half: 8.2, note: 'Railway station forecourt' },
  { name: 'Station Road East', x: 204, z: 301, half: 8.6 },
  { name: 'Jaipur Road', x: 330, z: 180, half: 9 },
  { name: 'Junagarh South East', x: 390, z: 95, half: 9 },
  { name: 'Suraj Pol Approach', x: 300, z: 45, half: 7 },
  { name: 'Suraj Pol', x: 215, z: 35, half: 5.6, note: 'Hugging the fort wall' },
  { name: 'Fort North East', x: 208, z: -45, half: 6.2 },
  { name: 'Junagarh North', x: 120, z: -80, half: 6.6 },
  { name: 'Sadul Singh Circle', x: 0, z: -60, half: 13, note: 'Roundabout' },
  { name: 'Museum Road', x: -165, z: -235, half: 8 },
  { name: 'Shiv Bari', x: -362, z: -301, half: 6 },
  { name: 'Bhandasar', x: -480, z: -97, half: 5.2, note: 'Narrow old-city lane' },
  { name: 'Rampuria Haveli', x: -460, z: 102, half: 5, note: 'Haveli lanes' },
  { name: 'Kote Gate', x: -322, z: 270, half: 4.6, note: 'Triple gateway' },
];

export interface Sector {
  index: number;
  name: string;
  note?: string;
  from: number;
  to: number;
}

export interface TrackSample {
  x: number;
  z: number;
  tx: number;
  tz: number;
  rx: number;
  rz: number;
  arc: number;
  halfWidth: number;
}

export interface Projection {
  index: number;
  arc: number;
  lateral: number;
  sample: TrackSample;
}

const SAMPLE_COUNT = 1600;

export class Track {
  readonly curve: THREE.CatmullRomCurve3;
  readonly samples: TrackSample[] = [];
  readonly sectors: Sector[] = [];
  readonly nodeArcs: number[] = [];
  readonly length: number;

  constructor() {
    this.curve = new THREE.CatmullRomCurve3(
      ROUTE.map((node) => new THREE.Vector3(node.x, 0, node.z)),
      true,
      'centripetal',
    );
    this.length = this.curve.getLength();
    const spaced = this.curve.getSpacedPoints(SAMPLE_COUNT);

    const positions: { x: number; z: number; tx: number; tz: number; rx: number; rz: number }[] = [];
    for (let i = 0; i < SAMPLE_COUNT; i++) {
      const prev = spaced[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
      const next = spaced[(i + 1) % SAMPLE_COUNT];
      const dx = next.x - prev.x;
      const dz = next.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      positions.push({
        x: spaced[i].x,
        z: spaced[i].z,
        tx: dx / len,
        tz: dz / len,
        rx: dz / len,
        rz: -dx / len,
      });
    }

    // width profile from the route nodes (then smoothed so edges stay drivable)
    const nodeArcs = ROUTE.map((node) => {
      let best = 0;
      let bestDist = Infinity;
      positions.forEach((p, i) => {
        const d = (p.x - node.x) ** 2 + (p.z - node.z) ** 2;
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      });
      return (best / SAMPLE_COUNT) * this.length;
    });
    this.nodeArcs = nodeArcs;

    const widths = new Float32Array(SAMPLE_COUNT);
    for (let i = 0; i < SAMPLE_COUNT; i++) {
      const arc = (i / SAMPLE_COUNT) * this.length;
      let seg = ROUTE.length - 1;
      for (let n = 0; n < ROUTE.length; n++) {
        const from = nodeArcs[n];
        const to = n + 1 < nodeArcs.length ? nodeArcs[n + 1] : this.length;
        if (arc >= from && arc < to) {
          seg = n;
          break;
        }
      }
      const from = nodeArcs[seg];
      const to = seg + 1 < nodeArcs.length ? nodeArcs[seg + 1] : this.length;
      const t = to > from ? (arc - from) / (to - from) : 0;
      const a = ROUTE[seg].half;
      const b = seg + 1 < ROUTE.length ? ROUTE[seg + 1].half : ROUTE[0].half;
      widths[i] = a + (b - a) * THREE.MathUtils.smoothstep(t, 0, 1);
    }
    for (let pass = 0; pass < 3; pass++) {
      const copy = Float32Array.from(widths);
      const reach = 6;
      for (let i = 0; i < SAMPLE_COUNT; i++) {
        let sum = 0;
        for (let k = -reach; k <= reach; k++) sum += copy[(i + k + SAMPLE_COUNT) % SAMPLE_COUNT];
        widths[i] = sum / (reach * 2 + 1);
      }
    }

    for (let i = 0; i < SAMPLE_COUNT; i++) {
      this.samples.push({
        ...positions[i],
        arc: (i / SAMPLE_COUNT) * this.length,
        halfWidth: widths[i],
      });
    }

    for (let n = 0; n < ROUTE.length; n++) {
      this.sectors.push({
        index: n,
        name: ROUTE[n].name,
        note: ROUTE[n].note,
        from: nodeArcs[n],
        to: n + 1 < nodeArcs.length ? nodeArcs[n + 1] : this.length,
      });
    }
  }

  get start(): TrackSample {
    return this.samples[0];
  }

  indexForArc(arc: number): number {
    const wrapped = ((arc % this.length) + this.length) % this.length;
    return Math.min(SAMPLE_COUNT - 1, Math.floor((wrapped / this.length) * SAMPLE_COUNT));
  }

  atArc(arc: number): TrackSample {
    const wrapped = ((arc % this.length) + this.length) % this.length;
    const raw = (wrapped / this.length) * SAMPLE_COUNT;
    const i = Math.floor(raw) % SAMPLE_COUNT;
    const j = (i + 1) % SAMPLE_COUNT;
    const f = raw - Math.floor(raw);
    const a = this.samples[i];
    const b = this.samples[j];
    return {
      x: a.x + (b.x - a.x) * f,
      z: a.z + (b.z - a.z) * f,
      tx: a.tx + (b.tx - a.tx) * f,
      tz: a.tz + (b.tz - a.tz) * f,
      rx: a.rx + (b.rx - a.rx) * f,
      rz: a.rz + (b.rz - a.rz) * f,
      arc: wrapped,
      halfWidth: a.halfWidth + (b.halfWidth - a.halfWidth) * f,
    };
  }

  project(x: number, z: number, hint = -1): Projection {
    let bestIndex = 0;
    let bestDist = Infinity;
    const radius = hint < 0 ? SAMPLE_COUNT / 2 : 60;
    const start = hint < 0 ? 0 : hint - radius;

    for (let k = 0; k < (hint < 0 ? SAMPLE_COUNT : radius * 2); k++) {
      const i = (((start + k) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
      const s = this.samples[i];
      const d = (x - s.x) ** 2 + (z - s.z) ** 2;
      if (d < bestDist) {
        bestDist = d;
        bestIndex = i;
      }
    }

    const s = this.samples[bestIndex];
    const lateral = (x - s.x) * s.rx + (z - s.z) * s.rz;
    return { index: bestIndex, arc: s.arc, lateral, sample: s };
  }

  sectorAt(arc: number): Sector {
    const wrapped = ((arc % this.length) + this.length) % this.length;
    for (const sector of this.sectors) {
      const to = sector.to > sector.from ? sector.to : this.length;
      if (wrapped >= sector.from && wrapped < to) return sector;
    }
    return this.sectors[0];
  }

  minimapPoints(): { xs: number[]; zs: number[]; minX: number; minZ: number; scale: number } {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const s of this.samples) {
      minX = Math.min(minX, s.x);
      maxX = Math.max(maxX, s.x);
      minZ = Math.min(minZ, s.z);
      maxZ = Math.max(maxZ, s.z);
    }
    const size = Math.max(maxX - minX, maxZ - minZ) || 1;
    return { xs: this.samples.map((s) => s.x), zs: this.samples.map((s) => s.z), minX, minZ, scale: size };
  }
}

export interface LandmarkSpec {
  id: string;
  name: string;
  subtitle: string;
  kind: 'fort' | 'gate' | 'haveli' | 'temple' | 'museum' | 'station' | 'circle' | 'bazaar';
  lat: number;
  lon: number;
  /** Optional extra yaw (radians). */
  yaw?: number;
}

/** Real monuments of Bikaner, placed from their actual coordinates. */
export const LANDMARKS: LandmarkSpec[] = [
  { id: 'junagarh', name: 'Junagarh Fort', subtitle: 'Chintamani · 1589', kind: 'fort', lat: 28.0222, lon: 73.3196 },
  { id: 'kote', name: 'Kote Gate', subtitle: 'Old city gateway', kind: 'gate', lat: 28.0169, lon: 73.3078 },
  { id: 'station', name: 'Bikaner Junction', subtitle: 'BKN · North Western Railway', kind: 'station', lat: 28.0147, lon: 73.3163 },
  { id: 'sadul', name: 'Sadul Singh Circle', subtitle: 'City centre', kind: 'circle', lat: 28.0243, lon: 73.316 },
  { id: 'museum', name: 'Ganga Golden Jubilee Museum', subtitle: 'Est. 1937', kind: 'museum', lat: 28.0278, lon: 73.3122 },
  { id: 'shivbari', name: 'Shiv Bari Temple', subtitle: 'Shiva · 19th c.', kind: 'temple', lat: 28.0298, lon: 73.3068 },
  { id: 'bhandasar', name: 'Bhandasar Jain Temple', subtitle: '1486 · ghee foundation', kind: 'temple', lat: 28.0252, lon: 73.3038 },
  { id: 'rampuria', name: 'Rampuria Havelis', subtitle: 'Joshiwara · 15th c.', kind: 'haveli', lat: 28.0207, lon: 73.3043 },
  { id: 'bazaar', name: 'Bhujia Bazaar', subtitle: 'Bikaneri bhujia', kind: 'bazaar', lat: 28.0175, lon: 73.3092 },
];
