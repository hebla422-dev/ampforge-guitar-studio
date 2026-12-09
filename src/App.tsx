import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Circle,
  Disc,
  Download,
  FolderOpen,
  Guitar,
  Headphones,
  Layers,
  Maximize2,
  Mic,
  Music,
  Pause,
  Play,
  Plus,
  Power,
  Radio,
  Repeat,
  RotateCcw,
  Save,
  Sliders,
  Speaker,
  Square,
  Trash2,
  Upload,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  AMP_MODELS,
  ChainEffectInstance,
  createEffectInstance,
  FACTORY_PRESETS,
  RigPreset,
} from './audio/catalog';
import { DspQuality, getDspQuality } from './audio/dspNodes';
import { DRUM_PATTERNS } from './audio/drumMachine';
import { AuditionRiff } from './audio/guitarSynth';
import {
  AudioInputDeviceOption,
  AudioRegion,
  InputGatePreset,
  InputRigSettings,
  LatencyInfo,
  LooperState,
  saveBlobToDevice,
  studioEngine,
  TrackModel,
} from './audio/studioEngine';
import { AddFxModal } from './components/AddFxModal';
import { FretboardBar } from './components/FretboardBar';
import { PedalCard } from './components/PedalCard';
import { TunerModal } from './components/TunerModal';

const MAX_FX_PER_CHAIN = 16;
const PX_PER_SEC = 28;
const CUSTOM_PRESETS_KEY = 'ampforge_custom_presets_v1';
const SESSION_SAVE_KEY = 'ampforge_studio_session_v3';
const TRACK_COLORS = ['#f97316', '#3b82f6', '#22c55e', '#a855f7', '#ec4899', '#06b6d4'];

function instantiatePreset(preset: RigPreset): ChainEffectInstance[] {
  return preset.effects.map((fx) => createEffectInstance(fx.slug, fx.params, fx.bypass));
}

function loadCustomPresets(): RigPreset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

interface SavedSession {
  bpm: number;
  inputSettings: InputRigSettings;
  tracks: Omit<TrackModel, 'regions'>[];
}

function loadSavedSession(): SavedSession | null {
  try {
    const raw = localStorage.getItem(SESSION_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedSession;
    if (!parsed || !Array.isArray(parsed.tracks) || parsed.tracks.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

function formatTime(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

export const App: React.FC = () => {
  const saved = useRef<SavedSession | null>(loadSavedSession()).current;

  const [tracks, setTracks] = useState<TrackModel[]>(() => {
    if (saved) {
      return saved.tracks.map((t) => ({ ...t, regions: [] }));
    }
    return [
      {
        id: 'track_guitar_1',
        name: 'Guitar Rig 1',
        kind: 'guitar',
        color: '#f97316',
        volume: 0.9,
        pan: 0,
        muted: false,
        solo: false,
        armed: true,
        monitor: true,
        fxBypassAll: false,
        presetName: FACTORY_PRESETS[6].name,
        effects: instantiatePreset(FACTORY_PRESETS[6]),
        regions: [],
      },
      {
        id: 'track_backing_1',
        name: 'Uploaded Music / FLAC',
        kind: 'backing',
        color: '#3b82f6',
        volume: 0.85,
        pan: 0,
        muted: false,
        solo: false,
        armed: false,
        monitor: false,
        fxBypassAll: false,
        presetName: 'Clean Direct',
        effects: [],
        regions: [],
      },
    ];
  });

  const [selectedTrackId, setSelectedTrackId] = useState<string>(() => tracks[0]?.id || 'track_guitar_1');
  const [bpm, setBpm] = useState<number>(() => saved?.bpm || 120);
  const [metronomeOn, setMetronomeOn] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [playheadSec, setPlayheadSec] = useState<number>(0);

  const [micActive, setMicActive] = useState<boolean>(false);
  const [panicMuted, setPanicMuted] = useState<boolean>(false);
  const [audioInputs, setAudioInputs] = useState<AudioInputDeviceOption[]>([]);
  const [inputRig, setInputRig] = useState<InputRigSettings>(() => {
    const base = saved?.inputSettings || studioEngine.getInputSettings();
    studioEngine.updateInputSettings(base);
    return base;
  });
  const [dspQuality, setDspQualityState] = useState<DspQuality>(() => getDspQuality());
  const [latencyInfo, setLatencyInfo] = useState<LatencyInfo>(() => studioEngine.getLatencyInfo());

  const [showPracticeBar, setShowPracticeBar] = useState<boolean>(false);
  const [drumsRunning, setDrumsRunning] = useState<boolean>(false);
  const [drumPattern, setDrumPattern] = useState<string>('rock');
  const [drumVol, setDrumVol] = useState<number>(0.55);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [loopEnabled, setLoopEnabled] = useState<boolean>(false);
  const [loopA, setLoopA] = useState<number>(0);
  const [loopB, setLoopB] = useState<number>(8);

  const [looperState, setLooperState] = useState<LooperState>('empty');
  const [looperLayers, setLooperLayers] = useState<number>(0);
  const [looperDurSec, setLooperDurSec] = useState<number>(0);

  const [stageMode, setStageMode] = useState<boolean>(false);
  const [rigSnapA, setRigSnapA] = useState<ChainEffectInstance[] | null>(null);
  const [rigSnapB, setRigSnapB] = useState<ChainEffectInstance[] | null>(null);
  const [activeSnap, setActiveSnap] = useState<'A' | 'B' | null>(null);

  const [showAddFx, setShowAddFx] = useState<boolean>(false);
  const [showTuner, setShowTuner] = useState<boolean>(false);
  const [showFretboard, setShowFretboard] = useState<boolean>(false);
  const [activeRiffId, setActiveRiffId] = useState<string | null>(null);
  const [customPresets, setCustomPresets] = useState<RigPreset[]>(loadCustomPresets);
  const [exporting, setExporting] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'fx' | 'tracks'>('fx');

  const inputMeterBarRef = useRef<HTMLDivElement | null>(null);
  const inputClipLedRef = useRef<HTMLSpanElement | null>(null);
  const masterMeterBarRef = useRef<HTMLDivElement | null>(null);

  const uploadToTrackInputRef = useRef<HTMLInputElement | null>(null);
  const uploadNewBackingInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetTrackRef = useRef<string>('track_guitar_1');
  const importPresetInputRef = useRef<HTMLInputElement | null>(null);

  const selectedTrack = tracks.find((t) => t.id === selectedTrackId) || tracks[0];

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    studioEngine.setStatusListener((st) => {
      setMicActive(st.micLive);
      if (st.autoMuted) setPanicMuted(true);
      if (st.message) setToast(st.message);
      setLatencyInfo(studioEngine.getLatencyInfo());
    });
    studioEngine.setLooperListener((st, layers, dur) => {
      setLooperState(st);
      setLooperLayers(layers);
      setLooperDurSec(dur);
    });
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const payload: SavedSession = {
          bpm,
          inputSettings: inputRig,
          tracks: tracks.map(({ regions: _r, ...rest }) => rest),
        };
        localStorage.setItem(SESSION_SAVE_KEY, JSON.stringify(payload));
      } catch { /* ignore quota */ }
    }, 600);
    return () => clearTimeout(timer);
  }, [tracks, bpm, inputRig]);

  useEffect(() => {
    studioEngine.syncTracks(tracks, bpm);
  }, [tracks, bpm]);

  useEffect(() => {
    studioEngine.setMetronome(metronomeOn);
  }, [metronomeOn]);

  useEffect(() => {
    studioEngine.setLoop(loopEnabled, loopA, loopB);
  }, [loopEnabled, loopA, loopB]);

  useEffect(() => {
    let raf = 0;
    let lastMeterMs = 0;
    let lastPlayheadMs = 0;

    const tick = (now: number) => {
      if (now - lastMeterMs >= 42) {
        lastMeterMs = now;
        const { inputPeak, inputClip, masterPeak } = studioEngine.getLiveLevels();
        if (inputMeterBarRef.current) {
          inputMeterBarRef.current.style.width = `${Math.round(inputPeak * 100)}%`;
        }
        if (inputClipLedRef.current) {
          if (inputClip) inputClipLedRef.current.classList.add('clipping');
          else inputClipLedRef.current.classList.remove('clipping');
        }
        if (masterMeterBarRef.current) {
          masterMeterBarRef.current.style.width = `${Math.round(masterPeak * 100)}%`;
        }
      }
      if ((isPlaying || isRecording) && now - lastPlayheadMs >= 80) {
        lastPlayheadMs = now;
        setPlayheadSec(studioEngine.getCurrentPlayheadSec());
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, isRecording]);

  const updateTrack = useCallback((trackId: string, updater: (t: TrackModel) => TrackModel) => {
    setTracks((prev) => prev.map((t) => (t.id === trackId ? updater(t) : t)));
  }, []);

  const updateInputRig = (patch: Partial<InputRigSettings>) => {
    const next = { ...inputRig, ...patch };
    setInputRig(next);
    studioEngine.updateInputSettings(patch);
  };

  const handleToggleMic = async () => {
    studioEngine.ensureContext();
    if (micActive) {
      studioEngine.disableMicInput();
      setMicActive(false);
    } else {
      if (panicMuted) {
        studioEngine.setPanicMute(false);
        setPanicMuted(false);
      }
      const res = await studioEngine.enableMicInput(inputRig.deviceId);
      if (res.ok) {
        setMicActive(true);
        updateTrack(selectedTrack.id, (t) => ({ ...t, monitor: true, armed: true }));
        const list = await studioEngine.listAudioInputs();
        setAudioInputs(list);
        setLatencyInfo(studioEngine.getLatencyInfo());
      } else {
        notify(`iRig / Mic Error: ${res.error}`);
      }
    }
  };

  const handleTogglePanicMute = () => {
    const next = !panicMuted;
    setPanicMuted(next);
    studioEngine.setPanicMute(next);
    notify(next ? 'ALL AUDIO MUTED (Panic Mute ON)' : 'Audio Unmuted');
  };

  const handleChangeLatencyProfile = (q: DspQuality) => {
    setDspQualityState(q);
    studioEngine.setLatencyProfile(q, tracks);
    setLatencyInfo(studioEngine.getLatencyInfo());
    notify(
      q === 'ultra-low'
        ? 'Low-Latency Warm Mode ON (2x Oversample + 36dB/oct 0ms Cab)'
        : q === 'balanced'
        ? 'Balanced Mode (2x Oversampling + Fast IR Cab)'
        : 'Studio HQ Mode (4x Oversampling + Full IR Cab)'
    );
  };

  const handlePlayToggle = () => {
    studioEngine.ensureContext();
    if (isPlaying) {
      studioEngine.stopPlayback();
      setIsPlaying(false);
    } else {
      studioEngine.startPlayback(tracks, playheadSec);
      setIsPlaying(true);
    }
  };

  const handleStop = () => {
    studioEngine.stopPlayback();
    studioEngine.stopAuditionRiff();
    setActiveRiffId(null);
    if (isRecording) {
      const res = studioEngine.stopRecording();
      setIsRecording(false);
      if (res) {
        updateTrack(res.trackId, (t) => ({ ...t, regions: [...t.regions, res.region] }));
        notify(`Recorded ${res.region.durationSec.toFixed(1)}s guitar DI take`);
      }
    }
    setIsPlaying(false);
    setPlayheadSec(0);
  };

  const handleRecordToggle = async () => {
    studioEngine.ensureContext();
    if (isRecording) {
      const res = studioEngine.stopRecording();
      studioEngine.stopPlayback();
      setIsRecording(false);
      setIsPlaying(false);
      if (res) {
        updateTrack(res.trackId, (t) => ({ ...t, regions: [...t.regions, res.region] }));
        notify(`Saved ${res.region.durationSec.toFixed(1)}s dry DI take (you can swap amps anytime!)`);
      }
      return;
    }

    const armedTrack = tracks.find((t) => t.armed) || selectedTrack;
    const started = await studioEngine.startRecording(armedTrack.id, playheadSec);
    if (!started.ok) {
      notify(`Mic/iRig Error: ${started.error}`);
      return;
    }
    setMicActive(true);
    studioEngine.startPlayback(tracks, playheadSec);
    setIsPlaying(true);
    setIsRecording(true);
    notify(`Recording live DI onto "${armedTrack.name}"...`);
  };

  const handleAddTrack = (kind: 'guitar' | 'bass' | 'backing') => {
    const idx = tracks.length;
    const preset = kind === 'bass' ? FACTORY_PRESETS[FACTORY_PRESETS.length - 1] : kind === 'guitar' ? FACTORY_PRESETS[0] : null;
    const newTrack: TrackModel = {
      id: `track_${Date.now()}`,
      name: kind === 'guitar' ? `Guitar Track ${idx + 1}` : kind === 'bass' ? `Bass Rig ${idx + 1}` : `Music / FLAC ${idx + 1}`,
      kind,
      color: TRACK_COLORS[idx % TRACK_COLORS.length],
      volume: 0.88,
      pan: 0,
      muted: false,
      solo: false,
      armed: false,
      monitor: false,
      fxBypassAll: false,
      presetName: preset ? preset.name : 'Clean Direct',
      effects: preset ? instantiatePreset(preset) : [],
      regions: [],
    };
    setTracks((prev) => [...prev, newTrack]);
    setSelectedTrackId(newTrack.id);
    notify(`Added "${newTrack.name}"`);
  };

  const handleDeleteTrack = (trackId: string) => {
    if (tracks.length <= 1) {
      notify('Keep at least one track in the Studio');
      return;
    }
    const next = tracks.filter((t) => t.id !== trackId);
    setTracks(next);
    if (selectedTrackId === trackId) setSelectedTrackId(next[0].id);
  };

  const handleImportAudioFiles = async (files: FileList | null, targetTrackId: string | 'new-backing') => {
    if (!files || files.length === 0) return;
    studioEngine.ensureContext();

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        notify(`Decoding ${file.name}...`);
        const decoded = await studioEngine.decodeUploadedFile(file);
        const region: AudioRegion = {
          id: `reg_${Date.now()}_${i}`,
          name: file.name,
          startSec: 0,
          durationSec: decoded.durationSec,
          buffer: decoded.buffer,
          peaks: decoded.peaks,
          sourceFormat: decoded.format,
        };

        if (targetTrackId === 'new-backing') {
          const newTr: TrackModel = {
            id: `track_file_${Date.now()}_${i}`,
            name: file.name.replace(/\.[^/.]+$/, '').slice(0, 26),
            kind: 'backing',
            color: TRACK_COLORS[(tracks.length + i) % TRACK_COLORS.length],
            volume: 0.85,
            pan: 0,
            muted: false,
            solo: false,
            armed: false,
            monitor: false,
            fxBypassAll: false,
            presetName: 'Clean Direct',
            effects: [],
            regions: [region],
          };
          setTracks((prev) => [...prev, newTr]);
          setSelectedTrackId(newTr.id);
        } else {
          updateTrack(targetTrackId, (t) => ({ ...t, regions: [...t.regions, region] }));
        }
        notify(`Loaded ${decoded.format}: ${file.name} (${decoded.durationSec.toFixed(1)}s)`);
      } catch (err) {
        notify(`Could not decode "${file.name}": ${err instanceof Error ? err.message : 'Unsupported'}`);
      }
    }
  };

  const handleApplyPreset = (presetId: string) => {
    const all = [...FACTORY_PRESETS, ...customPresets];
    const preset = all.find((p) => p.id === presetId);
    if (!preset) return;
    updateTrack(selectedTrack.id, (t) => ({
      ...t,
      presetName: preset.name,
      effects: instantiatePreset(preset),
    }));
    notify(`Loaded rig preset: ${preset.name}`);
  };

  const handleQuickSwapAmp = (ampId: string) => {
    const amp = AMP_MODELS.find((a) => a.id === ampId);
    if (!amp) return;
    updateTrack(selectedTrack.id, (t) => {
      const idx = t.effects.findIndex((fx) => fx.slug === 'proAmpHead' || fx.slug === 'comboGuitarAmp');
      if (idx >= 0) {
        const copy = [...t.effects];
        copy[idx] = { ...copy[idx], params: { ...copy[idx].params, ampModel: ampId } };
        return { ...t, presetName: `Custom (${amp.name})`, effects: copy };
      }
      if (t.effects.length >= MAX_FX_PER_CHAIN) return t;
      const head = createEffectInstance('proAmpHead', { ampModel: ampId });
      return { ...t, presetName: `Custom (${amp.name})`, effects: [...t.effects, head] };
    });
    notify(`Amp -> ${amp.name}`);
  };

  const handleAddEffect = (slug: string) => {
    if (selectedTrack.effects.length >= MAX_FX_PER_CHAIN) {
      notify(`FX chain limit reached (${MAX_FX_PER_CHAIN} slots max per track)`);
      return;
    }
    const inst = createEffectInstance(slug);
    updateTrack(selectedTrack.id, (t) => ({ ...t, presetName: 'Custom Rig', effects: [...t.effects, inst] }));
  };

  const handleUpdateFxParam = useCallback((fxId: string, paramId: string, val: number | string | boolean) => {
    setTracks((prev) =>
      prev.map((t) =>
        t.id === selectedTrackId
          ? {
              ...t,
              effects: t.effects.map((fx) =>
                fx.id === fxId ? { ...fx, params: { ...fx.params, [paramId]: val } } : fx
              ),
            }
          : t
      )
    );
  }, [selectedTrackId]);

  const handleToggleFxBypass = useCallback((fxId: string) => {
    setTracks((prev) =>
      prev.map((t) =>
        t.id === selectedTrackId
          ? { ...t, effects: t.effects.map((fx) => (fx.id === fxId ? { ...fx, bypass: !fx.bypass } : fx)) }
          : t
      )
    );
  }, [selectedTrackId]);

  const handleMoveFx = useCallback((index: number, dir: -1 | 1) => {
    setTracks((prev) =>
      prev.map((t) => {
        if (t.id !== selectedTrackId) return t;
        const target = index + dir;
        if (target < 0 || target >= t.effects.length) return t;
        const arr = [...t.effects];
        const [moved] = arr.splice(index, 1);
        arr.splice(target, 0, moved);
        return { ...t, effects: arr };
      })
    );
  }, [selectedTrackId]);

  const handleDuplicateFx = useCallback((index: number) => {
    setTracks((prev) =>
      prev.map((t) => {
        if (t.id !== selectedTrackId || t.effects.length >= MAX_FX_PER_CHAIN) return t;
        const orig = t.effects[index];
        const dup = createEffectInstance(orig.slug, { ...orig.params }, orig.bypass);
        const arr = [...t.effects];
        arr.splice(index + 1, 0, dup);
        return { ...t, effects: arr };
      })
    );
  }, [selectedTrackId]);

  const handleRemoveFx = useCallback((fxId: string) => {
    setTracks((prev) =>
      prev.map((t) =>
        t.id === selectedTrackId ? { ...t, effects: t.effects.filter((fx) => fx.id !== fxId) } : t
      )
    );
  }, [selectedTrackId]);

  const handleAbSnapshot = (slot: 'A' | 'B') => {
    const snap = slot === 'A' ? rigSnapA : rigSnapB;
    if (!snap || activeSnap === slot) {
      const cloned = selectedTrack.effects.map((fx) => createEffectInstance(fx.slug, { ...fx.params }, fx.bypass));
      if (slot === 'A') setRigSnapA(cloned);
      else setRigSnapB(cloned);
      setActiveSnap(slot);
      notify(`Saved current rig into Snapshot ${slot}`);
    } else {
      const recalled = snap.map((fx) => createEffectInstance(fx.slug, { ...fx.params }, fx.bypass));
      updateTrack(selectedTrack.id, (t) => ({ ...t, effects: recalled, presetName: `Snapshot ${slot}` }));
      setActiveSnap(slot);
      notify(`Loaded Rig Snapshot ${slot}`);
    }
  };

  const handleSaveCustomPreset = () => {
    const name = window.prompt('Save current FX rig as preset name:', selectedTrack.presetName || 'My Guitar Rig');
    if (!name || !name.trim()) return;
    const newPreset: RigPreset = {
      id: `custom_${Date.now()}`,
      name: name.trim(),
      category: 'Custom',
      description: 'Saved user guitar rig',
      effects: selectedTrack.effects.map(({ slug, bypass, params }) => ({ slug, bypass, params: { ...params } })),
    };
    const updated = [...customPresets, newPreset];
    setCustomPresets(updated);
    try { localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(updated)); } catch { /* noop */ }
    updateTrack(selectedTrack.id, (t) => ({ ...t, presetName: newPreset.name }));
    notify(`Saved preset "${newPreset.name}"`);
  };

  const handleExportPresetJson = async () => {
    const payload: RigPreset = {
      id: `export_${Date.now()}`,
      name: selectedTrack.presetName || 'AmpForge Rig',
      category: 'Custom',
      description: 'Exported AmpForge Studio Guitar Rig',
      effects: selectedTrack.effects.map(({ slug, bypass, params }) => ({ slug, bypass, params })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const msg = await saveBlobToDevice(blob, `${payload.name.replace(/[^a-z0-9_-]/gi, '_')}.ampforge.json`, 'application/json');
    notify(msg);
  };

  const handleImportPresetJson = async (file: File | undefined) => {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as RigPreset;
      if (!parsed || !Array.isArray(parsed.effects)) throw new Error('Invalid preset file');
      const updated = [...customPresets, { ...parsed, id: `imp_${Date.now()}`, category: 'Custom' as const }];
      setCustomPresets(updated);
      try { localStorage.setItem(CUSTOM_PRESETS_KEY, JSON.stringify(updated)); } catch { /* noop */ }
      updateTrack(selectedTrack.id, (t) => ({
        ...t,
        presetName: parsed.name || 'Imported Rig',
        effects: instantiatePreset(parsed),
      }));
      notify(`Imported rig "${parsed.name}"`);
    } catch {
      notify('Invalid preset JSON file');
    }
  };

  const handleToggleRiff = (riff: AuditionRiff) => {
    studioEngine.ensureContext();
    if (activeRiffId === riff.id) {
      studioEngine.stopAuditionRiff();
      setActiveRiffId(null);
    } else {
      studioEngine.startAuditionRiff(selectedTrack.id, riff);
      setActiveRiffId(riff.id);
      notify(`Auditioning "${riff.name}" through "${selectedTrack.name}"`);
    }
  };

  const handleExportWav = async () => {
    setExporting(true);
    try {
      notify('Rendering 4x HQ studio WAV mixdown...');
      const blob = await studioEngine.exportMixdownWav(tracks, bpm);
      const msg = await saveBlobToDevice(blob, `AmpForge_Studio_Mix_${Date.now()}.wav`, 'audio/wav');
      notify(msg);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Mixdown export failed');
    } finally {
      setExporting(false);
    }
  };

  const currentAmpFx = selectedTrack.effects.find((fx) => fx.slug === 'proAmpHead' || fx.slug === 'comboGuitarAmp');
  const currentAmpId = currentAmpFx ? String(currentAmpFx.params.ampModel || '') : '';
  const maxTimelineSec = Math.max(45, ...tracks.flatMap((t) => t.regions.map((r) => r.startSec + r.durationSec + 8)));

  return (
    <div
      className={`studio-shell ${stageMode ? 'stage-mode' : ''}`}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files?.length) handleImportAudioFiles(e.dataTransfer.files, selectedTrack.id);
      }}
    >
      <input
        ref={uploadToTrackInputRef}
        type="file"
        multiple
        style={{ display: 'none' }}
        onChange={(e) => {
          handleImportAudioFiles(e.target.files, uploadTargetTrackRef.current);
          e.target.value = '';
        }}
      />
      <input
        ref={uploadNewBackingInputRef}
        type="file"
        accept=".flac,.wav,.mp3,.ogg,.m4a,.aac,.webm,audio/flac,audio/x-flac,audio/*"
        multiple
        style={{ display: 'none' }}
        onChange={(e) => {
          handleImportAudioFiles(e.target.files, 'new-backing');
          e.target.value = '';
        }}
      />
      <input
        ref={importPresetInputRef}
        type="file"
        accept=".json,application/json"
        style={{ display: 'none' }}
        onChange={(e) => {
          handleImportPresetJson(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      <header className="transport-bar">
        <div className="brand-group">
          <div className="brand-badge">AF</div>
          <div>
            <div className="brand-title">AmpForge v3</div>
            <div className="brand-sub">Studio Tone v3 • Ear-Safe • iRig • FLAC</div>
          </div>
        </div>

        <div className="transport-controls">
          <button className="btn btn-icon" onClick={handleStop} title="Stop & Rewind">
            <Square size={14} />
          </button>
          <button className={`btn ${isPlaying ? 'btn-green' : 'btn-primary'}`} onClick={handlePlayToggle}>
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <button className={`btn ${isRecording ? 'btn-red' : ''}`} onClick={handleRecordToggle}>
            <Circle size={12} fill={isRecording ? '#ef4444' : 'currentColor'} />
            {isRecording ? 'Stop' : 'Rec'}
          </button>

          <div className="readout-pill">
            <span>{formatTime(playheadSec)}</span>
            <span style={{ color: '#475569' }}>|</span>
            <input
              className="bpm-input"
              type="number"
              min={40}
              max={240}
              value={bpm}
              onChange={(e) => setBpm(Math.max(40, Math.min(240, Number(e.target.value) || 120)))}
            />
            <span style={{ fontSize: 10, color: '#94a3b8' }}>BPM</span>
          </div>

          <button className={`btn ${metronomeOn ? 'btn-amber' : ''}`} onClick={() => setMetronomeOn((v) => !v)}>
            <Activity size={13} /> Click
          </button>
        </div>

        <div className="transport-controls">
          <button className="btn" onClick={() => setShowTuner(true)}>
            <Radio size={13} color="#22c55e" /> Tuner
          </button>
          <button
            className={`btn ${showPracticeBar ? 'btn-cyan' : ''}`}
            onClick={() => setShowPracticeBar((v) => !v)}
            title="Drums, Guitar Looper, Song Vol, Speed & A-B Loop"
          >
            <Disc size={13} /> Jam / Loop
          </button>
          <button
            className="btn btn-amber"
            onClick={() => {
              uploadTargetTrackRef.current = selectedTrack.id;
              uploadToTrackInputRef.current?.click();
            }}
          >
            <Upload size={13} /> .FLAC
          </button>
          <button className={`btn ${showFretboard ? 'btn-green' : ''}`} onClick={() => setShowFretboard((v) => !v)}>
            <Guitar size={13} /> DI Riffs
          </button>
          <button
            className={`btn ${stageMode ? 'btn-primary' : ''}`}
            onClick={() => setStageMode((v) => !v)}
            title="Expand full-screen thumb-friendly phone pedalboard"
          >
            <Maximize2 size={13} /> Stage
          </button>
          <button className="btn" disabled={exporting} onClick={handleExportWav}>
            <Download size={13} /> {exporting ? '...' : 'WAV'}
          </button>
          <div className="meter-wrap hide-on-mobile" title="Master Output">
            <span style={{ fontSize: 10, fontWeight: 800, color: '#94a3b8' }}>OUT</span>
            <div className="vu-bar-bg">
              <div ref={masterMeterBarRef} className="vu-bar-fill" style={{ width: '0%' }} />
            </div>
          </div>
        </div>
      </header>

      <div className="irig-bar">
        <button
          className={`btn ${micActive ? 'btn-green' : 'btn-primary'}`}
          onClick={handleToggleMic}
          style={{ fontWeight: 800 }}
        >
          <Mic size={14} /> {micActive ? 'iRig LIVE: ON' : 'Connect iRig / Guitar'}
        </button>

        <button
          className={`btn ${panicMuted ? 'btn-red' : ''}`}
          onClick={handleTogglePanicMute}
          title="Instant Panic Mute (stops all output/feedback)"
        >
          <VolumeX size={13} /> {panicMuted ? 'MUTED' : 'Panic Mute'}
        </button>

        <div className="irig-group">
          <span className="irig-label">IN</span>
          <div className="vu-bar-bg" style={{ width: 54 }}>
            <div ref={inputMeterBarRef} className="vu-bar-fill" style={{ width: '0%' }} />
          </div>
          <span ref={inputClipLedRef} className="clip-led" title="Input Clip LED" />
          <span className="irig-label" style={{ color: '#fb923c' }}>
            {inputRig.inputGainDb >= 0 ? `+${inputRig.inputGainDb}` : inputRig.inputGainDb}dB
          </span>
          <input
            type="range"
            min={-12}
            max={24}
            step={1}
            value={inputRig.inputGainDb}
            onChange={(e) => updateInputRig({ inputGainDb: Number(e.target.value) })}
            style={{ width: 76, accentColor: '#ff5a36' }}
            title="iRig Input Gain Boost (-12dB to +24dB)"
          />
        </div>

        <div className="irig-group">
          <span className="irig-label" style={{ color: '#4ade80' }}>Master {Math.round(inputRig.masterVolume * 100)}%</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={inputRig.masterVolume}
            onChange={(e) => updateInputRig({ masterVolume: Number(e.target.value) })}
            style={{ width: 76, accentColor: '#22c55e' }}
            title="Ear-Safe Master Volume (brickwall limited at -2.6 dBFS max)"
          />
        </div>

        <div className="irig-group">
          <button
            className={`mini-btn ${inputRig.inputAutoLevel ? 'active-mon' : ''}`}
            onClick={() => updateInputRig({ inputAutoLevel: !inputRig.inputAutoLevel })}
            title="Smooth Optical Input Auto-Leveler (evens out quiet & loud guitar playing)"
          >
            Leveler {inputRig.inputAutoLevel ? 'ON' : 'OFF'}
          </button>
          <span className="irig-label">Expander</span>
          <select
            className="irig-select"
            value={inputRig.gatePreset}
            onChange={(e) => updateInputRig({ gatePreset: e.target.value as InputGatePreset })}
          >
            <option value="off">Off (Natural)</option>
            <option value="soft">Gentle (-62dB)</option>
            <option value="tight">Tight (-50dB)</option>
            <option value="metal">Metal (-40dB)</option>
          </select>
        </div>

        <div className="irig-group">
          <button
            className={`mini-btn ${inputRig.outputMode === 'headphones' ? 'active-mon' : ''}`}
            onClick={() => updateInputRig({ outputMode: 'headphones' })}
            title="Full Stereo Headphones Output"
          >
            <Headphones size={10} /> Phones
          </button>
          <button
            className={`mini-btn ${inputRig.outputMode === 'wired-speakers' ? 'active-s' : ''}`}
            onClick={() => updateInputRig({ outputMode: 'wired-speakers' })}
            title="Wired Speakers Mode (Anti-Feedback HPF + Fizz Tamer + Speaker Safe)"
          >
            <Speaker size={10} /> Wired Spk
          </button>
          <button
            className={`mini-btn ${inputRig.monoSum ? 'active-mon' : ''}`}
            onClick={() => updateInputRig({ monoSum: !inputRig.monoSum })}
            title="Mono Sum (ideal for single AUX wired speaker)"
          >
            Mono
          </button>
          <button
            className={`mini-btn ${inputRig.autoMuteOnUnplug ? 'active-m' : ''}`}
            onClick={() => updateInputRig({ autoMuteOnUnplug: !inputRig.autoMuteOnUnplug })}
            title="Auto-mute instantly if 3.5mm jack gets unplugged"
          >
            Safe Unplug
          </button>
        </div>

        <div className="irig-group">
          <Zap size={12} color="#4ade80" />
          <select
            className="irig-select"
            value={dspQuality}
            onChange={(e) => handleChangeLatencyProfile(e.target.value as DspQuality)}
            title="DSP Quality & Latency Profile"
          >
            <option value="ultra-low">Low-Latency (2x + 36dB Cab)</option>
            <option value="balanced">Balanced (2x + IR)</option>
            <option value="hq">Studio HQ (4x + IR)</option>
          </select>
          <span className="latency-pill">
            ~{latencyInfo.estTotalMs}ms • {(latencyInfo.sampleRate / 1000).toFixed(1)}kHz
          </span>
        </div>

        {audioInputs.length > 0 && (
          <div className="irig-group">
            <span className="irig-label">Jack</span>
            <select
              className="irig-select"
              value={inputRig.deviceId}
              onChange={(e) => updateInputRig({ deviceId: e.target.value })}
            >
              <option value="">Auto (iRig / Headset)</option>
              {audioInputs.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {showPracticeBar && (
        <div className="practice-bar">
          <div className="irig-group">
            <span className="irig-label" style={{ color: '#38bdf8' }}>Drums</span>
            <button
              className={`mini-btn ${drumsRunning ? 'active-mon' : ''}`}
              onClick={() => setDrumsRunning(studioEngine.toggleDrums(drumPattern))}
            >
              {drumsRunning ? 'Stop' : 'Play'}
            </button>
            <select
              className="irig-select"
              value={drumPattern}
              onChange={(e) => {
                setDrumPattern(e.target.value);
                studioEngine.setDrumPattern(e.target.value);
              }}
            >
              {DRUM_PATTERNS.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={drumVol}
              onChange={(e) => {
                const v = Number(e.target.value);
                setDrumVol(v);
                studioEngine.setDrumVolume(v);
              }}
              style={{ width: 58, accentColor: '#38bdf8' }}
              title="Drum Volume"
            />
          </div>

          <div className="irig-group">
            <span className="irig-label" style={{ color: '#f97316' }}>Looper</span>
            <button
              className={`mini-btn ${looperState === 'recording' || looperState === 'overdubbing' ? 'active-r' : looperState === 'playing' ? 'active-mon' : ''}`}
              onClick={() => studioEngine.triggerLooperAction(selectedTrack.id)}
            >
              {looperState === 'empty'
                ? '● Rec Loop'
                : looperState === 'recording'
                ? '■ Play Loop'
                : looperState === 'playing'
                ? '+ Overdub'
                : looperState === 'overdubbing'
                ? '✓ Commit'
                : '▶ Resume'}
            </button>
            {looperState !== 'empty' && (
              <>
                <button className="mini-btn" onClick={() => studioEngine.stopLooper()}>Stop</button>
                <button className="mini-btn" onClick={() => studioEngine.undoLooperLayer()} title="Undo last overdub">
                  <RotateCcw size={10} />
                </button>
                <button className="mini-btn" onClick={() => studioEngine.clearLooper()}>Clear</button>
                <span style={{ fontSize: 10, color: '#fdba74', fontFamily: 'monospace' }}>
                  {looperLayers}L {looperDurSec.toFixed(1)}s
                </span>
              </>
            )}
          </div>

          <div className="irig-group">
            <span className="irig-label" style={{ color: '#60a5fa' }}>Song Vol</span>
            <input
              type="range"
              min={0}
              max={1.2}
              step={0.05}
              value={tracks.find((t) => t.kind === 'backing')?.volume ?? 0.85}
              onChange={(e) => {
                const v = Number(e.target.value);
                setTracks((prev) => prev.map((t) => (t.kind === 'backing' ? { ...t, volume: v } : t)));
              }}
              style={{ width: 62, accentColor: '#60a5fa' }}
              title="Uploaded .FLAC Backing Song Volume"
            />
          </div>

          <div className="irig-group">
            <span className="irig-label" style={{ color: '#a855f7' }}>Speed {playbackSpeed.toFixed(2)}x</span>
            <input
              type="range"
              min={0.5}
              max={1.25}
              step={0.05}
              value={playbackSpeed}
              onChange={(e) => {
                const r = Number(e.target.value);
                setPlaybackSpeed(r);
                studioEngine.setPlaybackRate(r);
              }}
              style={{ width: 66, accentColor: '#a855f7' }}
            />
            <button className="mini-btn" onClick={() => { setPlaybackSpeed(1.0); studioEngine.setPlaybackRate(1.0); }}>1x</button>
          </div>

          <div className="irig-group">
            <Repeat size={11} color="#22c55e" />
            <button className="mini-btn" onClick={() => { setLoopA(playheadSec); notify(`Loop A set at ${formatTime(playheadSec)}`); }}>
              A:{formatTime(loopA)}
            </button>
            <button className="mini-btn" onClick={() => { setLoopB(Math.max(loopA + 1, playheadSec)); notify(`Loop B set at ${formatTime(Math.max(loopA + 1, playheadSec))}`); }}>
              B:{formatTime(loopB)}
            </button>
            <button className={`mini-btn ${loopEnabled ? 'active-s' : ''}`} onClick={() => setLoopEnabled((v) => !v)}>
              {loopEnabled ? 'Loop ON' : 'Loop OFF'}
            </button>
          </div>
        </div>
      )}

      {!stageMode && (
        <div className="mobile-tabs">
          <button className={`mobile-tab ${mobileTab === 'fx' ? 'active' : ''}`} onClick={() => setMobileTab('fx')}>
            🎸 Amps & FX ({selectedTrack.effects.length})
          </button>
          <button className={`mobile-tab ${mobileTab === 'tracks' ? 'active' : ''}`} onClick={() => setMobileTab('tracks')}>
            🎵 Tracks & .FLAC ({tracks.length})
          </button>
        </div>
      )}

      <div className="workspace-main">
        <section className={`tracks-section ${mobileTab !== 'tracks' ? 'hide-on-mobile' : ''}`}>
          <div className="section-header">
            <div className="section-title">
              <Layers size={13} color="#ff5a36" /> Studio Tracks — Tap a track to edit its Guitar Amp & FX Rack
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button className="btn" style={{ padding: '4px 8px', fontSize: 11 }} onClick={() => handleAddTrack('guitar')}>
                <Plus size={12} /> Guitar Track
              </button>
              <button className="btn" style={{ padding: '4px 8px', fontSize: 11 }} onClick={() => handleAddTrack('bass')}>
                <Plus size={12} /> Bass Track
              </button>
              <button className="btn btn-cyan" style={{ padding: '4px 8px', fontSize: 11 }} onClick={() => uploadNewBackingInputRef.current?.click()}>
                <Music size={12} /> Import Song (.FLAC/.WAV/.MP3)
              </button>
            </div>
          </div>

          <div className="tracks-list">
            {tracks.map((tr) => {
              const isSel = tr.id === selectedTrack.id;
              return (
                <div key={tr.id} className={`track-row ${isSel ? 'selected' : ''}`} onClick={() => setSelectedTrackId(tr.id)}>
                  <div className="track-controls" onClick={(e) => e.stopPropagation()}>
                    <div className="track-top" onClick={() => setSelectedTrackId(tr.id)}>
                      <div className="track-name-wrap">
                        <span className="track-dot" style={{ background: tr.color }} />
                        <span className="track-name">{tr.name}</span>
                      </div>
                      <span className="track-fx-pill">{tr.effects.length} FX</span>
                    </div>

                    <div className="track-buttons">
                      <button className={`mini-btn ${tr.muted ? 'active-m' : ''}`} onClick={() => updateTrack(tr.id, (t) => ({ ...t, muted: !t.muted }))}>M</button>
                      <button className={`mini-btn ${tr.solo ? 'active-s' : ''}`} onClick={() => updateTrack(tr.id, (t) => ({ ...t, solo: !t.solo }))}>S</button>
                      <button className={`mini-btn ${tr.armed ? 'active-r' : ''}`} onClick={() => updateTrack(tr.id, (t) => ({ ...t, armed: !t.armed }))}>R</button>
                      <button
                        className={`mini-btn ${tr.monitor ? 'active-mon' : ''}`}
                        onClick={async () => {
                          if (!tr.monitor && !micActive) {
                            const res = await studioEngine.enableMicInput(inputRig.deviceId);
                            if (res.ok) setMicActive(true);
                          }
                          updateTrack(tr.id, (t) => ({ ...t, monitor: !t.monitor }));
                        }}
                        title="Monitor live iRig input through this track"
                      >
                        <Headphones size={10} />
                      </button>
                      <button
                        className="mini-btn"
                        style={{ color: '#fde68a', borderColor: '#854d0e' }}
                        onClick={() => {
                          uploadTargetTrackRef.current = tr.id;
                          uploadToTrackInputRef.current?.click();
                        }}
                      >
                        +FLAC
                      </button>
                      <button className="mini-btn" style={{ marginLeft: 'auto', color: '#94a3b8' }} onClick={() => handleDeleteTrack(tr.id)}>
                        <Trash2 size={10} />
                      </button>
                    </div>

                    <div className="track-slider-row">
                      <span>Vol</span>
                      <input type="range" min={0} max={1.25} step={0.01} value={tr.volume} onChange={(e) => updateTrack(tr.id, (t) => ({ ...t, volume: Number(e.target.value) }))} />
                      <span>Pan</span>
                      <input style={{ maxWidth: 52 }} type="range" min={-1} max={1} step={0.05} value={tr.pan} onChange={(e) => updateTrack(tr.id, (t) => ({ ...t, pan: Number(e.target.value) }))} />
                    </div>
                  </div>

                  <div
                    className="track-lane"
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const clickX = e.clientX - rect.left + e.currentTarget.scrollLeft;
                      const sec = Math.max(0, clickX / PX_PER_SEC);
                      setPlayheadSec(sec);
                      if (isPlaying) studioEngine.startPlayback(tracks, sec);
                    }}
                  >
                    <div className="timeline-inner" style={{ width: `${Math.round(maxTimelineSec * PX_PER_SEC)}px` }}>
                      <div className="playhead-line" style={{ left: `${playheadSec * PX_PER_SEC}px` }} />
                      {tr.regions.length === 0 && (
                        <div className="empty-lane-hint">Tap "+FLAC" to load .flac/.wav/.mp3 here, or press Rec with iRig</div>
                      )}
                      {tr.regions.map((reg) => (
                        <div
                          key={reg.id}
                          className="audio-region"
                          style={{
                            left: `${reg.startSec * PX_PER_SEC}px`,
                            width: `${Math.max(48, reg.durationSec * PX_PER_SEC)}px`,
                            background: `${tr.color}33`,
                            borderColor: tr.color,
                          }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="region-header">
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              [{reg.sourceFormat || 'AUDIO'}] {reg.name} ({reg.durationSec.toFixed(1)}s)
                            </span>
                            <button
                              className="region-del"
                              onClick={() => updateTrack(tr.id, (t) => ({ ...t, regions: t.regions.filter((r) => r.id !== reg.id) }))}
                            >
                              ✕
                            </button>
                          </div>
                          <div className="region-wave">
                            {reg.peaks.slice(0, 90).map((pk, idx) => (
                              <div key={idx} className="region-wave-bar" style={{ height: `${Math.max(8, Math.round(pk * 100))}%`, background: tr.color }} />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className={`fx-section ${!stageMode && mobileTab !== 'fx' ? 'hide-on-mobile' : ''}`}>
          <div className="fx-toolbar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="section-title" style={{ color: '#fff' }}>
                <Sliders size={13} color="#ff5a36" /> {selectedTrack.name} ({selectedTrack.effects.length}/{MAX_FX_PER_CHAIN})
              </span>

              <select className="preset-select" value="" onChange={(e) => { if (e.target.value) handleApplyPreset(e.target.value); }}>
                <option value="">Rig: {selectedTrack.presetName}</option>
                <optgroup label="Factory Guitar & Bass Rigs">
                  {FACTORY_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>[{p.category}] {p.name}</option>
                  ))}
                </optgroup>
                {customPresets.length > 0 && (
                  <optgroup label="My Saved Presets">
                    {customPresets.map((p) => (
                      <option key={p.id} value={p.id}>★ {p.name}</option>
                    ))}
                  </optgroup>
                )}
              </select>

              <select
                className="preset-select"
                style={{ borderColor: '#f9731688' }}
                value={currentAmpId}
                onChange={(e) => { if (e.target.value) handleQuickSwapAmp(e.target.value); }}
              >
                <option value="">29 Amp Models...</option>
                {(['Clean', 'British Crunch', 'High Gain', 'Boutique', 'Bass'] as const).map((fam) => (
                  <optgroup key={fam} label={`${fam} Amps`}>
                    {AMP_MODELS.filter((a) => a.family === fam).map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <button
                className={`btn ${activeSnap === 'A' ? 'btn-amber' : ''}`}
                style={{ padding: '5px 8px' }}
                onClick={() => handleAbSnapshot('A')}
                title="Click to store/recall Rig Snapshot A"
              >
                A{rigSnapA ? '✓' : ''}
              </button>
              <button
                className={`btn ${activeSnap === 'B' ? 'btn-amber' : ''}`}
                style={{ padding: '5px 8px' }}
                onClick={() => handleAbSnapshot('B')}
                title="Click to store/recall Rig Snapshot B"
              >
                B{rigSnapB ? '✓' : ''}
              </button>

              <button
                className={`btn ${selectedTrack.fxBypassAll ? 'btn-red' : 'btn-green'}`}
                onClick={() => updateTrack(selectedTrack.id, (t) => ({ ...t, fxBypassAll: !t.fxBypassAll }))}
              >
                <Power size={13} /> {selectedTrack.fxBypassAll ? 'FX OFF' : 'FX ON'}
              </button>

              <button className="btn btn-primary" onClick={() => setShowAddFx(true)}>
                <Plus size={14} /> Add FX
              </button>

              <button className="btn" onClick={handleSaveCustomPreset} title="Save preset">
                <Save size={13} />
              </button>
              <button className="btn" onClick={handleExportPresetJson} title="Export Rig JSON to Downloads">
                <Download size={13} />
              </button>
              <button className="btn" onClick={() => importPresetInputRef.current?.click()} title="Import Rig JSON">
                <FolderOpen size={13} />
              </button>
              <button
                className="btn"
                onClick={() => updateTrack(selectedTrack.id, (t) => ({ ...t, presetName: 'Empty Chain', effects: [] }))}
                title="Clear FX Chain"
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>

          <div className="pedalboard-scroll">
            {selectedTrack.effects.map((fx, index) => (
              <PedalCard
                key={fx.id}
                instance={fx}
                index={index}
                total={selectedTrack.effects.length}
                onUpdateParam={(pid, val) => handleUpdateFxParam(fx.id, pid, val)}
                onToggleBypass={() => handleToggleFxBypass(fx.id)}
                onMove={(dir) => handleMoveFx(index, dir)}
                onDuplicate={() => handleDuplicateFx(index)}
                onRemove={() => handleRemoveFx(fx.id)}
              />
            ))}

            {selectedTrack.effects.length < MAX_FX_PER_CHAIN && (
              <button className="add-slot-card" onClick={() => setShowAddFx(true)}>
                <Plus size={28} color="#ff5a36" />
                <div style={{ fontWeight: 800, fontSize: 13 }}>Add Amp / Pedal</div>
                <div style={{ fontSize: 10, color: '#94a3b8', textAlign: 'center', padding: '0 10px' }}>
                  29 Amps • 16 Cabs • 46 Studio FX
                </div>
              </button>
            )}
          </div>
        </section>

        {showFretboard && (
          <FretboardBar trackId={selectedTrack.id} activeRiffId={activeRiffId} onToggleRiff={handleToggleRiff} />
        )}
      </div>

      {showAddFx && <AddFxModal onClose={() => setShowAddFx(false)} onSelect={handleAddEffect} />}
      {showTuner && <TunerModal onClose={() => setShowTuner(false)} />}
      {toast && <div className="toast-banner">{toast}</div>}
    </div>
  );
};

export default App;
