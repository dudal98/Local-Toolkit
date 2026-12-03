/**
 * Síntese de sons em TypeScript puro (roda no Node e no navegador): tons, ruídos, varreduras,
 * batidas binaurais, DTMF e o cálculo do metrônomo. A reprodução fica com o Web Audio; aqui
 * geramos amostras para exportar WAV com resultado idêntico ao que se ouve.
 */

export type Waveform = 'sine' | 'square' | 'sawtooth' | 'triangle';
export type NoiseColor = 'white' | 'pink' | 'brown';

const TAU = Math.PI * 2;

/** Valor de uma forma de onda numa fase em ciclos (0–1). */
export function waveValue(wave: Waveform, phase: number): number {
  const p = phase - Math.floor(phase);
  switch (wave) {
    case 'sine':
      return Math.sin(TAU * p);
    case 'square':
      return p < 0.5 ? 1 : -1;
    case 'sawtooth':
      return 2 * p - 1;
    case 'triangle':
      return p < 0.5 ? 4 * p - 1 : 3 - 4 * p;
  }
}

/** Rampa de entrada e saída (em segundos) para evitar estalos. */
export function applyFade(samples: Float32Array, sampleRate: number, fadeSeconds: number): Float32Array {
  const n = Math.min(Math.floor(fadeSeconds * sampleRate), Math.floor(samples.length / 2));
  for (let i = 0; i < n; i++) {
    const g = i / n;
    samples[i] *= g;
    samples[samples.length - 1 - i] *= g;
  }
  return samples;
}

export function synthTone(o: { wave: Waveform; frequency: number; duration: number; sampleRate: number; volume: number; fade?: number }): Float32Array {
  const len = Math.max(1, Math.round(o.duration * o.sampleRate));
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) out[i] = waveValue(o.wave, (o.frequency * i) / o.sampleRate) * o.volume;
  return applyFade(out, o.sampleRate, o.fade ?? 0.01);
}

/** Gerador pseudoaleatório determinístico (mulberry32), para testes e exportações reproduzíveis. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ruído branco, rosa (filtro de Paul Kellet) ou marrom (integração com vazamento). */
export function synthNoise(o: { color: NoiseColor; duration: number; sampleRate: number; volume: number; seed?: number; fade?: number }): Float32Array {
  const len = Math.max(1, Math.round(o.duration * o.sampleRate));
  const out = new Float32Array(len);
  const rnd = mulberry32(o.seed ?? 1);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = rnd() * 2 - 1;
    let v: number;
    if (o.color === 'white') v = white;
    else if (o.color === 'pink') {
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      v = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    } else {
      last = (last + 0.02 * white) / 1.02;
      v = last * 3.5;
    }
    out[i] = Math.max(-1, Math.min(1, v)) * o.volume;
  }
  return applyFade(out, o.sampleRate, o.fade ?? 0.02);
}

export function sweepFrequencyAt(from: number, to: number, t: number, log: boolean): number {
  return log ? from * Math.pow(to / from, t) : from + (to - from) * t;
}

/** Varredura de frequência (linear ou logarítmica) com fase contínua. */
export function synthSweep(o: { wave: Waveform; from: number; to: number; duration: number; sampleRate: number; volume: number; log: boolean }): Float32Array {
  const len = Math.max(1, Math.round(o.duration * o.sampleRate));
  const out = new Float32Array(len);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    out[i] = waveValue(o.wave, phase) * o.volume;
    phase += sweepFrequencyAt(o.from, o.to, i / len, o.log) / o.sampleRate;
  }
  return applyFade(out, o.sampleRate, 0.01);
}

/** Batida binaural: canal esquerdo em base − beat/2 e direito em base + beat/2. */
export function synthBinaural(o: { base: number; beat: number; duration: number; sampleRate: number; volume: number }): [Float32Array, Float32Array] {
  const l = synthTone({ wave: 'sine', frequency: o.base - o.beat / 2, duration: o.duration, sampleRate: o.sampleRate, volume: o.volume, fade: 0.5 });
  const r = synthTone({ wave: 'sine', frequency: o.base + o.beat / 2, duration: o.duration, sampleRate: o.sampleRate, volume: o.volume, fade: 0.5 });
  return [l, r];
}

export const BINAURAL_PRESETS: ReadonlyArray<{ id: string; label: string; beat: number }> = [
  { id: 'delta', label: 'Delta (2 Hz) · sono profundo', beat: 2 },
  { id: 'theta', label: 'Theta (6 Hz) · meditação', beat: 6 },
  { id: 'alpha', label: 'Alfa (10 Hz) · relaxamento', beat: 10 },
  { id: 'beta', label: 'Beta (20 Hz) · foco', beat: 20 },
  { id: 'gamma', label: 'Gama (40 Hz) · concentração', beat: 40 },
];

/** Frequências DTMF (baixa, alta) das teclas do telefone. */
export const DTMF: Readonly<Record<string, [number, number]>> = {
  '1': [697, 1209], '2': [697, 1336], '3': [697, 1477], A: [697, 1633],
  '4': [770, 1209], '5': [770, 1336], '6': [770, 1477], B: [770, 1633],
  '7': [852, 1209], '8': [852, 1336], '9': [852, 1477], C: [852, 1633],
  '*': [941, 1209], '0': [941, 1336], '#': [941, 1477], D: [941, 1633],
};

export function sanitizeDtmf(input: string): string {
  return input.toUpperCase().replace(/[^0-9A-D*#,]/g, '');
}

/** Sequência DTMF; vírgula é pausa de 0,5 s. */
export function synthDtmf(o: { digits: string; toneMs: number; gapMs: number; sampleRate: number; volume: number }): Float32Array {
  const parts: Float32Array[] = [];
  const gap = new Float32Array(Math.round((o.gapMs / 1000) * o.sampleRate));
  for (const ch of sanitizeDtmf(o.digits)) {
    if (ch === ',') {
      parts.push(new Float32Array(Math.round(0.5 * o.sampleRate)));
      continue;
    }
    const [lo, hi] = DTMF[ch];
    const a = synthTone({ wave: 'sine', frequency: lo, duration: o.toneMs / 1000, sampleRate: o.sampleRate, volume: o.volume / 2, fade: 0.003 });
    const b = synthTone({ wave: 'sine', frequency: hi, duration: o.toneMs / 1000, sampleRate: o.sampleRate, volume: o.volume / 2, fade: 0.003 });
    for (let i = 0; i < a.length; i++) a[i] += b[i];
    parts.push(a, gap);
  }
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Float32Array(Math.max(1, total));
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

// ============================================================================
// Notas musicais
// ============================================================================

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

/** Frequência de uma nota MIDI (69 = Lá 440 Hz). */
export function midiToFrequency(midi: number, a4 = 440): number {
  return a4 * Math.pow(2, (midi - 69) / 12);
}

/** Nota mais próxima de uma frequência, com desvio em cents. */
export function frequencyToNote(freq: number, a4 = 440): { name: string; octave: number; midi: number; cents: number } {
  const exact = 69 + 12 * Math.log2(freq / a4);
  const midi = Math.round(exact);
  return { name: NOTE_NAMES[((midi % 12) + 12) % 12], octave: Math.floor(midi / 12) - 1, midi, cents: Math.round((exact - midi) * 100) };
}

/** Lê "A4", "C#3", "Bb5" → número MIDI. */
export function parseNote(input: string): number | null {
  const m = /^\s*([A-Ga-g])([#b]?)(-?\d)\s*$/.exec(input);
  if (!m) return null;
  const base = NOTE_NAMES.indexOf(m[1].toUpperCase());
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  return (Number(m[3]) + 1) * 12 + base + acc;
}

// ============================================================================
// Metrônomo
// ============================================================================

/** BPM pela média dos intervalos dos últimos toques (descarta toques com pausa > 2 s). */
export function bpmFromTaps(times: readonly number[]): number | null {
  const recent: number[] = [];
  for (let i = times.length - 1; i > 0 && recent.length < 8; i--) {
    const d = times[i] - times[i - 1];
    if (d <= 0 || d > 2000) break;
    recent.push(d);
  }
  if (!recent.length) return null;
  return Math.round(60000 / (recent.reduce((s, x) => s + x, 0) / recent.length));
}

export type ClickKind = 'accent' | 'beat' | 'sub';

/** Padrão de cliques de um compasso: acento no 1º tempo, subdivisões entre os tempos. */
export function barPattern(beatsPerBar: number, subdivision: number, accentFirst = true): ClickKind[] {
  const out: ClickKind[] = [];
  for (let b = 0; b < beatsPerBar; b++) for (let s = 0; s < subdivision; s++) out.push(s > 0 ? 'sub' : b === 0 && accentFirst ? 'accent' : 'beat');
  return out;
}

/** Intervalo em segundos entre cliques consecutivos. */
export function clickInterval(bpm: number, subdivision: number): number {
  return 60 / bpm / subdivision;
}

export const TEMPO_MARKINGS: ReadonlyArray<[number, string]> = [
  [40, 'Grave'],
  [60, 'Largo'],
  [66, 'Larghetto'],
  [76, 'Adagio'],
  [108, 'Andante'],
  [120, 'Moderato'],
  [156, 'Allegro'],
  [176, 'Vivace'],
  [200, 'Presto'],
  [Infinity, 'Prestissimo'],
];

export function tempoMarking(bpm: number): string {
  return TEMPO_MARKINGS.find(([max]) => bpm < max)?.[1] ?? 'Prestissimo';
}
