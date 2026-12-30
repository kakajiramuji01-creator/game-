import type { RaceMode, RaceRecords } from '../race/RaceSystem';
import { RACE_MODES } from '../race/RaceSystem';
import type { Quality, Settings } from '../app/Settings';

export type Screen = 'main' | 'settings' | 'pause' | 'results';

export interface MenuCallbacks {
  onStart: (mode: RaceMode) => void;
  onResume: () => void;
  onRestart: () => void;
  onMenu: () => void;
  onSettings: () => void;
  onBack: () => void;
  onSettingsChange: (patch: Partial<Settings>) => void;
}

function formatTime(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '--:--.--';
  const total = ms / 1000;
  const minutes = Math.floor(total / 60);
  const seconds = Math.floor(total % 60);
  const hundredths = Math.floor((total * 100) % 100);
  return `${minutes}:${seconds.toString().padStart(2, '0')}.${hundredths.toString().padStart(2, '0')}`;
}

/** Main menu, settings, pause and results screens. */
export class Menus {
  private readonly overlay: HTMLElement;
  private readonly panels: Record<Screen, HTMLElement>;
  private readonly modeList: HTMLElement;
  private readonly resultsBody: HTMLElement;
  private records: Record<RaceMode, RaceRecords>;

  constructor(
    root: HTMLElement,
    private readonly callbacks: MenuCallbacks,
    private settings: Settings,
    records: Record<RaceMode, RaceRecords>,
  ) {
    this.records = records;
    this.overlay = document.createElement('div');
    this.overlay.className = 'menu-overlay';
    this.overlay.innerHTML = `
      <section class="menu-panel" data-panel="main">
        <header class="menu-head">
          <div class="menu-kicker">RAJASTHAN · OLD CITY CIRCUIT</div>
          <h1>BIKANER <span>STREETS</span></h1>
          <p>2.4 km around Junagarh Fort — Kote Gate, Station Road, Sadul Singh Circle and the haveli lanes.</p>
        </header>
        <div class="mode-list" id="mode-list"></div>
        <footer class="menu-foot">
          <button class="ghost-btn" data-action="settings">⚙ Settings</button>
          <div class="keys">
            <span><b>W</b><b>A</b><b>S</b><b>D</b> drive</span>
            <span><b>Shift</b> drift</span>
            <span><b>Space</b> NOS</span>
            <span><b>C</b> camera</span>
            <span><b>Esc</b> pause</span>
          </div>
        </footer>
      </section>

      <section class="menu-panel" data-panel="settings">
        <header class="menu-head compact">
          <h2>Settings</h2>
          <p>Quality, sound and camera.</p>
        </header>
        <div class="settings-grid">
          <div class="setting">
            <label>Graphics quality</label>
            <div class="segmented" data-segmented="quality">
              <button data-value="low">Low</button>
              <button data-value="medium">Medium</button>
              <button data-value="high">High</button>
            </div>
          </div>
          <div class="setting">
            <label>Sound</label>
            <div class="segmented" data-segmented="sound">
              <button data-value="on">On</button>
              <button data-value="off">Off</button>
            </div>
          </div>
          <div class="setting">
            <label>Volume <i id="volume-value">70%</i></label>
            <input type="range" min="0" max="100" step="5" id="volume-slider" />
          </div>
          <div class="setting">
            <label>Camera</label>
            <div class="segmented" data-segmented="camera">
              <button data-value="chase">Chase</button>
              <button data-value="hood">Hood</button>
            </div>
          </div>
          <div class="setting">
            <label>Minimap</label>
            <div class="segmented" data-segmented="minimap">
              <button data-value="on">Show</button>
              <button data-value="off">Hide</button>
            </div>
          </div>
        </div>
        <footer class="menu-foot">
          <button class="primary-btn" data-action="back">Back</button>
        </footer>
      </section>

      <section class="menu-panel" data-panel="pause">
        <header class="menu-head compact">
          <h2>Paused</h2>
          <p>Bikaner can wait.</p>
        </header>
        <div class="stack">
          <button class="primary-btn" data-action="resume">Resume Race</button>
          <button class="ghost-btn" data-action="restart">Restart</button>
          <button class="ghost-btn" data-action="settings">Settings</button>
          <button class="ghost-btn" data-action="menu">Quit to Menu</button>
        </div>
      </section>

      <section class="menu-panel" data-panel="results">
        <header class="menu-head compact">
          <h2 id="results-title">Race Complete</h2>
          <p id="results-sub">Nice run through the old city.</p>
        </header>
        <div class="results" id="results-body"></div>
        <footer class="menu-foot stack">
          <button class="primary-btn" data-action="restart">Race Again</button>
          <button class="ghost-btn" data-action="menu">Change Mode</button>
        </footer>
      </section>
    `;
    root.appendChild(this.overlay);

    this.panels = {
      main: this.overlay.querySelector('[data-panel="main"]')!,
      settings: this.overlay.querySelector('[data-panel="settings"]')!,
      pause: this.overlay.querySelector('[data-panel="pause"]')!,
      results: this.overlay.querySelector('[data-panel="results"]')!,
    };
    this.modeList = this.overlay.querySelector('#mode-list')!;
    this.resultsBody = this.overlay.querySelector('#results-body')!;

    this.overlay.addEventListener('click', (event) => {
      const target = event.target as HTMLElement;
      const action = target.closest<HTMLElement>('[data-action]')?.dataset.action;
      const mode = target.closest<HTMLElement>('[data-mode]')?.dataset.mode as RaceMode | undefined;
      if (mode) {
        this.callbacks.onStart(mode);
        return;
      }
      switch (action) {
        case 'settings':
          this.callbacks.onSettings();
          break;
        case 'back':
          this.callbacks.onBack();
          break;
        case 'resume':
          this.callbacks.onResume();
          break;
        case 'restart':
          this.callbacks.onRestart();
          break;
        case 'menu':
          this.callbacks.onMenu();
          break;
        default:
          break;
      }
    });

    for (const group of this.overlay.querySelectorAll<HTMLElement>('[data-segmented]')) {
      group.addEventListener('click', (event) => {
        const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-value]');
        if (!button) return;
        const value = button.dataset.value!;
        switch (group.dataset.segmented) {
          case 'quality':
            this.callbacks.onSettingsChange({ quality: value as Quality });
            break;
          case 'sound':
            this.callbacks.onSettingsChange({ sound: value === 'on' });
            break;
          case 'camera':
            this.callbacks.onSettingsChange({ camera: value as Settings['camera'] });
            break;
          case 'minimap':
            this.callbacks.onSettingsChange({ minimap: value === 'on' });
            break;
          default:
            break;
        }
      });
    }

    const volume = this.overlay.querySelector<HTMLInputElement>('#volume-slider')!;
    const volumeValue = this.overlay.querySelector<HTMLElement>('#volume-value')!;
    volume.addEventListener('input', () => {
      const value = Number(volume.value) / 100;
      volumeValue.textContent = `${Math.round(value * 100)}%`;
      this.callbacks.onSettingsChange({ volume: value });
    });

    this.renderModes();
    this.applySettings(settings);
    this.hide();
  }

  setRecords(records: Record<RaceMode, RaceRecords>): void {
    this.records = records;
    this.renderModes();
  }

  private renderModes(): void {
    const order: RaceMode[] = ['quick', 'timetrial', 'freeroam'];
    this.modeList.innerHTML = order
      .map((id) => {
        const mode = RACE_MODES[id];
        const record = this.records[id];
        const recordLine = record.bestLap
          ? `<em>Best lap ${formatTime(record.bestLap)}</em>`
          : '<em>No record yet</em>';
        return `
          <button class="mode-card" data-mode="${id}">
            <span class="mode-name">${mode.name}</span>
            <span class="mode-desc">${mode.description}</span>
            ${recordLine}
          </button>
        `;
      })
      .join('');
  }

  applySettings(settings: Settings): void {
    this.settings = settings;
    const segment = (name: string, value: string): void => {
      for (const button of this.overlay.querySelectorAll<HTMLButtonElement>(
        `[data-segmented="${name}"] button`,
      )) {
        button.classList.toggle('active', button.dataset.value === value);
      }
    };
    segment('quality', settings.quality);
    segment('sound', settings.sound ? 'on' : 'off');
    segment('camera', settings.camera);
    segment('minimap', settings.minimap ? 'on' : 'off');
    const volume = this.overlay.querySelector<HTMLInputElement>('#volume-slider')!;
    volume.value = String(Math.round(settings.volume * 100));
    this.overlay.querySelector<HTMLElement>('#volume-value')!.textContent =
      `${Math.round(settings.volume * 100)}%`;
  }

  show(screen: Screen): void {
    this.overlay.classList.remove('hidden');
    for (const [name, panel] of Object.entries(this.panels)) {
      panel.classList.toggle('active', name === screen);
    }
  }

  hide(): void {
    this.overlay.classList.add('hidden');
    for (const panel of Object.values(this.panels)) panel.classList.remove('active');
  }

  showResults(title: string, subtitle: string, total: number, bestLap: number, record: boolean): void {
    this.panels.results.querySelector('#results-title')!.textContent = title;
    this.panels.results.querySelector('#results-sub')!.textContent = subtitle;
    this.resultsBody.innerHTML = `
      <div class="result-row"><span>Total time</span><strong>${formatTime(total)}</strong></div>
      <div class="result-row"><span>Best lap</span><strong>${formatTime(bestLap)}</strong></div>
      ${record ? '<div class="result-badge">🏆 New personal best</div>' : ''}
    `;
    this.show('results');
  }

  get isOpen(): boolean {
    return !this.overlay.classList.contains('hidden');
  }

  get currentSettings(): Settings {
    return this.settings;
  }
}
