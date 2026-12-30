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
import { Track } from '../world/track';
import { buildWorld, type BuiltWorld } from '../world/city';
import { CarModel } from '../car/CarModel';
import { CarPhysics } from '../car/CarPhysics';
import { Traffic } from '../car/Traffic';
import { RaceSystem, loadRecords, saveRecords, type RaceMode, type RaceRecords } from '../race/RaceSystem';
import { Hud } from '../ui/Hud';
import { Menus, type Screen } from '../ui/Menus';
import { SettingsStore, type Settings } from './Settings';
import { InputManager } from './Input';
import { AudioSystem } from './AudioSystem';

type AppState = 'menu' | 'countdown' | 'racing' | 'paused' | 'finished';

const MODES: RaceMode[] = ['quick', 'timetrial', 'freeroam'];

/** Wires the renderer, world, car, race systems, HUD and menus together. */
export class GameApp {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly clock = new THREE.Clock();
  private readonly settings = new SettingsStore();
  private readonly input = new InputManager();
  private readonly audio: AudioSystem;
  private readonly track = new Track();
  private readonly world: BuiltWorld;
  private readonly car = new CarModel();
  private readonly physics = new CarPhysics(this.track);
  private readonly traffic: Traffic;
  private readonly hud: Hud;
  private readonly menus: Menus;
  private readonly sun: THREE.DirectionalLight;
  private readonly cameraTarget = new THREE.Vector3();
  private readonly lookAhead = new THREE.Vector3();
  private readonly desired = new THREE.Vector3();
  private composer: EffectComposer | null = null;
  private bloom: BloomEffect | null = null;

  private race: RaceSystem;
  private mode: RaceMode = 'quick';
  private state: AppState = 'menu';
  private countdownUntil = 0;
  private countdownLabel = '';
  private hitCooldown = 0;
  private pausedDuringRace = false;
  private shake = 0;
  private elapsed = 0;
  private raf = 0;
  private records: Record<RaceMode, RaceRecords>;

  constructor(canvas: HTMLCanvasElement, hudRoot: HTMLElement) {
    this.records = {
      quick: loadRecords('quick'),
      timetrial: loadRecords('timetrial'),
      freeroam: loadRecords('freeroam'),
    };

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.2, 2600);
    this.scene.fog = new THREE.Fog(0xe6c49b, 240, this.settings.preset.fogFar);

    this.world = buildWorld(this.track);
    this.scene.add(this.world.group);
    this.scene.add(this.car.root);

    this.traffic = new Traffic(this.track, 14);
    this.scene.add(this.traffic.group);

    this.physics.setObstacles(this.world.obstacles);
    this.setupEnvironment();
    this.sun = this.setupLighting();
    this.setupPostProcessing();

    this.audio = new AudioSystem(this.settings);
    this.input.firstGesture = () => {
      void this.audio.unlock().catch(() => {});
    };

    this.hud = new Hud(hudRoot, this.track, {
      touch: this.input.touch,
      onPause: () => this.togglePause(),
      onToggleSound: () => {
        this.settings.update({ sound: !this.settings.settings.sound });
        return !this.settings.settings.sound;
      },
      onToggleMinimap: () => {
        this.settings.update({ minimap: !this.settings.settings.minimap });
        return this.settings.settings.minimap;
      },
      minimap: this.settings.settings.minimap,
      landmarks: this.world.landmarks,
    });

    this.menus = new Menus(
      hudRoot,
      {
        onStart: (mode) => this.startRace(mode),
        onResume: () => this.resume(),
        onRestart: () => this.startRace(this.mode),
        onMenu: () => this.toMenu(),
        onSettings: () => this.menus.show('settings'),
        onBack: () => this.menus.show(this.state === 'paused' ? 'pause' : 'main'),
        onSettingsChange: (patch) => this.updateSettings(patch),
      },
      this.settings.settings,
      this.records,
    );

    this.race = new RaceSystem(this.track, this.mode, this.records[this.mode]);
    this.settings.subscribe((next) => this.onSettingsChanged(next));
    this.onSettingsChanged(this.settings.settings);

    window.addEventListener('resize', this.onResize);
    window.addEventListener('pointerdown', () => void this.audio.unlock().catch(() => {}), { once: true });

    this.resetPose();
    this.toMenu();
    this.startLoop();
  }

  // ---------------------------------------------------------------- setup --
  private setupEnvironment(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = env.texture;
    this.scene.environmentIntensity = 0.5;
    pmrem.dispose();
  }

  private setupLighting(): THREE.DirectionalLight {
    this.scene.add(new THREE.HemisphereLight(0xffe3bd, 0x8a6a4a, 1.1));

    const sun = new THREE.DirectionalLight(0xffd7a1, 3);
    sun.castShadow = true;
    sun.shadow.camera.left = -55;
    sun.shadow.camera.right = 55;
    sun.shadow.camera.top = 55;
    sun.shadow.camera.bottom = -55;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 260;
    sun.shadow.bias = -0.0007;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
    this.scene.add(sun.target);

    const fill = new THREE.DirectionalLight(0x9dc7ff, 0.4);
    fill.position.set(-50, 30, 60);
    this.scene.add(fill);
    return sun;
  }

  private setupPostProcessing(): void {
    try {
      this.composer = new EffectComposer(this.renderer, { frameBufferType: THREE.HalfFloatType });
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new BloomEffect({ intensity: 0.5, luminanceThreshold: 0.85, mipmapBlur: true });
      const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
      const vignette = new VignetteEffect({ offset: 0.28, darkness: 0.4 });
      this.composer.addPass(new EffectPass(this.camera, this.bloom, tone, vignette));
    } catch (error) {
      console.warn('Post-processing unavailable:', error);
      this.composer = null;
    }
  }

  /** Applies a settings patch (quality, sound, camera, minimap). */
  updateSettings(patch: Partial<Settings>): void {
    this.settings.update(patch);
  }

  private onSettingsChanged(settings: Settings): void {
    this.applyQuality();
    this.menus.applySettings(settings);
    this.hud.setSoundMuted(!settings.sound);
    this.audio.setEngine(0, 0, false);
  }

  private applyQuality(): void {
    const preset = this.settings.preset;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.pixelRatio));
    this.renderer.shadowMap.enabled = preset.shadows;
    this.sun.castShadow = preset.shadows;
    if (this.sun.shadow.mapSize.width !== preset.shadowMapSize) {
      this.sun.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    if (this.bloom) this.bloom.blendMode.opacity.value = preset.bloom ? 1 : 0;
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.near = preset.fogFar * 0.3;
      this.scene.fog.far = preset.fogFar;
    }
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer?.setSize(window.innerWidth, window.innerHeight);
  }

  private onResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer?.setSize(window.innerWidth, window.innerHeight);
  };

  // ------------------------------------------------------------ race flow --
  private startRace(mode: RaceMode): void {
    this.mode = mode;
    this.race = new RaceSystem(this.track, mode, this.records[mode]);
    this.physics.reset();
    this.traffic.group.visible = mode !== 'timetrial';
    this.menus.hide();
    this.hud.countdown(null);
    this.state = 'countdown';
    this.countdownUntil = performance.now() + 3400;
    this.countdownLabel = '';
    this.hitCooldown = 0;
    this.pausedDuringRace = false;
    this.shake = 0;
    void this.audio.unlock().catch(() => {});
    this.resetPose();
  }

  private beginRace(now: number): void {
    this.state = 'racing';
    this.race.start(now);
    this.hud.countdown(null);
  }

  private togglePause(): void {
    if (this.state === 'racing' || this.state === 'countdown') {
      this.pausedDuringRace = this.state === 'racing';
      this.state = 'paused';
      this.race.pause(performance.now());
      this.menus.show('pause');
      this.hud.countdown(null);
    } else if (this.state === 'paused') {
      this.resume();
    }
  }

  private resume(): void {
    if (this.state !== 'paused') return;
    this.menus.hide();
    if (this.race.finished) {
      this.state = 'finished';
      return;
    }
    const now = performance.now();
    if (this.pausedDuringRace) {
      this.race.resume(now);
      this.state = 'racing';
    } else {
      // paused during the countdown — replay a short one
      this.state = 'countdown';
      this.countdownUntil = now + 1600;
      this.countdownLabel = '';
    }
  }

  private toMenu(): void {
    this.state = 'menu';
    this.pausedDuringRace = false;
    this.race.stop();
    this.physics.reset();
    this.menus.setRecords(this.records);
    this.menus.show('main');
    this.hud.countdown(null);
    this.resetPose();
  }

  private finishRace(total: number, bestLap: number): void {
    this.state = 'finished';
    const record = this.records[this.mode].bestRace === 0 || total < this.records[this.mode].bestRace;
    const records: RaceRecords = {
      bestLap: bestLap || this.records[this.mode].bestLap,
      bestRace: record ? total : this.records[this.mode].bestRace,
    };
    this.records = { ...this.records, [this.mode]: records };
    saveRecords(this.mode, records);
    this.menus.setRecords(this.records);
    this.menus.showResults(
      'Race Complete',
      record ? 'New personal best around the old city!' : 'Clean run through the haveli lanes.',
      total,
      bestLap,
      record,
    );
    this.audio.chime();
  }

  private resetPose(): void {
    const p = this.physics.position;
    this.car.root.position.set(p.x, 0, p.y);
    this.car.root.rotation.set(0, this.physics.heading, 0);
    const fx = this.physics.forwardX;
    const fz = this.physics.forwardZ;
    this.camera.position.set(p.x - fx * 11, 6.2, p.y - fz * 11);
    this.cameraTarget.set(p.x + fx * 6, 1.4, p.y + fz * 6);
    this.camera.lookAt(this.cameraTarget);
  }

  // --------------------------------------------------------------- camera --
  private updateCamera(dt: number): void {
    const p = this.physics.position;
    const heading = this.physics.heading;
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const ratio = Math.min(1, this.physics.speedKmh / 220);
    const hood = this.settings.settings.camera === 'hood';

    if (this.state === 'menu') {
      this.elapsed += dt;
      const angle = this.elapsed * 0.28;
      this.desired.set(p.x + Math.sin(angle) * 13, 5.6, p.y + Math.cos(angle) * 13);
      this.camera.position.lerp(this.desired, 1 - Math.exp(-dt * 2.2));
      this.cameraTarget.set(p.x, 1.2, p.y);
    } else if (hood) {
      this.desired.set(p.x + fx * 0.4, 1.35, p.y + fz * 0.4);
      this.camera.position.lerp(this.desired, 1 - Math.exp(-dt * 18));
      this.lookAhead.set(p.x + fx * 24, 1.7, p.y + fz * 24);
      this.cameraTarget.lerp(this.lookAhead, 1 - Math.exp(-dt * 12));
    } else {
      const distance = 9.6 + ratio * 2.8;
      const height = 3.9 + ratio * 0.55;
      this.desired.set(p.x - fx * distance, height, p.y - fz * distance);
      this.camera.position.lerp(this.desired, 1 - Math.exp(-dt * 6.5));
      this.lookAhead.set(p.x + fx * 9, 1.35, p.y + fz * 9);
      this.cameraTarget.lerp(this.lookAhead, 1 - Math.exp(-dt * 8));
    }

    const fov = hood ? 74 : 62 + ratio * 12 + (this.physics.boosting ? 5 : 0);
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(this.cameraTarget);
    if (!hood) {
      const targetRoll = -this.input.drive.steer * 0.03 * (0.4 + ratio);
      this.camera.rotation.z = THREE.MathUtils.lerp(this.camera.rotation.z, targetRoll, 1 - Math.exp(-dt * 4));
    }

    if (this.shake > 0.001) {
      const amount = this.shake * 0.24;
      this.camera.position.x += (Math.random() - 0.5) * amount;
      this.camera.position.y += (Math.random() - 0.5) * amount;
      this.shake = Math.max(0, this.shake - dt * 2.6);
    }
  }

  private updateSun(): void {
    const p = this.physics.position;
    this.sun.position.set(p.x + 70, 58, p.y - 34);
    this.sun.target.position.set(p.x, 0, p.y);
    this.sun.target.updateMatrixWorld();
  }

  // ----------------------------------------------------------------- loop --
  private tick = (): void => {
    this.raf = requestAnimationFrame(this.tick);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const now = performance.now();

    if (this.input.consume('pause')) this.togglePause();
    if (this.input.consume('camera')) {
      this.settings.update({ camera: this.settings.settings.camera === 'chase' ? 'hood' : 'chase' });
      this.audio.blip(720, '64n');
    }
    if (this.input.consume('restart') && (this.state === 'racing' || this.state === 'finished')) {
      this.startRace(this.mode);
      return;
    }

    const paused = this.state === 'paused';
    const drive = this.state === 'racing' ? this.input.drive : { throttle: 0, brake: 0, steer: 0, drift: false, nitro: false };

    if (!paused) {
      this.physics.update(dt, drive);
      this.traffic.update(dt);
      this.hitCooldown = Math.max(0, this.hitCooldown - dt);

      if (this.state === 'countdown') {
        const remaining = this.countdownUntil - now;
        const label = remaining > 2400 ? '3' : remaining > 1600 ? '2' : remaining > 800 ? '1' : 'GO';
        if (label !== this.countdownLabel) {
          this.countdownLabel = label;
          this.hud.countdown(label);
          this.audio.blip(label === 'GO' ? 1040 : 620, label === 'GO' ? '8n' : '32n');
        }
        if (remaining <= 0) this.beginRace(now);
      }

      if (this.state === 'racing') {
        const event = this.race.update(this.physics.arc, now);
        if (event) {
          if (event.type === 'lap') {
            this.hud.toast(`LAP ${event.lap} · ${this.format(event.time ?? 0)}`);
            this.audio.blip(880, '16n');
          } else if (event.type === 'record') {
            this.hud.toast(`NEW BEST LAP · ${this.format(event.time ?? 0)}`, 'record');
            this.audio.chime();
          } else if (event.type === 'finish') {
            this.finishRace(event.time ?? 0, event.bestLap ?? 0);
          } else if (event.type === 'invalid-lap') {
            this.hud.toast('LAP NOT COUNTED');
          }
        }

        if (this.hitCooldown <= 0 && this.traffic.group.visible && this.traffic.hits(this.physics.position.x, this.physics.position.y)) {
          this.hitCooldown = 0.9;
          this.physics.velocity.multiplyScalar(0.45);
          this.shake = Math.max(this.shake, 1.15);
          this.hud.toast('TRAFFIC!');
          this.audio.setSlip(1);
        }
        if (this.physics.hitObstacle) this.shake = Math.max(this.shake, 0.8);
      }
    }

    if (this.state === 'menu' || this.state === 'paused' || this.state === 'finished') {
      this.traffic.update(dt * 0.4);
    }

    const p = this.physics.position;
    this.car.root.position.set(p.x, 0, p.y);
    this.car.root.rotation.y = this.physics.heading;
    this.car.update(dt, this.physics.forwardSpeed, drive.steer, this.physics.drifting, drive.brake > 0, this.physics.boosting);

    this.updateCamera(dt);
    this.updateSun();

    const snapshot = this.race.snapshot(now);
    this.hud.update(snapshot, this.physics.speedKmh, this.physics.nitro, this.physics.boosting);
    this.hud.drawCar(p.x, p.y, this.physics.heading);

    const ratio = Math.min(1, this.physics.speedKmh / 230);
    this.audio.setEngine(ratio, drive.throttle, this.physics.boosting);
    this.audio.setSlip(this.physics.drifting ? 1 : this.physics.scraping ? 0.55 : 0);

    if (this.composer) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  };

  private format(ms: number): string {
    const total = ms / 1000;
    const minutes = Math.floor(total / 60);
    const seconds = Math.floor(total % 60);
    const hundredths = Math.floor((total * 100) % 100);
    return `${minutes}:${seconds.toString().padStart(2, '0')}.${hundredths.toString().padStart(2, '0')}`;
  }

  private startLoop(): void {
    this.clock.start();
    this.tick();
  }

  /** Exposed for debugging from the console. */
  getState(): AppState {
    return this.state;
  }

  getAvailableModes(): RaceMode[] {
    return MODES;
  }

  show(screen: Screen): void {
    this.menus.show(screen);
  }

  dispose(): void {
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    this.input.dispose();
    this.audio.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
