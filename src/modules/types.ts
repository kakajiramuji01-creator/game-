import type * as THREE from 'three';

export interface EngineContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  canvas: HTMLCanvasElement;
}

export interface EngineModule {
  readonly id: string;
  readonly label: string;
  readonly packages: readonly string[];
  init(ctx: EngineContext): Promise<void> | void;
  update?(dt: number, elapsed: number): void;
  resize?(width: number, height: number): void;
  dispose?(): void;
  status(): Record<string, unknown>;
}
