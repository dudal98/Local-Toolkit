/**
 * Transcrição de áudio e vídeo com Whisper rodando no navegador.
 * O áudio é cortado em janelas de até 30 s (o tamanho que o Whisper enxerga de uma vez),
 * sempre no trecho mais silencioso perto do fim, para não cortar palavras ao meio.
 */
import { loadTransformers, progressTracker, type DownloadProgress } from './local-ai';
import { bytesToBlob, decodeAudioFile, runFfmpegJob } from './media-browser';

export const SAMPLE_RATE = 16000;

export const WHISPER_MODELS = [
  { id: 'onnx-community/whisper-tiny', label: 'Rápido (40 MB)', short: 'tiny' },
  { id: 'onnx-community/whisper-base', label: 'Mais preciso (77 MB)', short: 'base' },
] as const;
export type WhisperModelId = (typeof WHISPER_MODELS)[number]['id'];

export const LANGUAGES: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'portuguese', label: 'Português' },
  { id: 'english', label: 'Inglês' },
  { id: 'spanish', label: 'Espanhol' },
  { id: 'french', label: 'Francês' },
  { id: 'italian', label: 'Italiano' },
  { id: 'german', label: 'Alemão' },
  { id: 'japanese', label: 'Japonês' },
  { id: 'auto', label: 'Detectar' },
];

export interface Segment {
  start: number;
  end: number;
  text: string;
}

export interface AudioWindow {
  start: number;
  end: number;
}

/** Índice (em amostras) do trecho mais silencioso entre `from` e `to`, em blocos de `frame`. */
export function quietestPoint(samples: Float32Array, from: number, to: number, frame = 1600): number {
  let best = to;
  let bestEnergy = Infinity;
  for (let i = Math.max(0, from); i + frame <= Math.min(samples.length, to); i += frame / 2) {
    let e = 0;
    for (let k = i; k < i + frame; k++) e += samples[k] * samples[k];
    if (e < bestEnergy) {
      bestEnergy = e;
      best = i + frame / 2;
    }
  }
  return Math.round(best);
}

/** Janelas de no máximo `maxSec`, cortadas no ponto mais quieto dos últimos `searchSec`. */
export function planWindows(samples: Float32Array, rate = SAMPLE_RATE, maxSec = 29, searchSec = 6): AudioWindow[] {
  const max = Math.floor(maxSec * rate);
  const windows: AudioWindow[] = [];
  let start = 0;
  while (start < samples.length) {
    if (samples.length - start <= max) {
      windows.push({ start, end: samples.length });
      break;
    }
    const end = quietestPoint(samples, start + max - Math.floor(searchSec * rate), start + max);
    windows.push({ start, end });
    start = end;
  }
  return windows;
}

/** Junta os pedaços devolvidos pelo Whisper (tempos relativos à janela) em segmentos absolutos. */
export function offsetChunks(chunks: ReadonlyArray<{ timestamp: [number, number | null]; text: string }>, offsetSec: number, windowEndSec: number): Segment[] {
  return chunks
    .map((c) => ({
      start: offsetSec + (c.timestamp[0] ?? 0),
      end: Math.min(windowEndSec, c.timestamp[1] == null ? windowEndSec : offsetSec + c.timestamp[1]),
      text: c.text.trim(),
    }))
    .filter((s) => s.text && !/^\[.*\]$|^\(.*\)$/.test(s.text))
    .map((s) => ({ ...s, end: Math.max(s.end, s.start + 0.2) }));
}

/** Remove repetições em loop (alucinação comum do Whisper em silêncio/música). */
export function dropRepeats(segments: readonly Segment[], maxRepeats = 2): Segment[] {
  const out: Segment[] = [];
  let run = 0;
  for (const s of segments) {
    const prev = out[out.length - 1];
    if (prev && prev.text.toLowerCase() === s.text.toLowerCase()) {
      run++;
      if (run >= maxRepeats) continue;
    } else run = 0;
    out.push(s);
  }
  return out;
}

function stamp(seconds: number, sep: ',' | '.'): string {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}${sep}${pad(ms % 1000, 3)}`;
}

export function toSrt(segments: readonly Segment[]): string {
  return segments.map((s, i) => `${i + 1}\n${stamp(s.start, ',')} --> ${stamp(s.end, ',')}\n${s.text}\n`).join('\n');
}

export function toVtt(segments: readonly Segment[]): string {
  return `WEBVTT\n\n${segments.map((s) => `${stamp(s.start, '.')} --> ${stamp(s.end, '.')}\n${s.text}\n`).join('\n')}`;
}

/** Texto corrido, com parágrafo novo depois de pausas longas. */
export function toPlainText(segments: readonly Segment[], pauseSec = 2): string {
  let out = '';
  segments.forEach((s, i) => {
    if (i === 0) out = s.text;
    else out += s.start - segments[i - 1].end >= pauseSec ? `\n\n${s.text}` : ` ${s.text}`;
  });
  return out.trim();
}

export function toTimestampedText(segments: readonly Segment[]): string {
  return segments.map((s) => `[${stamp(s.start, '.').slice(0, 8)}] ${s.text}`).join('\n');
}

/** Junta os canais e converte para 16 kHz (o que o Whisper espera). */
export async function to16kMono(channels: readonly Float32Array[], sampleRate: number): Promise<Float32Array> {
  const length = channels[0]?.length ?? 0;
  const mono = new Float32Array(length);
  for (const ch of channels) for (let i = 0; i < length; i++) mono[i] += ch[i] / channels.length;
  if (sampleRate === SAMPLE_RATE) return mono;
  const outLength = Math.ceil((length * SAMPLE_RATE) / sampleRate);
  const ctx = new OfflineAudioContext(1, outLength, SAMPLE_RATE);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  buffer.copyToChannel(mono, 0);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(ctx.destination);
  src.start();
  return (await ctx.startRendering()).getChannelData(0).slice();
}

type Asr = (audio: Float32Array, options: Record<string, unknown>) => Promise<{ text: string; chunks?: Array<{ timestamp: [number, number | null]; text: string }> }>;
const loaded = new Map<string, Promise<Asr>>();

export function loadWhisper(model: WhisperModelId, onProgress?: (p: DownloadProgress) => void): Promise<Asr> {
  let p = loaded.get(model);
  if (!p) {
    p = loadTransformers()
      .then(
        (t) =>
          t.pipeline('automatic-speech-recognition', model, {
            dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' },
            device: 'wasm',
            progress_callback: onProgress ? progressTracker(onProgress) : undefined,
          } as never) as unknown as Promise<Asr>,
      )
      .catch((e) => {
        loaded.delete(model);
        throw e;
      });
    loaded.set(model, p);
  }
  return p;
}

export interface TranscribeOptions {
  model: WhisperModelId;
  language: string;
  translate: boolean;
  onDownload?: (p: DownloadProgress) => void;
  /** Chamado a cada janela pronta, com tudo que já foi transcrito. */
  onPartial?: (segments: Segment[], done: number, total: number) => void;
  signal?: AbortSignal;
}

export async function transcribe(samples: Float32Array, o: TranscribeOptions): Promise<Segment[]> {
  const asr = await loadWhisper(o.model, o.onDownload);
  const windows = planWindows(samples);
  let segments: Segment[] = [];
  o.onPartial?.(segments, 0, windows.length);
  for (let i = 0; i < windows.length; i++) {
    if (o.signal?.aborted) break;
    const w = windows[i];
    const out = await asr(samples.subarray(w.start, w.end), {
      return_timestamps: true,
      task: o.translate ? 'translate' : 'transcribe',
      ...(o.language === 'auto' ? {} : { language: o.language }),
    });
    const startSec = w.start / SAMPLE_RATE;
    const endSec = w.end / SAMPLE_RATE;
    const chunks = out.chunks?.length ? out.chunks : out.text.trim() ? [{ timestamp: [0, endSec - startSec] as [number, number], text: out.text }] : [];
    segments = dropRepeats([...segments, ...offsetChunks(chunks, startSec, endSec)]);
    o.onPartial?.(segments, i + 1, windows.length);
  }
  return segments;
}

/** Lê a fala de um áudio ou vídeo em 16 kHz mono. Se o navegador não decodificar (MKV, AVI…), extrai com FFmpeg. */
export async function readSpeechSamples(file: File, onStatus: (s: string) => void): Promise<Float32Array> {
  try {
    const a = await decodeAudioFile(file);
    return await to16kMono(a.channels, a.sampleRate);
  } catch {
    onStatus('Extraindo o áudio com FFmpeg…');
    const wav = await runFfmpegJob(file, file.name, 'wav', (i, o) => ['-i', i, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', '-y', o]);
    const a = await decodeAudioFile(bytesToBlob(wav, 'audio/wav'));
    return to16kMono(a.channels, a.sampleRate);
  }
}
