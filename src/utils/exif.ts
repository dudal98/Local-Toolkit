/**
 * Leitor de EXIF em TypeScript puro: JPEG (APP1), PNG (eXIf e tEXt/iTXt), WebP (chunk EXIF)
 * e TIFF. Só lê; nada é enviado.
 */

export type ExifValue = string | number | number[];

export interface ExifTag {
  ifd: 'IFD0' | 'EXIF' | 'GPS' | 'IFD1' | 'Interop' | 'PNG';
  id: number;
  name: string;
  value: ExifValue;
  display: string;
}

export interface GpsPosition {
  latitude: number;
  longitude: number;
  altitude?: number;
}

export interface ExifReport {
  format: 'jpeg' | 'png' | 'webp' | 'tiff' | 'desconhecido';
  tags: ExifTag[];
  gps: GpsPosition | null;
  hasThumbnail: boolean;
  /** Resumo em linguagem simples (câmera, data, exposição…). */
  summary: Array<[string, string]>;
  /** Itens que podem identificar a pessoa ou o lugar. */
  privacy: string[];
}

const IFD0_NAMES: Record<number, string> = {
  0x010e: 'ImageDescription', 0x010f: 'Make', 0x0110: 'Model', 0x0112: 'Orientation', 0x011a: 'XResolution', 0x011b: 'YResolution',
  0x0128: 'ResolutionUnit', 0x0131: 'Software', 0x0132: 'DateTime', 0x013b: 'Artist', 0x013c: 'HostComputer', 0x8298: 'Copyright',
  0x8769: 'ExifIFDPointer', 0x8825: 'GPSInfoIFDPointer', 0x0100: 'ImageWidth', 0x0101: 'ImageLength', 0x0213: 'YCbCrPositioning',
  0x0201: 'JPEGInterchangeFormat', 0x0202: 'JPEGInterchangeFormatLength', 0x0103: 'Compression', 0x9c9b: 'XPTitle', 0x9c9c: 'XPComment', 0x9c9d: 'XPAuthor', 0x9c9e: 'XPKeywords', 0x9c9f: 'XPSubject',
};

const EXIF_NAMES: Record<number, string> = {
  0x829a: 'ExposureTime', 0x829d: 'FNumber', 0x8822: 'ExposureProgram', 0x8827: 'ISOSpeedRatings', 0x9000: 'ExifVersion', 0x9003: 'DateTimeOriginal',
  0x9004: 'DateTimeDigitized', 0x9010: 'OffsetTime', 0x9011: 'OffsetTimeOriginal', 0x9201: 'ShutterSpeedValue', 0x9202: 'ApertureValue', 0x9204: 'ExposureBiasValue',
  0x9205: 'MaxApertureValue', 0x9207: 'MeteringMode', 0x9208: 'LightSource', 0x9209: 'Flash', 0x920a: 'FocalLength', 0x927c: 'MakerNote', 0x9286: 'UserComment',
  0x9290: 'SubSecTime', 0x9291: 'SubSecTimeOriginal', 0xa000: 'FlashpixVersion', 0xa001: 'ColorSpace', 0xa002: 'PixelXDimension', 0xa003: 'PixelYDimension',
  0xa005: 'InteroperabilityIFDPointer', 0xa217: 'SensingMethod', 0xa401: 'CustomRendered', 0xa402: 'ExposureMode', 0xa403: 'WhiteBalance', 0xa404: 'DigitalZoomRatio',
  0xa405: 'FocalLengthIn35mmFilm', 0xa406: 'SceneCaptureType', 0xa420: 'ImageUniqueID', 0xa430: 'CameraOwnerName', 0xa431: 'BodySerialNumber', 0xa432: 'LensSpecification',
  0xa433: 'LensMake', 0xa434: 'LensModel', 0xa435: 'LensSerialNumber',
};

const GPS_NAMES: Record<number, string> = {
  0x0000: 'GPSVersionID', 0x0001: 'GPSLatitudeRef', 0x0002: 'GPSLatitude', 0x0003: 'GPSLongitudeRef', 0x0004: 'GPSLongitude', 0x0005: 'GPSAltitudeRef',
  0x0006: 'GPSAltitude', 0x0007: 'GPSTimeStamp', 0x000c: 'GPSSpeedRef', 0x000d: 'GPSSpeed', 0x0010: 'GPSImgDirectionRef', 0x0011: 'GPSImgDirection',
  0x0012: 'GPSMapDatum', 0x001d: 'GPSDateStamp', 0x001b: 'GPSProcessingMethod',
};

export const TYPE_SIZES: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8 };

const ORIENTATION = ['', 'Normal', 'Espelhada na horizontal', 'Girada 180°', 'Espelhada na vertical', 'Espelhada e girada 90° (anti-horário)', 'Girada 90° (horário)', 'Espelhada e girada 90° (horário)', 'Girada 90° (anti-horário)'];
const EXPOSURE_PROGRAM = ['Não definido', 'Manual', 'Automático', 'Prioridade de abertura', 'Prioridade de velocidade', 'Criativo', 'Ação', 'Retrato', 'Paisagem'];
const METERING = ['Desconhecido', 'Média', 'Média ponderada ao centro', 'Pontual', 'Multipontual', 'Matricial', 'Parcial'];

class Reader {
  constructor(
    private view: DataView,
    private base: number,
    private little: boolean,
  ) {}
  u8(o: number) {
    return this.view.getUint8(this.base + o);
  }
  u16(o: number) {
    return this.view.getUint16(this.base + o, this.little);
  }
  u32(o: number) {
    return this.view.getUint32(this.base + o, this.little);
  }
  i32(o: number) {
    return this.view.getInt32(this.base + o, this.little);
  }
  get length() {
    return this.view.byteLength - this.base;
  }
}

function readValue(r: Reader, type: number, count: number, valueOffset: number): ExifValue | null {
  const size = (TYPE_SIZES[type] ?? 0) * count;
  if (!size) return null;
  const at = size <= 4 ? valueOffset : r.u32(valueOffset);
  if (at < 0 || at + size > r.length) return null;
  switch (type) {
    case 2: {
      let s = '';
      for (let i = 0; i < count; i++) {
        const c = r.u8(at + i);
        if (c === 0) break;
        s += String.fromCharCode(c);
      }
      return s.trim();
    }
    case 1:
    case 6:
    case 7: {
      const arr: number[] = [];
      for (let i = 0; i < Math.min(count, 4096); i++) arr.push(r.u8(at + i));
      return count === 1 ? arr[0] : arr;
    }
    case 3:
    case 8: {
      const arr: number[] = [];
      for (let i = 0; i < count; i++) arr.push(r.u16(at + i * 2));
      return count === 1 ? arr[0] : arr;
    }
    case 4:
    case 9: {
      const arr: number[] = [];
      for (let i = 0; i < count; i++) arr.push(type === 9 ? r.i32(at + i * 4) : r.u32(at + i * 4));
      return count === 1 ? arr[0] : arr;
    }
    case 5:
    case 10: {
      const arr: number[] = [];
      for (let i = 0; i < count; i++) {
        const num = type === 10 ? r.i32(at + i * 8) : r.u32(at + i * 8);
        const den = type === 10 ? r.i32(at + i * 8 + 4) : r.u32(at + i * 8 + 4);
        arr.push(den === 0 ? 0 : num / den);
      }
      return count === 1 ? arr[0] : arr;
    }
    default:
      return null;
  }
}

function decodeUcs2(bytes: number[]): string {
  let s = '';
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    const c = bytes[i] | (bytes[i + 1] << 8);
    if (c === 0) break;
    s += String.fromCharCode(c);
  }
  return s;
}

function readIfd(r: Reader, offset: number, ifd: ExifTag['ifd'], names: Record<number, string>, out: ExifTag[], depth = 0): number {
  if (offset <= 0 || offset + 2 > r.length || depth > 4) return 0;
  const n = r.u16(offset);
  if (n > 1000) return 0;
  for (let i = 0; i < n; i++) {
    const e = offset + 2 + i * 12;
    if (e + 12 > r.length) break;
    const id = r.u16(e);
    const type = r.u16(e + 2);
    const count = r.u32(e + 4);
    if (count > 1_000_000) continue;
    const raw = readValue(r, type, count, e + 8);
    if (raw === null) continue;
    let value = raw;
    if (id >= 0x9c9b && id <= 0x9c9f && Array.isArray(raw)) value = decodeUcs2(raw);
    if (id === 0x9286 && Array.isArray(raw)) value = String.fromCharCode(...raw.slice(8).filter((c) => c >= 32 && c < 127)).trim();
    if ((id === 0x9000 || id === 0xa000) && Array.isArray(raw)) value = String.fromCharCode(...raw);
    const name = names[id] ?? `Tag 0x${id.toString(16).padStart(4, '0')}`;
    if (id === 0x927c) value = `${count} bytes (dados do fabricante)`;
    out.push({ ifd, id, name, value, display: '' });
    if (ifd === 'IFD0' && id === 0x8769 && typeof raw === 'number') readIfd(r, raw, 'EXIF', EXIF_NAMES, out, depth + 1);
    if (ifd === 'IFD0' && id === 0x8825 && typeof raw === 'number') readIfd(r, raw, 'GPS', GPS_NAMES, out, depth + 1);
  }
  const next = offset + 2 + n * 12;
  return next + 4 <= r.length ? r.u32(next) : 0;
}

/** Lê um bloco TIFF ("II*\0" ou "MM\0*") a partir de `start`. */
export function parseTiff(bytes: Uint8Array, start = 0): ExifTag[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (start + 8 > bytes.length) return [];
  const order = view.getUint16(start);
  const little = order === 0x4949;
  if (!little && order !== 0x4d4d) return [];
  const r = new Reader(view, start, little);
  if (r.u16(2) !== 42) return [];
  const tags: ExifTag[] = [];
  const ifd1 = readIfd(r, r.u32(4), 'IFD0', IFD0_NAMES, tags);
  if (ifd1) readIfd(r, ifd1, 'IFD1', IFD0_NAMES, tags);
  return tags;
}

function findJpegExif(bytes: Uint8Array): number | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let i = 2;
  while (i + 4 < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1];
    if (marker === 0xda || marker === 0xd9) return null;
    const len = (bytes[i + 2] << 8) | bytes[i + 3];
    if (marker === 0xe1 && bytes[i + 4] === 0x45 && bytes[i + 5] === 0x78 && bytes[i + 6] === 0x69 && bytes[i + 7] === 0x66) return i + 10;
    i += 2 + len;
  }
  return null;
}

function pngChunks(bytes: Uint8Array): { tiff: number | null; text: Array<[string, string]> } {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let i = 8;
  let tiff: number | null = null;
  const text: Array<[string, string]> = [];
  const dec = new TextDecoder('latin1');
  const utf8 = new TextDecoder('utf-8');
  while (i + 12 <= bytes.length) {
    const len = view.getUint32(i);
    const type = String.fromCharCode(bytes[i + 4], bytes[i + 5], bytes[i + 6], bytes[i + 7]);
    const data = bytes.subarray(i + 8, i + 8 + len);
    if (type === 'eXIf') tiff = i + 8;
    if (type === 'tEXt') {
      const z = data.indexOf(0);
      if (z > 0) text.push([dec.decode(data.subarray(0, z)), dec.decode(data.subarray(z + 1))]);
    }
    if (type === 'iTXt') {
      const z = data.indexOf(0);
      // Só texto não comprimido (flag 0).
      if (z > 0 && data[z + 1] === 0) {
        let p = z + 3;
        p = data.indexOf(0, p) + 1; // idioma
        p = data.indexOf(0, p) + 1; // palavra-chave traduzida
        if (p > 0) text.push([dec.decode(data.subarray(0, z)), utf8.decode(data.subarray(p))]);
      }
    }
    if (type === 'IEND') break;
    i += 12 + len;
  }
  return { tiff, text };
}

function findWebpExif(bytes: Uint8Array): number | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let i = 12;
  while (i + 8 <= bytes.length) {
    const type = String.fromCharCode(bytes[i], bytes[i + 1], bytes[i + 2], bytes[i + 3]);
    const len = view.getUint32(i + 4, true);
    if (type === 'EXIF') {
      const s = i + 8;
      // Alguns arquivos trazem o prefixo "Exif\0\0".
      return bytes[s] === 0x45 && bytes[s + 1] === 0x78 ? s + 6 : s;
    }
    i += 8 + len + (len % 2);
  }
  return null;
}

function dms(v: ExifValue | undefined): number | null {
  if (!Array.isArray(v) || v.length < 3) return typeof v === 'number' ? v : null;
  return v[0] + v[1] / 60 + v[2] / 3600;
}

export function gpsFromTags(tags: readonly ExifTag[]): GpsPosition | null {
  const g = (name: string) => tags.find((t) => t.ifd === 'GPS' && t.name === name)?.value;
  const lat = dms(g('GPSLatitude'));
  const lon = dms(g('GPSLongitude'));
  if (lat === null || lon === null || (lat === 0 && lon === 0)) return null;
  const latitude = String(g('GPSLatitudeRef')).toUpperCase() === 'S' ? -lat : lat;
  const longitude = String(g('GPSLongitudeRef')).toUpperCase() === 'W' ? -lon : lon;
  const alt = g('GPSAltitude');
  const altitude = typeof alt === 'number' ? (g('GPSAltitudeRef') === 1 ? -alt : alt) : undefined;
  return { latitude: Number(latitude.toFixed(6)), longitude: Number(longitude.toFixed(6)), altitude };
}

export function formatExposure(seconds: number): string {
  if (seconds <= 0) return '—';
  if (seconds >= 1) return `${Number(seconds.toFixed(1)).toString().replace('.', ',')} s`;
  return `1/${Math.round(1 / seconds)} s`;
}

/** "2026:12:03 14:05:09" → "03/12/2026 14:05:09". */
export function formatExifDate(v: string): string {
  const m = v.match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}:\d{2}:\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}` : v;
}

export function formatDms(decimal: number, pos: string, neg: string): string {
  const abs = Math.abs(decimal);
  const d = Math.floor(abs);
  const mFloat = (abs - d) * 60;
  const m = Math.floor(mFloat);
  const s = (mFloat - m) * 60;
  return `${d}° ${m}′ ${s.toFixed(2).replace('.', ',')}″ ${decimal >= 0 ? pos : neg}`;
}

function display(t: ExifTag): string {
  const v = t.value;
  const n = typeof v === 'number' ? v : null;
  switch (t.name) {
    case 'Orientation':
      return n !== null ? ORIENTATION[n] ?? String(n) : String(v);
    case 'ExposureTime':
      return n !== null ? formatExposure(n) : String(v);
    case 'FNumber':
      return n !== null ? `f/${Number(n.toFixed(1))}` : String(v);
    case 'FocalLength':
      return n !== null ? `${Number(n.toFixed(1))} mm` : String(v);
    case 'ExposureProgram':
      return n !== null ? EXPOSURE_PROGRAM[n] ?? String(n) : String(v);
    case 'MeteringMode':
      return n !== null ? (n === 255 ? 'Outro' : METERING[n] ?? String(n)) : String(v);
    case 'Flash':
      return n !== null ? (n & 1 ? 'Disparou' : 'Não disparou') : String(v);
    case 'ColorSpace':
      return n === 1 ? 'sRGB' : n === 65535 ? 'Não calibrado' : String(v);
    case 'ExposureBiasValue':
      return n !== null ? `${n > 0 ? '+' : ''}${Number(n.toFixed(2))} EV` : String(v);
    case 'DateTime':
    case 'DateTimeOriginal':
    case 'DateTimeDigitized':
      return formatExifDate(String(v));
    case 'GPSLatitude':
    case 'GPSLongitude':
      return Array.isArray(v) ? v.map((x) => Number(x.toFixed(4))).join(', ') : String(v);
    default:
      if (Array.isArray(v)) return v.length > 16 ? `${v.length} valores` : v.map((x) => (Number.isInteger(x) ? x : Number(x.toFixed(4)))).join(', ');
      if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(Number(v.toFixed(4)));
      return v;
  }
}

export function readExif(bytes: Uint8Array): ExifReport {
  let format: ExifReport['format'] = 'desconhecido';
  let tags: ExifTag[] = [];
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    format = 'jpeg';
    const at = findJpegExif(bytes);
    if (at !== null) tags = parseTiff(bytes, at);
  } else if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    format = 'png';
    const { tiff, text } = pngChunks(bytes);
    if (tiff !== null) tags = parseTiff(bytes, tiff);
    text.forEach(([k, v], i) => tags.push({ ifd: 'PNG', id: i, name: k, value: v.length > 2000 ? `${v.slice(0, 2000)}…` : v, display: '' }));
  } else if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[8] === 0x57 && bytes[9] === 0x45) {
    format = 'webp';
    const at = findWebpExif(bytes);
    if (at !== null) tags = parseTiff(bytes, at);
  } else if ((bytes[0] === 0x49 && bytes[1] === 0x49) || (bytes[0] === 0x4d && bytes[1] === 0x4d)) {
    format = 'tiff';
    tags = parseTiff(bytes, 0);
  }
  for (const t of tags) t.display = display(t);

  const get = (name: string) => tags.find((t) => t.name === name && t.ifd !== 'IFD1');
  const gps = gpsFromTags(tags);
  const summary: Array<[string, string]> = [];
  const camera = [get('Make')?.display, get('Model')?.display].filter(Boolean).join(' ').replace(/^(\S+) \1 /i, '$1 ');
  if (camera) summary.push(['Câmera ou celular', camera]);
  const lens = get('LensModel')?.display;
  if (lens) summary.push(['Lente', lens]);
  const date = get('DateTimeOriginal') ?? get('DateTime');
  if (date) summary.push(['Data da foto', date.display + (get('OffsetTimeOriginal') ? ` (UTC${get('OffsetTimeOriginal')!.display})` : '')]);
  const expo = [get('ExposureTime')?.display, get('FNumber')?.display, get('ISOSpeedRatings') ? `ISO ${get('ISOSpeedRatings')!.display}` : '', get('FocalLength')?.display].filter(Boolean).join(' · ');
  if (expo) summary.push(['Exposição', expo]);
  const w = get('PixelXDimension') ?? get('ImageWidth');
  const h = get('PixelYDimension') ?? get('ImageLength');
  if (w && h) summary.push(['Dimensões gravadas', `${w.display} × ${h.display}`]);
  const orient = get('Orientation');
  if (orient) summary.push(['Orientação', orient.display]);
  const sw = get('Software');
  if (sw) summary.push(['Software', sw.display]);
  if (gps) summary.push(['Localização', `${formatDms(gps.latitude, 'N', 'S')}, ${formatDms(gps.longitude, 'L', 'O')}${gps.altitude !== undefined ? ` · ${Math.round(gps.altitude)} m` : ''}`]);

  const privacy: string[] = [];
  if (gps) privacy.push('Coordenadas GPS de onde a foto foi tirada');
  if (get('BodySerialNumber') || get('LensSerialNumber')) privacy.push('Número de série da câmera ou da lente');
  if (get('Artist') || get('XPAuthor') || get('CameraOwnerName')) privacy.push('Nome do autor ou dono da câmera');
  if (date) privacy.push('Data e hora exatas');
  if (camera) privacy.push('Modelo do aparelho');
  if (get('ImageUniqueID')) privacy.push('Identificador único da imagem');

  return { format, tags, gps, hasThumbnail: tags.some((t) => t.ifd === 'IFD1' && t.name === 'JPEGInterchangeFormat'), summary, privacy };
}
