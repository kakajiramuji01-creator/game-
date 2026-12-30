import { Filter, Gain, Noise, Synth, getDestination, start as startAudio } from 'tone';
import type { SettingsStore } from './Settings';

/** Engine, tyre, wind, NOS and UI sounds. Everything is synthesised with Tone.js. */
export class AudioSystem {
  private engine: Synth | null = null;
  private sub: Synth | null = null;
  private engineFilter: Filter | null = null;
  private engineGain: Gain | null = null;
  private screechNoise: Noise | null = null;
  private screechGain: Gain | null = null;
  private windNoise: Noise | null = null;
  private windGain: Gain | null = null;
  private nitroNoise: Noise | null = null;
  private nitroGain: Gain | null = null;
  private uiGain: Gain | null = null;
  private uiSynth: Synth | null = null;
  private ready = false;
  private boosting = false;
  private master = 0.7;

  constructor(settings: SettingsStore) {
    this.master = settings.volume;
    settings.subscribe((next) => {
      this.master = next.sound ? next.volume : 0;
      this.applyMaster();
    });
  }

  async unlock(): Promise<void> {
    if (this.ready) return;
    await startAudio();
    const destination = getDestination();

    this.engineFilter = new Filter({ type: 'lowpass', frequency: 700, Q: 3 }).connect(destination);
    this.engineGain = new Gain(0).connect(destination);
    this.engineFilter.connect(this.engineGain);

    this.engine = new Synth({
      oscillator: { type: 'sawtooth' },
      envelope: { attack: 0.25, decay: 0.2, sustain: 0.85, release: 0.5 },
      volume: -14,
    }).connect(this.engineFilter);
    this.sub = new Synth({
      oscillator: { type: 'square' },
      envelope: { attack: 0.3, sustain: 0.8, release: 0.5 },
      volume: -24,
    }).connect(this.engineFilter);

    this.screechGain = new Gain(0).connect(destination);
    const screechFilter = new Filter({ type: 'bandpass', frequency: 2300, Q: 1.6 }).connect(this.screechGain);
    this.screechNoise = new Noise('pink').connect(screechFilter);
    this.screechNoise.start();

    this.windGain = new Gain(0).connect(destination);
    const windFilter = new Filter({ type: 'lowpass', frequency: 620 }).connect(this.windGain);
    this.windNoise = new Noise('brown').connect(windFilter);
    this.windNoise.start();

    this.nitroGain = new Gain(0).connect(destination);
    const nitroFilter = new Filter({ type: 'highpass', frequency: 1100 }).connect(this.nitroGain);
    this.nitroNoise = new Noise('white').connect(nitroFilter);
    this.nitroNoise.start();

    this.uiGain = new Gain(0.5).connect(destination);
    this.uiSynth = new Synth({
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.005, decay: 0.12, sustain: 0, release: 0.1 },
      volume: -10,
    }).connect(this.uiGain);

    this.engine.triggerAttack('A1');
    this.sub.triggerAttack('A0');
    this.engineGain.gain.rampTo(0.09 * this.master, 0.6);
    this.ready = true;
    this.applyMaster();
  }

  private applyMaster(): void {
    if (!this.ready) return;
    this.engineGain?.gain.rampTo(0.09 * this.master, 0.2);
    this.uiGain?.gain.rampTo(0.5 * this.master, 0.1);
    if (this.master === 0) {
      this.screechGain?.gain.rampTo(0, 0.1);
      this.windGain?.gain.rampTo(0, 0.1);
      this.nitroGain?.gain.rampTo(0, 0.1);
    }
  }

  /** ratio 0..1 of top speed */
  setEngine(ratio: number, throttle: number, boosting: boolean): void {
    if (!this.ready || this.master === 0 || !this.engine || !this.sub) return;
    const rpm = 0.18 + ratio * 0.82;
    this.engine.frequency.rampTo(46 + rpm * 165 + (boosting ? 16 : 0), 0.09);
    this.sub.frequency.rampTo(23 + rpm * 62, 0.12);
    this.engineFilter?.frequency.rampTo(420 + rpm * 2300 + throttle * 320, 0.1);
    this.windGain?.gain.rampTo((0.006 + ratio * 0.05) * this.master, 0.2);

    if (boosting && !this.boosting) {
      this.nitroGain?.gain.cancelScheduledValues(0);
      this.nitroGain?.gain.rampTo(0.12 * this.master, 0.08);
    } else if (!boosting && this.boosting) {
      this.nitroGain?.gain.rampTo(0, 0.35);
    }
    this.boosting = boosting;
  }

  setSlip(amount: number): void {
    if (!this.ready || this.master === 0) return;
    this.screechGain?.gain.rampTo(Math.min(0.075, amount * 0.075) * this.master, 0.08);
  }

  /** Menu / countdown / lap blip. */
  blip(frequency = 660, duration = '32n'): void {
    if (!this.ready || this.master === 0 || !this.uiSynth) return;
    this.uiSynth.triggerAttackRelease(frequency, duration, undefined, 0.5);
  }

  chime(): void {
    this.blip(880, '16n');
    setTimeout(() => this.blip(1320, '16n'), 90);
  }

  dispose(): void {
    this.engine?.dispose();
    this.sub?.dispose();
    this.engineFilter?.dispose();
    this.engineGain?.dispose();
    this.screechNoise?.dispose();
    this.screechGain?.dispose();
    this.windNoise?.dispose();
    this.windGain?.dispose();
    this.nitroNoise?.dispose();
    this.nitroGain?.dispose();
    this.uiSynth?.dispose();
    this.uiGain?.dispose();
    this.ready = false;
  }
}
