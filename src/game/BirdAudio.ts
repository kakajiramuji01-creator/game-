import { getDestination, Panner3D, start as startAudio, Synth } from 'tone';

/** Spatial HRTF sound effects for the bird game (initialized on first gesture). */
export class BirdAudio {
  private panner: Panner3D | null = null;
  private synth: Synth | null = null;
  private ready = false;
  private muted = false;

  async unlock(): Promise<void> {
    if (this.ready) return;
    await startAudio();
    this.panner = new Panner3D(-2, 0.5, 0).connect(getDestination());
    this.panner.panningModel = 'HRTF';
    this.panner.refDistance = 2;
    this.panner.rolloffFactor = 0.6;
    this.synth = new Synth({
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.005, decay: 0.09, sustain: 0.02, release: 0.12 },
    }).connect(this.panner);
    this.synth.volume.value = -12;
    this.ready = true;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  flap(): void {
    if (!this.ready || !this.synth || this.muted) return;
    this.synth.triggerAttackRelease('A5', '32n', undefined, 0.45);
    this.synth.triggerAttackRelease('E6', '64n', '+0.04', 0.25);
  }

  score(): void {
    if (!this.ready || !this.synth || this.muted) return;
    this.synth.triggerAttackRelease('C6', '16n', undefined, 0.55);
    this.synth.triggerAttackRelease('E6', '16n', '+0.09', 0.55);
    this.synth.triggerAttackRelease('G6', '8n', '+0.18', 0.6);
  }

  hit(): void {
    if (!this.ready || !this.synth || this.muted) return;
    this.synth.oscillator.type = 'sawtooth';
    this.synth.triggerAttackRelease('C3', '8n', undefined, 0.7);
    setTimeout(() => {
      if (this.synth) this.synth.oscillator.type = 'triangle';
    }, 180);
  }

  dispose(): void {
    this.synth?.dispose();
    this.panner?.dispose();
  }
}
