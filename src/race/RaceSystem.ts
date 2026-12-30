import type { Track } from '../world/track';

export type RaceMode = 'quick' | 'timetrial' | 'freeroam';

export interface RaceModeConfig {
  id: RaceMode;
  name: string;
  description: string;
  laps: number;
  traffic: boolean;
  timed: boolean;
}

export const RACE_MODES: Record<RaceMode, RaceModeConfig> = {
  quick: {
    id: 'quick',
    name: 'Quick Race',
    description: '2 laps with full traffic on the old-city circuit.',
    laps: 2,
    traffic: true,
    timed: true,
  },
  timetrial: {
    id: 'timetrial',
    name: 'Time Trial',
    description: '3 laps, empty streets. Chase the record board.',
    laps: 3,
    traffic: false,
    timed: true,
  },
  freeroam: {
    id: 'freeroam',
    name: 'Free Roam',
    description: 'No timing. Cruise Bikaner and enjoy the view.',
    laps: 0,
    traffic: true,
    timed: false,
  },
};

export type RaceEventType = 'sector' | 'lap' | 'finish' | 'record' | 'invalid-lap';

export interface RaceEvent {
  type: RaceEventType;
  lap?: number;
  sector?: string;
  time?: number;
  bestLap?: number;
}

export interface RaceSnapshot {
  mode: RaceMode;
  lap: number;
  totalLaps: number;
  sectorIndex: number;
  sectorName: string;
  sectorNote?: string;
  lapTime: number;
  bestLap: number;
  lastLap: number;
  totalTime: number;
  progress: number;
  finished: boolean;
  running: boolean;
}

export interface RaceRecords {
  bestLap: number;
  bestRace: number;
}

/**
 * Lap / sector / record state machine. Pure logic so it can be unit tested
 * without a renderer: feed it the car's arc position and a timestamp.
 */
export class RaceSystem {
  readonly config: RaceModeConfig;
  private readonly track: Track;
  lap = 1;
  sectorIndex = 0;
  sectorName = '';
  lapTime = 0;
  lastLap = 0;
  totalTime = 0;
  finished = false;
  running = false;
  bestLap = 0;
  bestRace = 0;
  private lapStart = 0;
  private raceStart = 0;
  private lastArc = 0;
  private progress = 0;
  private visited = new Set<number>();
  private pausedAt = 0;

  constructor(track: Track, mode: RaceMode, records: RaceRecords) {
    this.track = track;
    this.config = RACE_MODES[mode];
    this.bestLap = records.bestLap;
    this.bestRace = records.bestRace;
    this.sectorName = this.track.sectorAt(0).name;
  }

  get totalLaps(): number {
    return this.config.laps;
  }

  start(now: number): void {
    this.pausedAt = 0;
    this.lap = 1;
    this.lapTime = 0;
    this.lastLap = 0;
    this.totalTime = 0;
    this.finished = false;
    this.running = true;
    this.progress = 0;
    this.lastArc = this.track.samples[0].arc;
    this.visited.clear();
    this.sectorIndex = 0;
    this.sectorName = this.track.sectorAt(this.lastArc).name;
    this.lapStart = now;
    this.raceStart = now;
  }

  stop(): void {
    this.running = false;
    this.pausedAt = 0;
  }

  /** Freeze the clock (pause menu) without losing the current lap. */
  pause(now: number): void {
    if (!this.running) return;
    this.pausedAt = now;
    this.running = false;
  }

  /** Resume and shift the timers so the pause does not count. */
  resume(now: number): void {
    if (this.pausedAt === 0) return;
    const delta = now - this.pausedAt;
    this.lapStart += delta;
    this.raceStart += delta;
    this.pausedAt = 0;
    this.running = true;
  }

  get paused(): boolean {
    return this.pausedAt !== 0;
  }

  snapshot(now = 0): RaceSnapshot {
    const sector = this.track.sectorAt(this.lastArc);
    return {
      mode: this.config.id,
      lap: this.lap,
      totalLaps: this.config.laps,
      sectorIndex: this.sectorIndex,
      sectorName: this.sectorName || sector.name,
      sectorNote: sector.note,
      lapTime: this.running ? now - this.lapStart : this.lapTime,
      bestLap: this.bestLap,
      lastLap: this.lastLap,
      totalTime: this.running ? now - this.raceStart : this.totalTime,
      progress: Math.min(1, this.progress / this.track.length),
      finished: this.finished,
      running: this.running,
    };
  }

  update(arc: number, now: number): RaceEvent | null {
    if (!this.running || this.finished) return null;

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
    this.progress = Math.max(0, this.progress + delta);

    const sector = this.track.sectorAt(arc);
    const sectorChanged = sector.index !== this.sectorIndex;
    if (sectorChanged) {
      this.sectorIndex = sector.index;
      this.sectorName = sector.name;
    }
    this.visited.add(sector.index);

    if (!wrapped) {
      return sectorChanged ? { type: 'sector', sector: sector.name, lap: this.lap } : null;
    }

    const lapTime = now - this.lapStart;
    this.lapTime = lapTime;
    const valid =
      this.progress > this.track.length * 0.8 && this.visited.size >= this.track.sectors.length * 0.6;
    this.progress = 0;
    this.lapStart = now;
    this.visited.clear();

    if (!this.config.timed) return null;
    if (!valid) return { type: 'invalid-lap', lap: this.lap };

    this.lastLap = lapTime;
    const record = this.bestLap === 0 || lapTime < this.bestLap;
    if (record) this.bestLap = lapTime;

    if (this.lap >= this.config.laps) {
      this.totalTime = now - this.raceStart;
      this.finished = true;
      this.running = false;
      if (this.bestRace === 0 || this.totalTime < this.bestRace) this.bestRace = this.totalTime;
      return { type: 'finish', lap: this.lap, time: this.totalTime, bestLap: this.bestLap };
    }

    this.lap += 1;
    return { type: record ? 'record' : 'lap', lap: this.lap, time: lapTime, bestLap: this.bestLap };
  }
}

const RECORD_KEY = 'bikaner:records:v2';

export function loadRecords(mode: RaceMode): RaceRecords {
  try {
    const raw = localStorage.getItem(RECORD_KEY);
    if (!raw) return { bestLap: 0, bestRace: 0 };
    const parsed = JSON.parse(raw) as Record<string, RaceRecords>;
    return parsed[mode] ?? { bestLap: 0, bestRace: 0 };
  } catch {
    return { bestLap: 0, bestRace: 0 };
  }
}

export function saveRecords(mode: RaceMode, records: RaceRecords): void {
  try {
    const raw = localStorage.getItem(RECORD_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, RaceRecords>) : {};
    parsed[mode] = records;
    localStorage.setItem(RECORD_KEY, JSON.stringify(parsed));
  } catch {
    // storage unavailable — records simply don't persist
  }
}
