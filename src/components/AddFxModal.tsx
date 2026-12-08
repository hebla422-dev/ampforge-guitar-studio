import React, { useState } from 'react';
import { X } from 'lucide-react';
import { EFFECTS_CATALOG, FX_CATEGORIES, FxCategory } from '../audio/catalog';

interface AddFxModalProps {
  onClose: () => void;
  onSelect: (slug: string) => void;
}

export const AddFxModal: React.FC<AddFxModalProps> = ({ onClose, onSelect }) => {
  const [activeCat, setActiveCat] = useState<FxCategory | 'all'>('all');
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();
  const filtered = EFFECTS_CATALOG.filter((e) => {
    if (activeCat !== 'all' && e.category !== activeCat) return false;
    if (!q) return true;
    return e.name.toLowerCase().includes(q) || e.shortName.toLowerCase().includes(q) || e.description.toLowerCase().includes(q);
  });

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div style={{ fontWeight: 800, fontSize: 15 }}>Add Amp, Cabinet or FX Pedal</div>
            <div style={{ fontSize: 11, color: '#94a3b8' }}>
              {EFFECTS_CATALOG.length} studio processors — 28 tube amp voicings, 16 cabs x 5 mics
            </div>
          </div>
          <button className="btn btn-icon" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="modal-body">
          <input className="search-input" placeholder="Search amps, cabs, overdrive, fuzz, reverb, delay, EQ..." value={search} onChange={(e) => setSearch(e.target.value)} autoFocus />
          <div className="cat-pills">
            <button className={`cat-pill ${activeCat === 'all' ? 'active' : ''}`} onClick={() => setActiveCat('all')}>All ({EFFECTS_CATALOG.length})</button>
            {FX_CATEGORIES.map((c) => (
              <button key={c.id} className={`cat-pill ${activeCat === c.id ? 'active' : ''}`} onClick={() => setActiveCat(c.id)}>{c.name}</button>
            ))}
          </div>
          <div className="fx-catalog-grid">
            {filtered.map((item) => (
              <button key={item.slug} className="fx-item-card" onClick={() => { onSelect(item.slug); onClose(); }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <span style={{ fontWeight: 800, fontSize: 13 }}>{item.name}</span>
                  <span style={{ width: 9, height: 9, borderRadius: '50%', background: item.accent, flexShrink: 0 }} />
                </div>
                <div style={{ fontSize: 11, color: '#94a3b8', lineHeight: 1.35 }}>{item.description}</div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
