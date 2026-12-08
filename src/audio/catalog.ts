export type FxCategory =
  | 'amps'
  | 'cabinets'
  | 'distortion'
  | 'dynamics'
  | 'eq'
  | 'modulation'
  | 'delay'
  | 'reverb'
  | 'pitch';

export interface CategoryInfo {
  id: FxCategory;
  name: string;
  color: string;
}

export const FX_CATEGORIES: CategoryInfo[] = [
  { id: 'amps', name: 'Amps', color: '#f97316' },
  { id: 'cabinets', name: 'Cabinets', color: '#eab308' },
  { id: 'distortion', name: 'Distortion & OD', color: '#ef4444' },
  { id: 'dynamics', name: 'Dynamics & Gate', color: '#06b6d4' },
  { id: 'eq', name: 'EQ & Wah', color: '#22c55e' },
  { id: 'modulation', name: 'Modulation', color: '#a855f7' },
  { id: 'delay', name: 'Delay', color: '#3b82f6' },
  { id: 'reverb', name: 'Reverb', color: '#6366f1' },
  { id: 'pitch', name: 'Pitch & Utility', color: '#ec4899' },
];

export interface EnumOption {
  value: string;
  label: string;
  group?: string;
}

export interface ParamSpec {
  id: string;
  name: string;
  type: 'float' | 'enum' | 'bool';
  min?: number;
  max?: number;
  step?: number;
  default: number | string | boolean;
  unit?: string;
  options?: EnumOption[];
  bipolar?: boolean;
}

export interface EffectSpec {
  slug: string;
  name: string;
  shortName: string;
  category: FxCategory;
  description: string;
  accent: string;
  chassis: string;
  width: 'sm' | 'md' | 'lg' | 'xl';
  layout?: 'amp' | 'cab' | 'eq7' | 'visualEq' | 'pedal';
  params: ParamSpec[];
}

export interface AmpVoicing {
  id: string;
  name: string;
  family: 'Clean' | 'British Crunch' | 'High Gain' | 'Boutique' | 'Bass';
  preHpHz: number;
  preMidHz: number;
  preMidDb: number;
  gainMult: number;
  stages: 1 | 2 | 3;
  asym: number;
  sag: number;
  toneBassHz: number;
  toneMidHz: number;
  toneTrebleHz: number;
  presenceHz: number;
  postLpHz: number;
  character: string;
}

export const AMP_MODELS: AmpVoicing[] = [
  { id: 'americanTwin', name: "American Twin '65", family: 'Clean', preHpHz: 75, preMidHz: 500, preMidDb: -3, gainMult: 1.4, stages: 1, asym: 0.08, sag: 0.15, toneBassHz: 110, toneMidHz: 480, toneTrebleHz: 2800, presenceHz: 5000, postLpHz: 6800, character: 'Glassy high-headroom American clean with sparkling highs' },
  { id: 'tweedBassman', name: "Tweed Bass 410", family: 'Clean', preHpHz: 65, preMidHz: 750, preMidDb: 2.5, gainMult: 2.8, stages: 2, asym: 0.18, sag: 0.35, toneBassHz: 120, toneMidHz: 620, toneTrebleHz: 2400, presenceHz: 4200, postLpHz: 5600, character: 'Warm tweed breakup with fat low-mids and natural sag' },
  { id: 'jazzStereo120', name: 'Jazz Stereo 120', family: 'Clean', preHpHz: 55, preMidHz: 900, preMidDb: 0, gainMult: 1.0, stages: 1, asym: 0.0, sag: 0.05, toneBassHz: 100, toneMidHz: 850, toneTrebleHz: 3400, presenceHz: 6000, postLpHz: 8200, character: 'Ultra-clean solid-state headroom ideal for pedals and jazz' },
  { id: 'ampegAxis', name: 'SVT Axis Bass', family: 'Bass', preHpHz: 35, preMidHz: 320, preMidDb: 4, gainMult: 2.2, stages: 2, asym: 0.15, sag: 0.25, toneBassHz: 80, toneMidHz: 450, toneTrebleHz: 2200, presenceHz: 3800, postLpHz: 4800, character: 'Deep authoritative tube bass warmth with punchy growl' },
  { id: 'caliber50Clean', name: 'Caliber 50 Clean', family: 'Clean', preHpHz: 70, preMidHz: 650, preMidDb: -1.5, gainMult: 1.8, stages: 1, asym: 0.1, sag: 0.18, toneBassHz: 105, toneMidHz: 550, toneTrebleHz: 2700, presenceHz: 4800, postLpHz: 6400, character: 'Full-bodied California studio clean with silky compression' },
  { id: 'rectoCh1', name: 'Dual Recto Ch.1 Clean', family: 'Clean', preHpHz: 75, preMidHz: 600, preMidDb: -1, gainMult: 2.0, stages: 1, asym: 0.12, sag: 0.2, toneBassHz: 100, toneMidHz: 580, toneTrebleHz: 2900, presenceHz: 5200, postLpHz: 6600, character: 'Bold clean to edge-of-breakup modern American channel' },
  { id: 'xtcCh1M1', name: 'Boutique XTC Ch.1 Warm', family: 'Boutique', preHpHz: 70, preMidHz: 550, preMidDb: 1, gainMult: 1.7, stages: 1, asym: 0.1, sag: 0.2, toneBassHz: 115, toneMidHz: 520, toneTrebleHz: 2600, presenceHz: 4600, postLpHz: 6200, character: 'Rich boutique clean channel with chime and warmth' },
  { id: 'xtcCh1M2', name: 'Boutique XTC Ch.1 Sparkle', family: 'Boutique', preHpHz: 85, preMidHz: 1200, preMidDb: 2, gainMult: 2.2, stages: 1, asym: 0.12, sag: 0.18, toneBassHz: 110, toneMidHz: 680, toneTrebleHz: 3100, presenceHz: 5400, postLpHz: 7000, character: 'Bright glassy boutique clean with pushed harmonic edge' },
  { id: 'slo88A', name: 'SLO-88 Preamp Ch.A', family: 'Boutique', preHpHz: 72, preMidHz: 700, preMidDb: 0.5, gainMult: 1.9, stages: 1, asym: 0.1, sag: 0.16, toneBassHz: 110, toneMidHz: 600, toneTrebleHz: 2900, presenceHz: 5000, postLpHz: 6700, character: 'Studio rack tube clean preamp with tight dynamics' },
  { id: 'britAC30', name: 'Brit Chime AC-30', family: 'British Crunch', preHpHz: 95, preMidHz: 1500, preMidDb: 3.5, gainMult: 3.2, stages: 2, asym: 0.22, sag: 0.3, toneBassHz: 130, toneMidHz: 1100, toneTrebleHz: 3200, presenceHz: 5400, postLpHz: 6200, character: 'Class-A EL84 jangle, sparkling top-boost chime and grit' },
  { id: 'britJTM45', name: 'Brit Plexi JTM-45', family: 'British Crunch', preHpHz: 80, preMidHz: 900, preMidDb: 3.0, gainMult: 3.6, stages: 2, asym: 0.2, sag: 0.38, toneBassHz: 125, toneMidHz: 720, toneTrebleHz: 2500, presenceHz: 4500, postLpHz: 5400, character: '1962 blues-rock British plexi warmth and chewy bloom' },
  { id: 'britJCM800', name: 'Brit Stack 800', family: 'British Crunch', preHpHz: 115, preMidHz: 1150, preMidDb: 5.0, gainMult: 5.2, stages: 2, asym: 0.25, sag: 0.22, toneBassHz: 130, toneMidHz: 800, toneTrebleHz: 2800, presenceHz: 4800, postLpHz: 5500, character: '80s master-volume British roar with aggressive upper mids' },
  { id: 'britJCM900A', name: 'Brit Dual 900 Ch.A', family: 'British Crunch', preHpHz: 110, preMidHz: 1050, preMidDb: 4.5, gainMult: 5.8, stages: 2, asym: 0.24, sag: 0.2, toneBassHz: 120, toneMidHz: 850, toneTrebleHz: 2900, presenceHz: 4900, postLpHz: 5600, character: '90s alt-rock punchy crunch with diode-assisted bite' },
  { id: 'britJCM900B', name: 'Brit Dual 900 Ch.B', family: 'High Gain', preHpHz: 130, preMidHz: 1200, preMidDb: 5.5, gainMult: 8.5, stages: 3, asym: 0.28, sag: 0.18, toneBassHz: 120, toneMidHz: 900, toneTrebleHz: 3000, presenceHz: 5000, postLpHz: 5400, character: 'Saturated 90s British lead channel with singing sustain' },
  { id: 'hiHeadroom100', name: 'Brit Custom Hi-100', family: 'British Crunch', preHpHz: 75, preMidHz: 950, preMidDb: 2.0, gainMult: 2.6, stages: 2, asym: 0.12, sag: 0.12, toneBassHz: 110, toneMidHz: 750, toneTrebleHz: 2900, presenceHz: 5200, postLpHz: 6500, character: 'Massive arena headroom with crisp articulate punch' },
  { id: 'orangeClassic', name: 'Brit Citrus Classic', family: 'British Crunch', preHpHz: 85, preMidHz: 700, preMidDb: 4.5, gainMult: 4.6, stages: 2, asym: 0.26, sag: 0.32, toneBassHz: 135, toneMidHz: 620, toneTrebleHz: 2300, presenceHz: 4000, postLpHz: 4900, character: 'Thick woody British midrange crunch with dark fuzzy grind' },
  { id: 'orangeGraph120', name: 'Brit Citrus Graphic 120', family: 'British Crunch', preHpHz: 75, preMidHz: 650, preMidDb: 5.5, gainMult: 5.6, stages: 2, asym: 0.3, sag: 0.35, toneBassHz: 130, toneMidHz: 560, toneTrebleHz: 2200, presenceHz: 3900, postLpHz: 4700, character: '70s stoner-rock wooly 120W saturation and massive low end' },
  { id: 'xtcCh2Norm', name: 'Boutique XTC Ch.2 Normal', family: 'Boutique', preHpHz: 100, preMidHz: 950, preMidDb: 3.5, gainMult: 4.8, stages: 2, asym: 0.22, sag: 0.24, toneBassHz: 120, toneMidHz: 750, toneTrebleHz: 2700, presenceHz: 4700, postLpHz: 5600, character: 'Chewy modded-British crunch with liquid harmonic bloom' },
  { id: 'xtcCh2Plexi', name: 'Boutique XTC Ch.2 Plexi', family: 'Boutique', preHpHz: 95, preMidHz: 1000, preMidDb: 4.0, gainMult: 4.2, stages: 2, asym: 0.2, sag: 0.28, toneBassHz: 125, toneMidHz: 780, toneTrebleHz: 2800, presenceHz: 4900, postLpHz: 5900, character: 'Open raw vintage plexi bark with touch sensitivity' },
  { id: 'xtcCh2Struct', name: 'Boutique XTC Ch.2 Structure', family: 'Boutique', preHpHz: 115, preMidHz: 1100, preMidDb: 4.5, gainMult: 6.4, stages: 3, asym: 0.24, sag: 0.2, toneBassHz: 120, toneMidHz: 820, toneTrebleHz: 2850, presenceHz: 5000, postLpHz: 5500, character: 'Tighter high-structure modern hot-rodded crunch' },
  { id: 'slo88B', name: 'SLO-88 Preamp Ch.B', family: 'Boutique', preHpHz: 105, preMidHz: 1050, preMidDb: 4.2, gainMult: 5.5, stages: 2, asym: 0.24, sag: 0.22, toneBassHz: 120, toneMidHz: 760, toneTrebleHz: 2750, presenceHz: 4800, postLpHz: 5600, character: 'Harmonic-rich rack crunch with articulate string separation' },
  { id: 'modern5150', name: 'Modern 5150 High-Gain', family: 'High Gain', preHpHz: 155, preMidHz: 1350, preMidDb: 6.5, gainMult: 11.5, stages: 3, asym: 0.3, sag: 0.12, toneBassHz: 110, toneMidHz: 700, toneTrebleHz: 3100, presenceHz: 5200, postLpHz: 5300, character: 'Brutal tight 120W high-gain metal aggression and chainsaw midrange' },
  { id: 'rectoCh2', name: 'Dual Recto Ch.2 Vintage', family: 'High Gain', preHpHz: 125, preMidHz: 1100, preMidDb: 5.0, gainMult: 9.2, stages: 3, asym: 0.28, sag: 0.22, toneBassHz: 105, toneMidHz: 650, toneTrebleHz: 2900, presenceHz: 4700, postLpHz: 5100, character: 'Thick heavy American rock & metal saturation with deep lows' },
  { id: 'rectoCh3', name: 'Dual Recto Ch.3 Modern', family: 'High Gain', preHpHz: 145, preMidHz: 1400, preMidDb: 6.0, gainMult: 12.0, stages: 3, asym: 0.32, sag: 0.14, toneBassHz: 95, toneMidHz: 600, toneTrebleHz: 3200, presenceHz: 5500, postLpHz: 5400, character: 'Scooped crushing modern rectifier metal wall of sound' },
  { id: 'caliber50Lead', name: 'Caliber 50 Lead', family: 'High Gain', preHpHz: 135, preMidHz: 1150, preMidDb: 5.5, gainMult: 8.8, stages: 3, asym: 0.25, sag: 0.2, toneBassHz: 115, toneMidHz: 750, toneTrebleHz: 2800, presenceHz: 4800, postLpHz: 5200, character: 'Focused singing California lead sustain and tight rhythm' },
  { id: 'slo88C', name: 'SLO-88 Preamp Ch.C', family: 'High Gain', preHpHz: 140, preMidHz: 1250, preMidDb: 6.0, gainMult: 10.5, stages: 3, asym: 0.26, sag: 0.18, toneBassHz: 115, toneMidHz: 780, toneTrebleHz: 2950, presenceHz: 5100, postLpHz: 5400, character: 'Liquid cascading tube lead distortion with smooth singing overtones' },
  { id: 'xtcCh3Norm', name: 'Boutique XTC Ch.3 Normal', family: 'High Gain', preHpHz: 130, preMidHz: 1150, preMidDb: 5.5, gainMult: 9.8, stages: 3, asym: 0.26, sag: 0.2, toneBassHz: 115, toneMidHz: 740, toneTrebleHz: 2850, presenceHz: 4900, postLpHz: 5300, character: 'Thick muscular boutique lead channel with rich harmonics' },
  { id: 'xtcCh3Plexi', name: 'Boutique XTC Ch.3 Plexi', family: 'High Gain', preHpHz: 120, preMidHz: 1200, preMidDb: 5.0, gainMult: 8.2, stages: 3, asym: 0.24, sag: 0.22, toneBassHz: 120, toneMidHz: 800, toneTrebleHz: 2900, presenceHz: 5000, postLpHz: 5600, character: 'Roaring hot-rodded vintage British high-gain tone' },
  { id: 'xtcCh3Struct', name: 'Boutique XTC Ch.3 Structure', family: 'High Gain', preHpHz: 150, preMidHz: 1350, preMidDb: 6.2, gainMult: 11.8, stages: 3, asym: 0.29, sag: 0.14, toneBassHz: 110, toneMidHz: 760, toneTrebleHz: 3050, presenceHz: 5300, postLpHz: 5300, character: 'Maximum-saturation tight boutique metal and shred lead' },
];

export interface CabSpec {
  id: string;
  name: string;
  size: string;
  lowResHz: number;
  lowResDb: number;
  midDipHz: number;
  midDipDb: number;
  conePeakHz: number;
  conePeakDb: number;
  hiCutHz: number;
  hpHz: number;
  boxDecayMs: number;
}

export const CAB_MODELS: CabSpec[] = [
  { id: '1x10Celestion', name: '1x10 Brit Compact', size: '1x10', lowResHz: 145, lowResDb: 3.5, midDipHz: 580, midDipDb: -2.0, conePeakHz: 2800, conePeakDb: 4.5, hiCutHz: 4900, hpHz: 105, boxDecayMs: 14 },
  { id: '1x12Celestion', name: '1x12 Brit Open-Back', size: '1x12', lowResHz: 120, lowResDb: 4.0, midDipHz: 520, midDipDb: -2.5, conePeakHz: 2550, conePeakDb: 5.0, hiCutHz: 5100, hpHz: 88, boxDecayMs: 18 },
  { id: '1x12JensonAlnico', name: '1x12 Vintage Alnico Bell', size: '1x12', lowResHz: 130, lowResDb: 3.0, midDipHz: 620, midDipDb: -3.5, conePeakHz: 3300, conePeakDb: 6.0, hiCutHz: 5800, hpHz: 95, boxDecayMs: 16 },
  { id: '1x12TweedDeluxe', name: '1x12 Tweed Deluxe Combo', size: '1x12', lowResHz: 135, lowResDb: 4.5, midDipHz: 500, midDipDb: -1.5, conePeakHz: 2300, conePeakDb: 4.5, hiCutHz: 4700, hpHz: 92, boxDecayMs: 19 },
  { id: '2x12Celestion', name: '2x12 Brit Classic Twin', size: '2x12', lowResHz: 112, lowResDb: 4.8, midDipHz: 480, midDipDb: -2.8, conePeakHz: 2650, conePeakDb: 5.2, hiCutHz: 5200, hpHz: 80, boxDecayMs: 21 },
  { id: '2x12Jenson', name: '2x12 American Twin Open', size: '2x12', lowResHz: 108, lowResDb: 4.2, midDipHz: 560, midDipDb: -4.0, conePeakHz: 3450, conePeakDb: 5.5, hiCutHz: 6100, hpHz: 78, boxDecayMs: 20 },
  { id: '2x12Roland', name: '2x12 Stereo Jazz Clean', size: '2x12', lowResHz: 98, lowResDb: 2.5, midDipHz: 650, midDipDb: -1.5, conePeakHz: 3800, conePeakDb: 3.5, hiCutHz: 7400, hpHz: 65, boxDecayMs: 15 },
  { id: '2x12Soldano', name: '2x12 Boutique Closed', size: '2x12', lowResHz: 106, lowResDb: 5.5, midDipHz: 460, midDipDb: -3.0, conePeakHz: 2700, conePeakDb: 5.8, hiCutHz: 5300, hpHz: 76, boxDecayMs: 22 },
  { id: '4x10JensonVintage', name: '4x10 Tweed Bassman', size: '4x10', lowResHz: 118, lowResDb: 4.5, midDipHz: 540, midDipDb: -2.2, conePeakHz: 2950, conePeakDb: 4.8, hiCutHz: 5500, hpHz: 82, boxDecayMs: 22 },
  { id: '4x12CelestionVintage30', name: '4x12 Vintage-30 Rock Stack', size: '4x12', lowResHz: 102, lowResDb: 5.5, midDipHz: 440, midDipDb: -3.5, conePeakHz: 2850, conePeakDb: 6.5, hiCutHz: 5200, hpHz: 75, boxDecayMs: 24 },
  { id: '4x12EVH', name: '4x12 Arena Greenback Stack', size: '4x12', lowResHz: 108, lowResDb: 5.0, midDipHz: 470, midDipDb: -2.2, conePeakHz: 2450, conePeakDb: 5.8, hiCutHz: 4850, hpHz: 78, boxDecayMs: 23 },
  { id: '4x12EnglXXL', name: '4x12 Oversized Metal XXL', size: '4x12', lowResHz: 90, lowResDb: 6.5, midDipHz: 410, midDipDb: -4.2, conePeakHz: 3000, conePeakDb: 6.2, hiCutHz: 5400, hpHz: 68, boxDecayMs: 26 },
  { id: '4x12MesaBoogie', name: '4x12 Rectifier Slant Stack', size: '4x12', lowResHz: 95, lowResDb: 6.2, midDipHz: 430, midDipDb: -4.0, conePeakHz: 2900, conePeakDb: 6.4, hiCutHz: 5300, hpHz: 70, boxDecayMs: 25 },
  { id: 'orangeClassic', name: '4x12 Citrus Birch Closed', size: '4x12', lowResHz: 98, lowResDb: 6.0, midDipHz: 460, midDipDb: -1.8, conePeakHz: 2200, conePeakDb: 5.2, hiCutHz: 4600, hpHz: 72, boxDecayMs: 25 },
  { id: 'twinCab', name: '2x12 Classic Combo Open', size: '2x12', lowResHz: 112, lowResDb: 3.8, midDipHz: 550, midDipDb: -3.5, conePeakHz: 3200, conePeakDb: 5.0, hiCutHz: 5900, hpHz: 80, boxDecayMs: 19 },
  { id: '8x10Ampeg', name: '8x10 Classic Bass Fridge', size: '8x10', lowResHz: 68, lowResDb: 7.0, midDipHz: 360, midDipDb: -2.0, conePeakHz: 1650, conePeakDb: 4.0, hiCutHz: 3800, hpHz: 38, boxDecayMs: 28 },
];

export interface MicSpec {
  id: string;
  name: string;
  hpHz: number;
  presHz: number;
  presDb: number;
  airDb: number;
  lowWarmDb: number;
}

export const MIC_MODELS: MicSpec[] = [
  { id: 'shureSM57', name: 'Dynamic 57 (Punchy Mid)', hpHz: 85, presHz: 3600, presDb: 4.5, airDb: -2.5, lowWarmDb: 1.0 },
  { id: 'neumannU87', name: 'Condenser 87 (Studio Air)', hpHz: 45, presHz: 4800, presDb: 2.0, airDb: 3.5, lowWarmDb: 1.5 },
  { id: 'royer121', name: 'Ribbon 121 (Warm Fat)', hpHz: 50, presHz: 2200, presDb: -1.0, airDb: -5.5, lowWarmDb: 4.2 },
  { id: 'akg414', name: 'Condenser 414 (Crisp Hi-Fi)', hpHz: 40, presHz: 5500, presDb: 2.5, airDb: 4.2, lowWarmDb: 0.5 },
  { id: 'electrovoiceRE20', name: 'Broadcast RE-20 (Tight Flat)', hpHz: 42, presHz: 3100, presDb: 1.0, airDb: -0.5, lowWarmDb: 2.0 },
];

export const MIC_POSITIONS: EnumOption[] = [
  { value: 'onAxis', label: 'On-Axis (Center Cap)' },
  { value: 'offAxis', label: 'Off-Axis (Cone Edge)' },
  { value: 'far', label: 'Room / Far Mic' },
];

const AMP_OPTIONS: EnumOption[] = AMP_MODELS.map((a) => ({
  value: a.id,
  label: `[${a.family}] ${a.name}`,
  group: a.family,
}));

const CAB_OPTIONS: EnumOption[] = CAB_MODELS.map((c) => ({
  value: c.id,
  label: c.name,
}));

const MIC_OPTIONS: EnumOption[] = MIC_MODELS.map((m) => ({
  value: m.id,
  label: m.name,
}));

export const EFFECTS_CATALOG: EffectSpec[] = [
  {
    slug: 'proAmpHead',
    name: 'Pro Tube Amp Head',
    shortName: 'PRO AMP',
    category: 'amps',
    description: 'All 28 studio guitar & bass tube amp models with multi-stage saturation & tone stack',
    accent: '#f97316',
    chassis: '#1a1b1f',
    width: 'xl',
    layout: 'amp',
    params: [
      { id: 'ampModel', name: 'Amp Model', type: 'enum', default: 'britJCM800', options: AMP_OPTIONS },
      { id: 'drive', name: 'Drive', type: 'float', min: 0, max: 10, step: 0.1, default: 5.5 },
      { id: 'bass', name: 'Bass', type: 'float', min: 0, max: 10, step: 0.1, default: 5.0 },
      { id: 'mid', name: 'Mid', type: 'float', min: 0, max: 10, step: 0.1, default: 5.5 },
      { id: 'treble', name: 'Treble', type: 'float', min: 0, max: 10, step: 0.1, default: 6.0 },
      { id: 'presence', name: 'Presence', type: 'float', min: 0, max: 10, step: 0.1, default: 5.0 },
      { id: 'volume', name: 'Master', type: 'float', min: 0, max: 10, step: 0.1, default: 6.5 },
    ],
  },
  {
    slug: 'comboGuitarAmp',
    name: 'Combo Guitar Amp',
    shortName: 'COMBO AMP',
    category: 'amps',
    description: 'All-in-one guitar amp head + integrated speaker cabinet selector',
    accent: '#fb923c',
    chassis: '#241e1a',
    width: 'lg',
    layout: 'amp',
    params: [
      { id: 'ampModel', name: 'Voicing', type: 'enum', default: 'americanTwin', options: AMP_OPTIONS },
      { id: 'irType', name: 'Built-in Cab', type: 'enum', default: '2x12Jenson', options: [{ value: 'none', label: 'Direct (No Cab)' }, ...CAB_OPTIONS] },
      { id: 'drive', name: 'Drive', type: 'float', min: 0, max: 10, step: 0.1, default: 4.0 },
      { id: 'bass', name: 'Bass', type: 'float', min: 0, max: 10, step: 0.1, default: 5.5 },
      { id: 'mid', name: 'Mid', type: 'float', min: 0, max: 10, step: 0.1, default: 5.0 },
      { id: 'treble', name: 'Treble', type: 'float', min: 0, max: 10, step: 0.1, default: 6.0 },
      { id: 'presence', name: 'Presence', type: 'float', min: 0, max: 10, step: 0.1, default: 5.0 },
      { id: 'master', name: 'Master', type: 'float', min: 0, max: 10, step: 0.1, default: 6.5 },
    ],
  },
  {
    slug: 'acSimulator',
    name: 'Acoustic Simulator',
    shortName: 'ACOUSTIC SIM',
    category: 'amps',
    description: 'Transforms electric guitar pickups into resonant acoustic guitar body tones',
    accent: '#d97706',
    chassis: '#3b2414',
    width: 'md',
    params: [
      { id: 'mode', name: 'Body Type', type: 'enum', default: 'standard', options: [
        { value: 'standard', label: 'Dreadnought' },
        { value: 'jumbo', label: 'Jumbo' },
        { value: 'bright', label: 'Piezo Bright' },
        { value: 'warm', label: 'Parlor Warm' },
      ]},
      { id: 'body', name: 'Body', type: 'float', min: 0, max: 10, step: 0.1, default: 6.0 },
      { id: 'top', name: 'Top', type: 'float', min: 0, max: 10, step: 0.1, default: 5.5 },
      { id: 'level', name: 'Level', type: 'float', min: 0, max: 10, step: 0.1, default: 6.5 },
    ],
  },
  {
    slug: 'guitarCab',
    name: 'Pro Guitar Cabinet',
    shortName: 'GUITAR CAB',
    category: 'cabinets',
    description: '16 speaker cabinets x 5 studio microphones x 3 mic positions (convolver IR)',
    accent: '#eab308',
    chassis: '#1d1c19',
    width: 'lg',
    layout: 'cab',
    params: [
      { id: 'cabModel', name: 'Cabinet', type: 'enum', default: '4x12CelestionVintage30', options: CAB_OPTIONS },
      { id: 'micModel', name: 'Microphone', type: 'enum', default: 'shureSM57', options: MIC_OPTIONS },
      { id: 'micPosition', name: 'Mic Position', type: 'enum', default: 'onAxis', options: MIC_POSITIONS },
      { id: 'lowCut', name: 'Low Cut', type: 'float', min: 20, max: 200, step: 1, default: 60, unit: 'Hz' },
      { id: 'hiCut', name: 'Hi Cut', type: 'float', min: 3000, max: 14000, step: 50, default: 9500, unit: 'Hz' },
      { id: 'level', name: 'Output', type: 'float', min: -12, max: 12, step: 0.5, default: 0, unit: 'dB', bipolar: true },
    ],
  },
  {
    slug: 'cabinetSimple',
    name: 'Classic IR Cabinet',
    shortName: 'CLASSIC CAB',
    category: 'cabinets',
    description: 'Quick single-selector speaker cabinet IR simulator',
    accent: '#ca8a04',
    chassis: '#211f1a',
    width: 'sm',
    layout: 'cab',
    params: [
      { id: 'irType', name: 'Cab Model', type: 'enum', default: '2x12Celestion', options: CAB_OPTIONS },
      { id: 'level', name: 'Level', type: 'float', min: -12, max: 12, step: 0.5, default: 0, unit: 'dB', bipolar: true },
    ],
  },
  {
    slug: 'tubeScreamer2',
    name: 'Green Tube Screamer',
    shortName: 'TUBE DRIVE',
    category: 'distortion',
    description: 'Classic mid-humped soft-clipping green overdrive — tightens high-gain amps',
    accent: '#22c55e',
    chassis: '#14331d',
    width: 'md',
    params: [
      { id: 'drive', name: 'Drive', type: 'float', min: 0, max: 10, step: 0.1, default: 4.5 },
      { id: 'tone', name: 'Tone', type: 'float', min: 0, max: 10, step: 0.1, default: 6.0 },
      { id: 'level', name: 'Level', type: 'float', min: 0, max: 10, step: 0.1, default: 6.5 },
    ],
  },
  {
    slug: 'bossBD2',
    name: 'Blues Driver OD',
    shortName: 'BLUES OD',
    category: 'distortion',
    description: 'Touch-sensitive dynamic blues overdrive with open harmonic crunch',
    accent: '#3b82f6',
    chassis: '#132245',
    width: 'md',
    params: [
      { id: 'gain', name: 'Gain', type: 'float', min: 0, max: 10, step: 0.1, default: 5.0 },
      { id: 'tone', name: 'Tone', type: 'float', min: 0, max: 10, step: 0.1, default: 5.5 },
      { id: 'level', name: 'Level', type: 'float', min: 0, max: 10, step: 0.1, default: 6.0 },
    ],
  },
  {
    slug: 'proCoRat',
    name: 'Vintage Rodent Dist',
    shortName: 'RODENT DIST',
    category: 'distortion',
    description: 'Hard-clipping op-amp rock distortion with reverse high-cut filter',
    accent: '#e2e8f0',
    chassis: '#18181b',
    width: 'md',
    params: [
      { id: 'distortion', name: 'Distortion', type: 'float', min: 0, max: 10, step: 0.1, default: 6.5 },
      { id: 'filter', name: 'Filter', type: 'float', min: 0, max: 10, step: 0.1, default: 4.0 },
      { id: 'volume', name: 'Volume', type: 'float', min: 0, max: 10, step: 0.1, default: 6.0 },
    ],
  },
  {
    slug: 'mxrDistortion',
    name: 'Classic Yellow Dist+',
    shortName: 'DIST+',
    category: 'distortion',
    description: 'Raw 70s germanium hard-clipping rock distortion pedal',
    accent: '#facc15',
    chassis: '#42360c',
    width: 'sm',
    params: [
      { id: 'distortion', name: 'Distortion', type: 'float', min: 0, max: 10, step: 0.1, default: 6.5 },
      { id: 'output', name: 'Output', type: 'float', min: 0, max: 10, step: 0.1, default: 6.0 },
    ],
  },
  {
    slug: 'bossMT2',
    name: 'Metal Zone High-Gain',
    shortName: 'METAL ZONE',
    category: 'distortion',
    description: 'Extreme dual-stage metal distortion with sweepable parametric mid EQ',
    accent: '#f97316',
    chassis: '#141417',
    width: 'lg',
    params: [
      { id: 'distortion', name: 'Dist', type: 'float', min: 0, max: 10, step: 0.1, default: 7.5 },
      { id: 'low', name: 'Low', type: 'float', min: -12, max: 12, step: 0.5, default: 3.0, unit: 'dB', bipolar: true },
      { id: 'mid', name: 'Mid', type: 'float', min: -12, max: 12, step: 0.5, default: -4.0, unit: 'dB', bipolar: true },
      { id: 'midFreq', name: 'Mid Freq', type: 'float', min: 200, max: 3500, step: 20, default: 750, unit: 'Hz' },
      { id: 'high', name: 'High', type: 'float', min: -12, max: 12, step: 0.5, default: 3.0, unit: 'dB', bipolar: true },
      { id: 'level', name: 'Level', type: 'float', min: 0, max: 10, step: 0.1, default: 6.0 },
    ],
  },
  {
    slug: 'bigMuffPi',
    name: 'Big Sustain Fuzz',
    shortName: 'BIG FUZZ',
    category: 'distortion',
    description: '4-stage creamy violin-like fuzz with signature scooped mid tone stack',
    accent: '#ef4444',
    chassis: '#26262b',
    width: 'md',
    params: [
      { id: 'sustain', name: 'Sustain', type: 'float', min: 0, max: 10, step: 0.1, default: 7.0 },
      { id: 'tone', name: 'Tone', type: 'float', min: 0, max: 10, step: 0.1, default: 5.5 },
      { id: 'volume', name: 'Volume', type: 'float', min: 0, max: 10, step: 0.1, default: 6.0 },
    ],
  },
  {
    slug: 'fuzzFace',
    name: 'Vintage Round Fuzz',
    shortName: 'VINT FUZZ',
    category: 'distortion',
    description: 'Warm woolly 60s transistor fuzz that cleans up with guitar dynamics',
    accent: '#dc2626',
    chassis: '#3b1518',
    width: 'sm',
    params: [
      { id: 'fuzz', name: 'Fuzz', type: 'float', min: 0, max: 10, step: 0.1, default: 7.5 },
      { id: 'volume', name: 'Volume', type: 'float', min: 0, max: 10, step: 0.1, default: 6.0 },
    ],
  },
  {
    slug: 'overdrive',
    name: 'Warm Crunch Overdrive',
    shortName: 'OVERDRIVE',
    category: 'distortion',
    description: 'Smooth asymmetrical warm saturation for rhythm & lead boost',
    accent: '#f59e0b',
    chassis: '#33250e',
    width: 'md',
    params: [
      { id: 'drive', name: 'Drive', type: 'float', min: 0, max: 10, step: 0.1, default: 5.0 },
      { id: 'tone', name: 'Tone', type: 'float', min: 0, max: 10, step: 0.1, default: 5.5 },
      { id: 'level', name: 'Level', type: 'float', min: 0, max: 10, step: 0.1, default: 6.5 },
    ],
  },
  {
    slug: 'bitBandit',
    name: 'Bitcrusher / Lo-Fi',
    shortName: 'BITCRUSH',
    category: 'distortion',
    description: 'Sample-rate reduction and bit-depth crunch for industrial & synth-guitar textures',
    accent: '#f43f5e',
    chassis: '#2a121b',
    width: 'md',
    params: [
      { id: 'bits', name: 'Bit Depth', type: 'float', min: 2, max: 16, step: 1, default: 6, unit: 'bit' },
      { id: 'downsample', name: 'Crush', type: 'float', min: 1, max: 24, step: 1, default: 6, unit: 'x' },
      { id: 'mix', name: 'Mix', type: 'float', min: 0, max: 100, step: 1, default: 65, unit: '%' },
    ],
  },
  {
    slug: 'tapeSimulator',
    name: 'Analog Tape Sim',
    shortName: 'TAPE SIM',
    category: 'distortion',
    description: 'Warm magnetic tape saturation with organic wow, flutter & high rolloff',
    accent: '#d97706',
    chassis: '#261e16',
    width: 'md',
    params: [
      { id: 'drive', name: 'Saturation', type: 'float', min: 0, max: 10, step: 0.1, default: 4.5 },
      { id: 'wow', name: 'Wow/Flutter', type: 'float', min: 0, max: 10, step: 0.1, default: 2.5 },
      { id: 'tone', name: 'Warmth', type: 'float', min: 0, max: 10, step: 0.1, default: 6.0 },
      { id: 'mix', name: 'Mix', type: 'float', min: 0, max: 100, step: 1, default: 80, unit: '%' },
    ],
  },
  {
    slug: 'expGate',
    name: 'Noise Gate / Expander',
    shortName: 'NOISE GATE',
    category: 'dynamics',
    description: 'Fast tight noise gate to eliminate single-coil hum & high-gain hiss',
    accent: '#06b6d4',
    chassis: '#13262c',
    width: 'md',
    params: [
      { id: 'threshold', name: 'Threshold', type: 'float', min: -80, max: -10, step: 1, default: -48, unit: 'dB' },
      { id: 'attack', name: 'Attack', type: 'float', min: 1, max: 50, step: 1, default: 5, unit: 'ms' },
      { id: 'release', name: 'Release', type: 'float', min: 20, max: 500, step: 5, default: 120, unit: 'ms' },
      { id: 'range', name: 'Reduction', type: 'float', min: -80, max: 0, step: 1, default: -60, unit: 'dB' },
    ],
  },
  {
    slug: 'rossCompr',
    name: 'Classic Guitar Comp',
    shortName: 'ROSS COMP',
    category: 'dynamics',
    description: 'Iconic 2-knob guitar sustain compressor for country twang & funk',
    accent: '#94a3b8',
    chassis: '#1f232b',
    width: 'sm',
    params: [
      { id: 'sustain', name: 'Sustain', type: 'float', min: 0, max: 10, step: 0.1, default: 5.5 },
      { id: 'level', name: 'Level', type: 'float', min: 0, max: 10, step: 0.1, default: 6.0 },
    ],
  },
  {
    slug: 'compr1176',
    name: 'FET 1176 Compressor',
    shortName: 'FET 1176',
    category: 'dynamics',
    description: 'Ultra-fast studio FET limiting amplifier with punchy harmonic grab',
    accent: '#38bdf8',
    chassis: '#181c22',
    width: 'lg',
    params: [
      { id: 'input', name: 'Input', type: 'float', min: 0, max: 10, step: 0.1, default: 5.5 },
      { id: 'output', name: 'Output', type: 'float', min: 0, max: 10, step: 0.1, default: 5.5 },
      { id: 'attack', name: 'Attack', type: 'float', min: 0.1, max: 30, step: 0.5, default: 3, unit: 'ms' },
      { id: 'release', name: 'Release', type: 'float', min: 40, max: 800, step: 10, default: 200, unit: 'ms' },
      { id: 'ratio', name: 'Ratio', type: 'enum', default: '4', options: [
        { value: '4', label: '4:1' },
        { value: '8', label: '8:1' },
        { value: '12', label: '12:1' },
        { value: '20', label: '20:1 (All)' },
      ]},
    ],
  },
  {
    slug: 'la2aCompr',
    name: 'Optical LA-2A Leveler',
    shortName: 'OPTICAL 2A',
    category: 'dynamics',
    description: 'Smooth tube-optical leveling compressor for warm lush guitar sustain',
    accent: '#cbd5e1',
    chassis: '#262930',
    width: 'md',
    params: [
      { id: 'peakReduction', name: 'Peak Red.', type: 'float', min: 0, max: 10, step: 0.1, default: 5.0 },
      { id: 'gain', name: 'Gain', type: 'float', min: 0, max: 10, step: 0.1, default: 5.5 },
      { id: 'mode', name: 'Mode', type: 'enum', default: 'compress', options: [
        { value: 'compress', label: 'Compress' },
        { value: 'limit', label: 'Limit' },
      ]},
    ],
  },
  {
    slug: 'cleanLimiter',
    name: 'Clean Studio Limiter',
    shortName: 'LIMITER',
    category: 'dynamics',
    description: 'Transparent brickwall peak limiter to prevent output clipping',
    accent: '#0ea5e9',
    chassis: '#13202e',
    width: 'sm',
    params: [
      { id: 'ceiling', name: 'Ceiling', type: 'float', min: -12, max: -0.1, step: 0.1, default: -1.0, unit: 'dB' },
      { id: 'boost', name: 'Input Boost', type: 'float', min: 0, max: 18, step: 0.5, default: 3.0, unit: 'dB' },
    ],
  },
  {
    slug: 'shaper',
    name: 'Transient Shaper',
    shortName: 'TRANSIENT',
    category: 'dynamics',
    description: 'Sculpt pick attack punch and note sustain independently',
    accent: '#22d3ee',
    chassis: '#15242b',
    width: 'md',
    params: [
      { id: 'attack', name: 'Attack', type: 'float', min: -10, max: 10, step: 0.5, default: 2.0, bipolar: true },
      { id: 'sustain', name: 'Sustain', type: 'float', min: -10, max: 10, step: 0.5, default: 0, bipolar: true },
      { id: 'output', name: 'Output', type: 'float', min: -12, max: 12, step: 0.5, default: 0, unit: 'dB', bipolar: true },
    ],
  },
  {
    slug: 'bossGE7',
    name: '7-Band Graphic Guitar EQ',
    shortName: '7-BAND EQ',
    category: 'eq',
    description: 'Classic 7-band guitar graphic equalizer (100Hz to 6.4kHz + Level)',
    accent: '#22c55e',
    chassis: '#26292e',
    width: 'xl',
    layout: 'eq7',
    params: [
      { id: 'b100', name: '100', type: 'float', min: -15, max: 15, step: 0.5, default: 0, unit: 'dB', bipolar: true },
      { id: 'b200', name: '200', type: 'float', min: -15, max: 15, step: 0.5, default: 0, unit: 'dB', bipolar: true },
      { id: 'b400', name: '400', type: 'float', min: -15, max: 15, step: 0.5, default: 0, unit: 'dB', bipolar: true },
      { id: 'b800', name: '800', type: 'float', min: -15, max: 15, step: 0.5, default: 0, unit: 'dB', bipolar: true },
      { id: 'b1600', name: '1.6k', type: 'float', min: -15, max: 15, step: 0.5, default: 0, unit: 'dB', bipolar: true },
      { id: 'b3200', name: '3.2k', type: 'float', min: -15, max: 15, step: 0.5, default: 0, unit: 'dB', bipolar: true },
      { id: 'b6400', name: '6.4k', type: 'float', min: -15, max: 15, step: 0.5, default: 0, unit: 'dB', bipolar: true },
      { id: 'level', name: 'Level', type: 'float', min: -15, max: 15, step: 0.5, default: 0, unit: 'dB', bipolar: true },
    ],
  },
  {
    slug: 'threeBandEq2',
    name: '3-Band Studio EQ',
    shortName: '3-BAND EQ',
    category: 'eq',
    description: 'Fast musical Low / Mid / High guitar tone shaper',
    accent: '#4ade80',
    chassis: '#16281c',
    width: 'md',
    params: [
      { id: 'low', name: 'Low', type: 'float', min: -12, max: 12, step: 0.5, default: 0, unit: 'dB', bipolar: true },
      { id: 'mid', name: 'Mid', type: 'float', min: -12, max: 12, step: 0.5, default: 0, unit: 'dB', bipolar: true },
      { id: 'high', name: 'High', type: 'float', min: -12, max: 12, step: 0.5, default: 0, unit: 'dB', bipolar: true },
    ],
  },
  {
    slug: 'visualEq',
    name: 'Parametric EQ',
    shortName: 'PARAM EQ',
    category: 'eq',
    description: '4-band surgical parametric equalizer with High-Pass & Sweepable Mid',
    accent: '#10b981',
    chassis: '#13241f',
    width: 'lg',
    params: [
      { id: 'hpFreq', name: 'Low Cut', type: 'float', min: 20, max: 300, step: 5, default: 65, unit: 'Hz' },
      { id: 'lowGain', name: 'Low Shelf', type: 'float', min: -12, max: 12, step: 0.5, default: 0, unit: 'dB', bipolar: true },
      { id: 'midFreq', name: 'Mid Freq', type: 'float', min: 200, max: 5000, step: 25, default: 1000, unit: 'Hz' },
      { id: 'midGain', name: 'Mid Gain', type: 'float', min: -12, max: 12, step: 0.5, default: 0, unit: 'dB', bipolar: true },
      { id: 'midQ', name: 'Mid Q', type: 'float', min: 0.4, max: 8, step: 0.1, default: 1.4 },
      { id: 'highGain', name: 'High Shelf', type: 'float', min: -12, max: 12, step: 0.5, default: 0, unit: 'dB', bipolar: true },
    ],
  },
  {
    slug: 'autoWah',
    name: 'Auto-Wah / Envelope Filter',
    shortName: 'AUTO WAH',
    category: 'eq',
    description: 'Dynamic funky envelope-controlled wah filter that reacts to picking',
    accent: '#84cc16',
    chassis: '#212b11',
    width: 'md',
    params: [
      { id: 'sensitivity', name: 'Sens', type: 'float', min: 0, max: 10, step: 0.1, default: 6.0 },
      { id: 'rate', name: 'LFO Sweep', type: 'float', min: 0, max: 8, step: 0.1, default: 1.6, unit: 'Hz' },
      { id: 'resonance', name: 'Peak Q', type: 'float', min: 1, max: 16, step: 0.5, default: 6.5 },
      { id: 'range', name: 'Range', type: 'float', min: 0, max: 10, step: 0.1, default: 6.5 },
    ],
  },
  {
    slug: 'filter',
    name: 'Resonant Tone Filter',
    shortName: 'FILTER',
    category: 'eq',
    description: 'Low-Pass / High-Pass / Band-Pass resonant sweep filter',
    accent: '#14b8a6',
    chassis: '#132826',
    width: 'md',
    params: [
      { id: 'mode', name: 'Type', type: 'enum', default: 'lowpass', options: [
        { value: 'lowpass', label: 'Low-Pass' },
        { value: 'highpass', label: 'High-Pass' },
        { value: 'bandpass', label: 'Band-Pass' },
      ]},
      { id: 'cutoff', name: 'Cutoff', type: 'float', min: 100, max: 12000, step: 20, default: 2400, unit: 'Hz' },
      { id: 'resonance', name: 'Resonance', type: 'float', min: 0.5, max: 15, step: 0.2, default: 2.0 },
    ],
  },
  {
    slug: 'bossCE5',
    name: 'Stereo Chorus Ensemble',
    shortName: 'CHORUS CE',
    category: 'modulation',
    description: 'Lush 80s analog stereo guitar chorus with low/high tone filters',
    accent: '#38bdf8',
    chassis: '#13283d',
    width: 'lg',
    params: [
      { id: 'rate', name: 'Rate', type: 'float', min: 0.1, max: 6, step: 0.1, default: 1.2, unit: 'Hz' },
      { id: 'depth', name: 'Depth', type: 'float', min: 0, max: 10, step: 0.1, default: 5.5 },
      { id: 'lowFilter', name: 'Low Cut', type: 'float', min: 20, max: 600, step: 10, default: 100, unit: 'Hz' },
      { id: 'highFilter', name: 'Hi Cut', type: 'float', min: 1500, max: 12000, step: 100, default: 7500, unit: 'Hz' },
      { id: 'mix', name: 'E.Level', type: 'float', min: 0, max: 100, step: 1, default: 48, unit: '%' },
    ],
  },
  {
    slug: 'dimensionD',
    name: 'Dimension Stereo Chorus',
    shortName: 'DIM-D',
    category: 'modulation',
    description: '4-button studio rack spatial widener & motionless lush stereo chorus',
    accent: '#c084fc',
    chassis: '#251836',
    width: 'sm',
    params: [
      { id: 'mode', name: 'Dimension Mode', type: 'enum', default: '2', options: [
        { value: '1', label: 'Mode 1 (Subtle)' },
        { value: '2', label: 'Mode 2 (Rich)' },
        { value: '3', label: 'Mode 3 (Wide)' },
        { value: '4', label: 'Mode 4 (Lush)' },
      ]},
      { id: 'mix', name: 'Mix', type: 'float', min: 0, max: 100, step: 1, default: 55, unit: '%' },
    ],
  },
  {
    slug: 'mxrPhase90',
    name: 'Orange 4-Stage Phaser',
    shortName: 'PHASE 90',
    category: 'modulation',
    description: 'Classic single-knob warm swirling 4-stage analog phaser',
    accent: '#fb923c',
    chassis: '#43200e',
    width: 'sm',
    params: [
      { id: 'speed', name: 'Speed', type: 'float', min: 0.1, max: 8, step: 0.1, default: 1.4, unit: 'Hz' },
      { id: 'scriptMode', name: 'Voicing', type: 'enum', default: 'block', options: [
        { value: 'script', label: 'Script (Smooth)' },
        { value: 'block', label: 'Block (Chewy)' },
      ]},
    ],
  },
  {
    slug: 'ehSmallStone',
    name: 'Classic Small Phaser',
    shortName: 'SMALL PHASE',
    category: 'modulation',
    description: 'Deep liquid psychedelic phaser with Color feedback toggle',
    accent: '#a855f7',
    chassis: '#261733',
    width: 'sm',
    params: [
      { id: 'rate', name: 'Rate', type: 'float', min: 0.1, max: 7, step: 0.1, default: 0.8, unit: 'Hz' },
      { id: 'color', name: 'Color', type: 'enum', default: 'up', options: [
        { value: 'down', label: 'Down (Warm)' },
        { value: 'up', label: 'Up (Deep Jet)' },
      ]},
    ],
  },
  {
    slug: 'bossVB2',
    name: 'Classic Pitch Vibrato',
    shortName: 'VIBRATO',
    category: 'modulation',
    description: 'True BBD pitch-bend vibrato for lo-fi indie & dreamy chords',
    accent: '#60a5fa',
    chassis: '#17233b',
    width: 'md',
    params: [
      { id: 'rate', name: 'Rate', type: 'float', min: 0.5, max: 10, step: 0.1, default: 4.5, unit: 'Hz' },
      { id: 'depth', name: 'Depth', type: 'float', min: 0, max: 10, step: 0.1, default: 4.5 },
      { id: 'mix', name: 'Mix', type: 'float', min: 0, max: 100, step: 1, default: 100, unit: '%' },
    ],
  },
  {
    slug: 'mxrUnivibe',
    name: 'Optical Uni-Vibe',
    shortName: 'UNI-VIBE',
    category: 'modulation',
    description: '60s pulsating photocell throb — iconic Hendrix & Gilmour swirl',
    accent: '#e879f9',
    chassis: '#28152b',
    width: 'md',
    params: [
      { id: 'speed', name: 'Speed', type: 'float', min: 0.2, max: 9, step: 0.1, default: 2.2, unit: 'Hz' },
      { id: 'intensity', name: 'Depth', type: 'float', min: 0, max: 10, step: 0.1, default: 6.5 },
      { id: 'mode', name: 'Mode', type: 'enum', default: 'chorus', options: [
        { value: 'chorus', label: 'Chorus (Throb)' },
        { value: 'vibrato', label: 'Vibrato (Wet)' },
      ]},
    ],
  },
  {
    slug: 'flanger',
    name: 'Jet Studio Flanger',
    shortName: 'FLANGER',
    category: 'modulation',
    description: 'Metallic sweeping jet-plane comb modulation with resonance feedback',
    accent: '#a78bfa',
    chassis: '#201836',
    width: 'md',
    params: [
      { id: 'rate', name: 'Rate', type: 'float', min: 0.05, max: 4, step: 0.05, default: 0.4, unit: 'Hz' },
      { id: 'depth', name: 'Depth', type: 'float', min: 0, max: 10, step: 0.1, default: 6.0 },
      { id: 'feedback', name: 'Feedback', type: 'float', min: -85, max: 85, step: 5, default: 55, unit: '%', bipolar: true },
      { id: 'mix', name: 'Mix', type: 'float', min: 0, max: 100, step: 1, default: 50, unit: '%' },
    ],
  },
  {
    slug: 'tremolo',
    name: 'Optical Amp Tremolo',
    shortName: 'TREMOLO',
    category: 'modulation',
    description: 'Vintage amp pulse amplitude modulation with selectable wave shape',
    accent: '#2dd4bf',
    chassis: '#132928',
    width: 'md',
    params: [
      { id: 'rate', name: 'Rate', type: 'float', min: 0.5, max: 14, step: 0.1, default: 5.0, unit: 'Hz' },
      { id: 'depth', name: 'Depth', type: 'float', min: 0, max: 100, step: 1, default: 60, unit: '%' },
      { id: 'wave', name: 'Wave', type: 'enum', default: 'sine', options: [
        { value: 'sine', label: 'Sine (Bias)' },
        { value: 'triangle', label: 'Triangle' },
        { value: 'square', label: 'Square (Chop)' },
      ]},
    ],
  },
  {
    slug: 'autoPan',
    name: 'Stereo Auto-Pan',
    shortName: 'AUTO-PAN',
    category: 'modulation',
    description: 'Smooth stereo left-right panning modulation',
    accent: '#818cf8',
    chassis: '#181c36',
    width: 'sm',
    params: [
      { id: 'rate', name: 'Rate', type: 'float', min: 0.1, max: 8, step: 0.1, default: 1.5, unit: 'Hz' },
      { id: 'depth', name: 'Width', type: 'float', min: 0, max: 100, step: 1, default: 75, unit: '%' },
    ],
  },
  {
    slug: 'ddelay',
    name: 'Digital Studio Delay',
    shortName: 'DIGI DELAY',
    category: 'delay',
    description: 'Clean crisp digital guitar echo with warm tone dampening',
    accent: '#3b82f6',
    chassis: '#132138',
    width: 'md',
    params: [
      { id: 'time', name: 'Time', type: 'float', min: 30, max: 1500, step: 5, default: 360, unit: 'ms' },
      { id: 'feedback', name: 'Feedback', type: 'float', min: 0, max: 90, step: 1, default: 38, unit: '%' },
      { id: 'tone', name: 'Tone', type: 'float', min: 500, max: 12000, step: 100, default: 4800, unit: 'Hz' },
      { id: 'mix', name: 'Mix', type: 'float', min: 0, max: 100, step: 1, default: 32, unit: '%' },
    ],
  },
  {
    slug: 'pingpongDelay',
    name: 'Stereo Ping-Pong Delay',
    shortName: 'PING-PONG',
    category: 'delay',
    description: 'Bouncing left-right stereo echo for wide atmospheric solos',
    accent: '#60a5fa',
    chassis: '#15243b',
    width: 'md',
    params: [
      { id: 'time', name: 'Time', type: 'float', min: 40, max: 1500, step: 5, default: 375, unit: 'ms' },
      { id: 'feedback', name: 'Feedback', type: 'float', min: 0, max: 90, step: 1, default: 42, unit: '%' },
      { id: 'tone', name: 'Filter', type: 'float', min: 500, max: 10000, step: 100, default: 3800, unit: 'Hz' },
      { id: 'mix', name: 'Mix', type: 'float', min: 0, max: 100, step: 1, default: 35, unit: '%' },
    ],
  },
  {
    slug: 'beatSyncDelay',
    name: 'Beat-Sync Echo',
    shortName: 'SYNC DELAY',
    category: 'delay',
    description: 'Tempo-locked dotted-eighth, quarter & triplet guitar delay',
    accent: '#0284c7',
    chassis: '#122636',
    width: 'md',
    params: [
      { id: 'subdiv', name: 'Note', type: 'enum', default: '0.75', options: [
        { value: '0.25', label: '1/16' },
        { value: '0.5', label: '1/8' },
        { value: '0.75', label: '1/8 Dotted' },
        { value: '1', label: '1/4' },
        { value: '1.5', label: '1/4 Dotted' },
        { value: '2', label: '1/2' },
      ]},
      { id: 'feedback', name: 'Feedback', type: 'float', min: 0, max: 90, step: 1, default: 42, unit: '%' },
      { id: 'tone', name: 'Tone', type: 'float', min: 600, max: 10000, step: 100, default: 4200, unit: 'Hz' },
      { id: 'mix', name: 'Mix', type: 'float', min: 0, max: 100, step: 1, default: 35, unit: '%' },
    ],
  },
  {
    slug: 'reverser',
    name: 'Ambient Swell / Reverse',
    shortName: 'SWELL ECHO',
    category: 'delay',
    description: 'Psychedelic reverse-envelope multi-tap echo trails',
    accent: '#38bdf8',
    chassis: '#162133',
    width: 'md',
    params: [
      { id: 'time', name: 'Interval', type: 'float', min: 150, max: 1400, step: 10, default: 520, unit: 'ms' },
      { id: 'feedback', name: 'Feedback', type: 'float', min: 0, max: 85, step: 1, default: 48, unit: '%' },
      { id: 'mix', name: 'Mix', type: 'float', min: 0, max: 100, step: 1, default: 45, unit: '%' },
    ],
  },
  {
    slug: 'springReverb2',
    name: 'Vintage Spring Reverb',
    shortName: 'SPRING VERB',
    category: 'reverb',
    description: 'Surf & blues tank spring reverb with metallic drip and boing',
    accent: '#818cf8',
    chassis: '#1d1f36',
    width: 'md',
    params: [
      { id: 'dwell', name: 'Dwell', type: 'float', min: 0.3, max: 4.5, step: 0.1, default: 1.8, unit: 's' },
      { id: 'tone', name: 'Tone', type: 'float', min: 1000, max: 10000, step: 100, default: 4200, unit: 'Hz' },
      { id: 'mix', name: 'Mix', type: 'float', min: 0, max: 100, step: 1, default: 32, unit: '%' },
    ],
  },
  {
    slug: 'shimmerReverb',
    name: 'Shimmer Ambient Reverb',
    shortName: 'SHIMMER',
    category: 'reverb',
    description: 'Ethereal cathedral reverb with glowing upper-harmonic octave shimmer',
    accent: '#c084fc',
    chassis: '#241736',
    width: 'md',
    params: [
      { id: 'decay', name: 'Decay', type: 'float', min: 1.0, max: 8.0, step: 0.2, default: 4.2, unit: 's' },
      { id: 'shimmer', name: 'Shimmer', type: 'float', min: 0, max: 100, step: 1, default: 55, unit: '%' },
      { id: 'tone', name: 'Tone', type: 'float', min: 1200, max: 12000, step: 100, default: 6500, unit: 'Hz' },
      { id: 'mix', name: 'Mix', type: 'float', min: 0, max: 100, step: 1, default: 42, unit: '%' },
    ],
  },
  {
    slug: 'reverbHybrid',
    name: 'Studio Space Reverb',
    shortName: 'SPACE VERB',
    category: 'reverb',
    description: 'Selectable Room, Chamber, Plate, Hall & Cathedral acoustic spaces',
    accent: '#6366f1',
    chassis: '#191b33',
    width: 'lg',
    params: [
      { id: 'space', name: 'Space', type: 'enum', default: 'hall', options: [
        { value: 'room', label: 'Studio Room' },
        { value: 'chamber', label: 'Live Chamber' },
        { value: 'plate', label: 'Gold Plate' },
        { value: 'hall', label: 'Concert Hall' },
        { value: 'cathedral', label: 'Cathedral' },
      ]},
      { id: 'decay', name: 'Decay', type: 'float', min: 0.4, max: 6.5, step: 0.1, default: 2.2, unit: 's' },
      { id: 'predelay', name: 'Pre-Delay', type: 'float', min: 0, max: 120, step: 2, default: 18, unit: 'ms' },
      { id: 'damping', name: 'Damping', type: 'float', min: 1000, max: 12000, step: 100, default: 5500, unit: 'Hz' },
      { id: 'mix', name: 'Mix', type: 'float', min: 0, max: 100, step: 1, default: 28, unit: '%' },
    ],
  },
  {
    slug: 'univerb',
    name: 'Simple Plate Reverb',
    shortName: 'PLATE VERB',
    category: 'reverb',
    description: 'Smooth dense vintage EMT-style studio plate reverb',
    accent: '#7c3aed',
    chassis: '#1e1633',
    width: 'md',
    params: [
      { id: 'size', name: 'Size', type: 'float', min: 0.5, max: 5.0, step: 0.1, default: 2.0, unit: 's' },
      { id: 'tone', name: 'Tone', type: 'float', min: 1000, max: 10000, step: 100, default: 5200, unit: 'Hz' },
      { id: 'mix', name: 'Mix', type: 'float', min: 0, max: 100, step: 1, default: 30, unit: '%' },
    ],
  },
  {
    slug: 'octaver',
    name: 'Dual Sub Octaver',
    shortName: 'OCTAVER',
    category: 'pitch',
    description: 'Analog-style sub-octave (-1 Oct) & upper octave fuzz-doubler (+1 Oct)',
    accent: '#ec4899',
    chassis: '#2e1424',
    width: 'md',
    params: [
      { id: 'direct', name: 'Direct', type: 'float', min: 0, max: 100, step: 1, default: 85, unit: '%' },
      { id: 'sub1', name: '-1 Oct', type: 'float', min: 0, max: 100, step: 1, default: 55, unit: '%' },
      { id: 'octUp', name: '+1 Oct', type: 'float', min: 0, max: 100, step: 1, default: 25, unit: '%' },
      { id: 'tone', name: 'Tone', type: 'float', min: 400, max: 8000, step: 100, default: 3200, unit: 'Hz' },
    ],
  },
  {
    slug: 'stereoSpreader',
    name: 'Stereo Width Spreader',
    shortName: 'SPREADER',
    category: 'pitch',
    description: 'Haas micro-delay guitar doubler for huge wide stereo rhythm walls',
    accent: '#f472b6',
    chassis: '#291522',
    width: 'sm',
    params: [
      { id: 'width', name: 'Width', type: 'float', min: 0, max: 100, step: 1, default: 70, unit: '%' },
      { id: 'delayMs', name: 'Spread', type: 'float', min: 5, max: 35, step: 1, default: 16, unit: 'ms' },
    ],
  },
  {
    slug: 'gainBoost',
    name: 'Clean Boost / Utility',
    shortName: 'CLEAN BOOST',
    category: 'pitch',
    description: 'Transparent solo volume boost (-24dB to +24dB) & polarity invert',
    accent: '#fb7185',
    chassis: '#26171b',
    width: 'sm',
    params: [
      { id: 'gainDb', name: 'Gain', type: 'float', min: -24, max: 24, step: 0.5, default: 6, unit: 'dB', bipolar: true },
      { id: 'phaseInvert', name: 'Phase', type: 'enum', default: 'normal', options: [
        { value: 'normal', label: 'Normal (0°)' },
        { value: 'invert', label: 'Invert (180°)' },
      ]},
    ],
  },
];

export const EFFECTS_BY_SLUG: Record<string, EffectSpec> = Object.fromEntries(
  EFFECTS_CATALOG.map((e) => [e.slug, e])
);

export interface ChainEffectInstance {
  id: string;
  slug: string;
  bypass: boolean;
  params: Record<string, number | string | boolean>;
}

export interface RigPreset {
  id: string;
  name: string;
  category: 'Clean' | 'Blues' | 'Classic Rock' | 'Metal & High Gain' | 'Ambient & Mod' | 'Funk & Indie' | 'Bass' | 'Custom';
  description: string;
  effects: Omit<ChainEffectInstance, 'id'>[];
}

export function createDefaultParams(slug: string): Record<string, number | string | boolean> {
  const spec = EFFECTS_BY_SLUG[slug];
  const out: Record<string, number | string | boolean> = {};
  if (!spec) return out;
  for (const p of spec.params) {
    out[p.id] = p.default;
  }
  return out;
}

export function createEffectInstance(slug: string, overrides?: Record<string, number | string | boolean>, bypass = false): ChainEffectInstance {
  return {
    id: `${slug}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    slug,
    bypass,
    params: { ...createDefaultParams(slug), ...(overrides || {}) },
  };
}

export const FACTORY_PRESETS: RigPreset[] = [
  {
    id: 'clean-american-twin',
    name: "American Twin '65 Clean",
    category: 'Clean',
    description: 'Sparkling California clean with optical compression & surf spring reverb',
    effects: [
      { slug: 'rossCompr', bypass: false, params: { sustain: 4.0, level: 6.2 } },
      { slug: 'proAmpHead', bypass: false, params: { ampModel: 'americanTwin', drive: 2.8, bass: 5.5, mid: 4.5, treble: 6.8, presence: 5.8, volume: 6.8 } },
      { slug: 'guitarCab', bypass: false, params: { cabModel: '2x12Jenson', micModel: 'neumannU87', micPosition: 'onAxis', lowCut: 65, hiCut: 10500, level: 0 } },
      { slug: 'springReverb2', bypass: false, params: { dwell: 2.1, tone: 4600, mix: 34 } },
    ],
  },
  {
    id: 'jazz-chorus-stereo',
    name: 'Jazz Stereo 120 Lush',
    category: 'Clean',
    description: 'Pristine solid-state stereo clean with Dimension chorus & subtle plate',
    effects: [
      { slug: 'la2aCompr', bypass: false, params: { peakReduction: 3.5, gain: 5.8, mode: 'compress' } },
      { slug: 'proAmpHead', bypass: false, params: { ampModel: 'jazzStereo120', drive: 1.5, bass: 5.5, mid: 5.2, treble: 6.2, presence: 5.5, volume: 7.0 } },
      { slug: 'guitarCab', bypass: false, params: { cabModel: '2x12Roland', micModel: 'akg414', micPosition: 'onAxis', lowCut: 55, hiCut: 12000, level: 0 } },
      { slug: 'dimensionD', bypass: false, params: { mode: '3', mix: 58 } },
      { slug: 'univerb', bypass: false, params: { size: 2.2, tone: 5800, mix: 25 } },
    ],
  },
  {
    id: 'texas-blues-screamer',
    name: 'Texas Blues Tweed + TS',
    category: 'Blues',
    description: 'Green Tube Screamer pushing a breaking-up 4x10 Tweed Bassman',
    effects: [
      { slug: 'tubeScreamer2', bypass: false, params: { drive: 5.2, tone: 6.4, level: 7.2 } },
      { slug: 'proAmpHead', bypass: false, params: { ampModel: 'tweedBassman', drive: 5.4, bass: 5.8, mid: 6.4, treble: 6.2, presence: 5.4, volume: 6.5 } },
      { slug: 'guitarCab', bypass: false, params: { cabModel: '4x10JensonVintage', micModel: 'shureSM57', micPosition: 'onAxis', lowCut: 75, hiCut: 8800, level: 0 } },
      { slug: 'springReverb2', bypass: false, params: { dwell: 1.6, tone: 3800, mix: 26 } },
    ],
  },
  {
    id: 'blues-driver-boutique',
    name: 'Boutique XTC Blues Crunch',
    category: 'Blues',
    description: 'Expressive Blues Driver into Boutique XTC Ch.1 Sparkle & 1x12 Alnico',
    effects: [
      { slug: 'bossBD2', bypass: false, params: { gain: 5.8, tone: 5.6, level: 6.4 } },
      { slug: 'proAmpHead', bypass: false, params: { ampModel: 'xtcCh1M2', drive: 4.5, bass: 5.2, mid: 6.0, treble: 5.8, presence: 5.0, volume: 6.6 } },
      { slug: 'guitarCab', bypass: false, params: { cabModel: '1x12JensonAlnico', micModel: 'royer121', micPosition: 'offAxis', lowCut: 80, hiCut: 8500, level: 0 } },
      { slug: 'ddelay', bypass: false, params: { time: 330, feedback: 28, tone: 3600, mix: 22 } },
    ],
  },
  {
    id: 'brit-ac30-jangle',
    name: 'Brit AC-30 Top Boost Chime',
    category: 'Classic Rock',
    description: 'Class-A jangly overdrive with optical tremolo and studio room reverb',
    effects: [
      { slug: 'rossCompr', bypass: false, params: { sustain: 4.5, level: 6.0 } },
      { slug: 'proAmpHead', bypass: false, params: { ampModel: 'britAC30', drive: 5.6, bass: 4.8, mid: 6.2, treble: 7.2, presence: 6.5, volume: 6.5 } },
      { slug: 'guitarCab', bypass: false, params: { cabModel: '2x12Celestion', micModel: 'shureSM57', micPosition: 'onAxis', lowCut: 80, hiCut: 9500, level: 0 } },
      { slug: 'tremolo', bypass: false, params: { rate: 4.8, depth: 38, wave: 'sine' } },
      { slug: 'reverbHybrid', bypass: false, params: { space: 'room', decay: 1.4, predelay: 12, damping: 6200, mix: 24 } },
    ],
  },
  {
    id: 'classic-plexi-45',
    name: '1962 Brit Plexi Crunch',
    category: 'Classic Rock',
    description: 'Classic cranked JTM-45 British rock roar with 4x12 Greenback stack',
    effects: [
      { slug: 'proAmpHead', bypass: false, params: { ampModel: 'britJTM45', drive: 7.2, bass: 5.5, mid: 6.8, treble: 6.4, presence: 6.0, volume: 6.8 } },
      { slug: 'guitarCab', bypass: false, params: { cabModel: '4x12EVH', micModel: 'royer121', micPosition: 'onAxis', lowCut: 75, hiCut: 8600, level: 0 } },
      { slug: 'reverbHybrid', bypass: false, params: { space: 'chamber', decay: 1.7, predelay: 16, damping: 5000, mix: 20 } },
    ],
  },
  {
    id: '80s-arena-jcm800',
    name: "80s Arena Stack 800 Lead",
    category: 'Classic Rock',
    description: 'Tube-boosted JCM-800 through 4x12 V30 with stereo chorus & ping-pong solo delay',
    effects: [
      { slug: 'expGate', bypass: false, params: { threshold: -52, attack: 4, release: 100, range: -65 } },
      { slug: 'tubeScreamer2', bypass: false, params: { drive: 3.0, tone: 6.5, level: 8.0 } },
      { slug: 'proAmpHead', bypass: false, params: { ampModel: 'britJCM800', drive: 7.6, bass: 5.6, mid: 6.6, treble: 6.8, presence: 6.5, volume: 6.5 } },
      { slug: 'guitarCab', bypass: false, params: { cabModel: '4x12CelestionVintage30', micModel: 'shureSM57', micPosition: 'onAxis', lowCut: 85, hiCut: 9000, level: 0 } },
      { slug: 'bossCE5', bypass: false, params: { rate: 1.0, depth: 4.0, lowFilter: 150, highFilter: 7000, mix: 28 } },
      { slug: 'pingpongDelay', bypass: false, params: { time: 410, feedback: 34, tone: 4200, mix: 26 } },
    ],
  },
  {
    id: 'modern-5150-djent',
    name: 'Modern 5150 Tight Metal',
    category: 'Metal & High Gain',
    description: 'Gate + Tube Boost + 5150 High-Gain + 4x12 Oversized Metal Stack + 7-Band EQ',
    effects: [
      { slug: 'expGate', bypass: false, params: { threshold: -44, attack: 2, release: 75, range: -75 } },
      { slug: 'tubeScreamer2', bypass: false, params: { drive: 1.5, tone: 7.2, level: 8.5 } },
      { slug: 'proAmpHead', bypass: false, params: { ampModel: 'modern5150', drive: 7.4, bass: 5.4, mid: 6.0, treble: 6.8, presence: 7.2, volume: 6.2 } },
      { slug: 'guitarCab', bypass: false, params: { cabModel: '4x12EnglXXL', micModel: 'shureSM57', micPosition: 'onAxis', lowCut: 95, hiCut: 8200, level: 0 } },
      { slug: 'bossGE7', bypass: false, params: { b100: 1.5, b200: -1.5, b400: -2.0, b800: 1.0, b1600: 2.5, b3200: 2.0, b6400: 0.5, level: 0 } },
    ],
  },
  {
    id: 'dual-recto-metal',
    name: 'Dual Recto Ch.3 Crushing',
    category: 'Metal & High Gain',
    description: 'Scooped modern Rectifier wall of sound with 4x12 Recto Slant & Stereo Spreader',
    effects: [
      { slug: 'expGate', bypass: false, params: { threshold: -46, attack: 3, release: 90, range: -70 } },
      { slug: 'proAmpHead', bypass: false, params: { ampModel: 'rectoCh3', drive: 8.0, bass: 6.5, mid: 3.8, treble: 7.2, presence: 7.0, volume: 6.2 } },
      { slug: 'guitarCab', bypass: false, params: { cabModel: '4x12MesaBoogie', micModel: 'shureSM57', micPosition: 'onAxis', lowCut: 85, hiCut: 8500, level: 0 } },
      { slug: 'stereoSpreader', bypass: false, params: { width: 65, delayMs: 14 } },
    ],
  },
  {
    id: 'slo88-liquid-shred',
    name: 'SLO-88 Liquid Lead Shred',
    category: 'Metal & High Gain',
    description: 'Singing cascading Soldano-style Ch.C lead with beat-sync delay & hall verb',
    effects: [
      { slug: 'expGate', bypass: false, params: { threshold: -50, attack: 3, release: 110, range: -65 } },
      { slug: 'proAmpHead', bypass: false, params: { ampModel: 'slo88C', drive: 7.8, bass: 5.5, mid: 6.8, treble: 6.4, presence: 6.2, volume: 6.5 } },
      { slug: 'guitarCab', bypass: false, params: { cabModel: '2x12Soldano', micModel: 'shureSM57', micPosition: 'onAxis', lowCut: 85, hiCut: 8800, level: 0 } },
      { slug: 'beatSyncDelay', bypass: false, params: { subdiv: '0.75', feedback: 36, tone: 4000, mix: 28 } },
      { slug: 'reverbHybrid', bypass: false, params: { space: 'hall', decay: 2.4, predelay: 24, damping: 5200, mix: 22 } },
    ],
  },
  {
    id: 'metal-zone-scooped',
    name: 'Metal Zone Pedal Rig',
    category: 'Metal & High Gain',
    description: 'High-gain Metal Zone into high-headroom clean stack for razor-sharp chugs',
    effects: [
      { slug: 'expGate', bypass: false, params: { threshold: -46, attack: 2, release: 80, range: -72 } },
      { slug: 'bossMT2', bypass: false, params: { distortion: 7.8, low: 4.5, mid: -5.5, midFreq: 680, high: 4.0, level: 6.5 } },
      { slug: 'proAmpHead', bypass: false, params: { ampModel: 'hiHeadroom100', drive: 2.2, bass: 5.5, mid: 5.0, treble: 5.5, presence: 5.0, volume: 6.5 } },
      { slug: 'guitarCab', bypass: false, params: { cabModel: '4x12MesaBoogie', micModel: 'shureSM57', micPosition: 'onAxis', lowCut: 80, hiCut: 8400, level: 0 } },
    ],
  },
  {
    id: 'stoner-doom-fuzz',
    name: 'Stoner Doom Big Fuzz + Citrus',
    category: 'Metal & High Gain',
    description: 'Massive 70s Citrus Graphic 120 slammed by Big Sustain Fuzz & Sub Octaver',
    effects: [
      { slug: 'octaver', bypass: false, params: { direct: 85, sub1: 48, octUp: 10, tone: 2600 } },
      { slug: 'bigMuffPi', bypass: false, params: { sustain: 8.2, tone: 4.8, volume: 6.2 } },
      { slug: 'proAmpHead', bypass: false, params: { ampModel: 'orangeGraph120', drive: 6.8, bass: 7.2, mid: 6.2, treble: 4.8, presence: 4.2, volume: 6.4 } },
      { slug: 'guitarCab', bypass: false, params: { cabModel: 'orangeClassic', micModel: 'royer121', micPosition: 'onAxis', lowCut: 55, hiCut: 7000, level: 0 } },
    ],
  },
  {
    id: 'shoegaze-shimmer',
    name: 'Shoegaze Shimmer Wall',
    category: 'Ambient & Mod',
    description: 'Reverse swells, Chorus, Vintage Rodent fuzz, and huge Octave Shimmer Cathedral',
    effects: [
      { slug: 'proCoRat', bypass: false, params: { distortion: 5.8, filter: 4.5, volume: 5.8 } },
      { slug: 'proAmpHead', bypass: false, params: { ampModel: 'americanTwin', drive: 3.5, bass: 5.2, mid: 5.5, treble: 6.0, presence: 5.8, volume: 6.5 } },
      { slug: 'guitarCab', bypass: false, params: { cabModel: '2x12Jenson', micModel: 'neumannU87', micPosition: 'far', lowCut: 75, hiCut: 10000, level: 0 } },
      { slug: 'bossCE5', bypass: false, params: { rate: 1.4, depth: 6.5, lowFilter: 120, highFilter: 8500, mix: 45 } },
      { slug: 'reverser', bypass: false, params: { time: 480, feedback: 45, mix: 38 } },
      { slug: 'shimmerReverb', bypass: false, params: { decay: 5.4, shimmer: 68, tone: 7200, mix: 48 } },
    ],
  },
  {
    id: 'hendrix-univibe-fuzz',
    name: '60s Psychedelic Fuzz + Vibe',
    category: 'Ambient & Mod',
    description: 'Round Vintage Fuzz into Optical Uni-Vibe and cranked Brit Plexi 45',
    effects: [
      { slug: 'fuzzFace', bypass: false, params: { fuzz: 7.8, volume: 6.4 } },
      { slug: 'mxrUnivibe', bypass: false, params: { speed: 2.4, intensity: 7.0, mode: 'chorus' } },
      { slug: 'proAmpHead', bypass: false, params: { ampModel: 'britJTM45', drive: 6.2, bass: 5.6, mid: 6.2, treble: 6.5, presence: 6.0, volume: 6.6 } },
      { slug: 'guitarCab', bypass: false, params: { cabModel: '4x12EVH', micModel: 'shureSM57', micPosition: 'offAxis', lowCut: 75, hiCut: 8800, level: 0 } },
      { slug: 'springReverb2', bypass: false, params: { dwell: 1.8, tone: 4000, mix: 24 } },
    ],
  },
  {
    id: 'funk-autowah-clean',
    name: 'Funk Auto-Wah Groove',
    category: 'Funk & Indie',
    description: 'Snappy 1176 compression + envelope Auto-Wah + bright Twin Clean',
    effects: [
      { slug: 'compr1176', bypass: false, params: { input: 6.5, output: 5.8, attack: 2, release: 140, ratio: '8' } },
      { slug: 'autoWah', bypass: false, params: { sensitivity: 7.2, rate: 2.2, resonance: 7.5, range: 7.5 } },
      { slug: 'proAmpHead', bypass: false, params: { ampModel: 'americanTwin', drive: 2.2, bass: 4.5, mid: 5.5, treble: 7.4, presence: 6.5, volume: 6.8 } },
      { slug: 'guitarCab', bypass: false, params: { cabModel: '1x12JensonAlnico', micModel: 'akg414', micPosition: 'onAxis', lowCut: 90, hiCut: 11000, level: 0 } },
    ],
  },
  {
    id: 'lofi-indie-vibrato',
    name: 'Lo-Fi Bedroom Indie',
    category: 'Funk & Indie',
    description: 'Warm tape saturation + BBD Pitch Vibrato + 1x12 Tweed Combo',
    effects: [
      { slug: 'proAmpHead', bypass: false, params: { ampModel: 'tweedBassman', drive: 3.4, bass: 5.0, mid: 5.8, treble: 5.2, presence: 4.2, volume: 6.8 } },
      { slug: 'guitarCab', bypass: false, params: { cabModel: '1x12TweedDeluxe', micModel: 'royer121', micPosition: 'offAxis', lowCut: 85, hiCut: 7200, level: 0 } },
      { slug: 'bossVB2', bypass: false, params: { rate: 3.8, depth: 4.8, mix: 100 } },
      { slug: 'tapeSimulator', bypass: false, params: { drive: 5.2, wow: 4.2, tone: 5.0, mix: 85 } },
      { slug: 'springReverb2', bypass: false, params: { dwell: 2.2, tone: 3400, mix: 36 } },
    ],
  },
  {
    id: 'acoustic-sim-studio',
    name: 'Electric-to-Acoustic Studio',
    category: 'Clean',
    description: 'Acoustic Dreadnought body simulator with LA-2A leveler & warm studio room',
    effects: [
      { slug: 'acSimulator', bypass: false, params: { mode: 'standard', body: 6.8, top: 6.2, level: 7.0 } },
      { slug: 'la2aCompr', bypass: false, params: { peakReduction: 4.0, gain: 5.5, mode: 'compress' } },
      { slug: 'reverbHybrid', bypass: false, params: { space: 'chamber', decay: 1.9, predelay: 14, damping: 6500, mix: 28 } },
    ],
  },
  {
    id: 'bass-svt-punch',
    name: 'SVT 8x10 Bass Rig',
    category: 'Bass',
    description: 'Classic tube bass warmth with 1176 punch & massive 8x10 Fridge cabinet',
    effects: [
      { slug: 'compr1176', bypass: false, params: { input: 6.0, output: 6.0, attack: 6, release: 180, ratio: '4' } },
      { slug: 'proAmpHead', bypass: false, params: { ampModel: 'ampegAxis', drive: 4.4, bass: 6.8, mid: 6.2, treble: 5.2, presence: 4.5, volume: 6.8 } },
      { slug: 'guitarCab', bypass: false, params: { cabModel: '8x10Ampeg', micModel: 'electrovoiceRE20', micPosition: 'onAxis', lowCut: 35, hiCut: 5200, level: 0 } },
    ],
  },
];
