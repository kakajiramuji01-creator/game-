import * as THREE from 'three';
import {
  acceleratedRaycast,
  computeBoundsTree,
  disposeBoundsTree,
  MeshBVH,
} from 'three-mesh-bvh';
import { Reflector } from 'three-stdlib';
import type { EngineContext, EngineModule } from '../types';

/**
 * 4. Ray Tracing & Reflections
 * - BVH-accelerated ray tracing (three-mesh-bvh) for fast ray queries
 * - Planar real-time mirror reflection pass (Reflector)
 * - Secondary bounce ray query used as a dynamic reflection probe
 */
export class RayTracingModule implements EngineModule {
  readonly id = '04-raytracing';
  readonly label = 'Ray Tracing & Reflections';
  readonly packages = ['three-mesh-bvh', 'three-stdlib'];

  reflector!: Reflector;
  private raycaster = new THREE.Raycaster();
  private bvhCount = 0;
  private lastBounceDistance = 0;
  private reflectionsEnabled = true;
  private tmpDirection = new THREE.Vector3();
  private tmpOrigin = new THREE.Vector3();
  private tmpNormal = new THREE.Vector3();

  init(ctx: EngineContext): void {
    // Enable BVH-accelerated raycasting globally
    THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
    THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
    THREE.Mesh.prototype.raycast = acceleratedRaycast;

    // Build acceleration structures for all static/dynamic mesh geometry
    const geometries = new Set<THREE.BufferGeometry>();
    ctx.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.geometry instanceof THREE.BufferGeometry) {
        geometries.add(obj.geometry);
      }
    });
    for (const geometry of geometries) {
      if (!geometry.boundsTree) {
        geometry.computeBoundsTree({ targetLeafSize: 10 });
        this.bvhCount++;
      }
    }

    // Real-time planar mirror inset beneath the hero sculpture
    this.reflector = new Reflector(new THREE.CircleGeometry(2.4, 64), {
      clipBias: 0.003,
      textureWidth: Math.min(1024, window.innerWidth),
      textureHeight: Math.min(1024, window.innerHeight),
      color: 0x526070,
      multisample: 4,
    });
    this.reflector.name = 'raytraced-mirror';
    this.reflector.rotation.x = -Math.PI / 2;
    this.reflector.position.y = 0.012;
    ctx.scene.add(this.reflector);
  }

  /** Trace a ray against the BVH-accelerated scene graph. */
  raytrace(origin: THREE.Vector3, direction: THREE.Vector3, maxDistance = 100): THREE.Intersection | null {
    this.raycaster.set(origin, direction);
    this.raycaster.far = maxDistance;
    const hits = this.raycaster.intersectObjects(
      this.reflector.parent ? [this.reflector.parent] : [],
      true,
    );
    for (const hit of hits) {
      if (hit.object === this.reflector || hit.object.name === 'pbr-floor') continue;
      return hit;
    }
    return null;
  }

  setReflectionsEnabled(enabled: boolean): void {
    this.reflectionsEnabled = enabled;
    this.reflector.visible = enabled;
  }

  update(_dt: number, elapsed: number): void {
    // Secondary bounce query: hero -> floor -> reflected scene (BVH ray tracing)
    this.tmpOrigin.set(0, 1.35, 0);
    this.tmpDirection.set(Math.cos(elapsed * 0.5), -1, Math.sin(elapsed * 0.5)).normalize();
    const first = this.raytrace(this.tmpOrigin, this.tmpDirection, 20);
    if (first?.face) {
      this.tmpNormal.copy(first.face.normal).transformDirection(first.object.matrixWorld);
      const reflected = this.tmpDirection.clone().reflect(this.tmpNormal);
      const bounce = this.raytrace(
        first.point.clone().addScaledVector(this.tmpNormal, 0.001),
        reflected,
        20,
      );
      this.lastBounceDistance = bounce ? bounce.distance : -1;
    }
  }

  status(): Record<string, unknown> {
    return {
      bvhGeometries: this.bvhCount,
      bvhImplementation: MeshBVH.name,
      planarReflections: this.reflectionsEnabled,
      lastBounceDistance: Number(this.lastBounceDistance.toFixed(2)),
    };
  }
}
