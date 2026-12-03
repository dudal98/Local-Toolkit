/**
 * Lógica pura das ferramentas de Áudio & Vídeo (M3): WAV, picos, fades,
 * estatísticas de nível, espectrograma, timestamps e argumentos do FFmpeg.
 */
import * as gifencNs from 'gifenc';

// gifenc é CommonJS no loader SSR do Vite e ESM no bundle: resolve as duas formas.
type GifencApi = Pick<typeof gifencNs, 'GIFEncoder' | 'applyPalette' | 'quantize'>;
const gifenc: GifencApi =
  typeof gifencNs.GIFEncoder === 'function' ? gifencNs : (gifencNs as unknown as { default: GifencApi }).default;

// ============================================================================
// Tempo
// ============================================================================

/** 75.5 → "01:15.500"; com horas quando necessário. */
export function formatTimecode(seconds: number, withMs = true): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const totalMs = Math.round(safe * 1000);
  const h = Math.floor(totalMs / 3_600_000);
  const m = Math.floor((totalMs % 3_600_000) / 60_000);
  const s = Math.floor((totalMs % 60_000) / 1000);
  const ms = totalMs % 1000;
  const core = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  const withHours = h > 0 ? `${String(h).padStart(2, '0')}:${core}` : core;
  return withMs ? `${withHours}.${String(ms).padStart(3, '0')}` : withHours;
}

/** Aceita "90", "1:30", "01:02:03.5" → segundos; null se inválido. */
export function parseTimecode(input: string): number | null {
  const trimmed = input.trim().replace(',', '.');
  if (!trimmed) return null;
  const parts = trimmed.split(':');
  if (parts.length > 3 || parts.some((p) => !/^\d+(\.\d+)?$/.test(p))) return null;
  return parts.reduce((acc, p) => acc * 60 + Number(p), 0);
}

/** Garante 0 ≤ início < fim ≤ duração. */
export function clampRange(start: number, end: number, duration: number): { start: number; end: number; valid: boolean } {
  const s = Math.max(0, Math.min(start, duration));
  const e = Math.max(0, Math.min(end, duration));
  return { start: s, end: e, valid: e - s > 0.001 };
}

// ============================================================================
// WAV (RIFF/WAVE)
// ============================================================================

export interface WavInfo {
  audioFormat: number;
  formatName: string;
  channels: number;
  sampleRate: number;
  byteRate: number;
  blockAlign: number;
  bitsPerSample: number;
  dataOffset: number;
  dataSize: number;
  durationSeconds: number;
  chunks: string[];
}

const WAV_FORMATS: Record<number, string> = { 1: 'PCM', 3: 'IEEE float', 6: 'A-law', 7: 'µ-law', 0xfffe: 'Extensible' };

function fourCC(view: DataView, offset: number): string {
  return String.fromCharCode(view.getUint8(offset), view.getUint8(offset + 1), view.getUint8(offset + 2), view.getUint8(offset + 3));
}

/** Lê o cabeçalho de um WAV percorrendo os chunks (fmt, data, LIST…). Retorna null se não for WAV. */
export function parseWavHeader(bytes: Uint8Array): WavInfo | null {
  if (bytes.length < 12) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (fourCC(view, 0) !== 'RIFF' || fourCC(view, 8) !== 'WAVE') return null;
  let offset = 12;
  let fmt: Omit<WavInfo, 'dataOffset' | 'dataSize' | 'durationSeconds' | 'chunks' | 'formatName'> | null = null;
  let dataOffset = -1;
  let dataSize = 0;
  const chunks: string[] = [];
  while (offset + 8 <= bytes.length) {
    const id = fourCC(view, offset);
    const size = view.getUint32(offset + 4, true);
    chunks.push(id);
    if (id === 'fmt ' && offset + 24 <= bytes.length) {
      fmt = {
        audioFormat: view.getUint16(offset + 8, true),
        channels: view.getUint16(offset + 10, true),
        sampleRate: view.getUint32(offset + 12, true),
        byteRate: view.getUint32(offset + 16, true),
        blockAlign: view.getUint16(offset + 20, true),
        bitsPerSample: view.getUint16(offset + 22, true),
      };
    } else if (id === 'data') {
      dataOffset = offset + 8;
      dataSize = Math.min(size, bytes.length - dataOffset);
    }
    offset += 8 + size + (size % 2);
  }
  if (!fmt || dataOffset < 0) return null;
  return {
    ...fmt,
    formatName: WAV_FORMATS[fmt.audioFormat] ?? `Desconhecido (${fmt.audioFormat})`,
    dataOffset,
    dataSize,
    durationSeconds: fmt.byteRate > 0 ? dataSize / fmt.byteRate : 0,
    chunks,
  };
}

/** Codifica canais Float32 (-1..1) em WAV PCM 16 bits intercalado. */
export function encodeWavPcm16(channels: readonly Float32Array[], sampleRate: number): Uint8Array {
  const numChannels = Math.max(1, channels.length);
  const frames = channels[0]?.length ?? 0;
  const dataSize = frames * numChannels * 2;
  const out = new Uint8Array(44 + dataSize);
  const view = new DataView(out.buffer);
  const write = (o: number, s: string) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  write(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  write(8, 'WAVE');
  write(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  write(36, 'data');
  view.setUint32(40, dataSize, true);
  let o = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const v = Math.max(-1, Math.min(1, channels[c]?.[i] ?? 0));
      view.setInt16(o, v < 0 ? Math.round(v * 0x8000) : Math.round(v * 0x7fff), true);
      o += 2;
    }
  }
  return out;
}

// ============================================================================
// Edição de amostras: corte, ganho e fades
// ============================================================================

export interface AudioEditOptions {
  start: number;
  end: number;
  fadeIn: number;
  fadeOut: number;
  gainDb: number;
  normalize: boolean;
}

export function dbToGain(db: number): number {
  return 10 ** (db / 20);
}

export function gainToDb(gain: number): number {
  return gain > 0 ? 20 * Math.log10(gain) : -Infinity;
}

/** Recorta, aplica ganho/normalização e fades lineares. Retorna novos buffers. */
export function editChannels(channels: readonly Float32Array[], sampleRate: number, o: AudioEditOptions): Float32Array[] {
  const total = channels[0]?.length ?? 0;
  const s = Math.max(0, Math.min(total, Math.round(o.start * sampleRate)));
  const e = Math.max(s, Math.min(total, Math.round(o.end * sampleRate)));
  const out = channels.map((ch) => ch.slice(s, e));
  const len = e - s;
  let gain = dbToGain(o.gainDb);
  if (o.normalize) {
    let peak = 0;
    for (const ch of out) for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]));
    if (peak > 0) gain = dbToGain(-1) / peak; // normaliza para -1 dBFS
  }
  const fadeInN = Math.min(len, Math.round(Math.max(0, o.fadeIn) * sampleRate));
  const fadeOutN = Math.min(len, Math.round(Math.max(0, o.fadeOut) * sampleRate));
  for (const ch of out) {
    for (let i = 0; i < len; i++) {
      let f = gain;
      if (fadeInN > 0 && i < fadeInN) f *= i / fadeInN;
      if (fadeOutN > 0 && i >= len - fadeOutN) f *= (len - 1 - i) / fadeOutN;
      ch[i] = Math.max(-1, Math.min(1, ch[i] * f));
    }
  }
  return out;
}

// ============================================================================
// Visualização: picos e espectrograma
// ============================================================================

export interface PeakBucket {
  min: number;
  max: number;
}

/** Divide o sinal em N baldes com mínimo e máximo (para desenhar a forma de onda). */
export function computePeaks(samples: Float32Array, buckets: number): PeakBucket[] {
  const n = Math.max(1, Math.floor(buckets));
  const size = samples.length / n;
  const out: PeakBucket[] = [];
  for (let b = 0; b < n; b++) {
    const from = Math.floor(b * size);
    const to = Math.max(from + 1, Math.floor((b + 1) * size));
    let min = 0;
    let max = 0;
    for (let i = from; i < to && i < samples.length; i++) {
      const v = samples[i];
      if (v < min) min = v;
      if (v > max) max = v;
    }
    out.push({ min, max });
  }
  return out;
}

/** Mistura canais em mono (média). */
export function mixToMono(channels: readonly Float32Array[]): Float32Array {
  if (channels.length === 1) return channels[0];
  const len = channels[0]?.length ?? 0;
  const out = new Float32Array(len);
  for (const ch of channels) for (let i = 0; i < len; i++) out[i] += ch[i] / channels.length;
  return out;
}

/** FFT radix-2 in-place (re, im); tamanho deve ser potência de 2. */
export function fftInPlace(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ar = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
        const ai = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k + len / 2] = re[i + k] - ar;
        im[i + k + len / 2] = im[i + k] - ai;
        re[i + k] += ar;
        im[i + k] += ai;
        const nr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = nr;
      }
    }
  }
}

/** Espectrograma: colunas de magnitudes em dB (janela de Hann). */
export function computeSpectrogram(samples: Float32Array, fftSize = 1024, columns = 400): Float32Array[] {
  const size = 2 ** Math.round(Math.log2(Math.max(64, fftSize)));
  const hop = Math.max(1, Math.floor((samples.length - size) / Math.max(1, columns - 1)));
  const window = new Float32Array(size).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (size - 1)));
  const out: Float32Array[] = [];
  for (let c = 0; c < columns; c++) {
    const start = c * hop;
    if (start + size > samples.length && c > 0) break;
    const re = new Float32Array(size);
    const im = new Float32Array(size);
    for (let i = 0; i < size; i++) re[i] = (samples[start + i] ?? 0) * window[i];
    fftInPlace(re, im);
    const mags = new Float32Array(size / 2);
    for (let k = 0; k < size / 2; k++) {
      const mag = Math.hypot(re[k], im[k]) / (size / 2);
      mags[k] = 20 * Math.log10(mag + 1e-10);
    }
    out.push(mags);
  }
  return out;
}

// ============================================================================
// Estatísticas de nível
// ============================================================================

export interface AudioStats {
  peakDbfs: number;
  rmsDbfs: number;
  crestDb: number;
  clippedSamples: number;
  dcOffset: number;
  silencePercent: number;
}

export function computeAudioStats(channels: readonly Float32Array[], silenceThresholdDb = -60): AudioStats {
  let peak = 0;
  let sumSq = 0;
  let sum = 0;
  let clipped = 0;
  let silent = 0;
  let count = 0;
  const silenceLevel = dbToGain(silenceThresholdDb);
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i++) {
      const v = ch[i];
      const a = Math.abs(v);
      if (a > peak) peak = a;
      if (a >= 0.999) clipped++;
      if (a < silenceLevel) silent++;
      sumSq += v * v;
      sum += v;
      count++;
    }
  }
  const rms = count ? Math.sqrt(sumSq / count) : 0;
  const peakDbfs = gainToDb(peak);
  const rmsDbfs = gainToDb(rms);
  return {
    peakDbfs,
    rmsDbfs,
    crestDb: Number.isFinite(peakDbfs) && Number.isFinite(rmsDbfs) ? peakDbfs - rmsDbfs : 0,
    clippedSamples: clipped,
    dcOffset: count ? sum / count : 0,
    silencePercent: count ? (silent / count) * 100 : 0,
  };
}

// ============================================================================
// Quadros de vídeo
// ============================================================================

/** Instantes (s) para extrair N quadros igualmente espaçados, evitando o último quadro exato. */
export function evenlySpacedTimes(duration: number, count: number): number[] {
  const n = Math.max(1, Math.floor(count));
  if (!(duration > 0)) return [];
  return Array.from({ length: n }, (_, i) => Math.min(duration - 0.05, ((i + 0.5) * duration) / n)).map((t) =>
    Math.max(0, Math.round(t * 1000) / 1000),
  );
}

/** Instantes a cada `interval` segundos dentro de [start, end], limitado a `max`. */
export function intervalTimes(start: number, end: number, interval: number, max = 300): number[] {
  if (!(interval > 0) || end <= start) return [];
  const out: number[] = [];
  for (let t = start; t < end && out.length < max; t += interval) out.push(Math.round(t * 1000) / 1000);
  return out;
}

// ============================================================================
// GIF (gifenc)
// ============================================================================

export interface GifFrameInput {
  rgba: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
  delayMs: number;
}

/** Codifica quadros RGBA em GIF animado (loop infinito por padrão). */
export function encodeGif(frames: readonly GifFrameInput[], maxColors = 256, repeat = 0): Uint8Array {
  if (frames.length === 0) throw new Error('Adicione ao menos um quadro.');
  const gif = gifenc.GIFEncoder();
  frames.forEach((f, i) => {
    const palette = gifenc.quantize(f.rgba, maxColors);
    const index = gifenc.applyPalette(f.rgba, palette);
    gif.writeFrame(index, f.width, f.height, { palette, delay: Math.max(20, Math.round(f.delayMs)), repeat: i === 0 ? repeat : undefined });
  });
  gif.finish();
  return gif.bytes();
}

/** Ajusta as dimensões do GIF para uma largura máxima mantendo a proporção (pares). */
export function fitGifSize(width: number, height: number, maxWidth: number): { width: number; height: number } {
  if (width <= 0 || height <= 0) return { width: 0, height: 0 };
  const scale = Math.min(1, maxWidth / width);
  return { width: Math.max(2, Math.round((width * scale) / 2) * 2), height: Math.max(2, Math.round((height * scale) / 2) * 2) };
}

// ============================================================================
// FFmpeg: argumentos
// ============================================================================

export type MediaTargetFormat = 'mp3' | 'wav' | 'ogg' | 'm4a' | 'flac' | 'mp4' | 'webm' | 'gif';

export const MEDIA_TARGETS: ReadonlyArray<{ id: MediaTargetFormat; label: string; kind: 'audio' | 'video'; mime: string }> = [
  { id: 'mp3', label: 'MP3', kind: 'audio', mime: 'audio/mpeg' },
  { id: 'wav', label: 'WAV', kind: 'audio', mime: 'audio/wav' },
  { id: 'ogg', label: 'OGG (Vorbis)', kind: 'audio', mime: 'audio/ogg' },
  { id: 'm4a', label: 'M4A (AAC)', kind: 'audio', mime: 'audio/mp4' },
  { id: 'flac', label: 'FLAC', kind: 'audio', mime: 'audio/flac' },
  { id: 'mp4', label: 'MP4 (H.264)', kind: 'video', mime: 'video/mp4' },
  { id: 'webm', label: 'WebM (VP8)', kind: 'video', mime: 'video/webm' },
  { id: 'gif', label: 'GIF', kind: 'video', mime: 'image/gif' },
];

export interface ConvertOptions {
  target: MediaTargetFormat;
  audioBitrateKbps?: number;
  sampleRate?: number;
  mono?: boolean;
  videoCrf?: number;
  maxWidth?: number;
  fps?: number;
}

export function buildConvertArgs(input: string, output: string, o: ConvertOptions): string[] {
  const args = ['-i', input];
  const audioOnly = ['mp3', 'wav', 'ogg', 'm4a', 'flac'].includes(o.target);
  if (audioOnly) args.push('-vn');
  switch (o.target) {
    case 'mp3':
      args.push('-c:a', 'libmp3lame', '-b:a', `${o.audioBitrateKbps ?? 192}k`);
      break;
    case 'ogg':
      args.push('-c:a', 'libvorbis', '-b:a', `${o.audioBitrateKbps ?? 160}k`);
      break;
    case 'm4a':
      args.push('-c:a', 'aac', '-b:a', `${o.audioBitrateKbps ?? 192}k`);
      break;
    case 'flac':
      args.push('-c:a', 'flac');
      break;
    case 'wav':
      args.push('-c:a', 'pcm_s16le');
      break;
    case 'mp4':
      args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(o.videoCrf ?? 23), '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart');
      break;
    case 'webm':
      args.push('-c:v', 'libvpx', '-crf', String(o.videoCrf ?? 10), '-b:v', '1M', '-c:a', 'libvorbis');
      break;
    case 'gif':
      args.push('-an');
      break;
  }
  if (audioOnly) {
    if (o.sampleRate) args.push('-ar', String(o.sampleRate));
    if (o.mono) args.push('-ac', '1');
  } else {
    const filters: string[] = [];
    if (o.fps) filters.push(`fps=${o.fps}`);
    if (o.maxWidth) filters.push(`scale='min(${o.maxWidth},iw)':-2`);
    if (o.target === 'gif') {
      filters.push('split[a][b];[a]palettegen[p];[b][p]paletteuse');
    }
    if (filters.length) args.push('-vf', filters.join(','));
  }
  args.push('-y', output);
  return args;
}

/** atempo aceita 0.5–2.0 por estágio; encadeia estágios para outras velocidades. */
export function buildAtempoChain(speed: number): string[] {
  const chain: string[] = [];
  let s = Math.max(0.25, Math.min(4, speed));
  while (s > 2) {
    chain.push('atempo=2.0');
    s /= 2;
  }
  while (s < 0.5) {
    chain.push('atempo=0.5');
    s /= 0.5;
  }
  chain.push(`atempo=${Math.round(s * 1000) / 1000}`);
  return chain;
}

export interface VideoTrimOptions {
  start: number;
  end: number;
  rotate: 0 | 90 | 180 | 270;
  speed: number;
  mute: boolean;
  /** Copia streams sem reencodar (rápido, corte no keyframe mais próximo). */
  fastCopy: boolean;
  /** Recorte da imagem, em pixels do vídeo original. */
  crop?: CropRect | null;
  /** Altura final (a largura acompanha a proporção). Nunca amplia. */
  height?: number | null;
  /** Qualidade H.264: 18 (alta) a 35 (arquivo pequeno). Padrão 23. */
  crf?: number;
  /** Bitrate do áudio em kbps. Padrão 128. */
  audioKbps?: number;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const even = (v: number) => Math.max(2, Math.floor(v / 2) * 2);

/**
 * Maior retângulo com a proporção pedida que cabe no vídeo, centralizado.
 * Dimensões pares, como o H.264 exige.
 */
export function computeCropRect(srcWidth: number, srcHeight: number, aspectW: number, aspectH: number): CropRect {
  if (!(srcWidth > 0 && srcHeight > 0 && aspectW > 0 && aspectH > 0)) return { x: 0, y: 0, width: even(srcWidth || 2), height: even(srcHeight || 2) };
  const target = aspectW / aspectH;
  let width = srcWidth;
  let height = srcWidth / target;
  if (height > srcHeight) {
    height = srcHeight;
    width = srcHeight * target;
  }
  width = even(Math.min(width, srcWidth));
  height = even(Math.min(height, srcHeight));
  return { x: Math.floor((srcWidth - width) / 4) * 2, y: Math.floor((srcHeight - height) / 4) * 2, width, height };
}

/** Tamanho final depois de recortar e reduzir (para mostrar antes de processar). */
export function videoOutputSize(srcWidth: number, srcHeight: number, crop: CropRect | null | undefined, height: number | null | undefined): { width: number; height: number } {
  const w = crop ? crop.width : srcWidth;
  const h = crop ? crop.height : srcHeight;
  if (!height || height >= h || h <= 0) return { width: even(w), height: even(h) };
  return { width: even((w * height) / h), height: even(height) };
}

export function buildVideoTrimArgs(input: string, output: string, o: VideoTrimOptions): string[] {
  const args = ['-ss', o.start.toFixed(3), '-to', o.end.toFixed(3), '-i', input];
  const reencode = !o.fastCopy || o.rotate !== 0 || o.speed !== 1 || !!o.crop || !!o.height || o.crf !== undefined;
  if (!reencode) {
    args.push('-c', 'copy');
    if (o.mute) args.push('-an');
    args.push('-avoid_negative_ts', 'make_zero', '-y', output);
    return args;
  }
  // -ss/-to antes de -i são tempos da entrada: corte preciso ao reencodar.
  const vf: string[] = [];
  if (o.crop) vf.push(`crop=${even(o.crop.width)}:${even(o.crop.height)}:${Math.max(0, Math.round(o.crop.x))}:${Math.max(0, Math.round(o.crop.y))}`);
  if (o.height) vf.push(`scale=-2:'min(${even(o.height)},ih)'`);
  if (o.rotate === 90) vf.push('transpose=1');
  if (o.rotate === 180) vf.push('transpose=1,transpose=1');
  if (o.rotate === 270) vf.push('transpose=2');
  if (o.speed !== 1) vf.push(`setpts=${Math.round((1 / o.speed) * 10000) / 10000}*PTS`);
  if (vf.length) args.push('-vf', vf.join(','));
  if (o.mute) args.push('-an');
  else if (o.speed !== 1) args.push('-af', buildAtempoChain(o.speed).join(','));
  const crf = Math.max(0, Math.min(51, Math.round(o.crf ?? 23)));
  args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', String(crf), '-pix_fmt', 'yuv420p');
  if (!o.mute) args.push('-c:a', 'aac', '-b:a', `${o.audioKbps ?? 128}k`);
  args.push('-movflags', '+faststart', '-y', output);
  return args;
}

/** Extensão segura (para o FS virtual do FFmpeg) a partir do nome do arquivo. */
export function safeMediaExtension(filename: string, fallback = 'bin'): string {
  const m = /\.([a-z0-9]{1,5})$/i.exec(filename);
  return m ? m[1].toLowerCase() : fallback;
}
