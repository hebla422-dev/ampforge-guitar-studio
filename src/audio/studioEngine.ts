import { ChainEffectInstance } from './catalog';
import {
  createLiveEffectNode,
  DspQuality,
  getDspQuality,
  LiveEffectNode,
  makeZeroLatencyLimiterCurve,
  setDspQuality,
} from './dspNodes';
import { StudioDrumMachine } from './drumMachine';
import { AuditionRiff, playGuitarNote } from './guitarSynth';
import { detectPitch, TunerReading } from './tuner';

export interface AudioRegion {
  id: string;
  name: string;
  startSec: number;
  durationSec: number;
  buffer: AudioBuffer;
  peaks: number[];
  sourceFormat?: string;
}

export interface TrackModel {
  id: string;
  name: string;
  kind: 'guitar' | 'bass' | 'backing';
  color: string;
  volume: number;
  pan: number;
  muted: boolean;
  solo: boolean;
  armed: boolean;
  monitor: boolean;
  fxBypassAll: boolean;
  presetName: string;
  effects: ChainEffectInstance[];
  regions: AudioRegion[];
}

export interface AudioInputDeviceOption {
  deviceId: string;
  label: string;
}

export type InputGatePreset = 'off' | 'soft' | 'tight' | 'metal';
export type OutputMode = 'headphones' | 'wired-speakers';
export type LooperState = 'empty' | 'recording' | 'playing' | 'overdubbing' | 'stopped';

export interface InputRigSettings {
  inputGainDb: number;
  gatePreset: InputGatePreset;
  inputAutoLevel: boolean;
  outputMode: OutputMode;
  monoSum: boolean;
  autoMuteOnUnplug: boolean;
  masterVolume: number;
  deviceId: string;
}

export interface LatencyInfo {
  sampleRate: number;
  hardwareFrames: number;
  baseLatencyMs: number;
  outputLatencyMs: number;
  estTotalMs: number;
  quality: DspQuality;
}

interface AmpForgeNativeBridge {
  getHardwareAudioInfo?: () => string;
  saveToDownloads?: (filename: string, mimeType: string, base64Data: string) => string;
  configureAudioRouting?: (mode: string) => void;
}

interface TrackAudioGraph {
  input: GainNode;
  chainGate: GainNode;
  fxNodes: { id: string; slug: string; node: LiveEffectNode }[];
  postFx: GainNode;
  panner: StereoPannerNode;
  volGain: GainNode;
  analyser: AnalyserNode;
}

function getNativeBridge(): AmpForgeNativeBridge | undefined {
  return (window as unknown as { AmpForgeNative?: AmpForgeNativeBridge }).AmpForgeNative;
}

export function extractWaveformPeaks(buffer: AudioBuffer, bars = 120): number[] {
  const ch = buffer.getChannelData(0);
  const step = Math.max(1, Math.floor(ch.length / bars));
  const peaks: number[] = [];
  for (let i = 0; i < bars; i++) {
    const start = i * step;
    const end = Math.min(ch.length, start + step);
    let max = 0;
    for (let j = start; j < end; j++) {
      const v = Math.abs(ch[j]);
      if (v > max) max = v;
    }
    peaks.push(max);
  }
  return peaks;
}

function dbToLin(db: number): number {
  return Math.pow(10, db / 20);
}

function encodeWav16(buffer: AudioBuffer): Blob {
  const numCh = Math.min(2, buffer.numberOfChannels);
  const sr = buffer.sampleRate;
  const frames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numCh * bytesPerSample;
  const dataSize = frames * blockAlign;
  const ab = new ArrayBuffer(44 + dataSize);
  const view = new DataView(ab);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numCh, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const chData: Float32Array[] = [];
  for (let c = 0; c < numCh; c++) chData.push(buffer.getChannelData(c));

  let offset = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < numCh; c++) {
      const sample = Math.max(-1, Math.min(1, chData[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([ab], { type: 'audio/wav' });
}

export async function saveBlobToDevice(blob: Blob, filename: string, mimeType: string): Promise<string> {
  const bridge = getNativeBridge();
  if (bridge?.saveToDownloads) {
    const ab = await blob.arrayBuffer();
    const bytes = new Uint8Array(ab);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
    }
    const b64 = btoa(binary);
    const savedPath = bridge.saveToDownloads(filename, mimeType, b64);
    if (savedPath && !savedPath.startsWith('ERROR:')) {
      return `Saved to Downloads: ${savedPath}`;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return `Downloaded ${filename}`;
}

export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private speakerToneFilter: BiquadFilterNode | null = null;
  private masterBrickwallLimiter: DynamicsCompressorNode | null = null;
  private masterSafetyCeiling: GainNode | null = null;
  private masterSoftLimiter: WaveShaperNode | null = null;
  private masterPanicGain: GainNode | null = null;
  private masterAnalyser: AnalyserNode | null = null;
  private tunerAnalyser: AnalyserNode | null = null;
  private keepAliveOsc: OscillatorNode | null = null;
  private keepAliveGain: GainNode | null = null;
  private hardwareFrames = 256;

  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private inputHpFilter: BiquadFilterNode | null = null;
  private inputTrimGain: GainNode | null = null;
  private inputGateNode: GainNode | null = null;
  private inputMeterAnalyser: AnalyserNode | null = null;
  private inputLevelerComp: DynamicsCompressorNode | null = null;
  private inputSoftLimiter: WaveShaperNode | null = null;
  private micRouterGain: GainNode | null = null;
  private monitoredTrackId: string | null = null;

  private inputSettings: InputRigSettings = {
    inputGainDb: 4,
    gatePreset: 'off',
    inputAutoLevel: true,
    outputMode: 'headphones',
    monoSum: false,
    autoMuteOnUnplug: true,
    masterVolume: 0.62,
    deviceId: '',
  };

  private panicMuted = false;
  private inputGateOpen = true;
  private inputGateTimer: ReturnType<typeof setInterval> | null = null;
  private watchdogTimer: ReturnType<typeof setInterval> | null = null;
  private micDesiredActive = false;
  private reconnectingMic = false;
  private onStatusCallback: ((s: { micLive: boolean; message?: string; autoMuted?: boolean }) => void) | null = null;

  private masterTimeBuf = new Float32Array(512);
  private inputTimeBuf = new Float32Array(256);
  private tunerTimeBuf = new Float32Array(2048);

  private trackGraphs = new Map<string, TrackAudioGraph>();
  private activeSources: AudioBufferSourceNode[] = [];
  private latestTracks: TrackModel[] = [];

  private recProcessor: ScriptProcessorNode | null = null;
  private recChunks: Float32Array[] = [];
  private recStartSec = 0;
  private recTrackId: string | null = null;
  private isRecording = false;

  private playing = false;
  private playStartCtxTime = 0;
  private playStartOffsetSec = 0;
  private playbackRate = 1.0;
  private loopEnabled = false;
  private loopA = 0;
  private loopB = 0;
  private loopWatchTimer: ReturnType<typeof setInterval> | null = null;
  private bpm = 120;
  private metronomeOn = false;
  private metroTimer: ReturnType<typeof setInterval> | null = null;
  private metroNextBeatTime = 0;
  private metroBeatIndex = 0;

  private drums = new StudioDrumMachine();
  private drumPatternId = 'rock';
  private drumVolume = 0.52;

  private riffTimer: ReturnType<typeof setInterval> | null = null;
  private riffActiveId: string | null = null;

  private looperState: LooperState = 'empty';
  private looperLayers: Float32Array[] = [];
  private looperRecChunks: Float32Array[] = [];
  private looperProcessor: ScriptProcessorNode | null = null;
  private looperTapNode: AudioNode | null = null;
  private looperSource: AudioBufferSourceNode | null = null;
  private looperGain: GainNode | null = null;
  private looperLengthSamples = 0;
  private looperVolume = 0.85;
  private onLooperCallback: ((st: LooperState, layers: number, durSec: number) => void) | null = null;

  private wakeLockSentinel: { release?: () => Promise<void> } | null = null;

  public setStatusListener(cb: (s: { micLive: boolean; message?: string; autoMuted?: boolean }) => void): void {
    this.onStatusCallback = cb;
  }

  public setLooperListener(cb: (st: LooperState, layers: number, durSec: number) => void): void {
    this.onLooperCallback = cb;
  }

  private emitStatus(message?: string, autoMuted = false): void {
    this.onStatusCallback?.({
      micLive: this.hasLiveMicStream(),
      message,
      autoMuted,
    });
  }

  private emitLooper(): void {
    const sr = this.ctx?.sampleRate || 48000;
    const dur = this.looperLengthSamples / sr;
    this.onLooperCallback?.(this.looperState, this.looperLayers.length, dur);
  }

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

      let targetSr = 48000;
      try {
        const raw = getNativeBridge()?.getHardwareAudioInfo?.();
        if (raw) {
          const info = JSON.parse(raw);
          if (info.sampleRate >= 44100 && info.sampleRate <= 96000) targetSr = info.sampleRate;
          if (info.framesPerBuffer >= 64) this.hardwareFrames = info.framesPerBuffer;
        }
      } catch { /* fallback 48000 */ }

      try {
        this.ctx = new AC({ latencyHint: 'interactive', sampleRate: targetSr });
      } catch {
        this.ctx = new AC({ latencyHint: 'interactive' });
      }

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.inputSettings.masterVolume;

      this.speakerToneFilter = this.ctx.createBiquadFilter();
      this.speakerToneFilter.type = 'lowpass';
      this.speakerToneFilter.frequency.value = 10500;
      this.speakerToneFilter.Q.value = 0.7;

      this.masterBrickwallLimiter = this.ctx.createDynamicsCompressor();
      this.masterBrickwallLimiter.threshold.value = -4.0;
      this.masterBrickwallLimiter.knee.value = 4.0;
      this.masterBrickwallLimiter.ratio.value = 20;
      this.masterBrickwallLimiter.attack.value = 0.001;
      this.masterBrickwallLimiter.release.value = 0.085;

      this.masterSoftLimiter = this.ctx.createWaveShaper();
      this.masterSoftLimiter.curve = makeZeroLatencyLimiterCurve();
      this.masterSoftLimiter.oversample = '2x';

      this.masterSafetyCeiling = this.ctx.createGain();
      this.masterSafetyCeiling.gain.value = 0.92;

      this.masterPanicGain = this.ctx.createGain();
      this.masterPanicGain.gain.value = this.panicMuted ? 0 : 1;

      this.masterAnalyser = this.ctx.createAnalyser();
      this.masterAnalyser.fftSize = 512;
      this.masterAnalyser.smoothingTimeConstant = 0.72;
      this.masterTimeBuf = new Float32Array(this.masterAnalyser.fftSize);

      this.tunerAnalyser = this.ctx.createAnalyser();
      this.tunerAnalyser.fftSize = 2048;
      this.tunerTimeBuf = new Float32Array(this.tunerAnalyser.fftSize);

      this.looperGain = this.ctx.createGain();
      this.looperGain.gain.value = this.looperVolume;
      this.looperGain.connect(this.masterGain);

      this.masterGain.connect(this.speakerToneFilter);
      this.speakerToneFilter.connect(this.masterBrickwallLimiter);
      this.masterBrickwallLimiter.connect(this.masterSoftLimiter);
      this.masterSoftLimiter.connect(this.masterSafetyCeiling);
      this.masterSafetyCeiling.connect(this.masterPanicGain);
      this.masterPanicGain.connect(this.masterAnalyser);
      this.masterAnalyser.connect(this.ctx.destination);

      this.keepAliveOsc = this.ctx.createOscillator();
      this.keepAliveOsc.frequency.value = 24;
      this.keepAliveGain = this.ctx.createGain();
      this.keepAliveGain.gain.value = 0.000001;
      this.keepAliveOsc.connect(this.keepAliveGain);
      this.keepAliveGain.connect(this.masterGain);
      this.keepAliveOsc.start();

      this.ctx.onstatechange = () => {
        if (this.ctx && this.ctx.state !== 'running' && (this.micDesiredActive || this.playing || this.riffActiveId || this.drums.isRunning())) {
          this.ctx.resume().catch(() => {});
        }
        this.emitStatus();
      };

      this.applyOutputModeRouting();
      this.startWatchdog();
      this.installGlobalAudioHooks();
    }

    if (this.ctx.state !== 'running') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private installGlobalAudioHooks(): void {
    const resumeOnGesture = () => {
      if (this.ctx && this.ctx.state !== 'running') {
        this.ctx.resume().catch(() => {});
      }
      if (this.micDesiredActive && !this.hasLiveMicStream() && !this.reconnectingMic) {
        this.enableMicInput(this.inputSettings.deviceId).catch(() => {});
      }
    };

    window.addEventListener('pointerdown', resumeOnGesture, { passive: true });
    window.addEventListener('touchstart', resumeOnGesture, { passive: true });
    window.addEventListener('focus', resumeOnGesture);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) resumeOnGesture();
    });

    if (navigator.mediaDevices && 'addEventListener' in navigator.mediaDevices) {
      navigator.mediaDevices.addEventListener('devicechange', () => {
        if (this.micDesiredActive) {
          this.reconnectMicCleanly('Audio interface/cable changed — re-locking iRig...');
        }
      });
    }

    const w = window as unknown as {
      __ampforgeAudioDeviceChanged?: () => void;
      __ampforgeAudioBecomingNoisy?: () => void;
    };

    w.__ampforgeAudioDeviceChanged = () => {
      if (this.ctx && this.ctx.state !== 'running') {
        this.ctx.resume().catch(() => {});
      }
      if (this.micDesiredActive) {
        this.reconnectMicCleanly('Wired headset / iRig connected — re-syncing audio');
      }
    };

    w.__ampforgeAudioBecomingNoisy = () => {
      if (this.inputSettings.autoMuteOnUnplug && this.micDesiredActive) {
        this.setPanicMute(true);
        this.emitStatus('Cable unplugged — Auto-Muted to prevent speaker feedback!', true);
      }
    };
  }

  private startWatchdog(): void {
    if (this.watchdogTimer) clearInterval(this.watchdogTimer);
    this.watchdogTimer = setInterval(() => {
      if (this.ctx && this.ctx.state !== 'running' && (this.micDesiredActive || this.playing || this.riffActiveId || this.drums.isRunning())) {
        this.ctx.resume().catch(() => {});
      }
      if (this.micDesiredActive && !this.hasLiveMicStream() && !this.reconnectingMic) {
        this.reconnectMicCleanly('Restoring live iRig guitar stream...');
      }
    }, 1400);
  }

  private async reconnectMicCleanly(reason: string): Promise<void> {
    if (this.reconnectingMic) return;
    this.reconnectingMic = true;
    this.emitStatus(reason);
    try {
      this.teardownMicNodesOnly();
      await new Promise((r) => setTimeout(r, 220));
      if (this.micDesiredActive) {
        await this.enableMicInput(this.inputSettings.deviceId);
      }
    } finally {
      this.reconnectingMic = false;
    }
  }

  public hasLiveMicStream(): boolean {
    if (!this.micStream) return false;
    return this.micStream.getAudioTracks().some((t) => t.readyState === 'live' && t.enabled);
  }

  public async requestWakeLock(): Promise<void> {
    try {
      const nav = navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release?: () => Promise<void> }> } };
      if (nav.wakeLock && !this.wakeLockSentinel) {
        this.wakeLockSentinel = await nav.wakeLock.request('screen');
      }
    } catch { /* native Android FLAG_KEEP_SCREEN_ON covers APK */ }
  }

  public getLatencyInfo(): LatencyInfo {
    const sr = this.ctx?.sampleRate || 48000;
    const baseMs = ((this.ctx?.baseLatency || 0) * 1000);
    const outMs = (((this.ctx as unknown as { outputLatency?: number })?.outputLatency || 0) * 1000);
    const hwMs = (this.hardwareFrames / sr) * 1000;
    const quality = getDspQuality();
    const dspAdd = quality === 'ultra-low' ? 6 : quality === 'balanced' ? 11 : 15;
    const est = Math.round((baseMs > 0 ? baseMs + outMs : hwMs * 2) + dspAdd);
    return {
      sampleRate: sr,
      hardwareFrames: this.hardwareFrames,
      baseLatencyMs: Math.round(baseMs * 10) / 10,
      outputLatencyMs: Math.round(outMs * 10) / 10,
      estTotalMs: Math.max(6, est),
      quality,
    };
  }

  public setLatencyProfile(quality: DspQuality, tracks: TrackModel[]): void {
    setDspQuality(quality);
    for (const g of this.trackGraphs.values()) {
      g.fxNodes.forEach((f) => f.node.dispose());
      g.fxNodes = [];
      try { g.chainGate.disconnect(); } catch { /* noop */ }
      g.chainGate.connect(g.postFx);
    }
    this.syncTracks(tracks, this.bpm);
  }

  public setPanicMute(muted: boolean): void {
    this.panicMuted = muted;
    if (this.masterPanicGain && this.ctx) {
      this.masterPanicGain.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.008);
    }
  }

  public isPanicMuted(): boolean {
    return this.panicMuted;
  }

  public async listAudioInputs(): Promise<AudioInputDeviceOption[]> {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return [];
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices
        .filter((d) => d.kind === 'audioinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || (idx === 0 ? 'Default / Wired iRig Jack' : `Audio Input ${idx + 1}`),
        }));
    } catch {
      return [];
    }
  }

  public getInputSettings(): InputRigSettings {
    return { ...this.inputSettings };
  }

  public updateInputSettings(patch: Partial<InputRigSettings>): void {
    const prevDev = this.inputSettings.deviceId;
    this.inputSettings = { ...this.inputSettings, ...patch };
    this.applyInputConditioningParams();
    this.applyOutputModeRouting();
    if (patch.deviceId !== undefined && patch.deviceId !== prevDev && this.micDesiredActive) {
      this.reconnectMicCleanly('Switching audio input...');
    }
  }

  private applyOutputModeRouting(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const isSpeakers = this.inputSettings.outputMode === 'wired-speakers';

    if (this.speakerToneFilter) {
      this.speakerToneFilter.frequency.setTargetAtTime(isSpeakers ? 6500 : 10500, t, 0.02);
    }
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(Math.max(0, Math.min(1.0, this.inputSettings.masterVolume)), t, 0.015);
      this.masterGain.channelCount = this.inputSettings.monoSum ? 1 : 2;
      this.masterGain.channelCountMode = this.inputSettings.monoSum ? 'explicit' : 'max';
    }
    try {
      getNativeBridge()?.configureAudioRouting?.(this.inputSettings.outputMode);
    } catch { /* noop */ }
  }

  private applyInputConditioningParams(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const isSpeakers = this.inputSettings.outputMode === 'wired-speakers';
    if (this.inputHpFilter) {
      this.inputHpFilter.frequency.setTargetAtTime(isSpeakers ? 92 : 68, t, 0.015);
    }
    if (this.inputTrimGain) {
      this.inputTrimGain.gain.setTargetAtTime(dbToLin(this.inputSettings.inputGainDb), t, 0.015);
    }
    if (this.inputLevelerComp) {
      this.inputLevelerComp.ratio.setTargetAtTime(this.inputSettings.inputAutoLevel ? 2.4 : 1.0, t, 0.02);
      this.inputLevelerComp.threshold.setTargetAtTime(this.inputSettings.inputAutoLevel ? -24 : 0, t, 0.02);
    }
    if (this.inputSettings.gatePreset === 'off' && this.inputGateNode) {
      this.inputGateOpen = true;
      this.inputGateNode.gain.setTargetAtTime(1, t, 0.01);
    }
  }

  private getInputGateThresholdDb(): number {
    const spkOffset = this.inputSettings.outputMode === 'wired-speakers' ? 3 : 0;
    switch (this.inputSettings.gatePreset) {
      case 'soft': return -62 + spkOffset;
      case 'tight': return -50 + spkOffset;
      case 'metal': return -40 + spkOffset;
      default: return -120;
    }
  }

  public async enableMicInput(preferredDeviceId?: string): Promise<{ ok: boolean; error?: string }> {
    const ctx = this.ensureContext();
    this.micDesiredActive = true;
    this.requestWakeLock();

    if (preferredDeviceId !== undefined) {
      this.inputSettings.deviceId = preferredDeviceId;
    }

    if (this.hasLiveMicStream() && preferredDeviceId === undefined) {
      this.emitStatus();
      return { ok: true };
    }

    this.teardownMicNodesOnly();

    const audioConstraints: Record<string, unknown> = {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      channelCount: 1,
      latency: 0.004,
      sampleRate: ctx.sampleRate,
      googEchoCancellation: false,
      googAutoGainControl: false,
      googNoiseSuppression: false,
      googHighpassFilter: false,
      googTypingNoiseDetection: false,
    };
    if (this.inputSettings.deviceId) {
      audioConstraints.deviceId = { exact: this.inputSettings.deviceId };
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints as MediaTrackConstraints,
        video: false,
      });
    } catch {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
          video: false,
        });
      } catch (err2) {
        this.micDesiredActive = false;
        this.emitStatus();
        return { ok: false, error: err2 instanceof Error ? err2.message : 'Microphone permission denied' };
      }
    }

    this.micStream = stream;
    const track = stream.getAudioTracks()[0];
    if (track) {
      track.onended = () => {
        if (this.micDesiredActive) {
          this.reconnectMicCleanly('Input interrupted — auto-reconnecting iRig...');
        }
      };
    }

    this.micSource = ctx.createMediaStreamSource(stream);

    this.inputHpFilter = ctx.createBiquadFilter();
    this.inputHpFilter.type = 'highpass';
    this.inputHpFilter.Q.value = 0.707;

    this.inputTrimGain = ctx.createGain();

    this.inputMeterAnalyser = ctx.createAnalyser();
    this.inputMeterAnalyser.fftSize = 256;
    this.inputTimeBuf = new Float32Array(this.inputMeterAnalyser.fftSize);

    this.inputGateNode = ctx.createGain();
    this.inputGateNode.gain.value = 1.0;

    this.inputLevelerComp = ctx.createDynamicsCompressor();
    this.inputLevelerComp.threshold.value = this.inputSettings.inputAutoLevel ? -24 : 0;
    this.inputLevelerComp.knee.value = 22;
    this.inputLevelerComp.ratio.value = this.inputSettings.inputAutoLevel ? 2.4 : 1.0;
    this.inputLevelerComp.attack.value = 0.01;
    this.inputLevelerComp.release.value = 0.16;

    this.inputSoftLimiter = ctx.createWaveShaper();
    this.inputSoftLimiter.curve = makeZeroLatencyLimiterCurve();
    this.inputSoftLimiter.oversample = '2x';

    this.micRouterGain = ctx.createGain();
    this.micRouterGain.gain.value = 1.0;

    this.micSource.connect(this.inputHpFilter);
    this.inputHpFilter.connect(this.inputTrimGain);
    this.inputTrimGain.connect(this.inputMeterAnalyser);
    this.inputTrimGain.connect(this.inputLevelerComp);
    this.inputLevelerComp.connect(this.inputGateNode);
    this.inputGateNode.connect(this.inputSoftLimiter);
    this.inputSoftLimiter.connect(this.micRouterGain);

    if (this.tunerAnalyser) {
      this.inputTrimGain.connect(this.tunerAnalyser);
    }

    this.applyInputConditioningParams();
    this.startInputGateLoop();

    if (this.monitoredTrackId) {
      this.routeMicToTrack(this.monitoredTrackId);
    }

    this.emitStatus('iRig Live Guitar Input LOCKED ON');
    return { ok: true };
  }

  private startInputGateLoop(): void {
    if (this.inputGateTimer) clearInterval(this.inputGateTimer);
    this.inputGateTimer = setInterval(() => {
      if (!this.inputMeterAnalyser || !this.inputGateNode || !this.ctx) return;
      if (this.inputSettings.gatePreset === 'off') return;

      this.inputMeterAnalyser.getFloatTimeDomainData(this.inputTimeBuf);
      let sum = 0;
      for (let i = 0; i < this.inputTimeBuf.length; i++) sum += this.inputTimeBuf[i] * this.inputTimeBuf[i];
      const rms = Math.sqrt(sum / this.inputTimeBuf.length);
      const db = rms > 1e-6 ? 20 * Math.log10(rms) : -120;
      const thresh = this.getInputGateThresholdDb();
      const hyst = this.inputGateOpen ? thresh - 5 : thresh;
      const open = db >= hyst;
      if (open !== this.inputGateOpen) {
        this.inputGateOpen = open;
        this.inputGateNode.gain.setTargetAtTime(open ? 1.0 : 0.1, this.ctx.currentTime, open ? 0.006 : 0.16);
      }
    }, 22);
  }

  private teardownMicNodesOnly(): void {
    if (this.inputGateTimer) {
      clearInterval(this.inputGateTimer);
      this.inputGateTimer = null;
    }
    try {
      this.micRouterGain?.disconnect();
      this.inputLevelerComp?.disconnect();
      this.inputSoftLimiter?.disconnect();
      this.inputGateNode?.disconnect();
      this.inputMeterAnalyser?.disconnect();
      this.inputTrimGain?.disconnect();
      this.inputHpFilter?.disconnect();
      this.micSource?.disconnect();
    } catch { /* noop */ }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
    }
    this.micStream = null;
    this.micSource = null;
    this.inputHpFilter = null;
    this.inputTrimGain = null;
    this.inputGateNode = null;
    this.inputMeterAnalyser = null;
    this.inputLevelerComp = null;
    this.inputSoftLimiter = null;
    this.micRouterGain = null;
  }

  public disableMicInput(): void {
    this.micDesiredActive = false;
    this.teardownMicNodesOnly();
    this.emitStatus('Live Guitar input turned off');
  }

  public hasMicInput(): boolean {
    return this.micDesiredActive && this.hasLiveMicStream();
  }

  private routeMicToTrack(trackId: string | null): void {
    this.monitoredTrackId = trackId;
    if (!this.micRouterGain) return;
    try { this.micRouterGain.disconnect(); } catch { /* noop */ }
    if (trackId) {
      const g = this.trackGraphs.get(trackId);
      if (g) this.micRouterGain.connect(g.input);
    }
  }

  public setBpm(bpm: number): void {
    this.bpm = Math.max(40, Math.min(260, bpm));
    this.drums.setBpm(this.bpm);
  }

  public setMetronome(enabled: boolean): void {
    this.metronomeOn = enabled;
  }

  public setPlaybackRate(rate: number): void {
    this.playbackRate = Math.max(0.5, Math.min(1.25, rate));
    if (this.playing) {
      const cur = this.getCurrentPlayheadSec();
      this.startPlayback(this.latestTracks, cur);
    }
  }

  public setLoop(enabled: boolean, loopA: number, loopB: number): void {
    this.loopEnabled = enabled;
    this.loopA = Math.max(0, loopA);
    this.loopB = Math.max(this.loopA + 0.5, loopB);
  }

  public toggleDrums(patternId?: string): boolean {
    const ctx = this.ensureContext();
    if (patternId) this.drumPatternId = patternId;
    if (this.drums.isRunning()) {
      this.drums.stop();
      return false;
    }
    this.drums.start(ctx, this.masterGain!, this.drumPatternId, this.bpm, this.drumVolume);
    return true;
  }

  public setDrumPattern(id: string): void {
    this.drumPatternId = id;
    this.drums.setPattern(id);
  }

  public setDrumVolume(vol: number): void {
    this.drumVolume = vol;
    this.drums.setVolume(vol);
  }

  public isDrumsRunning(): boolean {
    return this.drums.isRunning();
  }

  public triggerLooperAction(trackId: string): LooperState {
    const ctx = this.ensureContext();
    const g = this.trackGraphs.get(trackId);

    if (this.looperState === 'empty' || this.looperState === 'stopped') {
      if (this.looperState === 'stopped' && this.looperLayers.length > 0) {
        this.startLooperPlayback();
        this.looperState = 'playing';
        this.emitLooper();
        return this.looperState;
      }
      if (!g) return this.looperState;
      this.looperRecChunks = [];
      this.looperTapNode = g.postFx;
      const proc = ctx.createScriptProcessor(2048, 1, 1);
      const silent = ctx.createGain();
      silent.gain.value = 0;
      proc.onaudioprocess = (ev) => {
        if (this.looperState !== 'recording') return;
        this.looperRecChunks.push(new Float32Array(ev.inputBuffer.getChannelData(0)));
      };
      g.postFx.connect(proc);
      proc.connect(silent);
      silent.connect(ctx.destination);
      this.looperProcessor = proc;
      this.looperState = 'recording';
      this.emitLooper();
      return this.looperState;
    }

    if (this.looperState === 'recording') {
      this.stopLooperCapture();
      const total = this.looperRecChunks.reduce((a, c) => a + c.length, 0);
      if (total < 4096) {
        this.looperState = 'empty';
        this.emitLooper();
        return this.looperState;
      }
      const merged = new Float32Array(total);
      let off = 0;
      for (const c of this.looperRecChunks) {
        merged.set(c, off);
        off += c.length;
      }
      this.looperRecChunks = [];
      this.looperLengthSamples = total;
      this.looperLayers = [merged];
      this.startLooperPlayback();
      this.looperState = 'playing';
      this.emitLooper();
      return this.looperState;
    }

    if (this.looperState === 'playing') {
      if (!g || this.looperLengthSamples < 4096) return this.looperState;
      const layer = new Float32Array(this.looperLengthSamples);
      let writeIdx = 0;
      this.looperTapNode = g.postFx;
      const proc = ctx.createScriptProcessor(2048, 1, 1);
      const silent = ctx.createGain();
      silent.gain.value = 0;
      proc.onaudioprocess = (ev) => {
        if (this.looperState !== 'overdubbing') return;
        const inp = ev.inputBuffer.getChannelData(0);
        for (let i = 0; i < inp.length; i++) {
          layer[writeIdx] = Math.max(-1, Math.min(1, layer[writeIdx] + inp[i]));
          writeIdx = (writeIdx + 1) % this.looperLengthSamples;
        }
      };
      g.postFx.connect(proc);
      proc.connect(silent);
      silent.connect(ctx.destination);
      this.looperProcessor = proc;
      this.looperLayers.push(layer);
      this.looperState = 'overdubbing';
      this.emitLooper();
      return this.looperState;
    }

    if (this.looperState === 'overdubbing') {
      this.stopLooperCapture();
      this.startLooperPlayback();
      this.looperState = 'playing';
      this.emitLooper();
      return this.looperState;
    }

    return this.looperState;
  }

  public stopLooper(): void {
    this.stopLooperCapture();
    if (this.looperSource) {
      try { this.looperSource.stop(); this.looperSource.disconnect(); } catch { /* noop */ }
      this.looperSource = null;
    }
    this.looperState = this.looperLayers.length > 0 ? 'stopped' : 'empty';
    this.emitLooper();
  }

  public undoLooperLayer(): void {
    this.stopLooperCapture();
    if (this.looperLayers.length > 1) {
      this.looperLayers.pop();
      this.startLooperPlayback();
      this.looperState = 'playing';
    } else {
      this.clearLooper();
      return;
    }
    this.emitLooper();
  }

  public clearLooper(): void {
    this.stopLooperCapture();
    if (this.looperSource) {
      try { this.looperSource.stop(); this.looperSource.disconnect(); } catch { /* noop */ }
      this.looperSource = null;
    }
    this.looperLayers = [];
    this.looperLengthSamples = 0;
    this.looperState = 'empty';
    this.emitLooper();
  }

  private stopLooperCapture(): void {
    if (this.looperProcessor) {
      try {
        this.looperTapNode?.disconnect(this.looperProcessor);
        this.looperProcessor.disconnect();
      } catch { /* noop */ }
      this.looperProcessor = null;
      this.looperTapNode = null;
    }
  }

  private startLooperPlayback(): void {
    if (!this.ctx || !this.looperGain || this.looperLengthSamples < 4096 || this.looperLayers.length === 0) return;
    if (this.looperSource) {
      try { this.looperSource.stop(); this.looperSource.disconnect(); } catch { /* noop */ }
      this.looperSource = null;
    }
    const buf = this.ctx.createBuffer(1, this.looperLengthSamples, this.ctx.sampleRate);
    const out = buf.getChannelData(0);
    for (const layer of this.looperLayers) {
      const len = Math.min(out.length, layer.length);
      for (let i = 0; i < len; i++) {
        out[i] = Math.max(-1, Math.min(1, out[i] + layer[i]));
      }
    }
    const fade = Math.min(240, Math.floor(out.length / 8));
    for (let i = 0; i < fade; i++) {
      const w = i / fade;
      out[i] *= w;
      out[out.length - 1 - i] *= w;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.looperGain);
    src.start();
    this.looperSource = src;
  }

  public syncTracks(tracks: TrackModel[], bpm: number): void {
    this.latestTracks = tracks;
    this.bpm = bpm;
    this.drums.setBpm(bpm);
    const ctx = this.ensureContext();
    const hasSolo = tracks.some((t) => t.solo);
    const keepIds = new Set(tracks.map((t) => t.id));

    for (const [id, graph] of this.trackGraphs.entries()) {
      if (!keepIds.has(id)) {
        graph.fxNodes.forEach((f) => f.node.dispose());
        try {
          graph.input.disconnect();
          graph.chainGate.disconnect();
          graph.postFx.disconnect();
          graph.panner.disconnect();
          graph.volGain.disconnect();
          graph.analyser.disconnect();
        } catch { /* noop */ }
        this.trackGraphs.delete(id);
      }
    }

    for (const tr of tracks) {
      let graph = this.trackGraphs.get(tr.id);
      if (!graph) {
        const input = ctx.createGain();
        const chainGate = ctx.createGain();
        const postFx = ctx.createGain();
        const panner = ctx.createStereoPanner();
        const volGain = ctx.createGain();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;

        input.connect(chainGate);
        chainGate.connect(postFx);
        postFx.connect(panner);
        panner.connect(volGain);
        volGain.connect(analyser);
        analyser.connect(this.masterGain!);

        graph = { input, chainGate, fxNodes: [], postFx, panner, volGain, analyser };
        this.trackGraphs.set(tr.id, graph);
      }

      const structureChanged =
        graph.fxNodes.length !== tr.effects.length ||
        graph.fxNodes.some((n, idx) => n.id !== tr.effects[idx].id || n.slug !== tr.effects[idx].slug);

      if (structureChanged) {
        const t = ctx.currentTime;
        graph.postFx.gain.cancelScheduledValues(t);
        graph.postFx.gain.setValueAtTime(0.0001, t);

        try { graph.chainGate.disconnect(); } catch { /* noop */ }
        graph.fxNodes.forEach((f) => f.node.dispose());
        graph.fxNodes = [];

        let cursor: AudioNode = graph.chainGate;
        for (const fx of tr.effects) {
          const live = createLiveEffectNode(ctx, fx, bpm);
          cursor.connect(live.input);
          cursor = live.output;
          graph.fxNodes.push({ id: fx.id, slug: fx.slug, node: live });
        }
        cursor.connect(graph.postFx);
        graph.postFx.gain.setTargetAtTime(1.0, t + 0.008, 0.014);
      }

      tr.effects.forEach((fx, idx) => {
        const entry = graph!.fxNodes[idx];
        if (entry) entry.node.update(fx.params, bpm, tr.fxBypassAll || fx.bypass);
      });

      const audible = !tr.muted && (!hasSolo || tr.solo);
      const t = ctx.currentTime;
      graph.volGain.gain.setTargetAtTime(audible ? tr.volume : 0, t, 0.015);
      graph.panner.pan.setTargetAtTime(tr.pan, t, 0.015);
    }

    const monTrack = tracks.find((t) => t.monitor && t.armed) || tracks.find((t) => t.monitor);
    this.routeMicToTrack(monTrack ? monTrack.id : null);
  }

  public async decodeUploadedFile(file: File): Promise<{
    buffer: AudioBuffer;
    peaks: number[];
    durationSec: number;
    format: string;
  }> {
    const ctx = this.ensureContext();
    const arrayBuffer = await file.arrayBuffer();
    const ext = (file.name.split('.').pop() || 'audio').toUpperCase();

    const decodeCompat = (ab: ArrayBuffer): Promise<AudioBuffer> =>
      new Promise((resolve, reject) => {
        try {
          const maybePromise = ctx.decodeAudioData(
            ab.slice(0),
            (decoded) => resolve(decoded),
            (err) => reject(err || new Error('Audio decode failed'))
          );
          if (maybePromise && typeof maybePromise.then === 'function') {
            maybePromise.then(resolve).catch(reject);
          }
        } catch (e) {
          reject(e);
        }
      });

    const buffer = await decodeCompat(arrayBuffer);
    return { buffer, peaks: extractWaveformPeaks(buffer, 140), durationSec: buffer.duration, format: ext };
  }

  public playGuitarNoteOnTrack(trackId: string, midi: number, durationSec = 1.6, palmMute = false): void {
    const ctx = this.ensureContext();
    const g = this.trackGraphs.get(trackId);
    if (!g) return;
    playGuitarNote(ctx, g.input, midi, durationSec, 0.9, palmMute);
  }

  public playReferenceTone(hz: number): void {
    const ctx = this.ensureContext();
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = hz;
    const t = ctx.currentTime;
    env.gain.setValueAtTime(0.001, t);
    env.gain.linearRampToValueAtTime(0.28, t + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0008, t + 1.5);
    osc.connect(env);
    env.connect(this.masterGain!);
    osc.start(t);
    osc.stop(t + 1.55);
  }

  public startAuditionRiff(trackId: string, riff: AuditionRiff): void {
    this.stopAuditionRiff();
    const ctx = this.ensureContext();
    this.riffActiveId = riff.id;
    const secPerBeat = 60 / riff.bpm;
    const loopDurMs = riff.loopBeats * secPerBeat * 1000;

    const scheduleLoop = () => {
      const g = this.trackGraphs.get(trackId);
      if (!g) return;
      const baseTime = ctx.currentTime + 0.05;
      for (const ev of riff.events) {
        const startTime = baseTime + ev.beat * secPerBeat;
        ev.midi.forEach((m, i) => {
          playGuitarNote(ctx, g.input, m, ev.duration * secPerBeat, ev.velocity, Boolean(ev.palmMute), startTime + i * 0.011);
        });
      }
    };

    scheduleLoop();
    this.riffTimer = setInterval(scheduleLoop, loopDurMs);
  }

  public stopAuditionRiff(): void {
    if (this.riffTimer) {
      clearInterval(this.riffTimer);
      this.riffTimer = null;
    }
    this.riffActiveId = null;
  }

  public startPlayback(tracks: TrackModel[], offsetSec: number): void {
    this.stopPlayback();
    const ctx = this.ensureContext();
    this.syncTracks(tracks, this.bpm);

    const startOff = this.loopEnabled && offsetSec >= this.loopB ? this.loopA : Math.max(0, offsetSec);
    this.playing = true;
    this.playStartOffsetSec = startOff;
    this.playStartCtxTime = ctx.currentTime + 0.03;

    for (const tr of tracks) {
      const graph = this.trackGraphs.get(tr.id);
      if (!graph) continue;
      for (const reg of tr.regions) {
        const regEnd = reg.startSec + reg.durationSec;
        if (regEnd <= startOff) continue;

        const src = ctx.createBufferSource();
        src.buffer = reg.buffer;
        src.playbackRate.value = this.playbackRate;
        src.connect(graph.input);

        if (reg.startSec >= startOff) {
          src.start(this.playStartCtxTime + (reg.startSec - startOff) / this.playbackRate, 0);
        } else {
          src.start(this.playStartCtxTime, startOff - reg.startSec);
        }
        this.activeSources.push(src);
      }
    }

    this.metroBeatIndex = Math.floor(startOff / (60 / this.bpm));
    this.metroNextBeatTime = this.playStartCtxTime;
    this.metroTimer = setInterval(() => {
      if (!this.playing || !this.ctx) return;
      const secPerBeat = 60 / (this.bpm * this.playbackRate);
      while (this.metroNextBeatTime < this.ctx.currentTime + 0.12) {
        if (this.metronomeOn) this.scheduleClick(this.metroNextBeatTime, this.metroBeatIndex % 4 === 0);
        this.metroNextBeatTime += secPerBeat;
        this.metroBeatIndex++;
      }
    }, 35);

    this.loopWatchTimer = setInterval(() => {
      if (!this.playing || !this.loopEnabled || this.loopB <= this.loopA + 0.4) return;
      const cur = this.getCurrentPlayheadSec();
      if (cur >= this.loopB) {
        this.startPlayback(this.latestTracks, this.loopA);
      }
    }, 45);
  }

  private scheduleClick(when: number, accent: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = accent ? 1320 : 880;
    env.gain.setValueAtTime(accent ? 0.35 : 0.2, when);
    env.gain.exponentialRampToValueAtTime(0.001, when + 0.045);
    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(when);
    osc.stop(when + 0.05);
  }

  public stopPlayback(): void {
    this.playing = false;
    for (const s of this.activeSources) {
      try { s.stop(); s.disconnect(); } catch { /* noop */ }
    }
    this.activeSources = [];
    if (this.metroTimer) { clearInterval(this.metroTimer); this.metroTimer = null; }
    if (this.loopWatchTimer) { clearInterval(this.loopWatchTimer); this.loopWatchTimer = null; }
  }

  public getCurrentPlayheadSec(): number {
    if (!this.playing || !this.ctx) return this.playStartOffsetSec;
    return Math.max(0, this.playStartOffsetSec + (this.ctx.currentTime - this.playStartCtxTime) * this.playbackRate);
  }

  public async startRecording(trackId: string, startSec: number): Promise<{ ok: boolean; error?: string }> {
    const mic = await this.enableMicInput();
    if (!mic.ok || !this.ctx || !this.inputTrimGain) return mic;

    this.recChunks = [];
    this.recStartSec = startSec;
    this.recTrackId = trackId;
    this.isRecording = true;

    const proc = this.ctx.createScriptProcessor(2048, 1, 1);
    const silent = this.ctx.createGain();
    silent.gain.value = 0;

    proc.onaudioprocess = (ev) => {
      if (!this.isRecording) return;
      this.recChunks.push(new Float32Array(ev.inputBuffer.getChannelData(0)));
    };

    this.inputTrimGain.connect(proc);
    proc.connect(silent);
    silent.connect(this.ctx.destination);
    this.recProcessor = proc;
    return { ok: true };
  }

  public stopRecording(): { trackId: string; region: AudioRegion } | null {
    if (!this.isRecording || !this.ctx || !this.recTrackId) return null;
    this.isRecording = false;
    try {
      this.inputTrimGain?.disconnect(this.recProcessor!);
      this.recProcessor?.disconnect();
    } catch { /* noop */ }
    this.recProcessor = null;

    const totalLen = this.recChunks.reduce((acc, c) => acc + c.length, 0);
    if (totalLen < 512) {
      this.recChunks = [];
      return null;
    }

    const buf = this.ctx.createBuffer(1, totalLen, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    let offset = 0;
    for (const chunk of this.recChunks) {
      ch.set(chunk, offset);
      offset += chunk.length;
    }
    this.recChunks = [];

    const region: AudioRegion = {
      id: `rec_${Date.now()}`,
      name: 'Guitar DI Take',
      startSec: this.recStartSec,
      durationSec: buf.duration,
      buffer: buf,
      peaks: extractWaveformPeaks(buf, 120),
      sourceFormat: 'DI',
    };
    const trackId = this.recTrackId;
    this.recTrackId = null;
    return { trackId, region };
  }

  public getTunerReading(): TunerReading | null {
    if (!this.tunerAnalyser || !this.ctx) return null;
    this.tunerAnalyser.getFloatTimeDomainData(this.tunerTimeBuf);
    return detectPitch(this.tunerTimeBuf, this.ctx.sampleRate);
  }

  public getLiveLevels(): { inputPeak: number; inputClip: boolean; masterPeak: number; gateOpen: boolean } {
    let inputPeak = 0;
    if (this.inputMeterAnalyser) {
      this.inputMeterAnalyser.getFloatTimeDomainData(this.inputTimeBuf);
      for (let i = 0; i < this.inputTimeBuf.length; i++) {
        const a = Math.abs(this.inputTimeBuf[i]);
        if (a > inputPeak) inputPeak = a;
      }
    }

    let masterPeak = 0;
    if (this.masterAnalyser) {
      this.masterAnalyser.getFloatTimeDomainData(this.masterTimeBuf);
      for (let i = 0; i < this.masterTimeBuf.length; i++) {
        const a = Math.abs(this.masterTimeBuf[i]);
        if (a > masterPeak) masterPeak = a;
      }
    }

    return {
      inputPeak: Math.min(1, inputPeak * 1.15),
      inputClip: inputPeak > 0.94,
      masterPeak: Math.min(1, masterPeak * 1.15),
      gateOpen: this.inputGateOpen,
    };
  }

  public async exportMixdownWav(tracks: TrackModel[], bpm: number): Promise<Blob> {
    const hasSolo = tracks.some((t) => t.solo);
    let maxEndSec = 0;
    for (const tr of tracks) {
      const audible = !tr.muted && (!hasSolo || tr.solo);
      if (!audible) continue;
      for (const r of tr.regions) maxEndSec = Math.max(maxEndSec, r.startSec + r.durationSec);
    }
    if (maxEndSec <= 0.1) {
      throw new Error('Add or record at least one audio region (or upload a .flac/.wav file) before exporting.');
    }

    const sr = 44100;
    const totalSec = maxEndSec + 1.8;
    const OfflineAC =
      window.OfflineAudioContext ||
      (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
    const offline = new OfflineAC(2, Math.ceil(totalSec * sr), sr);

    const masterGain = offline.createGain();
    masterGain.gain.value = 0.85;
    const limiter = offline.createDynamicsCompressor();
    limiter.threshold.value = -2.5;
    limiter.ratio.value = 20;
    masterGain.connect(limiter);
    limiter.connect(offline.destination);

    const toDispose: LiveEffectNode[] = [];
    for (const tr of tracks) {
      const audible = !tr.muted && (!hasSolo || tr.solo);
      if (!audible || tr.regions.length === 0) continue;

      const trIn = offline.createGain();
      let cursor: AudioNode = trIn;
      for (const fx of tr.effects) {
        const node = createLiveEffectNode(offline, fx, bpm);
        node.update(fx.params, bpm, tr.fxBypassAll || fx.bypass);
        cursor.connect(node.input);
        cursor = node.output;
        toDispose.push(node);
      }
      const panner = offline.createStereoPanner();
      panner.pan.value = tr.pan;
      const vol = offline.createGain();
      vol.gain.value = tr.volume;

      cursor.connect(panner);
      panner.connect(vol);
      vol.connect(masterGain);

      for (const reg of tr.regions) {
        const src = offline.createBufferSource();
        src.buffer = reg.buffer;
        src.connect(trIn);
        src.start(reg.startSec);
      }
    }

    const rendered = await offline.startRendering();
    toDispose.forEach((n) => n.dispose());
    return encodeWav16(rendered);
  }
}

export const studioEngine = new StudioAudioEngine();
