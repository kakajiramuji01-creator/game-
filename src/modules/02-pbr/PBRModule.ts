import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';
import normalMapDataUri from '@pmndrs/assets/normals/0001.webp';
import type { EngineContext, EngineModule } from '../types';

/**
 * 2. PBR Materials & Textures
 * - Physically-based MeshPhysicalMaterial (clearcoat, iridescence, transmission, IOR)
 * - Procedural albedo/roughness/normal map synthesis (simplex-noise)
 * - CC0 normal map asset (@pmndrs/assets)
 */
export class PBRModule implements EngineModule {
  readonly id = '02-pbr';
  readonly label = 'PBR Materials & Textures';
  readonly packages = ['@pmndrs/assets', 'simplex-noise'];

  heroMaterial!: THREE.MeshPhysicalMaterial;
  plinthMaterial!: THREE.MeshPhysicalMaterial;
  floorMaterial!: THREE.MeshStandardMaterial;
  glassMaterial!: THREE.MeshPhysicalMaterial;
  assetNormalMap: THREE.Texture | null = null;

  private proceduralTextureCount = 0;

  async init(ctx: EngineContext): Promise<void> {
    const noise = createNoise2D();
    const albedo = this.createProceduralTexture(256, (u, v) => {
      const n = noise(u * 6, v * 6) * 0.5 + noise(u * 18, v * 18) * 0.25 + 0.5;
      const c = new THREE.Color().setHSL(0.6 + n * 0.04, 0.08, 0.16 + n * 0.12);
      return [c.r, c.g, c.b, 255];
    });
    const roughness = this.createProceduralTexture(256, (u, v) => {
      const n = noise(u * 24, v * 24) * 0.5 + 0.5;
      const val = Math.round(90 + n * 110);
      return [val, val, val, 255];
    });
    const normal = this.createProceduralTexture(256, (u, v) => {
      const e = 1 / 256;
      const dx = noise((u + e) * 20, v * 20) - noise((u - e) * 20, v * 20);
      const dy = noise(u * 20, (v + e) * 20) - noise(u * 20, (v - e) * 20);
      const z = 1.0;
      const len = Math.hypot(dx * 2, dy * 2, z);
      return [
        Math.round(((-dx * 2) / len * 0.5 + 0.5) * 255),
        Math.round(((-dy * 2) / len * 0.5 + 0.5) * 255),
        Math.round((z / len * 0.5 + 0.5) * 255),
        255,
      ];
    });

    // Load the bundled CC0 normal map (data URI from @pmndrs/assets)
    this.assetNormalMap = await new Promise<THREE.Texture | null>((resolve) => {
      new THREE.TextureLoader().load(normalMapDataUri, (tex) => {
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(4, 4);
        resolve(tex);
      }, undefined, () => resolve(null));
    });

    this.heroMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xd9a441,
      metalness: 0.92,
      roughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      iridescence: 0.32,
      iridescenceIOR: 1.35,
      envMapIntensity: 1.4,
    });

    this.plinthMaterial = new THREE.MeshPhysicalMaterial({
      map: albedo,
      roughnessMap: roughness,
      normalMap: this.assetNormalMap ?? normal,
      normalScale: new THREE.Vector2(0.35, 0.35),
      metalness: 0.12,
      roughness: 0.6,
      clearcoat: 0.35,
      clearcoatRoughness: 0.25,
    });

    this.floorMaterial = new THREE.MeshStandardMaterial({
      color: 0x1b202b,
      map: albedo,
      roughnessMap: roughness,
      normalMap: normal,
      normalScale: new THREE.Vector2(0.18, 0.18),
      metalness: 0.35,
      roughness: 0.28,
    });
    for (const t of [albedo, roughness, normal]) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(6, 6);
    }

    this.glassMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x9fd8ff,
      metalness: 0.0,
      roughness: 0.08,
      transmission: 0.85,
      thickness: 0.6,
      ior: 1.5,
      iridescence: 0.5,
      envMapIntensity: 1.2,
    });

    // Assign materials to the geometry module's meshes
    const geo = ctx.scene.getObjectByName('01-geometry');
    if (geo) {
      const hero = geo.getObjectByName('geometry-hero');
      if (hero instanceof THREE.Mesh) hero.material = this.heroMaterial;
      const plinth = geo.children[0];
      if (plinth instanceof THREE.Mesh) plinth.material = this.plinthMaterial;
      const ring = geo.getObjectByName('sculpture-ring');
      if (ring instanceof THREE.Mesh) ring.material = this.glassMaterial;
    }

    // Showroom floor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), this.floorMaterial);
    floor.name = 'pbr-floor';
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    ctx.scene.add(floor);
  }

  private createProceduralTexture(
    size: number,
    fn: (u: number, v: number) => [number, number, number, number],
  ): THREE.DataTexture {
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const [r, g, b, a] = fn(x / size, y / size);
        const i = (y * size + x) * 4;
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
        data[i + 3] = a;
      }
    }
    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.proceduralTextureCount++;
    return tex;
  }

  status(): Record<string, unknown> {
    return {
      proceduralTextures: this.proceduralTextureCount,
      cc0NormalMapLoaded: this.assetNormalMap !== null,
      clearcoat: this.heroMaterial?.clearcoat ?? 0,
      transmission: this.glassMaterial?.transmission ?? 0,
    };
  }
}
