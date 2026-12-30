import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three-stdlib';

const WHEEL_RADIUS = 0.36;

/** Stylised NFS-style street racer built from PBR primitives. */
export class CarModel {
  readonly root = new THREE.Group();
  private readonly chassis = new THREE.Group();
  private readonly frontPivots: THREE.Group[] = [];
  private readonly spinGroups: THREE.Group[] = [];
  private readonly brakeMat: THREE.MeshStandardMaterial;
  private readonly exhaustMat: THREE.MeshStandardMaterial;
  private readonly flame: THREE.Mesh;
  private headlight: THREE.SpotLight;
  private spin = 0;
  private roll = 0;
  private pitch = 0;

  constructor() {
    this.root.name = 'player-car';

    const paint = new THREE.MeshPhysicalMaterial({
      color: 0x9d1f2f,
      metalness: 0.45,
      roughness: 0.24,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.2,
    });
    const carbon = new THREE.MeshStandardMaterial({ color: 0x181b21, roughness: 0.45, metalness: 0.55 });
    const glass = new THREE.MeshPhysicalMaterial({
      color: 0x0a1220,
      metalness: 0.85,
      roughness: 0.08,
      clearcoat: 1,
    });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd6dae0, metalness: 1, roughness: 0.18 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x121214, roughness: 0.92 });
    const headlightMat = new THREE.MeshStandardMaterial({
      color: 0xfff6dc,
      emissive: 0xfff2c4,
      emissiveIntensity: 2.6,
      roughness: 0.2,
    });
    this.brakeMat = new THREE.MeshStandardMaterial({
      color: 0x5c0d10,
      emissive: 0xff2a1e,
      emissiveIntensity: 1.1,
      roughness: 0.3,
    });
    this.exhaustMat = new THREE.MeshStandardMaterial({
      color: 0x2a2c31,
      emissive: 0xff7a1a,
      emissiveIntensity: 0.2,
      metalness: 0.8,
      roughness: 0.3,
    });

    this.root.add(this.chassis);

    // ---- main body ---------------------------------------------------------
    const lower = new THREE.Mesh(new RoundedBoxGeometry(1.86, 0.52, 4.25, 3, 0.16), paint);
    lower.position.y = 0.62;
    lower.castShadow = true;
    this.chassis.add(lower);

    const nose = new THREE.Mesh(new RoundedBoxGeometry(1.72, 0.3, 1.5, 3, 0.13), paint);
    nose.position.set(0, 0.72, 1.55);
    nose.rotation.x = 0.06;
    nose.castShadow = true;
    this.chassis.add(nose);

    const cabin = new THREE.Mesh(new RoundedBoxGeometry(1.58, 0.5, 2.15, 3, 0.16), paint);
    cabin.position.set(0, 1.02, -0.28);
    cabin.castShadow = true;
    this.chassis.add(cabin);

    const windscreen = new THREE.Mesh(new RoundedBoxGeometry(1.42, 0.38, 1.5, 2, 0.1), glass);
    windscreen.position.set(0, 1.16, 0.36);
    windscreen.rotation.x = 0.14;
    this.chassis.add(windscreen);

    const rearGlass = new THREE.Mesh(new RoundedBoxGeometry(1.3, 0.3, 0.7, 2, 0.08), glass);
    rearGlass.position.set(0, 1.15, -1.24);
    rearGlass.rotation.x = -0.22;
    this.chassis.add(rearGlass);

    // side skirts & splitter
    for (const side of [-1, 1]) {
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.2, 3.3), carbon);
      skirt.position.set(side * 0.9, 0.4, -0.1);
      this.chassis.add(skirt);

      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.16), carbon);
      mirror.position.set(side * 0.9, 1.18, 0.66);
      this.chassis.add(mirror);
    }

    const splitter = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.09, 0.45), carbon);
    splitter.position.set(0, 0.38, 2.2);
    this.chassis.add(splitter);

    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.22, 0.4), carbon);
    diffuser.position.set(0, 0.42, -2.12);
    this.chassis.add(diffuser);

    // rear wing
    const wing = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.08, 0.42), carbon);
    wing.position.set(0, 1.3, -2.02);
    wing.rotation.x = -0.08;
    wing.castShadow = true;
    this.chassis.add(wing);
    for (const side of [-1, 1]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.32, 0.24), carbon);
      strut.position.set(side * 0.66, 1.12, -2.02);
      this.chassis.add(strut);
    }

    // lights
    for (const side of [-1, 1]) {
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.13, 0.1), headlightMat);
      head.position.set(side * 0.6, 0.76, 2.24);
      this.chassis.add(head);

      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.12, 0.08), this.brakeMat);
      tail.position.set(side * 0.6, 0.86, -2.16);
      this.chassis.add(tail);

      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.2, 10), this.exhaustMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(side * 0.42, 0.46, -2.24);
      this.chassis.add(pipe);
    }

    // nitro flame
    this.flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.17, 1.15, 10),
      new THREE.MeshBasicMaterial({ color: 0x6fd0ff, transparent: true, opacity: 0.85 }),
    );
    this.flame.rotation.x = -Math.PI / 2;
    this.flame.position.set(0, 0.46, -2.85);
    this.flame.visible = false;
    this.chassis.add(this.flame);

    // headlights (no shadow, just a warm pool of light ahead)
    this.headlight = new THREE.SpotLight(0xfff0cf, 26, 55, 0.62, 0.55, 1.4);
    this.headlight.position.set(0, 0.9, 2.1);
    this.headlight.target.position.set(0, 0, 12);
    this.chassis.add(this.headlight);
    this.chassis.add(this.headlight.target);

    // ---- wheels ------------------------------------------------------------
    const wheelGeo = new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, 0.3, 18);
    const rimGeo = new THREE.CylinderGeometry(WHEEL_RADIUS * 0.62, WHEEL_RADIUS * 0.62, 0.32, 14);
    const spokeGeo = new THREE.BoxGeometry(WHEEL_RADIUS * 1.1, 0.34, 0.09);

    for (const [x, z] of [
      [-0.92, 1.38],
      [0.92, 1.38],
      [-0.94, -1.42],
      [0.94, -1.42],
    ]) {
      const pivot = new THREE.Group();
      pivot.position.set(x, WHEEL_RADIUS, z);
      const spin = new THREE.Group();
      pivot.add(spin);

      const tyre = new THREE.Mesh(wheelGeo, rubber);
      tyre.rotation.z = Math.PI / 2;
      tyre.castShadow = true;
      spin.add(tyre);

      const rim = new THREE.Mesh(rimGeo, chrome);
      rim.rotation.z = Math.PI / 2;
      spin.add(rim);

      for (let i = 0; i < 4; i++) {
        const spoke = new THREE.Mesh(spokeGeo, carbon);
        spoke.rotation.x = (i * Math.PI) / 4;
        spoke.rotation.z = Math.PI / 2;
        spin.add(spoke);
      }

      this.chassis.add(pivot);
      this.spinGroups.push(spin);
      if (z > 0) this.frontPivots.push(pivot);
    }
  }

  get wheelRadius(): number {
    return WHEEL_RADIUS;
  }

  update(
    dt: number,
    forwardSpeed: number,
    steerInput: number,
    drifting: boolean,
    braking: boolean,
    boosting: boolean,
  ): void {
    this.spin += (forwardSpeed / WHEEL_RADIUS) * dt;
    for (const wheel of this.spinGroups) wheel.rotation.x = this.spin;
    for (const pivot of this.frontPivots) {
      pivot.rotation.y = THREE.MathUtils.lerp(pivot.rotation.y, steerInput * 0.42, Math.min(1, dt * 12));
    }

    const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 40);
    const targetRoll = -steerInput * (0.05 + speedFactor * 0.06) - (drifting ? 0.05 : 0);
    this.roll = THREE.MathUtils.lerp(this.roll, targetRoll, Math.min(1, dt * 6));
    this.pitch = THREE.MathUtils.lerp(
      this.pitch,
      braking ? 0.035 : boosting ? -0.028 : 0,
      Math.min(1, dt * 5),
    );
    this.chassis.rotation.z = this.roll;
    this.chassis.rotation.x = this.pitch;

    this.brakeMat.emissiveIntensity = braking ? 4.2 : 1.1;
    this.exhaustMat.emissiveIntensity = boosting ? 3.5 : 0.2;
    this.flame.visible = boosting;
    if (boosting) {
      const pulse = 0.85 + Math.sin(performance.now() * 0.05) * 0.15;
      this.flame.scale.set(pulse, 1 + Math.random() * 0.3, pulse);
    }
  }
}
