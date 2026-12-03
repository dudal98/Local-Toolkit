// Efeitos de áudio em TypeScript puro, sobre amostras Float32 (sem DOM e sem FFmpeg).
import { dbToGain, mixToMono } from './media';

/** Reamostra por interpolação linear. `factor` > 1 acelera (encurta) e sobe o tom. */
export function resampleLinear(samples: Float32Array, factor: number): Float32Array {
  if (!(factor > 0) || factor === 1) return samples.slice();
  const outLen = Math.max(1, Math.floor(samples.length / factor));
  const out = new Float32Array(outLen);
  const last = samples.length - 1;
  for (let i = 0; i < outLen; i++) {
    const pos = i * factor;
    const i0 = Math.floor(pos);
    const frac = pos - i0;
    const a = samples[Math.min(i0, last)] ?? 0;
    const b = samples[Math.min(i0 + 1, last)] ?? 0;
    out[i] = a + (b - a) * frac;
  }
  return out;
}

/** Converte de uma taxa de amostragem para outra. */
export function resampleRate(samples: Float32Array, fromRate: number, toRate: number): Float32Array {
  return fromRate === toRate ? samples.slice() : resampleLinear(samples, fromRate / toRate);
}

/**
 * Muda o andamento sem mudar o tom (WSOLA: sobreposição de janelas com busca do
 * melhor encaixe). `factor` > 1 acelera. A busca usa o sinal mono para manter os
 * canais alinhados entre si.
 */
export function timeStretch(channels: readonly Float32Array[], sampleRate: number, factor: number): Float32Array[] {
  const n = channels[0]?.length ?? 0;
  if (!(factor > 0) || factor === 1 || n === 0) return channels.map((c) => c.slice());
  const frame = Math.max(64, Math.round(sampleRate * 0.04) & ~1);
  const hopOut = frame / 2;
  const hopIn = hopOut * factor;
  const delta = Math.max(8, Math.round(sampleRate * 0.008));
  const window = new Float32Array(frame);
  for (let i = 0; i < frame; i++) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / frame);

  const guide = mixToMono(channels);
  const outLen = Math.ceil(n / factor) + frame;
  const outs = channels.map(() => new Float32Array(outLen));
  const norm = new Float32Array(outLen);
  const compareLen = hopOut;

  let prevPos = 0;
  for (let k = 0; ; k++) {
    const nominal = Math.round(k * hopIn);
    if (nominal + frame > n) break;
    let pos = nominal;
    if (k > 0) {
      // Procura, perto da posição nominal, o trecho mais parecido com a continuação
      // natural do quadro anterior.
      const target = prevPos + hopOut;
      let best = -Infinity;
      const lo = Math.max(0, nominal - delta);
      const hi = Math.min(n - frame, nominal + delta);
      for (let p = lo; p <= hi; p += 2) {
        let score = 0;
        for (let i = 0; i < compareLen && target + i < n; i += 4) score += guide[p + i] * guide[target + i];
        if (score > best) {
          best = score;
          pos = p;
        }
      }
    }
    const outPos = k * hopOut;
    for (let c = 0; c < channels.length; c++) {
      const src = channels[c];
      const dst = outs[c];
      for (let i = 0; i < frame; i++) dst[outPos + i] += src[pos + i] * window[i];
    }
    for (let i = 0; i < frame; i++) norm[outPos + i] += window[i];
    prevPos = pos;
  }
  const finalLen = Math.max(1, Math.round(n / factor));
  return outs.map((o) => {
    const res = new Float32Array(finalLen);
    for (let i = 0; i < finalLen; i++) res[i] = norm[i] > 1e-3 ? o[i] / norm[i] : 0;
    return res;
  });
}

/** Muda o tom em semitons mantendo a duração. */
export function pitchShift(channels: readonly Float32Array[], sampleRate: number, semitones: number): Float32Array[] {
  if (!semitones) return channels.map((c) => c.slice());
  const ratio = 2 ** (semitones / 12);
  const n = channels[0]?.length ?? 0;
  // Alonga mantendo o tom e depois reamostra: a duração volta e o tom sobe (ou desce).
  return timeStretch(channels, sampleRate, 1 / ratio).map((c) => {
    const r = resampleLinear(c, ratio);
    if (r.length === n) return r;
    const fixed = new Float32Array(n);
    fixed.set(r.subarray(0, n));
    return fixed;
  });
}

export function reverseChannels(channels: readonly Float32Array[]): Float32Array[] {
  return channels.map((c) => c.slice().reverse());
}

export interface SilenceOptions {
  /** Abaixo deste nível (dBFS, RMS) o trecho conta como silêncio. */
  thresholdDb: number;
  /** Duração mínima, em segundos, para um silêncio ser removido. */
  minSilence: number;
  /** Silêncio mantido em cada lado do corte, em segundos, para não soar abrupto. */
  padding: number;
}

/** Remove pausas longas. Retorna os canais e quantos segundos foram cortados. */
export function removeSilence(channels: readonly Float32Array[], sampleRate: number, o: SilenceOptions): { channels: Float32Array[]; removedSeconds: number; cuts: number } {
  const n = channels[0]?.length ?? 0;
  const win = Math.max(1, Math.round(sampleRate * 0.01));
  const threshold = dbToGain(o.thresholdDb);
  const mono = mixToMono(channels);
  const windows = Math.ceil(n / win);
  const silent: boolean[] = new Array(windows);
  for (let w = 0; w < windows; w++) {
    let sum = 0;
    const from = w * win;
    const to = Math.min(n, from + win);
    for (let i = from; i < to; i++) sum += mono[i] * mono[i];
    silent[w] = Math.sqrt(sum / Math.max(1, to - from)) < threshold;
  }
  const minWindows = Math.max(1, Math.round((o.minSilence * sampleRate) / win));
  const pad = Math.round(o.padding * sampleRate);
  const remove: Array<[number, number]> = [];
  for (let w = 0; w < windows; ) {
    if (!silent[w]) {
      w++;
      continue;
    }
    let end = w;
    while (end < windows && silent[end]) end++;
    if (end - w >= minWindows) {
      const from = w === 0 ? 0 : w * win + pad;
      const to = end >= windows ? n : Math.min(n, end * win) - pad;
      if (to > from) remove.push([from, to]);
    }
    w = end;
  }
  if (remove.length === 0) return { channels: channels.map((c) => c.slice()), removedSeconds: 0, cuts: 0 };
  const removed = remove.reduce((s, [a, b]) => s + (b - a), 0);
  const out = channels.map(() => new Float32Array(Math.max(0, n - removed)));
  channels.forEach((src, c) => {
    let o2 = 0;
    let cursor = 0;
    for (const [a, b] of remove) {
      out[c].set(src.subarray(cursor, a), o2);
      o2 += a - cursor;
      cursor = b;
    }
    out[c].set(src.subarray(cursor), o2);
  });
  return { channels: out, removedSeconds: removed / sampleRate, cuts: remove.length };
}

export interface AudioEffects {
  /** Velocidade como num toca-discos: muda duração e tom juntos. */
  speed: number;
  /** Andamento sem mudar o tom. */
  tempo: number;
  /** Tom em semitons, sem mudar a duração. */
  pitch: number;
  reverse: boolean;
  mono: boolean;
  removeSilence: boolean;
  silenceThresholdDb: number;
  minSilence: number;
}

export const DEFAULT_AUDIO_EFFECTS: AudioEffects = {
  speed: 1,
  tempo: 1,
  pitch: 0,
  reverse: false,
  mono: false,
  removeSilence: false,
  silenceThresholdDb: -45,
  minSilence: 0.5,
};

export function hasAudioEffects(fx: AudioEffects): boolean {
  return fx.speed !== 1 || fx.tempo !== 1 || fx.pitch !== 0 || fx.reverse || fx.mono || fx.removeSilence;
}

/** Aplica os efeitos na ordem: silêncio, inversão, andamento, tom, velocidade, mono. */
export function applyAudioEffects(channels: readonly Float32Array[], sampleRate: number, fx: AudioEffects): Float32Array[] {
  let out: Float32Array[] = channels.map((c) => c.slice());
  if (fx.removeSilence) out = removeSilence(out, sampleRate, { thresholdDb: fx.silenceThresholdDb, minSilence: fx.minSilence, padding: 0.1 }).channels;
  if (fx.reverse) out = reverseChannels(out);
  if (fx.tempo !== 1) out = timeStretch(out, sampleRate, fx.tempo);
  if (fx.pitch !== 0) out = pitchShift(out, sampleRate, fx.pitch);
  if (fx.speed !== 1) out = out.map((c) => resampleLinear(c, fx.speed));
  if (fx.mono && out.length > 1) out = [mixToMono(out)];
  return out;
}

export interface AudioClip {
  channels: readonly Float32Array[];
  sampleRate: number;
}

/**
 * Junta clipes em sequência, convertendo todos para a mesma taxa e número de canais
 * (mono vira estéreo repetindo o canal). Opcionalmente insere silêncio ou crossfade.
 */
export function concatClips(clips: readonly AudioClip[], o: { gap?: number; crossfade?: number; sampleRate?: number } = {}): { channels: Float32Array[]; sampleRate: number } {
  if (clips.length === 0) return { channels: [new Float32Array(0)], sampleRate: o.sampleRate ?? 44100 };
  const rate = o.sampleRate ?? Math.max(...clips.map((c) => c.sampleRate));
  const chCount = Math.max(...clips.map((c) => c.channels.length));
  const prepared = clips.map((clip) =>
    Array.from({ length: chCount }, (_, i) => resampleRate(clip.channels[Math.min(i, clip.channels.length - 1)], clip.sampleRate, rate)),
  );
  const cross = Math.max(0, Math.round((o.crossfade ?? 0) * rate));
  const gap = cross > 0 ? 0 : Math.max(0, Math.round((o.gap ?? 0) * rate));
  // Crossfade nunca maior que metade do clipe mais curto.
  const shortest = Math.min(...prepared.map((p) => p[0].length));
  const overlap = Math.min(cross, Math.floor(shortest / 2));
  let total = 0;
  prepared.forEach((p, idx) => {
    total += p[0].length;
    if (idx > 0) total += gap - overlap;
  });
  const out = Array.from({ length: chCount }, () => new Float32Array(Math.max(0, total)));
  let cursor = 0;
  prepared.forEach((p, idx) => {
    if (idx > 0) cursor += gap - overlap;
    const len = p[0].length;
    for (let c = 0; c < chCount; c++) {
      const src = p[c];
      const dst = out[c];
      for (let i = 0; i < len; i++) {
        let g = 1;
        if (overlap > 0 && idx > 0 && i < overlap) g = i / overlap;
        if (overlap > 0 && idx < prepared.length - 1 && i >= len - overlap) g *= (len - 1 - i) / overlap;
        dst[cursor + i] += src[i] * g;
      }
    }
    cursor += len;
  });
  return { channels: out, sampleRate: rate };
}
