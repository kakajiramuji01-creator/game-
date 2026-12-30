import * as THREE from 'three';
import type { EngineContext, EngineModule } from '../modules/types';
import { GeometryModule } from '../modules/01-geometry/GeometryModule';
import { PBRModule } from '../modules/02-pbr/PBRModule';
import { LightingModule } from '../modules/03-gi/LightingModule';
import { RayTracingModule } from '../modules/04-raytracing/RayTracingModule';
import { PhysicsAnimationModule } from '../modules/05-physics/PhysicsAnimationModule';
import { CinematicModule } from '../modules/06-cinematic/CinematicModule';
import { AudioQCModule, type QualityCheck } from '../modules/07-audio-qc/AudioQCModule';

export interface EngineStatus {
  modules: Record<string, Record<string, unknown>>;
  qualityChecks: QualityCheck[];
  drawCalls: number;
  triangles: number;
}

/**
 * Boots all 7 installed systems in order (1 -> 7) and drives the render loop.
 */
export class Engine {
  readonly ctx: EngineContext;
  readonly geometry = new GeometryModule();
  readonly pbr = new PBRModule();
  readonly lighting = new LightingModule();
  readonly raytracing = new RayTracingModule();
  readonly physics = new PhysicsAnimationModule();
  readonly cinematic = new CinematicModule();
  readonly qc = new AudioQCModule();

  readonly modules: EngineModule[] = [
    this.geometry,
    this.pbr,
    this.lighting,
    this.raytracing,
    this.physics,
    this.cinematic,
    this.qc,
  ];

  private clock = new THREE.Clock();
  private elapsed = 0;
  private raf = 0;
  private ready = false;
  private onProgress?: (index: number, module: EngineModule) => void;

  constructor(canvas: HTMLCanvasElement, onProgress?: (index: number, module: EngineModule) => void) {
    this.onProgress = onProgress;
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x090c13);
    const camera = new THREE.PerspectiveCamera(
      42,
      window.innerWidth / window.innerHeight,
      0.1,
      120,
    );
    camera.position.set(5.2, 3.4, 6.4);

    this.ctx = { renderer, scene, camera, canvas };
    window.addEventListener('resize', this.handleResize);
  }

  async init(): Promise<void> {
    for (let i = 0; i < this.modules.length; i++) {
      const mod = this.modules[i];
      await mod.init(this.ctx);
      this.onProgress?.(i, mod);
    }
    this.ready = true;
    this.clock.start();
    this.loop();
  }

  private loop = (): void => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.1);
    this.elapsed += dt;

    this.qc.beginFrame();
    for (const mod of this.modules) {
      if (mod === this.cinematic) {
        mod.update?.(dt, this.elapsed);
      } else if (mod === this.qc) {
        this.qc.update(dt, this.elapsed, this.ctx.camera);
      } else {
        mod.update?.(dt, this.elapsed);
      }
    }
    this.cinematic.render(this.ctx, dt);
    this.qc.endFrame();
  };

  private handleResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.ctx.camera.aspect = w / h;
    this.ctx.camera.updateProjectionMatrix();
    this.ctx.renderer.setSize(w, h);
    for (const mod of this.modules) mod.resize?.(w, h);
  };

  getStatus(): EngineStatus {
    const modules: Record<string, Record<string, unknown>> = {};
    for (const mod of this.modules) modules[mod.id] = mod.status();
    return {
      modules,
      qualityChecks: this.ready ? this.qc.runQualityChecks(this.ctx, modules) : [],
      drawCalls: this.ctx.renderer.info.render.calls,
      triangles: this.ctx.renderer.info.render.triangles,
    };
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.handleResize);
    for (const mod of [...this.modules].reverse()) mod.dispose?.();
    this.ctx.renderer.dispose();
  }
}
