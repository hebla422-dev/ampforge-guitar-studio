import { ChainEffectInstance } from './catalog';
import { createLiveEffectNode, LiveEffectNode } from './dspNodes';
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

interface TrackAudioGraph {
  input: GainNode;
  fxNodes: { id: string; slug: string; node: LiveEffectNode }[];
  postFx: GainNode;
  panner: StereoPannerNode;
  volGain: GainNode;
  analyser: AnalyserNode;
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

export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private masterAnalyser: AnalyserNode | null = null;
  private tunerAnalyser: AnalyserNode | null = null;

  private trackGraphs = new Map<string, TrackAudioGraph>();
  private activeSources: AudioBufferSourceNode[] = [];

  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private micRouterGain: GainNode | null = null;
  private monitoredTrackId: string | null = null;

  private recProcessor: ScriptProcessorNode | null = null;
  private recChunks: Float32Array[] = [];
  private recStartSec = 0;
  private recTrackId: string | null = null;
  private isRecording = false;

  private playing = false;
  private playStartCtxTime = 0;
  private playStartOffsetSec = 0;
  private bpm = 120;
  private metronomeOn = false;
  private metroTimer: ReturnType<typeof setInterval> | null = null;
  private metroNextBeatTime = 0;
  private metroBeatIndex = 0;

  private riffTimer: ReturnType<typeof setInterval> | null = null;
  private riffActiveId: string | null = null;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.88;

      this.masterLimiter = this.ctx.createDynamicsCompressor();
      this.masterLimiter.threshold.value = -1.5;
      this.masterLimiter.knee.value = 3;
      this.masterLimiter.ratio.value = 18;
      this.masterLimiter.attack.value = 0.002;
      this.masterLimiter.release.value = 0.08;

      this.masterAnalyser = this.ctx.createAnalyser();
      this.masterAnalyser.fftSize = 1024;
      this.masterAnalyser.smoothingTimeConstant = 0.78;

      this.tunerAnalyser = this.ctx.createAnalyser();
      this.tunerAnalyser.fftSize = 2048;

      this.masterGain.connect(this.masterLimiter);
      this.masterLimiter.connect(this.masterAnalyser);
      this.masterAnalyser.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setBpm(bpm: number): void {
    this.bpm = Math.max(40, Math.min(260, bpm));
  }

  public setMetronome(enabled: boolean): void {
    this.metronomeOn = enabled;
  }

  public setMasterVolume(vol: number): void {
    const ctx = this.ensureContext();
    this.masterGain?.gain.setTargetAtTime(Math.max(0, Math.min(1.5, vol)), ctx.currentTime, 0.015);
  }

  public syncTracks(tracks: TrackModel[], bpm: number): void {
    this.bpm = bpm;
    const ctx = this.ensureContext();
    const hasSolo = tracks.some((t) => t.solo);
    const keepIds = new Set(tracks.map((t) => t.id));

    for (const [id, graph] of this.trackGraphs.entries()) {
      if (!keepIds.has(id)) {
        graph.fxNodes.forEach((f) => f.node.dispose());
        try {
          graph.input.disconnect();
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
        const postFx = ctx.createGain();
        const panner = ctx.createStereoPanner();
        const volGain = ctx.createGain();
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;

        input.connect(postFx);
        postFx.connect(panner);
        panner.connect(volGain);
        volGain.connect(analyser);
        analyser.connect(this.masterGain!);

        graph = { input, fxNodes: [], postFx, panner, volGain, analyser };
        this.trackGraphs.set(tr.id, graph);
      }

      const structureChanged =
        graph.fxNodes.length !== tr.effects.length ||
        graph.fxNodes.some((n, idx) => n.id !== tr.effects[idx].id || n.slug !== tr.effects[idx].slug);

      if (structureChanged) {
        try { graph.input.disconnect(); } catch { /* noop */ }
        graph.fxNodes.forEach((f) => f.node.dispose());
        graph.fxNodes = [];

        let cursor: AudioNode = graph.input;
        for (const fx of tr.effects) {
          const live = createLiveEffectNode(ctx, fx, bpm);
          cursor.connect(live.input);
          cursor = live.output;
          graph.fxNodes.push({ id: fx.id, slug: fx.slug, node: live });
        }
        cursor.connect(graph.postFx);
      }

      tr.effects.forEach((fx, idx) => {
        const entry = graph!.fxNodes[idx];
        if (entry) {
          entry.node.update(fx.params, bpm, tr.fxBypassAll || fx.bypass);
        }
      });

      const audible = !tr.muted && (!hasSolo || tr.solo);
      const t = ctx.currentTime;
      graph.volGain.gain.setTargetAtTime(audible ? tr.volume : 0, t, 0.015);
      graph.panner.pan.setTargetAtTime(tr.pan, t, 0.015);
    }

    const monTrack = tracks.find((t) => t.monitor && t.armed) || tracks.find((t) => t.monitor);
    this.routeMicToTrack(monTrack ? monTrack.id : null);
  }

  public async enableMicInput(): Promise<{ ok: boolean; error?: string }> {
    const ctx = this.ensureContext();
    if (this.micStream) return { ok: true };
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
        },
        video: false,
      });
      this.micStream = stream;
      this.micSource = ctx.createMediaStreamSource(stream);
      this.micRouterGain = ctx.createGain();
      this.micRouterGain.gain.value = 1.0;

      this.micSource.connect(this.micRouterGain);
      if (this.tunerAnalyser) {
        this.micSource.connect(this.tunerAnalyser);
      }
      if (this.monitoredTrackId) {
        this.routeMicToTrack(this.monitoredTrackId);
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Microphone permission denied' };
    }
  }

  public disableMicInput(): void {
    try {
      this.micRouterGain?.disconnect();
      this.micSource?.disconnect();
    } catch { /* noop */ }
    if (this.micStream) {
      this.micStream.getTracks().forEach((t) => t.stop());
    }
    this.micStream = null;
    this.micSource = null;
    this.micRouterGain = null;
  }

  public hasMicInput(): boolean {
    return this.micStream !== null;
  }

  private routeMicToTrack(trackId: string | null): void {
    this.monitoredTrackId = trackId;
    if (!this.micRouterGain) return;
    try { this.micRouterGain.disconnect(); } catch { /* noop */ }
    if (trackId) {
      const g = this.trackGraphs.get(trackId);
      if (g) {
        this.micRouterGain.connect(g.input);
      }
    }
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
    const peaks = extractWaveformPeaks(buffer, 140);
    return {
      buffer,
      peaks,
      durationSec: buffer.duration,
      format: ext,
    };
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
          playGuitarNote(
            ctx,
            g.input,
            m,
            ev.duration * secPerBeat,
            ev.velocity,
            Boolean(ev.palmMute),
            startTime + i * 0.011
          );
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

  public getActiveRiffId(): string | null {
    return this.riffActiveId;
  }

  public startPlayback(tracks: TrackModel[], offsetSec: number): void {
    this.stopPlayback();
    const ctx = this.ensureContext();
    this.syncTracks(tracks, this.bpm);

    this.playing = true;
    this.playStartOffsetSec = Math.max(0, offsetSec);
    this.playStartCtxTime = ctx.currentTime + 0.03;

    for (const tr of tracks) {
      const graph = this.trackGraphs.get(tr.id);
      if (!graph) continue;
      for (const reg of tr.regions) {
        const regEnd = reg.startSec + reg.durationSec;
        if (regEnd <= offsetSec) continue;

        const src = ctx.createBufferSource();
        src.buffer = reg.buffer;
        src.connect(graph.input);

        if (reg.startSec >= offsetSec) {
          const when = this.playStartCtxTime + (reg.startSec - offsetSec);
          src.start(when, 0);
        } else {
          const skip = offsetSec - reg.startSec;
          src.start(this.playStartCtxTime, skip);
        }
        this.activeSources.push(src);
      }
    }

    this.metroBeatIndex = Math.floor(offsetSec / (60 / this.bpm));
    this.metroNextBeatTime = this.playStartCtxTime;
    this.metroTimer = setInterval(() => {
      if (!this.playing || !this.ctx) return;
      const secPerBeat = 60 / this.bpm;
      while (this.metroNextBeatTime < this.ctx.currentTime + 0.12) {
        if (this.metronomeOn) {
          this.scheduleClick(this.metroNextBeatTime, this.metroBeatIndex % 4 === 0);
        }
        this.metroNextBeatTime += secPerBeat;
        this.metroBeatIndex++;
      }
    }, 35);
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
    if (this.metroTimer) {
      clearInterval(this.metroTimer);
      this.metroTimer = null;
    }
  }

  public getCurrentPlayheadSec(): number {
    if (!this.playing || !this.ctx) return this.playStartOffsetSec;
    return Math.max(0, this.playStartOffsetSec + (this.ctx.currentTime - this.playStartCtxTime));
  }

  public async startRecording(trackId: string, startSec: number): Promise<{ ok: boolean; error?: string }> {
    const mic = await this.enableMicInput();
    if (!mic.ok || !this.ctx || !this.micSource) return mic;

    this.recChunks = [];
    this.recStartSec = startSec;
    this.recTrackId = trackId;
    this.isRecording = true;

    const proc = this.ctx.createScriptProcessor(2048, 1, 1);
    const silent = this.ctx.createGain();
    silent.gain.value = 0;

    proc.onaudioprocess = (ev) => {
      if (!this.isRecording) return;
      const inputData = ev.inputBuffer.getChannelData(0);
      this.recChunks.push(new Float32Array(inputData));
    };

    this.micSource.connect(proc);
    proc.connect(silent);
    silent.connect(this.ctx.destination);
    this.recProcessor = proc;
    return { ok: true };
  }

  public stopRecording(): { trackId: string; region: AudioRegion } | null {
    if (!this.isRecording || !this.ctx || !this.recTrackId) return null;
    this.isRecording = false;
    try {
      this.micSource?.disconnect(this.recProcessor!);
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
      name: `Guitar Take`,
      startSec: this.recStartSec,
      durationSec: buf.duration,
      buffer: buf,
      peaks: extractWaveformPeaks(buf, 120),
      sourceFormat: 'REC',
    };
    const trackId = this.recTrackId;
    this.recTrackId = null;
    return { trackId, region };
  }

  public getTunerReading(): TunerReading | null {
    if (!this.tunerAnalyser || !this.ctx) return null;
    const buf = new Float32Array(this.tunerAnalyser.fftSize);
    this.tunerAnalyser.getFloatTimeDomainData(buf);
    return detectPitch(buf, this.ctx.sampleRate);
  }

  public getMasterMeterAndSpectrum(): { level: number; spectrum: Uint8Array } {
    if (!this.masterAnalyser) {
      return { level: 0, spectrum: new Uint8Array(64) };
    }
    const timeBuf = new Float32Array(this.masterAnalyser.fftSize);
    this.masterAnalyser.getFloatTimeDomainData(timeBuf);
    let peak = 0;
    for (let i = 0; i < timeBuf.length; i++) {
      const a = Math.abs(timeBuf[i]);
      if (a > peak) peak = a;
    }
    const spec = new Uint8Array(this.masterAnalyser.frequencyBinCount);
    this.masterAnalyser.getByteFrequencyData(spec);
    return { level: Math.min(1, peak * 1.15), spectrum: spec };
  }

  public getTrackLevel(trackId: string): number {
    const g = this.trackGraphs.get(trackId);
    if (!g) return 0;
    const buf = new Float32Array(g.analyser.fftSize);
    g.analyser.getFloatTimeDomainData(buf);
    let peak = 0;
    for (let i = 0; i < buf.length; i++) {
      const a = Math.abs(buf[i]);
      if (a > peak) peak = a;
    }
    return Math.min(1, peak * 1.2);
  }

  public async exportMixdownWav(tracks: TrackModel[], bpm: number): Promise<Blob> {
    const hasSolo = tracks.some((t) => t.solo);
    let maxEndSec = 0;
    for (const tr of tracks) {
      const audible = !tr.muted && (!hasSolo || tr.solo);
      if (!audible) continue;
      for (const r of tr.regions) {
        maxEndSec = Math.max(maxEndSec, r.startSec + r.durationSec);
      }
    }
    if (maxEndSec <= 0.1) {
      throw new Error('Add or record at least one audio region (or upload a .flac/.wav file) before exporting.');
    }

    const sr = 44100;
    const totalSec = maxEndSec + 1.8;
    const OfflineAC = window.OfflineAudioContext || (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
    const offline = new OfflineAC(2, Math.ceil(totalSec * sr), sr);

    const masterGain = offline.createGain();
    masterGain.gain.value = 0.88;
    const limiter = offline.createDynamicsCompressor();
    limiter.threshold.value = -1.5;
    limiter.ratio.value = 18;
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
