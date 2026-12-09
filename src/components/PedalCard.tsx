import React from 'react';
import { ChevronLeft, ChevronRight, Copy, Trash2 } from 'lucide-react';
import { AMP_MODELS, CAB_MODELS, ChainEffectInstance, EFFECTS_BY_SLUG } from '../audio/catalog';
import { RotaryKnob } from './RotaryKnob';

interface PedalCardProps {
  instance: ChainEffectInstance;
  index: number;
  total: number;
  onUpdateParam: (paramId: string, val: number | string | boolean) => void;
  onToggleBypass: () => void;
  onMove: (dir: -1 | 1) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}

export const PedalCard: React.FC<PedalCardProps> = React.memo(({
  instance, index, total, onUpdateParam, onToggleBypass, onMove, onDuplicate, onRemove,
}) => {
  const spec = EFFECTS_BY_SLUG[instance.slug];
  if (!spec) return null;

  const enumParams = spec.params.filter((p) => p.type === 'enum');
  const floatParams = spec.params.filter((p) => p.type === 'float');
  const selectedAmp = spec.layout === 'amp' ? AMP_MODELS.find((a) => a.id === instance.params.ampModel) || AMP_MODELS[0] : null;
  const selectedCab = spec.layout === 'cab' ? CAB_MODELS.find((c) => c.id === (instance.params.cabModel || instance.params.irType)) : null;

  return (
    <div
      className={`pedal-card w-${spec.width} ${spec.layout ? `layout-${spec.layout}` : ''} ${instance.bypass ? 'bypassed' : ''}`}
      style={{ backgroundColor: spec.chassis, borderColor: instance.bypass ? 'rgba(255,255,255,0.08)' : `${spec.accent}66` }}
    >
      <div className="pedal-header">
        <div className="pedal-title-wrap">
          <span className={`pedal-led ${instance.bypass ? 'off' : ''}`} style={{ backgroundColor: spec.accent, color: spec.accent }} />
          <span className="pedal-name" title={spec.name}>{spec.shortName}</span>
        </div>
        <div className="pedal-actions">
          <button className="pedal-act-btn" disabled={index === 0} onClick={() => onMove(-1)} title="Move Left"><ChevronLeft size={13} /></button>
          <button className="pedal-act-btn" disabled={index === total - 1} onClick={() => onMove(1)} title="Move Right"><ChevronRight size={13} /></button>
          <button className="pedal-act-btn" onClick={onDuplicate} title="Duplicate"><Copy size={11} /></button>
          <button className="pedal-act-btn" onClick={onRemove} title="Remove"><Trash2 size={11} /></button>
        </div>
      </div>

      <div className="pedal-body">
        {enumParams.map((p) => (
          <div className="enum-row" key={p.id}>
            <span className="enum-label">{p.name}</span>
            <select className="enum-select" value={String(instance.params[p.id] ?? p.default)} onChange={(e) => onUpdateParam(p.id, e.target.value)}>
              {(p.options || []).map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
        ))}

        {selectedAmp && (
          <div className="amp-character-note"><strong>{selectedAmp.family}:</strong> {selectedAmp.character}</div>
        )}

        {selectedCab && (
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#fde68a', background: 'rgba(234,179,8,0.1)', border: '1px solid rgba(234,179,8,0.28)', borderRadius: 6, padding: '4px 8px' }}>
            <span>CAB {selectedCab.size}</span>
            <span>Peak {selectedCab.conePeakHz}Hz</span>
            <span>Cut {selectedCab.hiCutHz}Hz</span>
          </div>
        )}

        {spec.layout === 'eq7' ? (
          <div className="eq7-sliders">
            {floatParams.map((p) => {
              const v = Number(instance.params[p.id] ?? p.default);
              return (
                <div className="eq7-col" key={p.id} onDoubleClick={() => onUpdateParam(p.id, p.default)}>
                  <span className="eq7-val">{v > 0 ? `+${v.toFixed(0)}` : v.toFixed(0)}</span>
                  <div className="eq7-range-wrap">
                    <input className="eq7-range" type="range" min={p.min ?? -15} max={p.max ?? 15} step={p.step ?? 0.5} value={v} onChange={(e) => onUpdateParam(p.id, Number(e.target.value))} />
                  </div>
                  <span className="eq7-freq">{p.name}</span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="knobs-grid">
            {floatParams.map((p) => (
              <RotaryKnob
                key={p.id}
                label={p.name}
                value={Number(instance.params[p.id] ?? p.default)}
                min={p.min ?? 0}
                max={p.max ?? 10}
                step={p.step ?? 0.1}
                defaultValue={Number(p.default)}
                unit={p.unit}
                bipolar={p.bipolar}
                accent={spec.accent}
                onChange={(val) => onUpdateParam(p.id, val)}
              />
            ))}
          </div>
        )}
      </div>

      <div className="pedal-footer">
        <button className={`footswitch-btn ${!instance.bypass ? 'active' : ''}`} onClick={onToggleBypass}>
          {instance.bypass ? 'BYPASSED' : 'ACTIVE'}
        </button>
      </div>
    </div>
  );
});
