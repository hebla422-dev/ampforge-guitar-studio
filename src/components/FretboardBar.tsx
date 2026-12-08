import React from 'react';
import { Play, Square } from 'lucide-react';
import { AUDITION_RIFFS, AuditionRiff } from '../audio/guitarSynth';
import { studioEngine } from '../audio/studioEngine';

interface FretboardBarProps {
  trackId: string;
  activeRiffId: string | null;
  onToggleRiff: (riff: AuditionRiff) => void;
}

const STRINGS = [
  { label: 'e4', baseMidi: 64 }, { label: 'B3', baseMidi: 59 }, { label: 'G3', baseMidi: 55 },
  { label: 'D3', baseMidi: 50 }, { label: 'A2', baseMidi: 45 }, { label: 'E2', baseMidi: 40 },
];
const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export const FretboardBar: React.FC<FretboardBarProps> = ({ trackId, activeRiffId, onToggleRiff }) => (
  <div className="fretboard-bar">
    <div className="fretboard-row">
      <span style={{ fontSize: 11, fontWeight: 800, color: '#fb923c', whiteSpace: 'nowrap' }}>AUDITION DI RIFFS:</span>
      {AUDITION_RIFFS.map((riff) => {
        const active = activeRiffId === riff.id;
        return (
          <button key={riff.id} className={`btn ${active ? 'btn-primary' : ''}`} style={{ padding: '4px 9px', fontSize: 11 }} onClick={() => onToggleRiff(riff)}>
            {active ? <Square size={11} /> : <Play size={11} />} {riff.name}
          </button>
        );
      })}
    </div>
    <div style={{ overflowX: 'auto' }}>
      <div className="fret-grid">
        {STRINGS.map((st) => (
          <React.Fragment key={st.label}>
            <button className="fret-cell fret-open" onClick={() => studioEngine.playGuitarNoteOnTrack(trackId, st.baseMidi, 1.8)}>{st.label}</button>
            {Array.from({ length: 12 }, (_, idx) => {
              const midi = st.baseMidi + idx + 1;
              return (
                <button key={idx} className="fret-cell" onClick={() => studioEngine.playGuitarNoteOnTrack(trackId, midi, 1.6)}>
                  {NOTES[midi % 12]}
                </button>
              );
            })}
          </React.Fragment>
        ))}
      </div>
    </div>
  </div>
);
