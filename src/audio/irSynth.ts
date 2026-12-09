import { CAB_MODELS, MIC_MODELS } from './catalog';

const cabCache = new Map<string, AudioBuffer>();
const revCache = new Map<string, AudioBuffer>();

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s & 0xfffffff) / 0x10000000;
  };
}

function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

interface Bq { b0: number; b1: number; b2: number; a1: number; a2: number; }

function bqHighpass(sr: number, f0: number, Q: number): Bq {
  const w0 = (2 * Math.PI * Math.min(sr * 0.45, f0)) / sr;
  const cw = Math.cos(w0), sw = Math.sin(w0), alpha = sw / (2 * Q);
  const a0 = 1 + alpha;
  return { b0: ((1 + cw) / 2) / a0, b1: (-(1 + cw)) / a0, b2: ((1 + cw) / 2) / a0, a1: (-2 * cw) / a0, a2: (1 - alpha) / a0 };
}

function bqLowpass(sr: number, f0: number, Q: number): Bq {
  const w0 = (2 * Math.PI * Math.min(sr * 0.45, f0)) / sr;
  const cw = Math.cos(w0), sw = Math.sin(w0), alpha = sw / (2 * Q);
  const a0 = 1 + alpha;
  return { b0: ((1 - cw) / 2) / a0, b1: (1 - cw) / a0, b2: ((1 - cw) / 2) / a0, a1: (-2 * cw) / a0, a2: (1 - alpha) / a0 };
}

function bqPeaking(sr: number, f0: number, Q: number, gainDb: number): Bq {
  const A = Math.pow(10, gainDb / 40);
  const w0 = (2 * Math.PI * Math.min(sr * 0.45, f0)) / sr;
  const cw = Math.cos(w0), sw = Math.sin(w0), alpha = sw / (2 * Q);
  const a0 = 1 + alpha / A;
  return {
    b0: (1 + alpha * A) / a0, b1: (-2 * cw) / a0, b2: (1 - alpha * A) / a0,
    a1: (-2 * cw) / a0, a2: (1 - alpha / A) / a0,
  };
}

function runBiquad(data: Float32Array, c: Bq): void {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < data.length; i++) {
    const x0 = data[i];
    const y0 = c.b0 * x0 + c.b1 * x1 + c.b2 * x2 - c.a1 * y1 - c.a2 * y2;
    x2 = x1; x1 = x0;
    y2 = y1; y1 = y0;
    data[i] = y0;
  }
}

export function getCabinetIR(
  ctx: BaseAudioContext,
  cabId: string,
  micId: string,
  position: string
): AudioBuffer {
  const key = `v3:${ctx.sampleRate}:${cabId}:${micId}:${position}`;
  const existing = cabCache.get(key);
  if (existing) return existing;

  const cab = CAB_MODELS.find((c) => c.id === cabId) || CAB_MODELS[9];
  const mic = MIC_MODELS.find((m) => m.id === micId) || MIC_MODELS[0];

  const sr = ctx.sampleRate;
  const durationSec = position === 'far' ? 0.055 : 0.026;
  const length = Math.max(512, Math.floor(sr * durationSec));
  const buf = ctx.createBuffer(2, length, sr);
  const rand = seededRand(hashStr(key));

  const posCutMult = position === 'onAxis' ? 1.0 : position === 'offAxis' ? 0.84 : 0.78;
  const posBodyMult = position === 'onAxis' ? 1.0 : position === 'offAxis' ? 0.82 : 0.75;
  const roomAmt = position === 'far' ? 0.14 : position === 'offAxis' ? 0.045 : 0.02;

  const effCut = Math.min(5400, cab.hiCutHz * posCutMult);
  const stages: Bq[] = [
    bqHighpass(sr, Math.max(cab.hpHz, mic.hpHz), 0.75),
    bqPeaking(sr, cab.lowResHz, 1.4, cab.lowResDb + mic.lowWarmDb * 0.45),
    bqPeaking(sr, cab.midDipHz, 1.1, cab.midDipDb),
    bqPeaking(sr, cab.conePeakHz, 1.3, cab.conePeakDb * posBodyMult),
    bqPeaking(sr, mic.presHz, 1.3, mic.presDb * posBodyMult),
    bqPeaking(sr, 3650, 1.5, -2.8 + Math.min(0, mic.airDb * 0.35)),
    bqLowpass(sr, effCut, 0.72),
    bqLowpass(sr, effCut * 1.08, 0.707),
    bqLowpass(sr, effCut * 1.18, 0.68),
  ];

  for (let ch = 0; ch < 2; ch++) {
    const out = buf.getChannelData(ch);
    out[0] = 1.0;

    const taps = [
      { ms: 1.4 + ch * 0.25, gain: -0.11 },
      { ms: 2.9 + ch * 0.35, gain: 0.08 },
      { ms: 5.1 + ch * 0.4, gain: -0.05 },
    ];
    for (const tap of taps) {
      const idx = Math.floor((tap.ms / 1000) * sr);
      if (idx > 0 && idx < length) out[idx] += tap.gain;
    }

    if (roomAmt > 0.01) {
      const tau = sr * (position === 'far' ? 0.018 : 0.008);
      for (let i = Math.floor(sr * 0.004); i < length; i++) {
        out[i] += (rand() * 2 - 1) * roomAmt * Math.exp(-i / tau);
      }
    }

    for (const st of stages) runBiquad(out, st);

    const fadeStart = Math.floor(length * 0.88);
    for (let i = fadeStart; i < length; i++) {
      out[i] *= (length - 1 - i) / Math.max(1, length - 1 - fadeStart);
    }

    let sumSq = 0;
    for (let i = 0; i < length; i++) sumSq += out[i] * out[i];
    const norm = sumSq > 1e-10 ? 0.62 / Math.sqrt(sumSq) : 1;
    for (let i = 0; i < length; i++) out[i] *= norm;
  }

  cabCache.set(key, buf);
  return buf;
}

export function getReverbIR(
  ctx: BaseAudioContext,
  type: 'spring' | 'room' | 'chamber' | 'plate' | 'hall' | 'cathedral' | 'shimmer',
  decaySec: number,
  toneHz: number
): AudioBuffer {
  const qDecay = Math.round(decaySec * 5) / 5;
  const qTone = Math.round(toneHz / 250) * 250;
  const key = `v3:${ctx.sampleRate}:${type}:${qDecay}:${qTone}`;
  const existing = revCache.get(key);
  if (existing) return existing;

  const sr = ctx.sampleRate;
  const clampedDecay = Math.max(0.25, Math.min(8.0, qDecay));
  const length = Math.floor(sr * Math.min(8.0, clampedDecay + 0.15));
  const buf = ctx.createBuffer(2, length, sr);
  const rand = seededRand(hashStr(key));
  const lpAlpha = Math.min(0.88, (2 * Math.PI * Math.min(5500, Math.max(800, qTone))) / (sr + 2 * Math.PI * qTone));

  for (let ch = 0; ch < 2; ch++) {
    const out = buf.getChannelData(ch);
    let lpState = 0;
    const earlyCount = type === 'room' ? 6 : type === 'spring' ? 10 : 12;
    for (let e = 0; e < earlyCount; e++) {
      const tapMs = type === 'spring'
        ? 9 + e * 14.5 + ch * 3.1
        : 6 + e * (type === 'hall' || type === 'cathedral' ? 11.2 : 6.4) + ch * 2.7;
      const idx = Math.floor((tapMs / 1000) * sr);
      if (idx < length) {
        out[idx] += (type === 'spring' ? 0.35 : 0.22) * Math.pow(0.82, e) * (e % 2 === 0 ? 1 : -1);
      }
    }

    for (let i = 0; i < length; i++) {
      const t = i / sr;
      const env = Math.pow(10, (-3 * t) / clampedDecay);
      let n = rand() * 2 - 1;
      if (type === 'spring') {
        const chirp = Math.sin(2 * Math.PI * (220 + 520 * Math.exp(-t * 4.5)) * t + ch * 0.9);
        n = n * 0.68 + chirp * 0.32 * Math.exp(-t * 3.2);
      } else if (type === 'shimmer') {
        const swell = Math.min(1, t / 0.18);
        const harm = 0.22 * Math.sin(2 * Math.PI * (880 + ch * 4) * t) * Math.exp(-t * 0.9);
        n = (n * 0.86 + harm) * swell;
      } else if (type === 'hall' || type === 'cathedral') {
        n *= Math.min(1, t / 0.06);
      }
      lpState += lpAlpha * (n * env - lpState);
      out[i] += lpState * 0.45;
    }

    let sumSq = 0;
    for (let i = 0; i < length; i++) sumSq += out[i] * out[i];
    const scale = sumSq > 1e-9 ? 0.32 / Math.sqrt(sumSq) : 1;
    for (let i = 0; i < length; i++) out[i] *= scale;
  }

  revCache.set(key, buf);
  return buf;
}
