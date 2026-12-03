/**
 * Sintetizador 8-bit (chiptune) em JavaScript puro: as mesmas amostras servem para
 * tocar no navegador e para exportar o WAV, então o arquivo soa igual ao que se ouve.
 * Quatro canais no estilo dos consoles antigos: dois de onda quadrada (pulso),
 * um triangular (baixo) e um de percussão (ruído).
 */
import { midiToFrequency } from './sound-gen';

export type ChannelId = 'pulse1' | 'pulse2' | 'triangle' | 'noise';
export type Duty = 0.125 | 0.25 | 0.5;
export type Envelope = 'short' | 'long';
export type Drum = 'kick' | 'snare' | 'hat' | 'open-hat';

export const CHANNELS: ReadonlyArray<{ id: ChannelId; label: string; color: string }> = [
  { id: 'pulse1', label: 'Melodia (pulso 1)', color: '#B9FF66' },
  { id: 'pulse2', label: 'Harmonia (pulso 2)', color: '#87CEEB' },
  { id: 'triangle', label: 'Baixo (triangular)', color: '#FFDB58' },
  { id: 'noise', label: 'Bateria (ruído)', color: '#FF6B35' },
];

export const DRUMS: ReadonlyArray<{ id: Drum; label: string }> = [
  { id: 'open-hat', label: 'Chimbal aberto' },
  { id: 'hat', label: 'Chimbal' },
  { id: 'snare', label: 'Caixa' },
  { id: 'kick', label: 'Bumbo' },
];

export const STEP_OPTIONS = [16, 32, 64] as const;

/** Nota do canal num passo: número MIDI (melódicos) ou tipo de batida (ruído). */
export type Cell = number | Drum | null;

export interface ChannelState {
  notes: Cell[];
  volume: number; // 0..1
  duty: Duty;
  envelope: Envelope;
  muted: boolean;
}

export interface Song {
  title: string;
  bpm: number;
  steps: number;
  channels: Record<ChannelId, ChannelState>;
}

const DRUM_IDS = new Set<string>(DRUMS.map((d) => d.id));
const CHANNEL_IDS: readonly ChannelId[] = ['pulse1', 'pulse2', 'triangle', 'noise'];

export function emptyChannel(steps: number, id: ChannelId): ChannelState {
  return {
    notes: Array<Cell>(steps).fill(null),
    volume: id === 'noise' ? 0.6 : id === 'triangle' ? 0.9 : 0.55,
    duty: id === 'pulse2' ? 0.25 : 0.5,
    envelope: id === 'triangle' ? 'long' : 'short',
    muted: false,
  };
}

export function createSong(steps = 32, bpm = 140): Song {
  return {
    title: 'Minha música 8-bit',
    bpm,
    steps,
    channels: {
      pulse1: emptyChannel(steps, 'pulse1'),
      pulse2: emptyChannel(steps, 'pulse2'),
      triangle: emptyChannel(steps, 'triangle'),
      noise: emptyChannel(steps, 'noise'),
    },
  };
}

/** Cada passo é uma semicolcheia (4 passos por tempo). */
export function stepSeconds(bpm: number): number {
  return 60 / bpm / 4;
}

export function songSeconds(song: Song): number {
  return song.steps * stepSeconds(song.bpm);
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export function noteLabel(midi: number): string {
  return `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

/** Muda o tamanho do padrão mantendo as notas que cabem (e repetindo o trecho ao aumentar). */
export function resizeSong(song: Song, steps: number): Song {
  const channels = { ...song.channels };
  for (const id of CHANNEL_IDS) {
    const old = song.channels[id].notes;
    channels[id] = { ...song.channels[id], notes: Array.from({ length: steps }, (_, i) => old[i % old.length] ?? null) };
  }
  return { ...song, steps, channels };
}

// ----------------------------------------------------------------------------
// Síntese
// ----------------------------------------------------------------------------

/** Volume ao longo da nota: ataque rápido, decaimento e soltura no fim do passo. */
function envelopeAt(t: number, length: number, envelope: Envelope): number {
  const attack = 0.004;
  if (t < attack) return t / attack;
  if (envelope === 'long') {
    const release = Math.min(0.02, length * 0.25);
    const sustain = 0.85;
    return t > length - release ? (sustain * (length - t)) / release : sustain + (1 - sustain) * Math.exp(-(t - attack) * 12);
  }
  return Math.max(0, Math.exp(-(t - attack) * 9) * (1 - t / length));
}

/** Triângulo com 16 degraus, como nos chips de som antigos. */
function steppedTriangle(phase: number): number {
  const tri = phase < 0.5 ? phase * 4 - 1 : 3 - phase * 4;
  return Math.round(tri * 7.5) / 7.5;
}

/** Gerador de ruído por registrador de deslocamento (LFSR de 15 bits). */
function makeLfsr(): () => number {
  let reg = 1;
  return () => {
    const bit = (reg ^ (reg >> 1)) & 1;
    reg = (reg >> 1) | (bit << 14);
    return reg & 1 ? 1 : -1;
  };
}

function renderMelodic(out: Float32Array, start: number, length: number, rate: number, midi: number, ch: ChannelState, id: ChannelId): void {
  const freq = midiToFrequency(midi);
  const n = Math.min(out.length - start, Math.floor(length * rate));
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const wave = id === 'triangle' ? steppedTriangle(phase) : phase < ch.duty ? 1 : -1;
    out[start + i] += wave * envelopeAt(t, length, ch.envelope) * ch.volume;
    phase += freq / rate;
    if (phase >= 1) phase -= 1;
  }
}

const DRUM_SHAPES: Record<Drum, { seconds: number; clock: number; decay: number }> = {
  kick: { seconds: 0.16, clock: 0, decay: 22 },
  snare: { seconds: 0.18, clock: 9000, decay: 20 },
  hat: { seconds: 0.05, clock: 44100, decay: 70 },
  'open-hat': { seconds: 0.25, clock: 44100, decay: 11 },
};

function renderDrum(out: Float32Array, start: number, maxLength: number, rate: number, drum: Drum, volume: number): void {
  const shape = DRUM_SHAPES[drum];
  const n = Math.min(out.length - start, Math.floor(Math.min(shape.seconds, maxLength) * rate));
  const noise = makeLfsr();
  let held = noise();
  let clockAcc = 0;
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const env = Math.exp(-t * shape.decay) * (1 - i / n);
    let v: number;
    if (drum === 'kick') {
      // Bumbo: triângulo com afinação caindo rápido.
      const freq = 45 + 130 * Math.exp(-t * 35);
      v = steppedTriangle(phase) * 1.2;
      phase = (phase + freq / rate) % 1;
    } else {
      clockAcc += shape.clock / rate;
      while (clockAcc >= 1) {
        held = noise();
        clockAcc -= 1;
      }
      v = held * (drum === 'snare' ? 0.8 : 0.45);
      if (drum === 'snare') {
        v += steppedTriangle(phase) * 0.5 * Math.exp(-t * 30);
        phase = (phase + 190 / rate) % 1;
      }
    }
    out[start + i] += v * env * volume;
  }
}

/** Mixa o padrão inteiro (uma volta) em amostras mono de -1 a 1. */
export function renderSong(song: Song, sampleRate = 44100, onlyChannel?: ChannelId): Float32Array {
  const step = stepSeconds(song.bpm);
  const out = new Float32Array(Math.ceil(song.steps * step * sampleRate));
  const anySolo = onlyChannel !== undefined;
  for (const id of CHANNEL_IDS) {
    const ch = song.channels[id];
    if (ch.muted || (anySolo && id !== onlyChannel)) continue;
    for (let s = 0; s < song.steps; s++) {
      const cell = ch.notes[s];
      if (cell === null || cell === undefined) continue;
      const start = Math.floor(s * step * sampleRate);
      if (id === 'noise') {
        if (typeof cell === 'string') renderDrum(out, start, step * 4, sampleRate, cell, ch.volume);
      } else if (typeof cell === 'number') {
        // Nota repetida em sequência no modo "longo" vira uma nota só, mais comprida.
        let length = 1;
        if (ch.envelope === 'long') while (s + length < song.steps && ch.notes[s + length] === cell) length++;
        renderMelodic(out, start, length * step, sampleRate, cell, ch, id);
        s += length - 1;
      }
    }
  }
  const master = 0.32;
  for (let i = 0; i < out.length; i++) out[i] = Math.max(-1, Math.min(1, out[i] * master));
  return out;
}

/** Uma nota curta para ouvir ao clicar na grade. */
export function renderPreview(id: ChannelId, cell: Exclude<Cell, null>, ch: ChannelState, sampleRate = 44100): Float32Array {
  const out = new Float32Array(Math.floor(0.25 * sampleRate));
  if (id === 'noise') {
    if (typeof cell === 'string') renderDrum(out, 0, 0.25, sampleRate, cell, ch.volume);
  } else if (typeof cell === 'number') {
    renderMelodic(out, 0, 0.22, sampleRate, cell, { ...ch, envelope: 'short' }, id);
  }
  for (let i = 0; i < out.length; i++) out[i] *= 0.32;
  return out;
}

// ----------------------------------------------------------------------------
// Projeto em arquivo (.json salvo no computador do usuário)
// ----------------------------------------------------------------------------

export function serializeSong(song: Song): string {
  return JSON.stringify({ format: 'local-toolkit-chiptune', version: 1, ...song }, null, 1);
}

const clamp = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

/** Lê um projeto salvo, aceitando só valores válidos. Lança erro se não for um projeto. */
export function parseSong(text: string): Song {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('O arquivo não é um projeto válido (JSON inválido).');
  }
  const data = raw as Partial<Song> & { format?: string };
  if (!data || data.format !== 'local-toolkit-chiptune' || typeof data.channels !== 'object') {
    throw new Error('Este arquivo não é um projeto do Criador de Música 8-bit.');
  }
  const steps = (STEP_OPTIONS as readonly number[]).includes(data.steps as number) ? (data.steps as number) : 32;
  const song = createSong(steps, clamp(data.bpm, 40, 300, 140));
  song.title = typeof data.title === 'string' ? data.title.slice(0, 80) : song.title;
  for (const id of CHANNEL_IDS) {
    const src = (data.channels as Record<string, Partial<ChannelState>>)[id];
    if (!src) continue;
    const ch = song.channels[id];
    ch.volume = clamp(src.volume, 0, 1, ch.volume);
    ch.duty = src.duty === 0.125 || src.duty === 0.25 || src.duty === 0.5 ? src.duty : ch.duty;
    ch.envelope = src.envelope === 'long' || src.envelope === 'short' ? src.envelope : ch.envelope;
    ch.muted = src.muted === true;
    const notes = Array.isArray(src.notes) ? src.notes : [];
    ch.notes = ch.notes.map((_, i) => {
      const v = notes[i];
      if (id === 'noise') return typeof v === 'string' && DRUM_IDS.has(v) ? (v as Drum) : null;
      return typeof v === 'number' && Number.isInteger(v) && v >= 24 && v <= 96 ? v : null;
    });
  }
  return song;
}

// ----------------------------------------------------------------------------
// Exemplos (composições originais, para começar a brincar)
// ----------------------------------------------------------------------------

function fill(steps: number, pattern: Record<number, Cell>, every = steps): Cell[] {
  return Array.from({ length: steps }, (_, i) => pattern[i % every] ?? null);
}

export function demoSong(kind: 'adventure' | 'dungeon' | 'empty'): Song {
  if (kind === 'empty') return createSong();
  if (kind === 'adventure') {
    const song = createSong(32, 150);
    song.title = 'Aventura';
    // Dó maior: melodia saltitante e baixo em oitavas.
    song.channels.pulse1.notes = fill(32, { 0: 72, 2: 76, 4: 79, 6: 76, 8: 77, 10: 81, 12: 79, 14: 77, 16: 76, 18: 72, 20: 74, 22: 76, 24: 74, 26: 71, 28: 72 });
    song.channels.pulse2.notes = fill(32, { 0: 64, 4: 67, 8: 65, 12: 69, 16: 64, 20: 65, 24: 62, 28: 64 });
    song.channels.triangle.notes = fill(32, { 0: 48, 2: 60, 4: 48, 6: 60, 8: 53, 10: 65, 12: 53, 14: 65, 16: 48, 18: 60, 20: 50, 22: 62, 24: 55, 26: 67, 28: 48, 30: 60 });
    song.channels.noise.notes = fill(32, { 0: 'kick', 2: 'hat', 4: 'snare', 6: 'hat' }, 8);
    return song;
  }
  const song = createSong(32, 112);
  song.title = 'Masmorra';
  // Lá menor: clima sombrio, pulso fino e baixo caminhando.
  song.channels.pulse1.duty = 0.125;
  song.channels.pulse1.notes = fill(32, { 0: 69, 3: 72, 6: 71, 8: 68, 12: 69, 16: 76, 19: 74, 22: 72, 24: 71, 28: 68 });
  song.channels.pulse2.notes = fill(32, { 0: 57, 2: 60, 4: 64, 6: 60, 8: 56, 10: 59, 12: 64, 14: 59 }, 16);
  song.channels.triangle.envelope = 'long';
  song.channels.triangle.notes = fill(32, { 0: 45, 1: 45, 2: 45, 3: 45, 8: 44, 9: 44, 10: 44, 11: 44, 16: 41, 17: 41, 18: 41, 19: 41, 24: 40, 25: 40, 26: 40, 27: 40 });
  song.channels.noise.notes = fill(32, { 0: 'kick', 4: 'hat', 6: 'kick', 8: 'snare', 12: 'hat', 14: 'open-hat' }, 16);
  return song;
}
