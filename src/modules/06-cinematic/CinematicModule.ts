import * as THREE from 'three';
import CameraControls from 'camera-controls';
import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  SMAAEffect,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import type { EngineContext, EngineModule } from '../types';

/**
 * 6. Cinematic Camera & Post Processing
 * - Damped cinematic camera rig with dolly/orbit presets (camera-controls)
 * - HDR post-processing stack: Bloom, ACES Filmic tone mapping, Vignette, SMAA
 */
export class CinematicModule implements EngineModule {
  readonly id = '06-cinematic';
  readonly label = 'Cinematic Camera & Post Processing';
  readonly packages = ['postprocessing', 'camera-controls'];

  controls!: CameraControls;
  composer!: EffectComposer;
  bloom!: BloomEffect;

  private autoOrbit = true;
  private postEnabled = true;
  private preset = 'hero';

  init(ctx: EngineContext): void {
    CameraControls.install({ THREE });

    this.controls = new CameraControls(ctx.camera, ctx.canvas);
    this.controls.smoothTime = 0.6;
    this.controls.draggingSmoothTime = 0.25;
    this.controls.minDistance = 2.2;
    this.controls.maxDistance = 16;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.setLookAt(5.2, 3.4, 6.4, 0, 1.15, 0, false);

    // HDR compositing pipeline; tone mapping is applied once at the final pass
    ctx.renderer.toneMapping = THREE.NoToneMapping;
    this.composer = new EffectComposer(ctx.renderer, {
      frameBufferType: THREE.HalfFloatType,
    });
    this.composer.addPass(new RenderPass(ctx.scene, ctx.camera));

    this.bloom = new BloomEffect({
      intensity: 0.55,
      luminanceThreshold: 0.85,
      luminanceSmoothing: 0.25,
      mipmapBlur: true,
    });
    const toneMapping = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    const vignette = new VignetteEffect({ offset: 0.35, darkness: 0.55 });
    const smaa = new SMAAEffect();
    this.composer.addPass(new EffectPass(ctx.camera, this.bloom, toneMapping, vignette, smaa));
  }

  setAutoOrbit(enabled: boolean): void {
    this.autoOrbit = enabled;
  }

  setPostEnabled(enabled: boolean): void {
    this.postEnabled = enabled;
  }

  setPreset(name: 'hero' | 'wide' | 'closeup'): void {
    this.preset = name;
    if (name === 'hero') {
      void this.controls.setLookAt(5.2, 3.4, 6.4, 0, 1.15, 0, true);
    } else if (name === 'wide') {
      void this.controls.setLookAt(8.5, 5.5, 9.0, 0, 0.8, 0, true);
    } else {
      void this.controls.setLookAt(2.4, 2.1, 2.8, 0, 1.35, 0, true);
    }
  }

  resize(width: number, height: number): void {
    this.composer?.setSize(width, height);
  }

  update(dt: number): void {
    if (this.autoOrbit && !this.controls.active) {
      void this.controls.rotate(dt * 0.08, 0, false);
    }
    this.controls.update(dt);
  }

  render(ctx: EngineContext, dt: number): void {
    if (this.postEnabled) {
      this.composer.render(dt);
    } else {
      ctx.renderer.render(ctx.scene, ctx.camera);
    }
  }

  status(): Record<string, unknown> {
    return {
      preset: this.preset,
      autoOrbit: this.autoOrbit,
      postProcessing: this.postEnabled ? 'Bloom + ACES + Vignette + SMAA' : 'bypassed',
      bloomIntensity: this.bloom.intensity,
    };
  }

  dispose(): void {
    this.controls.dispose();
    this.composer.dispose();
  }
}
