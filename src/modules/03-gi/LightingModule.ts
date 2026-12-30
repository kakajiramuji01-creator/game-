import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { EXRLoader } from 'three-stdlib';
import { GradientEquirectTexture, ShapedAreaLight } from 'three-gpu-pathtracer';
import studioHdri from '@pmndrs/assets/hdri/studio.exr';
import type { EngineContext, EngineModule } from '../types';

/**
 * 3. Global Illumination & Lighting
 * - IBL from CC0 EXR HDRI via PMREMGenerator (image-based diffuse/specular GI)
 * - Procedural gradient environment fallback (GradientEquirectTexture)
 * - Physically-based shaped area lights + soft shadow casting key light
 */
export class LightingModule implements EngineModule {
  readonly id = '03-gi';
  readonly label = 'Global Illumination & Lighting';
  readonly packages = ['three-gpu-pathtracer', '@pmndrs/assets', 'three-stdlib'];

  envMap: THREE.Texture | null = null;
  keyLight!: THREE.DirectionalLight;
  areaLight!: ShapedAreaLight;
  rimLight!: THREE.PointLight;

  private source = 'pending';
  private exposure = 1.0;

  async init(ctx: EngineContext): Promise<void> {
    RectAreaLightUniformsLib.init();

    const pmrem = new THREE.PMREMGenerator(ctx.renderer);
    pmrem.compileEquirectangularShader();

    // Try the bundled CC0 studio EXR HDRI for physically accurate IBL
    try {
      const loader = new EXRLoader();
      loader.setDataType(THREE.HalfFloatType);
      const hdr = await loader.loadAsync(studioHdri);
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      this.envMap = pmrem.fromEquirectangular(hdr).texture;
      hdr.dispose();
      this.source = 'studio.exr (IBL)';
    } catch {
      // Fallback: procedural gradient equirect environment from three-gpu-pathtracer
      const gradient = new GradientEquirectTexture(256);
      gradient.topColor.set('#bcd4ff');
      gradient.bottomColor.set('#1a1420');
      gradient.exponent = 0.7;
      gradient.update();
      this.envMap = pmrem.fromEquirectangular(gradient).texture;
      gradient.dispose();
      this.source = 'GradientEquirectTexture (IBL)';
    }
    ctx.scene.environment = this.envMap;
    ctx.scene.environmentIntensity = 1.0;

    // Key light with high-resolution soft shadows
    this.keyLight = new THREE.DirectionalLight(0xfff1dc, 3.2);
    this.keyLight.position.set(5, 8, 4);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 30;
    this.keyLight.shadow.camera.left = -8;
    this.keyLight.shadow.camera.right = 8;
    this.keyLight.shadow.camera.top = 8;
    this.keyLight.shadow.camera.bottom = -8;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.radius = 3;
    ctx.scene.add(this.keyLight);

    // Large softbox-style area light for indirect fill and realistic speculars
    this.areaLight = new ShapedAreaLight(0x8fb8ff, 9, 4.5, 4.5);
    this.areaLight.isCircular = true;
    this.areaLight.position.set(-4.5, 4.0, -2.5);
    this.areaLight.lookAt(0, 1, 0);
    ctx.scene.add(this.areaLight);

    // Warm rim accent
    this.rimLight = new THREE.PointLight(0xff8b52, 22, 16, 2);
    this.rimLight.position.set(2.5, 2.2, -4);
    ctx.scene.add(this.rimLight);

    ctx.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    ctx.renderer.toneMappingExposure = this.exposure;
    ctx.renderer.shadowMap.enabled = true;
    ctx.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    pmrem.dispose();
  }

  setExposure(value: number): void {
    this.exposure = value;
  }

  update(_dt: number, elapsed: number): void {
    this.rimLight.intensity = 22 + Math.sin(elapsed * 1.5) * 3;
  }

  status(): Record<string, unknown> {
    return {
      environmentSource: this.source,
      pmrem: this.envMap !== null,
      shadowMapSize: this.keyLight?.shadow.mapSize.x ?? 0,
      areaLight: this.areaLight?.isCircular ? 'circular softbox' : 'rect softbox',
    };
  }
}
