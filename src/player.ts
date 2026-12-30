import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

const WALK = 5.2;
const RUN = 8.6;
const JUMP = 7.2;
const GRAVITY = 20;

function dustTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, 'rgba(218,200,170,0.85)');
  g.addColorStop(0.5, 'rgba(196,176,145,0.35)');
  g.addColorStop(1, 'rgba(196,176,145,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

interface Dust {
  sprite: THREE.Sprite;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

// QC: per-frame scratch vectors (GC pressure kam)
const _f = new THREE.Vector3();
const _r = new THREE.Vector3();
const _move = new THREE.Vector3();

function limb(mat: THREE.Material, w: number, h: number, d: number, y: number) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.y = y;
  m.castShadow = true;
  return m;
}

export class Player {
  mesh = new THREE.Group();
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
  private controller: RAPIER.KinematicCharacterController;
  private keys = new Set<string>();

  // Animation rig
  private hips = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private legs: { hip: THREE.Group; knee: THREE.Group }[] = [];
  private arms: { shoulder: THREE.Group; elbow: THREE.Group }[] = [];
  private dust: Dust[] = [];
  private dustMap = dustTexture();

  private vel = new THREE.Vector3();
  private faceYaw = Math.PI;
  private stride = 0;
  private lastStep = 0;
  private wasGrounded = true;
  private groundTime = 0;
  private coyote = 0;
  private jumpBuffer = 0;
  private landSquash = 0;
  private t = 0;
  private isRunningNow = false;
  private groundedNow = true;
  onLand?: () => void;
  onStep?: (running: boolean) => void;
  onJump?: () => void;

  constructor(scene: THREE.Scene, world: RAPIER.World) {
    // Kinematic character controller: walls par slide, autostep (chabutra), snap-to-ground
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 1, 24),
    );
    this.collider = world.createCollider(
      RAPIER.ColliderDesc.capsule(0.55, 0.35), this.body,
    );
    this.controller = world.createCharacterController(0.02);
    this.controller.enableAutostep(0.36, 0.2, false);
    this.controller.enableSnapToGround(0.28);
    this.controller.setSlideEnabled(true);
    this.controller.setMaxSlopeClimbAngle(Math.PI / 4);

    this.buildRig();
    this.mesh.rotation.y = this.faceYaw;
    scene.add(this.mesh);

    // Footstep dust pool
    for (let i = 0; i < 24; i++) {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.dustMap, transparent: true, depthWrite: false, opacity: 0,
      }));
      sprite.visible = false;
      scene.add(sprite);
      this.dust.push({ sprite, vel: new THREE.Vector3(), life: 0, maxLife: 0.55 });
    }

    window.addEventListener('keydown', (e) => {
      if (!this.keys.has(e.code)) {
        if (e.code === 'Space') this.jumpBuffer = 0.14;
      }
      this.keys.add(e.code);
      if (e.code === 'Space') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
  }

  private buildRig() {
    const skin = new THREE.MeshStandardMaterial({ color: 0xc98d5f, roughness: 0.72 });
    const kurta = new THREE.MeshStandardMaterial({ color: 0x2f6db3, roughness: 0.82 });
    const kurtaDark = new THREE.MeshStandardMaterial({ color: 0x24558d, roughness: 0.85 });
    const dhoti = new THREE.MeshStandardMaterial({ color: 0xe8dec6, roughness: 0.9 });
    const pagdi = new THREE.MeshStandardMaterial({ color: 0xf2e3c1, roughness: 0.9 });
    const mojdi = new THREE.MeshStandardMaterial({ color: 0xd4a03c, roughness: 0.5, metalness: 0.25 });

    this.mesh.add(this.hips);
    this.hips.position.y = 0.9;

    // Kurta / torso
    this.torso = new THREE.Group();
    this.hips.add(this.torso);
    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.29, 0.62, 12), kurta);
    chest.position.y = 0.31;
    chest.castShadow = true;
    this.torso.add(chest);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.035, 6, 14), kurtaDark);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.61;
    this.torso.add(collar);
    // Kamarband (belt)
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.285, 0.07, 12), kurtaDark);
    belt.position.y = 0.03;
    this.torso.add(belt);

    // Sir + pagdi
    this.head = new THREE.Group();
    this.head.position.y = 0.73;
    this.torso.add(this.head);
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), skin);
    face.castShadow = true;
    this.head.add(face);
    const turban = new THREE.Mesh(
      new THREE.SphereGeometry(0.225, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), pagdi,
    );
    turban.position.y = 0.07;
    turban.castShadow = true;
    this.head.add(turban);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.03, 6, 16), kurtaDark);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.07;
    this.head.add(band);
    const kalgi = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.18, 6), mojdi);
    kalgi.position.set(0, 0.28, 0.05);
    this.head.add(kalgi);

    // Bazu (arms)
    for (const s of [-1, 1]) {
      const shoulder = new THREE.Group();
      shoulder.position.set(s * 0.28, 0.55, 0);
      this.torso.add(shoulder);
      shoulder.add(limb(kurta, 0.13, 0.32, 0.14, -0.16));
      const elbow = new THREE.Group();
      elbow.position.y = -0.31;
      shoulder.add(elbow);
      elbow.add(limb(kurtaDark, 0.11, 0.26, 0.12, -0.13));
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), skin);
      hand.position.y = -0.29;
      elbow.add(hand);
      this.arms.push({ shoulder, elbow });
    }

    // Taangein (legs) + mojdi
    for (const s of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(s * 0.13, -0.02, 0);
      this.hips.add(hip);
      hip.add(limb(dhoti, 0.16, 0.42, 0.17, -0.21));
      const knee = new THREE.Group();
      knee.position.y = -0.42;
      hip.add(knee);
      knee.add(limb(dhoti, 0.14, 0.4, 0.15, -0.2));
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.09, 0.26), mojdi);
      shoe.position.set(0, -0.41, 0.05);
      shoe.castShadow = true;
      knee.add(shoe);
      this.legs.push({ hip, knee });
    }
  }

  private spawnDust() {
    const p = this.body.translation();
    for (let i = 0; i < 2; i++) {
      const d = this.dust.find((x) => x.life <= 0);
      if (!d) return;
      const foot = i === 0 ? -0.14 : 0.14;
      d.sprite.position.set(
        p.x + Math.sin(this.faceYaw) * foot + (Math.random() - 0.5) * 0.15,
        p.y - 0.86,
        p.z + Math.cos(this.faceYaw) * foot + (Math.random() - 0.5) * 0.15,
      );
      d.vel.set((Math.random() - 0.5) * 0.6, 0.35 + Math.random() * 0.4, (Math.random() - 0.5) * 0.6);
      d.maxLife = 0.45 + Math.random() * 0.3;
      d.life = d.maxLife;
      d.sprite.visible = true;
      (d.sprite.material as THREE.SpriteMaterial).opacity = 0.6;
      d.sprite.scale.setScalar(0.25);
    }
  }

  private animate(dt: number, speed: number, running: boolean, grounded: boolean) {
    this.t += dt;
    const moving = speed > 0.3;
    const amp = running ? 0.95 : 0.62;

    if (moving && grounded) {
      this.stride += dt * (running ? 12.5 : 9.0) * Math.min(1, speed / WALK);
      if (Math.floor(this.stride / Math.PI) !== this.lastStep) {
        this.lastStep = Math.floor(this.stride / Math.PI);
        this.spawnDust();
        this.onStep?.(running);
      }
    }

    const swing = moving && grounded ? Math.sin(this.stride) * amp : 0;
    const blend = Math.min(1, dt * 12);

    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1;
      const leg = this.legs[i];
      const arm = this.arms[i];
      let hipX = s * swing;
      let kneeX = Math.max(0, -s * swing) * 0.85;
      let shX = -s * swing * 0.75;
      let elX = -0.2;

      if (!grounded) {
        hipX = i === 0 ? 0.45 : -0.3;
        kneeX = i === 0 ? 0.9 : 0.4;
        shX = -2.1 + (i === 0 ? 0.2 : -0.2);
        elX = -0.3;
      } else if (!moving) {
        hipX = 0;
        kneeX = 0.03;
        shX = Math.sin(this.t * 1.8 + i) * 0.05;
        elX = -0.12;
      }

      leg.hip.rotation.x += (hipX - leg.hip.rotation.x) * blend;
      leg.knee.rotation.x += (kneeX - leg.knee.rotation.x) * blend;
      arm.shoulder.rotation.x += (shX - arm.shoulder.rotation.x) * blend;
      arm.elbow.rotation.x += (elX - arm.elbow.rotation.x) * blend;
    }

    // Upar-neeche hip motion + breathing
    const bob = moving && grounded
      ? Math.abs(Math.sin(this.stride)) * (running ? 0.085 : 0.045)
      : Math.sin(this.t * 2.2) * 0.012;
    this.hips.position.y += (0.9 + bob - this.hips.position.y) * blend;
    this.torso.rotation.x += ((moving && grounded ? (running ? 0.16 : 0.07) : 0) - this.torso.rotation.x) * blend;
    this.torso.rotation.z += (Math.sin(this.stride) * (running ? 0.06 : 0.03) - this.torso.rotation.z) * blend;
    this.head.rotation.y = Math.sin(this.t * 0.9) * 0.12;

    // Landing squash
    if (this.landSquash > 0) this.landSquash = Math.max(0, this.landSquash - dt * 4);
    const sq = Math.sin(this.landSquash * Math.PI) * 0.12;
    this.mesh.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);

    // Dust update
    for (const d of this.dust) {
      if (d.life <= 0) continue;
      d.life -= dt;
      if (d.life <= 0) { d.sprite.visible = false; continue; }
      d.sprite.position.addScaledVector(d.vel, dt);
      d.vel.y -= 0.9 * dt;
      const k = d.life / d.maxLife;
      d.sprite.scale.setScalar(0.25 + (1 - k) * 0.75);
      (d.sprite.material as THREE.SpriteMaterial).opacity = k * 0.55;
    }
  }

  update(dt: number, camYaw: number) {
    _f.set(-Math.sin(camYaw), 0, -Math.cos(camYaw));
    _r.set(Math.cos(camYaw), 0, -Math.sin(camYaw));
    const move = _move.set(0, 0, 0);
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) move.add(_f);
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) move.sub(_f);
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) move.add(_r);
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) move.sub(_r);

    const running = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    this.isRunningNow = running;
    const targetSpeed = move.lengthSq() > 0 ? (running ? RUN : WALK) : 0;
    if (move.lengthSq() > 0) {
      move.normalize().multiplyScalar(targetSpeed);
      this.faceYaw = Math.atan2(move.x, move.z);
    }

    // Smooth acceleration / friction
    const accel = this.groundTime > 0 ? 14 : 4;
    const k = 1 - Math.exp(-accel * dt);
    this.vel.x += (move.x - this.vel.x) * k;
    this.vel.z += (move.z - this.vel.z) * k;

    // Coyote time + jump buffer
    this.groundTime = Math.max(0, this.groundTime - dt);
    this.coyote = Math.max(0, this.coyote - dt);
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    if (this.groundTime > 0) this.coyote = 0.12;

    if (this.jumpBuffer > 0 && this.coyote > 0) {
      this.vel.y = JUMP;
      this.onJump?.();
      this.jumpBuffer = 0;
      this.coyote = 0;
      this.groundTime = 0;
    }
    this.vel.y -= GRAVITY * dt;

    // Controller movement (slide, autostep, snap-to-ground)
    const p = this.body.translation();
    this.controller.computeColliderMovement(this.collider, {
      x: this.vel.x * dt, y: this.vel.y * dt, z: this.vel.z * dt,
    });
    const m = this.controller.computedMovement();
    const grounded = this.controller.computedGrounded();

    if (grounded) {
      if (!this.wasGrounded && this.vel.y < -2) {
        this.landSquash = 1;
        this.onLand?.();
      }
      this.groundTime = 0.1;
      if (this.vel.y < 0) this.vel.y = 0;
    }
    this.wasGrounded = grounded;
    this.groundedNow = grounded;

    this.body.setTranslation({
      x: p.x + m.x, y: p.y + m.y, z: p.z + m.z,
    }, true);

    // Smooth facing (shortest angle)
    let diff = this.faceYaw - this.mesh.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.mesh.rotation.y += diff * (1 - Math.exp(-14 * dt));

    const np = this.body.translation();
    this.mesh.position.set(np.x, np.y - 0.9, np.z);
    this.animate(dt, Math.hypot(this.vel.x, this.vel.z), running, grounded);
  }

  get position() {
    return this.body.translation();
  }
  get speed() {
    return Math.hypot(this.vel.x, this.vel.z);
  }
  get isRunning() {
    return this.isRunningNow && this.speed > WALK * 0.8;
  }
  get grounded() {
    return this.groundedNow;
  }
  get strideDistance() {
    return this.stride;
  }
}
