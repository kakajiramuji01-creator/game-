import { Filter, Gain, Noise, Synth, getDestination, start as startAudio } from 'tone';

/** Engine, tyre-screech, wind and nitro sounds for the car game. */
export class CarAudio {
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
  private ready = false;
  private muted = false;
  private boosting = false;

  async unlock(): Promise<void> {
    if (this.ready) return;
    await startAudio();
    const destination = getDestination();

    this.engineFilter = new Filter({ type: 'lowpass', frequency: 700, Q: 3 }).connect(destination);
    this.engineGain = new Gain(0.0).connect(destination);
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

    this.engine.triggerAttack('A1');
    this.sub.triggerAttack('A0');
    this.engineGain.gain.rampTo(0.09, 0.6);
    this.ready = true;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.engineGain?.gain.rampTo(muted ? 0 : 0.09, 0.15);
    if (muted) {
      this.screechGain?.gain.rampTo(0, 0.1);
      this.windGain?.gain.rampTo(0, 0.1);
      this.nitroGain?.gain.rampTo(0, 0.1);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  /** ratio 0..1 of top speed, throttle 0..1, boosting flag */
  setEngine(ratio: number, throttle: number, boosting: boolean): void {
    if (!this.ready || this.muted || !this.engine || !this.sub) return;
    const rpm = 0.18 + ratio * 0.82;
    this.engine.frequency.rampTo(46 + rpm * 165 + (boosting ? 16 : 0), 0.09);
    this.sub.frequency.rampTo(23 + rpm * 62, 0.12);
    this.engineFilter?.frequency.rampTo(420 + rpm * 2300 + throttle * 320, 0.1);
    this.windGain?.gain.rampTo(0.006 + ratio * 0.05, 0.2);

    if (boosting && !this.boosting) {
      this.nitroGain?.gain.cancelScheduledValues(0);
      this.nitroGain?.gain.rampTo(0.12, 0.08);
    } else if (!boosting && this.boosting) {
      this.nitroGain?.gain.rampTo(0, 0.35);
    }
    this.boosting = boosting;
  }

  setSlip(amount: number): void {
    if (!this.ready || this.muted) return;
    this.screechGain?.gain.rampTo(Math.min(0.075, amount * 0.075), 0.08);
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
    this.ready = false;
  }
}
