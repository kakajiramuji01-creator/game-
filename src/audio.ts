import * as THREE from 'three';
import type { PresetName } from './world/lighting';

/** Web Audio HRTF spatial sound — bina kisi external audio file ke. */
export class SpatialAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private breezeGain: GainNode | null = null;
  private waterGain: GainNode | null = null;
  private lampGain: GainNode | null = null;
  private muted = false;
  private preset: PresetName = 'shaam';
  private t = 0;
  private nextDrop = 1.5;
  private nextBird = 5;
  private nextBell = 12;
  private fwd = new THREE.Vector3();
  private up = new THREE.Vector3();

  private noiseBuffer(ctx: AudioContext, seconds = 2) {
    const len = ctx.sampleRate * seconds;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04; // brown-ish noise
      d[i] = last * 3.2;
    }
    return buf;
  }

  private panner(x: number, y: number, z: number, ref = 2, max = 35) {
    const p = this.ctx!.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = ref;
    p.maxDistance = max;
    p.rolloffFactor = 1.2;
    if (p.positionX) {
      p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z;
    } else {
      p.setPosition(x, y, z);
    }
    return p;
  }

  /** Pehle user gesture par call karein (autoplay policy). */
  init(lampPositions: [number, number, number][]) {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.85;
    master.connect(ctx.destination);
    this.master = master;

    const noise = this.noiseBuffer(ctx);

    // 1. Gali ki hawa (global, lowpass + slow LFO)
    const breeze = ctx.createBufferSource();
    breeze.buffer = noise;
    breeze.loop = true;
    const bf = ctx.createBiquadFilter();
    bf.type = 'lowpass';
    bf.frequency.value = 340;
    const breezeGain = ctx.createGain();
    breezeGain.gain.value = 0.12;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.05;
    lfo.connect(lfoGain).connect(breezeGain.gain);
    breeze.connect(bf).connect(breezeGain).connect(master);
    breeze.start();
    lfo.start();
    this.breezeGain = breezeGain;

    // 2. Chowk ka kund — 3D paani ka behna
    const water = ctx.createBufferSource();
    water.buffer = noise;
    water.loop = true;
    const wf = ctx.createBiquadFilter();
    wf.type = 'bandpass';
    wf.frequency.value = 1150;
    wf.Q.value = 0.9;
    const waterGain = ctx.createGain();
    waterGain.gain.value = 0.11;
    water.connect(wf).connect(waterGain).connect(this.panner(0, 0.2, -7, 2.5, 28)).connect(master);
    water.start();
    this.waterGain = waterGain;

    // 3. Batti-khambhon ka halka buzz (3D, sandhya mein zyada)
    const hum = ctx.createOscillator();
    hum.type = 'sine';
    hum.frequency.value = 100;
    const hum2 = ctx.createOscillator();
    hum2.type = 'sine';
    hum2.frequency.value = 200;
    const humGain = ctx.createGain();
    humGain.gain.value = 0.02;
    hum.connect(humGain);
    hum2.connect(humGain);
    for (const [x, y, z] of lampPositions) {
      const g = ctx.createGain();
      g.gain.value = 0.08;
      humGain.connect(g).connect(this.panner(x, y, z, 1.2, 16)).connect(master);
    }
    hum.start();
    hum2.start();
    this.lampGain = humGain;

    this.setPreset(this.preset);
  }

  setPreset(p: PresetName) {
    this.preset = p;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.breezeGain?.gain.setTargetAtTime(p === 'sandhya' ? 0.07 : 0.12, t, 0.4);
    this.waterGain?.gain.setTargetAtTime(p === 'sandhya' ? 0.08 : 0.11, t, 0.4);
    this.lampGain?.gain.setTargetAtTime(p === 'sandhya' ? 0.09 : 0.012, t, 0.4);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.05);
    }
    return this.muted;
  }

  get isMuted() {
    return this.muted;
  }

  private burst(freq: number, dur: number, gain: number, type: BiquadFilterType = 'bandpass') {
    const ctx = this.ctx;
    if (!ctx || !this.master || this.muted) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq * (0.85 + Math.random() * 0.3);
    f.Q.value = 1.1;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(this.master);
    src.start();
  }

  private tone(freq: number, endFreq: number, dur: number, gain: number, x = 0, y = 0, z = 0) {
    const ctx = this.ctx;
    if (!ctx || !this.master || this.muted) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.panner(x, y, z, 2, 40)).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  footstep(running: boolean, x: number, y: number, z: number) {
    this.burst(running ? 520 : 420, 0.085, running ? 0.16 : 0.1);
    this.tone(running ? 105 : 88, 55, 0.075, running ? 0.09 : 0.055, x, y, z);
  }

  jump(x: number, y: number, z: number) {
    this.burst(700, 0.14, 0.08, 'highpass');
    this.tone(150, 280, 0.12, 0.045, x, y, z);
  }

  land(x: number, y: number, z: number) {
    this.burst(260, 0.12, 0.14, 'lowpass');
    this.tone(95, 45, 0.14, 0.1, x, y, z);
  }

  update(dt: number, camera: THREE.PerspectiveCamera, playerPos: { x: number; y: number; z: number }) {
    if (!this.ctx || this.muted) return;
    this.t += dt;

    // Listener = camera
    const l = this.ctx.listener;
    camera.getWorldDirection(this.fwd);
    this.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    const t = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setTargetAtTime(camera.position.x, t, 0.02);
      l.positionY.setTargetAtTime(camera.position.y, t, 0.02);
      l.positionZ.setTargetAtTime(camera.position.z, t, 0.02);
      l.forwardX.setTargetAtTime(this.fwd.x, t, 0.02);
      l.forwardY.setTargetAtTime(this.fwd.y, t, 0.02);
      l.forwardZ.setTargetAtTime(this.fwd.z, t, 0.02);
      l.upX.setTargetAtTime(this.up.x, t, 0.02);
      l.upY.setTargetAtTime(this.up.y, t, 0.02);
      l.upZ.setTargetAtTime(this.up.z, t, 0.02);
    } else {
      l.setPosition(camera.position.x, camera.position.y, camera.position.z);
      l.setOrientation(this.fwd.x, this.fwd.y, this.fwd.z, this.up.x, this.up.y, this.up.z);
    }

    // Kund mein kabhi-kabhi paani ki boond
    if (this.t > this.nextDrop) {
      this.nextDrop = this.t + 1.2 + Math.random() * 2.4;
      this.tone(950 + Math.random() * 400, 420, 0.09, 0.045, 0, 0.3, -7);
    }

    // Subah mein ped ke paas chirp
    if (this.preset === 'subah' && this.t > this.nextBird) {
      this.nextBird = this.t + 4 + Math.random() * 6;
      const x = (Math.random() - 0.5) * 12;
      const z = -10 + (Math.random() - 0.5) * 12;
      this.tone(1900, 2700, 0.09, 0.03, x, 3.5, z);
      window.setTimeout(() => this.tone(2500, 1800, 0.08, 0.02, x, 3.5, z), 130);
    }

    // Sandhya mein door se mandir ki ghanti
    if (this.preset === 'sandhya' && this.t > this.nextBell) {
      this.nextBell = this.t + 14 + Math.random() * 12;
      this.tone(520, 515, 2.2, 0.035, -6, 4, -34);
      this.tone(780, 775, 1.8, 0.018, -6, 4, -34);
    }
    void playerPos;
  }
}
