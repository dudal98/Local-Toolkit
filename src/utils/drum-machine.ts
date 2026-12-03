/**
 * Bateria eletrônica sintetizada em JavaScript (sem amostras gravadas): cada som é
 * gerado com osciladores, ruído e filtros simples. O mesmo cálculo serve para tocar e
 * para exportar o WAV, então o arquivo soa igual ao que se ouve.
 */
import { mulberry32 } from './sound-gen';

export type TrackId = 'kick' | 'snare' | 'clap' | 'hat' | 'open-hat' | 'tom-low' | 'tom-high' | 'rim' | 'cowbell' | 'crash' | 'shaker' | 'bass';
export type KitId = 'classic' | 'heavy' | 'lofi' | 'crisp';
/** 0 = vazio, 1 = batida, 2 = batida com acento (mais forte). */
export type Hit = 0 | 1 | 2;

export const TRACKS: ReadonlyArray<{ id: TrackId; label: string; color: string }> = [
  { id: 'kick', label: 'Bumbo', color: '#FF6B35' },
  { id: 'snare', label: 'Caixa', color: '#FFDB58' },
  { id: 'clap', label: 'Palmas', color: '#FFC0CB' },
  { id: 'hat', label: 'Chimbal fechado', color: '#B9FF66' },
  { id: 'open-hat', label: 'Chimbal aberto', color: '#BAFCA2' },
  { id: 'tom-low', label: 'Tom grave', color: '#C4A1FF' },
  { id: 'tom-high', label: 'Tom agudo', color: '#E0CCFF' },
  { id: 'rim', label: 'Aro', color: '#87CEEB' },
  { id: 'cowbell', label: 'Cowbell', color: '#FFA07A' },
  { id: 'crash', label: 'Prato', color: '#00C2CB' },
  { id: 'shaker', label: 'Shaker', color: '#7EE0C3' },
  { id: 'bass', label: 'Grave 808', color: '#FF3EA5' },
];

export const KITS: ReadonlyArray<{ id: KitId; label: string }> = [
  { id: 'classic', label: 'Clássico' },
  { id: 'heavy', label: 'Pesado' },
  { id: 'crisp', label: 'Brilhante' },
  { id: 'lofi', label: 'Lo-fi' },
];

const KIT_SHAPE: Record<KitId, { pitch: number; decay: number; drive: number; crushBits: number; lowpass: number; rateDiv: number }> = {
  classic: { pitch: 1, decay: 1, drive: 1, crushBits: 0, lowpass: 0, rateDiv: 1 },
  heavy: { pitch: 0.85, decay: 1.35, drive: 2.6, crushBits: 0, lowpass: 0, rateDiv: 1 },
  crisp: { pitch: 1.15, decay: 0.75, drive: 1.2, crushBits: 0, lowpass: 0, rateDiv: 1 },
  lofi: { pitch: 0.95, decay: 1.1, drive: 1.4, crushBits: 8, lowpass: 0.25, rateDiv: 3 },
};

export const STEP_COUNTS = [16, 32] as const;

export interface TrackState {
  steps: Hit[];
  volume: number; // 0..1
  muted: boolean;
  solo: boolean;
}

export interface Beat {
  title: string;
  bpm: number;
  swing: number; // 0..60 (%)
  steps: number;
  kit: KitId;
  tracks: Record<TrackId, TrackState>;
}

const TRACK_IDS = TRACKS.map((t) => t.id);

export function createBeat(steps = 16, bpm = 100): Beat {
  const tracks = {} as Record<TrackId, TrackState>;
  for (const id of TRACK_IDS) tracks[id] = { steps: Array<Hit>(steps).fill(0), volume: id === 'crash' ? 0.6 : 0.8, muted: false, solo: false };
  return { title: 'Meu beat', bpm, swing: 0, steps, kit: 'classic', tracks };
}

export function stepSeconds(bpm: number): number {
  return 60 / bpm / 4;
}

export function beatSeconds(beat: Beat): number {
  return beat.steps * stepSeconds(beat.bpm);
}

/** Atraso do passo pelo swing: só os contratempos (passos ímpares) andam para frente. */
export function swingOffset(step: number, swing: number, stepLen: number): number {
  return step % 2 === 1 ? (swing / 100) * stepLen * 0.5 : 0;
}

export function resizeBeat(beat: Beat, steps: number): Beat {
  const tracks = { ...beat.tracks };
  for (const id of TRACK_IDS) {
    const old = beat.tracks[id].steps;
    tracks[id] = { ...beat.tracks[id], steps: Array.from({ length: steps }, (_, i) => old[i % old.length] ?? 0) };
  }
  return { ...beat, steps, tracks };
}

// ----------------------------------------------------------------------------
// Síntese dos sons
// ----------------------------------------------------------------------------

/** Filtro passa-baixa de um polo (coef 0..1: quanto menor, mais abafado). */
function lowpass(buf: Float32Array, coef: number): void {
  let y = 0;
  for (let i = 0; i < buf.length; i++) {
    y += coef * (buf[i] - y);
    buf[i] = y;
  }
}

/** Passa-alta de um polo: tira o grave do ruído (chimbal, shaker). */
function highpass(buf: Float32Array, coef: number): void {
  let prevX = 0;
  let prevY = 0;
  for (let i = 0; i < buf.length; i++) {
    const y = coef * (prevY + buf[i] - prevX);
    prevX = buf[i];
    prevY = y;
    buf[i] = y;
  }
}

/** Passa-faixa (biquad) para palmas, caixa e cowbell. */
function bandpass(buf: Float32Array, rate: number, freq: number, q: number): void {
  // Acima de ~metade da taxa de amostragem o filtro fica instável: limita a frequência.
  const w = (2 * Math.PI * Math.min(freq, rate * 0.45)) / rate;
  const alpha = Math.sin(w) / (2 * q);
  const b0 = alpha;
  const a0 = 1 + alpha;
  const a1 = -2 * Math.cos(w);
  const a2 = 1 - alpha;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i];
    const y = (b0 * x - b0 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    buf[i] = y;
  }
}

function noise(n: number, seed: number): Float32Array {
  const rnd = mulberry32(seed);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = rnd() * 2 - 1;
  return out;
}

/** Seis ondas quadradas desafinadas: o som metálico dos chimbais e pratos eletrônicos. */
function metallic(n: number, rate: number, base: number): Float32Array {
  const ratios = [1, 1.342, 1.2312, 1.6532, 1.9523, 2.1523];
  const out = new Float32Array(n);
  for (const r of ratios) {
    const f = base * r;
    for (let i = 0; i < n; i++) out[i] += ((i * f) / rate) % 1 < 0.5 ? 1 : -1;
  }
  for (let i = 0; i < n; i++) out[i] /= ratios.length;
  return out;
}

function envelope(buf: Float32Array, rate: number, decay: number, attack = 0.001): void {
  for (let i = 0; i < buf.length; i++) {
    const t = i / rate;
    const a = t < attack ? t / attack : 1;
    buf[i] *= a * Math.exp(-t / decay) * (1 - i / buf.length);
  }
}

/** Seno com afinação caindo: bumbo, toms e grave 808. */
function pitchedDrop(rate: number, seconds: number, from: number, to: number, drop: number, decay: number): Float32Array {
  const n = Math.floor(seconds * rate);
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const f = to + (from - to) * Math.exp(-t / drop);
    phase += (2 * Math.PI * f) / rate;
    out[i] = Math.sin(phase) * Math.exp(-t / decay);
  }
  return out;
}

function synthTrack(id: TrackId, rate: number, kit: KitId): Float32Array {
  const k = KIT_SHAPE[kit];
  const p = k.pitch;
  const d = k.decay;
  let out: Float32Array;
  switch (id) {
    case 'kick': {
      out = pitchedDrop(rate, 0.5 * d, 160 * p, 48 * p, 0.035, 0.16 * d);
      const click = noise(Math.floor(0.004 * rate), 1);
      for (let i = 0; i < click.length; i++) out[i] += click[i] * 0.3 * (1 - i / click.length);
      break;
    }
    case 'snare': {
      const n = Math.floor(0.25 * d * rate);
      const body = pitchedDrop(rate, n / rate, 230 * p, 180 * p, 0.02, 0.05 * d);
      const hiss = noise(n, 2);
      bandpass(hiss, rate, 3500 * p, 0.7);
      envelope(hiss, rate, 0.07 * d);
      out = new Float32Array(n);
      for (let i = 0; i < n; i++) out[i] = body[i] * 0.6 + hiss[i] * 1.6;
      break;
    }
    case 'clap': {
      const n = Math.floor(0.3 * d * rate);
      out = noise(n, 3);
      bandpass(out, rate, 1200 * p, 1.2);
      // Três estalos curtos seguidos de uma cauda: o "pá" de várias mãos.
      for (let i = 0; i < n; i++) {
        const t = i / rate;
        const burst = t < 0.03 ? Math.exp(-((t % 0.01) / 0.003)) : 0;
        out[i] *= 2.2 * Math.max(burst, t >= 0.02 ? Math.exp(-(t - 0.02) / (0.07 * d)) : 0);
      }
      break;
    }
    case 'hat':
    case 'open-hat': {
      const seconds = id === 'hat' ? 0.08 * d : 0.45 * d;
      const n = Math.floor(seconds * rate);
      out = metallic(n, rate, 320 * p);
      const air = noise(n, 4);
      for (let i = 0; i < n; i++) out[i] = out[i] * 0.6 + air[i] * 0.4;
      bandpass(out, rate, 9000 * p, 0.8);
      highpass(out, 0.9);
      envelope(out, rate, id === 'hat' ? 0.02 * d : 0.15 * d);
      for (let i = 0; i < n; i++) out[i] *= 2.4;
      break;
    }
    case 'tom-low':
      out = pitchedDrop(rate, 0.45 * d, 140 * p, 95 * p, 0.05, 0.14 * d);
      break;
    case 'tom-high':
      out = pitchedDrop(rate, 0.35 * d, 230 * p, 165 * p, 0.04, 0.11 * d);
      break;
    case 'rim': {
      const n = Math.floor(0.05 * rate);
      out = new Float32Array(n);
      for (let i = 0; i < n; i++) out[i] = (((i * 1700 * p) / rate) % 1 < 0.5 ? 1 : -1) * 0.5 + (((i * 500 * p) / rate) % 1 < 0.5 ? 0.4 : -0.4);
      bandpass(out, rate, 1800 * p, 2);
      envelope(out, rate, 0.008);
      for (let i = 0; i < n; i++) out[i] *= 3;
      break;
    }
    case 'cowbell': {
      const n = Math.floor(0.35 * d * rate);
      out = new Float32Array(n);
      for (let i = 0; i < n; i++) out[i] = (((i * 540 * p) / rate) % 1 < 0.5 ? 0.5 : -0.5) + (((i * 800 * p) / rate) % 1 < 0.5 ? 0.5 : -0.5);
      bandpass(out, rate, 700 * p, 3);
      envelope(out, rate, 0.07 * d);
      for (let i = 0; i < n; i++) out[i] *= 2.5;
      break;
    }
    case 'crash': {
      const n = Math.floor(1.6 * d * rate);
      out = metallic(n, rate, 280 * p);
      const air = noise(n, 5);
      for (let i = 0; i < n; i++) out[i] = out[i] * 0.4 + air[i] * 0.6;
      highpass(out, 0.85);
      envelope(out, rate, 0.45 * d, 0.002);
      for (let i = 0; i < n; i++) out[i] *= 1.6;
      break;
    }
    case 'shaker': {
      const n = Math.floor(0.12 * rate);
      out = noise(n, 6);
      highpass(out, 0.8);
      for (let i = 0; i < n; i++) {
        const t = i / rate;
        out[i] *= (t < 0.015 ? t / 0.015 : Math.exp(-(t - 0.015) / 0.03)) * 0.9;
      }
      break;
    }
    case 'bass':
      out = pitchedDrop(rate, 1.1 * d, 110 * p, 44 * p, 0.03, 0.5 * d);
      break;
  }
  if (k.drive > 1) for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * k.drive) / Math.tanh(k.drive);
  if (k.lowpass > 0) lowpass(out, k.lowpass);
  if (k.crushBits > 0) {
    const levels = 2 ** (k.crushBits - 1);
    let held = 0;
    for (let i = 0; i < out.length; i++) {
      if (i % k.rateDiv === 0) held = Math.round(out[i] * levels) / levels;
      out[i] = held;
    }
  }
  return out;
}

const cache = new Map<string, Float32Array>();

/** Som de um instrumento (guardado em memória por kit e taxa de amostragem). */
export function drumSample(id: TrackId, rate: number, kit: KitId): Float32Array {
  const key = `${id}|${rate}|${kit}`;
  let s = cache.get(key);
  if (!s) {
    s = synthTrack(id, rate, kit);
    cache.set(key, s);
  }
  return s;
}

/** Instrumentos que tocam agora: se algum estiver em solo, só os em solo. */
export function audibleTracks(beat: Beat): TrackId[] {
  const anySolo = TRACK_IDS.some((id) => beat.tracks[id].solo);
  return TRACK_IDS.filter((id) => !beat.tracks[id].muted && (!anySolo || beat.tracks[id].solo));
}

/**
 * Mixa uma volta do padrão. Sons que passam do fim continuam no começo, para o laço
 * soar sem corte (como numa bateria eletrônica de verdade).
 */
export function renderBeat(beat: Beat, rate = 44100): Float32Array {
  const step = stepSeconds(beat.bpm);
  const out = new Float32Array(Math.ceil(beat.steps * step * rate));
  for (const id of audibleTracks(beat)) {
    const t = beat.tracks[id];
    const sample = drumSample(id, rate, beat.kit);
    for (let s = 0; s < beat.steps; s++) {
      const hit = t.steps[s];
      if (!hit) continue;
      const gain = t.volume * (hit === 2 ? 1 : 0.68);
      const start = Math.floor((s * step + swingOffset(s, beat.swing, step)) * rate);
      // Chimbal aberto é cortado pelo próximo chimbal (fechado ou aberto).
      let length = sample.length;
      if (id === 'open-hat') {
        for (let n = 1; n <= beat.steps; n++) {
          const next = (s + n) % beat.steps;
          if (beat.tracks.hat.steps[next] || beat.tracks['open-hat'].steps[next]) {
            length = Math.min(length, Math.floor(n * step * rate));
            break;
          }
        }
      }
      for (let i = 0; i < length; i++) {
        const fade = id === 'open-hat' && length < sample.length && i > length - 200 ? (length - i) / 200 : 1;
        out[(start + i) % out.length] += sample[i] * gain * fade;
      }
    }
  }
  const master = 0.55;
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * master);
  return out;
}

export function renderHit(id: TrackId, kit: KitId, rate = 44100): Float32Array {
  const s = drumSample(id, rate, kit);
  const out = new Float32Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = Math.tanh(s[i] * 0.55 * 0.8);
  return out;
}

// ----------------------------------------------------------------------------
// Projeto em arquivo
// ----------------------------------------------------------------------------

export function serializeBeat(beat: Beat): string {
  return JSON.stringify({ format: 'local-toolkit-beat', version: 1, ...beat }, null, 1);
}

export function parseBeat(text: string): Beat {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('O arquivo não é um projeto válido (JSON inválido).');
  }
  const data = raw as Partial<Beat> & { format?: string };
  if (!data || data.format !== 'local-toolkit-beat' || typeof data.tracks !== 'object') {
    throw new Error('Este arquivo não é um projeto do Criador de Beats.');
  }
  const num = (v: unknown, min: number, max: number, fb: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fb);
  const steps = (STEP_COUNTS as readonly number[]).includes(data.steps as number) ? (data.steps as number) : 16;
  const beat = createBeat(steps, num(data.bpm, 50, 220, 100));
  beat.title = typeof data.title === 'string' ? data.title.slice(0, 80) : beat.title;
  beat.swing = num(data.swing, 0, 60, 0);
  beat.kit = KITS.some((k) => k.id === data.kit) ? (data.kit as KitId) : 'classic';
  for (const id of TRACK_IDS) {
    const src = (data.tracks as Record<string, Partial<TrackState>>)[id];
    if (!src) continue;
    const t = beat.tracks[id];
    t.volume = num(src.volume, 0, 1, t.volume);
    t.muted = src.muted === true;
    t.solo = src.solo === true;
    const arr = Array.isArray(src.steps) ? src.steps : [];
    t.steps = t.steps.map((_, i) => (arr[i] === 1 || arr[i] === 2 ? arr[i] : 0));
  }
  return beat;
}

// ----------------------------------------------------------------------------
// Ritmos de exemplo (padrões genéricos de cada estilo)
// ----------------------------------------------------------------------------

export type PresetId = 'boombap' | 'house' | 'trap' | 'funk' | 'reggaeton' | 'rock' | 'empty';

export const PRESETS: ReadonlyArray<{ id: PresetId; label: string }> = [
  { id: 'boombap', label: 'Boom bap' },
  { id: 'house', label: 'House' },
  { id: 'trap', label: 'Trap' },
  { id: 'funk', label: 'Funk' },
  { id: 'reggaeton', label: 'Reggaeton' },
  { id: 'rock', label: 'Rock' },
  { id: 'empty', label: 'Em branco' },
];

/** "x" = acento, "o" = batida, "." = vazio. Ex.: "x...o...x...o...". */
export function parsePattern(pattern: string, steps: number): Hit[] {
  const chars = pattern.replace(/\s/g, '');
  return Array.from({ length: steps }, (_, i) => {
    const c = chars[i % chars.length];
    return c === 'x' ? 2 : c === 'o' ? 1 : 0;
  });
}

export function presetBeat(id: PresetId): Beat {
  const patterns: Record<Exclude<PresetId, 'empty'>, { bpm: number; swing: number; steps: number; kit: KitId; tracks: Partial<Record<TrackId, string>> }> = {
    boombap: { bpm: 90, swing: 30, steps: 16, kit: 'lofi', tracks: { kick: 'x......o..x.....', snare: '....x.......x...', hat: 'o.o.o.o.o.o.o.oo', 'open-hat': '..............o.' } },
    house: { bpm: 124, swing: 0, steps: 16, kit: 'crisp', tracks: { kick: 'x...x...x...x...', clap: '....x.......x...', hat: '.o.o.o.o.o.o.o.o', 'open-hat': '..o...o...o...o.', shaker: 'oooooooooooooooo' } },
    trap: { bpm: 140, swing: 0, steps: 32, kit: 'heavy', tracks: { kick: 'x......o..x.............x..o....', snare: '........x...............x.......', hat: 'o.o.o.o.o.o.oooo.o.o.o.o.o.ooo.o', bass: 'x.........x.............x.......' } },
    funk: { bpm: 130, swing: 0, steps: 16, kit: 'heavy', tracks: { kick: 'x..o..x...x..o..', snare: '...o..o.x..o..o.', clap: '....x.......x...', hat: 'o.o.o.o.o.o.o.o.' } },
    reggaeton: { bpm: 95, swing: 0, steps: 16, kit: 'classic', tracks: { kick: 'x...x...x...x...', snare: '...o..o....o..o.', hat: 'o.o.o.o.o.o.o.o.', rim: '...o..o....o..o.' } },
    rock: { bpm: 110, swing: 0, steps: 16, kit: 'classic', tracks: { kick: 'x.......x.o.....', snare: '....x.......x...', hat: 'o.o.o.o.o.o.o.o.', crash: 'x...............', 'tom-high': '............oo..', 'tom-low': '..............oo' } },
  };
  if (id === 'empty') return createBeat();
  const p = patterns[id];
  const beat = createBeat(p.steps, p.bpm);
  beat.title = PRESETS.find((x) => x.id === id)!.label;
  beat.swing = p.swing;
  beat.kit = p.kit;
  for (const [track, pattern] of Object.entries(p.tracks)) beat.tracks[track as TrackId].steps = parsePattern(pattern, p.steps);
  return beat;
}
