import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import JSZip from 'jszip';
import { makeJpegWithExif, makePng, makeWebp } from './fixtures';

// ── Shared Byte Helpers ──────────────────────────────────────────────────────

export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buf = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buf).set(bytes);
  return buf;
}

export function concatBytes(parts: ReadonlyArray<Uint8Array>): Uint8Array {
  const total = parts.reduce((acc, p) => acc + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

// ── ICO (ICONDIR) Builder & Parser ───────────────────────────────────────────

export interface IcoInputImage {
  width: number;
  height: number;
  pngBytes?: Uint8Array;
}

export interface ParsedIcoEntry {
  width: number;
  height: number;
  colorCount: number;
  planes: number;
  bitCount: number;
  bytesInRes: number;
  imageOffset: number;
  isPngPayload: boolean;
}

export interface ParsedIcoInfo {
  reserved: number;
  type: number;
  count: number;
  entries: ParsedIcoEntry[];
}

export function makeIco(images: ReadonlyArray<IcoInputImage>): Uint8Array {
  if (images.length === 0) {
    throw new Error('ICO requires at least one image');
  }
  const payloads = images.map((img) => {
    if (img.width < 1 || img.width > 256 || img.height < 1 || img.height > 256) {
      throw new Error(`Invalid ICO dimensions: ${img.width}x${img.height}`);
    }
    return {
      width: img.width,
      height: img.height,
      bytes: img.pngBytes ?? makePng(img.width, img.height),
    };
  });

  const headerSize = 6;
  const dirSize = payloads.length * 16;
  let dataOffset = headerSize + dirSize;

  const header = new Uint8Array(headerSize);
  const hv = new DataView(header.buffer);
  hv.setUint16(0, 0, true); // reserved = 0
  hv.setUint16(2, 1, true); // type = 1 (ICON)
  hv.setUint16(4, payloads.length, true);

  const dir = new Uint8Array(dirSize);
  const dv = new DataView(dir.buffer);

  payloads.forEach((p, idx) => {
    const base = idx * 16;
    dir[base] = p.width === 256 ? 0 : p.width;
    dir[base + 1] = p.height === 256 ? 0 : p.height;
    dir[base + 2] = 0; // colorCount
    dir[base + 3] = 0; // reserved
    dv.setUint16(base + 4, 1, true); // planes
    dv.setUint16(base + 6, 32, true); // bitCount
    dv.setUint32(base + 8, p.bytes.length, true);
    dv.setUint32(base + 12, dataOffset, true);
    dataOffset += p.bytes.length;
  });

  return concatBytes([header, dir, ...payloads.map((p) => p.bytes)]);
}

export function parseIco(bytes: Uint8Array): ParsedIcoInfo {
  if (bytes.length < 6) {
    throw new Error('Truncated ICO header');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const reserved = view.getUint16(0, true);
  const type = view.getUint16(2, true);
  const count = view.getUint16(4, true);

  if (reserved !== 0 || type !== 1 || count < 1) {
    throw new Error(`Invalid ICO ICONDIR header: reserved=${reserved}, type=${type}, count=${count}`);
  }
  if (bytes.length < 6 + count * 16) {
    throw new Error('Truncated ICO directory entries');
  }

  const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const entries: ParsedIcoEntry[] = [];
  for (let i = 0; i < count; i++) {
    const base = 6 + i * 16;
    const rawW = bytes[base];
    const rawH = bytes[base + 1];
    const width = rawW === 0 ? 256 : rawW;
    const height = rawH === 0 ? 256 : rawH;
    const colorCount = bytes[base + 2];
    const planes = view.getUint16(base + 4, true);
    const bitCount = view.getUint16(base + 6, true);
    const bytesInRes = view.getUint32(base + 8, true);
    const imageOffset = view.getUint32(base + 12, true);

    const minDataOffset = 6 + count * 16;
    if (imageOffset < minDataOffset || imageOffset + bytesInRes > bytes.length || bytesInRes === 0) {
      throw new Error(`Corrupt ICO entry ${i}: offset/size out of bounds`);
    }
    const payload = bytes.subarray(imageOffset, imageOffset + bytesInRes);
    const isPngPayload = payload.length >= 8 && pngSig.every((b, idx) => payload[idx] === b);

    entries.push({
      width,
      height,
      colorCount,
      planes,
      bitCount,
      bytesInRes,
      imageOffset,
      isPngPayload,
    });
  }

  return { reserved, type, count, entries };
}

// ── WAV (RIFF/WAVE PCM) Builder, Parser, Trimmer & Waveform ──────────────────

export interface WavBuildOptions {
  sampleRate?: number;
  channels?: number;
  bitsPerSample?: 8 | 16;
  durationSec?: number;
  frequencyHz?: number;
  amplitude?: number;
}

export interface ParsedWavInfo {
  audioFormat: number;
  channels: number;
  sampleRate: number;
  byteRate: number;
  blockAlign: number;
  bitsPerSample: number;
  dataOffset: number;
  dataSize: number;
  frameCount: number;
  durationSeconds: number;
}

export function makeWavPcm(options: WavBuildOptions = {}): Uint8Array {
  const sampleRate = options.sampleRate ?? 16000;
  const channels = options.channels ?? 1;
  const bitsPerSample = options.bitsPerSample ?? 16;
  const durationSec = options.durationSec ?? 1.0;
  const frequencyHz = options.frequencyHz ?? 440;
  const amplitude = options.amplitude ?? 0.5;

  if (sampleRate <= 0 || channels < 1 || durationSec <= 0) {
    throw new Error('Invalid WAV parameters');
  }

  const frameCount = Math.max(1, Math.round(sampleRate * durationSec));
  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = channels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = frameCount * blockAlign;

  const out = new Uint8Array(44 + dataSize);
  const view = new DataView(out.buffer);
  const enc = new TextEncoder();

  out.set(enc.encode('RIFF'), 0);
  view.setUint32(4, 36 + dataSize, true);
  out.set(enc.encode('WAVE'), 8);
  out.set(enc.encode('fmt '), 12);
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // PCM format = 1
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  out.set(enc.encode('data'), 36);
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < frameCount; i++) {
    const sampleFloat =
      amplitude === 0 ? 0 : amplitude * Math.sin((2 * Math.PI * frequencyHz * i) / sampleRate);
    for (let ch = 0; ch < channels; ch++) {
      const offset = 44 + (i * channels + ch) * bytesPerSample;
      if (bitsPerSample === 16) {
        const clamped = Math.max(-1, Math.min(1, sampleFloat));
        view.setInt16(offset, Math.round(clamped * 32767), true);
      } else {
        const clamped = Math.max(-1, Math.min(1, sampleFloat));
        out[offset] = Math.round((clamped * 0.5 + 0.5) * 255);
      }
    }
  }

  return out;
}

export function parseWavHeader(bytes: Uint8Array): ParsedWavInfo {
  if (bytes.length < 44) {
    throw new Error('Truncated WAV buffer');
  }
  const dec = new TextDecoder();
  if (dec.decode(bytes.subarray(0, 4)) !== 'RIFF' || dec.decode(bytes.subarray(8, 12)) !== 'WAVE') {
    throw new Error('Invalid RIFF/WAVE signature');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 12;
  let audioFormat = 0;
  let channels = 0;
  let sampleRate = 0;
  let byteRate = 0;
  let blockAlign = 0;
  let bitsPerSample = 0;
  let foundFmt = false;
  let dataOffset = -1;
  let dataSize = 0;

  while (offset + 8 <= bytes.length) {
    const chunkId = dec.decode(bytes.subarray(offset, offset + 4));
    const chunkSize = view.getUint32(offset + 4, true);
    const bodyStart = offset + 8;
    const bodyEnd = bodyStart + chunkSize;
    if (bodyEnd > bytes.length) {
      throw new Error(`Truncated WAV chunk "${chunkId}"`);
    }

    if (chunkId === 'fmt ' && chunkSize >= 16) {
      audioFormat = view.getUint16(bodyStart, true);
      channels = view.getUint16(bodyStart + 2, true);
      sampleRate = view.getUint32(bodyStart + 4, true);
      byteRate = view.getUint32(bodyStart + 8, true);
      blockAlign = view.getUint16(bodyStart + 12, true);
      bitsPerSample = view.getUint16(bodyStart + 14, true);
      foundFmt = true;
    } else if (chunkId === 'data') {
      dataOffset = bodyStart;
      dataSize = chunkSize;
      break;
    }

    offset = bodyEnd + (chunkSize % 2);
  }

  if (!foundFmt || dataOffset < 0 || channels < 1 || sampleRate <= 0 || blockAlign <= 0) {
    throw new Error('Missing or invalid fmt/data chunk in WAV');
  }

  const frameCount = Math.floor(dataSize / blockAlign);
  const durationSeconds = frameCount / sampleRate;

  return {
    audioFormat,
    channels,
    sampleRate,
    byteRate,
    blockAlign,
    bitsPerSample,
    dataOffset,
    dataSize,
    frameCount,
    durationSeconds,
  };
}

export function sliceWavPcm(
  bytes: Uint8Array,
  startSec: number,
  endSec: number,
  fadeInSec = 0,
  fadeOutSec = 0,
): Uint8Array {
  const info = parseWavHeader(bytes);
  if (info.bitsPerSample !== 16) {
    throw new Error('sliceWavPcm supports 16-bit PCM WAV');
  }
  if (!Number.isFinite(startSec) || !Number.isFinite(endSec) || startSec < 0 || endSec <= startSec) {
    throw new Error(`Invalid WAV trim range [${startSec}, ${endSec}]`);
  }
  if (endSec > info.durationSeconds + 1e-6) {
    throw new Error(`Trim end ${endSec}s exceeds duration ${info.durationSeconds}s`);
  }
  if (fadeInSec < 0 || fadeOutSec < 0) {
    throw new Error('Fade durations must be >= 0');
  }

  const startFrame = Math.floor(startSec * info.sampleRate);
  const endFrame = Math.min(info.frameCount, Math.round(endSec * info.sampleRate));
  const newFrameCount = endFrame - startFrame;
  if (newFrameCount <= 0) {
    throw new Error('Empty WAV trim slice');
  }

  const dataSize = newFrameCount * info.blockAlign;
  const out = new Uint8Array(44 + dataSize);
  const inView = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const outView = new DataView(out.buffer);
  const enc = new TextEncoder();

  out.set(enc.encode('RIFF'), 0);
  outView.setUint32(4, 36 + dataSize, true);
  out.set(enc.encode('WAVE'), 8);
  out.set(enc.encode('fmt '), 12);
  outView.setUint32(16, 16, true);
  outView.setUint16(20, info.audioFormat, true);
  outView.setUint16(22, info.channels, true);
  outView.setUint32(24, info.sampleRate, true);
  outView.setUint32(28, info.byteRate, true);
  outView.setUint16(32, info.blockAlign, true);
  outView.setUint16(34, info.bitsPerSample, true);
  out.set(enc.encode('data'), 36);
  outView.setUint32(40, dataSize, true);

  const fadeInFrames = Math.round(fadeInSec * info.sampleRate);
  const fadeOutFrames = Math.round(fadeOutSec * info.sampleRate);

  for (let i = 0; i < newFrameCount; i++) {
    let gain = 1;
    if (fadeInFrames > 0 && i < fadeInFrames) {
      gain = Math.min(gain, i / fadeInFrames);
    }
    if (fadeOutFrames > 0 && i >= newFrameCount - fadeOutFrames) {
      gain = Math.min(gain, (newFrameCount - 1 - i) / Math.max(1, fadeOutFrames));
    }
    for (let ch = 0; ch < info.channels; ch++) {
      const srcOffset = info.dataOffset + ((startFrame + i) * info.channels + ch) * 2;
      const dstOffset = 44 + (i * info.channels + ch) * 2;
      const sample = inView.getInt16(srcOffset, true);
      outView.setInt16(dstOffset, Math.round(sample * gain), true);
    }
  }

  return out;
}

export function computeWavPeakBuckets(bytes: Uint8Array, bucketCount: number): number[] {
  const info = parseWavHeader(bytes);
  if (bucketCount < 1) {
    throw new Error('bucketCount must be >= 1');
  }
  if (info.bitsPerSample !== 8 && info.bitsPerSample !== 16) {
    throw new Error(`Unsupported WAV bitsPerSample: ${info.bitsPerSample} (expected 8 or 16)`);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const buckets: number[] = [];
  const framesPerBucket = Math.max(1, Math.floor(info.frameCount / bucketCount));

  for (let b = 0; b < bucketCount; b++) {
    const start = b * framesPerBucket;
    const end = b === bucketCount - 1 ? info.frameCount : Math.min(info.frameCount, start + framesPerBucket);
    let peak = 0;
    for (let f = start; f < end; f++) {
      for (let ch = 0; ch < info.channels; ch++) {
        const offset = info.dataOffset + (f * info.channels + ch) * (info.bitsPerSample / 8);
        const norm =
          info.bitsPerSample === 16
            ? Math.abs(view.getInt16(offset, true)) / 32768
            : Math.abs(bytes[offset] - 128) / 128;
        if (norm > peak) peak = norm;
      }
    }
    buckets.push(peak);
  }
  return buckets;
}

// ── gifenc Wrapper & GIF87a/89a Parser ───────────────────────────────────────

export interface GifencEncoderInstance {
  writeFrame: (
    index: Uint8Array,
    width: number,
    height: number,
    opts?: { palette?: number[][]; delay?: number; repeat?: number },
  ) => void;
  finish: () => void;
  bytes: () => Uint8Array;
}

export interface GifencModuleApi {
  GIFEncoder: (opts?: { initialCapacity?: number; auto?: boolean }) => GifencEncoderInstance;
  quantize: (rgba: Uint8Array | Uint8ClampedArray, maxColors: number) => number[][];
  applyPalette: (rgba: Uint8Array | Uint8ClampedArray, palette: number[][]) => Uint8Array;
}

const nodeRequire = createRequire(import.meta.url);

export function getGifenc(): GifencModuleApi {
  const loaded = nodeRequire('gifenc') as Partial<GifencModuleApi> & {
    default?: Partial<GifencModuleApi>;
  };
  const GIFEncoder = loaded.GIFEncoder ?? loaded.default?.GIFEncoder;
  const quantize = loaded.quantize ?? loaded.default?.quantize;
  const applyPalette = loaded.applyPalette ?? loaded.default?.applyPalette;
  if (!GIFEncoder || !quantize || !applyPalette) {
    throw new Error('Unable to resolve gifenc exports in current runtime');
  }
  return { GIFEncoder, quantize, applyPalette };
}

export interface GifFrameInput {
  width: number;
  height: number;
  rgba: Uint8Array;
  delayMs?: number;
}

export function encodeAnimatedGif(
  frames: ReadonlyArray<GifFrameInput>,
  maxColors = 64,
): Uint8Array {
  if (frames.length === 0) {
    throw new Error('At least one frame is required to encode GIF');
  }
  const clampedColors = Math.min(256, Math.max(2, Math.round(maxColors)));
  const { GIFEncoder, quantize, applyPalette } = getGifenc();
  const encoder = GIFEncoder();

  frames.forEach((frame, idx) => {
    const palette = quantize(frame.rgba, clampedColors);
    const index = applyPalette(frame.rgba, palette);
    encoder.writeFrame(index, frame.width, frame.height, {
      palette,
      delay: frame.delayMs ?? 120,
      repeat: idx === 0 ? 0 : undefined,
    });
  });

  encoder.finish();
  return encoder.bytes();
}

export function parseGifInfo(bytes: Uint8Array): {
  signature: 'GIF87a' | 'GIF89a';
  width: number;
  height: number;
  frameCount: number;
  hasTrailer: boolean;
} {
  if (bytes.length < 14) {
    throw new Error('Truncated GIF buffer');
  }
  const sig = new TextDecoder().decode(bytes.subarray(0, 6));
  if (sig !== 'GIF87a' && sig !== 'GIF89a') {
    throw new Error(`Invalid GIF signature: ${sig}`);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint16(6, true);
  const height = view.getUint16(8, true);

  let frameCount = 0;
  let offset = 13;
  const packed = bytes[10];
  if ((packed & 0x80) !== 0) {
    const gctSize = 3 * (1 << ((packed & 0x07) + 1));
    offset += gctSize;
  }

  let hasTrailer = false;
  while (offset < bytes.length) {
    const introducer = bytes[offset];
    if (introducer === 0x3b) {
      hasTrailer = true;
      break;
    }
    if (introducer === 0x21) {
      // Extension block
      offset += 2;
      while (offset < bytes.length) {
        const subLen = bytes[offset++];
        if (subLen === 0) break;
        offset += subLen;
      }
      continue;
    }
    if (introducer === 0x2c) {
      // Image descriptor
      frameCount += 1;
      if (offset + 10 > bytes.length) break;
      const imgPacked = bytes[offset + 9];
      offset += 10;
      if ((imgPacked & 0x80) !== 0) {
        offset += 3 * (1 << ((imgPacked & 0x07) + 1));
      }
      offset += 1; // LZW min code size
      while (offset < bytes.length) {
        const subLen = bytes[offset++];
        if (subLen === 0) break;
        offset += subLen;
      }
      continue;
    }
    break;
  }

  return { signature: sig, width, height, frameCount, hasTrailer };
}

// ── Magic-Byte Binary Fixtures & Reference Detector ──────────────────────────

export type MagicFileKind =
  | 'png'
  | 'jpeg'
  | 'webp'
  | 'gif'
  | 'pdf'
  | 'zip'
  | 'wav'
  | 'mp3-id3'
  | 'mp3-sync'
  | 'flac'
  | 'ogg'
  | 'mp4'
  | 'avif'
  | 'woff2'
  | 'ttf'
  | 'otf';

export function makeMagicBuffer(kind: MagicFileKind): Uint8Array {
  const enc = new TextEncoder();
  switch (kind) {
    case 'png':
      return makePng(8, 8);
    case 'jpeg':
      return makeJpegWithExif(8, 8, { includeExif: false });
    case 'webp':
      return makeWebp(8, 8);
    case 'gif':
      return concatBytes([enc.encode('GIF89a'), new Uint8Array([8, 0, 8, 0, 0x00, 0, 0, 0x3b])]);
    case 'pdf':
      return enc.encode('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n%%EOF');
    case 'zip':
      return new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00]);
    case 'wav':
      return makeWavPcm({ durationSec: 0.1 });
    case 'mp3-id3':
      return concatBytes([enc.encode('ID3'), new Uint8Array([0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x10])]);
    case 'mp3-sync':
      return new Uint8Array([0xff, 0xfb, 0x90, 0x64, 0x00, 0x00, 0x00, 0x00]);
    case 'flac':
      return concatBytes([enc.encode('fLaC'), new Uint8Array([0x00, 0x00, 0x00, 0x22])]);
    case 'ogg':
      return concatBytes([enc.encode('OggS'), new Uint8Array([0x00, 0x02, 0x00, 0x00])]);
    case 'mp4':
      return concatBytes([new Uint8Array([0x00, 0x00, 0x00, 0x18]), enc.encode('ftypisom'), new Uint8Array(8)]);
    case 'avif':
      return concatBytes([new Uint8Array([0x00, 0x00, 0x00, 0x1c]), enc.encode('ftypavif'), new Uint8Array(12)]);
    case 'woff2':
      return concatBytes([enc.encode('wOF2'), new Uint8Array([0x00, 0x01, 0x00, 0x00])]);
    case 'ttf':
      return new Uint8Array([0x00, 0x01, 0x00, 0x00, 0x00, 0x0c, 0x00, 0x80]);
    case 'otf':
      return concatBytes([enc.encode('OTTO'), new Uint8Array([0x00, 0x0c, 0x00, 0x80])]);
  }
}

export function detectMagicKind(bytes: Uint8Array): string {
  if (bytes.length < 4) return 'unknown';
  const ascii = (start: number, len: number): string =>
    bytes.length >= start + len ? new TextDecoder().decode(bytes.subarray(start, start + len)) : '';

  if (bytes.length >= 8 && bytes[0] === 0x89 && ascii(1, 3) === 'PNG') return 'png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  if (bytes.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'webp';
  if (bytes.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WAVE') return 'wav';
  if (bytes.length >= 6 && (ascii(0, 6) === 'GIF89a' || ascii(0, 6) === 'GIF87a')) return 'gif';
  if (bytes.length >= 5 && ascii(0, 5) === '%PDF-') return 'pdf';
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && (bytes[2] === 0x03 || bytes[2] === 0x05)) return 'zip';
  if (ascii(0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)) return 'mp3';
  if (ascii(0, 4) === 'fLaC') return 'flac';
  if (ascii(0, 4) === 'OggS') return 'ogg';
  if (bytes.length >= 12 && ascii(4, 4) === 'ftyp') {
    const brand = ascii(8, 4);
    if (brand === 'avif' || brand === 'avis') return 'avif';
    return 'mp4';
  }
  if (ascii(0, 4) === 'wOF2') return 'woff2';
  if (ascii(0, 4) === 'OTTO') return 'otf';
  if (bytes[0] === 0x00 && bytes[1] === 0x01 && bytes[2] === 0x00 && bytes[3] === 0x00) return 'ttf';
  return 'unknown';
}

// ── ZIP & Zip-Slip Helpers ───────────────────────────────────────────────────

export async function makeZipArchive(
  entries: ReadonlyArray<{ name: string; content: string | Uint8Array }>,
): Promise<Uint8Array> {
  const zip = new JSZip();
  for (const entry of entries) {
    zip.file(entry.name, entry.content);
  }
  return await zip.generateAsync({ type: 'uint8array' });
}

function replaceAsciiSequence(buf: Uint8Array, search: string, replacement: string): void {
  const enc = new TextEncoder();
  const s = enc.encode(search);
  const r = enc.encode(replacement);
  if (s.length !== r.length) {
    throw new Error(`Length mismatch replacing "${search}" (${s.length}) with "${replacement}" (${r.length})`);
  }
  for (let i = 0; i <= buf.length - s.length; i++) {
    let match = true;
    for (let j = 0; j < s.length; j++) {
      if (buf[i + j] !== s[j]) {
        match = false;
        break;
      }
    }
    if (match) {
      buf.set(r, i);
    }
  }
}

export async function makeZipSlipArchive(): Promise<Uint8Array> {
  const replacements: ReadonlyArray<[string, string]> = [
    ['TRAVERSAL_UNIX_0001', '../../../etc/passwd'],
    ['TRAVERSAL_WIN_0000002', '..\\..\\windows\\win.ini'],
    ['ABS_PATH_0003', '/abs/root.txt'],
    ['DRIVE_PATH_00000004', 'C:\\evil\\payload.txt'],
  ];
  const bytes = await makeZipArchive([
    { name: 'safe/readme.txt', content: 'ok' },
    { name: replacements[0][0], content: 'evil-unix' },
    { name: replacements[1][0], content: 'evil-win' },
    { name: replacements[2][0], content: 'evil-abs' },
    { name: replacements[3][0], content: 'evil-drive' },
  ]);
  for (const [token, maliciousPath] of replacements) {
    replaceAsciiSequence(bytes, token, maliciousPath);
  }
  return bytes;
}

export function isSafeZipEntryPath(entryPath: string): boolean {
  if (!entryPath || entryPath.includes('\0')) return false;
  if (/(?:%2e%2e|%2e\.|\.%2e|%00)/i.test(entryPath)) return false;
  let normalized = entryPath;
  try {
    normalized = decodeURIComponent(entryPath);
  } catch {
    // Keep original if percent-encoding is malformed; explicit regex above blocks %2e%2e traversal
  }
  for (const candidate of [entryPath, normalized]) {
    if (!candidate || candidate.includes('\0')) return false;
    if (candidate.startsWith('/') || candidate.startsWith('\\')) return false;
    if (/^[a-zA-Z]:/.test(candidate)) return false;
    const parts = candidate.split(/[\\/]+/);
    if (parts.some((seg) => seg === '..' || seg === '.')) return false;
  }
  return true;
}

// ── Web Crypto PBKDF2 + AES-256-GCM, HMAC, JWT, UUID, TOTP ───────────────────

export async function encryptAesGcmWithPassword(
  plaintext: Uint8Array,
  password: string,
  iterations = 100_000,
): Promise<{ salt: Uint8Array; iv: Uint8Array; ciphertext: Uint8Array; packed: Uint8Array }> {
  if (!password) {
    throw new Error('Password must not be empty');
  }
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    toArrayBuffer(new TextEncoder().encode(password)),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  const aesKey = await globalThis.crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: toArrayBuffer(salt), iterations, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt'],
  );
  const encBuf = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    aesKey,
    toArrayBuffer(plaintext),
  );
  const ciphertext = new Uint8Array(encBuf);
  const packed = concatBytes([salt, iv, ciphertext]);
  return { salt, iv, ciphertext, packed };
}

export async function decryptAesGcmWithPassword(
  packed: Uint8Array,
  password: string,
  iterations = 100_000,
): Promise<Uint8Array> {
  if (!password) {
    throw new Error('Password must not be empty');
  }
  if (packed.length < 16 + 12 + 16) {
    throw new Error('Encrypted payload is truncated');
  }
  const salt = packed.subarray(0, 16);
  const iv = packed.subarray(16, 28);
  const ciphertext = packed.subarray(28);
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    toArrayBuffer(new TextEncoder().encode(password)),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  const aesKey = await globalThis.crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: toArrayBuffer(salt), iterations, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );
  const plainBuf = await globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    aesKey,
    toArrayBuffer(ciphertext),
  );
  return new Uint8Array(plainBuf);
}

export function toBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function fromBase64Url(input: string): Uint8Array {
  const clean = input.replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 === 1) {
    throw new Error('Invalid Base64URL input');
  }
  const padded = clean + '='.repeat((4 - (clean.length % 4)) % 4);
  return new Uint8Array(Buffer.from(padded, 'base64'));
}

export async function signHmac(
  algorithm: 'SHA-256' | 'SHA-384' | 'SHA-512',
  secret: string,
  message: string,
): Promise<{ hex: string; base64: string; base64Url: string }> {
  if (!secret) {
    throw new Error('HMAC secret must not be empty');
  }
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    toArrayBuffer(new TextEncoder().encode(secret)),
    { name: 'HMAC', hash: algorithm },
    false,
    ['sign'],
  );
  const sig = new Uint8Array(
    await globalThis.crypto.subtle.sign(
      'HMAC',
      key,
      toArrayBuffer(new TextEncoder().encode(message)),
    ),
  );
  return {
    hex: Buffer.from(sig).toString('hex'),
    base64: Buffer.from(sig).toString('base64'),
    base64Url: toBase64Url(sig),
  };
}

export async function createHs256Jwt(
  payload: Record<string, unknown>,
  secret: string,
  extraHeader: Record<string, unknown> = {},
): Promise<string> {
  const header = { alg: 'HS256', typ: 'JWT', ...extraHeader };
  const enc = new TextEncoder();
  const hPart = toBase64Url(enc.encode(JSON.stringify(header)));
  const pPart = toBase64Url(enc.encode(JSON.stringify(payload)));
  const signingInput = `${hPart}.${pPart}`;
  const sig = await signHmac('SHA-256', secret, signingInput);
  return `${signingInput}.${sig.base64Url}`;
}

export async function decodeAndVerifyHs256Jwt(
  token: string,
  secret: string,
): Promise<{
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signatureValid: boolean;
}> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('JWT must have exactly 3 dot-separated segments');
  }
  const [hPart, pPart, sPart] = parts;
  const dec = new TextDecoder();
  const header = JSON.parse(dec.decode(fromBase64Url(hPart))) as Record<string, unknown>;
  const payload = JSON.parse(dec.decode(fromBase64Url(pPart))) as Record<string, unknown>;

  if (header.alg !== 'HS256' || !sPart) {
    return { header, payload, signatureValid: false };
  }
  const expected = await signHmac('SHA-256', secret, `${hPart}.${pPart}`);
  const actualBuf = Buffer.from(sPart);
  const expectedBuf = Buffer.from(expected.base64Url);
  const signatureValid =
    actualBuf.length === expectedBuf.length && crypto.timingSafeEqual(actualBuf, expectedBuf);
  return { header, payload, signatureValid };
}

export function generateUuidV4(): string {
  return globalThis.crypto.randomUUID();
}

export function generateUuidV7(timestampMs = Date.now()): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const ts = BigInt(Math.max(0, Math.floor(timestampMs)));
  bytes[0] = Number((ts >> 40n) & 0xffn);
  bytes[1] = Number((ts >> 32n) & 0xffn);
  bytes[2] = Number((ts >> 24n) & 0xffn);
  bytes[3] = Number((ts >> 16n) & 0xffn);
  bytes[4] = Number((ts >> 8n) & 0xffn);
  bytes[5] = Number(ts & 0xffn);
  bytes[6] = (bytes[6] & 0x0f) | 0x70; // version 7
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant RFC 4122
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function decodeBase32(secret: string): Uint8Array {
  const clean = secret.trim().replace(/[\s=-]+/g, '').toUpperCase();
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  if (!clean) {
    throw new Error('Base32 secret must not be empty');
  }
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = alphabet.indexOf(ch);
    if (idx === -1) {
      throw new Error(`Invalid Base32 character: ${ch}`);
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export async function generateTotpCode(
  base32Secret: string,
  epochSeconds = Math.floor(Date.now() / 1000),
  periodSeconds = 30,
  digits = 6,
): Promise<string> {
  if (!Number.isFinite(epochSeconds) || epochSeconds < 0) {
    throw new Error(`Invalid TOTP epochSeconds: ${epochSeconds}`);
  }
  if (!Number.isFinite(periodSeconds) || periodSeconds <= 0) {
    throw new Error(`Invalid TOTP periodSeconds: ${periodSeconds}`);
  }
  const keyBytes = decodeBase32(base32Secret);
  const counter = Math.floor(epochSeconds / periodSeconds);
  const counterBytes = new Uint8Array(8);
  const view = new DataView(counterBytes.buffer);
  view.setUint32(4, counter >>> 0, false);

  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    toArrayBuffer(keyBytes),
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );
  const hmac = new Uint8Array(
    await globalThis.crypto.subtle.sign('HMAC', key, toArrayBuffer(counterBytes)),
  );
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binCode =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binCode % 10 ** digits).padStart(digits, '0');
}
