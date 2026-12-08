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

export function getCabinetIR(
  ctx: BaseAudioContext,
  cabId: string,
  micId: string,
  position: string
): AudioBuffer {
  const key = `${ctx.sampleRate}:${cabId}:${micId}:${position}`;
  const existing = cabCache.get(key);
  if (existing) return existing;

  const cab = CAB_MODELS.find((c) => c.id === cabId) || CAB_MODELS[9];
  const mic = MIC_MODELS.find((m) => m.id === micId) || MIC_MODELS[0];

  const sr = ctx.sampleRate;
  const durationSec = position === 'far' ? 0.085 : 0.042;
  const length = Math.max(512, Math.floor(sr * durationSec));
  const buf = ctx.createBuffer(2, length, sr);

  const rand = seededRand(hashStr(key));
  const boxTau = (cab.boxDecayMs / 1000) * sr;

  const posBrightness = position === 'onAxis' ? 1.0 : position === 'offAxis' ? 0.68 : 0.55;
  const posRoom = position === 'far' ? 0.28 : position === 'offAxis' ? 0.09 : 0.04;

  const wLow = (2 * Math.PI * cab.lowResHz) / sr;
  const wCone = (2 * Math.PI * cab.conePeakHz) / sr;
  const wMic = (2 * Math.PI * mic.presHz) / sr;
  const wDip = (2 * Math.PI * cab.midDipHz) / sr;

  const lowAmp = Math.pow(10, (cab.lowResDb + mic.lowWarmDb * 0.5) / 20) * 0.28;
  const coneAmp = Math.pow(10, cab.conePeakDb / 20) * 0.16 * posBrightness;
  const micAmp = Math.pow(10, mic.presDb / 20) * 0.11 * posBrightness;
  const dipAmp = 0.08;

  for (let ch = 0; ch < 2; ch++) {
    const out = buf.getChannelData(ch);
    const chPhase = ch === 0 ? 0 : 0.18;

    for (let i = 0; i < length; i++) {
      let v = 0;
      if (i === 0) v += 0.72;
      else if (i === 1) v += 0.24 * posBrightness;
      else if (i === 2) v -= 0.12 * (1 - posBrightness * 0.5);

      const envLow = Math.exp(-i / (boxTau * 0.65));
      v += lowAmp * envLow * Math.sin(wLow * i + 0.35 + chPhase);

      const envCone = Math.exp(-i / (boxTau * 0.28));
      v += coneAmp * envCone * Math.cos(wCone * i + chPhase * 0.5);

      const envMic = Math.exp(-i / (boxTau * 0.18));
      v += micAmp * envMic * Math.cos(wMic * i + 0.15);

      const envDip = Math.exp(-i / (boxTau * 0.4));
      v -= dipAmp * envDip * Math.sin(wDip * i);

      if (i > 12) {
        const roomEnv = Math.exp(-i / (position === 'far' ? sr * 0.028 : boxTau * 0.55));
        v += (rand() * 2 - 1) * posRoom * roomEnv * 0.35;
      }

      out[i] = v;
    }

    const cutHz = Math.min(sr * 0.42, cab.hiCutHz * (position === 'onAxis' ? 1.08 : position === 'offAxis' ? 0.84 : 0.78));
    const alpha = Math.min(0.95, (2 * Math.PI * cutHz) / (sr + 2 * Math.PI * cutHz));
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < length; i++) {
      y1 += alpha * (out[i] - y1);
      y2 += alpha * (y1 - y2);
      out[i] = y2;
    }

    const hpAlpha = Math.exp((-2 * Math.PI * Math.max(cab.hpHz, mic.hpHz)) / sr);
    let prevIn = 0;
    let prevOut = 0;
    for (let i = 0; i < length; i++) {
      const cur = out[i];
      const hp = hpAlpha * (prevOut + cur - prevIn);
      prevIn = cur;
      prevOut = hp;
      out[i] = hp;
    }

    let energy = 0;
    for (let i = 0; i < length; i++) energy += out[i] * out[i];
    const norm = energy > 1e-9 ? 0.55 / Math.sqrt(energy) : 1;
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
  const key = `${ctx.sampleRate}:${type}:${qDecay}:${qTone}`;
  const existing = revCache.get(key);
  if (existing) return existing;

  const sr = ctx.sampleRate;
  const clampedDecay = Math.max(0.25, Math.min(8.5, qDecay));
  const length = Math.floor(sr * Math.min(8.5, clampedDecay + 0.15));
  const buf = ctx.createBuffer(2, length, sr);
  const rand = seededRand(hashStr(key));

  const lpAlpha = Math.min(0.95, (2 * Math.PI * Math.max(800, qTone)) / (sr + 2 * Math.PI * qTone));

  for (let ch = 0; ch < 2; ch++) {
    const out = buf.getChannelData(ch);
    let lpState = 0;

    const earlyCount = type === 'room' ? 6 : type === 'spring' ? 10 : 12;
    for (let e = 0; e < earlyCount; e++) {
      const tapMs = type === 'spring'
        ? 9 + e * 14.5 + (ch * 3.1)
        : 6 + e * (type === 'hall' || type === 'cathedral' ? 11.2 : 6.4) + ch * 2.7;
      const idx = Math.floor((tapMs / 1000) * sr);
      if (idx < length) {
        const amp = (type === 'spring' ? 0.45 : 0.25) * Math.pow(0.82, e) * (e % 2 === 0 ? 1 : -1);
        out[idx] += amp;
      }
    }

    for (let i = 0; i < length; i++) {
      const t = i / sr;
      const env = Math.pow(10, (-3 * t) / clampedDecay);
      let n = rand() * 2 - 1;

      if (type === 'spring') {
        const chirp = Math.sin(2 * Math.PI * (240 + 680 * Math.exp(-t * 4.5)) * t + ch * 0.9);
        n = n * 0.65 + chirp * 0.35 * Math.exp(-t * 3.2);
      } else if (type === 'plate') {
        n = n * (0.8 + 0.2 * Math.sin(t * 28 + ch));
      } else if (type === 'shimmer') {
        const swell = Math.min(1, t / 0.18);
        const harm = 0.28 * Math.sin(2 * Math.PI * (880 + ch * 4) * t) * Math.exp(-t * 0.9);
        n = (n * 0.85 + harm) * swell;
      } else if (type === 'hall' || type === 'cathedral') {
        const swell = Math.min(1, t / 0.06);
        n *= swell;
      }

      lpState += lpAlpha * (n * env - lpState);
      out[i] += lpState * 0.55;
    }

    let peak = 0;
    for (let i = 0; i < length; i++) {
      const a = Math.abs(out[i]);
      if (a > peak) peak = a;
    }
    const scale = peak > 0.001 ? 0.55 / peak : 1;
    for (let i = 0; i < length; i++) out[i] *= scale;
  }

  revCache.set(key, buf);
  return buf;
}
