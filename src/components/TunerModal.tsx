import React, { useEffect, useState } from 'react';
import { Mic, Volume2, X } from 'lucide-react';
import { studioEngine } from '../audio/studioEngine';
import { GUITAR_TUNINGS, TunerReading } from '../audio/tuner';

interface TunerModalProps { onClose: () => void; }

export const TunerModal: React.FC<TunerModalProps> = ({ onClose }) => {
  const [tuningId, setTuningId] = useState('standard');
  const [reading, setReading] = useState<TunerReading | null>(null);
  const [micReady, setMicReady] = useState(studioEngine.hasMicInput());
  const [error, setError] = useState<string | null>(null);
  const tuning = GUITAR_TUNINGS.find((t) => t.id === tuningId) || GUITAR_TUNINGS[0];

  useEffect(() => {
    let mounted = true;
    studioEngine.enableMicInput().then((res) => {
      if (!mounted) return;
      setMicReady(res.ok);
      if (!res.ok) setError(res.error || 'Could not access microphone');
    });
    const timer = setInterval(() => {
      if (mounted) setReading(studioEngine.getTunerReading());
    }, 65);
    return () => { mounted = false; clearInterval(timer); };
  }, []);

  const needlePct = reading ? Math.max(4, Math.min(96, 50 + reading.cents)) : 50;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ fontWeight: 800, fontSize: 15, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Mic size={16} color="#ff5a36" /> Chromatic Guitar Tuner
          </div>
          <button className="btn btn-icon" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="modal-body">
          <div className="tuner-display">
            <select className="preset-select" style={{ width: '100%', maxWidth: 340 }} value={tuningId} onChange={(e) => setTuningId(e.target.value)}>
              {GUITAR_TUNINGS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <div className="tuner-note-big" style={{ color: !reading ? '#475569' : reading.inTune ? '#22c55e' : '#ff5a36' }}>
              {reading ? `${reading.note}${reading.octave}` : '--'}
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8', fontFamily: 'monospace' }}>
              {reading ? `${reading.frequency.toFixed(1)} Hz • ${reading.cents > 0 ? `+${reading.cents}` : reading.cents} cents` : micReady ? 'Pluck a guitar string...' : error || 'Waiting for mic...'}
            </div>
            <div className="tuner-gauge">
              <div className="tuner-center-mark" />
              <div className="tuner-needle" style={{ left: `${needlePct}%`, background: reading?.inTune ? '#22c55e' : '#ff5a36' }} />
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 8 }}>
              {tuning.strings.map((s) => (
                <button key={s.label} className="btn" onClick={() => studioEngine.playReferenceTone(s.hz)}>
                  <Volume2 size={13} color="#fb923c" /> {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
