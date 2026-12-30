import * as THREE from 'three';
import {
  DRACOLoader,
  GLTFLoader,
  MeshoptDecoder,
  RoundedBoxGeometry,
  TeapotGeometry,
} from 'three-stdlib';
import { MeshoptSimplifier } from 'meshoptimizer';
import type { EngineContext, EngineModule } from '../types';

/**
 * 1. Realistic 3D Geometry
 * - Procedural high-resolution sculpted meshes (TeapotGeometry, RoundedBoxGeometry)
 * - Meshopt LOD simplification via WASM (meshoptimizer)
 * - GLTF / Draco / Meshopt asset loading pipeline (three-stdlib)
 */
export class GeometryModule implements EngineModule {
  readonly id = '01-geometry';
  readonly label = 'Realistic 3D Geometry';
  readonly packages = ['three', 'three-stdlib', 'meshoptimizer'];

  readonly group = new THREE.Group();
  readonly gltfLoader = new GLTFLoader();
  readonly dracoLoader = new DRACOLoader();

  heroGeometry!: THREE.BufferGeometry;
  heroLodGeometry!: THREE.BufferGeometry;
  plinth!: THREE.Mesh;
  hero!: THREE.Mesh;

  private originalTriangles = 0;
  private simplifiedTriangles = 0;
  private lodActive = false;

  async init(ctx: EngineContext): Promise<void> {
    this.group.name = '01-geometry';
    ctx.scene.add(this.group);

    // Configure production glTF pipeline (Draco + Meshopt compressed meshes)
    this.dracoLoader.setDecoderPath('/draco/');
    this.gltfLoader.setDRACOLoader(this.dracoLoader);
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);

    // High-resolution subdivision surface for the hero object
    this.heroGeometry = new TeapotGeometry(0.85, 10, true, true, true, true, 1);
    this.heroGeometry.computeVertexNormals();
    if (this.heroGeometry.index) this.heroGeometry.computeTangents();

    // Build a simplified LOD with meshoptimizer's WASM simplifier
    await MeshoptSimplifier.ready;
    const g = this.heroGeometry;
    const pos = g.attributes.position as THREE.BufferAttribute;
    const positions = new Float32Array(pos.array as ArrayLike<number>);
    const indices = g.index
      ? Uint32Array.from(g.index.array as ArrayLike<number>)
      : Uint32Array.from({ length: pos.count }, (_, i) => i);

    this.originalTriangles = indices.length / 3;
    const target = Math.floor((indices.length * 0.35) / 3) * 3;
    if (MeshoptSimplifier.supported && target > 300) {
      const [reduced] = MeshoptSimplifier.simplify(indices, positions, 3, target, 0.05);
      this.heroLodGeometry = this.heroGeometry.clone();
      this.heroLodGeometry.setIndex(new THREE.BufferAttribute(reduced, 1));
      this.heroLodGeometry.computeVertexNormals();
      this.simplifiedTriangles = reduced.length / 3;
    } else {
      this.heroLodGeometry = this.heroGeometry.clone();
      this.simplifiedTriangles = this.originalTriangles;
    }

    // Bevelled architectural plinth (rounded box, no sharp polygon edges)
    const plinthGeo = new RoundedBoxGeometry(2.6, 0.4, 2.6, 6, 0.09);
    plinthGeo.computeVertexNormals();
    this.plinth = new THREE.Mesh(plinthGeo);
    this.plinth.position.y = 0.2;
    this.plinth.castShadow = true;
    this.plinth.receiveShadow = true;
    this.group.add(this.plinth);

    this.hero = new THREE.Mesh(this.heroGeometry);
    this.hero.name = 'geometry-hero';
    this.hero.position.y = 1.35;
    this.hero.castShadow = true;
    this.hero.receiveShadow = true;
    this.group.add(this.hero);

    // Secondary high-poly geometry for silhouette variety
    const ringGeo = new THREE.TorusKnotGeometry(0.42, 0.11, 220, 32, 2, 3);
    const ring = new THREE.Mesh(ringGeo);
    ring.position.set(-2.1, 1.15, -0.9);
    ring.castShadow = true;
    ring.receiveShadow = true;
    ring.name = 'sculpture-ring';
    this.group.add(ring);
  }

  setLod(simplified: boolean): void {
    this.lodActive = simplified;
    this.hero.geometry = simplified ? this.heroLodGeometry : this.heroGeometry;
  }

  update(_dt: number, elapsed: number): void {
    this.hero.rotation.y = elapsed * 0.35;
    const ring = this.group.getObjectByName('sculpture-ring');
    if (ring) {
      ring.rotation.x = elapsed * 0.25;
      ring.rotation.y = elapsed * 0.4;
      ring.position.y = 1.15 + Math.sin(elapsed * 1.2) * 0.12;
    }
  }

  status(): Record<string, unknown> {
    return {
      originalTriangles: this.originalTriangles,
      simplifiedTriangles: this.simplifiedTriangles,
      meshoptSupported: MeshoptSimplifier.supported,
      lodActive: this.lodActive,
      gltfDracoMeshopt: true,
    };
  }

  dispose(): void {
    this.dracoLoader.dispose();
    this.heroGeometry.dispose();
    this.heroLodGeometry.dispose();
    this.plinth.geometry.dispose();
  }
}
