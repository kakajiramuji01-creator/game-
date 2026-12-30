import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

const SPEED = 5.5;
const JUMP = 6.5;

export class Player {
  mesh = new THREE.Group();
  body: RAPIER.RigidBody;
  private keys = new Set<string>();
  private world: RAPIER.World;
  private faceYaw = Math.PI;

  constructor(scene: THREE.Scene, world: RAPIER.World) {
    this.world = world;

    // Body (rigid body + capsule collider)
    this.body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(0, 1, 24).lockRotations(),
    );
    world.createCollider(RAPIER.ColliderDesc.capsule(0.55, 0.35), this.body);

    // Dikhne wala khiladi — kurta, sir, pagdi
    const kurta = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.35, 0.55, 4, 12),
      new THREE.MeshStandardMaterial({ color: 0x2f6db3, roughness: 0.8 }),
    );
    kurta.position.y = 0.95;
    kurta.castShadow = true;
    this.mesh.add(kurta);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 14, 12),
      new THREE.MeshStandardMaterial({ color: 0xc98d5f, roughness: 0.7 }),
    );
    head.position.y = 1.62;
    head.castShadow = true;
    this.mesh.add(head);

    const pagdi = new THREE.Mesh(
      new THREE.SphereGeometry(0.27, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xf2e3c1, roughness: 0.9 }),
    );
    pagdi.position.y = 1.68;
    pagdi.castShadow = true;
    this.mesh.add(pagdi);

    scene.add(this.mesh);

    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code === 'Space') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
  }

  private onGround() {
    const p = this.body.translation();
    const ray = new RAPIER.Ray({ x: p.x, y: p.y, z: p.z }, { x: 0, y: -1, z: 0 });
    return this.world.castRay(ray, 1.1, true) !== null;
  }

  update(camYaw: number) {
    const f = new THREE.Vector3(-Math.sin(camYaw), 0, -Math.cos(camYaw));
    const r = new THREE.Vector3(Math.cos(camYaw), 0, -Math.sin(camYaw));
    const move = new THREE.Vector3();
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) move.add(f);
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) move.sub(f);
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) move.add(r);
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) move.sub(r);

    const v = this.body.linvel();
    if (move.lengthSq() > 0) {
      move.normalize().multiplyScalar(SPEED);
      this.body.setLinvel({ x: move.x, y: v.y, z: move.z }, true);
      this.faceYaw = Math.atan2(move.x, move.z);
    } else {
      this.body.setLinvel({ x: 0, y: v.y, z: 0 }, true);
    }

    if (this.keys.has('Space') && this.onGround()) {
      this.body.setLinvel({ x: v.x, y: JUMP, z: v.z }, true);
    }

    const p = this.body.translation();
    this.mesh.position.set(p.x, p.y - 0.9, p.z);
    this.mesh.rotation.y = this.faceYaw;
  }

  get position() {
    return this.body.translation();
  }
}
