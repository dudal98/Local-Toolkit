/**
 * Leitura de dimensões direto do cabeçalho dos arquivos de imagem (sem decodificar
 * os pixels). Lógica pura, sem DOM: funciona com milhares de arquivos de uma vez.
 */

export type ImageFormat = 'png' | 'jpeg' | 'gif' | 'webp' | 'bmp' | 'ico' | 'avif' | 'heic' | 'tiff' | 'svg';

export interface ImageHeaderInfo {
  format: ImageFormat;
  /** Largura gravada no arquivo (antes de aplicar a orientação EXIF). */
  width: number;
  height: number;
  /** Orientação EXIF (1 a 8), quando existir. */
  orientation?: number;
  /** Bits por canal ou por pixel, conforme o formato. */
  bitDepth?: number;
  hasAlpha?: boolean;
  animated?: boolean;
  frames?: number;
  /** Resolução gravada (pontos por polegada), quando existir. */
  dpi?: number;
  /** Quantidade de imagens dentro de um .ico. */
  icoImages?: number;
}

const be16 = (b: Uint8Array, o: number) => (b[o] << 8) | b[o + 1];
const be32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const le16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8);
const le24 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8) | (b[o + 2] << 16);
const le32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const ascii = (b: Uint8Array, o: number, n: number) => String.fromCharCode(...b.subarray(o, o + n));

/** Dimensões exibidas depois de aplicar a orientação EXIF (5 a 8 trocam largura e altura). */
export function displaySize(info: Pick<ImageHeaderInfo, 'width' | 'height' | 'orientation'>): { width: number; height: number } {
  return info.orientation && info.orientation >= 5 && info.orientation <= 8 ? { width: info.height, height: info.width } : { width: info.width, height: info.height };
}

function readPng(b: Uint8Array): ImageHeaderInfo | null {
  if (b.length < 33 || ascii(b, 12, 4) !== 'IHDR') return null;
  const colorType = b[25];
  const info: ImageHeaderInfo = {
    format: 'png',
    width: be32(b, 16),
    height: be32(b, 20),
    bitDepth: b[24],
    hasAlpha: colorType === 4 || colorType === 6,
  };
  let o = 8;
  while (o + 12 <= b.length) {
    const len = be32(b, o);
    const type = ascii(b, o + 4, 4);
    if (type === 'tRNS') info.hasAlpha = true;
    else if (type === 'acTL' && o + 12 <= b.length) {
      info.animated = true;
      info.frames = be32(b, o + 8);
    } else if (type === 'pHYs' && o + 17 <= b.length && b[o + 16] === 1) {
      info.dpi = Math.round(be32(b, o + 8) * 0.0254);
    } else if (type === 'IDAT' || type === 'IEND') break;
    o += 12 + len;
  }
  return info;
}

/** Lê a orientação de um bloco TIFF (EXIF) a partir do início do cabeçalho TIFF. */
function tiffOrientation(b: Uint8Array, start: number): number | undefined {
  if (start + 8 > b.length) return undefined;
  const little = b[start] === 0x49;
  const u16 = (o: number) => (little ? le16(b, o) : be16(b, o));
  const u32 = (o: number) => (little ? le32(b, o) : be32(b, o));
  const ifd = start + u32(start + 4);
  if (ifd + 2 > b.length) return undefined;
  const count = u16(ifd);
  for (let i = 0; i < count; i++) {
    const e = ifd + 2 + i * 12;
    if (e + 12 > b.length) return undefined;
    if (u16(e) === 0x0112) {
      const v = u16(e + 8);
      return v >= 1 && v <= 8 ? v : undefined;
    }
  }
  return undefined;
}

function readJpeg(b: Uint8Array): ImageHeaderInfo | null {
  let o = 2;
  let orientation: number | undefined;
  let dpi: number | undefined;
  while (o + 4 <= b.length) {
    if (b[o] !== 0xff) {
      o++;
      continue;
    }
    const marker = b[o + 1];
    if (marker === 0xff) {
      o++;
      continue;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      o += 2;
      continue;
    }
    const len = be16(b, o + 2);
    const seg = o + 4;
    if (marker === 0xe0 && ascii(b, seg, 5) === 'JFIF\0' && seg + 12 <= b.length) {
      const unit = b[seg + 7];
      const x = be16(b, seg + 8);
      if (unit === 1 && x > 1) dpi = x;
      else if (unit === 2 && x > 1) dpi = Math.round(x * 2.54);
    } else if (marker === 0xe1 && ascii(b, seg, 6) === 'Exif\0\0') {
      orientation = tiffOrientation(b, seg + 6) ?? orientation;
    } else if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (seg + 6 > b.length) return null;
      return { format: 'jpeg', bitDepth: b[seg], height: be16(b, seg + 1), width: be16(b, seg + 3), orientation, dpi, hasAlpha: false };
    } else if (marker === 0xda) break;
    o += 2 + len;
  }
  return null;
}

function readGif(b: Uint8Array): ImageHeaderInfo | null {
  if (b.length < 13) return null;
  const info: ImageHeaderInfo = { format: 'gif', width: le16(b, 6), height: le16(b, 8), bitDepth: (b[10] & 0x07) + 1 };
  let o = 13;
  if (b[10] & 0x80) o += 3 * (1 << ((b[10] & 0x07) + 1));
  let frames = 0;
  const skipSubBlocks = () => {
    while (o < b.length) {
      const n = b[o];
      o += 1 + n;
      if (n === 0) break;
    }
  };
  while (o < b.length) {
    const id = b[o];
    if (id === 0x2c) {
      frames++;
      const flags = b[o + 9];
      o += 10;
      if (flags & 0x80) o += 3 * (1 << ((flags & 0x07) + 1));
      o++; // tamanho mínimo do código LZW
      skipSubBlocks();
    } else if (id === 0x21) {
      if (b[o + 1] === 0xf9 && b[o + 3] & 0x01) info.hasAlpha = true;
      o += 2;
      skipSubBlocks();
    } else break;
  }
  info.frames = frames || 1;
  info.animated = frames > 1;
  return info;
}

function readWebp(b: Uint8Array): ImageHeaderInfo | null {
  let o = 12;
  let info: ImageHeaderInfo | null = null;
  let frames = 0;
  while (o + 8 <= b.length) {
    const type = ascii(b, o, 4);
    const len = le32(b, o + 4);
    const d = o + 8;
    if (type === 'VP8X' && d + 10 <= b.length) {
      const flags = b[d];
      info = { format: 'webp', width: 1 + le24(b, d + 4), height: 1 + le24(b, d + 7), hasAlpha: !!(flags & 0x10), animated: !!(flags & 0x02) };
    } else if (type === 'VP8 ' && d + 10 <= b.length && !info) {
      info = { format: 'webp', width: le16(b, d + 6) & 0x3fff, height: le16(b, d + 8) & 0x3fff, hasAlpha: false };
    } else if (type === 'VP8L' && d + 5 <= b.length && !info) {
      const b1 = b[d + 1];
      const b2 = b[d + 2];
      const b3 = b[d + 3];
      const b4 = b[d + 4];
      info = {
        format: 'webp',
        width: 1 + (((b2 & 0x3f) << 8) | b1),
        height: 1 + (((b4 & 0x0f) << 10) | (b3 << 2) | ((b2 & 0xc0) >> 6)),
        hasAlpha: !!(b4 & 0x10),
      };
    } else if (type === 'ANMF') frames++;
    o = d + len + (len & 1);
  }
  if (info && info.animated) info.frames = frames || undefined;
  return info;
}

function readBmp(b: Uint8Array): ImageHeaderInfo | null {
  if (b.length < 30) return null;
  const headerSize = le32(b, 14);
  if (headerSize === 12) return { format: 'bmp', width: le16(b, 18), height: le16(b, 20), bitDepth: le16(b, 24) };
  const h = le32(b, 22) | 0;
  const info: ImageHeaderInfo = { format: 'bmp', width: le32(b, 18) | 0, height: Math.abs(h), bitDepth: le16(b, 28), hasAlpha: le16(b, 28) === 32 };
  if (b.length >= 42) {
    const ppm = le32(b, 38);
    if (ppm > 0) info.dpi = Math.round(ppm * 0.0254);
  }
  return info;
}

function readIco(b: Uint8Array): ImageHeaderInfo | null {
  const count = le16(b, 4);
  if (count < 1 || b.length < 6 + count * 16) return null;
  let best = { w: 0, h: 0, bpp: 0 };
  for (let i = 0; i < count; i++) {
    const e = 6 + i * 16;
    const w = b[e] || 256;
    const h = b[e + 1] || 256;
    if (w * h > best.w * best.h) best = { w, h, bpp: le16(b, e + 6) };
  }
  return { format: 'ico', width: best.w, height: best.h, bitDepth: best.bpp || undefined, icoImages: count, hasAlpha: best.bpp === 32 };
}

/** AVIF e HEIC: maior caixa "ispe" (a imagem principal; as menores são miniaturas). */
function readHeif(b: Uint8Array, format: 'avif' | 'heic'): ImageHeaderInfo | null {
  let best: { w: number; h: number } | null = null;
  const limit = Math.min(b.length - 16, 1 << 20);
  for (let i = 4; i < limit; i++) {
    if (b[i] === 0x69 && b[i + 1] === 0x73 && b[i + 2] === 0x70 && b[i + 3] === 0x65) {
      const w = be32(b, i + 8);
      const h = be32(b, i + 12);
      if (w > 0 && h > 0 && (!best || w * h > best.w * best.h)) best = { w, h };
    }
  }
  if (!best) return null;
  let orientation: number | undefined;
  const irot = findBox(b, 'irot', limit);
  if (irot >= 0) orientation = [1, 8, 3, 6][b[irot + 4] & 0x03];
  return { format, width: best.w, height: best.h, orientation: orientation === 1 ? undefined : orientation };
}

function findBox(b: Uint8Array, name: string, limit: number): number {
  const c = [...name].map((ch) => ch.charCodeAt(0));
  for (let i = 4; i < limit; i++) if (b[i] === c[0] && b[i + 1] === c[1] && b[i + 2] === c[2] && b[i + 3] === c[3]) return i;
  return -1;
}

function readTiff(b: Uint8Array): ImageHeaderInfo | null {
  const little = b[0] === 0x49;
  const u16 = (o: number) => (little ? le16(b, o) : be16(b, o));
  const u32 = (o: number) => (little ? le32(b, o) : be32(b, o));
  const ifd = u32(4);
  if (ifd + 2 > b.length) return null;
  const count = u16(ifd);
  let width = 0;
  let height = 0;
  let orientation: number | undefined;
  let bitDepth: number | undefined;
  for (let i = 0; i < count; i++) {
    const e = ifd + 2 + i * 12;
    if (e + 12 > b.length) break;
    const tag = u16(e);
    const type = u16(e + 2);
    const value = type === 3 ? u16(e + 8) : u32(e + 8);
    if (tag === 256) width = value;
    else if (tag === 257) height = value;
    else if (tag === 258 && u32(e + 4) === 1) bitDepth = value;
    else if (tag === 274) orientation = value >= 1 && value <= 8 ? value : undefined;
  }
  return width && height ? { format: 'tiff', width, height, orientation, bitDepth } : null;
}

/** Identifica o formato pelo conteúdo e lê as dimensões do cabeçalho. Retorna null se não reconhecer. */
export function readImageHeader(bytes: Uint8Array): ImageHeaderInfo | null {
  const b = bytes;
  if (b.length < 12) return null;
  try {
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return readPng(b);
    if (b[0] === 0xff && b[1] === 0xd8) return readJpeg(b);
    if (ascii(b, 0, 4) === 'GIF8') return readGif(b);
    if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return readWebp(b);
    if (b[0] === 0x42 && b[1] === 0x4d) return readBmp(b);
    if (b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0) return readIco(b);
    if (ascii(b, 4, 4) === 'ftyp') {
      const brands = ascii(b, 8, Math.min(32, b.length - 8));
      if (/avi[fs]/.test(brands)) return readHeif(b, 'avif');
      if (/hei[cxms]|hev[cx]|mif1/.test(brands)) return readHeif(b, 'heic');
      return null;
    }
    if ((b[0] === 0x49 && b[1] === 0x49 && b[2] === 42 && b[3] === 0) || (b[0] === 0x4d && b[1] === 0x4d && b[2] === 0 && b[3] === 42)) return readTiff(b);
  } catch {
    return null;
  }
  return null;
}

export const FORMAT_LABELS: Record<ImageFormat, string> = {
  png: 'PNG',
  jpeg: 'JPEG',
  gif: 'GIF',
  webp: 'WebP',
  bmp: 'BMP',
  ico: 'ICO',
  avif: 'AVIF',
  heic: 'HEIC',
  tiff: 'TIFF',
  svg: 'SVG',
};

/** Megapixels com uma casa decimal (ou duas abaixo de 1 MP). */
export function megapixels(width: number, height: number): string {
  const mp = (width * height) / 1e6;
  return mp >= 1 ? mp.toFixed(1).replace('.', ',') : mp.toFixed(2).replace('.', ',');
}

/** Tamanho de impressão em centímetros na resolução pedida. */
export function printSizeCm(width: number, height: number, dpi: number): { width: number; height: number } {
  const f = 2.54 / dpi;
  return { width: Math.round(width * f * 10) / 10, height: Math.round(height * f * 10) / 10 };
}

export type Orientation = 'retrato' | 'paisagem' | 'quadrada';

export function orientationOf(width: number, height: number): Orientation {
  return width === height ? 'quadrada' : width > height ? 'paisagem' : 'retrato';
}

export interface DimensionRow {
  name: string;
  format: string;
  width: number;
  height: number;
  ratio: string;
  megapixels: string;
  orientation: Orientation;
  bytes: number;
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV com separador ponto e vírgula (abre direto no Excel em português). */
export function dimensionsToCsv(rows: readonly DimensionRow[]): string {
  const head = ['arquivo', 'formato', 'largura', 'altura', 'proporcao', 'megapixels', 'orientacao', 'bytes'];
  const lines = rows.map((r) => [r.name, r.format, r.width, r.height, r.ratio, r.megapixels, r.orientation, r.bytes].map(csvCell).join(';'));
  return [head.join(';'), ...lines].join('\r\n');
}

export function dimensionsToJson(rows: readonly DimensionRow[]): string {
  return JSON.stringify(
    rows.map((r) => ({ arquivo: r.name, formato: r.format, largura: r.width, altura: r.height, proporcao: r.ratio, megapixels: Number(r.megapixels.replace(',', '.')), orientacao: r.orientation, bytes: r.bytes })),
    null,
    2,
  );
}

export interface DimensionSummary {
  count: number;
  minWidth: number;
  maxWidth: number;
  minHeight: number;
  maxHeight: number;
  byOrientation: Record<Orientation, number>;
  /** Proporções mais comuns, da mais frequente para a menos. */
  ratios: Array<{ ratio: string; count: number }>;
  sameSize: boolean;
}

export function summarizeDimensions(rows: readonly DimensionRow[]): DimensionSummary | null {
  if (rows.length === 0) return null;
  const byOrientation: Record<Orientation, number> = { retrato: 0, paisagem: 0, quadrada: 0 };
  const ratioCount = new Map<string, number>();
  for (const r of rows) {
    byOrientation[r.orientation]++;
    ratioCount.set(r.ratio, (ratioCount.get(r.ratio) ?? 0) + 1);
  }
  return {
    count: rows.length,
    minWidth: Math.min(...rows.map((r) => r.width)),
    maxWidth: Math.max(...rows.map((r) => r.width)),
    minHeight: Math.min(...rows.map((r) => r.height)),
    maxHeight: Math.max(...rows.map((r) => r.height)),
    byOrientation,
    ratios: [...ratioCount.entries()].map(([ratio, count]) => ({ ratio, count })).sort((a, b) => b.count - a.count),
    sameSize: rows.every((r) => r.width === rows[0].width && r.height === rows[0].height),
  };
}
