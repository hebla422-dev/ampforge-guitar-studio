import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Circle,
  Download,
  FolderOpen,
  Guitar,
  Headphones,
  Layers,
  Mic,
  Music,
  Pause,
  Play,
  Plus,
  Power,
  Radio,
  Save,
  Sliders,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AMP_MODELS,
  ChainEffectInstance,
  createEffectInstance,
  FACTORY_PRESETS,
  RigPreset,
} from './audio/catalog';
import { AuditionRiff } from './audio/guitarSynth';
import { AudioRegion, studioEngine, TrackModel } from './audio/studioEngine';
import { AddFxModal } from './components/AddFxModal';
import { FretboardBar } from './components/FretboardBar';
import { PedalCard } from './components/PedalCard';
import { TunerModal } from './components/TunerModal';

const MAX_FX_PER_CHAIN = 16;
const PX_PER_SEC = 28;
const CUSTOM_PRESETS_KEY = 'ampforge_custom_presets_v1';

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

function formatTime(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

export const App: React.FC = () => {
  const [tracks, setTracks] = useState<TrackModel[]>(() => [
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
      monitor: false,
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
  ]);

  const [selectedTrackId, setSelectedTrackId] = useState<string>('track_guitar_1');
  const [bpm, setBpm] = useState<number>(120);
  const [metronomeOn, setMetronomeOn] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [playheadSec, setPlayheadSec] = useState<number>(0);
  const [micActive, setMicActive] = useState<boolean>(false);
  const [masterLevel, setMasterLevel] = useState<number>(0);

  const [showAddFx, setShowAddFx] = useState<boolean>(false);
  const [showTuner, setShowTuner] = useState<boolean>(false);
  const [showFretboard, setShowFretboard] = useState<boolean>(true);
  const [activeRiffId, setActiveRiffId] = useState<string | null>(null);
  const [customPresets, setCustomPresets] = useState<RigPreset[]>(loadCustomPresets);
  const [exporting, setExporting] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<'fx' | 'tracks'>('fx');

  const uploadToTrackInputRef = useRef<HTMLInputElement | null>(null);
  const uploadNewBackingInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetTrackRef = useRef<string>('track_guitar_1');
  const importPresetInputRef = useRef<HTMLInputElement | null>(null);

  const selectedTrack = tracks.find((t) => t.id === selectedTrackId) || tracks[0];

  const notify = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    studioEngine.syncTracks(tracks, bpm);
  }, [tracks, bpm]);

  useEffect(() => {
    studioEngine.setMetronome(metronomeOn);
  }, [metronomeOn]);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      if (isPlaying || isRecording) {
        setPlayheadSec(studioEngine.getCurrentPlayheadSec());
      }
      const { level } = studioEngine.getMasterMeterAndSpectrum();
      setMasterLevel(level);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, isRecording]);

  const updateTrack = (trackId: string, updater: (t: TrackModel) => TrackModel) => {
    setTracks((prev) => prev.map((t) => (t.id === trackId ? updater(t) : t)));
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
        notify(`Recorded ${res.region.durationSec.toFixed(1)}s guitar take`);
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
        notify(`Saved ${res.region.durationSec.toFixed(1)}s take onto track`);
      }
      return;
    }

    const armedTrack = tracks.find((t) => t.armed) || selectedTrack;
    const started = await studioEngine.startRecording(armedTrack.id, playheadSec);
    if (!started.ok) {
      notify(`Mic/Guitar Input Error: ${started.error}`);
      return;
    }
    setMicActive(true);
    studioEngine.startPlayback(tracks, playheadSec);
    setIsPlaying(true);
    setIsRecording(true);
    notify(`Recording live onto "${armedTrack.name}"...`);
  };

  const handleToggleMic = async () => {
    studioEngine.ensureContext();
    if (micActive) {
      studioEngine.disableMicInput();
      setMicActive(false);
      notify('Live Guitar/Mic input turned off');
    } else {
      const res = await studioEngine.enableMicInput();
      if (res.ok) {
        setMicActive(true);
        updateTrack(selectedTrack.id, (t) => ({ ...t, monitor: true, armed: true }));
        notify(`Live input active -> monitoring through "${selectedTrack.name}"`);
      } else {
        notify(`Mic access blocked: ${res.error}`);
      }
    }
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
          updateTrack(targetTrackId, (t) => ({
            ...t,
            regions: [...t.regions, region],
          }));
        }
        notify(`Loaded ${decoded.format}: ${file.name} (${decoded.durationSec.toFixed(1)}s)`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unsupported file';
        notify(`Could not decode "${file.name}": ${msg}`);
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
    notify(`Switched Amp -> ${amp.name}`);
  };

  const handleAddEffect = (slug: string) => {
    if (selectedTrack.effects.length >= MAX_FX_PER_CHAIN) {
      notify(`FX chain limit reached (${MAX_FX_PER_CHAIN} slots max per track)`);
      return;
    }
    const inst = createEffectInstance(slug);
    updateTrack(selectedTrack.id, (t) => ({
      ...t,
      presetName: 'Custom Rig',
      effects: [...t.effects, inst],
    }));
  };

  const handleUpdateFxParam = (fxId: string, paramId: string, val: number | string | boolean) => {
    updateTrack(selectedTrack.id, (t) => ({
      ...t,
      effects: t.effects.map((fx) =>
        fx.id === fxId ? { ...fx, params: { ...fx.params, [paramId]: val } } : fx
      ),
    }));
  };

  const handleToggleFxBypass = (fxId: string) => {
    updateTrack(selectedTrack.id, (t) => ({
      ...t,
      effects: t.effects.map((fx) => (fx.id === fxId ? { ...fx, bypass: !fx.bypass } : fx)),
    }));
  };

  const handleMoveFx = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= selectedTrack.effects.length) return;
    updateTrack(selectedTrack.id, (t) => {
      const arr = [...t.effects];
      const [moved] = arr.splice(index, 1);
      arr.splice(target, 0, moved);
      return { ...t, effects: arr };
    });
  };

  const handleDuplicateFx = (index: number) => {
    if (selectedTrack.effects.length >= MAX_FX_PER_CHAIN) return;
    updateTrack(selectedTrack.id, (t) => {
      const orig = t.effects[index];
      const dup = createEffectInstance(orig.slug, { ...orig.params }, orig.bypass);
      const arr = [...t.effects];
      arr.splice(index + 1, 0, dup);
      return { ...t, effects: arr };
    });
  };

  const handleRemoveFx = (fxId: string) => {
    updateTrack(selectedTrack.id, (t) => ({
      ...t,
      effects: t.effects.filter((fx) => fx.id !== fxId),
    }));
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
    notify(`Saved custom preset "${newPreset.name}"`);
  };

  const handleExportPresetJson = () => {
    const payload: RigPreset = {
      id: `export_${Date.now()}`,
      name: selectedTrack.presetName || 'AmpForge Rig',
      category: 'Custom',
      description: 'Exported AmpForge Studio Guitar Rig',
      effects: selectedTrack.effects.map(({ slug, bypass, params }) => ({ slug, bypass, params })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${payload.name.replace(/[^a-z0-9_-]/gi, '_')}.ampforge.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Exported rig preset JSON');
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
      notify('Rendering multi-track mixdown with full Amp + FX chains...');
      const blob = await studioEngine.exportMixdownWav(tracks, bpm);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `AmpForge_Studio_Mix_${Date.now()}.wav`;
      a.click();
      URL.revokeObjectURL(url);
      notify('Exported 16-bit Stereo WAV mixdown!');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Mixdown export failed');
    } finally {
      setExporting(false);
    }
  };

  const currentAmpFx = selectedTrack.effects.find((fx) => fx.slug === 'proAmpHead' || fx.slug === 'comboGuitarAmp');
  const currentAmpId = currentAmpFx ? String(currentAmpFx.params.ampModel || '') : '';

  const maxTimelineSec = Math.max(
    45,
    ...tracks.flatMap((t) => t.regions.map((r) => r.startSec + r.durationSec + 8))
  );

  return (
    <div
      className="studio-shell"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files?.length) {
          handleImportAudioFiles(e.dataTransfer.files, selectedTrack.id);
        }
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
            <div className="brand-title">AmpForge Studio</div>
            <div className="brand-sub">28 Amps • 16 Cabs • 46 FX • FLAC DAW</div>
          </div>
        </div>

        <div className="transport-controls">
          <button className="btn btn-icon" onClick={handleStop} title="Stop & Rewind">
            <Square size={14} />
          </button>
          <button
            className={`btn ${isPlaying ? 'btn-green' : 'btn-primary'}`}
            onClick={handlePlayToggle}
            title="Play / Pause"
          >
            {isPlaying ? <Pause size={14} /> : <Play size={14} />}
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <button
            className={`btn ${isRecording ? 'btn-red' : ''}`}
            onClick={handleRecordToggle}
            title="Record live guitar onto armed track"
          >
            <Circle size={12} fill={isRecording ? '#ef4444' : 'currentColor'} />
            {isRecording ? 'Stop Rec' : 'Rec'}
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
              title="Tempo (BPM)"
            />
            <span style={{ fontSize: 10, color: '#94a3b8' }}>BPM</span>
          </div>

          <button
            className={`btn ${metronomeOn ? 'btn-amber' : ''}`}
            onClick={() => setMetronomeOn((v) => !v)}
            title="Toggle Metronome Click"
          >
            <Activity size={13} /> Click
          </button>
        </div>

        <div className="transport-controls">
          <button
            className={`btn ${micActive ? 'btn-cyan' : ''}`}
            onClick={handleToggleMic}
            title="Enable Live Guitar / Mic Input (Hi-Z)"
          >
            <Mic size={13} /> {micActive ? 'Live In ON' : 'Guitar In'}
          </button>

          <button className="btn" onClick={() => setShowTuner(true)} title="Chromatic Guitar Tuner">
            <Radio size={13} color="#22c55e" /> Tuner
          </button>

          <button
            className="btn btn-amber"
            onClick={() => {
              uploadTargetTrackRef.current = selectedTrack.id;
              uploadToTrackInputRef.current?.click();
            }}
            title="Upload .FLAC, .WAV, .MP3, .M4A onto selected track (run through Amps & FX!)"
          >
            <Upload size={13} /> Upload .FLAC
          </button>

          <button
            className={`btn ${showFretboard ? 'btn-green' : ''}`}
            onClick={() => setShowFretboard((v) => !v)}
            title="Toggle Built-in Guitar DI Riff Player & Fretboard"
          >
            <Guitar size={13} /> DI Riffs
          </button>

          <button
            className="btn"
            disabled={exporting}
            onClick={handleExportWav}
            title="Render full mixdown + guitar FX to WAV"
          >
            <Download size={13} /> {exporting ? 'Rendering...' : 'Export WAV'}
          </button>

          <div className="meter-wrap hide-on-mobile" title="Master Output Level">
            <span style={{ fontSize: 10, fontWeight: 800, color: '#94a3b8' }}>OUT</span>
            <div className="vu-bar-bg">
              <div className="vu-bar-fill" style={{ width: `${Math.round(masterLevel * 100)}%` }} />
            </div>
          </div>
        </div>
      </header>

      <div className="mobile-tabs">
        <button
          className={`mobile-tab ${mobileTab === 'fx' ? 'active' : ''}`}
          onClick={() => setMobileTab('fx')}
        >
          🎸 Amps & FX ({selectedTrack.effects.length})
        </button>
        <button
          className={`mobile-tab ${mobileTab === 'tracks' ? 'active' : ''}`}
          onClick={() => setMobileTab('tracks')}
        >
          🎵 Tracks & .FLAC ({tracks.length})
        </button>
      </div>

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
              <button
                className="btn btn-cyan"
                style={{ padding: '4px 8px', fontSize: 11 }}
                onClick={() => uploadNewBackingInputRef.current?.click()}
              >
                <Music size={12} /> Import Song (.FLAC/.WAV/.MP3)
              </button>
            </div>
          </div>

          <div className="tracks-list">
            {tracks.map((tr) => {
              const isSel = tr.id === selectedTrack.id;
              return (
                <div
                  key={tr.id}
                  className={`track-row ${isSel ? 'selected' : ''}`}
                  onClick={() => setSelectedTrackId(tr.id)}
                >
                  <div className="track-controls" onClick={(e) => e.stopPropagation()}>
                    <div className="track-top" onClick={() => setSelectedTrackId(tr.id)}>
                      <div className="track-name-wrap">
                        <span className="track-dot" style={{ background: tr.color }} />
                        <span className="track-name">{tr.name}</span>
                      </div>
                      <span className="track-fx-pill">{tr.effects.length} FX</span>
                    </div>

                    <div className="track-buttons">
                      <button
                        className={`mini-btn ${tr.muted ? 'active-m' : ''}`}
                        onClick={() => updateTrack(tr.id, (t) => ({ ...t, muted: !t.muted }))}
                        title="Mute"
                      >
                        M
                      </button>
                      <button
                        className={`mini-btn ${tr.solo ? 'active-s' : ''}`}
                        onClick={() => updateTrack(tr.id, (t) => ({ ...t, solo: !t.solo }))}
                        title="Solo"
                      >
                        S
                      </button>
                      <button
                        className={`mini-btn ${tr.armed ? 'active-r' : ''}`}
                        onClick={() => updateTrack(tr.id, (t) => ({ ...t, armed: !t.armed }))}
                        title="Record Arm"
                      >
                        R
                      </button>
                      <button
                        className={`mini-btn ${tr.monitor ? 'active-mon' : ''}`}
                        onClick={async () => {
                          if (!tr.monitor && !micActive) {
                            const res = await studioEngine.enableMicInput();
                            if (res.ok) setMicActive(true);
                          }
                          updateTrack(tr.id, (t) => ({ ...t, monitor: !t.monitor }));
                        }}
                        title="Live Input Monitoring"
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
                        title="Upload .FLAC / audio file into this track"
                      >
                        +FLAC
                      </button>
                      <button
                        className="mini-btn"
                        style={{ marginLeft: 'auto', color: '#94a3b8' }}
                        onClick={() => handleDeleteTrack(tr.id)}
                        title="Delete Track"
                      >
                        <Trash2 size={10} />
                      </button>
                    </div>

                    <div className="track-slider-row">
                      <span>Vol</span>
                      <input
                        type="range"
                        min={0}
                        max={1.25}
                        step={0.01}
                        value={tr.volume}
                        onChange={(e) => updateTrack(tr.id, (t) => ({ ...t, volume: Number(e.target.value) }))}
                      />
                      <span>Pan</span>
                      <input
                        style={{ maxWidth: 52 }}
                        type="range"
                        min={-1}
                        max={1}
                        step={0.05}
                        value={tr.pan}
                        onChange={(e) => updateTrack(tr.id, (t) => ({ ...t, pan: Number(e.target.value) }))}
                      />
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
                        <div className="empty-lane-hint">
                          Tap "+FLAC" to load your .flac/.wav/.mp3 audio here, press Rec, or play DI Riffs below
                        </div>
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
                              onClick={() =>
                                updateTrack(tr.id, (t) => ({
                                  ...t,
                                  regions: t.regions.filter((r) => r.id !== reg.id),
                                }))
                              }
                              title="Remove audio region"
                            >
                              ✕
                            </button>
                          </div>
                          <div className="region-wave">
                            {reg.peaks.slice(0, 90).map((pk, idx) => (
                              <div
                                key={idx}
                                className="region-wave-bar"
                                style={{ height: `${Math.max(8, Math.round(pk * 100))}%`, background: tr.color }}
                              />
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

        <section className={`fx-section ${mobileTab !== 'fx' ? 'hide-on-mobile' : ''}`}>
          <div className="fx-toolbar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="section-title" style={{ color: '#fff' }}>
                <Sliders size={13} color="#ff5a36" /> {selectedTrack.name} — FX Chain ({selectedTrack.effects.length}/{MAX_FX_PER_CHAIN})
              </span>

              <select
                className="preset-select"
                value=""
                onChange={(e) => {
                  if (e.target.value) handleApplyPreset(e.target.value);
                }}
              >
                <option value="">Rig Preset: {selectedTrack.presetName}</option>
                <optgroup label="Factory Guitar & Bass Rigs">
                  {FACTORY_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      [{p.category}] {p.name}
                    </option>
                  ))}
                </optgroup>
                {customPresets.length > 0 && (
                  <optgroup label="My Saved Presets">
                    {customPresets.map((p) => (
                      <option key={p.id} value={p.id}>
                        ★ {p.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>

              <select
                className="preset-select"
                style={{ borderColor: '#f9731688' }}
                value={currentAmpId}
                onChange={(e) => {
                  if (e.target.value) handleQuickSwapAmp(e.target.value);
                }}
                title="Quick-switch any of the 28 guitar/bass amp models"
              >
                <option value="">Quick Switch Amp (28 Models)...</option>
                {(['Clean', 'British Crunch', 'High Gain', 'Boutique', 'Bass'] as const).map((fam) => (
                  <optgroup key={fam} label={`${fam} Amps`}>
                    {AMP_MODELS.filter((a) => a.family === fam).map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <button
                className={`btn ${selectedTrack.fxBypassAll ? 'btn-red' : 'btn-green'}`}
                onClick={() => updateTrack(selectedTrack.id, (t) => ({ ...t, fxBypassAll: !t.fxBypassAll }))}
                title="Bypass entire FX rack for A/B tone check"
              >
                <Power size={13} /> {selectedTrack.fxBypassAll ? 'FX OFF' : 'FX ON'}
              </button>

              <button className="btn btn-primary" onClick={() => setShowAddFx(true)}>
                <Plus size={14} /> Add Amp / FX
              </button>

              <button className="btn" onClick={handleSaveCustomPreset} title="Save custom rig preset">
                <Save size={13} /> Save Rig
              </button>

              <button className="btn" onClick={handleExportPresetJson} title="Export Rig JSON">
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
                  28 Amps • 16 Cabs • 46 Studio FX
                </div>
              </button>
            )}
          </div>
        </section>

        {showFretboard && (
          <FretboardBar
            trackId={selectedTrack.id}
            activeRiffId={activeRiffId}
            onToggleRiff={handleToggleRiff}
          />
        )}
      </div>

      {showAddFx && <AddFxModal onClose={() => setShowAddFx(false)} onSelect={handleAddEffect} />}
      {showTuner && <TunerModal onClose={() => setShowTuner(false)} />}
      {toast && <div className="toast-banner">{toast}</div>}
    </div>
  );
};

export default App;
