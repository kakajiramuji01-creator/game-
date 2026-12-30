import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createHaveliMaterials } from './textures';

const colors = {
  stone: 0xa9544a, light: 0xc4766a, dark: 0x7a3a33, wood: 0x8a4f2a,
  white: 0xd9cfc0, teal: 0x7fc8b0, blue: 0x27459a, green: 0x2f7a4a,
};
type Mat = keyof typeof colors;

function arch(w: number, h: number) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h - w / 2);
  s.absarc(0, h - w / 2, w / 2, 0, Math.PI, false);
  s.lineTo(-w / 2, 0);
  return new THREE.ShapeGeometry(s, 10);
}

export class Havelis {
  private parts = new Map<Mat, THREE.BufferGeometry[]>();
  private matrix = new THREE.Matrix4();

  private add(g: THREE.BufferGeometry, mat: Mat, x: number, y: number, z: number) {
    const geo = g.index ? g.toNonIndexed() : g;
    geo.translate(x, y, z);
    geo.applyMatrix4(this.matrix);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat)!.push(geo);
  }

  private box(mat: Mat, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.add(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
  }

  private cornice(y: number, w: number) {
    this.box('dark', 0, y, 0.18, w + 0.2, 0.14, 0.45);
    this.box('light', 0, y + 0.12, 0.1, w + 0.1, 0.1, 0.25);
    for (let x = -w / 2 + 0.15; x < w / 2; x += 0.35)
      this.box('dark', x, y - 0.17, 0.12, 0.1, 0.22, 0.24);
  }

  private door(x: number) {
    this.add(arch(1.35, 2.6), 'light', x, 0.15, 0.02);
    this.add(arch(1.1, 2.4), 'wood', x, 0.15, 0.04);
    for (let y = 0.45; y < 1.9; y += 0.25) this.box('white', x, y, 0.06, 1.05, 0.05, 0.03);
    this.box('dark', x, 1.25, 0.08, 0.06, 2.2, 0.03);
  }

  private window(x: number, y: number, glass: Mat) {
    this.box('white', x, y, 0.04, 0.95, 1.5, 0.08);
    for (const dx of [-0.21, 0.21]) {
      this.box('wood', x + dx, y - 0.22, 0.09, 0.33, 0.9, 0.03);
      this.box(glass, x + dx, y + 0.48, 0.09, 0.33, 0.4, 0.03);
    }
    this.box('light', x, y + 0.87, 0.1, 1.15, 0.12, 0.22);
  }

  private jharokha(y: number, shutter: Mat) {
    this.box('dark', 0, y + 0.1, 0.4, 3, 0.2, 0.8);
    this.box('light', 0, y + 0.55, 0.72, 2.9, 0.7, 0.1);
    this.box('stone', 0, y + 1.45, 0.3, 2.8, 2.1, 0.6);
    for (const x of [-0.9, 0, 0.9]) {
      this.add(arch(0.75, 1.4), 'light', x, y + 0.9, 0.61);
      this.add(arch(0.55, 1.25), shutter, x, y + 0.9, 0.63);
    }
    for (const x of [-1.37, -0.45, 0.45, 1.37])
      this.box('light', x, y + 1.55, 0.68, 0.12, 1.4, 0.12);
    this.box('dark', 0, y + 2.45, 0.45, 3.2, 0.15, 1);
    for (const x of [-1.2, -0.4, 0.4, 1.2]) {
      this.box('dark', x, y - 0.1, 0.3, 0.18, 0.2, 0.6);
      this.box('dark', x, y - 0.3, 0.18, 0.18, 0.2, 0.36);
    }
  }

  /** Haveli banata hai. (x, z) saamne wali deewar ka center hai. */
  build(x: number, z: number, rotY: number, floors: number, style: number) {
    const w = 6.6, bay = w / 4;
    const height = 3.3 + (floors - 1) * 2.8;
    const glass: Mat = style % 2 ? 'blue' : 'green';
    this.matrix.makeRotationY(rotY).setPosition(x, 0, z);

    this.box('stone', 0, height / 2, -3, w, height, 6);
    this.box('dark', 0, 0.12, 0.2, w, 0.24, 0.4); // chabutra

    for (let i = 0; i < 4; i++) this.door(-w / 2 + bay * (i + 0.5));
    this.cornice(3.3, w);

    for (let f = 1; f < floors; f++) {
      const base = 3.3 + (f - 1) * 2.8;
      for (let i = 0; i <= 4; i++)
        this.box('light', -w / 2 + bay * i, base + 1.4, 0.06, 0.16, 2.8, 0.12);

      const top = f === floors - 1;
      for (let i = 0; i < 4; i++) {
        if (top && (i === 1 || i === 2)) continue;
        const bx = -w / 2 + bay * (i + 0.5);
        this.window(bx, base + 1.25, glass);
        this.add(new THREE.TorusGeometry(0.22, 0.035, 6, 20), 'light', bx, base + 2.45, 0.05);
      }
      if (top) this.jharokha(base + 0.2, style % 3 === 0 ? 'teal' : 'wood');
      this.cornice(base + 2.8, w);
    }

    // Chhat ki jaali
    for (let px = -w / 2; px <= w / 2 + 0.01; px += bay / 2)
      this.box('light', px, height + 0.5, 0, 0.14, 0.8, 0.14);
    for (let px = -w / 2 + 0.2; px < w / 2; px += 0.2)
      this.box('light', px, height + 0.45, 0, 0.04, 0.55, 0.04);
    this.box('dark', 0, height + 0.8, 0, w, 0.1, 0.18);

    return height;
  }

  addTo(scene: THREE.Scene) {
    const mats = createHaveliMaterials();
    for (const [name, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list), mats[name]);
      mesh.castShadow = mesh.receiveShadow = true;
      scene.add(mesh);
    }
  }
}
