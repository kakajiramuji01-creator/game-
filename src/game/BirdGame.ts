import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing';
import { BirdModel } from './BirdModel';
import { BirdAudio } from './BirdAudio';

export type GameState = 'ready' | 'playing' | 'gameover';

export interface GameCallbacks {
  onStateChange(state: GameState): void;
  onScore(score: number, best: number): void;
}

interface Pipe {
  group: THREE.Group;
  x: number;
  gapCenter: number;
  scored: boolean;
}

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  life: number;
}

const GROUND_Y = -4.0;
const CEILING_Y = 4.6;
const PIPE_WIDTH = 0.96;
const GAP_SIZE = 2.55;
const PIPE_SPACING = 3.85;
const GRAVITY = -19.5;
const FLAP_IMPULSE = 6.3;
const MAX_FALL = -10.5;
const BIRD_RADIUS = 0.29;
const GROUND_WIDTH = 90;

export class BirdGame {
  readonly audio = new BirdAudio();
  readonly callbacks: GameCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bird = new BirdModel();
  private clock = new THREE.Clock();
  private raf = 0;
  private elapsed = 0;

  private state: GameState = 'ready';
  private score = 0;
  private best = 0;
  private birdY = 0.6;
  private birdVy = 0;
  private birdX = -2.2;
  private speed = 3.0;
  private spawnTimer = 0;
  private pipes: Pipe[] = [];
  private particles: Particle[] = [];
  private clouds: THREE.Group[] = [];
  private hills: THREE.Mesh[] = [];
  private groundTexture!: THREE.CanvasTexture;
  private pipeMaterial!: THREE.MeshPhysicalMaterial;
  private capMaterial!: THREE.MeshPhysicalMaterial;
  private pipeBodyGeo = new THREE.BoxGeometry(1, 1, 1);
  private pipeCapGeo!: THREE.BoxGeometry;
  private particleGeometry = new THREE.SphereGeometry(0.07, 8, 6);
  private particleMaterials: THREE.MeshBasicMaterial[] = [];
  private visibleWidth = 16;

  constructor(canvas: HTMLCanvasElement, callbacks: GameCallbacks) {
    this.callbacks = callbacks;
    try {
      this.best = Number(localStorage.getItem('bird-game-best') ?? 0) || 0;
    } catch {
      this.best = 0;
    }

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 100);
    this.camera.position.set(0, 0, 12.5);
    this.camera.lookAt(0, 0, 0);

    this.setupEnvironment();
    this.setupLighting();
    this.setupBackdrop();
    this.setupGround();
    this.setupMaterials();
    this.scene.add(this.bird.root);
    this.setupPostProcessing();
    this.resize();

    window.addEventListener('resize', this.resize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('pointerdown', this.onPointerDown);
  }

  private setupEnvironment(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = env.texture;
    this.scene.environmentIntensity = 0.65;
    pmrem.dispose();
  }

  private setupLighting(): void {
    this.scene.add(new THREE.HemisphereLight(0xc9e8ff, 0x4c7a45, 1.25));
    const sun = new THREE.DirectionalLight(0xfff3d4, 2.4);
    sun.position.set(4, 7, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -9;
    sun.shadow.camera.right = 9;
    sun.shadow.camera.top = 7;
    sun.shadow.camera.bottom = -7;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);
  }

  private setupBackdrop(): void {
    // Sky gradient plane
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#4aa8f5');
    grad.addColorStop(0.55, '#8fd2ff');
    grad.addColorStop(1, '#d9f3ff');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 4, 256);
    const skyTex = new THREE.CanvasTexture(c);
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 80),
      new THREE.MeshBasicMaterial({ map: skyTex, depthWrite: false }),
    );
    sky.position.z = -30;
    this.scene.add(sky);

    // Sun glow
    const sun = new THREE.Mesh(
      new THREE.CircleGeometry(1.5, 32),
      new THREE.MeshBasicMaterial({ color: 0xfff6c9, transparent: true, opacity: 0.85 }),
    );
    sun.position.set(6, 4.5, -22);
    this.scene.add(sun);

    // Distant rolling hills
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x54a77d, roughness: 0.9 });
    for (let i = 0; i < 8; i++) {
      const hill = new THREE.Mesh(new THREE.SphereGeometry(2.8 + (i % 3) * 0.8, 20, 14), hillMat);
      hill.scale.set(1.6, 0.75, 0.4);
      hill.position.set(-14 + i * 4.6, GROUND_Y - 0.6, -14);
      this.hills.push(hill);
      this.scene.add(hill);
    }

    // Fluffy clouds
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      emissive: 0x335577,
      emissiveIntensity: 0.05,
    });
    for (let i = 0; i < 7; i++) {
      const cloud = new THREE.Group();
      const puffs = 3 + (i % 3);
      for (let p = 0; p < puffs; p++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.45 + (p % 2) * 0.2, 14, 10), cloudMat);
        puff.position.set((p - puffs / 2) * 0.55, Math.sin(p * 1.7) * 0.12, 0);
        cloud.add(puff);
      }
      cloud.position.set(-12 + i * 4.2, 1.5 + (i % 4) * 0.95, -8 - (i % 3) * 2);
      this.clouds.push(cloud);
      this.scene.add(cloud);
    }
  }

  private setupGround(): void {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#79c85c';
    ctx.fillRect(0, 0, 128, 18);
    ctx.fillStyle = '#5fa846';
    ctx.fillRect(0, 18, 128, 8);
    ctx.fillStyle = '#d7ac72';
    ctx.fillRect(0, 26, 128, 102);
    ctx.fillStyle = '#c3965f';
    for (let x = 0; x < 128; x += 32) {
      ctx.fillRect(x + 4, 40, 10, 6);
      ctx.fillRect(x + 18, 76, 12, 6);
      ctx.fillRect(x + 8, 106, 8, 5);
    }
    this.groundTexture = new THREE.CanvasTexture(c);
    this.groundTexture.colorSpace = THREE.SRGBColorSpace;
    this.groundTexture.wrapS = THREE.RepeatWrapping;
    this.groundTexture.wrapT = THREE.ClampToEdgeWrapping;
    this.groundTexture.repeat.set(12, 1);

    const ground = new THREE.Mesh(
      new THREE.BoxGeometry(GROUND_WIDTH, 4, 44),
      new THREE.MeshStandardMaterial({ map: this.groundTexture, roughness: 0.85 }),
    );
    ground.position.set(0, GROUND_Y - 2, -12);
    ground.receiveShadow = true;
    this.scene.add(ground);
  }

  private setupMaterials(): void {
    this.pipeMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x57cf6d,
      roughness: 0.28,
      metalness: 0.05,
      clearcoat: 0.65,
      clearcoatRoughness: 0.2,
    });
    this.capMaterial = new THREE.MeshPhysicalMaterial({
      color: 0x3da856,
      roughness: 0.25,
      clearcoat: 0.7,
    });
    this.pipeCapGeo = new THREE.BoxGeometry(PIPE_WIDTH + 0.22, 0.26, 1.28);
    for (const color of [0xffd34e, 0xffffff, 0x7ad7ff, 0xff8a3d]) {
      this.particleMaterials.push(new THREE.MeshBasicMaterial({ color }));
    }
  }

  private setupPostProcessing(): void {
    try {
      this.composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType });
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = new BloomEffect({ intensity: 0.22, luminanceThreshold: 0.9, mipmapBlur: true });
      const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
      const vignette = new VignetteEffect({ offset: 0.3, darkness: 0.3 });
      this.composer.addPass(new EffectPass(this.camera, bloom, tone, vignette));
    } catch (err) {
      console.warn('Post-processing unavailable, rendering directly:', err);
      this.composer = null;
    }
  }

  private resize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const aspect = w / h;
    // Pull the camera back on portrait screens so the play field stays readable.
    this.camera.position.z = aspect < 1 ? 12.5 * (1 + (1 - aspect) * 0.85) : 12.5;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    const visibleHeight = 2 * this.camera.position.z * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.visibleWidth = visibleHeight * this.camera.aspect;
    this.birdX = -Math.min(2.4, this.visibleWidth * 0.22);
    this.bird.root.position.x = this.birdX;
    this.groundTexture.repeat.x = Math.max(8, Math.round(this.visibleWidth / 1.6));
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
      if ((e.target as HTMLElement | null)?.closest('button, a')) return;
      e.preventDefault();
      this.action();
    } else if (e.code === 'KeyR' || e.code === 'Enter') {
      if (this.state === 'gameover') this.start();
    }
  };

  private onPointerDown = (e: PointerEvent): void => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a')) return;
    this.action();
  };

  /** Primary player action: start from ready, flap while playing, restart on game over. */
  action(): void {
    void this.audio.unlock().catch(() => {});
    if (this.state === 'ready') {
      this.start();
      this.flap();
    } else if (this.state === 'playing') {
      this.flap();
    } else {
      this.start();
      this.flap();
    }
  }

  start(): void {
    this.state = 'playing';
    this.score = 0;
    this.birdY = 0.6;
    this.birdVy = 0;
    this.speed = 3.0;
    this.spawnTimer = 0;
    for (const pipe of this.pipes) this.scene.remove(pipe.group);
    this.pipes = [];
    for (const p of this.particles) this.scene.remove(p.mesh);
    this.particles = [];
    this.spawnPipe(this.visibleWidth / 2 + 1.5);
    this.callbacks.onScore(0, this.best);
    this.callbacks.onStateChange('playing');
  }

  flap(): void {
    this.birdVy = FLAP_IMPULSE;
    this.bird.onFlap();
    this.audio.flap();
    this.spawnParticles(this.birdX - 0.3, this.birdY - 0.05, 3, 0xffd34e);
  }

  private spawnPipe(x: number): void {
    const gapCenter = THREE.MathUtils.randFloat(-1.35, 1.75);
    const gapBottom = gapCenter - GAP_SIZE / 2;
    const gapTop = gapCenter + GAP_SIZE / 2;
    const topHeight = CEILING_Y + 2 - gapTop;
    const bottomHeight = gapBottom - (GROUND_Y - 1);

    const group = new THREE.Group();
    const makeSegment = (height: number, y: number, capAtBottom: boolean): void => {
      const body = new THREE.Mesh(this.pipeBodyGeo, this.pipeMaterial);
      body.scale.set(PIPE_WIDTH, height, 1.1);
      body.position.set(0, y, 0);
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);
      const cap = new THREE.Mesh(this.pipeCapGeo, this.capMaterial);
      cap.position.set(0, capAtBottom ? y - height / 2 + 0.13 : y + height / 2 - 0.13, 0);
      cap.castShadow = true;
      group.add(cap);
    };
    makeSegment(topHeight, gapTop + topHeight / 2, true);
    makeSegment(bottomHeight, GROUND_Y - 1 + bottomHeight / 2, false);

    group.position.set(x, 0, 0);
    this.scene.add(group);
    this.pipes.push({ group, x, gapCenter, scored: false });
  }

  private spawnParticles(x: number, y: number, count: number, color: number): void {
    const mat = this.particleMaterials.find((m) => m.color.getHex() === color)
      ?? this.particleMaterials[0];
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 70) break;
      const mesh = new THREE.Mesh(this.particleGeometry, mat);
      mesh.position.set(x, y, THREE.MathUtils.randFloat(-0.2, 0.4));
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: THREE.MathUtils.randFloat(-2.2, -0.4),
        vy: THREE.MathUtils.randFloat(-1.2, 2.2),
        life: THREE.MathUtils.randFloat(0.35, 0.7),
      });
    }
  }

  private hitsPipe(pipe: Pipe): boolean {
    const half = PIPE_WIDTH / 2 + BIRD_RADIUS * 0.85;
    if (Math.abs(this.birdX - pipe.x) > half) return false;
    const gapBottom = pipe.gapCenter - GAP_SIZE / 2;
    const gapTop = pipe.gapCenter + GAP_SIZE / 2;
    return this.birdY - BIRD_RADIUS < gapBottom || this.birdY + BIRD_RADIUS > gapTop;
  }

  private gameOver(): void {
    this.state = 'gameover';
    this.audio.hit();
    this.spawnParticles(this.birdX, this.birdY, 14, 0xff8a3d);
    if (this.score > this.best) {
      this.best = this.score;
      try {
        localStorage.setItem('bird-game-best', String(this.best));
      } catch {
        // ignore storage errors
      }
    }
    this.callbacks.onStateChange('gameover');
  }

  private update(dt: number): void {
    this.elapsed += dt;
    const active = this.state === 'playing';
    const scrollSpeed = this.state === 'gameover' ? 0 : active ? this.speed : 1.1;

    // Parallax backdrop & scrolling ground
    this.groundTexture.offset.x +=
      (scrollSpeed * dt * this.groundTexture.repeat.x) / GROUND_WIDTH;
    for (const cloud of this.clouds) {
      cloud.position.x -= scrollSpeed * dt * 0.18;
      if (cloud.position.x < -this.visibleWidth / 2 - 4) {
        cloud.position.x = this.visibleWidth / 2 + 4;
      }
    }
    for (const hill of this.hills) {
      hill.position.x -= scrollSpeed * dt * 0.08;
      if (hill.position.x < -this.visibleWidth / 2 - 6) {
        hill.position.x = this.visibleWidth / 2 + 6;
      }
    }

    if (active) {
      this.birdVy = Math.max(MAX_FALL, this.birdVy + GRAVITY * dt);
      this.birdY += this.birdVy * dt;
      if (this.birdY > CEILING_Y - BIRD_RADIUS) {
        this.birdY = CEILING_Y - BIRD_RADIUS;
        this.birdVy = Math.min(0, this.birdVy);
      }
      if (this.birdY <= GROUND_Y + BIRD_RADIUS) {
        this.birdY = GROUND_Y + BIRD_RADIUS;
        this.gameOver();
      }
    } else if (this.state === 'ready') {
      this.birdY = 0.6 + Math.sin(this.elapsed * 3.5) * 0.18;
      this.birdVy = Math.cos(this.elapsed * 3.5) * 0.6;
    } else {
      // Bird tumbles down after game over
      if (this.birdY > GROUND_Y + BIRD_RADIUS) {
        this.birdVy = Math.max(MAX_FALL, this.birdVy + GRAVITY * dt);
        this.birdY = Math.max(GROUND_Y + BIRD_RADIUS, this.birdY + this.birdVy * dt);
      }
    }

    this.bird.root.position.set(this.birdX, this.birdY, 0);
    this.bird.update(dt, this.elapsed, this.birdVy, active);
    if (this.state === 'gameover') {
      this.bird.root.rotation.z = THREE.MathUtils.lerp(this.bird.root.rotation.z, -1.25, dt * 6);
    }

    // Pipes
    if (active) {
      this.spawnTimer += dt * this.speed;
      if (this.spawnTimer >= PIPE_SPACING) {
        this.spawnTimer -= PIPE_SPACING;
        this.spawnPipe(this.visibleWidth / 2 + PIPE_WIDTH);
      }
    }
    for (let i = this.pipes.length - 1; i >= 0; i--) {
      const pipe = this.pipes[i];
      pipe.x -= scrollSpeed * dt;
      pipe.group.position.x = pipe.x;
      if (active) {
        if (!pipe.scored && pipe.x + PIPE_WIDTH / 2 < this.birdX - BIRD_RADIUS) {
          pipe.scored = true;
          this.score++;
          this.speed = Math.min(4.8, 3.0 + this.score * 0.06);
          this.audio.score();
          this.spawnParticles(this.birdX + 0.4, this.birdY + 0.2, 5, 0x7ad7ff);
          this.callbacks.onScore(this.score, this.best);
        }
        if (this.hitsPipe(pipe)) this.gameOver();
      }
      if (pipe.x < -this.visibleWidth / 2 - 3) {
        this.scene.remove(pipe.group);
        this.pipes.splice(i, 1);
      }
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vy += GRAVITY * 0.45 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.scale.setScalar(Math.max(0, p.life * 1.4));
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
      }
    }
  }

  private loop = (): void => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.update(dt);
    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  };

  startLoop(): void {
    if (this.raf) return;
    this.clock.start();
    this.loop();
  }

  getState(): GameState {
    return this.state;
  }

  getScore(): number {
    return this.score;
  }

  getBest(): number {
    return this.best;
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('pointerdown', this.onPointerDown);
    this.audio.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
