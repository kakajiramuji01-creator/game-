import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Shared low-level helpers for the procedural Bikaner world. */

export const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
export const UNIT_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
export const UNIT_SPHERE = new THREE.SphereGeometry(0.5, 14, 10);
export const UNIT_DOME = new THREE.SphereGeometry(0.5, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2);
export const UNIT_CONE = new THREE.ConeGeometry(0.5, 1, 12);
export const UNIT_PLANE = new THREE.PlaneGeometry(1, 1);

export class MeshBucket {
  private readonly parts: THREE.BufferGeometry[] = [];

  add(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4): void {
    const clone = geometry.clone();
    clone.applyMatrix4(matrix);
    this.parts.push(clone);
  }

  addRaw(geometry: THREE.BufferGeometry): void {
    this.parts.push(geometry);
  }

  get size(): number {
    return this.parts.length;
  }

  toMesh(material: THREE.Material, name: string, castShadow = true): THREE.Mesh | null {
    if (this.parts.length === 0) return null;
    const merged = mergeGeometries(this.parts, false);
    for (const part of this.parts) part.dispose();
    this.parts.length = 0;
    if (!merged) return null;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    return mesh;
  }
}

export function compose(
  position: [number, number, number],
  scale: [number, number, number],
  rotationY = 0,
): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...position),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotationY, 0)),
    new THREE.Vector3(...scale),
  );
}

export function frameAt(x: number, z: number, heading: number): THREE.Matrix4 {
  const m = new THREE.Matrix4().makeRotationY(heading);
  m.setPosition(x, 0, z);
  return m;
}

/** Box in a local frame (local +X right of travel, local +Z forward). */
export function box(
  bucket: MeshBucket,
  frame: THREE.Matrix4,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  ry = 0,
): void {
  bucket.add(UNIT_BOX, frame.clone().multiply(compose([x, y, z], [sx, sy, sz], ry)));
}

export function localToWorld(frame: THREE.Matrix4, x: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, 0, z).applyMatrix4(frame);
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface SignOptions {
  title: string;
  subtitle?: string;
  background?: string;
  color?: string;
  width?: number;
  height?: number;
}

/** Roadside / gate sign board with real place names painted onto a canvas texture. */
export function createSignTexture(options: SignOptions): THREE.CanvasTexture {
  const width = 512;
  const height = 160;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = options.background ?? '#1d5c37';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, width - 12, height - 12);

  ctx.fillStyle = options.color ?? '#f7f1e2';
  ctx.textAlign = 'center';
  const title = options.title.toUpperCase();
  let fontSize = 58;
  do {
    ctx.font = `bold ${fontSize}px ui-sans-serif, system-ui, sans-serif`;
    fontSize -= 2;
  } while (fontSize > 22 && ctx.measureText(title).width > width - 48);
  ctx.fillText(title, width / 2, options.subtitle ? 82 : 100);
  if (options.subtitle) {
    ctx.font = '400 30px ui-sans-serif, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.fillText(options.subtitle, width / 2, 126);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
