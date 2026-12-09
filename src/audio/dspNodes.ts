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
  if (currentQuality === 'hq') return '4x';
  return '2x';
}

function useZeroLatencyCab(ctx: BaseAudioContext): boolean {
  if (typeof OfflineAudioContext !== 'undefined' && ctx instanceof OfflineAudioContext) return false;
  return currentQuality === 'ultra-low';
}

export function makeZeroLatencyLimiterCurve(): Float32Array<ArrayBuffer> {
  const key = 'ear_safe_limiter_v3';
  const cached = curveCache.get(key);
  if (cached) return cached;
  const n = 2048;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const ceiling = 0.74;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    curve[i] = ceiling * Math.tanh(x / ceiling);
  }
  curveCache.set(key, curve);
  return curve;
}

function buildZeroLatencyCabCascade(ctx: BaseAudioContext, input: AudioNode, output: AudioNode) {
  const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.Q.value = 0.75;
  const lowRes = ctx.createBiquadFilter(); lowRes.type = 'peaking'; lowRes.Q.value = 1.4;
  const midDip = ctx.createBiquadFilter(); midDip.type = 'peaking'; midDip.Q.value = 1.1;
  const conePeak = ctx.createBiquadFilter(); conePeak.type = 'peaking'; conePeak.Q.value = 1.3;
  const micPres = ctx.createBiquadFilter(); micPres.type = 'peaking'; micPres.Q.value = 1.3;
  const harshTamer = ctx.createBiquadFilter(); harshTamer.type = 'peaking'; harshTamer.frequency.value = 3650; harshTamer.Q.value = 1.5;
  const lp1 = ctx.createBiquadFilter(); lp1.type = 'lowpass'; lp1.Q.value = 0.72;
  const lp2 = ctx.createBiquadFilter(); lp2.type = 'lowpass'; lp2.Q.value = 0.707;
  const lp3 = ctx.createBiquadFilter(); lp3.type = 'lowpass'; lp3.Q.value = 0.68;

  input.connect(hp);
  hp.connect(lowRes);
  lowRes.connect(midDip);
  midDip.connect(conePeak);
  conePeak.connect(micPres);
  micPres.connect(harshTamer);
  harshTamer.connect(lp1);
  lp1.connect(lp2);
  lp2.connect(lp3);
  lp3.connect(output);

  return (cabId: string, micId: string, position: string, userLowCut: number, userHiCut: number) => {
    const t = ctx.currentTime;
    const cab = CAB_MODELS.find((c) => c.id === cabId) || CAB_MODELS[9];
    const mic = MIC_MODELS.find((m) => m.id === micId) || MIC_MODELS[0];
    const posBody = position === 'onAxis' ? 1.0 : position === 'offAxis' ? 0.82 : 0.75;
    const posCutMult = position === 'onAxis' ? 1.0 : position === 'offAxis' ? 0.84 : 0.78;

    hp.frequency.setTargetAtTime(Math.max(userLowCut, cab.hpHz, mic.hpHz), t, 0.015);
    lowRes.frequency.setTargetAtTime(cab.lowResHz, t, 0.015);
    lowRes.gain.setTargetAtTime(cab.lowResDb + mic.lowWarmDb * 0.45, t, 0.015);
    midDip.frequency.setTargetAtTime(cab.midDipHz, t, 0.015);
    midDip.gain.setTargetAtTime(cab.midDipDb, t, 0.015);
    conePeak.frequency.setTargetAtTime(cab.conePeakHz, t, 0.015);
    conePeak.gain.setTargetAtTime(cab.conePeakDb * posBody, t, 0.015);
    micPres.frequency.setTargetAtTime(mic.presHz, t, 0.015);
    micPres.gain.setTargetAtTime(mic.presDb * posBody, t, 0.015);
    harshTamer.gain.setTargetAtTime(-2.8 + Math.min(0, mic.airDb * 0.35), t, 0.015);

    const effHi = Math.min(5400, userHiCut, cab.hiCutHz * posCutMult);
    lp1.frequency.setTargetAtTime(effHi, t, 0.015);
    lp2.frequency.setTargetAtTime(Math.min(5800, effHi * 1.08), t, 0.015);
    lp3.frequency.setTargetAtTime(Math.min(6200, effHi * 1.18), t, 0.015);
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
  const key = `v3:${mode}:${qAmt}:${qAsym}`;
  const cached = curveCache.get(key);
  if (cached) return cached;

  const n = 2048;
  const curve = new Float32Array(new ArrayBuffer(n * 4));
  const drive = Math.max(0.25, qAmt);

  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    let y = x;

    if (mode === 'tube') {
      const bias = qAsym * 0.18;
      const gPos = drive * 1.0;
      const gNeg = drive * (1 - qAsym * 0.28);
      const raw = x + bias >= 0
        ? Math.tanh((x + bias) * gPos) - Math.tanh(bias * gPos)
        : Math.tanh((x + bias) * gNeg) - Math.tanh(bias * gPos);
      y = raw * 0.74;
    } else if (mode === 'soft') {
      y = (2 / Math.PI) * Math.atan(x * drive * 2.4 + qAsym * 0.08) * 0.72;
    } else if (mode === 'hard') {
      const s = x * drive * 2.8;
      y = (s / Math.pow(1 + Math.pow(Math.abs(s), 2.4), 1 / 2.4)) * 0.72;
    } else if (mode === 'metal') {
      const s1 = Math.tanh(x * drive * 1.9 + 0.09) - Math.tanh(0.09);
      const s2 = Math.tanh(s1 * (1.35 + drive * 0.45) - 0.06) + Math.tanh(0.06);
      y = s2 * 0.68;
    } else if (mode === 'muff') {
      const s1 = Math.tanh(x * drive * 2.4);
      const s2 = Math.tanh(s1 * 2.2);
      y = s2 * 0.66;
    } else if (mode === 'fuzz') {
      const g = x * drive * 3.4;
      y = (g >= 0 ? 1 - Math.exp(-g * 1.25) : -(1 - Math.exp(g * 0.95))) * 0.65;
    } else if (mode === 'tape') {
      y = (Math.tanh(x * (1 + drive * 0.55)) / Math.tanh(1 + drive * 0.55)) * 0.76;
    } else if (mode === 'bit') {
      const bits = Math.max(3, Math.min(16, Math.round(drive)));
      const levels = Math.pow(2, bits - 1);
      y = (Math.round(x * levels) / levels) * 0.7;
    } else if (mode === 'octUp') {
      y = (Math.abs(x) * 1.2 - 0.25) * 0.65;
    } else if (mode === 'subOct') {
      y = (Math.sin(x * Math.PI * 0.6) * 0.7 + Math.tanh(x * 3.0) * 0.2) * 0.72;
    }

    curve[i] = Math.max(-0.82, Math.min(0.82, y));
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
    const preHp = ctx.createBiquadFilter(); preHp.type = 'highpass'; preHp.Q.value = 0.72;
    const preLp = ctx.createBiquadFilter(); preLp.type = 'lowpass'; preLp.frequency.value = 4600; preLp.Q.value = 0.7;
    const preMid = ctx.createBiquadFilter(); preMid.type = 'peaking'; preMid.Q.value = 1.0;

    const stage1Gain = ctx.createGain();
    const stage1Shape = ctx.createWaveShaper();
    stage1Shape.oversample = getEffectiveOversample(ctx);

    const interHp = ctx.createBiquadFilter(); interHp.type = 'highpass'; interHp.Q.value = 0.7;
    const interLp = ctx.createBiquadFilter(); interLp.type = 'lowpass'; interLp.Q.value = 0.7;

    const stage2Gain = ctx.createGain();
    const stage2Shape = ctx.createWaveShaper();
    stage2Shape.oversample = getEffectiveOversample(ctx);

    const sagComp = ctx.createWaveShaper();
    sagComp.oversample = getEffectiveOversample(ctx);
    sagComp.curve = makeDriveCurve('tape', 1.2, 0.06);

    const bassEq = ctx.createBiquadFilter(); bassEq.type = 'lowshelf';
    const midEq = ctx.createBiquadFilter(); midEq.type = 'peaking'; midEq.Q.value = 0.9;
    const trebleEq = ctx.createBiquadFilter(); trebleEq.type = 'highshelf';
    const presEq = ctx.createBiquadFilter(); presEq.type = 'peaking'; presEq.Q.value = 0.9;

    const postLp1 = ctx.createBiquadFilter(); postLp1.type = 'lowpass'; postLp1.Q.value = 0.707;
    const postLp2 = ctx.createBiquadFilter(); postLp2.type = 'lowpass'; postLp2.Q.value = 0.707;

    const masterGain = ctx.createGain();

    const zeroLatCab = hasBuiltInCab && useZeroLatencyCab(ctx);
    const cabConvolver = hasBuiltInCab && !zeroLatCab ? ctx.createConvolver() : null;
    const cabWet = hasBuiltInCab ? ctx.createGain() : null;
    const cabDry = hasBuiltInCab ? ctx.createGain() : null;
    const updateComboCascade = zeroLatCab && cabWet ? buildZeroLatencyCabCascade(ctx, masterGain, cabWet) : null;
    let lastCabKey = '';

    innerIn.connect(preHp);
    preHp.connect(preLp);
    preLp.connect(preMid);
    preMid.connect(stage1Gain);
    stage1Gain.connect(stage1Shape);
    stage1Shape.connect(interHp);
    interHp.connect(interLp);
    interLp.connect(stage2Gain);
    stage2Gain.connect(stage2Shape);
    stage2Shape.connect(sagComp);
    sagComp.connect(bassEq);
    bassEq.connect(midEq);
    midEq.connect(trebleEq);
    trebleEq.connect(presEq);
    presEq.connect(postLp1);
    postLp1.connect(postLp2);
    postLp2.connect(masterGain);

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
        preLp.frequency.setTargetAtTime(amp.stages === 3 ? 3800 : 4800, t, 0.015);
        preMid.frequency.setTargetAtTime(amp.preMidHz, t, 0.015);
        preMid.gain.setTargetAtTime(Math.max(-3, Math.min(4.5, amp.preMidDb * 0.72)), t, 0.015);

        const driveNorm = Math.pow(drive / 10, 1.35);

        interHp.frequency.setTargetAtTime(amp.stages === 3 ? 135 : amp.stages === 2 ? 95 : 55, t, 0.015);
        interLp.frequency.setTargetAtTime(amp.stages === 3 ? 2850 : amp.stages === 2 ? 3450 : 5400, t, 0.015);

        const g1 = 0.75 + driveNorm * Math.min(8.5, amp.gainMult * 0.95);
        const g2 = amp.stages === 1 ? 0.95 : amp.stages === 2 ? 1.0 + driveNorm * 1.45 : 1.25 + driveNorm * 2.1;

        stage1Gain.gain.setTargetAtTime(g1, t, 0.015);
        stage1Shape.curve = makeDriveCurve('tube', 1.15 + driveNorm * (amp.stages * 1.25), amp.asym);

        stage2Gain.gain.setTargetAtTime(g2, t, 0.015);
        stage2Shape.curve = makeDriveCurve(
          amp.stages === 3 ? 'metal' : 'tube',
          1.05 + driveNorm * (amp.stages === 3 ? 1.85 : 1.15),
          -amp.asym * 0.5
        );

        sagComp.curve = makeDriveCurve('tape', 0.9 + amp.sag * 1.6, amp.asym * 0.3);

        bassEq.frequency.setTargetAtTime(amp.toneBassHz, t, 0.015);
        bassEq.gain.setTargetAtTime((bass - 5) * 1.5, t, 0.015);

        midEq.frequency.setTargetAtTime(amp.toneMidHz, t, 0.015);
        midEq.gain.setTargetAtTime((mid - 5) * 1.6, t, 0.015);

        trebleEq.frequency.setTargetAtTime(Math.min(2800, amp.toneTrebleHz), t, 0.015);
        trebleEq.gain.setTargetAtTime((treble - 5) * 1.4, t, 0.015);

        presEq.frequency.setTargetAtTime(Math.min(3400, amp.presenceHz * 0.75), t, 0.015);
        presEq.gain.setTargetAtTime((presence - 5) * 1.0, t, 0.015);

        const safePostCut = Math.min(5400, amp.postLpHz * 0.88);
        postLp1.frequency.setTargetAtTime(safePostCut, t, 0.015);
        postLp2.frequency.setTargetAtTime(safePostCut * 1.15, t, 0.015);

        const satFactor = amp.stages === 1 ? 1.12 : amp.stages === 2 ? 0.78 : 0.62;
        const driveComp = 1 / Math.pow(1 + driveNorm * amp.gainMult * 0.35, 0.38);
        const masterLin = (master / 6.5) * 0.76 * satFactor * driveComp;
        masterGain.gain.setTargetAtTime(Math.min(1.15, masterLin), t, 0.015);

        if (hasBuiltInCab && cabWet && cabDry) {
          const irType = str(params.irType, '2x12Jenson');
          if (irType === 'none') {
            cabWet.gain.setTargetAtTime(0, t, 0.015);
            cabDry.gain.setTargetAtTime(1, t, 0.015);
          } else {
            cabDry.gain.setTargetAtTime(0, t, 0.015);
            if (updateComboCascade) {
              cabWet.gain.setTargetAtTime(0.95, t, 0.015);
              updateComboCascade(irType, 'shureSM57', 'onAxis', 70, 5200);
            } else if (cabConvolver) {
              cabWet.gain.setTargetAtTime(1.0, t, 0.015);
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
          updateCascade(cabId, micId, pos, simple ? 68 : num(params.lowCut, 68), simple ? 5200 : num(params.hiCut, 5200));
          outGain.gain.setTargetAtTime(dbToLin(num(params.level, 0)) * 0.96, t, 0.015);
        },
      };
    }

    const lowCut = ctx.createBiquadFilter(); lowCut.type = 'highpass';
    const convolver = ctx.createConvolver();
    const hiCut = ctx.createBiquadFilter(); hiCut.type = 'lowpass';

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
        lowCut.frequency.setTargetAtTime(simple ? 68 : num(params.lowCut, 68), t, 0.015);
        hiCut.frequency.setTargetAtTime(simple ? 5200 : Math.min(6200, num(params.hiCut, 5200)), t, 0.015);
        outGain.gain.setTargetAtTime(dbToLin(num(params.level, 0)) * 1.0, t, 0.015);
      },
    };
  });
}

function buildDistortionPedal(ctx: BaseAudioContext, slug: string): LiveEffectNode {
  return createBypassWrapper(ctx, (innerIn, innerOut) => {
    const preHp = ctx.createBiquadFilter(); preHp.type = 'highpass';
    const prePeak = ctx.createBiquadFilter(); prePeak.type = 'peaking';
    const inGain = ctx.createGain();
    const shaper = ctx.createWaveShaper();
    shaper.oversample = getEffectiveOversample(ctx);
    const toneLp = ctx.createBiquadFilter(); toneLp.type = 'lowpass';
    const antiFizzLp = ctx.createBiquadFilter(); antiFizzLp.type = 'lowpass'; antiFizzLp.frequency.value = 4600;
    const eqLow = ctx.createBiquadFilter(); eqLow.type = 'lowshelf'; eqLow.frequency.value = 110;
    const eqMid = ctx.createBiquadFilter(); eqMid.type = 'peaking'; eqMid.Q.value = 1.3;
    const eqHigh = ctx.createBiquadFilter(); eqHigh.type = 'highshelf'; eqHigh.frequency.value = 2800;
    const outGain = ctx.createGain();
    const dryGain = ctx.createGain(); dryGain.gain.value = 0;

    innerIn.connect(dryGain);
    dryGain.connect(innerOut);

    innerIn.connect(preHp);
    preHp.connect(prePeak);
    prePeak.connect(inGain);
    inGain.connect(shaper);
    shaper.connect(toneLp);
    toneLp.connect(antiFizzLp);
    antiFizzLp.connect(eqLow);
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
      tapeOsc.frequency.value = 1.6;
      tapeDepth = ctx.createGain();
      tapeDepth.gain.value = 0.0004;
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
          preHp.frequency.setTargetAtTime(220, t, 0.015);
          prePeak.frequency.setTargetAtTime(720, t, 0.015);
          prePeak.gain.setTargetAtTime(4.8, t, 0.015);
          const d = num(params.drive, 4.5);
          inGain.gain.setTargetAtTime(1.0 + d * 0.42, t, 0.015);
          shaper.curve = makeDriveCurve('soft', 1.15 + d * 0.48, 0.08);
          toneLp.frequency.setTargetAtTime(1400 + num(params.tone, 6) * 380, t, 0.015);
          antiFizzLp.frequency.setTargetAtTime(4600, t, 0.015);
          outGain.gain.setTargetAtTime((num(params.level, 6.5) / 6.5) * 0.92, t, 0.015);
        } else if (slug === 'bossBD2') {
          preHp.frequency.setTargetAtTime(115, t, 0.015);
          prePeak.frequency.setTargetAtTime(850, t, 0.015);
          prePeak.gain.setTargetAtTime(2.2, t, 0.015);
          const d = num(params.gain, 5.0);
          inGain.gain.setTargetAtTime(1.0 + d * 0.48, t, 0.015);
          shaper.curve = makeDriveCurve('tube', 1.25 + d * 0.58, 0.2);
          toneLp.frequency.setTargetAtTime(1400 + num(params.tone, 5.5) * 420, t, 0.015);
          antiFizzLp.frequency.setTargetAtTime(4500, t, 0.015);
          outGain.gain.setTargetAtTime((num(params.level, 6) / 6.0) * 0.85, t, 0.015);
        } else if (slug === 'proCoRat') {
          preHp.frequency.setTargetAtTime(150, t, 0.015);
          prePeak.frequency.setTargetAtTime(1100, t, 0.015);
          prePeak.gain.setTargetAtTime(3.2, t, 0.015);
          const d = num(params.distortion, 6.5);
          inGain.gain.setTargetAtTime(1.1 + d * 0.55, t, 0.015);
          shaper.curve = makeDriveCurve('hard', 1.3 + d * 0.55, 0.1);
          const f = num(params.filter, 4.0);
          toneLp.frequency.setTargetAtTime(Math.max(900, 5200 - f * 420), t, 0.015);
          antiFizzLp.frequency.setTargetAtTime(4300, t, 0.015);
          outGain.gain.setTargetAtTime((num(params.volume, 6) / 6.0) * 0.78, t, 0.015);
        } else if (slug === 'mxrDistortion') {
          preHp.frequency.setTargetAtTime(130, t, 0.015);
          prePeak.frequency.setTargetAtTime(950, t, 0.015);
          prePeak.gain.setTargetAtTime(2.4, t, 0.015);
          const d = num(params.distortion, 6.5);
          inGain.gain.setTargetAtTime(1.1 + d * 0.52, t, 0.015);
          shaper.curve = makeDriveCurve('hard', 1.35 + d * 0.5, 0.22);
          toneLp.frequency.setTargetAtTime(4000, t, 0.015);
          antiFizzLp.frequency.setTargetAtTime(4200, t, 0.015);
          outGain.gain.setTargetAtTime((num(params.output, 6) / 6.0) * 0.78, t, 0.015);
        } else if (slug === 'bossMT2') {
          preHp.frequency.setTargetAtTime(165, t, 0.015);
          prePeak.frequency.setTargetAtTime(1250, t, 0.015);
          prePeak.gain.setTargetAtTime(4.5, t, 0.015);
          const d = num(params.distortion, 7.5);
          inGain.gain.setTargetAtTime(1.3 + d * 0.75, t, 0.015);
          shaper.curve = makeDriveCurve('metal', 1.6 + d * 0.65, 0.16);
          toneLp.frequency.setTargetAtTime(4400, t, 0.015);
          antiFizzLp.frequency.setTargetAtTime(4200, t, 0.015);
          eqLow.gain.setTargetAtTime(num(params.low, 3) * 0.7, t, 0.015);
          eqMid.frequency.setTargetAtTime(num(params.midFreq, 750), t, 0.015);
          eqMid.gain.setTargetAtTime(num(params.mid, -4) * 0.75, t, 0.015);
          eqHigh.gain.setTargetAtTime(num(params.high, 3) * 0.6, t, 0.015);
          outGain.gain.setTargetAtTime((num(params.level, 6) / 6.0) * 0.66, t, 0.015);
        } else if (slug === 'bigMuffPi') {
          preHp.frequency.setTargetAtTime(75, t, 0.015);
          prePeak.frequency.setTargetAtTime(900, t, 0.015);
          prePeak.gain.setTargetAtTime(-3.5, t, 0.015);
          const s = num(params.sustain, 7.0);
          inGain.gain.setTargetAtTime(1.3 + s * 0.65, t, 0.015);
          shaper.curve = makeDriveCurve('muff', 1.3 + s * 0.62, 0.05);
          const tn = num(params.tone, 5.5);
          eqLow.gain.setTargetAtTime((5 - tn) * 1.4, t, 0.015);
          eqHigh.gain.setTargetAtTime((tn - 5) * 1.4, t, 0.015);
          toneLp.frequency.setTargetAtTime(3800, t, 0.015);
          antiFizzLp.frequency.setTargetAtTime(4000, t, 0.015);
          outGain.gain.setTargetAtTime((num(params.volume, 6) / 6.0) * 0.65, t, 0.015);
        } else if (slug === 'fuzzFace') {
          preHp.frequency.setTargetAtTime(70, t, 0.015);
          prePeak.frequency.setTargetAtTime(520, t, 0.015);
          prePeak.gain.setTargetAtTime(2.0, t, 0.015);
          const f = num(params.fuzz, 7.5);
          inGain.gain.setTargetAtTime(1.25 + f * 0.6, t, 0.015);
          shaper.curve = makeDriveCurve('fuzz', 1.2 + f * 0.55, 0.28);
          toneLp.frequency.setTargetAtTime(3200, t, 0.015);
          antiFizzLp.frequency.setTargetAtTime(3600, t, 0.015);
          outGain.gain.setTargetAtTime((num(params.volume, 6) / 6.0) * 0.68, t, 0.015);
        } else if (slug === 'bitBandit') {
          const bits = num(params.bits, 6);
          const crush = num(params.downsample, 6);
          const mix = num(params.mix, 65) / 100;
          preHp.frequency.setTargetAtTime(50, t, 0.015);
          prePeak.gain.setTargetAtTime(0, t, 0.015);
          inGain.gain.setTargetAtTime(1.0, t, 0.015);
          shaper.curve = makeDriveCurve('bit', bits, 0);
          toneLp.frequency.setTargetAtTime(Math.max(800, 9000 / Math.max(1, crush * 0.65)), t, 0.015);
          antiFizzLp.frequency.setTargetAtTime(4800, t, 0.015);
          dryGain.gain.setTargetAtTime(1 - mix, t, 0.015);
          outGain.gain.setTargetAtTime(mix * 0.78, t, 0.015);
        } else if (slug === 'tapeSimulator') {
          const d = num(params.drive, 4.5);
          const wow = num(params.wow, 2.5);
          const tone = num(params.tone, 6.0);
          const mix = num(params.mix, 80) / 100;
          preHp.frequency.setTargetAtTime(48, t, 0.015);
          prePeak.frequency.setTargetAtTime(180, t, 0.015);
          prePeak.gain.setTargetAtTime(1.8, t, 0.015);
          inGain.gain.setTargetAtTime(1.0 + d * 0.2, t, 0.015);
          shaper.curve = makeDriveCurve('tape', 1 + d * 0.55, 0.05);
          toneLp.frequency.setTargetAtTime(2400 + tone * 550, t, 0.015);
          antiFizzLp.frequency.setTargetAtTime(6500, t, 0.015);
          if (tapeDepth) tapeDepth.gain.setTargetAtTime((wow / 10) * 0.0022, t, 0.02);
          dryGain.gain.setTargetAtTime(1 - mix, t, 0.015);
          outGain.gain.setTargetAtTime(mix * 0.9, t, 0.015);
        } else {
          preHp.frequency.setTargetAtTime(135, t, 0.015);
          prePeak.frequency.setTargetAtTime(820, t, 0.015);
          prePeak.gain.setTargetAtTime(2.8, t, 0.015);
          const d = num(params.drive, 5.0);
          inGain.gain.setTargetAtTime(1.0 + d * 0.45, t, 0.015);
          shaper.curve = makeDriveCurve('soft', 1.15 + d * 0.52, 0.14);
          toneLp.frequency.setTargetAtTime(1500 + num(params.tone, 5.5) * 440, t, 0.015);
          antiFizzLp.frequency.setTargetAtTime(4500, t, 0.015);
          outGain.gain.setTargetAtTime((num(params.level, 6.5) / 6.5) * 0.88, t, 0.015);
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
    const fBody = ctx.createBiquadFilter(); fBody.type = 'peaking'; fBody.Q.value = 2.0;
    const fHollow = ctx.createBiquadFilter(); fHollow.type = 'peaking'; fHollow.Q.value = 1.4;
    const fTop = ctx.createBiquadFilter(); fTop.type = 'highshelf'; fTop.frequency.value = 3200;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6800;
    const outGain = ctx.createGain();

    innerIn.connect(fBody);
    fBody.connect(fHollow);
    fHollow.connect(fTop);
    fTop.connect(lp);
    lp.connect(outGain);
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
        fBody.gain.setTargetAtTime(body * 0.65, t, 0.015);
        fHollow.frequency.setTargetAtTime(hollowHz, t, 0.015);
        fHollow.gain.setTargetAtTime(-3.2 - (body / 10) * 2.2, t, 0.015);
        fTop.gain.setTargetAtTime((top - 4) * 0.9, t, 0.015);
        outGain.gain.setTargetAtTime((level / 6.5) * 0.85, t, 0.015);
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

    let thresholdDb = -52;
    let attackSec = 0.006;
    let releaseSec = 0.16;
    let rangeLin = dbToLin(-24);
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
        const hyst = isOpen ? thresholdDb - 5 : thresholdDb;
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
        thresholdDb = num(params.threshold, -52);
        attackSec = Math.max(0.002, num(params.attack, 6) / 1000);
        releaseSec = Math.max(0.04, num(params.release, 160) / 1000);
        rangeLin = dbToLin(Math.max(-45, num(params.range, -24)));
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
    toneBoost.frequency.value = 3200;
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
          comp.threshold.setTargetAtTime(-14 - sus * 2.4, t, 0.015);
          comp.ratio.setTargetAtTime(2.5 + sus * 0.55, t, 0.015);
          comp.knee.setTargetAtTime(18, t, 0.015);
          comp.attack.setTargetAtTime(0.008, t, 0.015);
          comp.release.setTargetAtTime(0.24, t, 0.015);
          outGain.gain.setTargetAtTime((lvl / 6.0) * (1.0 + sus * 0.06), t, 0.015);
        } else if (slug === 'compr1176') {
          const inp = num(params.input, 5.5);
          const outp = num(params.output, 5.5);
          const ratio = Number(str(params.ratio, '4')) || 4;
          inGain.gain.setTargetAtTime(0.75 + inp * 0.16, t, 0.015);
          comp.threshold.setTargetAtTime(-24, t, 0.015);
          comp.ratio.setTargetAtTime(ratio, t, 0.015);
          comp.knee.setTargetAtTime(8, t, 0.015);
          comp.attack.setTargetAtTime(Math.max(0.001, num(params.attack, 3) / 1000), t, 0.015);
          comp.release.setTargetAtTime(Math.max(0.05, num(params.release, 200) / 1000), t, 0.015);
          outGain.gain.setTargetAtTime((outp / 5.5) * 1.15, t, 0.015);
        } else if (slug === 'la2aCompr') {
          const pr = num(params.peakReduction, 5.0);
          const g = num(params.gain, 5.5);
          const isLimit = str(params.mode, 'compress') === 'limit';
          comp.threshold.setTargetAtTime(-12 - pr * 2.5, t, 0.015);
          comp.ratio.setTargetAtTime(isLimit ? 12 : 3.2, t, 0.015);
          comp.knee.setTargetAtTime(24, t, 0.015);
          comp.attack.setTargetAtTime(0.012, t, 0.015);
          comp.release.setTargetAtTime(0.42, t, 0.015);
          outGain.gain.setTargetAtTime((g / 5.5) * (1.0 + pr * 0.08), t, 0.015);
        } else if (slug === 'cleanLimiter') {
          inGain.gain.setTargetAtTime(dbToLin(Math.min(10, num(params.boost, 2))), t, 0.015);
          comp.threshold.setTargetAtTime(num(params.ceiling, -2), t, 0.015);
          comp.ratio.setTargetAtTime(20, t, 0.015);
          comp.knee.setTargetAtTime(2, t, 0.015);
          comp.attack.setTargetAtTime(0.001, t, 0.015);
          comp.release.setTargetAtTime(0.08, t, 0.015);
          outGain.gain.setTargetAtTime(0.9, t, 0.015);
        } else {
          const att = num(params.attack, 2.0);
          const sus = num(params.sustain, 0);
          comp.threshold.setTargetAtTime(-24, t, 0.015);
          comp.ratio.setTargetAtTime(att > 0 ? 4 : 8, t, 0.015);
          comp.attack.setTargetAtTime(att >= 0 ? 0.025 + att * 0.004 : 0.001, t, 0.015);
          comp.release.setTargetAtTime(sus >= 0 ? 0.06 : 0.35, t, 0.015);
          toneBoost.gain.setTargetAtTime(att * 0.3, t, 0.015);
          outGain.gain.setTargetAtTime(dbToLin(num(params.output, 0) + sus * 0.25), t, 0.015);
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
      const hi = ctx.createBiquadFilter(); hi.type = 'highshelf'; hi.frequency.value = 3000;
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
      const hi = ctx.createBiquadFilter(); hi.type = 'highshelf'; hi.frequency.value = 3200;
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
      dryGain.gain.value = 0.32;
      wetGain.gain.value = 0.95;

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
          const env = Math.min(1, peak * (1.2 + sens * 0.55));
          const targetHz = 360 + env * (420 + range * 200);
          bp.frequency.setTargetAtTime(Math.min(2600, targetHz), ctx.currentTime, 0.025);
        }, 28);
      }

      return {
        apply(params) {
          const t = ctx.currentTime;
          sens = num(params.sensitivity, 6.0);
          range = num(params.range, 6.5);
          const rate = num(params.rate, 1.6);
          lfo.frequency.setTargetAtTime(Math.max(0.05, rate), t, 0.02);
          lfoGain.gain.setTargetAtTime(rate > 0.05 ? range * 55 : 0, t, 0.02);
          bp.Q.setTargetAtTime(Math.min(8, num(params.resonance, 5.5)), t, 0.015);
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
        f.Q.setTargetAtTime(Math.min(10, num(params.resonance, 2.0)), t, 0.015);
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
          amp.gain.setTargetAtTime(1 - depth * 0.45, t, 0.015);
          lfoGain.gain.setTargetAtTime(depth * 0.45, t, 0.015);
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
        ap.Q.value = 0.75;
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
            lfoGain.gain.setTargetAtTime(640, t, 0.015);
            fb.gain.setTargetAtTime(isBlock ? 0.45 : 0.22, t, 0.015);
            dry.gain.setTargetAtTime(0.55, t, 0.015);
            wet.gain.setTargetAtTime(0.55, t, 0.015);
          } else if (slug === 'ehSmallStone') {
            const up = str(params.color, 'up') === 'up';
            lfo.frequency.setTargetAtTime(num(params.rate, 0.8), t, 0.015);
            lfoGain.gain.setTargetAtTime(up ? 760 : 500, t, 0.015);
            fb.gain.setTargetAtTime(up ? 0.58 : 0.2, t, 0.015);
            dry.gain.setTargetAtTime(0.52, t, 0.015);
            wet.gain.setTargetAtTime(0.58, t, 0.015);
          } else {
            const isVib = str(params.mode, 'chorus') === 'vibrato';
            lfo.frequency.setTargetAtTime(num(params.speed, 2.2), t, 0.015);
            lfoGain.gain.setTargetAtTime(num(params.intensity, 6.5) * 85, t, 0.015);
            fb.gain.setTargetAtTime(0.28, t, 0.015);
            dry.gain.setTargetAtTime(isVib ? 0 : 0.52, t, 0.015);
            wet.gain.setTargetAtTime(isVib ? 0.95 : 0.58, t, 0.015);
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
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7200;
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
          depthL.gain.setTargetAtTime(depth * 0.004, t, 0.02);
          depthR.gain.setTargetAtTime(-depth * 0.004, t, 0.02);
          hp.frequency.setTargetAtTime(num(params.lowFilter, 100), t, 0.015);
          lp.frequency.setTargetAtTime(Math.min(7200, num(params.highFilter, 6500)), t, 0.015);
          fbL.gain.setTargetAtTime(0.04, t, 0.015);
          fbR.gain.setTargetAtTime(0.04, t, 0.015);
          dry.gain.setTargetAtTime(1 - mix * 0.45, t, 0.015);
          wet.gain.setTargetAtTime(mix * 0.72, t, 0.015);
        } else if (slug === 'dimensionD') {
          const mode = Number(str(params.mode, '2')) || 2;
          const mix = num(params.mix, 55) / 100;
          delayL.delayTime.setTargetAtTime(0.014, t, 0.02);
          delayR.delayTime.setTargetAtTime(0.019, t, 0.02);
          lfoL.frequency.setTargetAtTime(0.35 + mode * 0.14, t, 0.02);
          lfoR.frequency.setTargetAtTime(0.38 + mode * 0.16, t, 0.02);
          depthL.gain.setTargetAtTime(0.001 + mode * 0.0008, t, 0.02);
          depthR.gain.setTargetAtTime(-(0.001 + mode * 0.0008), t, 0.02);
          fbL.gain.setTargetAtTime(0, t, 0.015);
          fbR.gain.setTargetAtTime(0, t, 0.015);
          dry.gain.setTargetAtTime(1 - mix * 0.35, t, 0.015);
          wet.gain.setTargetAtTime(mix * 0.68, t, 0.015);
        } else if (slug === 'bossVB2') {
          const rate = num(params.rate, 4.5);
          const depth = num(params.depth, 4.5) / 10;
          const mix = num(params.mix, 100) / 100;
          delayL.delayTime.setTargetAtTime(0.012, t, 0.02);
          delayR.delayTime.setTargetAtTime(0.012, t, 0.02);
          lfoL.frequency.setTargetAtTime(rate, t, 0.02);
          lfoR.frequency.setTargetAtTime(rate, t, 0.02);
          depthL.gain.setTargetAtTime(depth * 0.0035, t, 0.02);
          depthR.gain.setTargetAtTime(depth * 0.0035, t, 0.02);
          fbL.gain.setTargetAtTime(0, t, 0.015);
          fbR.gain.setTargetAtTime(0, t, 0.015);
          dry.gain.setTargetAtTime(1 - mix, t, 0.015);
          wet.gain.setTargetAtTime(mix * 0.9, t, 0.015);
        } else {
          const rate = num(params.rate, 0.4);
          const depth = num(params.depth, 6.0) / 10;
          const fb = num(params.feedback, 55) / 100;
          const mix = num(params.mix, 50) / 100;
          delayL.delayTime.setTargetAtTime(0.0045, t, 0.02);
          delayR.delayTime.setTargetAtTime(0.0052, t, 0.02);
          lfoL.frequency.setTargetAtTime(rate, t, 0.02);
          lfoR.frequency.setTargetAtTime(rate * 1.05, t, 0.02);
          depthL.gain.setTargetAtTime(depth * 0.003, t, 0.02);
          depthR.gain.setTargetAtTime(-depth * 0.003, t, 0.02);
          fbL.gain.setTargetAtTime(Math.max(-0.72, Math.min(0.72, fb)), t, 0.015);
          fbR.gain.setTargetAtTime(Math.max(-0.72, Math.min(0.72, fb)), t, 0.015);
          dry.gain.setTargetAtTime(1 - mix * 0.45, t, 0.015);
          wet.gain.setTargetAtTime(mix * 0.72, t, 0.015);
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
    const panL = ctx.createStereoPanner(); panL.pan.value = slug === 'pingpongDelay' ? -0.8 : -0.22;
    const panR = ctx.createStereoPanner(); panR.pan.value = slug === 'pingpongDelay' ? 0.8 : 0.22;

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
        const fb = Math.min(0.84, num(params.feedback, 38) / 100);
        const mix = num(params.mix, 32) / 100;
        const toneHz = Math.min(5500, num(params.tone, 3800));

        delayL.delayTime.setTargetAtTime(delaySec, t, 0.03);
        delayR.delayTime.setTargetAtTime(slug === 'reverser' ? Math.min(2.4, delaySec * 1.33) : delaySec, t, 0.03);
        fbL.gain.setTargetAtTime(fb, t, 0.02);
        fbR.gain.setTargetAtTime(fb, t, 0.02);
        toneL.frequency.setTargetAtTime(toneHz, t, 0.02);
        toneR.frequency.setTargetAtTime(toneHz, t, 0.02);
        dry.gain.setTargetAtTime(1 - mix * 0.35, t, 0.015);
        wet.gain.setTargetAtTime(mix * 0.85, t, 0.015);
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
        let tone = 4400;
        let preMs = 12;

        if (slug === 'springReverb2') {
          type = 'spring';
          decay = num(params.dwell, 1.8);
          tone = Math.min(4800, num(params.tone, 3800));
          preMs = 6;
        } else if (slug === 'shimmerReverb') {
          type = 'shimmer';
          decay = num(params.decay, 4.2);
          tone = Math.min(5500, num(params.tone, 4800));
          preMs = 28;
          if (shimGain) shimGain.gain.setTargetAtTime((num(params.shimmer, 55) / 100) * 0.35, t, 0.02);
        } else if (slug === 'univerb') {
          type = 'plate';
          decay = num(params.size, 2.0);
          tone = Math.min(5200, num(params.tone, 4400));
          preMs = 10;
        } else {
          const sp = str(params.space, 'hall');
          type = (sp === 'room' || sp === 'chamber' || sp === 'plate' || sp === 'cathedral') ? sp : 'hall';
          decay = num(params.decay, 2.2);
          tone = Math.min(5200, num(params.damping, 4500));
          preMs = num(params.predelay, 18);
        }

        const key = `${type}|${Math.round(decay * 5)}|${Math.round(tone / 300)}`;
        if (key !== lastIrKey) {
          lastIrKey = key;
          convolver.buffer = getReverbIR(ctx, type, decay, tone);
        }

        preDelay.delayTime.setTargetAtTime(preMs / 1000, t, 0.02);
        damp.frequency.setTargetAtTime(tone, t, 0.02);
        dry.gain.setTargetAtTime(1 - mix * 0.35, t, 0.015);
        wet.gain.setTargetAtTime(mix * 0.9, t, 0.015);
      },
    };
  });
}

function buildPitchUtilityPedal(ctx: BaseAudioContext, slug: string): LiveEffectNode {
  return createBypassWrapper(ctx, (innerIn, innerOut) => {
    if (slug === 'octaver') {
      const directGain = ctx.createGain();
      const subLp = ctx.createBiquadFilter(); subLp.type = 'lowpass'; subLp.frequency.value = 320;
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
          directGain.gain.setTargetAtTime(num(params.direct, 85) / 100 * 0.85, t, 0.015);
          subGain.gain.setTargetAtTime((num(params.sub1, 55) / 100) * 0.9, t, 0.015);
          octGain.gain.setTargetAtTime((num(params.octUp, 25) / 100) * 0.55, t, 0.015);
          octTone.frequency.setTargetAtTime(Math.min(4500, num(params.tone, 2800)), t, 0.015);
        },
      };
    }

    if (slug === 'stereoSpreader') {
      const panL = ctx.createStereoPanner(); panL.pan.value = -0.85;
      const panR = ctx.createStereoPanner(); panR.pan.value = 0.85;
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
          dry.gain.setTargetAtTime(1 - w * 0.5, t, 0.015);
          wet.gain.setTargetAtTime(w * 0.65, t, 0.015);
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
        g.gain.setTargetAtTime(dbToLin(Math.min(14, num(params.gainDb, 6))) * sign, t, 0.015);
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
