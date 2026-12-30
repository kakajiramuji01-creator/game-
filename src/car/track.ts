import * as THREE from 'three';

/** Half width of the drivable asphalt in metres. */
export const ROAD_HALF_WIDTH = 7.2;
export const KERB_WIDTH = 1.5;

export interface TrackSample {
  x: number;
  z: number;
  /** Unit tangent (direction of travel). */
  tx: number;
  tz: number;
  /** Unit right vector. */
  rx: number;
  rz: number;
  /** Distance from the start line. */
  arc: number;
}

export interface Projection {
  index: number;
  arc: number;
  /** Signed distance from the centre line (+ = right of travel). */
  lateral: number;
  sample: TrackSample;
}

const SAMPLE_COUNT = 1200;

/** Closed old-city circuit, laid out in the XZ plane. */
const CONTROL_POINTS: [number, number][] = [
  // start / finish sits in the middle of the long back straight
  [-20, -96],
  [18, -98],
  [78, -76],
  [104, -26],
  [98, 34],
  [56, 74],
  [4, 86],
  [-48, 72],
  [-86, 32],
  [-98, -24],
  [-86, -64],
  [-66, -94],
];

/**
 * Procedural closed racing circuit with fast arc-length projection helpers.
 * The curve is sampled once; lateral checks reuse those samples so the
 * per-frame cost stays tiny.
 */
export class Track {
  readonly curve: THREE.CatmullRomCurve3;
  readonly samples: TrackSample[] = [];
  readonly length: number;

  constructor(points: [number, number][] = CONTROL_POINTS) {
    this.curve = new THREE.CatmullRomCurve3(
      points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
      true,
      'catmullrom',
      0.5,
    );
    this.length = this.curve.getLength();
    const spaced = this.curve.getSpacedPoints(SAMPLE_COUNT);

    for (let i = 0; i < SAMPLE_COUNT; i++) {
      const p = spaced[i];
      const prev = spaced[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
      const next = spaced[(i + 1) % SAMPLE_COUNT];
      const dx = next.x - prev.x;
      const dz = next.z - prev.z;
      const len = Math.hypot(dx, dz) || 1;
      const tx = dx / len;
      const tz = dz / len;
      this.samples.push({
        x: p.x,
        z: p.z,
        tx,
        tz,
        rx: tz,
        rz: -tx,
        arc: (i / SAMPLE_COUNT) * this.length,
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

  /** Sample (with linear interpolation between the cached samples) at an arc distance. */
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
    };
  }

  /** Nearest sample to a world position, searching around a cached index hint. */
  project(x: number, z: number, hint = -1): Projection {
    let bestIndex = 0;
    let bestDist = Infinity;
    const window = hint < 0 ? SAMPLE_COUNT / 2 : 40;
    const start = hint < 0 ? 0 : hint - window;

    for (let k = 0; k < (hint < 0 ? SAMPLE_COUNT : window * 2); k++) {
      const i = (((start + k) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
      const s = this.samples[i];
      const dx = x - s.x;
      const dz = z - s.z;
      const d = dx * dx + dz * dz;
      if (d < bestDist) {
        bestDist = d;
        bestIndex = i;
      }
    }

    const s = this.samples[bestIndex];
    const lateral = (x - s.x) * s.rx + (z - s.z) * s.rz;
    return { index: bestIndex, arc: s.arc, lateral, sample: s };
  }

  /** Polyline for the minimap, normalised into 0..1 space. */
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
    return {
      xs: this.samples.map((s) => s.x),
      zs: this.samples.map((s) => s.z),
      minX,
      minZ,
      scale: size,
    };
  }
}
