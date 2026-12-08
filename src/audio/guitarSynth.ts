export interface AuditionRiff {
  id: string;
  name: string;
  style: string;
  bpm: number;
  events: { beat: number; midi: number[]; duration: number; velocity: number; palmMute?: boolean }[];
  loopBeats: number;
}

export const AUDITION_RIFFS: AuditionRiff[] = [
  {
    id: 'clean-arp',
    name: 'Clean Arpeggio (Em9 - Cadd9)',
    style: 'Clean / Ambient',
    bpm: 96,
    loopBeats: 8,
    events: [
      { beat: 0.0, midi: [40], duration: 1.8, velocity: 0.8 },
      { beat: 0.5, midi: [47], duration: 1.5, velocity: 0.72 },
      { beat: 1.0, midi: [52], duration: 1.4, velocity: 0.75 },
      { beat: 1.5, midi: [54], duration: 1.4, velocity: 0.7 },
      { beat: 2.0, midi: [55], duration: 1.6, velocity: 0.8 },
      { beat: 2.5, midi: [59], duration: 1.6, velocity: 0.72 },
      { beat: 3.0, midi: [54], duration: 1.2, velocity: 0.68 },
      { beat: 3.5, midi: [52], duration: 1.0, velocity: 0.65 },
      { beat: 4.0, midi: [48], duration: 1.8, velocity: 0.82 },
      { beat: 4.5, midi: [52], duration: 1.5, velocity: 0.72 },
      { beat: 5.0, midi: [55], duration: 1.5, velocity: 0.75 },
      { beat: 5.5, midi: [62], duration: 1.6, velocity: 0.8 },
      { beat: 6.0, midi: [60], duration: 1.4, velocity: 0.74 },
      { beat: 6.5, midi: [55], duration: 1.2, velocity: 0.7 },
      { beat: 7.0, midi: [50, 54, 57, 62], duration: 1.2, velocity: 0.78 },
    ],
  },
  {
    id: 'blues-lick',
    name: 'Texas Blues Shuffle (A7)',
    style: 'Blues / Overdrive',
    bpm: 110,
    loopBeats: 8,
    events: [
      { beat: 0.0, midi: [45, 52], duration: 0.65, velocity: 0.85 },
      { beat: 0.66, midi: [45, 54], duration: 0.4, velocity: 0.75 },
      { beat: 1.0, midi: [45, 52], duration: 0.65, velocity: 0.82 },
      { beat: 1.66, midi: [45, 54], duration: 0.4, velocity: 0.75 },
      { beat: 2.0, midi: [57], duration: 0.6, velocity: 0.9 },
      { beat: 2.66, midi: [60], duration: 0.5, velocity: 0.88 },
      { beat: 3.0, midi: [62], duration: 0.7, velocity: 0.92 },
      { beat: 3.66, midi: [64], duration: 0.6, velocity: 0.95 },
      { beat: 4.0, midi: [50, 57], duration: 0.65, velocity: 0.85 },
      { beat: 4.66, midi: [50, 59], duration: 0.4, velocity: 0.75 },
      { beat: 5.0, midi: [60], duration: 0.5, velocity: 0.88 },
      { beat: 5.5, midi: [57], duration: 0.5, velocity: 0.84 },
      { beat: 6.0, midi: [55], duration: 0.6, velocity: 0.86 },
      { beat: 6.66, midi: [52], duration: 0.5, velocity: 0.82 },
      { beat: 7.0, midi: [45, 52, 57], duration: 1.0, velocity: 0.9 },
    ],
  },
  {
    id: 'rock-power',
    name: 'Classic Rock Power Chords',
    style: 'British Crunch',
    bpm: 122,
    loopBeats: 8,
    events: [
      { beat: 0.0, midi: [40, 47, 52], duration: 1.4, velocity: 0.95 },
      { beat: 1.5, midi: [43, 50, 55], duration: 0.9, velocity: 0.92 },
      { beat: 2.5, midi: [45, 52, 57], duration: 1.4, velocity: 0.95 },
      { beat: 4.0, midi: [40, 47, 52], duration: 1.0, velocity: 0.92 },
      { beat: 5.0, midi: [43, 50, 55], duration: 0.9, velocity: 0.9 },
      { beat: 6.0, midi: [46, 53, 58], duration: 0.45, velocity: 0.95 },
      { beat: 6.5, midi: [45, 52, 57], duration: 1.4, velocity: 0.95 },
    ],
  },
  {
    id: 'metal-chug',
    name: 'Modern Drop-D Metal Chugs',
    style: 'High Gain / Metal',
    bpm: 142,
    loopBeats: 8,
    events: [
      { beat: 0.0, midi: [38, 45, 50], duration: 0.4, velocity: 0.98, palmMute: true },
      { beat: 0.5, midi: [38, 45], duration: 0.28, velocity: 0.92, palmMute: true },
      { beat: 0.75, midi: [38, 45], duration: 0.28, velocity: 0.92, palmMute: true },
      { beat: 1.0, midi: [38, 45, 50], duration: 0.75, velocity: 1.0, palmMute: false },
      { beat: 2.0, midi: [38, 45], duration: 0.28, velocity: 0.9, palmMute: true },
      { beat: 2.25, midi: [38, 45], duration: 0.28, velocity: 0.9, palmMute: true },
      { beat: 2.5, midi: [41, 48, 53], duration: 0.65, velocity: 0.98, palmMute: false },
      { beat: 3.25, midi: [43, 50, 55], duration: 0.65, velocity: 0.98, palmMute: false },
      { beat: 4.0, midi: [38, 45, 50], duration: 0.35, velocity: 0.98, palmMute: true },
      { beat: 4.5, midi: [38, 45], duration: 0.28, velocity: 0.92, palmMute: true },
      { beat: 4.75, midi: [38, 45], duration: 0.28, velocity: 0.92, palmMute: true },
      { beat: 5.0, midi: [46, 53, 58], duration: 0.85, velocity: 1.0, palmMute: false },
      { beat: 6.0, midi: [45, 52, 57], duration: 0.85, velocity: 0.98, palmMute: false },
      { beat: 7.0, midi: [41, 48, 53], duration: 0.85, velocity: 0.95, palmMute: false },
    ],
  },
  {
    id: 'funk-groove',
    name: 'Funky 9th Chord Groove',
    style: 'Funk / Auto-Wah',
    bpm: 108,
    loopBeats: 4,
    events: [
      { beat: 0.0, midi: [52, 56, 59, 62, 66], duration: 0.25, velocity: 0.9 },
      { beat: 0.5, midi: [52, 56, 59, 62, 66], duration: 0.18, velocity: 0.75, palmMute: true },
      { beat: 0.75, midi: [52, 56, 59, 62, 66], duration: 0.35, velocity: 0.92 },
      { beat: 1.5, midi: [50, 54, 57, 60, 64], duration: 0.28, velocity: 0.85 },
      { beat: 2.0, midi: [52, 56, 59, 62, 66], duration: 0.24, velocity: 0.9 },
      { beat: 2.75, midi: [55, 59, 62, 65, 69], duration: 0.35, velocity: 0.88 },
      { beat: 3.5, midi: [52, 56, 59, 62, 66], duration: 0.3, velocity: 0.92 },
    ],
  },
  {
    id: 'bass-line',
    name: 'Punchy Rock Bass Line',
    style: 'Bass SVT',
    bpm: 112,
    loopBeats: 8,
    events: [
      { beat: 0.0, midi: [28], duration: 0.7, velocity: 0.95 },
      { beat: 1.0, midi: [28], duration: 0.45, velocity: 0.85 },
      { beat: 1.5, midi: [31], duration: 0.45, velocity: 0.88 },
      { beat: 2.0, midi: [33], duration: 0.75, velocity: 0.94 },
      { beat: 3.0, midi: [35], duration: 0.45, velocity: 0.86 },
      { beat: 3.5, midi: [33], duration: 0.45, velocity: 0.84 },
      { beat: 4.0, midi: [28], duration: 0.7, velocity: 0.95 },
      { beat: 5.0, midi: [31], duration: 0.45, velocity: 0.88 },
      { beat: 5.5, midi: [33], duration: 0.45, velocity: 0.9 },
      { beat: 6.0, midi: [36], duration: 0.85, velocity: 0.96 },
      { beat: 7.0, midi: [35], duration: 0.85, velocity: 0.92 },
    ],
  },
];

export function synthElectricGuitarPluck(
  ctx: BaseAudioContext,
  midi: number,
  durationSec: number,
  velocity = 0.85,
  palmMute = false
): AudioBuffer {
  const sr = ctx.sampleRate;
  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  const length = Math.max(256, Math.floor(sr * (durationSec + 0.15)));
  const buf = ctx.createBuffer(1, length, sr);
  const out = buf.getChannelData(0);

  const period = Math.max(8, Math.round(sr / freq));
  const ring = new Float32Array(period);

  let prev = 0;
  const pickBrightness = palmMute ? 0.35 : 0.72;
  for (let i = 0; i < period; i++) {
    const raw = (Math.random() * 2 - 1) * velocity;
    prev = prev * (1 - pickBrightness) + raw * pickBrightness;
    ring[i] = prev;
  }

  const pickupLag = Math.max(1, Math.floor(period * 0.22));
  const damping = palmMute ? 0.968 : 0.9965;
  const lowpassMix = palmMute ? 0.65 : 0.44;

  let idx = 0;
  let lastSample = 0;
  for (let i = 0; i < length; i++) {
    const cur = ring[idx];
    const nextIdx = (idx + 1) % period;
    const filtered = (cur * (1 - lowpassMix) + ring[nextIdx] * lowpassMix) * damping;
    ring[idx] = filtered;

    const combIdx = (idx + period - pickupLag) % period;
    const pickupSig = (cur - 0.52 * ring[combIdx]) * 0.78;

    let env = 1;
    const releaseStart = Math.floor(sr * durationSec);
    if (i > releaseStart) {
      env = Math.max(0, 1 - (i - releaseStart) / (sr * 0.14));
    }

    const y = pickupSig - lastSample * 0.02;
    lastSample = pickupSig;
    out[i] = y * env;
    idx = nextIdx;
  }

  return buf;
}

export function playGuitarNote(
  ctx: AudioContext,
  destination: AudioNode,
  midi: number,
  durationSec = 1.6,
  velocity = 0.85,
  palmMute = false,
  startTime?: number
): void {
  const buf = synthElectricGuitarPluck(ctx, midi, durationSec, velocity, palmMute);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(destination);
  src.start(startTime ?? ctx.currentTime);
}
