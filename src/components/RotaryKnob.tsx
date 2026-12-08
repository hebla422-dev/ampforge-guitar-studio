import React, { useRef } from 'react';

interface RotaryKnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue: number;
  unit?: string;
  accent?: string;
  bipolar?: boolean;
  onChange: (val: number) => void;
}

export const RotaryKnob: React.FC<RotaryKnobProps> = ({
  label, value, min, max, step = 0.1, defaultValue, unit = '', accent = '#ff5a36', bipolar = false, onChange,
}) => {
  const dragRef = useRef<{ startY: number; startVal: number } | null>(null);
  const norm = Math.max(0, Math.min(1, (value - min) / Math.max(0.0001, max - min)));
  const angle = -135 + norm * 270;

  const commitValue = (raw: number) => {
    const clamped = Math.max(min, Math.min(max, raw));
    const snapped = Math.round(clamped / step) * step;
    onChange(Math.round(snapped * 1000) / 1000);
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    dragRef.current = { startY: e.clientY, startVal: value };
    const onMove = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      const dy = dragRef.current.startY - ev.clientY;
      commitValue(dragRef.current.startVal + (dy / 130) * (max - min));
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length > 0) dragRef.current = { startY: e.touches[0].clientY, startVal: value };
  };
  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length > 0 && dragRef.current) {
      const dy = dragRef.current.startY - e.touches[0].clientY;
      commitValue(dragRef.current.startVal + (dy / 120) * (max - min));
    }
  };

  const formatVal = () => {
    if (Math.abs(value) >= 1000 && unit === 'Hz') return `${(value / 1000).toFixed(1)}k`;
    const decimals = step < 1 ? 1 : 0;
    const prefix = bipolar && value > 0 ? '+' : '';
    return `${prefix}${value.toFixed(decimals)}${unit ? (unit === '%' || unit === 'dB' ? unit : ` ${unit}`) : ''}`;
  };

  const r = 18, cx = 22, cy = 22;
  const polar = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };
  const arcPath = (startDeg: number, endDeg: number) => {
    const s = polar(startDeg), e = polar(endDeg);
    const large = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
    const sweep = endDeg >= startDeg ? 1 : 0;
    return `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} ${sweep} ${e.x} ${e.y}`;
  };
  const zeroAngle = bipolar ? -135 + ((0 - min) / (max - min)) * 270 : -135;

  return (
    <div className="knob-unit" onDoubleClick={() => onChange(defaultValue)}>
      <div
        className="knob-dial"
        onMouseDown={handleMouseDown}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={() => { dragRef.current = null; }}
        title={`${label}: ${formatVal()} (drag up/down, double-tap to reset)`}
      >
        <svg width="44" height="44" viewBox="0 0 44 44">
          <path d={arcPath(-135, 135)} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="3.2" strokeLinecap="round" />
          {Math.abs(angle - zeroAngle) > 1 && (
            <path d={arcPath(zeroAngle, angle)} fill="none" stroke={accent} strokeWidth="3.2" strokeLinecap="round" />
          )}
          <circle cx={cx} cy={cy} r="13.5" fill="#181c24" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
          <g transform={`rotate(${angle} ${cx} ${cy})`}>
            <line x1={cx} y1={cy - 3} x2={cx} y2={cy - 11.5} stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
          </g>
        </svg>
      </div>
      <div className="knob-label">{label}</div>
      <div className="knob-val">{formatVal()}</div>
    </div>
  );
};
