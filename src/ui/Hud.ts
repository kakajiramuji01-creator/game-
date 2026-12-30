import type { RaceSnapshot } from '../race/RaceSystem';
import type { Track } from '../world/track';
import type { TouchState } from '../app/Input';

export interface HudOptions {
  touch: TouchState;
  onPause: () => void;
  onToggleSound: () => boolean;
  onToggleMinimap: () => boolean;
  minimap: boolean;
  landmarks: { id: string; name: string; x: number; z: number }[];
}

function formatTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '--:--.--';
  const total = ms / 1000;
  const minutes = Math.floor(total / 60);
  const seconds = Math.floor(total % 60);
  const hundredths = Math.floor((total * 100) % 100);
  return `${minutes}:${seconds.toString().padStart(2, '0')}.${hundredths.toString().padStart(2, '0')}`;
}

/** In-race HUD: timing, sector name, speedometer, NOS, minimap and toasts. */
export class Hud {
  private readonly modeEl: HTMLElement;
  private readonly lapEl: HTMLElement;
  private readonly timeEl: HTMLElement;
  private readonly bestEl: HTMLElement;
  private readonly sectorEl: HTMLElement;
  private readonly noteEl: HTMLElement;
  private readonly speedEl: HTMLElement;
  private readonly gearEl: HTMLElement;
  private readonly gaugeEl: SVGPathElement;
  private readonly nitroEl: HTMLElement;
  private readonly countdownEl: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly soundBtn: HTMLButtonElement;
  private readonly minimapCanvas: HTMLCanvasElement;
  private readonly minimapCtx: CanvasRenderingContext2D;
  private readonly trackCanvas: HTMLCanvasElement;
  private readonly mapBounds: { minX: number; minZ: number; scale: number };
  private minimapVisible: boolean;
  private toastTimer = 0;

  constructor(
    root: HTMLElement,
    private readonly track: Track,
    private readonly options: HudOptions,
  ) {
    this.minimapVisible = options.minimap;
    const points = track.minimapPoints();
    this.mapBounds = { minX: points.minX, minZ: points.minZ, scale: points.scale };

    root.innerHTML = `
      <div class="hud-top">
        <div class="hud-panel hud-times">
          <div class="mode-chip" id="hud-mode">QUICK RACE</div>
          <div class="row"><span>LAP</span><b id="hud-lap">1 / 2</b></div>
          <div class="row"><span>LAP TIME</span><b id="hud-time">0:00.00</b></div>
          <div class="row"><span>BEST LAP</span><b id="hud-best">--:--.--</b></div>
        </div>
        <div class="hud-panel hud-sector">
          <span>SECTOR</span>
          <b id="hud-sector">Station Road</b>
          <i id="hud-sector-note"></i>
        </div>
        <div class="hud-actions">
          <button class="hud-btn" id="hud-sound" title="Sound on/off">🔊</button>
          <button class="hud-btn" id="hud-map" title="Minimap">🗺️</button>
          <button class="hud-btn" id="hud-pause" title="Pause (Esc)">⏸</button>
          <a class="hud-btn" href="?game=bird" title="Bird game">🐦</a>
          <a class="hud-btn" href="?demo=1" title="Engine demo">⚙</a>
        </div>
      </div>

      <canvas class="minimap" id="hud-map-canvas" width="180" height="180"></canvas>

      <div class="dash">
        <svg class="gauge" viewBox="0 0 200 120" aria-hidden="true">
          <path class="gauge-track" d="M14 106 A 86 86 0 0 1 186 106" pathLength="100" />
          <path class="gauge-fill" id="hud-gauge" d="M14 106 A 86 86 0 0 1 186 106" pathLength="100" />
        </svg>
        <div class="speed-read">
          <span id="hud-speed">0</span>
          <small>KM/H</small>
        </div>
        <div class="gear" id="hud-gear">N</div>
        <div class="nitro">
          <span class="nitro-label">NOS</span>
          <div class="nitro-bar"><i id="hud-nitro"></i></div>
        </div>
      </div>

      <div class="countdown" id="hud-countdown"></div>
      <div class="toast" id="hud-toast"></div>

      <div class="touch-controls" id="hud-touch">
        <div class="touch-side">
          <button data-touch="left" class="hud-interactive">◀</button>
          <button data-touch="right" class="hud-interactive">▶</button>
        </div>
        <div class="touch-side">
          <button data-touch="brake" class="hud-interactive">BRAKE</button>
          <button data-touch="nitro" class="hud-interactive nos">NOS</button>
          <button data-touch="throttle" class="hud-interactive gas">GAS</button>
        </div>
      </div>
    `;

    this.modeEl = root.querySelector('#hud-mode')!;
    this.lapEl = root.querySelector('#hud-lap')!;
    this.timeEl = root.querySelector('#hud-time')!;
    this.bestEl = root.querySelector('#hud-best')!;
    this.sectorEl = root.querySelector('#hud-sector')!;
    this.noteEl = root.querySelector('#hud-sector-note')!;
    this.speedEl = root.querySelector('#hud-speed')!;
    this.gearEl = root.querySelector('#hud-gear')!;
    this.gaugeEl = root.querySelector('#hud-gauge')!;
    this.nitroEl = root.querySelector('#hud-nitro')!;
    this.countdownEl = root.querySelector('#hud-countdown')!;
    this.toastEl = root.querySelector('#hud-toast')!;
    this.soundBtn = root.querySelector('#hud-sound')!;
    this.minimapCanvas = root.querySelector('#hud-map-canvas')!;
    this.minimapCtx = this.minimapCanvas.getContext('2d')!;

    root.querySelector('#hud-pause')!.addEventListener('click', options.onPause);
    this.soundBtn.addEventListener('click', () => {
      this.soundBtn.textContent = options.onToggleSound() ? '🔇' : '🔊';
    });
    root.querySelector('#hud-map')!.addEventListener('click', () => {
      this.minimapVisible = options.onToggleMinimap();
      this.minimapCanvas.classList.toggle('hidden', !this.minimapVisible);
    });
    this.minimapCanvas.classList.toggle('hidden', !this.minimapVisible);

    // touch pad
    const touchRoot = root.querySelector<HTMLElement>('#hud-touch')!;
    if (!window.matchMedia('(pointer: coarse)').matches) touchRoot.classList.add('hidden');
    for (const button of touchRoot.querySelectorAll<HTMLButtonElement>('button[data-touch]')) {
      const key = button.dataset.touch as keyof TouchState;
      const set = (value: boolean) => (): void => {
        this.options.touch[key] = value;
        button.classList.toggle('active', value);
      };
      button.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        set(true)();
      });
      for (const name of ['pointerup', 'pointercancel', 'pointerleave']) {
        button.addEventListener(name, set(false));
      }
    }

    this.trackCanvas = document.createElement('canvas');
    this.trackCanvas.width = this.minimapCanvas.width;
    this.trackCanvas.height = this.minimapCanvas.height;
    this.paintTrack(this.trackCanvas.getContext('2d')!);
  }

  private project(x: number, z: number): [number, number] {
    const size = this.minimapCanvas.width;
    const pad = 16;
    const nx = (x - this.mapBounds.minX) / this.mapBounds.scale;
    const nz = (z - this.mapBounds.minZ) / this.mapBounds.scale;
    return [pad + nx * (size - pad * 2), size - pad - nz * (size - pad * 2)];
  }

  private paintTrack(ctx: CanvasRenderingContext2D): void {
    const points = this.track.minimapPoints();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(255, 208, 120, 0.2)';
    ctx.beginPath();
    points.xs.forEach((x, i) => {
      const [px, py] = this.project(x, points.zs[i]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = 'rgba(255, 226, 150, 0.8)';
    ctx.stroke();

    // landmark dots
    for (const landmark of this.options.landmarks) {
      const [px, py] = this.project(landmark.x, landmark.z);
      ctx.fillStyle = 'rgba(140, 220, 255, 0.9)';
      ctx.beginPath();
      ctx.arc(px, py, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    const [sx, sy] = this.project(this.track.start.x, this.track.start.z);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx - 3.5, sy - 3.5, 7, 7);
  }

  update(snapshot: RaceSnapshot, speedKmh: number, nitro: number, boosting: boolean): void {
    this.modeEl.textContent = snapshot.mode === 'freeroam' ? 'FREE ROAM' : snapshot.mode === 'timetrial' ? 'TIME TRIAL' : 'QUICK RACE';
    this.lapEl.textContent = snapshot.totalLaps ? `${Math.min(snapshot.lap, snapshot.totalLaps)} / ${snapshot.totalLaps}` : '∞';
    this.timeEl.textContent = snapshot.mode === 'freeroam' ? '--:--.--' : formatTime(snapshot.lapTime);
    this.bestEl.textContent = formatTime(snapshot.bestLap);
    if (this.sectorEl.textContent !== snapshot.sectorName) this.sectorEl.textContent = snapshot.sectorName;
    this.noteEl.textContent = snapshot.sectorNote ?? '';

    const ratio = Math.min(1, speedKmh / 230);
    this.speedEl.textContent = String(Math.round(speedKmh));
    this.gaugeEl.style.strokeDashoffset = String(100 - ratio * 100);
    this.gaugeEl.classList.toggle('boost', boosting);
    this.gearEl.textContent = speedKmh < 2 ? 'N' : String(Math.min(6, 1 + Math.floor(ratio * 6.2)));
    this.nitroEl.style.width = `${Math.round(nitro * 100)}%`;
    this.nitroEl.classList.toggle('low', nitro < 0.2);
  }

  drawCar(x: number, z: number, heading: number): void {
    if (!this.minimapVisible) return;
    const ctx = this.minimapCtx;
    ctx.clearRect(0, 0, this.minimapCanvas.width, this.minimapCanvas.height);
    ctx.drawImage(this.trackCanvas, 0, 0);
    const [px, py] = this.project(x, z);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-heading);
    ctx.fillStyle = '#ff5a3c';
    ctx.shadowColor = 'rgba(255, 90, 60, 0.9)';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.5, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  countdown(text: string | null): void {
    if (text === null) {
      this.countdownEl.classList.remove('show');
      return;
    }
    this.countdownEl.textContent = text;
    this.countdownEl.classList.remove('show');
    void this.countdownEl.offsetWidth;
    this.countdownEl.classList.add('show');
  }

  toast(text: string, tone: 'info' | 'record' = 'info'): void {
    this.toastEl.textContent = text;
    this.toastEl.className = `toast show ${tone}`;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('show');
    }, 2200);
  }

  setSoundMuted(muted: boolean): void {
    this.soundBtn.textContent = muted ? '🔇' : '🔊';
  }
}
