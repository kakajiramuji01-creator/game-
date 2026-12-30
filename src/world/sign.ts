import * as THREE from 'three';
import { woodMaterial } from './textures';

/** Dukaan ka board (sign) banata hai — canvas par Hindi naam likha hota hai. */
export function createSign(scene: THREE.Scene) {
  return function sign(text: string, x: number, y: number, z: number, rotY: number) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#f3e5c3';
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#7a3a33';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 502, 118);
    ctx.fillStyle = '#5a241d';
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 68);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;

    const side = woodMaterial();
    const face = new THREE.MeshStandardMaterial({
      map: tex, roughness: 0.55, metalness: 0, envMapIntensity: 0.6,
    });
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(2.6, 0.65, 0.08),
      [side, side, side, side, face, side],
    );
    board.castShadow = true;

    const group = new THREE.Group();
    group.add(board);
    // Khambhe (posts)
    const postGeo = new THREE.BoxGeometry(0.09, y, 0.09);
    for (const px of [-1.1, 1.1]) {
      const post = new THREE.Mesh(postGeo, side);
      post.position.set(px, -y / 2 - 0.3, 0);
      post.castShadow = true;
      group.add(post);
    }
    group.position.set(x, y, z);
    group.rotation.y = rotY;
    scene.add(group);
  };
}
