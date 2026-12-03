import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { PDFDocument, StandardFonts, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) {
    chunk[4 + i] = type.charCodeAt(i);
  }
  chunk.set(data, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc, false);
  return chunk;
}

function concatUint8Arrays(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((acc, p) => acc + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

export interface PngBuildOptions {
  rgba?: [number, number, number, number];
  textChunks?: Array<{ key: string; value: string }>;
}

/**
 * Generates a standards-compliant RGBA PNG binary with valid IHDR, IDAT (zlib), optional tEXt, and IEND.
 */
export function makePng(width: number, height: number, options: PngBuildOptions = {}): Uint8Array {
  if (width < 1 || height < 1) {
    throw new Error(`Invalid PNG dimensions: ${width}x${height}`);
  }
  const [r, g, b, a] = options.rgba ?? [99, 102, 241, 255];
  const signature = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = 1 + width * 4;
  const raw = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter None
    for (let x = 0; x < width; x++) {
      const px = rowStart + 1 + x * 4;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = a;
    }
  }
  const idatData = new Uint8Array(zlib.deflateSync(raw));

  const chunks: Uint8Array[] = [signature, makePngChunk('IHDR', ihdr)];
  for (const t of options.textChunks ?? []) {
    const keyBytes = new TextEncoder().encode(t.key);
    const valBytes = new TextEncoder().encode(t.value);
    const textPayload = new Uint8Array(keyBytes.length + 1 + valBytes.length);
    textPayload.set(keyBytes, 0);
    textPayload[keyBytes.length] = 0;
    textPayload.set(valBytes, keyBytes.length + 1);
    chunks.push(makePngChunk('tEXt', textPayload));
  }
  chunks.push(makePngChunk('IDAT', idatData));
  chunks.push(makePngChunk('IEND', new Uint8Array(0)));

  return concatUint8Arrays(chunks);
}

export interface ParsedPngInfo {
  validSignature: boolean;
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  chunkTypes: string[];
  textEntries: Array<{ key: string; value: string }>;
}

export function parsePngInfo(bytes: Uint8Array): ParsedPngInfo {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const validSignature = bytes.length >= 33 && sig.every((b, idx) => bytes[idx] === b);
  if (!validSignature) {
    throw new Error('Invalid PNG signature');
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const chunkTypes: string[] = [];
  const textEntries: Array<{ key: string; value: string }> = [];
  const decoder = new TextDecoder();

  while (offset + 12 <= bytes.length) {
    const view = new DataView(bytes.buffer, bytes.byteOffset + offset, 8);
    const length = view.getUint32(0, false);
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7],
    );
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > bytes.length) {
      throw new Error(`Truncated PNG chunk ${type}`);
    }
    const data = bytes.subarray(dataStart, dataEnd);
    chunkTypes.push(type);

    if (type === 'IHDR' && data.length === 13) {
      const iv = new DataView(data.buffer, data.byteOffset, 13);
      width = iv.getUint32(0, false);
      height = iv.getUint32(4, false);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'tEXt') {
      const sep = data.indexOf(0);
      if (sep >= 0) {
        textEntries.push({
          key: decoder.decode(data.subarray(0, sep)),
          value: decoder.decode(data.subarray(sep + 1)),
        });
      }
    }

    offset = dataEnd + 4;
    if (type === 'IEND') break;
  }

  return { validSignature, width, height, bitDepth, colorType, chunkTypes, textEntries };
}

export function stripPngMetadataChunks(bytes: Uint8Array): Uint8Array {
  parsePngInfo(bytes);
  const sig = bytes.subarray(0, 8);
  const kept: Uint8Array[] = [sig];
  let offset = 8;
  const metadataTypes = new Set(['tEXt', 'iTXt', 'zTXt', 'eXIf']);

  while (offset + 12 <= bytes.length) {
    const view = new DataView(bytes.buffer, bytes.byteOffset + offset, 8);
    const length = view.getUint32(0, false);
    const type = String.fromCharCode(
      bytes[offset + 4],
      bytes[offset + 5],
      bytes[offset + 6],
      bytes[offset + 7],
    );
    const fullChunkEnd = offset + 12 + length;
    if (!metadataTypes.has(type)) {
      kept.push(bytes.subarray(offset, fullChunkEnd));
    }
    offset = fullChunkEnd;
    if (type === 'IEND') break;
  }

  return concatUint8Arrays(kept);
}

export interface JpegBuildOptions {
  includeExif?: boolean;
  includeGps?: boolean;
  includeXmp?: boolean;
  includeIptc?: boolean;
  make?: string;
  orientation?: number;
}

function makeJpegSegment(markerLowByte: number, payload: Uint8Array): Uint8Array {
  const seg = new Uint8Array(4 + payload.length);
  seg[0] = 0xff;
  seg[1] = markerLowByte;
  const len = payload.length + 2;
  seg[2] = (len >> 8) & 0xff;
  seg[3] = len & 0xff;
  seg.set(payload, 4);
  return seg;
}

function buildExifApp1Payload(options: JpegBuildOptions): Uint8Array {
  const makeStr = `${options.make ?? 'TestCam'}\0`;
  const makeBytes = new TextEncoder().encode(makeStr);
  const orientation = options.orientation ?? 1;
  const includeGps = options.includeGps ?? true;

  const entryCount = includeGps ? 3 : 2;
  const ifd0Offset = 8;
  const ifd0Size = 2 + entryCount * 12 + 4;
  const makeDataOffset = ifd0Offset + ifd0Size;
  const gpsIfdOffset = makeDataOffset + makeBytes.length;
  const gpsIfdSize = includeGps ? 2 + 12 + 4 : 0;
  const tiffLen = gpsIfdOffset + gpsIfdSize;

  const tiff = new Uint8Array(tiffLen);
  const tv = new DataView(tiff.buffer);
  // Little endian TIFF header 'II' + 42 + offset 8
  tiff[0] = 0x49;
  tiff[1] = 0x49;
  tv.setUint16(2, 42, true);
  tv.setUint32(4, ifd0Offset, true);

  let cursor = ifd0Offset;
  tv.setUint16(cursor, entryCount, true);
  cursor += 2;

  // Tag 0x010F Make (ASCII)
  tv.setUint16(cursor, 0x010f, true);
  tv.setUint16(cursor + 2, 2, true);
  tv.setUint32(cursor + 4, makeBytes.length, true);
  if (makeBytes.length <= 4) {
    tiff.set(makeBytes, cursor + 8);
  } else {
    tv.setUint32(cursor + 8, makeDataOffset, true);
    tiff.set(makeBytes, makeDataOffset);
  }
  cursor += 12;

  // Tag 0x0112 Orientation (SHORT)
  tv.setUint16(cursor, 0x0112, true);
  tv.setUint16(cursor + 2, 3, true);
  tv.setUint32(cursor + 4, 1, true);
  tv.setUint16(cursor + 8, orientation, true);
  cursor += 12;

  if (includeGps) {
    // Tag 0x8825 GPSInfoIFDPointer (LONG)
    tv.setUint16(cursor, 0x8825, true);
    tv.setUint16(cursor + 2, 4, true);
    tv.setUint32(cursor + 4, 1, true);
    tv.setUint32(cursor + 8, gpsIfdOffset, true);
    cursor += 12;

    tv.setUint16(gpsIfdOffset, 1, true);
    // GPSLatitudeRef 'N\0'
    tv.setUint16(gpsIfdOffset + 2, 0x0001, true);
    tv.setUint16(gpsIfdOffset + 4, 2, true);
    tv.setUint32(gpsIfdOffset + 6, 2, true);
    tiff[gpsIfdOffset + 10] = 0x4e; // 'N'
    tiff[gpsIfdOffset + 11] = 0x00;
    tv.setUint32(gpsIfdOffset + 14, 0, true);
  }

  tv.setUint32(cursor, 0, true);

  const header = new TextEncoder().encode('Exif\0\0');
  const payload = concatUint8Arrays([header, tiff]);
  return makeJpegSegment(0xe1, payload);
}

/**
 * Generates a valid baseline JPEG structure (parseable by pdf-lib & segment scanners)
 * with optional EXIF APP1, GPS IFD, XMP APP1, and IPTC APP13 metadata segments.
 */
export function makeJpegWithExif(
  width: number,
  height: number,
  options: JpegBuildOptions = {},
): Uint8Array {
  if (width < 1 || height < 1) {
    throw new Error(`Invalid JPEG dimensions: ${width}x${height}`);
  }
  const soi = new Uint8Array([0xff, 0xd8]);
  // APP0 JFIF
  const app0 = makeJpegSegment(
    0xe0,
    new Uint8Array([0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]),
  );

  const parts: Uint8Array[] = [soi, app0];

  if (options.includeExif ?? true) {
    parts.push(buildExifApp1Payload(options));
  }
  if (options.includeXmp) {
    const xmp = new TextEncoder().encode(
      'http://ns.adobe.com/xap/1.0/\0<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF/></x:xmpmeta>',
    );
    parts.push(makeJpegSegment(0xe1, xmp));
  }
  if (options.includeIptc) {
    const iptc = new TextEncoder().encode('Photoshop 3.0\x008BIM\x04\x04\x00\x00\x00\x00');
    parts.push(makeJpegSegment(0xed, iptc));
  }

  // DQT (quantization table 0, 64 bytes of 1s)
  const dqtPayload = new Uint8Array(65);
  dqtPayload[0] = 0x00;
  dqtPayload.fill(1, 1);
  parts.push(makeJpegSegment(0xdb, dqtPayload));

  // SOF0 (Baseline DCT, 3 components YCbCr)
  const sof0 = new Uint8Array(15);
  const sofView = new DataView(sof0.buffer);
  sof0[0] = 8; // precision
  sofView.setUint16(1, height, false);
  sofView.setUint16(3, width, false);
  sof0[5] = 3; // components
  // Y
  sof0[6] = 1;
  sof0[7] = 0x11;
  sof0[8] = 0;
  // Cb
  sof0[9] = 2;
  sof0[10] = 0x11;
  sof0[11] = 0;
  // Cr
  sof0[12] = 3;
  sof0[13] = 0x11;
  sof0[14] = 0;
  parts.push(makeJpegSegment(0xc0, sof0));

  // DHT (minimal DC table)
  const dht = new Uint8Array(1 + 16 + 1);
  dht[0] = 0x00;
  dht[1] = 1;
  dht[17] = 0;
  parts.push(makeJpegSegment(0xc4, dht));

  // SOS
  const sos = new Uint8Array([3, 1, 0x00, 2, 0x00, 3, 0x00, 0x00, 0x3f, 0x00]);
  parts.push(makeJpegSegment(0xda, sos));

  // Minimal scan payload + EOI
  parts.push(new Uint8Array([0x00, 0xff, 0xd9]));
  return concatUint8Arrays(parts);
}

export interface ParsedJpegInfo {
  validSoi: boolean;
  validEoi: boolean;
  width: number;
  height: number;
  markers: number[];
  hasExifApp1: boolean;
  hasXmpApp1: boolean;
  hasIptcApp13: boolean;
}

export function parseJpegSegments(bytes: Uint8Array): ParsedJpegInfo {
  const validSoi = bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8;
  const validEoi = bytes.length >= 4 && bytes[bytes.length - 2] === 0xff && bytes[bytes.length - 1] === 0xd9;
  if (!validSoi || !validEoi) {
    throw new Error('Invalid or truncated JPEG (missing SOI/EOI)');
  }

  const markers: number[] = [0xd8];
  let offset = 2;
  let width = 0;
  let height = 0;
  let hasExifApp1 = false;
  let hasXmpApp1 = false;
  let hasIptcApp13 = false;
  const decoder = new TextDecoder();

  while (offset + 1 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset++;
      continue;
    }
    const marker = bytes[offset + 1];
    if (marker === 0x00 || marker === 0xff) {
      offset += 2;
      continue;
    }
    markers.push(marker);
    if (marker === 0xd9) break;
    if (marker === 0xda) {
      // SOS followed by entropy-coded scan until EOI
      break;
    }
    if (offset + 4 > bytes.length) {
      throw new Error('Truncated JPEG segment');
    }
    const segLen = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (segLen < 2 || offset + 2 + segLen > bytes.length) {
      throw new Error('Corrupt JPEG segment length');
    }
    const payload = bytes.subarray(offset + 4, offset + 2 + segLen);

    if (marker === 0xe1) {
      const head = decoder.decode(payload.subarray(0, Math.min(32, payload.length)));
      if (head.startsWith('Exif\0\0')) hasExifApp1 = true;
      if (head.includes('http://ns.adobe.com/xap/1.0/')) hasXmpApp1 = true;
    } else if (marker === 0xed) {
      hasIptcApp13 = true;
    } else if ((marker === 0xc0 || marker === 0xc2) && payload.length >= 5) {
      height = (payload[1] << 8) | payload[2];
      width = (payload[3] << 8) | payload[4];
    }

    offset += 2 + segLen;
  }

  return { validSoi, validEoi, width, height, markers, hasExifApp1, hasXmpApp1, hasIptcApp13 };
}

export function stripJpegAppMetadata(bytes: Uint8Array): Uint8Array {
  parseJpegSegments(bytes);
  const kept: Uint8Array[] = [bytes.subarray(0, 2)];
  let offset = 2;

  while (offset + 1 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      throw new Error('Unexpected JPEG byte stream before SOS');
    }
    const marker = bytes[offset + 1];
    if (marker === 0xd9) {
      kept.push(bytes.subarray(offset, offset + 2));
      break;
    }
    if (marker === 0xda) {
      // Copy SOS and remainder through EOI verbatim
      kept.push(bytes.subarray(offset));
      break;
    }
    const segLen = (bytes[offset + 2] << 8) | bytes[offset + 3];
    const segEnd = offset + 2 + segLen;
    // Strip APP1..APP15 (0xE1..0xEF), keeping APP0 (0xE0) and image structural markers
    if (marker < 0xe1 || marker > 0xef) {
      kept.push(bytes.subarray(offset, segEnd));
    }
    offset = segEnd;
  }

  return concatUint8Arrays(kept);
}

/**
 * Generates a valid RIFF/WEBP (VP8L lossless header) binary fixture encoding exact width & height.
 */
export function makeWebp(width: number, height: number): Uint8Array {
  if (width < 1 || height < 1 || width > 16384 || height > 16384) {
    throw new Error(`Invalid WebP dimensions: ${width}x${height}`);
  }
  const chunkSize = 8; // 1 byte VP8L signature + 4 bytes packed dims + 3 bytes minimal bitstream
  const riffPayloadSize = 4 + 8 + chunkSize; // 'WEBP' + 'VP8L' + len + data
  const out = new Uint8Array(8 + riffPayloadSize);
  const view = new DataView(out.buffer);
  const enc = new TextEncoder();

  out.set(enc.encode('RIFF'), 0);
  view.setUint32(4, riffPayloadSize, true);
  out.set(enc.encode('WEBP'), 8);
  out.set(enc.encode('VP8L'), 12);
  view.setUint32(16, chunkSize, true);
  out[20] = 0x2f; // VP8L signature byte
  const packed = ((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14);
  view.setUint32(21, packed, true);
  out[25] = 0x00;
  out[26] = 0x00;
  out[27] = 0x00;
  return out;
}

export function parseWebpInfo(bytes: Uint8Array): { width: number; height: number } {
  if (bytes.length < 25) throw new Error('Truncated WebP buffer');
  const dec = new TextDecoder();
  if (
    dec.decode(bytes.subarray(0, 4)) !== 'RIFF' ||
    dec.decode(bytes.subarray(8, 12)) !== 'WEBP' ||
    dec.decode(bytes.subarray(12, 16)) !== 'VP8L' ||
    bytes[20] !== 0x2f
  ) {
    throw new Error('Invalid RIFF/WEBP/VP8L header');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const packed = view.getUint32(21, true);
  const width = (packed & 0x3fff) + 1;
  const height = ((packed >> 14) & 0x3fff) + 1;
  return { width, height };
}

export interface PdfPageSpec {
  width?: number;
  height?: number;
  text?: string;
  rotation?: 0 | 90 | 180 | 270;
}

export async function makePdf(pages: PdfPageSpec[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);

  for (const spec of pages) {
    const w = spec.width ?? 612;
    const h = spec.height ?? 792;
    const page = doc.addPage([w, h]);
    if (spec.rotation) {
      page.setRotation(degrees(spec.rotation));
    }
    if (spec.text) {
      page.drawText(spec.text, {
        x: 36,
        y: Math.max(36, h - 60),
        size: 14,
        font,
      });
    }
  }

  return await doc.save();
}

export function makeEncryptedLikePdf(): Uint8Array {
  const raw = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>
endobj
4 0 obj
<< /Filter /Standard /V 2 /R 3 /Length 128 /P -4 /O <00> /U <00> >>
endobj
trailer
<< /Size 5 /Root 1 0 R /Encrypt 4 0 R >>
startxref
0
%%EOF`;
  return new TextEncoder().encode(raw);
}

export interface PdfJsInspection {
  numPages: number;
  pages: Array<{ width: number; height: number; text: string; operatorCount: number }>;
}

export async function inspectPdfWithPdfJs(bytes: Uint8Array): Promise<PdfJsInspection> {
  const task = pdfjsLib.getDocument({
    data: new Uint8Array(bytes),
    disableWorker: true,
    verbosity: 0,
  } as Parameters<typeof pdfjsLib.getDocument>[0]);
  const doc = await task.promise;
  try {
    const pages: PdfJsInspection['pages'] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const viewport = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent();
      const text = textContent.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .trim();
      const ops = await page.getOperatorList();
      pages.push({
        width: viewport.width,
        height: viewport.height,
        text,
        operatorCount: ops.fnArray.length,
      });
    }
    return { numPages: doc.numPages, pages };
  } finally {
    await doc.destroy();
  }
}

export interface PdfLibInspection {
  pageCount: number;
  pages: Array<{ width: number; height: number; rotation: number }>;
}

export async function inspectPdfWithPdfLib(bytes: Uint8Array): Promise<PdfLibInspection> {
  const doc = await PDFDocument.load(bytes);
  const pages = doc.getPages().map((page) => {
    const { width, height } = page.getSize();
    return {
      width,
      height,
      rotation: ((page.getRotation().angle % 360) + 360) % 360,
    };
  });
  return { pageCount: doc.getPageCount(), pages };
}

export async function digestHex(
  algorithm: 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512',
  input: string | Uint8Array,
  uppercase = false,
): Promise<string> {
  const raw = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const copy = new Uint8Array(raw.byteLength);
  copy.set(raw);
  const digest = await globalThis.crypto.subtle.digest(algorithm, copy.buffer);
  const hex = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return uppercase ? hex.toUpperCase() : hex;
}

export function collectFilesRecursive(dir: string, extensions?: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(full, extensions));
    } else if (!extensions || extensions.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}
