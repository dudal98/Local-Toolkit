/**
 * Detecção de segmentos sonoros separados por silêncio e codificação PCM WAV
 * em TypeScript puro (sem FFmpeg).
 */

export interface AudioSegment {
  startSample: number;
  endSample: number;
  startSec: number;
  endSec: number;
}

export interface SilenceSplitOptions {
  /** Limiar de amplitude em dBFS (ex.: -40 dB). */
  thresholdDb: number;
  /** Duração mínima do silêncio para cortar (ms). */
  minSilenceMs: number;
  /** Duração mínima de um trecho válido (ms). */
  minSegmentMs: number;
  /** Margem mantida antes/depois de cada trecho (ms). */
  paddingMs: number;
}

export function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

/** Encontra intervalos com som a partir de amostras mono normalizadas [-1..1]. */
export function detectAudioSegments(
  samples: Float32Array,
  sampleRate: number,
  opts: SilenceSplitOptions,
): AudioSegment[] {
  if (samples.length === 0 || sampleRate <= 0) return [];
  const winSize = Math.max(1, Math.round((sampleRate * 20) / 1000)); // janelas de 20 ms
  const threshold = dbToLinear(opts.thresholdDb);
  const minSilenceWindows = Math.max(1, Math.round(opts.minSilenceMs / 20));
  const minSegSamples = Math.max(1, Math.round((sampleRate * opts.minSegmentMs) / 1000));
  const padSamples = Math.max(0, Math.round((sampleRate * opts.paddingMs) / 1000));

  const winCount = Math.ceil(samples.length / winSize);
  const active = new Uint8Array(winCount);

  for (let w = 0; w < winCount; w++) {
    const start = w * winSize;
    const end = Math.min(samples.length, start + winSize);
    let sumSq = 0;
    for (let i = start; i < end; i++) sumSq += samples[i] * samples[i];
    const rms = Math.sqrt(sumSq / (end - start));
    if (rms >= threshold) active[w] = 1;
  }

  // Preenche pequenos silêncios menores que minSilenceWindows.
  let silenceRun = 0;
  for (let w = 0; w < winCount; w++) {
    if (active[w] === 0) {
      silenceRun++;
    } else {
      if (silenceRun > 0 && silenceRun < minSilenceWindows && w - silenceRun > 0) {
        for (let k = w - silenceRun; k < w; k++) active[k] = 1;
      }
      silenceRun = 0;
    }
  }

  const segments: AudioSegment[] = [];
  let inSeg = false;
  let segStart = 0;

  for (let w = 0; w < winCount; w++) {
    if (active[w] === 1 && !inSeg) {
      inSeg = true;
      segStart = w * winSize;
    } else if (active[w] === 0 && inSeg) {
      inSeg = false;
      const segEnd = Math.min(samples.length, w * winSize);
      if (segEnd - segStart >= minSegSamples) {
        const s = Math.max(0, segStart - padSamples);
        const e = Math.min(samples.length, segEnd + padSamples);
        segments.push({ startSample: s, endSample: e, startSec: s / sampleRate, endSec: e / sampleRate });
      }
    }
  }

  if (inSeg) {
    const segEnd = samples.length;
    if (segEnd - segStart >= minSegSamples) {
      const s = Math.max(0, segStart - padSamples);
      segments.push({ startSample: s, endSample: segEnd, startSec: s / sampleRate, endSec: segEnd / sampleRate });
    }
  }

  return segments;
}

/** Codifica canais Float32 em um arquivo WAV PCM 16-bit. */
export function encodeWavSegment(channels: readonly Float32Array[], sampleRate: number, start: number, end: number): Uint8Array {
  const numChannels = channels.length;
  const frameCount = Math.max(0, end - start);
  const dataBytes = frameCount * numChannels * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataBytes, true);

  let off = 44;
  for (let i = 0; i < frameCount; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][start + i] ?? 0));
      view.setInt16(off, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      off += 2;
    }
  }

  return new Uint8Array(buffer);
}
