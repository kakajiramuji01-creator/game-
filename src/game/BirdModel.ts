import * as THREE from 'three';

/**
 * Stylized 3D bird built from PBR primitives, with animated wings and body tilt.
 */
export class BirdModel {
  readonly root = new THREE.Group();
  private readonly leftWing = new THREE.Group();
  private readonly rightWing = new THREE.Group();
  private readonly tail = new THREE.Group();
  private flapEnergy = 0;

  constructor() {
    this.root.name = 'bird';

    const yellow = new THREE.MeshPhysicalMaterial({
      color: 0xffcf4d,
      roughness: 0.32,
      metalness: 0.02,
      clearcoat: 0.55,
      clearcoatRoughness: 0.25,
    });
    const cream = new THREE.MeshPhysicalMaterial({
      color: 0xfff3d1,
      roughness: 0.45,
      clearcoat: 0.25,
    });
    const orange = new THREE.MeshPhysicalMaterial({
      color: 0xff8a3d,
      roughness: 0.3,
      clearcoat: 0.4,
    });
    const white = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.2 });
    const dark = new THREE.MeshPhysicalMaterial({
      color: 0x161b26,
      roughness: 0.12,
      clearcoat: 1,
    });

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.38, 28, 20), yellow);
    body.scale.set(1.18, 0.96, 0.92);
    body.castShadow = true;
    this.root.add(body);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.29, 24, 18), cream);
    belly.scale.set(1.1, 0.82, 0.85);
    belly.position.set(0.06, -0.13, 0);
    this.root.add(belly);

    // Head & crest
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 18), yellow);
    head.position.set(0.24, 0.22, 0);
    head.castShadow = true;
    this.root.add(head);

    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 10), orange);
    crest.position.set(0.16, 0.5, 0);
    crest.rotation.z = 0.35;
    this.root.add(crest);

    // Beak pointing forward (+X)
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 12), orange);
    beak.rotation.z = -Math.PI / 2;
    beak.position.set(0.58, 0.16, 0);
    beak.castShadow = true;
    this.root.add(beak);

    // Eyes on both sides
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), white);
      eye.position.set(0.38, 0.3, side * 0.2);
      this.root.add(eye);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 10), dark);
      pupil.position.set(0.44, 0.31, side * 0.245);
      this.root.add(pupil);

      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), white);
      glint.position.set(0.47, 0.34, side * 0.27);
      this.root.add(glint);
    }

    // Flapping wings on ±Z
    for (const side of [-1, 1]) {
      const pivot = side < 0 ? this.leftWing : this.rightWing;
      pivot.position.set(-0.04, 0.08, side * 0.28);
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.26, 18, 14), cream);
      wing.scale.set(1.25, 0.24, 0.65);
      wing.position.set(-0.12, 0, side * 0.14);
      wing.castShadow = true;
      pivot.add(wing);
      this.root.add(pivot);
    }

    // Tail feathers
    this.tail.position.set(-0.42, 0.04, 0);
    const tailFeather = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 4), orange);
    tailFeather.rotation.z = Math.PI / 2;
    tailFeather.rotation.x = Math.PI / 4;
    tailFeather.position.x = -0.12;
    this.tail.add(tailFeather);
    this.root.add(this.tail);
  }

  onFlap(): void {
    this.flapEnergy = 1;
  }

  update(dt: number, elapsed: number, velocityY: number, playing: boolean): void {
    this.flapEnergy = Math.max(0, this.flapEnergy - dt * 3.2);
    const baseBeat = playing ? Math.sin(elapsed * 16) * 0.25 : Math.sin(elapsed * 5) * 0.12;
    const flap = baseBeat + this.flapEnergy * 0.85;
    this.leftWing.rotation.x = -flap;
    this.rightWing.rotation.x = flap;
    this.tail.rotation.y = Math.sin(elapsed * 10) * 0.18;

    const targetTilt = THREE.MathUtils.clamp(velocityY * 0.09, -0.5, 0.72);
    this.root.rotation.z = THREE.MathUtils.lerp(this.root.rotation.z, targetTilt, Math.min(1, dt * 10));
  }
}
