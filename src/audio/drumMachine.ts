export interface DrumPattern {
  id: string;
  name: string;
  steps: number;
  kick: number[];
  snare: number[];
  hat: number[];
  openHat?: number[];
}

export const DRUM_PATTERNS: DrumPattern[] = [
  {
    id: 'rock',
    name: 'Classic Rock',
    steps: 16,
    kick:  [1,0,0,0, 0,0,0,0, 1,0,1,0, 0,0,0,0],
    snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
    hat:   [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
  },
  {
    id: 'blues',
    name: 'Blues Shuffle',
    steps: 12,
    kick:  [1,0,0, 0,0,1, 1,0,0, 0,0,0],
    snare: [0,0,0, 1,0,0, 0,0,0, 1,0,0],
    hat:   [1,0,1, 1,0,1, 1,0,1, 1,0,1],
  },
  {
    id: 'metal',
    name: 'Metal Double-Kick',
    steps: 16,
    kick:  [1,1,1,1, 0,0,1,1, 1,1,1,1, 0,0,1,1],
    snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
    hat:   [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
    openHat:[0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
  },
  {
    id: 'funk',
    name: 'Funk Pocket',
    steps: 16,
    kick:  [1,0,0,1, 0,0,1,0, 0,0,1,0, 0,0,0,0],
    snare: [0,0,0,0, 1,0,0,1, 0,1,0,0, 1,0,0,0],
    hat:   [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,0,1],
    openHat:[0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
  },
  {
    id: 'punk',
    name: 'Fast Punk Beat',
    steps: 16,
    kick:  [1,0,0,0, 0,0,1,0, 1,0,1,0, 0,0,0,0],
    snare: [0,0,1,0, 0,0,0,0, 0,0,0,0, 1,0,0,0],
    hat:   [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
  },
  {
    id: 'lofi',
    name: 'Chill Lo-Fi',
    steps: 16,
    kick:  [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0],
    snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
    hat:   [1,0,1,0, 1,0,1,1, 1,0,1,0, 1,0,1,0],
  },
];

export class StudioDrumMachine {
  private timer: ReturnType<typeof setInterval> | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private stepIdx = 0;
  private nextStepTime = 0;
  private pattern: DrumPattern = DRUM_PATTERNS[0];
  private bpm = 120;
  private volume = 0.55;
  private running = false;

  private ensureNoise(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuf && this.noiseBuf.sampleRate === ctx.sampleRate) return this.noiseBuf;
    const len = Math.floor(ctx.sampleRate * 0.25);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    return buf;
  }

  public setBpm(bpm: number): void {
    this.bpm = Math.max(40, Math.min(240, bpm));
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1.2, vol));
  }

  public setPattern(id: string): void {
    const found = DRUM_PATTERNS.find((p) => p.id === id);
    if (found) {
      this.pattern = found;
      this.stepIdx = 0;
    }
  }

  public isRunning(): boolean {
    return this.running;
  }

  public start(ctx: AudioContext, dest: AudioNode, patternId: string, bpm: number, volume: number): void {
    this.stop();
    this.setPattern(patternId);
    this.bpm = bpm;
    this.volume = volume;
    this.running = true;
    this.stepIdx = 0;
    this.nextStepTime = ctx.currentTime + 0.04;

    this.timer = setInterval(() => {
      if (!this.running) return;
      const stepsPerBeat = this.pattern.steps === 12 ? 3 : 4;
      const stepSec = 60 / this.bpm / stepsPerBeat;
      while (this.nextStepTime < ctx.currentTime + 0.1) {
        const s = this.stepIdx % this.pattern.steps;
        if (this.pattern.kick[s]) this.triggerKick(ctx, dest, this.nextStepTime);
        if (this.pattern.snare[s]) this.triggerSnare(ctx, dest, this.nextStepTime);
        if (this.pattern.openHat?.[s]) this.triggerHat(ctx, dest, this.nextStepTime, true);
        else if (this.pattern.hat[s]) this.triggerHat(ctx, dest, this.nextStepTime, false);
        this.nextStepTime += stepSec;
        this.stepIdx++;
      }
    }, 28);
  }

  public stop(): void {
    this.running = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private triggerKick(ctx: AudioContext, dest: AudioNode, when: number): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, when);
    osc.frequency.exponentialRampToValueAtTime(44, when + 0.09);
    g.gain.setValueAtTime(0.85 * this.volume, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.22);
    osc.connect(g);
    g.connect(dest);
    osc.start(when);
    osc.stop(when + 0.24);
  }

  private triggerSnare(ctx: AudioContext, dest: AudioNode, when: number): void {
    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoise(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1200;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.55 * this.volume, when);
    ng.gain.exponentialRampToValueAtTime(0.001, when + 0.14);
    src.connect(hp);
    hp.connect(ng);
    ng.connect(dest);
    src.start(when);
    src.stop(when + 0.15);

    const tone = ctx.createOscillator();
    const tg = ctx.createGain();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(210, when);
    tone.frequency.exponentialRampToValueAtTime(120, when + 0.06);
    tg.gain.setValueAtTime(0.38 * this.volume, when);
    tg.gain.exponentialRampToValueAtTime(0.001, when + 0.09);
    tone.connect(tg);
    tg.connect(dest);
    tone.start(when);
    tone.stop(when + 0.1);
  }

  private triggerHat(ctx: AudioContext, dest: AudioNode, when: number, open: boolean): void {
    const src = ctx.createBufferSource();
    src.buffer = this.ensureNoise(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6800;
    const g = ctx.createGain();
    const dur = open ? 0.2 : 0.045;
    g.gain.setValueAtTime((open ? 0.25 : 0.18) * this.volume, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + dur);
    src.connect(hp);
    hp.connect(g);
    g.connect(dest);
    src.start(when);
    src.stop(when + dur + 0.01);
  }
}
