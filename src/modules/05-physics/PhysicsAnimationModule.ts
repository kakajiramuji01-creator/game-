import * as THREE from 'three';
import * as RAPIER from '@dimforge/rapier3d-compat';
import * as CANNON from 'cannon-es';
import type { EngineContext, EngineModule } from '../types';

interface DynamicProp {
  mesh: THREE.Mesh;
  rapierBody?: RAPIER.RigidBody;
  cannonBody?: CANNON.Body;
}

/**
 * 5. Physics & Character Animation
 * - WASM rigid-body physics (@dimforge/rapier3d-compat) with cannon-es fallback
 * - Skeletal-style articulated character driven by THREE.AnimationMixer clips
 * - glTF animation clips supported through the shared GLTFLoader pipeline
 */
export class PhysicsAnimationModule implements EngineModule {
  readonly id = '05-physics';
  readonly label = 'Physics & Character Animation';
  readonly packages = ['@dimforge/rapier3d-compat', 'cannon-es', 'three'];

  readonly group = new THREE.Group();
  character!: THREE.Group;
  mixer!: THREE.AnimationMixer;
  private clips = new Map<string, THREE.AnimationClip>();
  private activeAction: THREE.AnimationAction | null = null;

  private rapierWorld: RAPIER.World | null = null;
  private cannonWorld: CANNON.World | null = null;
  private props: DynamicProp[] = [];
  private solver: 'rapier' | 'cannon-es' = 'rapier';
  private accumulator = 0;

  async init(ctx: EngineContext): Promise<void> {
    this.group.name = '05-physics';
    ctx.scene.add(this.group);

    try {
      await RAPIER.init();
      this.rapierWorld = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
      this.rapierWorld.timestep = 1 / 60;
      const ground = this.rapierWorld.createRigidBody(RAPIER.RigidBodyDesc.fixed());
      this.rapierWorld.createCollider(
        RAPIER.ColliderDesc.cuboid(20, 0.1, 20).setTranslation(0, -0.1, 0),
        ground,
      );
      this.solver = 'rapier';
    } catch {
      this.cannonWorld = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.81, 0) });
      const ground = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
      ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
      this.cannonWorld.addBody(ground);
      this.solver = 'cannon-es';
    }

    // Dynamic physics props: polished spheres dropping onto the showroom floor
    const sphereGeo = new THREE.SphereGeometry(0.28, 32, 24);
    const sphereMat = new THREE.MeshPhysicalMaterial({
      color: 0x7cc4ff,
      metalness: 0.75,
      roughness: 0.15,
      clearcoat: 1,
    });
    const placements: [number, number, number][] = [
      [1.9, 3.2, 0.8],
      [2.5, 4.4, -0.4],
      [1.5, 5.3, -1.2],
      [-2.2, 3.8, 1.4],
      [-1.4, 4.8, 1.9],
    ];
    for (const [x, y, z] of placements) {
      const mesh = new THREE.Mesh(sphereGeo, sphereMat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);

      const prop: DynamicProp = { mesh };
      if (this.rapierWorld) {
        const body = this.rapierWorld.createRigidBody(
          RAPIER.RigidBodyDesc.dynamic()
            .setTranslation(x, y, z)
            .setLinearDamping(0.15)
            .setAngularDamping(0.2),
        );
        this.rapierWorld.createCollider(RAPIER.ColliderDesc.ball(0.28).setRestitution(0.62), body);
        prop.rapierBody = body;
      } else if (this.cannonWorld) {
        const body = new CANNON.Body({
          mass: 1.2,
          shape: new CANNON.Sphere(0.28),
          position: new CANNON.Vec3(x, y, z),
          material: new CANNON.Material({ restitution: 0.6 }),
        });
        this.cannonWorld.addBody(body);
        prop.cannonBody = body;
      }
      this.props.push(prop);
    }

    this.buildCharacter();
    this.buildAnimationClips();
    this.play('idle');
  }

  private buildCharacter(): void {
    this.character = new THREE.Group();
    this.character.name = 'animated-character';
    this.character.position.set(-2.8, 0, 1.8);

    const suit = new THREE.MeshPhysicalMaterial({
      color: 0x2f3a52,
      metalness: 0.35,
      roughness: 0.35,
      clearcoat: 0.4,
    });
    const accent = new THREE.MeshPhysicalMaterial({
      color: 0xe8a25c,
      metalness: 0.65,
      roughness: 0.22,
    });

    const hips = new THREE.Group();
    hips.name = 'hips';
    hips.position.y = 0.95;
    this.character.add(hips);

    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.42, 6, 16), suit);
    torso.position.y = 0.34;
    torso.castShadow = true;
    hips.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 20), accent);
    head.name = 'head';
    head.position.y = 0.78;
    head.castShadow = true;
    hips.add(head);

    const makeLimb = (name: string, x: number, y: number, len: number): THREE.Group => {
      const pivot = new THREE.Group();
      pivot.name = name;
      pivot.position.set(x, y, 0);
      const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, len, 4, 12), suit);
      limb.position.y = -(len / 2 + 0.06);
      limb.castShadow = true;
      pivot.add(limb);
      hips.add(pivot);
      return pivot;
    };

    makeLimb('leftArm', -0.28, 0.55, 0.36);
    makeLimb('rightArm', 0.28, 0.55, 0.36);
    makeLimb('leftLeg', -0.11, -0.02, 0.42);
    makeLimb('rightLeg', 0.11, -0.02, 0.42);

    this.group.add(this.character);
    this.mixer = new THREE.AnimationMixer(this.character);
  }

  private buildAnimationClips(): void {
    const quat = (axis: 'x' | 'y' | 'z', angle: number): number[] => {
      const q = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0),
        angle,
      );
      return [q.x, q.y, q.z, q.w];
    };

    const idle = new THREE.AnimationClip('idle', 2.0, [
      new THREE.VectorKeyframeTrack('hips.position', [0, 1, 2], [
        0, 0.95, 0,
        0, 0.97, 0,
        0, 0.95, 0,
      ]),
      new THREE.QuaternionKeyframeTrack('leftArm.quaternion', [0, 1, 2], [
        ...quat('z', 0.12), ...quat('z', 0.22), ...quat('z', 0.12),
      ]),
      new THREE.QuaternionKeyframeTrack('rightArm.quaternion', [0, 1, 2], [
        ...quat('z', -0.12), ...quat('z', -0.22), ...quat('z', -0.12),
      ]),
      new THREE.QuaternionKeyframeTrack('head.quaternion', [0, 1, 2], [
        ...quat('y', -0.15), ...quat('y', 0.15), ...quat('y', -0.15),
      ]),
    ]);

    const walk = new THREE.AnimationClip('walk', 1.0, [
      new THREE.VectorKeyframeTrack('hips.position', [0, 0.25, 0.5, 0.75, 1], [
        0, 0.95, 0, 0, 1.0, 0, 0, 0.95, 0, 0, 1.0, 0, 0, 0.95, 0,
      ]),
      new THREE.QuaternionKeyframeTrack('leftLeg.quaternion', [0, 0.5, 1], [
        ...quat('x', 0.6), ...quat('x', -0.6), ...quat('x', 0.6),
      ]),
      new THREE.QuaternionKeyframeTrack('rightLeg.quaternion', [0, 0.5, 1], [
        ...quat('x', -0.6), ...quat('x', 0.6), ...quat('x', -0.6),
      ]),
      new THREE.QuaternionKeyframeTrack('leftArm.quaternion', [0, 0.5, 1], [
        ...quat('x', -0.5), ...quat('x', 0.5), ...quat('x', -0.5),
      ]),
      new THREE.QuaternionKeyframeTrack('rightArm.quaternion', [0, 0.5, 1], [
        ...quat('x', 0.5), ...quat('x', -0.5), ...quat('x', 0.5),
      ]),
    ]);

    this.clips.set('idle', idle);
    this.clips.set('walk', walk);
  }

  play(name: string): void {
    const clip = this.clips.get(name);
    if (!clip || !this.mixer) return;
    this.activeAction?.fadeOut(0.25);
    const action = this.mixer.clipAction(clip);
    action.reset().fadeIn(0.25).play();
    this.activeAction = action;
  }

  resetProps(): void {
    const placements: [number, number, number][] = [
      [1.9, 3.2, 0.8], [2.5, 4.4, -0.4], [1.5, 5.3, -1.2],
      [-2.2, 3.8, 1.4], [-1.4, 4.8, 1.9],
    ];
    this.props.forEach((prop, i) => {
      const [x, y, z] = placements[i];
      if (prop.rapierBody) {
        prop.rapierBody.setTranslation({ x, y, z }, true);
        prop.rapierBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
        prop.rapierBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
      } else if (prop.cannonBody) {
        prop.cannonBody.position.set(x, y, z);
        prop.cannonBody.velocity.set(0, 0, 0);
        prop.cannonBody.angularVelocity.set(0, 0, 0);
      }
    });
  }

  update(dt: number, elapsed: number): void {
    const step = Math.min(dt, 0.05);
    this.accumulator += step;
    const fixed = 1 / 60;
    while (this.accumulator >= fixed) {
      this.rapierWorld?.step();
      this.cannonWorld?.step(fixed);
      this.accumulator -= fixed;
    }
    for (const prop of this.props) {
      if (prop.rapierBody) {
        const t = prop.rapierBody.translation();
        const r = prop.rapierBody.rotation();
        prop.mesh.position.set(t.x, t.y, t.z);
        prop.mesh.quaternion.set(r.x, r.y, r.z, r.w);
      } else if (prop.cannonBody) {
        prop.mesh.position.set(
          prop.cannonBody.position.x,
          prop.cannonBody.position.y,
          prop.cannonBody.position.z,
        );
        prop.mesh.quaternion.set(
          prop.cannonBody.quaternion.x,
          prop.cannonBody.quaternion.y,
          prop.cannonBody.quaternion.z,
          prop.cannonBody.quaternion.w,
        );
      }
    }
    this.mixer?.update(step);
    if (this.character && this.activeAction?.getClip().name === 'walk') {
      this.character.rotation.y = Math.sin(elapsed * 0.4) * 0.5;
    }
  }

  status(): Record<string, unknown> {
    return {
      solver: this.solver,
      rigidBodies: this.props.length,
      clips: Array.from(this.clips.keys()),
      activeClip: this.activeAction?.getClip().name ?? 'none',
    };
  }
}
