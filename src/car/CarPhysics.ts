import * as THREE from 'three';
import type { Track } from '../world/track';

export interface CarInput {
  throttle: number;
  brake: number;
  steer: number;
  drift: boolean;
  nitro: boolean;
}

export interface Obstacle {
  x: number;
  z: number;
  radius: number;
}

const ENGINE_ACCEL = 17;
const BOOST_ACCEL = 26;
const BRAKE_FORCE = 36;
const MAX_SPEED = 47;
const MAX_BOOST_SPEED = 63;
const REVERSE_SPEED = -13;
export const CAR_HALF_WIDTH = 0.95;
export const CAR_RADIUS = 1.15;

/**
 * Arcade grip/slip physics with a soft wall constraint that follows the real
 * street width, plus circular obstacles (roundabout island, cows, parked autos).
 */
export class CarPhysics {
  readonly position = new THREE.Vector2();
  readonly velocity = new THREE.Vector2();
  heading = 0;
  forwardSpeed = 0;
  lateralSpeed = 0;
  speedKmh = 0;
  arc = 0;
  lateralOffset = 0;
  halfWidth = 8;
  nitro = 1;
  boosting = false;
  drifting = false;
  scraping = false;
  hitObstacle = false;
  private hint = 0;
  private obstacles: Obstacle[] = [];

  constructor(private readonly track: Track) {
    this.reset();
  }

  setObstacles(obstacles: Obstacle[]): void {
    this.obstacles = obstacles;
  }

  reset(): void {
    const start = this.track.start;
    this.position.set(start.x, start.z);
    this.heading = Math.atan2(start.tx, start.tz);
    this.velocity.set(0, 0);
    this.forwardSpeed = 0;
    this.lateralSpeed = 0;
    this.speedKmh = 0;
    this.arc = 0;
    this.lateralOffset = 0;
    this.halfWidth = start.halfWidth;
    this.nitro = 1;
    this.boosting = false;
    this.drifting = false;
    this.scraping = false;
    this.hint = 0;
  }

  get forwardX(): number {
    return Math.sin(this.heading);
  }

  get forwardZ(): number {
    return Math.cos(this.heading);
  }

  update(dt: number, input: CarInput): void {
    const fx = this.forwardX;
    const fz = this.forwardZ;
    const rx = Math.cos(this.heading);
    const rz = -Math.sin(this.heading);

    let vF = this.velocity.x * fx + this.velocity.y * fz;
    let vL = this.velocity.x * rx + this.velocity.y * rz;

    if (input.throttle > 0) {
      vF += ENGINE_ACCEL * input.throttle * dt * (1 - Math.min(1, Math.abs(vF) / MAX_SPEED) * 0.75);
    }
    if (input.brake > 0) {
      if (vF > 0.6) vF -= BRAKE_FORCE * input.brake * dt;
      else vF = Math.max(REVERSE_SPEED, vF - 11 * input.brake * dt);
    }

    const roll = 1.4 * dt + Math.abs(vF) * 0.03 * dt;
    vF -= Math.sign(vF) * Math.min(Math.abs(vF), roll);

    this.boosting = input.nitro && this.nitro > 0.02 && vF > 2;
    if (this.boosting) {
      vF += BOOST_ACCEL * dt;
      this.nitro = Math.max(0, this.nitro - dt * 0.33);
    } else {
      this.nitro = Math.min(1, this.nitro + dt * 0.09);
    }

    const topSpeed = this.boosting ? MAX_BOOST_SPEED : MAX_SPEED;
    vF = THREE.MathUtils.clamp(vF, REVERSE_SPEED, topSpeed);

    const grip = input.drift ? 2.1 : Math.abs(vF) > 28 ? 5.2 : 9.5;
    vL *= Math.exp(-grip * dt);
    if (input.drift) vF *= Math.exp(-0.1 * dt);

    const speedFactor = THREE.MathUtils.clamp(Math.abs(vF) / 12, 0, 1);
    const highSpeedDamp = 1 - Math.min(Math.abs(vF) / 105, 0.52);
    this.heading += input.steer * 2.05 * speedFactor * highSpeedDamp * Math.sign(vF || 1) * dt;
    if (input.drift) this.heading += input.steer * 0.55 * speedFactor * dt;

    this.velocity.set(fx * vF + rx * vL, fz * vF + rz * vL);
    this.position.x += this.velocity.x * dt;
    this.position.y += this.velocity.y * dt;

    this.hitObstacle = false;

    // ---- track limits (width changes with the street) ---------------------
    const proj = this.track.project(this.position.x, this.position.y, this.hint);
    this.hint = proj.index;
    this.arc = proj.arc;
    this.lateralOffset = proj.lateral;
    this.halfWidth = proj.sample.halfWidth;

    const limit = proj.sample.halfWidth - CAR_HALF_WIDTH;
    this.scraping = false;
    if (Math.abs(proj.lateral) > limit) {
      const sign = Math.sign(proj.lateral);
      const s = proj.sample;
      const push = proj.lateral - sign * limit;
      this.position.x -= s.rx * push;
      this.position.y -= s.rz * push;

      const outward = this.velocity.x * s.rx + this.velocity.y * s.rz;
      if (outward * sign > 0) {
        this.velocity.x -= s.rx * outward * 1.35;
        this.velocity.y -= s.rz * outward * 1.35;
      }
      const scrub = 1 - Math.min(0.6, Math.abs(outward) * 0.05);
      this.velocity.x *= scrub;
      this.velocity.y *= scrub;
      this.scraping = Math.abs(outward) > 4;
    }

    // ---- solid obstacles --------------------------------------------------
    for (const obstacle of this.obstacles) {
      const dx = this.position.x - obstacle.x;
      const dz = this.position.y - obstacle.z;
      const minDist = obstacle.radius + CAR_RADIUS;
      const dist = Math.hypot(dx, dz);
      if (dist < minDist && dist > 0.0001) {
        const nx = dx / dist;
        const nz = dz / dist;
        this.position.x = obstacle.x + nx * minDist;
        this.position.y = obstacle.z + nz * minDist;
        const into = this.velocity.x * nx + this.velocity.y * nz;
        if (into < 0) {
          this.velocity.x -= nx * into * 1.5;
          this.velocity.y -= nz * into * 1.5;
        }
        this.velocity.multiplyScalar(0.55);
        this.hitObstacle = true;
        this.scraping = true;
      }
    }

    const nfx = this.forwardX;
    const nfz = this.forwardZ;
    this.forwardSpeed = this.velocity.x * nfx + this.velocity.y * nfz;
    this.lateralSpeed = this.velocity.x * Math.cos(this.heading) - this.velocity.y * Math.sin(this.heading);
    this.speedKmh = this.velocity.length() * 3.6;
    this.drifting = Math.abs(this.lateralSpeed) > 4.5 && this.speedKmh > 45;
  }
}
