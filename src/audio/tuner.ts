export interface TunerReading {
  frequency: number;
  note: string;
  octave: number;
  cents: number;
  clarity: number;
  inTune: boolean;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export interface GuitarTuningPreset {
  id: string;
  name: string;
  strings: { label: string; midi: number; hz: number }[];
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function makeTuning(id: string, name: string, notes: [string, number][]): GuitarTuningPreset {
  return {
    id,
    name,
    strings: notes.map(([label, midi]) => ({ label, midi, hz: midiToHz(midi) })),
  };
}

export const GUITAR_TUNINGS: GuitarTuningPreset[] = [
  makeTuning('standard', 'Standard (E A D G B E)', [['E2', 40], ['A2', 45], ['D3', 50], ['G3', 55], ['B3', 59], ['E4', 64]]),
  makeTuning('dropD', 'Drop D (D A D G B E)', [['D2', 38], ['A2', 45], ['D3', 50], ['G3', 55], ['B3', 59], ['E4', 64]]),
  makeTuning('eb', 'Half-Step Down (Eb)', [['Eb2', 39], ['Ab2', 44], ['Db3', 49], ['Gb3', 54], ['Bb3', 58], ['Eb4', 63]]),
  makeTuning('dropC', 'Drop C (C G C F A D)', [['C2', 36], ['G2', 43], ['C3', 48], ['F3', 53], ['A3', 57], ['D4', 62]]),
  makeTuning('dadgad', 'DADGAD', [['D2', 38], ['A2', 45], ['D3', 50], ['G3', 55], ['A3', 57], ['D4', 62]]),
  makeTuning('sevenString', '7-String Standard', [['B1', 35], ['E2', 40], ['A2', 45], ['D3', 50], ['G3', 55], ['B3', 59], ['E4', 64]]),
  makeTuning('bass4', '4-String Bass (E A D G)', [['E1', 28], ['A1', 33], ['D2', 38], ['G2', 43]]),
];

export function detectPitch(buf: Float32Array, sampleRate: number): TunerReading | null {
  const n = buf.length;
  let rms = 0;
  for (let i = 0; i < n; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / n);
  if (rms < 0.008) return null;

  const half = Math.floor(n / 2);
  const minTau = Math.max(16, Math.floor(sampleRate / 1400));
  const maxTau = Math.min(half - 2, Math.floor(sampleRate / 35));
  if (maxTau <= minTau) return null;

  const diff = new Float32Array(maxTau + 1);
  for (let tau = 1; tau <= maxTau; tau++) {
    let sum = 0;
    for (let i = 0; i < half; i++) {
      const d = buf[i] - buf[i + tau];
      sum += d * d;
    }
    diff[tau] = sum;
  }

  const cmnd = new Float32Array(maxTau + 1);
  cmnd[0] = 1;
  let running = 0;
  for (let tau = 1; tau <= maxTau; tau++) {
    running += diff[tau];
    cmnd[tau] = running > 0 ? (diff[tau] * tau) / running : 1;
  }

  let bestTau = -1;
  const threshold = 0.16;
  for (let tau = minTau; tau < maxTau; tau++) {
    if (cmnd[tau] < threshold) {
      while (tau + 1 < maxTau && cmnd[tau + 1] < cmnd[tau]) tau++;
      bestTau = tau;
      break;
    }
  }

  if (bestTau === -1) {
    let minVal = 1;
    for (let tau = minTau; tau < maxTau; tau++) {
      if (cmnd[tau] < minVal) {
        minVal = cmnd[tau];
        bestTau = tau;
      }
    }
    if (minVal > 0.35 || bestTau < 0) return null;
  }

  const x0 = bestTau > 1 ? cmnd[bestTau - 1] : cmnd[bestTau];
  const x1 = cmnd[bestTau];
  const x2 = bestTau + 1 <= maxTau ? cmnd[bestTau + 1] : cmnd[bestTau];
  const denom = 2 * (x0 - 2 * x1 + x2);
  const shift = Math.abs(denom) > 1e-8 ? (x0 - x2) / denom : 0;
  const refinedTau = bestTau + Math.max(-0.5, Math.min(0.5, shift));

  const frequency = sampleRate / refinedTau;
  if (!Number.isFinite(frequency) || frequency < 32 || frequency > 1500) return null;

  const midiFloat = 69 + 12 * Math.log2(frequency / 440);
  const nearestMidi = Math.round(midiFloat);
  const cents = Math.round((midiFloat - nearestMidi) * 100);
  const noteIdx = ((nearestMidi % 12) + 12) % 12;
  const octave = Math.floor(nearestMidi / 12) - 1;

  return {
    frequency,
    note: NOTE_NAMES[noteIdx],
    octave,
    cents,
    clarity: Math.max(0, Math.min(1, 1 - cmnd[bestTau])),
    inTune: Math.abs(cents) <= 5,
  };
}
