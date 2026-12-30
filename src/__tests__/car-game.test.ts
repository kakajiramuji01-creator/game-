import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Track, ROUTE } from '../world/track';
import { CarPhysics, CAR_HALF_WIDTH, type CarInput } from '../car/CarPhysics';
import { RaceSystem, RACE_MODES } from '../race/RaceSystem';
import { buildWorld } from '../world/city';

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function autopilot(track: Track, car: CarPhysics): CarInput {
  const proj = track.project(car.position.x, car.position.y);
  const target = track.atArc(proj.arc + 16);
  const desired = Math.atan2(target.x - car.position.x, target.z - car.position.y);
  const diff = wrapAngle(desired - car.heading);
  return {
    throttle: 1,
    brake: 0,
    steer: Math.max(-1, Math.min(1, diff * 2.4)),
    drift: false,
    nitro: Math.abs(diff) < 0.08,
  };
}

const canvasStub = {
  width: 0,
  height: 0,
  getContext: () => ({
    fillStyle: '',
    font: '',
    textAlign: '',
    lineJoin: '',
    lineWidth: 1,
    strokeStyle: '',
    createLinearGradient: () => ({ addColorStop: () => {} }),
    fillRect: () => {},
    strokeRect: () => {},
    fillText: () => {},
    measureText: () => ({ width: 10 }),
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    closePath: () => {},
    stroke: () => {},
    fill: () => {},
    arc: () => {},
    drawImage: () => {},
    clearRect: () => {},
    save: () => {},
    restore: () => {},
    translate: () => {},
    rotate: () => {},
  }),
};

describe('Bikaner route', () => {
  const track = new Track();

  it('follows the real old-city loop and is a sensible length', () => {
    expect(track.length).toBeGreaterThan(2000);
    expect(track.length).toBeLessThan(3000);
    expect(track.sectors).toHaveLength(ROUTE.length);
    const names = track.sectors.map((s) => s.name);
    expect(names).toContain('Kote Gate');
    expect(names).toContain('Bikaner Junction');
    expect(names).toContain('Sadul Singh Circle');
  });

  it('samples evenly and keeps sectors in order', () => {
    const gaps = track.samples.map((s, i) => {
      const next = track.samples[(i + 1) % track.samples.length];
      return Math.hypot(next.x - s.x, next.z - s.z);
    });
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    expect(mean).toBeCloseTo(track.length / track.samples.length, 1);

    for (let i = 1; i < track.sectors.length; i++) {
      expect(track.sectors[i].from).toBeGreaterThan(track.sectors[i - 1].from);
    }
  });

  it('narrows through the old city and widens at the roundabout', () => {
    const oldCity = track.sectorAt(track.length * 0.78);
    expect(Math.min(...track.samples.map((s) => s.halfWidth))).toBeLessThan(6);
    expect(Math.max(...track.samples.map((s) => s.halfWidth))).toBeGreaterThan(11);
    expect(oldCity.name.length).toBeGreaterThan(0);
  });

  it('projects positions back onto the centre line', () => {
    for (const fraction of [0, 0.17, 0.4, 0.66, 0.91]) {
      const s = track.atArc(track.length * fraction);
      const offset = Math.min(3, s.halfWidth - 1);
      const proj = track.project(s.x + s.rx * offset, s.z + s.rz * offset);
      expect(proj.lateral).toBeCloseTo(offset, 0);
      expect(proj.arc).toBeCloseTo(track.length * fraction, 0);
    }
  });
});

describe('car physics', () => {
  const track = new Track();

  it('stays inside the street width and completes a lap under autopilot', () => {
    const car = new CarPhysics(track);
    const dt = 1 / 60;
    let maxOverhang = 0;
    let maxKmh = 0;
    let laps = 0;
    let lastArc = car.arc;

    for (let step = 0; step < 60 * 150; step++) {
      car.update(dt, autopilot(track, car));
      const proj = track.project(car.position.x, car.position.y);
      maxOverhang = Math.max(maxOverhang, Math.abs(proj.lateral) - proj.sample.halfWidth);
      maxKmh = Math.max(maxKmh, car.speedKmh);
      let delta = proj.arc - lastArc;
      if (delta < -track.length / 2) {
        delta += track.length;
        laps++;
      }
      lastArc = proj.arc;
      if (laps > 0) break;
    }

    expect(maxOverhang).toBeLessThanOrEqual(0.02);
    expect(maxKmh).toBeGreaterThan(90);
    expect(laps).toBe(1);
  });

  it('pushes the car out of solid obstacles like the roundabout island', () => {
    const car = new CarPhysics(track);
    const start = track.start;
    car.setObstacles([{ x: start.x + start.rx * 2, z: start.z + start.rz * 2, radius: 3 }]);
    car.update(1 / 60, { throttle: 1, brake: 0, steer: 0, drift: false, nitro: false });
    const distance = Math.hypot(car.position.x - (start.x + start.rx * 2), car.position.y - (start.z + start.rz * 2));
    expect(distance).toBeGreaterThanOrEqual(3 + 1.1);
  });

  it('drains NOS under boost and refills it afterwards', () => {
    const car = new CarPhysics(track);
    const dt = 1 / 60;
    car.update(dt, { throttle: 1, brake: 0, steer: 0, drift: false, nitro: false });
    for (let i = 0; i < 90; i++) car.update(dt, { throttle: 1, brake: 0, steer: 0, drift: false, nitro: true });
    const drained = car.nitro;
    expect(drained).toBeLessThan(0.8);
    for (let i = 0; i < 120; i++) car.update(dt, { throttle: 1, brake: 0, steer: 0, drift: false, nitro: false });
    expect(car.nitro).toBeGreaterThan(drained);
  });

  it('never lets the car sit outside the kerb after a wall scrape', () => {
    const car = new CarPhysics(track);
    const dt = 1 / 60;
    for (let i = 0; i < 60 * 20; i++) {
      car.update(dt, { throttle: 1, brake: 0, steer: 1, drift: false, nitro: false });
      const proj = track.project(car.position.x, car.position.y);
      expect(Math.abs(proj.lateral)).toBeLessThanOrEqual(Math.max(0.1, proj.sample.halfWidth - CAR_HALF_WIDTH + 0.05));
    }
  });
});

describe('race system', () => {
  const track = new Track();

  it('counts laps, sectors and finishes after the configured lap count', () => {
    const race = new RaceSystem(track, 'quick', { bestLap: 0, bestRace: 0 });
    race.start(0);
    const laps = RACE_MODES.quick.laps;
    const events: string[] = [];
    let time = 0;
    for (let lap = 0; lap < laps + 1; lap++) {
      for (let a = 0; a < track.length; a += 12) {
        time += 16;
        const event = race.update(a, time);
        if (event) events.push(event.type);
      }
    }
    expect(events).toContain('finish');
    expect(race.finished).toBe(true);
    expect(race.totalTime).toBeGreaterThan(0);
    expect(race.bestLap).toBeGreaterThan(0);
  });

  it('reports sector names as the car moves around the loop', () => {
    const race = new RaceSystem(track, 'quick', { bestLap: 0, bestRace: 0 });
    race.start(0);
    const seen = new Set<string>();
    for (let a = 0; a < track.length; a += 20) {
      race.update(a, a * 20);
      seen.add(race.snapshot(a * 20).sectorName);
    }
    expect(seen.size).toBeGreaterThan(5);
  });

  it('does not time free roam', () => {
    const race = new RaceSystem(track, 'freeroam', { bestLap: 0, bestRace: 0 });
    race.start(0);
    let finished = false;
    for (let a = 0; a < track.length * 2; a += 25) {
      const event = race.update(a % track.length, a * 30);
      if (event?.type === 'finish') finished = true;
    }
    expect(finished).toBe(false);
    expect(race.snapshot(1000).totalLaps).toBe(0);
  });
});

describe('Bikaner world', () => {
  it('merges the city, keeps real landmarks and exposes obstacles', async () => {
    const original = (globalThis as { document?: unknown }).document;
    (globalThis as { document?: unknown }).document = {
      createElement: (tag: string) => (tag === 'canvas' ? { ...canvasStub } : {}),
    };
    try {
      const track = new Track();
      const world = buildWorld(track);
      expect(world.landmarks.map((l) => l.id)).toEqual(
        expect.arrayContaining(['junagarh', 'kote', 'station', 'sadul']),
      );
      expect(world.obstacles.length).toBeGreaterThan(3);
      expect(world.group.getObjectByName('road')).toBeTruthy();
      expect(world.group.getObjectByName('junagarh')).toBeTruthy();
      expect(world.group.getObjectByName('sky')).toBeTruthy();

      let meshes = 0;
      world.group.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) meshes++;
      });
      expect(meshes).toBeGreaterThan(20);
    } finally {
      (globalThis as { document?: unknown }).document = original;
    }
  });
});

describe('pause handling', () => {
  const track = new Track();

  it('freezes the lap clock while paused and shifts it on resume', () => {
    const race = new RaceSystem(track, 'timetrial', { bestLap: 0, bestRace: 0 });
    race.start(0);
    race.update(200, 4000);
    const before = race.snapshot(4000).lapTime;
    race.pause(4000);
    // time passes while paused
    const paused = race.snapshot(30000);
    expect(paused.running).toBe(false);
    race.resume(30000);
    const after = race.snapshot(30000).lapTime;
    expect(after).toBeCloseTo(before, -2);
    expect(race.paused).toBe(false);
  });
});
