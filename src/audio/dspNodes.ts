import { AMP_MODELS, CAB_MODELS, ChainEffectInstance, MIC_MODELS } from './catalog';
import { getCabinetIR, getReverbIR } from './irSynth';

export interface LiveEffectNode {
  input: GainNode;
  output: GainNode;
  update: (params: Record<string, number | string | boolean>, bpm: number, bypass: boolean) => void;
  dispose: () => void;
}

export type DspQuality = 'ultra-low' | 'balanced' | 'hq';
let currentQuality: DspQuality =
  typeof navigator !== 'undefined' && /Android|Mobile/i.test(navigator.userAgent) ? 'ultra-low' : 'balanced';

export function setDspQuality(q: DspQuality): void {
  currentQuality = q;
}

export function getDspQuality(): DspQuality {
  return currentQuality;
}

function getEffectiveOversample(ctx: BaseAudioContext): OverSampleType {
  if (typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext) return '4x';
  if (currentQuality === 'ultra-low') return 'none';
  if (currentQuality === 'balanced') return '2x';
  return '4x';
}

function useZeroLatencyCab(ctx: BaseAudioContext): boolean {
  if (typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext) return false;
  return currentQuality === 'ultra-low';
}

export function makeZeroLatencyLimiterCurve(): Float32Array<ArrayBuffer> {
  return makeDriveCurve('tape', 1.4, 0);
}

function buildZeroLatencyCabCascade(ctx: BaseAudioContext, input: AudioNode, output: AudioNode) {
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.Q.value = 0.85;
  const lowRes = ctx.createBiquadFilter(); lowRes.type = 'peaking'; lowRes.Q.value = 1.6;
  const midDip = ctx.createBiquadFilter(); midDip.type = 'peaking'; midDip.Q.value = 1.2;
  const conePeak = ctx.createBiquadFilter(); conePeak.type = 'peaking'; conePeak.Q.value = 1.8;
  const micPres = ctx.createBiquadFilter(); micPres.type = 'peaking'; micPres.Q.value = 1.4;
  const lp1 = ctx.createBiquadFilter(); lp1.type = 'lowpass'; lp1.Q.value = 0.9;
  const lp2 = ctx.createBiquadFilter(); lp2.type = 'lowpass'; lp2.Q.value = 0.7;

  input.connect(hp);
  hp.connect(lowRes);
  lowRes.connect(midDip);
  midDip.connect(conePeak);
  conePeak.connect(micPres);
  micPres.connect(lp1);
  lp1.connect(lp2);
  lp2.connect(output);

  return (cabId: string, micId: string, position: string, userLowCut: number, userHiCut: number) => {
    const t = ctx.currentTime;
    const cab = CAB_MODELS.find((c) => c.id === cabId) || CAB_MODELS[9];
    const mic = MIC_MODELS.find((m) => m.id === micId) || MIC_MODELS[0];
    const posBright = position === 'onAxis' ? 1.0 : position === 'offAxis' ? 0.78 : 0.7;
    const posAirOffset = position === 'onAxis' ? 0 : position === 'offAxis' ? -2.5 : -4.0;

    hp.frequency.setTargetAtTime(Math.max(userLowCut, cab.hpHz, mic.hpHz), t, 0.015);
    lowRes.frequency.setTargetAtTime(cab.lowResHz, t, 0.015);
    lowRes.gain.setTargetAtTime(cab.lowResDb + mic.lowWarmDb * 0.45, t, 0.015);
    midDip.frequency.setTargetAtTime(cab.midDipHz, t, 0.015);
    midDip.gain.setTargetAtTime(cab.midDipDb, t, 0.015);
    conePeak.frequency.setTargetAtTime(cab.conePeakHz, t, 0.015);
    conePeak.gain.setTargetAtTime(cab.conePeakDb * posBright, t, 0.015);
    micPres.frequency.setTargetAtTime(mic.presHz, t, 0.015);
    micPres.gain.setTargetAtTime(mic.presDb + posAirOffset * 0.5, t, 0.015);
    const effHi = Math.min(userHiCut, cab.hiCutHz * (position === 'onAxis' ? 1.08 : position === 'offAxis' ? 0.85 : 0.78));
    lp1.frequency.setTargetAtTime(effHi, t, 0.015);
    lp2.frequency.setTargetAtTime(Math.min(12000, effHi * 1.18), t, 0.015);
  };
}

const curveCache = new Map<string, Float32Array<ArrayBuffer>>();

function num(v: number | string | boolean | undefined, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function str(v: number | string | boolean | undefined, fallback: string): string {
  return typeof v === 'string' && v.length > 0 ? v : fallback;
}

function dbToLin(db: number): number {
  return Math.pow(10, db / 20);
}

function makeDriveCurve(
  mode: 'tube' | 'soft' | 'hard' | 'fuzz' | 'muff' | 'metal' | 'tape' | 'bit' | 'octUp' | 'subOct',
  amount: number,
  asym = 0.15
): Float32Array<ArrayBuffer> {
  const qAmt = Math.round(amount * 10) / 10;
  const qAsym = Math.round(asym * 20) / 20;
  const key = `${mode}:${qAmt}:${qAsym}`;
  const cached = curveCache.get(key);
  if (cached) return cached;

  const n = 2048;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const drive = Math.max(0.2, qAmt);

  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    let y = x;

    if (mode === 'tube') {
      const shifted = x + qAsym * 0.25;
      if (shifted >= 0) {
        y = Math.tanh(shifted * drive) - Math.tanh(qAsym * 0.25 * drive);
      } else {
        y = Math.tanh(shifted * drive * (1 - qAsym * 0.35)) - Math.tanh(qAsym * 0.25 * drive);
      }
      y *= 1.05;
    } else if (mode === 'soft') {
      const k = drive * 3.2;
      y = (2 / Math.PI) * Math.atan(x * k + qAsym * 0.12);
    } else if (mode === 'hard') {
      const scaled = x * drive * 4.5;
      const clip = 0.72;
      if (scaled > clip) y = clip + (scaled - clip) * 0.08;
      else if (scaled < -clip) y = -clip + (scaled + clip) * 0.08;
      else y = scaled;
      y = Math.tanh(y * 1.35);
    } else if (mode === 'metal') {
      const s1 = Math.tanh(x * drive * 2.8 + 0.12);
      const s2 = Math.tanh(s1 * drive * 1.9 - 0.08);
      y = Math.max(-0.92, Math.min(0.92, s2 * 1.15));
    } else if (mode === 'muff') {
      const s1 = Math.tanh(x * drive * 3.5);
      const s2 = Math.tanh(s1 * 3.2);
      y = s2 * 0.92;
    } else if (mode === 'fuzz') {
      const g = x * drive * 5.0;
      y = g > 0 ? 1 - Math.exp(-g * 1.6) : -(1 - Math.exp(g * 1.1));
      y *= 0.88;
    } else if (mode === 'tape') {
      y = Math.tanh(x * (1 + drive * 0.65)) / Math.tanh(1 + drive * 0.65);
    } else if (mode === 'bit') {
      const bits = Math.max(2, Math.min(16, Math.round(drive)));
      const levels = Math.pow(2, bits - 1);
      y = Math.round(x * levels) / levels;
    } else if (mode === 'octUp') {
      y = Math.abs(x) * 1.6 - 0.35;
    } else if (mode === 'subOct') {
      y = Math.sin(x * Math.PI * 0.65) * 0.85 + Math.tanh(x * 4) * 0.25;
    }

    curve[i] = Math.max(-1, Math.min(1, y));
  }

  curveCache.set(key, curve);
  return curve;
}

function createBypassWrapper(
  ctx: BaseAudioContext,
  buildInner: (innerIn: GainNode, innerOut: GainNode) => {
    apply: (params: Record<string, number | string | boolean>, bpm: number) => void;
    cleanup?: () => void;
  }
): LiveEffectNode {
  const input = ctx.createGain();
  const output = ctx.createGain();
  const dryBypass = ctx.createGain();
  const wetChainIn = ctx.createGain();
  const wetChainOut = ctx.createGain();

  dryBypass.gain.value = 0;
  wetChainIn.gain.value = 1;
  wetChainOut.gain.value = 1;

  input.connect(dryBypass);
  dryBypass.connect(output);

  input.connect(wetChainIn);
  const inner = buildInner(wetChainIn, wetChainOut);
  wetChainOut.connect(output);

  return {
    input,
    output,
    update(params, bpm, bypass) {
      const t = ctx.currentTime;
      dryBypass.gain.setTargetAtTime(bypass ? 1 : 0, t, 0.012);
      wetChainOut.gain.setTargetAtTime(bypass ? 0 : 1, t, 0.012);
      inner.apply(params, bpm);
    },
    dispose() {
      try {
        inner.cleanup?.();
        input.disconnect();
        output.disconnect();
        dryBypass.disconnect();
        wetChainIn.disconnect();
        wetChainOut.disconnect();
      } catch {
        // ignore
      }
    },
  };
}

function buildAmpNode(ctx: BaseAudioContext, hasBuiltInCab: boolean): LiveEffectNode {
  return createBypassWrapper(ctx, (innerIn, innerOut) => {
    const preHp = ctx.createBiquadFilter();
    preHp.type = 'highpass';

    const preMid = ctx.createBiquadFilter();
    preMid.type = 'peaking';
    preMid.Q.value = 1.1;

    const stage1Gain = ctx.createGain();
    const stage1Shape = ctx.createWaveShaper();
    stage1Shape.oversample = getEffectiveOversample(ctx);

    const interLp = ctx.createBiquadFilter();
    interLp.type = 'lowpass';
    interLp.frequency.value = 4600;

    const stage2Gain = ctx.createGain();
    const stage2Shape = ctx.createWaveShaper();
    stage2Shape.oversample = getEffectiveOversample(ctx);

    const sagComp = ctx.createWaveShaper();
    sagComp.oversample = getEffectiveOversample(ctx);
    sagComp.curve = makeDriveCurve('tape', 1.25, 0.08);

    const bassEq = ctx.createBiquadFilter();
    bassEq.type = 'lowshelf';
    const midEq = ctx.createBiquadFilter();
    midEq.type = 'peaking';
    midEq.Q.value = 1.0;
    const trebleEq = ctx.createBiquadFilter();
    trebleEq.type = 'highshelf';
    const presEq = ctx.createBiquadFilter();
    presEq.type = 'peaking';
    presEq.Q.value = 0.9;
    const postLp = ctx.createBiquadFilter();
    postLp.type = 'lowpass';

    const masterGain = ctx.createGain();

    const zeroLatCab = hasBuiltInCab && useZeroLatencyCab(ctx);
    const cabConvolver = hasBuiltInCab && !zeroLatCab ? ctx.createConvolver() : null;
    const cabWet = hasBuiltInCab ? ctx.createGain() : null;
    const cabDry = hasBuiltInCab ? ctx.createGain() : null;
    const updateComboCascade = zeroLatCab && cabWet ? buildZeroLatencyCabCascade(ctx, masterGain, cabWet) : null;
    let lastCabKey = '';

    innerIn.connect(preHp);
    preHp.connect(preMid);
    preMid.connect(stage1Gain);
    stage1Gain.connect(stage1Shape);
    stage1Shape.connect(interLp);
    interLp.connect(stage2Gain);
    stage2Gain.connect(stage2Shape);
    stage2Shape.connect(sagComp);
    sagComp.connect(bassEq);
    bassEq.connect(midEq);
    midEq.connect(trebleEq);
    trebleEq.connect(presEq);
    presEq.connect(postLp);
    postLp.connect(masterGain);

    if (hasBuiltInCab && cabWet && cabDry) {
      masterGain.connect(cabDry);
      cabDry.connect(innerOut);
      if (cabConvolver) {
        masterGain.connect(cabConvolver);
        cabConvolver.connect(cabWet);
      }
      cabWet.connect(innerOut);
    } else {
      masterGain.connect(innerOut);
    }

    return {
      apply(params) {
        const t = ctx.currentTime;
        const modelId = str(params.ampModel, hasBuiltInCab ? 'americanTwin' : 'britJCM800');
        const amp = AMP_MODELS.find((a) => a.id === modelId) || AMP_MODELS[0];

        const drive = num(params.drive, 5.0);
        const bass = num(params.bass, 5.0);
        const mid = num(params.mid, 5.0);
        const treble = num(params.treble, 5.5);
        const presence = num(params.presence, 5.0);
        const master = num(params.volume ?? params.master, 6.5);

        preHp.frequency.setTargetAtTime(amp.preHpHz, t, 0.015);
        preMid.frequency.setTargetAtTime(amp.preMidHz, t, 0.015);
        preMid.gain.setTargetAtTime(amp.preMidDb, t, 0.015);

        const driveNorm = Math.pow(drive / 10, 1.45);
        const g1 = 0.65 + driveNorm * amp.gainMult * 1.4;
        const g2 = amp.stages === 1 ? 0.9 : amp.stages === 2 ? 0.9 + driveNorm * 1.6 : 1.15 + driveNorm * 2.5;

        stage1Gain.gain.setTargetAtTime(g1, t, 0.015);
        stage1Shape.curve = makeDriveCurve('tube', 1.4 + driveNorm * (amp.stages * 1.8), amp.asym);

        stage2Gain.gain.setTargetAtTime(g2, t, 0.015);
        stage2Shape.curve = makeDriveCurve(
          amp.stages === 3 ? 'metal' : 'tube',
          1.1 + driveNorm * (amp.stages === 3 ? 2.8 : 1.5),
          -amp.asym * 0.6
        );

        sagComp.curve = makeDriveCurve('tape', 1.0 + amp.sag * 2.2, amp.asym * 0.4);

        bassEq.frequency.setTargetAtTime(amp.toneBassHz, t, 0.015);
        bassEq.gain.setTargetAtTime((bass - 5) * 2.4, t, 0.015);

        midEq.frequency.setTargetAtTime(amp.toneMidHz, t, 0.015);
        midEq.gain.setTargetAtTime((mid - 5) * 2.5, t, 0.015);

        trebleEq.frequency.setTargetAtTime(amp.toneTrebleHz, t, 0.015);
        trebleEq.gain.setTargetAtTime((treble - 5) * 2.4, t, 0.015);

        presEq.frequency.setTargetAtTime(amp.presenceHz, t, 0.015);
        presEq.gain.setTargetAtTime((presence - 5) * 2.0, t, 0.015);

        postLp.frequency.setTargetAtTime(amp.postLpHz, t, 0.015);

        const autoComp = 1 / Math.sqrt(Math.max(1, g1 * g2 * 0.45));
        const masterLin = (master / 10) * 1.15 * autoComp;
        masterGain.gain.setTargetAtTime(masterLin, t, 0.015);

        if (hasBuiltInCab && cabWet && cabDry) {
          const irType = str(params.irType, '2x12Jenson');
          if (irType === 'none') {
            cabWet.gain.setTargetAtTime(0, t, 0.015);
            cabDry.gain.setTargetAtTime(1, t, 0.015);
          } else {
            cabDry.gain.setTargetAtTime(0, t, 0.015);
            if (updateComboCascade) {
              cabWet.gain.setTargetAtTime(0.92, t, 0.015);
              updateComboCascade(irType, 'shureSM57', 'onAxis', 60, 9500);
            } else if (cabConvolver) {
              cabWet.gain.setTargetAtTime(1.15, t, 0.015);
              if (irType !== lastCabKey) {
                lastCabKey = irType;
                cabConvolver.buffer = getCabinetIR(ctx, irType, 'shureSM57', 'onAxis');
              }
            }
          }
        }
      },
    };
  });
}

function buildCabinetNode(ctx: BaseAudioContext, simple: boolean): LiveEffectNode {
  return createBypassWrapper(ctx, (innerIn, innerOut) => {
    const outGain = ctx.createGain();
    outGain.connect(innerOut);

    if (useZeroLatencyCab(ctx)) {
      const updateCascade = buildZeroLatencyCabCascade(ctx, innerIn, outGain);
      return {
        apply(params) {
          const t = ctx.currentTime;
          const cabId = simple ? str(params.irType, '2x12Celestion') : str(params.cabModel, '4x12CelestionVintage30');
          const micId = simple ? 'shureSM57' : str(params.micModel, 'shureSM57');
          const pos = simple ? 'onAxis' : str(params.micPosition, 'onAxis');
          updateCascade(cabId, micId, pos, simple ? 55 : num(params.lowCut, 60), simple ? 9500 : num(params.hiCut, 9500));
          outGain.gain.setTargetAtTime(dbToLin(num(params.level, 0)) * 0.92, t, 0.015);
        },
      };
    }

    const lowCut = ctx.createBiquadFilter();
    lowCut.type = 'highpass';
    const convolver = ctx.createConvolver();
    const hiCut = ctx.createBiquadFilter();
    hiCut.type = 'lowpass';

    innerIn.connect(lowCut);
    lowCut.connect(convolver);
    convolver.connect(hiCut);
    hiCut.connect(outGain);

    let lastKey = '';

    return {
      apply(params) {
        const t = ctx.currentTime;
        const cabId = simple ? str(params.irType, '2x12Celestion') : str(params.cabModel, '4x12CelestionVintage30');
        const micId = simple ? 'shureSM57' : str(params.micModel, 'shureSM57');
        const pos = simple ? 'onAxis' : str(params.micPosition, 'onAxis');
        const key = `${cabId}|${micId}|${pos}`;
        if (key !== lastKey) {
          lastKey = key;
          convolver.buffer = getCabinetIR(ctx, cabId, micId, pos);
        }
        lowCut.frequency.setTargetAtTime(simple ? 55 : num(params.lowCut, 60), t, 0.015);
        hiCut.frequency.setTargetAtTime(simple ? 9500 : num(params.hiCut, 9500), t, 0.015);
        outGain.gain.setTargetAtTime(dbToLin(num(params.level, 0)) * 1.25, t, 0.015);
      },
    };
  });
}

function buildDistortionPedal(ctx: BaseAudioContext, slug: string): LiveEffectNode {
  return createBypassWrapper(ctx, (innerIn, innerOut) => {
    const preHp = ctx.createBiquadFilter();
    preHp.type = 'highpass';
    const prePeak = ctx.createBiquadFilter();
    prePeak.type = 'peaking';
    const inGain = ctx.createGain();
    const shaper = ctx.createWaveShaper();
    shaper.oversample = getEffectiveOversample(ctx);
    const toneLp = ctx.createBiquadFilter();
    toneLp.type = 'lowpass';
    const eqLow = ctx.createBiquadFilter();
    eqLow.type = 'lowshelf';
    eqLow.frequency.value = 110;
    const eqMid = ctx.createBiquadFilter();
    eqMid.type = 'peaking';
    eqMid.Q.value = 1.4;
    const eqHigh = ctx.createBiquadFilter();
    eqHigh.type = 'highshelf';
    eqHigh.frequency.value = 3200;
    const outGain = ctx.createGain();
    const dryGain = ctx.createGain();
    dryGain.gain.value = 0;

    innerIn.connect(dryGain);
    dryGain.connect(innerOut);

    innerIn.connect(preHp);
    preHp.connect(prePeak);
    prePeak.connect(inGain);
    inGain.connect(shaper);
    shaper.connect(toneLp);
    toneLp.connect(eqLow);
    eqLow.connect(eqMid);
    eqMid.connect(eqHigh);
    eqHigh.connect(outGain);
    outGain.connect(innerOut);

    let tapeOsc: OscillatorNode | null = null;
    let tapeDepth: GainNode | null = null;
    let tapeDelay: DelayNode | null = null;
    if (slug === 'tapeSimulator') {
      tapeDelay = ctx.createDelay(0.1);
      tapeDelay.delayTime.value = 0.012;
      tapeOsc = ctx.createOscillator();
      tapeOsc.frequency.value = 1.8;
      tapeDepth = ctx.createGain();
      tapeDepth.gain.value = 0.0005;
      tapeOsc.connect(tapeDepth);
      tapeDepth.connect(tapeDelay.delayTime);
      tapeOsc.start();
      eqHigh.disconnect();
      eqHigh.connect(tapeDelay);
      tapeDelay.connect(outGain);
    }

    return {
      apply(params) {
        const t = ctx.currentTime;
        if (slug === 'tubeScreamer2') {
          preHp.frequency.setTargetAtTime(240, t, 0.015);
          prePeak.frequency.setTargetAtTime(720, t, 0.015);
          prePeak.gain.setTargetAtTime(6.5, t, 0.015);
          const d = num(params.drive, 4.5);
          inGain.gain.setTargetAtTime(1.1 + d * 0.55, t, 0.015);
          shaper.curve = makeDriveCurve('soft', 1.4 + d * 0.7, 0.08);
          toneLp.frequency.setTargetAtTime(1200 + num(params.tone, 6) * 520, t, 0.015);
          outGain.gain.setTargetAtTime((num(params.level, 6.5) / 10) * 1.45, t, 0.015);
        } else if (slug === 'bossBD2') {
          preHp.frequency.setTargetAtTime(110, t, 0.015);
          prePeak.frequency.setTargetAtTime(900, t, 0.015);
          prePeak.gain.setTargetAtTime(2.5, t, 0.015);
          const d = num(params.gain, 5.0);
          inGain.gain.setTargetAtTime(1.0 + d * 0.65, t, 0.015);
          shaper.curve = makeDriveCurve('tube', 1.5 + d * 0.85, 0.22);
          toneLp.frequency.setTargetAtTime(1400 + num(params.tone, 5.5) * 650, t, 0.015);
          outGain.gain.setTargetAtTime((num(params.level, 6) / 10) * 1.2, t, 0.015);
        } else if (slug === 'proCoRat') {
          preHp.frequency.setTargetAtTime(160, t, 0.015);
          prePeak.frequency.setTargetAtTime(1200, t, 0.015);
          prePeak.gain.setTargetAtTime(4.5, t, 0.015);
          const d = num(params.distortion, 6.5);
          inGain.gain.setTargetAtTime(1.2 + d * 0.8, t, 0.015);
          shaper.curve = makeDriveCurve('hard', 1.5 + d * 0.9, 0.1);
          const f = num(params.filter, 4.0);
          toneLp.frequency.setTargetAtTime(Math.max(700, 7800 - f * 680), t, 0.015);
          outGain.gain.setTargetAtTime((num(params.volume, 6) / 10) * 1.1, t, 0.015);
        } else if (slug === 'mxrDistortion') {
          preHp.frequency.setTargetAtTime(130, t, 0.015);
          prePeak.frequency.setTargetAtTime(1000, t, 0.015);
          prePeak.gain.setTargetAtTime(3.0, t, 0.015);
          const d = num(params.distortion, 6.5);
          inGain.gain.setTargetAtTime(1.2 + d * 0.75, t, 0.015);
          shaper.curve = makeDriveCurve('hard', 1.6 + d * 0.7, 0.28);
          toneLp.frequency.setTargetAtTime(4600, t, 0.015);
          outGain.gain.setTargetAtTime((num(params.output, 6) / 10) * 1.1, t, 0.015);
        } else if (slug === 'bossMT2') {
          preHp.frequency.setTargetAtTime(175, t, 0.015);
          prePeak.frequency.setTargetAtTime(1400, t, 0.015);
          prePeak.gain.setTargetAtTime(7.0, t, 0.015);
          const d = num(params.distortion, 7.5);
          inGain.gain.setTargetAtTime(1.5 + d * 1.1, t, 0.015);
          shaper.curve = makeDriveCurve('metal', 2.0 + d * 1.0, 0.2);
          toneLp.frequency.setTargetAtTime(6200, t, 0.015);
          eqLow.gain.setTargetAtTime(num(params.low, 3), t, 0.015);
          eqMid.frequency.setTargetAtTime(num(params.midFreq, 750), t, 0.015);
          eqMid.gain.setTargetAtTime(num(params.mid, -4), t, 0.015);
          eqHigh.gain.setTargetAtTime(num(params.high, 3), t, 0.015);
          outGain.gain.setTargetAtTime((num(params.level, 6) / 10) * 0.9, t, 0.015);
        } else if (slug === 'bigMuffPi') {
          preHp.frequency.setTargetAtTime(70, t, 0.015);
          prePeak.frequency.setTargetAtTime(900, t, 0.015);
          prePeak.gain.setTargetAtTime(-4.5, t, 0.015);
          const s = num(params.sustain, 7.0);
          inGain.gain.setTargetAtTime(1.5 + s * 1.0, t, 0.015);
          shaper.curve = makeDriveCurve('muff', 1.6 + s * 0.9, 0.05);
          const tn = num(params.tone, 5.5);
          eqLow.gain.setTargetAtTime((5 - tn) * 1.8, t, 0.015);
          eqHigh.gain.setTargetAtTime((tn - 5) * 2.1, t, 0.015);
          toneLp.frequency.setTargetAtTime(4800, t, 0.015);
          outGain.gain.setTargetAtTime((num(params.volume, 6) / 10) * 0.85, t, 0.015);
        } else if (slug === 'fuzzFace') {
          preHp.frequency.setTargetAtTime(65, t, 0.015);
          prePeak.frequency.setTargetAtTime(500, t, 0.015);
          prePeak.gain.setTargetAtTime(2.5, t, 0.015);
          const f = num(params.fuzz, 7.5);
          inGain.gain.setTargetAtTime(1.4 + f * 0.95, t, 0.015);
          shaper.curve = makeDriveCurve('fuzz', 1.4 + f * 0.8, 0.35);
          toneLp.frequency.setTargetAtTime(3800, t, 0.015);
          outGain.gain.setTargetAtTime((num(params.volume, 6) / 10) * 0.9, t, 0.015);
        } else if (slug === 'bitBandit') {
          const bits = num(params.bits, 6);
          const crush = num(params.downsample, 6);
          const mix = num(params.mix, 65) / 100;
          preHp.frequency.setTargetAtTime(40, t, 0.015);
          prePeak.gain.setTargetAtTime(0, t, 0.015);
          inGain.gain.setTargetAtTime(1.0, t, 0.015);
          shaper.curve = makeDriveCurve('bit', bits, 0);
          toneLp.frequency.setTargetAtTime(Math.max(800, 16000 / Math.max(1, crush * 0.7)), t, 0.015);
          dryGain.gain.setTargetAtTime(1 - mix, t, 0.015);
          outGain.gain.setTargetAtTime(mix, t, 0.015);
        } else if (slug === 'tapeSimulator') {
          const d = num(params.drive, 4.5);
          const wow = num(params.wow, 2.5);
          const tone = num(params.tone, 6.0);
          const mix = num(params.mix, 80) / 100;
          preHp.frequency.setTargetAtTime(45, t, 0.015);
          prePeak.frequency.setTargetAtTime(180, t, 0.015);
          prePeak.gain.setTargetAtTime(2.2, t, 0.015);
          inGain.gain.setTargetAtTime(1.0 + d * 0.25, t, 0.015);
          shaper.curve = makeDriveCurve('tape', 1 + d * 0.7, 0.05);
          toneLp.frequency.setTargetAtTime(2400 + tone * 750, t, 0.015);
          if (tapeDepth) tapeDepth.gain.setTargetAtTime((wow / 10) * 0.0028, t, 0.02);
          dryGain.gain.setTargetAtTime(1 - mix, t, 0.015);
          outGain.gain.setTargetAtTime(mix, t, 0.015);
        } else {
          preHp.frequency.setTargetAtTime(140, t, 0.015);
          prePeak.frequency.setTargetAtTime(850, t, 0.015);
          prePeak.gain.setTargetAtTime(3.5, t, 0.015);
          const d = num(params.drive, 5.0);
          inGain.gain.setTargetAtTime(1.0 + d * 0.6, t, 0.015);
          shaper.curve = makeDriveCurve('soft', 1.2 + d * 0.75, 0.18);
          toneLp.frequency.setTargetAtTime(1500 + num(params.tone, 5.5) * 650, t, 0.015);
          outGain.gain.setTargetAtTime((num(params.level, 6.5) / 10) * 1.2, t, 0.015);
        }
      },
      cleanup() {
        try { tapeOsc?.stop(); } catch { /* noop */ }
      },
    };
  });
}

function buildAcousticSim(ctx: BaseAudioContext): LiveEffectNode {
  return createBypassWrapper(ctx, (innerIn, innerOut) => {
    const fBody = ctx.createBiquadFilter();
    fBody.type = 'peaking';
    fBody.Q.value = 2.4;
    const fHollow = ctx.createBiquadFilter();
    fHollow.type = 'peaking';
    fHollow.Q.value = 1.6;
    const fTop = ctx.createBiquadFilter();
    fTop.type = 'highshelf';
    fTop.frequency.value = 3400;
    const fAir = ctx.createBiquadFilter();
    fAir.type = 'peaking';
    fAir.frequency.value = 6800;
    fAir.Q.value = 1.2;
    const outGain = ctx.createGain();

    innerIn.connect(fBody);
    fBody.connect(fHollow);
    fHollow.connect(fTop);
    fTop.connect(fAir);
    fAir.connect(outGain);
    outGain.connect(innerOut);

    return {
      apply(params) {
        const t = ctx.currentTime;
        const mode = str(params.mode, 'standard');
        const body = num(params.body, 6);
        const top = num(params.top, 5.5);
        const level = num(params.level, 6.5);

        const bodyHz = mode === 'jumbo' ? 118 : mode === 'warm' ? 145 : mode === 'bright' ? 185 : 132;
        const hollowHz = mode === 'jumbo' ? 420 : mode === 'bright' ? 680 : 520;
        fBody.frequency.setTargetAtTime(bodyHz, t, 0.015);
        fBody.gain.setTargetAtTime(body * 1.05, t, 0.015);
        fHollow.frequency.setTargetAtTime(hollowHz, t, 0.015);
        fHollow.gain.setTargetAtTime(-4.5 - (body / 10) * 3.5, t, 0.015);
        fTop.gain.setTargetAtTime((top - 3) * 1.4, t, 0.015);
        fAir.gain.setTargetAtTime(mode === 'bright' ? 5.5 : 2.5, t, 0.015);
        outGain.gain.setTargetAtTime((level / 10) * 1.25, t, 0.015);
      },
    };
  });
}

function buildNoiseGate(ctx: BaseAudioContext): LiveEffectNode {
  return createBypassWrapper(ctx, (innerIn, innerOut) => {
    const gateGain = ctx.createGain();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    const buf = new Float32Array(analyser.fftSize);

    innerIn.connect(analyser);
    innerIn.connect(gateGain);
    gateGain.connect(innerOut);

    let thresholdDb = -48;
    let attackSec = 0.005;
    let releaseSec = 0.12;
    let rangeLin = dbToLin(-60);
    let isOpen = true;

    const isLive = typeof AudioContext !== 'undefined' && ctx instanceof AudioContext;
    let timer: ReturnType<typeof setInterval> | null = null;

    if (isLive) {
      timer = setInterval(() => {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        const db = rms > 1e-6 ? 20 * Math.log10(rms) : -120;
        const hyst = isOpen ? thresholdDb - 4 : thresholdDb;
        const shouldOpen = db >= hyst;
        if (shouldOpen !== isOpen) {
          isOpen = shouldOpen;
          gateGain.gain.setTargetAtTime(
            isOpen ? 1 : rangeLin,
            ctx.currentTime,
            isOpen ? attackSec : releaseSec
          );
        }
      }, 24);
    }

    return {
      apply(params) {
        thresholdDb = num(params.threshold, -48);
        attackSec = Math.max(0.001, num(params.attack, 5) / 1000);
        releaseSec = Math.max(0.015, num(params.release, 120) / 1000);
        rangeLin = dbToLin(num(params.range, -60));
      },
      cleanup() {
        if (timer) clearInterval(timer);
      },
    };
  });
}

function buildDynamicsPedal(ctx: BaseAudioContext, slug: string): LiveEffectNode {
  if (slug === 'expGate') return buildNoiseGate(ctx);

  return createBypassWrapper(ctx, (innerIn, innerOut) => {
    const inGain = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    const toneBoost = ctx.createBiquadFilter();
    toneBoost.type = 'highshelf';
    toneBoost.frequency.value = 3500;
    const outGain = ctx.createGain();

    innerIn.connect(inGain);
    inGain.connect(comp);
    comp.connect(toneBoost);
    toneBoost.connect(outGain);
    outGain.connect(innerOut);

    return {
      apply(params) {
        const t = ctx.currentTime;
        if (slug === 'rossCompr') {
          const sus = num(params.sustain, 5.5);
          const lvl = num(params.level, 6.0);
          comp.threshold.setTargetAtTime(-12 - sus * 3.0, t, 0.015);
          comp.ratio.setTargetAtTime(3.0 + sus * 0.7, t, 0.015);
          comp.knee.setTargetAtTime(16, t, 0.015);
          comp.attack.setTargetAtTime(0.006, t, 0.015);
          comp.release.setTargetAtTime(0.24, t, 0.015);
          outGain.gain.setTargetAtTime((lvl / 10) * (1.2 + sus * 0.12), t, 0.015);
        } else if (slug === 'compr1176') {
          const inp = num(params.input, 5.5);
          const outp = num(params.output, 5.5);
          const ratio = Number(str(params.ratio, '4')) || 4;
          inGain.gain.setTargetAtTime(0.7 + inp * 0.25, t, 0.015);
          comp.threshold.setTargetAtTime(-24, t, 0.015);
          comp.ratio.setTargetAtTime(ratio, t, 0.015);
          comp.knee.setTargetAtTime(6, t, 0.015);
          comp.attack.setTargetAtTime(Math.max(0.0005, num(params.attack, 3) / 1000), t, 0.015);
          comp.release.setTargetAtTime(Math.max(0.04, num(params.release, 200) / 1000), t, 0.015);
          outGain.gain.setTargetAtTime((outp / 10) * 1.9, t, 0.015);
        } else if (slug === 'la2aCompr') {
          const pr = num(params.peakReduction, 5.0);
          const g = num(params.gain, 5.5);
          const isLimit = str(params.mode, 'compress') === 'limit';
          comp.threshold.setTargetAtTime(-10 - pr * 3.2, t, 0.015);
          comp.ratio.setTargetAtTime(isLimit ? 14 : 3.5, t, 0.015);
          comp.knee.setTargetAtTime(24, t, 0.015);
          comp.attack.setTargetAtTime(0.012, t, 0.015);
          comp.release.setTargetAtTime(0.45, t, 0.015);
          outGain.gain.setTargetAtTime((g / 10) * (1.2 + pr * 0.14), t, 0.015);
        } else if (slug === 'cleanLimiter') {
          inGain.gain.setTargetAtTime(dbToLin(num(params.boost, 3)), t, 0.015);
          comp.threshold.setTargetAtTime(num(params.ceiling, -1), t, 0.015);
          comp.ratio.setTargetAtTime(20, t, 0.015);
          comp.knee.setTargetAtTime(0, t, 0.015);
          comp.attack.setTargetAtTime(0.001, t, 0.015);
          comp.release.setTargetAtTime(0.08, t, 0.015);
          outGain.gain.setTargetAtTime(1.0, t, 0.015);
        } else {
          const att = num(params.attack, 2.0);
          const sus = num(params.sustain, 0);
          comp.threshold.setTargetAtTime(-24, t, 0.015);
          comp.ratio.setTargetAtTime(att > 0 ? 4 : 8, t, 0.015);
          comp.attack.setTargetAtTime(att >= 0 ? 0.025 + att * 0.004 : 0.001, t, 0.015);
          comp.release.setTargetAtTime(sus >= 0 ? 0.06 : 0.35, t, 0.015);
          toneBoost.gain.setTargetAtTime(att * 0.45, t, 0.015);
          outGain.gain.setTargetAtTime(dbToLin(num(params.output, 0) + sus * 0.35), t, 0.015);
        }
      },
    };
  });
}

function buildEqFilterPedal(ctx: BaseAudioContext, slug: string): LiveEffectNode {
  return createBypassWrapper(ctx, (innerIn, innerOut) => {
    if (slug === 'bossGE7') {
      const freqs = [100, 200, 400, 800, 1600, 3200, 6400];
      const keys = ['b100', 'b200', 'b400', 'b800', 'b1600', 'b3200', 'b6400'];
      const filters = freqs.map((f) => {
        const b = ctx.createBiquadFilter();
        b.type = 'peaking';
        b.frequency.value = f;
        b.Q.value = 1.6;
        return b;
      });
      const outGain = ctx.createGain();
      let cur: AudioNode = innerIn;
      for (const b of filters) {
        cur.connect(b);
        cur = b;
      }
      cur.connect(outGain);
      outGain.connect(innerOut);
      return {
        apply(params) {
          const t = ctx.currentTime;
          keys.forEach((k, idx) => filters[idx].gain.setTargetAtTime(num(params[k], 0), t, 0.015));
          outGain.gain.setTargetAtTime(dbToLin(num(params.level, 0)), t, 0.015);
        },
      };
    }

    if (slug === 'threeBandEq2') {
      const lo = ctx.createBiquadFilter(); lo.type = 'lowshelf'; lo.frequency.value = 140;
      const mid = ctx.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 850; mid.Q.value = 1.1;
      const hi = ctx.createBiquadFilter(); hi.type = 'highshelf'; hi.frequency.value = 3200;
      innerIn.connect(lo); lo.connect(mid); mid.connect(hi); hi.connect(innerOut);
      return {
        apply(params) {
          const t = ctx.currentTime;
          lo.gain.setTargetAtTime(num(params.low, 0), t, 0.015);
          mid.gain.setTargetAtTime(num(params.mid, 0), t, 0.015);
          hi.gain.setTargetAtTime(num(params.high, 0), t, 0.015);
        },
      };
    }

    if (slug === 'visualEq') {
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass';
      const lo = ctx.createBiquadFilter(); lo.type = 'lowshelf'; lo.frequency.value = 130;
      const mid = ctx.createBiquadFilter(); mid.type = 'peaking';
      const hi = ctx.createBiquadFilter(); hi.type = 'highshelf'; hi.frequency.value = 3600;
      innerIn.connect(hp); hp.connect(lo); lo.connect(mid); mid.connect(hi); hi.connect(innerOut);
      return {
        apply(params) {
          const t = ctx.currentTime;
          hp.frequency.setTargetAtTime(num(params.hpFreq, 65), t, 0.015);
          lo.gain.setTargetAtTime(num(params.lowGain, 0), t, 0.015);
          mid.frequency.setTargetAtTime(num(params.midFreq, 1000), t, 0.015);
          mid.gain.setTargetAtTime(num(params.midGain, 0), t, 0.015);
          mid.Q.setTargetAtTime(num(params.midQ, 1.4), t, 0.015);
          hi.gain.setTargetAtTime(num(params.highGain, 0), t, 0.015);
        },
      };
    }

    if (slug === 'autoWah') {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 800;
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.connect(lfoGain);
      lfoGain.connect(bp.frequency);
      lfo.start();

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      const buf = new Float32Array(analyser.fftSize);
      const wetGain = ctx.createGain();
      const dryGain = ctx.createGain();
      dryGain.gain.value = 0.28;
      wetGain.gain.value = 1.45;

      innerIn.connect(analyser);
      innerIn.connect(dryGain);
      dryGain.connect(innerOut);
      innerIn.connect(bp);
      bp.connect(wetGain);
      wetGain.connect(innerOut);

      let sens = 6.0;
      let range = 6.5;
      const isLive = typeof AudioContext !== 'undefined' && ctx instanceof AudioContext;
      let timer: ReturnType<typeof setInterval> | null = null;
      if (isLive) {
        timer = setInterval(() => {
          analyser.getFloatTimeDomainData(buf);
          let peak = 0;
          for (let i = 0; i < buf.length; i++) {
            const a = Math.abs(buf[i]);
            if (a > peak) peak = a;
          }
          const env = Math.min(1, peak * (1.2 + sens * 0.6));
          const targetHz = 360 + env * (450 + range * 260);
          bp.frequency.setTargetAtTime(targetHz, ctx.currentTime, 0.025);
        }, 28);
      }

      return {
        apply(params) {
          const t = ctx.currentTime;
          sens = num(params.sensitivity, 6.0);
          range = num(params.range, 6.5);
          const rate = num(params.rate, 1.6);
          lfo.frequency.setTargetAtTime(Math.max(0.05, rate), t, 0.02);
          lfoGain.gain.setTargetAtTime(rate > 0.05 ? range * 75 : 0, t, 0.02);
          bp.Q.setTargetAtTime(num(params.resonance, 6.5), t, 0.015);
        },
        cleanup() {
          if (timer) clearInterval(timer);
          try { lfo.stop(); } catch { /* noop */ }
        },
      };
    }

    const f = ctx.createBiquadFilter();
    innerIn.connect(f);
    f.connect(innerOut);
    return {
      apply(params) {
        const t = ctx.currentTime;
        const m = str(params.mode, 'lowpass');
        f.type = m === 'highpass' ? 'highpass' : m === 'bandpass' ? 'bandpass' : 'lowpass';
        f.frequency.setTargetAtTime(num(params.cutoff, 2400), t, 0.015);
        f.Q.setTargetAtTime(num(params.resonance, 2.0), t, 0.015);
      },
    };
  });
}

function buildModulationPedal(ctx: BaseAudioContext, slug: string): LiveEffectNode {
  return createBypassWrapper(ctx, (innerIn, innerOut) => {
    if (slug === 'tremolo') {
      const amp = ctx.createGain();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.connect(lfoGain);
      lfoGain.connect(amp.gain);
      lfo.start();
      innerIn.connect(amp);
      amp.connect(innerOut);
      return {
        apply(params) {
          const t = ctx.currentTime;
          const depth = num(params.depth, 60) / 100;
          const w = str(params.wave, 'sine');
          lfo.type = w === 'square' ? 'square' : w === 'triangle' ? 'triangle' : 'sine';
          lfo.frequency.setTargetAtTime(num(params.rate, 5.0), t, 0.015);
          amp.gain.setTargetAtTime(1 - depth * 0.48, t, 0.015);
          lfoGain.gain.setTargetAtTime(depth * 0.48, t, 0.015);
        },
        cleanup() { try { lfo.stop(); } catch { /* noop */ } },
      };
    }

    if (slug === 'autoPan') {
      const panner = ctx.createStereoPanner();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.connect(lfoGain);
      lfoGain.connect(panner.pan);
      lfo.start();
      innerIn.connect(panner);
      panner.connect(innerOut);
      return {
        apply(params) {
          const t = ctx.currentTime;
          lfo.frequency.setTargetAtTime(num(params.rate, 1.5), t, 0.015);
          lfoGain.gain.setTargetAtTime(num(params.depth, 75) / 100, t, 0.015);
        },
        cleanup() { try { lfo.stop(); } catch { /* noop */ } },
      };
    }

    if (slug === 'mxrPhase90' || slug === 'ehSmallStone' || slug === 'mxrUnivibe') {
      const stageCount = slug === 'ehSmallStone' ? 6 : 4;
      const stages = Array.from({ length: stageCount }, () => {
        const ap = ctx.createBiquadFilter();
        ap.type = 'allpass';
        ap.frequency.value = 900;
        ap.Q.value = 0.8;
        return ap;
      });
      const fb = ctx.createGain();
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.connect(lfoGain);
      for (const st of stages) lfoGain.connect(st.frequency);
      lfo.start();

      innerIn.connect(dry);
      dry.connect(innerOut);
      innerIn.connect(stages[0]);
      for (let i = 0; i < stages.length - 1; i++) stages[i].connect(stages[i + 1]);
      stages[stages.length - 1].connect(wet);
      wet.connect(innerOut);
      stages[stages.length - 1].connect(fb);
      fb.connect(stages[0]);

      return {
        apply(params) {
          const t = ctx.currentTime;
          if (slug === 'mxrPhase90') {
            const isBlock = str(params.scriptMode, 'block') === 'block';
            lfo.frequency.setTargetAtTime(num(params.speed, 1.4), t, 0.015);
            lfoGain.gain.setTargetAtTime(680, t, 0.015);
            fb.gain.setTargetAtTime(isBlock ? 0.55 : 0.25, t, 0.015);
            dry.gain.setTargetAtTime(0.6, t, 0.015);
            wet.gain.setTargetAtTime(0.6, t, 0.015);
          } else if (slug === 'ehSmallStone') {
            const up = str(params.color, 'up') === 'up';
            lfo.frequency.setTargetAtTime(num(params.rate, 0.8), t, 0.015);
            lfoGain.gain.setTargetAtTime(up ? 820 : 520, t, 0.015);
            fb.gain.setTargetAtTime(up ? 0.72 : 0.22, t, 0.015);
            dry.gain.setTargetAtTime(0.55, t, 0.015);
            wet.gain.setTargetAtTime(0.65, t, 0.015);
          } else {
            const isVib = str(params.mode, 'chorus') === 'vibrato';
            lfo.frequency.setTargetAtTime(num(params.speed, 2.2), t, 0.015);
            lfoGain.gain.setTargetAtTime(num(params.intensity, 6.5) * 95, t, 0.015);
            fb.gain.setTargetAtTime(0.32, t, 0.015);
            dry.gain.setTargetAtTime(isVib ? 0 : 0.55, t, 0.015);
            wet.gain.setTargetAtTime(isVib ? 1.0 : 0.65, t, 0.015);
          }
        },
        cleanup() { try { lfo.stop(); } catch { /* noop */ } },
      };
    }

    const delayL = ctx.createDelay(0.1);
    const delayR = ctx.createDelay(0.1);
    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 60;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9500;
    const dry = ctx.createGain();
    const wet = ctx.createGain();
    const panL = ctx.createStereoPanner(); panL.pan.value = -0.8;
    const panR = ctx.createStereoPanner(); panR.pan.value = 0.8;

    const lfoL = ctx.createOscillator();
    const lfoR = ctx.createOscillator();
    const depthL = ctx.createGain();
    const depthR = ctx.createGain();
    lfoL.connect(depthL); depthL.connect(delayL.delayTime);
    lfoR.connect(depthR); depthR.connect(delayR.delayTime);
    lfoL.start();
    lfoR.start();

    innerIn.connect(dry); dry.connect(innerOut);
    innerIn.connect(hp); hp.connect(lp);
    lp.connect(delayL); lp.connect(delayR);
    delayL.connect(fbL); fbL.connect(delayL);
    delayR.connect(fbR); fbR.connect(delayR);
    delayL.connect(panL); panL.connect(wet);
    delayR.connect(panR); panR.connect(wet);
    wet.connect(innerOut);

    return {
      apply(params) {
        const t = ctx.currentTime;
        if (slug === 'bossCE5') {
          const rate = num(params.rate, 1.2);
          const depth = num(params.depth, 5.5) / 10;
          const mix = num(params.mix, 48) / 100;
          delayL.delayTime.setTargetAtTime(0.018, t, 0.02);
          delayR.delayTime.setTargetAtTime(0.023, t, 0.02);
          lfoL.frequency.setTargetAtTime(rate, t, 0.02);
          lfoR.frequency.setTargetAtTime(rate * 1.13, t, 0.02);
          depthL.gain.setTargetAtTime(depth * 0.0045, t, 0.02);
          depthR.gain.setTargetAtTime(-depth * 0.0045, t, 0.02);
          hp.frequency.setTargetAtTime(num(params.lowFilter, 100), t, 0.015);
          lp.frequency.setTargetAtTime(num(params.highFilter, 7500), t, 0.015);
          fbL.gain.setTargetAtTime(0.05, t, 0.015);
          fbR.gain.setTargetAtTime(0.05, t, 0.015);
          dry.gain.setTargetAtTime(1 - mix * 0.45, t, 0.015);
          wet.gain.setTargetAtTime(mix * 0.9, t, 0.015);
        } else if (slug === 'dimensionD') {
          const mode = Number(str(params.mode, '2')) || 2;
          const mix = num(params.mix, 55) / 100;
          delayL.delayTime.setTargetAtTime(0.014, t, 0.02);
          delayR.delayTime.setTargetAtTime(0.019, t, 0.02);
          lfoL.frequency.setTargetAtTime(0.35 + mode * 0.14, t, 0.02);
          lfoR.frequency.setTargetAtTime(0.38 + mode * 0.16, t, 0.02);
          depthL.gain.setTargetAtTime(0.001 + mode * 0.0009, t, 0.02);
          depthR.gain.setTargetAtTime(-(0.001 + mode * 0.0009), t, 0.02);
          fbL.gain.setTargetAtTime(0.0, t, 0.015);
          fbR.gain.setTargetAtTime(0.0, t, 0.015);
          dry.gain.setTargetAtTime(1 - mix * 0.35, t, 0.015);
          wet.gain.setTargetAtTime(mix * 0.85, t, 0.015);
        } else if (slug === 'bossVB2') {
          const rate = num(params.rate, 4.5);
          const depth = num(params.depth, 4.5) / 10;
          const mix = num(params.mix, 100) / 100;
          delayL.delayTime.setTargetAtTime(0.012, t, 0.02);
          delayR.delayTime.setTargetAtTime(0.012, t, 0.02);
          lfoL.frequency.setTargetAtTime(rate, t, 0.02);
          lfoR.frequency.setTargetAtTime(rate, t, 0.02);
          depthL.gain.setTargetAtTime(depth * 0.0038, t, 0.02);
          depthR.gain.setTargetAtTime(depth * 0.0038, t, 0.02);
          fbL.gain.setTargetAtTime(0, t, 0.015);
          fbR.gain.setTargetAtTime(0, t, 0.015);
          dry.gain.setTargetAtTime(1 - mix, t, 0.015);
          wet.gain.setTargetAtTime(mix, t, 0.015);
        } else {
          const rate = num(params.rate, 0.4);
          const depth = num(params.depth, 6.0) / 10;
          const fb = num(params.feedback, 55) / 100;
          const mix = num(params.mix, 50) / 100;
          delayL.delayTime.setTargetAtTime(0.0045, t, 0.02);
          delayR.delayTime.setTargetAtTime(0.0052, t, 0.02);
          lfoL.frequency.setTargetAtTime(rate, t, 0.02);
          lfoR.frequency.setTargetAtTime(rate * 1.05, t, 0.02);
          depthL.gain.setTargetAtTime(depth * 0.0032, t, 0.02);
          depthR.gain.setTargetAtTime(-depth * 0.0032, t, 0.02);
          fbL.gain.setTargetAtTime(fb, t, 0.015);
          fbR.gain.setTargetAtTime(fb, t, 0.015);
          dry.gain.setTargetAtTime(1 - mix * 0.5, t, 0.015);
          wet.gain.setTargetAtTime(mix * 0.9, t, 0.015);
        }
      },
      cleanup() {
        try { lfoL.stop(); lfoR.stop(); } catch { /* noop */ }
      },
    };
  });
}

function buildDelayPedal(ctx: BaseAudioContext, slug: string): LiveEffectNode {
  return createBypassWrapper(ctx, (innerIn, innerOut) => {
    const dry = ctx.createGain();
    const wet = ctx.createGain();
    const delayL = ctx.createDelay(2.5);
    const delayR = ctx.createDelay(2.5);
    const fbL = ctx.createGain();
    const fbR = ctx.createGain();
    const toneL = ctx.createBiquadFilter(); toneL.type = 'lowpass';
    const toneR = ctx.createBiquadFilter(); toneR.type = 'lowpass';
    const panL = ctx.createStereoPanner(); panL.pan.value = slug === 'pingpongDelay' ? -0.85 : -0.25;
    const panR = ctx.createStereoPanner(); panR.pan.value = slug === 'pingpongDelay' ? 0.85 : 0.25;

    innerIn.connect(dry);
    dry.connect(innerOut);

    if (slug === 'pingpongDelay') {
      innerIn.connect(delayL);
      delayL.connect(toneL);
      toneL.connect(panL);
      panL.connect(wet);
      toneL.connect(fbL);
      fbL.connect(delayR);
      delayR.connect(toneR);
      toneR.connect(panR);
      panR.connect(wet);
      toneR.connect(fbR);
      fbR.connect(delayL);
    } else {
      innerIn.connect(delayL);
      innerIn.connect(delayR);
      delayL.connect(toneL);
      toneL.connect(fbL); fbL.connect(delayL);
      toneL.connect(panL); panL.connect(wet);
      delayR.connect(toneR);
      toneR.connect(fbR); fbR.connect(delayR);
      toneR.connect(panR); panR.connect(wet);
    }
    wet.connect(innerOut);

    return {
      apply(params, bpm) {
        const t = ctx.currentTime;
        let delaySec = num(params.time, 360) / 1000;
        if (slug === 'beatSyncDelay') {
          const subdiv = Number(str(params.subdiv, '0.75')) || 0.75;
          delaySec = (60 / Math.max(40, bpm)) * subdiv;
        }
        delaySec = Math.max(0.02, Math.min(2.4, delaySec));
        const fb = Math.min(0.92, num(params.feedback, 38) / 100);
        const mix = num(params.mix, 32) / 100;
        const toneHz = num(params.tone, 4500);

        delayL.delayTime.setTargetAtTime(delaySec, t, 0.03);
        delayR.delayTime.setTargetAtTime(
          slug === 'reverser' ? Math.min(2.4, delaySec * 1.33) : delaySec,
          t,
          0.03
        );
        fbL.gain.setTargetAtTime(fb, t, 0.02);
        fbR.gain.setTargetAtTime(fb, t, 0.02);
        toneL.frequency.setTargetAtTime(toneHz, t, 0.02);
        toneR.frequency.setTargetAtTime(toneHz, t, 0.02);
        dry.gain.setTargetAtTime(1 - mix * 0.45, t, 0.015);
        wet.gain.setTargetAtTime(mix * 1.05, t, 0.015);
      },
    };
  });
}

function buildReverbPedal(ctx: BaseAudioContext, slug: string): LiveEffectNode {
  return createBypassWrapper(ctx, (innerIn, innerOut) => {
    const dry = ctx.createGain();
    const wet = ctx.createGain();
    const preDelay = ctx.createDelay(0.25);
    const convolver = ctx.createConvolver();
    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';

    const shimShape = slug === 'shimmerReverb' ? ctx.createWaveShaper() : null;
    const shimHp = slug === 'shimmerReverb' ? ctx.createBiquadFilter() : null;
    const shimGain = slug === 'shimmerReverb' ? ctx.createGain() : null;

    innerIn.connect(dry);
    dry.connect(innerOut);

    innerIn.connect(preDelay);
    preDelay.connect(convolver);
    convolver.connect(damp);
    damp.connect(wet);
    wet.connect(innerOut);

    if (shimShape && shimHp && shimGain) {
      shimShape.curve = makeDriveCurve('octUp', 1, 0);
      shimHp.type = 'highpass';
      shimHp.frequency.value = 1100;
      preDelay.connect(shimShape);
      shimShape.connect(shimHp);
      shimHp.connect(shimGain);
      shimGain.connect(convolver);
    }

    let lastIrKey = '';

    return {
      apply(params) {
        const t = ctx.currentTime;
        const mix = num(params.mix, 32) / 100;
        let type: 'spring' | 'room' | 'chamber' | 'plate' | 'hall' | 'cathedral' | 'shimmer' = 'hall';
        let decay = 2.0;
        let tone = 5000;
        let preMs = 12;

        if (slug === 'springReverb2') {
          type = 'spring';
          decay = num(params.dwell, 1.8);
          tone = num(params.tone, 4200);
          preMs = 6;
        } else if (slug === 'shimmerReverb') {
          type = 'shimmer';
          decay = num(params.decay, 4.2);
          tone = num(params.tone, 6500);
          preMs = 28;
          if (shimGain) shimGain.gain.setTargetAtTime((num(params.shimmer, 55) / 100) * 0.45, t, 0.02);
        } else if (slug === 'univerb') {
          type = 'plate';
          decay = num(params.size, 2.0);
          tone = num(params.tone, 5200);
          preMs = 10;
        } else {
          const sp = str(params.space, 'hall');
          type = (sp === 'room' || sp === 'chamber' || sp === 'plate' || sp === 'cathedral') ? sp : 'hall';
          decay = num(params.decay, 2.2);
          tone = num(params.damping, 5500);
          preMs = num(params.predelay, 18);
        }

        const key = `${type}|${Math.round(decay * 5)}|${Math.round(tone / 300)}`;
        if (key !== lastIrKey) {
          lastIrKey = key;
          convolver.buffer = getReverbIR(ctx, type, decay, tone);
        }

        preDelay.delayTime.setTargetAtTime(preMs / 1000, t, 0.02);
        damp.frequency.setTargetAtTime(tone, t, 0.02);
        dry.gain.setTargetAtTime(1 - mix * 0.5, t, 0.015);
        wet.gain.setTargetAtTime(mix * 1.15, t, 0.015);
      },
    };
  });
}

function buildPitchUtilityPedal(ctx: BaseAudioContext, slug: string): LiveEffectNode {
  return createBypassWrapper(ctx, (innerIn, innerOut) => {
    if (slug === 'octaver') {
      const directGain = ctx.createGain();
      const subLp = ctx.createBiquadFilter(); subLp.type = 'lowpass'; subLp.frequency.value = 340;
      const subShape = ctx.createWaveShaper(); subShape.curve = makeDriveCurve('subOct', 2, 0);
      const subGain = ctx.createGain();

      const octHp = ctx.createBiquadFilter(); octHp.type = 'highpass'; octHp.frequency.value = 280;
      const octShape = ctx.createWaveShaper(); octShape.curve = makeDriveCurve('octUp', 1, 0);
      const octTone = ctx.createBiquadFilter(); octTone.type = 'lowpass';
      const octGain = ctx.createGain();

      innerIn.connect(directGain); directGain.connect(innerOut);
      innerIn.connect(subLp); subLp.connect(subShape); subShape.connect(subGain); subGain.connect(innerOut);
      innerIn.connect(octHp); octHp.connect(octShape); octShape.connect(octTone); octTone.connect(octGain); octGain.connect(innerOut);

      return {
        apply(params) {
          const t = ctx.currentTime;
          directGain.gain.setTargetAtTime(num(params.direct, 85) / 100, t, 0.015);
          subGain.gain.setTargetAtTime((num(params.sub1, 55) / 100) * 1.4, t, 0.015);
          octGain.gain.setTargetAtTime((num(params.octUp, 25) / 100) * 0.8, t, 0.015);
          octTone.frequency.setTargetAtTime(num(params.tone, 3200), t, 0.015);
        },
      };
    }

    if (slug === 'stereoSpreader') {
      const panL = ctx.createStereoPanner(); panL.pan.value = -1;
      const panR = ctx.createStereoPanner(); panR.pan.value = 1;
      const delayR = ctx.createDelay(0.1);
      const dry = ctx.createGain();
      const wet = ctx.createGain();

      innerIn.connect(dry); dry.connect(innerOut);
      innerIn.connect(panL); panL.connect(wet);
      innerIn.connect(delayR); delayR.connect(panR); panR.connect(wet);
      wet.connect(innerOut);

      return {
        apply(params) {
          const t = ctx.currentTime;
          const w = num(params.width, 70) / 100;
          delayR.delayTime.setTargetAtTime(num(params.delayMs, 16) / 1000, t, 0.02);
          dry.gain.setTargetAtTime(1 - w * 0.65, t, 0.015);
          wet.gain.setTargetAtTime(w * 0.85, t, 0.015);
        },
      };
    }

    const g = ctx.createGain();
    innerIn.connect(g);
    g.connect(innerOut);
    return {
      apply(params) {
        const t = ctx.currentTime;
        const sign = str(params.phaseInvert, 'normal') === 'invert' ? -1 : 1;
        g.gain.setTargetAtTime(dbToLin(num(params.gainDb, 6)) * sign, t, 0.015);
      },
    };
  });
}

export function createLiveEffectNode(
  ctx: BaseAudioContext,
  inst: ChainEffectInstance,
  bpm: number
): LiveEffectNode {
  let node: LiveEffectNode;
  switch (inst.slug) {
    case 'proAmpHead':
      node = buildAmpNode(ctx, false);
      break;
    case 'comboGuitarAmp':
      node = buildAmpNode(ctx, true);
      break;
    case 'acSimulator':
      node = buildAcousticSim(ctx);
      break;
    case 'guitarCab':
      node = buildCabinetNode(ctx, false);
      break;
    case 'cabinetSimple':
      node = buildCabinetNode(ctx, true);
      break;
    case 'tubeScreamer2':
    case 'bossBD2':
    case 'proCoRat':
    case 'mxrDistortion':
    case 'bossMT2':
    case 'bigMuffPi':
    case 'fuzzFace':
    case 'overdrive':
    case 'bitBandit':
    case 'tapeSimulator':
      node = buildDistortionPedal(ctx, inst.slug);
      break;
    case 'expGate':
    case 'rossCompr':
    case 'compr1176':
    case 'la2aCompr':
    case 'cleanLimiter':
    case 'shaper':
      node = buildDynamicsPedal(ctx, inst.slug);
      break;
    case 'bossGE7':
    case 'threeBandEq2':
    case 'visualEq':
    case 'autoWah':
    case 'filter':
      node = buildEqFilterPedal(ctx, inst.slug);
      break;
    case 'bossCE5':
    case 'dimensionD':
    case 'mxrPhase90':
    case 'ehSmallStone':
    case 'bossVB2':
    case 'mxrUnivibe':
    case 'flanger':
    case 'tremolo':
    case 'autoPan':
      node = buildModulationPedal(ctx, inst.slug);
      break;
    case 'ddelay':
    case 'pingpongDelay':
    case 'beatSyncDelay':
    case 'reverser':
      node = buildDelayPedal(ctx, inst.slug);
      break;
    case 'springReverb2':
    case 'shimmerReverb':
    case 'reverbHybrid':
    case 'univerb':
      node = buildReverbPedal(ctx, inst.slug);
      break;
    default:
      node = buildPitchUtilityPedal(ctx, inst.slug);
      break;
  }
  node.update(inst.params, bpm, inst.bypass);
  return node;
}
