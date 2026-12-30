import { describe, expect, it } from 'vitest';
import { CarController, type CarInput } from '../car/CarController';
import { ROAD_HALF_WIDTH, Track } from '../car/track';

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Naive autopilot: aim at a point a little further along the centre line. */
function autopilot(track: Track, controller: CarController): CarInput {
  const proj = track.project(controller.position.x, controller.position.y);
  const target = track.atArc(proj.arc + 14);
  const desired = Math.atan2(target.x - controller.position.x, target.z - controller.position.y);
  const diff = wrapAngle(desired - controller.heading);
  return {
    throttle: 1,
    brake: 0,
    steer: Math.max(-1, Math.min(1, diff * 2.4)),
    drift: false,
    nitro: Math.abs(diff) < 0.1,
  };
}

describe('Bikaner Streets track', () => {
  const track = new Track();

  it('builds a closed circuit with evenly spaced samples', () => {
    expect(track.length).toBeGreaterThan(400);
    expect(track.samples.length).toBeGreaterThan(500);
    const gaps = track.samples.map((s, i) => {
      const next = track.samples[(i + 1) % track.samples.length];
      return Math.hypot(next.x - s.x, next.z - s.z);
    });
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    expect(mean).toBeCloseTo(track.length / track.samples.length, 1);
  });

  it('projects positions back onto the centre line with the correct lateral offset', () => {
    for (const fraction of [0, 0.13, 0.41, 0.67, 0.92]) {
      const s = track.atArc(track.length * fraction);
      const offset = 3.4;
      const x = s.x + s.rx * offset;
      const z = s.z + s.rz * offset;
      const proj = track.project(x, z);
      expect(proj.lateral).toBeCloseTo(offset, 0);
      expect(proj.arc).toBeCloseTo(track.length * fraction, 0);
    }
  });

  it('keeps the car on the asphalt and completes a lap under autopilot', () => {
    const controller = new CarController(track);
    const dt = 1 / 60;
    let laps = 0;
    let lastArc = controller.arc;
    let maxKmh = 0;
    let maxLateral = 0;

    for (let step = 0; step < 60 * 120; step++) {
      controller.update(dt, autopilot(track, controller));
      const proj = track.project(controller.position.x, controller.position.y);
      maxLateral = Math.max(maxLateral, Math.abs(proj.lateral));
      maxKmh = Math.max(maxKmh, controller.speedKmh);

      let delta = proj.arc - lastArc;
      if (delta < -track.length / 2) {
        delta += track.length;
        laps++;
      }
      lastArc = proj.arc;
      if (laps > 0) expect(delta).toBeGreaterThan(-2);
    }

    expect(maxLateral).toBeLessThanOrEqual(ROAD_HALF_WIDTH + 0.05);
    expect(maxKmh).toBeGreaterThan(90);
    expect(laps).toBeGreaterThan(0);
  });

  it('drains the nitro tank while boosting and refills it afterwards', () => {
    const controller = new CarController(track);
    const dt = 1 / 60;
    controller.update(dt, { throttle: 1, brake: 0, steer: 0, drift: false, nitro: false });
    for (let i = 0; i < 90; i++) {
      controller.update(dt, { throttle: 1, brake: 0, steer: 0, drift: false, nitro: true });
    }
    const drained = controller.nitro;
    expect(drained).toBeLessThan(0.8);
    for (let i = 0; i < 120; i++) {
      controller.update(dt, { throttle: 1, brake: 0, steer: 0, drift: false, nitro: false });
    }
    expect(controller.nitro).toBeGreaterThan(drained);
  });
});

describe('Bikaner Streets scenery', () => {
  it('merges the whole city into a handful of static meshes', async () => {
    const { buildScenery } = await import('../car/scenery');
    const canvasStub = {
      width: 0,
      height: 0,
      getContext: () => ({
        fillStyle: '',
        createLinearGradient: () => ({ addColorStop: () => {} }),
        fillRect: () => {},
      }),
    };
    const original = (globalThis as { document?: unknown }).document;
    (globalThis as { document?: unknown }).document = {
      createElement: (tag: string) => (tag === 'canvas' ? canvasStub : {}),
    };
    try {
      const track = new Track();
      const group = buildScenery(track);
      const meshes = group.children.filter((child) => (child as { isMesh?: boolean }).isMesh);
      expect(meshes.length).toBeGreaterThan(8);
      for (const mesh of meshes) {
        const geometry = (mesh as unknown as { geometry: { attributes: Record<string, { count: number }> } }).geometry;
        expect(geometry.attributes.position.count).toBeGreaterThan(0);
      }
      expect(group.getObjectByName('road')).toBeTruthy();
      expect(group.getObjectByName('sky')).toBeTruthy();
      expect(group.getObjectByName('havelis-sandstone')).toBeTruthy();
    } finally {
      (globalThis as { document?: unknown }).document = original;
    }
  });
});
