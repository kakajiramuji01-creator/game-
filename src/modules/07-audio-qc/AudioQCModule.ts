import * as THREE from 'three';
import { getListener, Panner3D, Reverb, start as startAudio, Synth } from 'tone';
import Stats from 'stats.js';
import type { EngineContext, EngineModule } from '../types';

export interface QualityCheck {
  name: string;
  pass: boolean;
  detail: string;
}

/**
 * 7. Spatial Audio & Final Quality Control
 * - HRTF 3D panner + convolution reverb (Tone.js)
 * - Live FPS / frame-time profiler (stats.js)
 * - Automated runtime quality checks across all 7 systems
 */
export class AudioQCModule implements EngineModule {
  readonly id = '07-audio-qc';
  readonly label = 'Spatial Audio & Final QC';
  readonly packages = ['tone', 'stats.js', 'vitest'];

  readonly stats = new Stats();
  private panner: Panner3D | null = null;
  private synth: Synth | null = null;
  private reverb: Reverb | null = null;
  private audioReady = false;
  private fps = 0;
  private frames = 0;
  private fpsTimer = 0;
  private readonly tmpForward = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3();

  init(ctx: EngineContext): void {
    this.stats.showPanel(0);
    this.stats.dom.style.position = 'fixed';
    this.stats.dom.style.left = 'auto';
    this.stats.dom.style.right = '12px';
    this.stats.dom.style.top = '12px';
    this.stats.dom.style.opacity = '0.85';
    this.stats.dom.style.zIndex = '20';
    document.body.appendChild(this.stats.dom);

    // Spatial audio graph is created lazily on first user gesture (browser autoplay policy)
    const activate = async (): Promise<void> => {
      if (this.audioReady) return;
      await startAudio();
      this.reverb = new Reverb({ decay: 2.4, wet: 0.35 }).toDestination();
      this.panner = new Panner3D(0, 1.35, 0).connect(this.reverb);
      this.panner.panningModel = 'HRTF';
      this.panner.distanceModel = 'inverse';
      this.panner.refDistance = 1.5;
      this.panner.maxDistance = 30;
      this.panner.rolloffFactor = 1.2;
      this.synth = new Synth({
        oscillator: { type: 'sine' },
        envelope: { attack: 0.02, decay: 0.4, sustain: 0.08, release: 1.2 },
      }).connect(this.panner);
      this.synth.volume.value = -14;
      this.audioReady = true;
      this.playChime();
      window.removeEventListener('pointerdown', activate);
    };
    window.addEventListener('pointerdown', activate);
    ctx.canvas.dataset.audioActivation = 'first-pointerdown';
  }

  async playChime(): Promise<void> {
    if (!this.audioReady || !this.synth) return;
    const notes = ['C5', 'E5', 'G5', 'B5'];
    notes.forEach((note, i) => {
      setTimeout(() => this.synth?.triggerAttackRelease(note, '8n', `+${i * 0.12}`), 0);
    });
  }

  beginFrame(): void {
    this.stats.begin();
  }

  endFrame(): void {
    this.stats.end();
  }

  update(dt: number, _elapsed: number, camera?: THREE.Camera): void {
    this.frames++;
    this.fpsTimer += dt;
    if (this.fpsTimer >= 0.5) {
      this.fps = Math.round(this.frames / this.fpsTimer);
      this.frames = 0;
      this.fpsTimer = 0;
    }
    if (camera && this.audioReady) {
      const listener = getListener();
      listener.positionX.value = camera.position.x;
      listener.positionY.value = camera.position.y;
      listener.positionZ.value = camera.position.z;
      camera.getWorldDirection(this.tmpForward);
      this.tmpUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
      listener.forwardX.value = this.tmpForward.x;
      listener.forwardY.value = this.tmpForward.y;
      listener.forwardZ.value = this.tmpForward.z;
      listener.upX.value = this.tmpUp.x;
      listener.upY.value = this.tmpUp.y;
      listener.upZ.value = this.tmpUp.z;
    }
  }

  runQualityChecks(ctx: EngineContext, moduleStatuses: Record<string, Record<string, unknown>>): QualityCheck[] {
    const gl = ctx.renderer.getContext();
    return [
      {
        name: 'WebGL context',
        pass: !gl.isContextLost(),
        detail: gl.getParameter(gl.VERSION) as string,
      },
      {
        name: 'Frame rate',
        pass: this.fps === 0 || this.fps >= 24,
        detail: `${this.fps} FPS`,
      },
      {
        name: 'Modules initialized',
        pass: Object.keys(moduleStatuses).length === 7,
        detail: `${Object.keys(moduleStatuses).length}/7 active`,
      },
      {
        name: 'IBL environment',
        pass: ctx.scene.environment !== null,
        detail: String(moduleStatuses['03-gi']?.environmentSource ?? 'none'),
      },
      {
        name: 'BVH acceleration',
        pass: Number(moduleStatuses['04-raytracing']?.bvhGeometries ?? 0) > 0,
        detail: `${moduleStatuses['04-raytracing']?.bvhGeometries ?? 0} BVH meshes`,
      },
      {
        name: 'Physics solver',
        pass: moduleStatuses['05-physics']?.solver !== undefined,
        detail: String(moduleStatuses['05-physics']?.solver ?? 'none'),
      },
    ];
  }

  status(): Record<string, unknown> {
    return {
      audioEngine: this.audioReady ? 'Tone.js Panner3D (HRTF) + Reverb' : 'awaiting user gesture',
      fps: this.fps,
      statsPanel: true,
    };
  }

  dispose(): void {
    this.stats.dom.remove();
    this.synth?.dispose();
    this.panner?.dispose();
    this.reverb?.dispose();
  }
}
