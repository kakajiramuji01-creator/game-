import * as THREE from 'three';

// ---------- helpers ----------

function makeCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(canvas: HTMLCanvasElement, repeat = 1, srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function speckle(
  ctx: CanvasRenderingContext2D, w: number, h: number,
  colors: string[], count: number, minR: number, maxR: number, alpha: number,
) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[(Math.random() * colors.length) | 0];
    ctx.globalAlpha = alpha * (0.35 + Math.random() * 0.65);
    const r = minR + Math.random() * (maxR - minR);
    ctx.beginPath();
    ctx.ellipse(
      Math.random() * w, Math.random() * h,
      r, r * (0.5 + Math.random() * 0.8), Math.random() * Math.PI, 0, Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function blotches(
  ctx: CanvasRenderingContext2D, w: number, h: number,
  colors: string[], count: number, alpha: number,
) {
  for (let i = 0; i < count; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = 50 + Math.random() * 130;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, colors[(Math.random() * colors.length) | 0]);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1;
}

function roughnessCanvas(base: number, spread: number, size = 256) {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = `rgb(${base},${base},${base})`;
  ctx.fillRect(0, 0, size, size);
  const shades: string[] = [];
  for (let i = 0; i < 6; i++) {
    const v = Math.max(0, Math.min(255, base + (Math.random() - 0.5) * spread * 2));
    shades.push(`rgb(${v | 0},${v | 0},${v | 0})`);
  }
  speckle(ctx, size, size, shades, 1500, 1, 5, 0.5);
  return c;
}

// ---------- texture painters (canvas par bane hue) ----------

/** Reti-bhure (sandstone) plaster — haveli ki deewarein. */
function sandstone(base: string, dark: string, light: string) {
  const S = 512;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);
  blotches(ctx, S, S, [dark, light], 26, 0.1);
  speckle(ctx, S, S, [dark, light], 2400, 0.6, 2.4, 0.15);
  // halki geeli lakeerein
  for (let i = 0; i < 36; i++) {
    ctx.strokeStyle = dark;
    ctx.globalAlpha = 0.04 + Math.random() * 0.05;
    ctx.lineWidth = 1 + Math.random() * 3;
    const x = Math.random() * S;
    ctx.beginPath();
    ctx.moveTo(x, Math.random() * S * 0.4);
    ctx.lineTo(x + (Math.random() - 0.5) * 12, S * (0.5 + Math.random() * 0.5));
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return c;
}

/** Lakdi (wood) — darwaze, khidkiyan, board. */
function wood() {
  const S = 512;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#8a4f2a';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 90; i++) {
    const y = Math.random() * S;
    ctx.strokeStyle = Math.random() < 0.5 ? '#6e3d1e' : '#a86a38';
    ctx.globalAlpha = 0.1 + Math.random() * 0.2;
    ctx.lineWidth = 0.8 + Math.random() * 2.2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= S; x += 32) {
      ctx.lineTo(x, y + Math.sin(x * 0.02 + i) * 3 + (Math.random() - 0.5) * 2);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const x = Math.random() * S, y = Math.random() * S;
    ctx.strokeStyle = '#5a3013';
    for (let r = 10; r > 0; r -= 2) {
      ctx.globalAlpha = 0.14;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.6, r, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = '#4a2810';
  ctx.lineWidth = 2;
  for (const y of [S / 3, (2 * S) / 3]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(S, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  return c;
}

/** Mitti / dhool wali zameen. */
function ground() {
  const S = 512;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#b8a888';
  ctx.fillRect(0, 0, S, S);
  blotches(ctx, S, S, ['#a08c6c', '#cbbd9c', '#8f7d5e'], 30, 0.14);
  speckle(ctx, S, S, ['#8f7d5e', '#cbbd9c', '#6f6249'], 3200, 0.5, 2, 0.2);
  // chhote patthar
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * S, y = Math.random() * S, r = 1.5 + Math.random() * 3.5;
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#9a9a92';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#e8e2d0';
    ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  return c;
}

/** Gali ka farsh — pathrile (cobble) pattern. */
function street() {
  const S = 512;
  const c = makeCanvas(S, S);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#6f675c';
  ctx.fillRect(0, 0, S, S);
  const rows = 8, cols = 8, cw = S / cols, ch = S / rows;
  for (let ry = 0; ry < rows; ry++) {
    const off = (ry % 2) * (cw / 2);
    for (let cx = -1; cx < cols + 1; cx++) {
      const x = cx * cw + off, y = ry * ch;
      const v = (Math.random() - 0.5) * 26;
      ctx.fillStyle = `rgb(${(143 + v) | 0},${(133 + v) | 0},${(120 + v) | 0})`;
      ctx.fillRect(x + 3, y + 3, cw - 6, ch - 6);
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x + 3, y + 3, cw - 6, 3);
      ctx.globalAlpha = 1;
    }
  }
  speckle(ctx, S, S, ['#5d564c', '#a39a8c'], 1600, 0.5, 1.8, 0.16);
  return c;
}

// ---------- PBR material factories ----------

function pbr(opts: {
  map: THREE.Texture;
  roughness: number;
  roughBase?: number;
  roughSpread?: number;
  bump?: number;
  metalness?: number;
  envMapIntensity?: number;
  repeat?: number;
}) {
  const bumpMap = opts.bump !== undefined ? opts.map.clone() : undefined;
  if (bumpMap) {
    bumpMap.colorSpace = THREE.NoColorSpace;
    bumpMap.needsUpdate = true;
  }
  return new THREE.MeshStandardMaterial({
    map: opts.map,
    bumpMap,
    bumpScale: opts.bump ?? 0,
    roughnessMap: toTexture(
      roughnessCanvas(opts.roughBase ?? 210, opts.roughSpread ?? 35),
      opts.repeat ?? 1, false,
    ),
    roughness: opts.roughness,
    metalness: opts.metalness ?? 0,
    envMapIntensity: opts.envMapIntensity ?? 0.55,
  });
}

/** Haveli ke saare PBR materials — keys haveli.ts ke Mat naam se milte hain. */
export function createHaveliMaterials(): Record<string, THREE.Material> {
  const stoneC = sandstone('#a9544a', '#7a3a33', '#c4766a');
  const lightC = sandstone('#c4766a', '#a9544a', '#d99a8c');
  const darkC = sandstone('#7a3a33', '#5e2a24', '#96504a');
  const whiteC = sandstone('#d9cfc0', '#b8ab98', '#ece3d4');
  const woodC = wood();

  return {
    stone: pbr({ map: toTexture(stoneC, 2), roughness: 1, roughBase: 215, roughSpread: 30, bump: 0.5, repeat: 2 }),
    light: pbr({ map: toTexture(lightC, 2), roughness: 1, roughBase: 210, roughSpread: 30, bump: 0.5, repeat: 2 }),
    dark: pbr({ map: toTexture(darkC, 2), roughness: 1, roughBase: 205, roughSpread: 35, bump: 0.5, repeat: 2 }),
    wood: pbr({ map: toTexture(woodC, 1), roughness: 0.95, roughBase: 175, roughSpread: 45, bump: 0.6 }),
    // safed rang — halka chamakdaar paint
    white: pbr({ map: toTexture(whiteC, 1), roughness: 0.6, roughBase: 150, roughSpread: 30, bump: 0.25, envMapIntensity: 0.7 }),
    // rang-birange shutter — clearcoat paint
    teal: new THREE.MeshPhysicalMaterial({
      color: 0x7fc8b0, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 0.9,
    }),
    // khidki ka sheesha — chamakdaar, reflective glass
    blue: new THREE.MeshPhysicalMaterial({
      color: 0x27459a, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.6,
    }),
    green: new THREE.MeshPhysicalMaterial({
      color: 0x2f7a4a, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.6,
    }),
  };
}

function setRepeat(m: THREE.MeshStandardMaterial, x: number, y: number) {
  for (const t of [m.map, m.bumpMap, m.roughnessMap]) {
    if (t) t.repeat.set(x, y);
  }
  return m;
}

export function groundMaterial() {
  const m = pbr({ map: toTexture(ground(), 1), roughness: 1, roughBase: 230, roughSpread: 25, bump: 0.35, envMapIntensity: 0.35 });
  return setRepeat(m, 10, 14);
}

/** Wet reflector shader ke liye pathar ka albedo (repeat shader mein hota hai). */
export function streetAlbedoTexture() {
  return toTexture(street(), 1);
}

export function streetMaterial() {
  const m = pbr({ map: toTexture(street(), 1), roughness: 1, roughBase: 220, roughSpread: 30, bump: 0.7, envMapIntensity: 0.4 });
  return setRepeat(m, 2, 14);
}

export function wallMaterial() {
  const m = pbr({ map: toTexture(sandstone('#c4766a', '#a9544a', '#d99a8c'), 1), roughness: 1, roughBase: 215, roughSpread: 30, bump: 0.5 });
  return setRepeat(m, 3, 1);
}

export function woodMaterial() {
  return pbr({ map: toTexture(wood(), 1), roughness: 0.95, roughBase: 175, roughSpread: 45, bump: 0.6 });
}

/** Baked contact-AO (imli hue chhaya) ke liye grayscale alpha gradient. */
export function aoTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d')!;
  // alphaMap green channel padhta hai: safed = opaque chhaya, kala = transparent
  const g = ctx.createLinearGradient(0, 0, 128, 0);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.3, '#888888');
  g.addColorStop(1, '#000000');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** Ped / khambhe ke neeche gol contact AO. */
export function aoSpotTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.45, '#777777');
  g.addColorStop(1, '#000000');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** Lamp ki roshni ka glow halo (sprite). */
export function glowTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,240,190,1)');
  g.addColorStop(0.25, 'rgba(255,200,110,0.55)');
  g.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
