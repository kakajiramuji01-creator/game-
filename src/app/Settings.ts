export type Quality = 'low' | 'medium' | 'high';
export type CameraMode = 'chase' | 'hood';

export interface Settings {
  quality: Quality;
  sound: boolean;
  volume: number;
  camera: CameraMode;
  minimap: boolean;
}

export interface QualityPreset {
  pixelRatio: number;
  shadows: boolean;
  shadowMapSize: number;
  bloom: boolean;
  fogFar: number;
  anisotropy: number;
}

export const QUALITY_PRESETS: Record<Quality, QualityPreset> = {
  low: { pixelRatio: 1, shadows: false, shadowMapSize: 512, bloom: false, fogFar: 520, anisotropy: 1 },
  medium: { pixelRatio: 1.5, shadows: true, shadowMapSize: 1024, bloom: true, fogFar: 760, anisotropy: 2 },
  high: { pixelRatio: 2, shadows: true, shadowMapSize: 2048, bloom: true, fogFar: 1100, anisotropy: 4 },
};

const STORAGE_KEY = 'bikaner:settings:v2';

const DEFAULTS: Settings = {
  quality: 'high',
  sound: true,
  volume: 0.7,
  camera: 'chase',
  minimap: true,
};

/** Persisted player preferences shared by the renderer, HUD and audio. */
export class SettingsStore {
  settings: Settings;
  private listeners = new Set<(settings: Settings) => void>();

  constructor() {
    let stored: Partial<Settings> = {};
    try {
      stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<Settings>;
    } catch {
      stored = {};
    }
    this.settings = { ...DEFAULTS, ...stored };
  }

  get preset(): QualityPreset {
    return QUALITY_PRESETS[this.settings.quality];
  }

  get volume(): number {
    return this.settings.sound ? this.settings.volume : 0;
  }

  update(patch: Partial<Settings>): void {
    this.settings = { ...this.settings, ...patch };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // ignore quota / privacy-mode failures
    }
    for (const listener of this.listeners) listener(this.settings);
  }

  subscribe(listener: (settings: Settings) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}
