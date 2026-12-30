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
import { Track } from './track';
import { buildScenery } from './scenery';
import { CarModel } from './CarModel';
import { CarController, type CarInput } from './CarController';
import { Traffic } from './Traffic';
import { CarAudio } from './CarAudio';
import { CarHud } from './hud';

type RaceState = 'menu' | 'racing' | 'finished';

const TOTAL_LAPS = 3;
const BEST_LAP_KEY = 'bikaner-best-lap';

/** NFS-flavoured street racer through a procedural Bikaner old city. */
export class CarGame {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly clock = new THREE.Clock();
  private readonly track: Track;
  private readonly controller: CarController;
  private readonly car = new CarModel();
  private readonly traffic: Traffic;
  private readonly audio = new CarAudio();
  private readonly hud: CarHud;
  private readonly sun: THREE.DirectionalLight;
  private composer: EffectComposer | null = null;

  private readonly keys = new Set<string>();
  private readonly cameraTarget = new THREE.Vector3();
  private readonly cameraDesired = new THREE.Vector3();
  private readonly lookAhead = new THREE.Vector3();

  private state: RaceState = 'menu';
  private lap = 1;
  private lastArc = 0;
  private raceStart = 0;
  private lapStart = 0;
  private bestLap = 0;
  private lapProgress = 0;
  private shake = 0;
  private hitCooldown = 0;
  private raf = 0;
  private elapsed = 0;

  constructor(canvas: HTMLCanvasElement, hudRoot: HTMLElement) {
    this.track = new Track();
    this.controller = new CarController(this.track);
    this.traffic = new Traffic(this.track, 11);

    try {
      this.bestLap = Number(localStorage.getItem(BEST_LAP_KEY) ?? 0) || 0;
    } catch {
      this.bestLap = 0;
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

    this.camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.2, 1600);
    this.camera.position.set(-70, 8, -70);

    this.scene.fog = new THREE.Fog(0xe6c49b, 200, 760);
    this.scene.add(buildScenery(this.track));
    this.scene.add(this.car.root);
    this.scene.add(this.traffic.group);

    this.setupEnvironment();
    this.sun = this.setupLighting();
    this.setupPostProcessing();

    this.hud = new CarHud(hudRoot, this.track, TOTAL_LAPS, {
      onAction: () => this.onPrimaryAction(),
      onMute: () => {
        const muted = !this.audio.isMuted();
        this.audio.setMuted(muted);
        return muted;
      },
    });
    this.hud.showMenu(this.bestLap);

    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('pointerdown', this.onFirstGesture, { once: true });

    this.resetPose();
    this.startLoop();
  }

  private setupEnvironment(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = env.texture;
    this.scene.environmentIntensity = 0.5;
    pmrem.dispose();
  }

  private setupLighting(): THREE.DirectionalLight {
    this.scene.add(new THREE.HemisphereLight(0xffe3bd, 0x8a6a4a, 1.15));

    const sun = new THREE.DirectionalLight(0xffd7a1, 3.1);
    sun.position.set(60, 46, -26);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -48;
    sun.shadow.camera.right = 48;
    sun.shadow.camera.top = 48;
    sun.shadow.camera.bottom = -48;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 240;
    sun.shadow.bias = -0.0007;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
    this.scene.add(sun.target);

    const fill = new THREE.DirectionalLight(0x9dc7ff, 0.45);
    fill.position.set(-50, 30, 60);
    this.scene.add(fill);
    return sun;
  }

  private setupPostProcessing(): void {
    try {
      this.composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType });
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = new BloomEffect({ intensity: 0.55, luminanceThreshold: 0.82, mipmapBlur: true });
      const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
      const vignette = new VignetteEffect({ offset: 0.28, darkness: 0.42 });
      this.composer.addPass(new EffectPass(this.camera, bloom, tone, vignette));
    } catch (err) {
      console.warn('Post-processing unavailable, rendering directly:', err);
      this.composer = null;
    }
  }

  private onResize = (): void => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer?.setSize(width, height);
  };

  private onFirstGesture = (): void => {
    void this.audio.unlock().catch(() => {});
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    this.keys.add(e.code);
    if (e.code === 'KeyR') this.startRace();
    if (this.state !== 'racing' && (e.code === 'Enter' || e.code === 'Space')) {
      this.onPrimaryAction();
    }
    void this.audio.unlock().catch(() => {});
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private get input(): CarInput {
    const keys = this.keys;
    const touch = this.hud.touch;
    const throttle = keys.has('KeyW') || keys.has('ArrowUp') || touch.throttle ? 1 : 0;
    const brake = keys.has('KeyS') || keys.has('ArrowDown') || touch.brake ? 1 : 0;
    const left = keys.has('KeyA') || keys.has('ArrowLeft') || touch.left;
    const right = keys.has('KeyD') || keys.has('ArrowRight') || touch.right;
    return {
      throttle,
      brake,
      steer: (right ? 1 : 0) - (left ? 1 : 0),
      drift: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      nitro: keys.has('Space') || touch.nitro,
    };
  }

  private onPrimaryAction(): void {
    void this.audio.unlock().catch(() => {});
    if (this.state === 'racing') return;
    this.startRace();
  }

  private resetPose(): void {
    this.controller.reset();
    const p = this.controller.position;
    this.car.root.position.set(p.x, 0, p.y);
    this.car.root.rotation.set(0, this.controller.heading, 0);
    const fx = this.controller.forwardX;
    const fz = this.controller.forwardZ;
    this.camera.position.set(p.x - fx * 11, 6.4, p.y - fz * 11);
    this.cameraTarget.set(p.x + fx * 6, 1.4, p.y + fz * 6);
    this.camera.lookAt(this.cameraTarget);
  }

  startRace(): void {
    this.controller.reset();
    this.lastArc = 0;
    this.lap = 1;
    this.lapProgress = 0;
    this.raceStart = performance.now();
    this.lapStart = this.raceStart;
    this.state = 'racing';
    this.hud.hideOverlay();
    this.hud.setLap(1);
    this.hud.setTime(0);
    this.resetPose();
  }

  private finishRace(): void {
    this.state = 'finished';
    const total = performance.now() - this.raceStart;
    const previous = this.readBestLap();
    const isRecord = this.bestLap > 0 && (previous === 0 || this.bestLap < previous);
    if (isRecord) {
      try {
        localStorage.setItem(BEST_LAP_KEY, String(Math.round(this.bestLap)));
      } catch {
        // ignore storage failures
      }
    }
    this.hud.showResults(total, this.bestLap, isRecord);
  }

  private readBestLap(): number {
    try {
      return Number(localStorage.getItem(BEST_LAP_KEY) ?? 0) || 0;
    } catch {
      return 0;
    }
  }

  private updateRace(now: number): void {
    const arc = this.controller.arc;
    const raw = arc - this.lastArc;
    let delta = raw;
    let wrapped = false;
    if (raw < -this.track.length / 2) {
      delta = raw + this.track.length;
      wrapped = true;
    } else if (raw > this.track.length / 2) {
      delta = raw - this.track.length;
    }
    this.lastArc = arc;
    this.lapProgress = Math.max(0, this.lapProgress + delta);

    if (wrapped && this.lapProgress > this.track.length * 0.8) {
      const lapTime = now - this.lapStart;
      if (this.bestLap === 0 || lapTime < this.bestLap) this.bestLap = lapTime;
      this.hud.setBest(this.bestLap);
      this.lap++;
      this.lapProgress = 0;
      this.lapStart = now;
      if (this.lap > TOTAL_LAPS) {
        this.finishRace();
      } else {
        this.hud.setLap(this.lap);
      }
    }

    this.hud.setTime(now - this.lapStart);

    if (this.hitCooldown <= 0 && this.traffic.hits(this.controller.position.x, this.controller.position.y)) {
      this.hitCooldown = 0.9;
      this.controller.velocity.multiplyScalar(0.42);
      this.shake = Math.max(this.shake, 1.1);
      this.audio.setSlip(1);
    }
  }

  private updateCamera(dt: number, menuOrbit: boolean): void {
    const p = this.controller.position;
    const heading = this.controller.heading;
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const speedRatio = Math.min(1, this.controller.speedKmh / 220);

    if (menuOrbit) {
      const angle = this.elapsed * 0.3;
      this.cameraDesired.set(p.x + Math.sin(angle) * 12, 5.2, p.y + Math.cos(angle) * 12);
      this.camera.position.lerp(this.cameraDesired, 1 - Math.exp(-dt * 2.4));
      this.cameraTarget.set(p.x, 1.15, p.y);
    } else {
      const distance = 9.6 + speedRatio * 2.6;
      const height = 3.9 + speedRatio * 0.5;
      this.cameraDesired.set(p.x - fx * distance, height, p.y - fz * distance);
      this.camera.position.lerp(this.cameraDesired, 1 - Math.exp(-dt * 6.5));
      this.lookAhead.set(p.x + fx * 9, 1.35, p.y + fz * 9);
      this.cameraTarget.lerp(this.lookAhead, 1 - Math.exp(-dt * 8));
    }

    const fov = 62 + speedRatio * 12 + (this.controller.boosting ? 5 : 0);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(this.cameraTarget);
    const targetRoll = -this.input.steer * 0.03 * (0.4 + speedRatio);
    this.camera.rotation.z = THREE.MathUtils.lerp(this.camera.rotation.z, targetRoll, 1 - Math.exp(-dt * 4));

    if (this.shake > 0.001) {
      const amount = this.shake * 0.24;
      this.camera.position.x += (Math.random() - 0.5) * amount;
      this.camera.position.y += (Math.random() - 0.5) * amount;
      this.shake = Math.max(0, this.shake - dt * 2.6);
    }
  }

  private updateSun(): void {
    const p = this.controller.position;
    this.sun.position.set(p.x + 70, 54, p.y - 34);
    this.sun.target.position.set(p.x, 0, p.y);
    this.sun.target.updateMatrixWorld();
  }

  private tick = (): void => {
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.elapsed += dt;
    this.hitCooldown = Math.max(0, this.hitCooldown - dt);

    const now = performance.now();
    const rawInput = this.input;
    const input: CarInput =
      this.state === 'racing'
        ? rawInput
        : { ...rawInput, throttle: 0, brake: 0, drift: false, nitro: false };

    this.controller.update(dt, input);
    if (this.state === 'racing') this.updateRace(now);

    const p = this.controller.position;
    this.car.root.position.set(p.x, 0, p.y);
    this.car.root.rotation.y = this.controller.heading;
    this.car.update(
      dt,
      this.controller.forwardSpeed,
      input.steer,
      this.controller.drifting,
      input.brake > 0,
      this.controller.boosting,
    );

    this.traffic.update(dt);
    this.updateCamera(dt, this.state === 'menu');
    this.updateSun();

    const ratio = Math.min(1, this.controller.speedKmh / 230);
    this.hud.setSpeed(this.controller.speedKmh, ratio, this.controller.boosting);
    this.hud.setNitro(this.controller.nitro);
    this.hud.drawMinimap(p.x, p.y, this.controller.heading);
    this.audio.setEngine(ratio, input.throttle, this.controller.boosting);
    this.audio.setSlip(this.controller.drifting ? 1 : this.controller.scraping ? 0.55 : 0);

    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  };

  private startLoop(): void {
    this.clock.start();
    this.tick();
  }

  getState(): RaceState {
    return this.state;
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointerdown', this.onFirstGesture);
    this.audio.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
