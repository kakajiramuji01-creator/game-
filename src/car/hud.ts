import type { Track } from './track';

export interface TouchInput {
  left: boolean;
  right: boolean;
  throttle: boolean;
  brake: boolean;
  nitro: boolean;
}

function formatTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '--:--.--';
  const total = ms / 1000;
  const minutes = Math.floor(total / 60);
  const seconds = Math.floor(total % 60);
  const hundredths = Math.floor((total * 100) % 100);
  return `${minutes}:${seconds.toString().padStart(2, '0')}.${hundredths.toString().padStart(2, '0')}`;
}

/** DOM overlay for the car game: gauge, nitro, timing, minimap and race cards. */
export class CarHud {
  readonly touch: TouchInput = {
    left: false,
    right: false,
    throttle: false,
    brake: false,
    nitro: false,
  };

  private readonly speedEl: HTMLElement;
  private readonly gaugeFill: SVGPathElement;
  private readonly nitroFill: HTMLElement;
  private readonly lapEl: HTMLElement;
  private readonly timeEl: HTMLElement;
  private readonly bestEl: HTMLElement;
  private readonly overlay: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly subEl: HTMLElement;
  private readonly resultEl: HTMLElement;
  private readonly actionBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly minimap: HTMLCanvasElement;
  private readonly minimapCtx: CanvasRenderingContext2D;
  private readonly trackCanvas: HTMLCanvasElement;
  private readonly bounds: { minX: number; minZ: number; scale: number };
  private readonly totalLaps: number;

  constructor(
    root: HTMLElement,
    track: Track,
    totalLaps: number,
    actions: { onAction: () => void; onMute: () => boolean },
  ) {
    this.totalLaps = totalLaps;
    const points = track.minimapPoints();
    this.bounds = { minX: points.minX, minZ: points.minZ, scale: points.scale };

    root.innerHTML = `
      <div class="race-top">
        <div class="race-brand">🌆 BIKANER STREETS <span>OLD CITY SPRINT</span></div>
        <div class="race-actions">
          <button class="chip hud-interactive" id="race-mute" title="Toggle engine sound">🔊</button>
          <a class="chip hud-interactive" href="?game=bird">🐦 Bird</a>
          <a class="chip hud-interactive" href="?demo=1">⚙ Demo</a>
        </div>
      </div>

      <div class="race-timing">
        <div class="row"><span>LAP</span><b id="race-lap">1 / ${totalLaps}</b></div>
        <div class="row"><span>TIME</span><b id="race-time">0:00.00</b></div>
        <div class="row"><span>BEST</span><b id="race-best">--:--.--</b></div>
      </div>

      <canvas class="minimap" id="race-minimap" width="168" height="168"></canvas>

      <div class="dash">
        <svg class="gauge" viewBox="0 0 200 120" aria-hidden="true">
          <path class="gauge-track" d="M14 106 A 86 86 0 0 1 186 106" pathLength="100" />
          <path class="gauge-fill" id="race-gauge" d="M14 106 A 86 86 0 0 1 186 106" pathLength="100" />
        </svg>
        <div class="speed-read"><span id="race-speed">0</span><small>KM/H</small></div>
        <div class="nitro">
          <span class="nitro-label">NOS</span>
          <div class="nitro-bar"><i id="race-nitro"></i></div>
        </div>
      </div>

      <div class="race-overlay" id="race-overlay">
        <div class="race-card">
          <div class="race-emoji">🏎️</div>
          <h1 id="race-title">Bikaner Streets</h1>
          <p id="race-sub">Old City sprint · 3 laps. Dodge the traffic, drift the corners, fire the NOS.</p>
          <div class="results" id="race-results" hidden></div>
          <button class="race-btn hud-interactive" id="race-btn">START ENGINE</button>
          <div class="key-hint">
            <span><b>W</b> / <b>↑</b> gas</span>
            <span><b>S</b> / <b>↓</b> brake</span>
            <span><b>A</b> <b>D</b> steer</span>
            <span><b>Shift</b> drift</span>
            <span><b>Space</b> NOS</span>
            <span><b>R</b> restart</span>
          </div>
        </div>
      </div>

      <div class="touch-controls" id="race-touch">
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

    this.speedEl = root.querySelector('#race-speed')!;
    this.gaugeFill = root.querySelector('#race-gauge')!;
    this.nitroFill = root.querySelector('#race-nitro')!;
    this.lapEl = root.querySelector('#race-lap')!;
    this.timeEl = root.querySelector('#race-time')!;
    this.bestEl = root.querySelector('#race-best')!;
    this.overlay = root.querySelector('#race-overlay')!;
    this.titleEl = root.querySelector('#race-title')!;
    this.subEl = root.querySelector('#race-sub')!;
    this.resultEl = root.querySelector('#race-results')!;
    this.actionBtn = root.querySelector('#race-btn')!;
    this.muteBtn = root.querySelector('#race-mute')!;
    this.minimap = root.querySelector('#race-minimap')!;
    this.minimapCtx = this.minimap.getContext('2d')!;

    this.actionBtn.addEventListener('click', actions.onAction);
    this.muteBtn.addEventListener('click', () => {
      const muted = actions.onMute();
      this.muteBtn.textContent = muted ? '🔇' : '🔊';
    });

    // touch pads
    const touchRoot = root.querySelector<HTMLElement>('#race-touch')!;
    if (!window.matchMedia('(pointer: coarse)').matches) touchRoot.classList.add('hidden');
    for (const button of touchRoot.querySelectorAll<HTMLButtonElement>('button[data-touch]')) {
      const key = button.dataset.touch as keyof TouchInput;
      const set = (value: boolean) => (): void => {
        this.touch[key] = value;
        button.classList.toggle('active', value);
      };
      button.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        set(true)();
      });
      for (const event of ['pointerup', 'pointercancel', 'pointerleave']) {
        button.addEventListener(event, set(false));
      }
    }

    // pre-render the circuit for the minimap
    this.trackCanvas = document.createElement('canvas');
    this.trackCanvas.width = this.minimap.width;
    this.trackCanvas.height = this.minimap.height;
    const ctx = this.trackCanvas.getContext('2d')!;
    const size = this.minimap.width;
    const pad = 16;
    const project = (x: number, z: number): [number, number] => {
      const nx = (x - points.minX) / points.scale;
      const nz = (z - points.minZ) / points.scale;
      return [pad + nx * (size - pad * 2), size - pad - nz * (size - pad * 2)];
    };
    ctx.lineJoin = 'round';
    ctx.lineWidth = 9;
    ctx.strokeStyle = 'rgba(255, 211, 78, 0.22)';
    ctx.beginPath();
    points.xs.forEach((x, i) => {
      const [px, py] = project(x, points.zs[i]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(255, 226, 150, 0.75)';
    ctx.stroke();

    const [sx, sy] = project(track.start.x, track.start.z);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx - 3, sy - 3, 6, 6);
  }

  private projectToMap(x: number, z: number): [number, number] {
    const size = this.minimap.width;
    const pad = 16;
    const nx = (x - this.bounds.minX) / this.bounds.scale;
    const nz = (z - this.bounds.minZ) / this.bounds.scale;
    return [pad + nx * (size - pad * 2), size - pad - nz * (size - pad * 2)];
  }

  setSpeed(kmh: number, ratio: number, boosting: boolean): void {
    this.speedEl.textContent = String(Math.round(kmh));
    this.gaugeFill.style.strokeDashoffset = String(100 - Math.min(1, ratio) * 100);
    this.gaugeFill.classList.toggle('boost', boosting);
  }

  setNitro(value: number): void {
    this.nitroFill.style.width = `${Math.round(value * 100)}%`;
    this.nitroFill.classList.toggle('low', value < 0.2);
  }

  setLap(lap: number): void {
    this.lapEl.textContent = `${Math.min(lap, this.totalLaps)} / ${this.totalLaps}`;
  }

  setTime(ms: number): void {
    this.timeEl.textContent = formatTime(ms);
  }

  setBest(ms: number): void {
    this.bestEl.textContent = formatTime(ms);
  }

  drawMinimap(x: number, z: number, heading: number): void {
    const ctx = this.minimapCtx;
    const size = this.minimap.width;
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(this.trackCanvas, 0, 0);

    const [px, py] = this.projectToMap(x, z);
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

  showMenu(best: number): void {
    this.overlay.classList.remove('hidden');
    this.resultEl.hidden = true;
    this.titleEl.textContent = 'Bikaner Streets';
    this.subEl.textContent =
      `Old City sprint · ${this.totalLaps} laps. Dodge the traffic, drift the corners, fire the NOS.`;
    this.actionBtn.textContent = 'START ENGINE';
    this.setBest(best);
  }

  showResults(totalMs: number, bestLapMs: number, isRecord: boolean): void {
    this.overlay.classList.remove('hidden');
    this.titleEl.textContent = 'Race Complete';
    this.subEl.textContent = isRecord ? 'New personal best around the old city! 🏆' : 'Nice run through the havelis.';
    this.resultEl.hidden = false;
    this.resultEl.innerHTML = `
      <div><span>TOTAL</span><strong>${formatTime(totalMs)}</strong></div>
      <div><span>BEST LAP</span><strong>${formatTime(bestLapMs)}</strong></div>
    `;
    this.actionBtn.textContent = 'RACE AGAIN';
    this.setBest(bestLapMs);
  }

  hideOverlay(): void {
    this.overlay.classList.add('hidden');
  }
}
