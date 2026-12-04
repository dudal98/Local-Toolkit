import { locale } from '../i18n';
// ============================================================================
// Unit Converter (8 Categories, Temperature < 0 K Guard, SI + IEC Data Units)
// ============================================================================

export type UnitCategoryId =
  | 'length'
  | 'mass'
  | 'temperature'
  | 'data'
  | 'speed'
  | 'time'
  | 'area'
  | 'volume';

export interface UnitDefinition {
  id: string;
  label: string;
  symbol: string;
  /** Fator em relação à unidade base (para categorias lineares). */
  toBaseFactor: number;
  group?: 'SI' | 'IEC';
}

export interface UnitCategoryDefinition {
  id: UnitCategoryId;
  label: string;
  units: readonly UnitDefinition[];
}

export const UNIT_CATEGORIES: readonly UnitCategoryDefinition[] = [
  {
    id: 'length',
    label: 'Comprimento',
    units: [
      { id: 'mm', label: 'Milímetro', symbol: 'mm', toBaseFactor: 0.001 },
      { id: 'cm', label: 'Centímetro', symbol: 'cm', toBaseFactor: 0.01 },
      { id: 'm', label: 'Metro', symbol: 'm', toBaseFactor: 1 },
      { id: 'km', label: 'Quilômetro', symbol: 'km', toBaseFactor: 1000 },
      { id: 'in', label: 'Polegada', symbol: 'in', toBaseFactor: 0.0254 },
      { id: 'ft', label: 'Pé', symbol: 'ft', toBaseFactor: 0.3048 },
      { id: 'yd', label: 'Jarda', symbol: 'yd', toBaseFactor: 0.9144 },
      { id: 'mi', label: 'Milha', symbol: 'mi', toBaseFactor: 1609.344 },
      { id: 'nmi', label: 'Milha Náutica', symbol: 'nmi', toBaseFactor: 1852 },
    ],
  },
  {
    id: 'mass',
    label: 'Massa / Peso',
    units: [
      { id: 'mg', label: 'Miligrama', symbol: 'mg', toBaseFactor: 1e-6 },
      { id: 'g', label: 'Grama', symbol: 'g', toBaseFactor: 0.001 },
      { id: 'kg', label: 'Quilograma', symbol: 'kg', toBaseFactor: 1 },
      { id: 't', label: 'Tonelada Métrica', symbol: 't', toBaseFactor: 1000 },
      { id: 'oz', label: 'Onça', symbol: 'oz', toBaseFactor: 0.028349523125 },
      { id: 'lb', label: 'Libra', symbol: 'lb', toBaseFactor: 0.45359237 },
    ],
  },
  {
    id: 'temperature',
    label: 'Temperatura',
    units: [
      { id: 'C', label: 'Celsius', symbol: '°C', toBaseFactor: 1 },
      { id: 'F', label: 'Fahrenheit', symbol: '°F', toBaseFactor: 1 },
      { id: 'K', label: 'Kelvin', symbol: 'K', toBaseFactor: 1 },
    ],
  },
  {
    id: 'data',
    label: 'Armazenamento Digital (SI vs IEC)',
    units: [
      { id: 'bit', label: 'Bit', symbol: 'bit', toBaseFactor: 0.125, group: 'SI' },
      { id: 'Kbit', label: 'Kilobit (SI)', symbol: 'Kbit', toBaseFactor: 125, group: 'SI' },
      { id: 'Mbit', label: 'Megabit (SI)', symbol: 'Mbit', toBaseFactor: 125_000, group: 'SI' },
      { id: 'Gbit', label: 'Gigabit (SI)', symbol: 'Gbit', toBaseFactor: 125_000_000, group: 'SI' },
      { id: 'B', label: 'Byte', symbol: 'B', toBaseFactor: 1, group: 'SI' },
      { id: 'KB', label: 'Kilobyte (SI · 10³)', symbol: 'KB', toBaseFactor: 1e3, group: 'SI' },
      { id: 'MB', label: 'Megabyte (SI · 10⁶)', symbol: 'MB', toBaseFactor: 1e6, group: 'SI' },
      { id: 'GB', label: 'Gigabyte (SI · 10⁹)', symbol: 'GB', toBaseFactor: 1e9, group: 'SI' },
      { id: 'TB', label: 'Terabyte (SI · 10¹²)', symbol: 'TB', toBaseFactor: 1e12, group: 'SI' },
      { id: 'PB', label: 'Petabyte (SI · 10¹⁵)', symbol: 'PB', toBaseFactor: 1e15, group: 'SI' },
      { id: 'KiB', label: 'Kibibyte (IEC · 2¹⁰)', symbol: 'KiB', toBaseFactor: 1024, group: 'IEC' },
      { id: 'MiB', label: 'Mebibyte (IEC · 2²⁰)', symbol: 'MiB', toBaseFactor: 1024 ** 2, group: 'IEC' },
      { id: 'GiB', label: 'Gibibyte (IEC · 2³⁰)', symbol: 'GiB', toBaseFactor: 1024 ** 3, group: 'IEC' },
      { id: 'TiB', label: 'Tebibyte (IEC · 2⁴⁰)', symbol: 'TiB', toBaseFactor: 1024 ** 4, group: 'IEC' },
      { id: 'PiB', label: 'Pebibyte (IEC · 2⁵⁰)', symbol: 'PiB', toBaseFactor: 1024 ** 5, group: 'IEC' },
    ],
  },
  {
    id: 'speed',
    label: 'Velocidade',
    units: [
      { id: 'mps', label: 'Metros por segundo', symbol: 'm/s', toBaseFactor: 1 },
      { id: 'kmh', label: 'Quilômetros por hora', symbol: 'km/h', toBaseFactor: 1 / 3.6 },
      { id: 'mph', label: 'Milhas por hora', symbol: 'mph', toBaseFactor: 0.44704 },
      { id: 'kn', label: 'Nó', symbol: 'kn', toBaseFactor: 1852 / 3600 },
      { id: 'mach', label: 'Mach (ISA nível do mar)', symbol: 'Mach', toBaseFactor: 340.29 },
    ],
  },
  {
    id: 'time',
    label: 'Tempo',
    units: [
      { id: 'ms', label: 'Milissegundo', symbol: 'ms', toBaseFactor: 0.001 },
      { id: 's', label: 'Segundo', symbol: 's', toBaseFactor: 1 },
      { id: 'min', label: 'Minuto', symbol: 'min', toBaseFactor: 60 },
      { id: 'h', label: 'Hora', symbol: 'h', toBaseFactor: 3600 },
      { id: 'd', label: 'Dia (24h)', symbol: 'd', toBaseFactor: 86400 },
      { id: 'wk', label: 'Semana', symbol: 'sem', toBaseFactor: 604800 },
      { id: 'mo', label: 'Mês (30d)', symbol: 'mês', toBaseFactor: 2592000 },
      { id: 'yr', label: 'Ano (365d)', symbol: 'ano', toBaseFactor: 31536000 },
    ],
  },
  {
    id: 'area',
    label: 'Área',
    units: [
      { id: 'mm2', label: 'Milímetro quadrado', symbol: 'mm²', toBaseFactor: 1e-6 },
      { id: 'cm2', label: 'Centímetro quadrado', symbol: 'cm²', toBaseFactor: 1e-4 },
      { id: 'm2', label: 'Metro quadrado', symbol: 'm²', toBaseFactor: 1 },
      { id: 'ha', label: 'Hectare', symbol: 'ha', toBaseFactor: 10_000 },
      { id: 'km2', label: 'Quilômetro quadrado', symbol: 'km²', toBaseFactor: 1_000_000 },
      { id: 'ft2', label: 'Pé quadrado', symbol: 'ft²', toBaseFactor: 0.09290304 },
      { id: 'ac', label: 'Acre', symbol: 'ac', toBaseFactor: 4046.8564224 },
    ],
  },
  {
    id: 'volume',
    label: 'Volume',
    units: [
      { id: 'ml', label: 'Mililitro', symbol: 'mL', toBaseFactor: 0.001 },
      { id: 'l', label: 'Litro', symbol: 'L', toBaseFactor: 1 },
      { id: 'm3', label: 'Metro cúbico', symbol: 'm³', toBaseFactor: 1000 },
      { id: 'tsp', label: 'Colher de chá (US)', symbol: 'tsp', toBaseFactor: 0.00492892159375 },
      { id: 'tbsp', label: 'Colher de sopa (US)', symbol: 'tbsp', toBaseFactor: 0.01478676478125 },
      { id: 'cup', label: 'Xícara (US)', symbol: 'cup', toBaseFactor: 0.2365882365 },
      { id: 'floz', label: 'Onça fluida (US)', symbol: 'fl oz', toBaseFactor: 0.0295735295625 },
      { id: 'gal', label: 'Galão (US)', symbol: 'gal', toBaseFactor: 3.785411784 },
    ],
  },
];

export interface UnitConversionResult {
  valid: boolean;
  value?: number;
  error?: string;
}

export interface UnitComparisonRow {
  unit: UnitDefinition;
  value: number;
  formatted: string;
}

export function getUnitCategory(categoryId: UnitCategoryId): UnitCategoryDefinition {
  const cat = UNIT_CATEGORIES.find((c) => c.id === categoryId);
  if (!cat) {
    throw new Error(`Categoria de unidade desconhecida: ${categoryId}`);
  }
  return cat;
}

function toKelvin(value: number, fromUnit: string): number {
  if (fromUnit === 'C') return value + 273.15;
  if (fromUnit === 'F') return (value - 32) * (5 / 9) + 273.15;
  if (fromUnit === 'K') return value;
  throw new Error(`Unidade de temperatura inválida: ${fromUnit}`);
}

function fromKelvin(kelvin: number, toUnit: string): number {
  if (toUnit === 'C') return kelvin - 273.15;
  if (toUnit === 'F') return (kelvin - 273.15) * (9 / 5) + 32;
  if (toUnit === 'K') return kelvin;
  throw new Error(`Unidade de temperatura inválida: ${toUnit}`);
}

export function convertUnit(
  categoryId: UnitCategoryId,
  value: number,
  fromUnit: string,
  toUnit: string,
): UnitConversionResult {
  if (!Number.isFinite(value)) {
    return { valid: false, error: 'Informe um número válido para conversão.' };
  }

  const category = getUnitCategory(categoryId);

  if (categoryId === 'temperature') {
    const validIds = new Set(category.units.map((u) => u.id));
    if (!validIds.has(fromUnit) || !validIds.has(toUnit)) {
      return { valid: false, error: 'Unidade de temperatura inválida.' };
    }
    const kelvin = toKelvin(value, fromUnit);
    if (kelvin < -1e-9) {
      return {
        valid: false,
        error: 'Temperatura abaixo do zero absoluto (0 K / -273,15 °C / -459,67 °F) é fisicamente impossível.',
      };
    }
    const safeKelvin = kelvin < 0 ? 0 : kelvin;
    return { valid: true, value: fromKelvin(safeKelvin, toUnit) };
  }

  const src = category.units.find((u) => u.id === fromUnit);
  const dst = category.units.find((u) => u.id === toUnit);
  if (!src || !dst) {
    return { valid: false, error: 'Unidade de origem ou destino inválida.' };
  }

  const baseValue = value * src.toBaseFactor;
  return { valid: true, value: baseValue / dst.toBaseFactor };
}

export function formatUnitNumber(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e12 || abs < 1e-6) {
    return value.toExponential(6).replace('.', ',');
  }
  const decimals = abs >= 1000 ? 4 : abs >= 1 ? 6 : 8;
  const rounded = Number(value.toPrecision(10));
  return rounded.toLocaleString(locale(), { maximumFractionDigits: decimals });
}

export function buildComparisonTable(
  categoryId: UnitCategoryId,
  value: number,
  fromUnit: string,
): { valid: boolean; rows: UnitComparisonRow[]; error?: string } {
  const category = getUnitCategory(categoryId);
  const rows: UnitComparisonRow[] = [];
  for (const u of category.units) {
    const res = convertUnit(categoryId, value, fromUnit, u.id);
    if (!res.valid || res.value === undefined) {
      return { valid: false, rows: [], error: res.error };
    }
    rows.push({
      unit: u,
      value: res.value,
      formatted: formatUnitNumber(res.value),
    });
  }
  return { valid: true, rows };
}

// ============================================================================
// Aspect Ratio Calculator
// ============================================================================

export interface AspectRatioPreset {
  id: string;
  label: string;
  ratioW: number;
  ratioH: number;
  exampleWidth: number;
  exampleHeight: number;
}

export const ASPECT_RATIO_PRESETS: readonly AspectRatioPreset[] = [
  { id: '16:9', label: '16:9 (Widescreen / Full HD)', ratioW: 16, ratioH: 9, exampleWidth: 1920, exampleHeight: 1080 },
  { id: '9:16', label: '9:16 (Stories / Reels / Shorts)', ratioW: 9, ratioH: 16, exampleWidth: 1080, exampleHeight: 1920 },
  { id: '4:3', label: '4:3 (Clássico / Apresentação)', ratioW: 4, ratioH: 3, exampleWidth: 1600, exampleHeight: 1200 },
  { id: '21:9', label: '21:9 (Ultrawide / Cinema)', ratioW: 21, ratioH: 9, exampleWidth: 2560, exampleHeight: 1080 },
  { id: '1:1', label: '1:1 (Quadrado / Feed)', ratioW: 1, ratioH: 1, exampleWidth: 1080, exampleHeight: 1080 },
  { id: '3:2', label: '3:2 (Fotografia DSLR)', ratioW: 3, ratioH: 2, exampleWidth: 1800, exampleHeight: 1200 },
];

export interface AspectRatioAnalysis {
  valid: boolean;
  ratioW: number;
  ratioH: number;
  simplifiedRatio: string;
  decimalRatio: number;
  megapixels: number;
  orientation: 'paisagem' | 'retrato' | 'quadrado';
  cssAspectRatio: string;
  error?: string;
}

export function gcd(a: number, b: number): number {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

export function analyzeAspectRatio(width: number, height: number): AspectRatioAnalysis {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return {
      valid: false,
      ratioW: 0,
      ratioH: 0,
      simplifiedRatio: '—',
      decimalRatio: 0,
      megapixels: 0,
      orientation: 'quadrado',
      cssAspectRatio: '',
      error: 'Largura e altura devem ser maiores que zero.',
    };
  }

  const wInt = Math.round(width * 100);
  const hInt = Math.round(height * 100);
  const divisor = gcd(wInt, hInt);
  const ratioW = wInt / divisor;
  const ratioH = hInt / divisor;
  const decimalRatio = Number((width / height).toFixed(4));
  const megapixels = Number(((width * height) / 1_000_000).toFixed(2));
  const orientation = width > height ? 'paisagem' : width < height ? 'retrato' : 'quadrado';

  return {
    valid: true,
    ratioW,
    ratioH,
    simplifiedRatio: `${ratioW}:${ratioH}`,
    decimalRatio,
    megapixels,
    orientation,
    cssAspectRatio: `aspect-ratio: ${ratioW} / ${ratioH};`,
  };
}

export function scaleByAspectRatio(
  knownValue: number,
  knownAxis: 'width' | 'height',
  ratioW: number,
  ratioH: number,
): { valid: boolean; width?: number; height?: number; error?: string } {
  if (
    !Number.isFinite(knownValue) ||
    knownValue <= 0 ||
    !Number.isFinite(ratioW) ||
    ratioW <= 0 ||
    !Number.isFinite(ratioH) ||
    ratioH <= 0
  ) {
    return { valid: false, error: 'Dimensão e proporção devem ser maiores que zero.' };
  }
  if (knownAxis === 'width') {
    const height = Math.round((knownValue * ratioH) / ratioW);
    return { valid: true, width: knownValue, height: Math.max(1, height) };
  }
  const width = Math.round((knownValue * ratioW) / ratioH);
  return { valid: true, width: Math.max(1, width), height: knownValue };
}

// ============================================================================
// Financial & Math Calculators
// ============================================================================

export interface CompoundInterestInput {
  principal: number;
  monthlyContribution: number;
  annualRatePercent: number;
  years: number;
  compounding?: 'monthly' | 'annual';
}

export interface CompoundSchedulePoint {
  year: number;
  totalInvested: number;
  interestEarned: number;
  balance: number;
}

export interface CompoundInterestResult {
  valid: boolean;
  finalBalance: number;
  totalInvested: number;
  totalInterest: number;
  schedule: CompoundSchedulePoint[];
  error?: string;
}

export function calculateCompoundInterest(input: CompoundInterestInput): CompoundInterestResult {
  const { principal, monthlyContribution, annualRatePercent, years, compounding = 'monthly' } = input;
  if (
    !Number.isFinite(principal) ||
    !Number.isFinite(monthlyContribution) ||
    !Number.isFinite(annualRatePercent) ||
    !Number.isFinite(years) ||
    principal < 0 ||
    monthlyContribution < 0 ||
    annualRatePercent < 0 ||
    years <= 0 ||
    years > 100
  ) {
    return {
      valid: false,
      finalBalance: 0,
      totalInvested: 0,
      totalInterest: 0,
      schedule: [],
      error: 'Verifique os valores informados (prazo entre 1 e 100 anos; valores não negativos).',
    };
  }

  const wholeYears = Math.max(1, Math.round(years));
  const rateDecimal = annualRatePercent / 100;
  let balance = principal;
  let invested = principal;
  const schedule: CompoundSchedulePoint[] = [];

  if (compounding === 'annual') {
    for (let y = 1; y <= wholeYears; y++) {
      const yearlyContrib = monthlyContribution * 12;
      balance = (balance + yearlyContrib) * (1 + rateDecimal);
      invested += yearlyContrib;
      schedule.push({
        year: y,
        totalInvested: Number(invested.toFixed(2)),
        interestEarned: Number((balance - invested).toFixed(2)),
        balance: Number(balance.toFixed(2)),
      });
    }
  } else {
    const monthlyRate = rateDecimal / 12;
    for (let y = 1; y <= wholeYears; y++) {
      for (let m = 0; m < 12; m++) {
        balance = (balance + monthlyContribution) * (1 + monthlyRate);
        invested += monthlyContribution;
      }
      schedule.push({
        year: y,
        totalInvested: Number(invested.toFixed(2)),
        interestEarned: Number((balance - invested).toFixed(2)),
        balance: Number(balance.toFixed(2)),
      });
    }
  }

  return {
    valid: true,
    finalBalance: Number(balance.toFixed(2)),
    totalInvested: Number(invested.toFixed(2)),
    totalInterest: Number((balance - invested).toFixed(2)),
    schedule,
  };
}

export interface RuleOf72Result {
  valid: boolean;
  yearsRule72: number;
  exactYears: number;
  error?: string;
}

export function calculateRuleOf72(annualRatePercent: number): RuleOf72Result {
  if (!Number.isFinite(annualRatePercent) || annualRatePercent <= 0) {
    return {
      valid: false,
      yearsRule72: 0,
      exactYears: 0,
      error: 'A taxa anual deve ser maior que 0%.',
    };
  }
  const yearsRule72 = Number((72 / annualRatePercent).toFixed(2));
  const exactYears = Number((Math.log(2) / Math.log(1 + annualRatePercent / 100)).toFixed(2));
  return { valid: true, yearsRule72, exactYears };
}

export function percentOf(percent: number, total: number): number {
  if (!Number.isFinite(percent) || !Number.isFinite(total)) return 0;
  return (percent / 100) * total;
}

export function whatPercentOf(part: number, total: number): { valid: boolean; value: number; error?: string } {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total === 0) {
    return { valid: false, value: 0, error: 'O valor total não pode ser zero.' };
  }
  return { valid: true, value: (part / total) * 100 };
}

export function percentDelta(from: number, to: number): { valid: boolean; delta: number; percent: number; error?: string } {
  if (!Number.isFinite(from) || !Number.isFinite(to) || from === 0) {
    return { valid: false, delta: 0, percent: 0, error: 'O valor inicial não pode ser zero.' };
  }
  const delta = to - from;
  return { valid: true, delta, percent: (delta / Math.abs(from)) * 100 };
}

export interface DescriptiveStatsResult {
  valid: boolean;
  count: number;
  sum: number;
  mean: number;
  median: number;
  mode: number[];
  min: number;
  max: number;
  range: number;
  q1: number;
  q3: number;
  iqr: number;
  variancePop: number;
  varianceSample: number;
  stdDevPop: number;
  stdDevSample: number;
  error?: string;
}

export function parseNumberSeries(raw: string): number[] {
  if (!raw.trim()) return [];
  const tokens = raw.split(/[\s;|\n]+/).filter((t) => t.length > 0);
  const nums: number[] = [];
  for (const tok of tokens) {
    // Support comma-separated numbers like "10,20,30" or BR decimals "10,5"
    if (tok.includes(',') && tok.includes('.')) {
      const normalized = tok.replace(/\./g, '').replace(',', '.');
      const v = Number(normalized);
      if (Number.isFinite(v)) nums.push(v);
    } else if (tok.includes(',')) {
      const parts = tok.split(',').filter((p) => p.length > 0);
      if (parts.length === 2 && !raw.includes('\n') && parts[1]!.length <= 2) {
        const v = Number(`${parts[0]}.${parts[1]}`);
        if (Number.isFinite(v)) nums.push(v);
      } else {
        for (const p of parts) {
          const v = Number(p);
          if (Number.isFinite(v)) nums.push(v);
        }
      }
    } else {
      const v = Number(tok);
      if (Number.isFinite(v)) nums.push(v);
    }
  }
  return nums;
}

function medianSorted(sorted: readonly number[]): number {
  const n = sorted.length;
  if (n === 0) return 0;
  const mid = Math.floor(n / 2);
  return n % 2 === 0 ? (sorted[mid - 1]! + sorted[mid]!) / 2 : sorted[mid]!;
}

export function calculateDescriptiveStats(values: readonly number[]): DescriptiveStatsResult {
  const clean = values.filter((v) => Number.isFinite(v));
  if (clean.length === 0) {
    return {
      valid: false,
      count: 0,
      sum: 0,
      mean: 0,
      median: 0,
      mode: [],
      min: 0,
      max: 0,
      range: 0,
      q1: 0,
      q3: 0,
      iqr: 0,
      variancePop: 0,
      varianceSample: 0,
      stdDevPop: 0,
      stdDevSample: 0,
      error: 'Informe ao menos um número válido.',
    };
  }

  const sorted = clean.slice().sort((a, b) => a - b);
  const count = sorted.length;
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const mean = sum / count;
  const median = medianSorted(sorted);
  const min = sorted[0]!;
  const max = sorted[count - 1]!;
  const range = max - min;

  const lowerHalf = sorted.slice(0, Math.floor(count / 2));
  const upperHalf = sorted.slice(Math.ceil(count / 2));
  const q1 = count === 1 ? sorted[0]! : medianSorted(lowerHalf);
  const q3 = count === 1 ? sorted[0]! : medianSorted(upperHalf);
  const iqr = q3 - q1;

  const freq = new Map<number, number>();
  let maxFreq = 0;
  for (const v of sorted) {
    const next = (freq.get(v) ?? 0) + 1;
    freq.set(v, next);
    if (next > maxFreq) maxFreq = next;
  }
  const mode =
    maxFreq <= 1 ? [] : Array.from(freq.entries()).filter(([, c]) => c === maxFreq).map(([v]) => v);

  const sqDiffSum = sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0);
  const variancePop = sqDiffSum / count;
  const varianceSample = count > 1 ? sqDiffSum / (count - 1) : 0;

  return {
    valid: true,
    count,
    sum,
    mean,
    median,
    mode,
    min,
    max,
    range,
    q1,
    q3,
    iqr,
    variancePop,
    varianceSample,
    stdDevPop: Math.sqrt(variancePop),
    stdDevSample: Math.sqrt(varianceSample),
  };
}

export interface BreakEvenResult {
  valid: boolean;
  contributionMargin: number;
  contributionMarginRatioPercent: number;
  breakEvenUnits: number;
  breakEvenRevenue: number;
  error?: string;
}

export function calculateBreakEven(
  fixedCosts: number,
  unitPrice: number,
  unitVariableCost: number,
): BreakEvenResult {
  if (
    !Number.isFinite(fixedCosts) ||
    !Number.isFinite(unitPrice) ||
    !Number.isFinite(unitVariableCost) ||
    fixedCosts < 0 ||
    unitPrice <= 0 ||
    unitVariableCost < 0
  ) {
    return {
      valid: false,
      contributionMargin: 0,
      contributionMarginRatioPercent: 0,
      breakEvenUnits: 0,
      breakEvenRevenue: 0,
      error: 'Informe custos não negativos e preço unitário maior que zero.',
    };
  }
  const margin = unitPrice - unitVariableCost;
  if (margin <= 0) {
    return {
      valid: false,
      contributionMargin: margin,
      contributionMarginRatioPercent: (margin / unitPrice) * 100,
      breakEvenUnits: 0,
      breakEvenRevenue: 0,
      error: 'O preço de venda deve ser maior que o custo variável unitário para atingir o ponto de equilíbrio.',
    };
  }
  const units = Math.ceil(fixedCosts / margin);
  const exactUnits = fixedCosts / margin;
  return {
    valid: true,
    contributionMargin: Number(margin.toFixed(2)),
    contributionMarginRatioPercent: Number(((margin / unitPrice) * 100).toFixed(2)),
    breakEvenUnits: units,
    breakEvenRevenue: Number((exactUnits * unitPrice).toFixed(2)),
  };
}
