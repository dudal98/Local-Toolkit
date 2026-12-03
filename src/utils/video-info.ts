/**
 * Leitura da estrutura de arquivos MP4/MOV (ISO BMFF) em TypeScript puro: marca, duração,
 * data de criação e, por faixa, codec, resolução, quadros por segundo, idioma, taxa de
 * amostragem e bitrate. Lê só os cabeçalhos (ftyp + moov), sem carregar o vídeo inteiro.
 */

export interface Mp4Track {
  id: number;
  kind: 'video' | 'audio' | 'text' | 'other';
  handler: string;
  codec: string;
  codecLabel: string;
  width: number;
  height: number;
  durationSec: number;
  language: string;
  sampleCount: number;
  fps: number | null;
  sampleRate: number | null;
  channels: number | null;
  bytes: number;
  bitrateKbps: number | null;
}

export interface Mp4Info {
  brand: string;
  compatibleBrands: string[];
  durationSec: number;
  created: Date | null;
  tracks: Mp4Track[];
  /** Ordem das caixas de nível superior (ex.: ftyp, moov, mdat). */
  topLevel: string[];
  /** moov antes de mdat: o vídeo começa a tocar antes de baixar tudo. */
  fastStart: boolean;
}

const CODEC_LABELS: Record<string, string> = {
  avc1: 'H.264 / AVC',
  avc3: 'H.264 / AVC',
  hvc1: 'H.265 / HEVC',
  hev1: 'H.265 / HEVC',
  av01: 'AV1',
  vp08: 'VP8',
  vp09: 'VP9',
  mp4v: 'MPEG-4 Part 2',
  apcn: 'Apple ProRes 422',
  apch: 'Apple ProRes 422 HQ',
  apcs: 'Apple ProRes 422 LT',
  apco: 'Apple ProRes 422 Proxy',
  ap4h: 'Apple ProRes 4444',
  mp4a: 'AAC',
  Opus: 'Opus',
  'ac-3': 'Dolby Digital (AC-3)',
  'ec-3': 'Dolby Digital Plus (E-AC-3)',
  fLaC: 'FLAC',
  alac: 'Apple Lossless (ALAC)',
  '.mp3': 'MP3',
  lpcm: 'PCM',
  sowt: 'PCM',
  twos: 'PCM',
  tx3g: 'Legenda (3GPP Timed Text)',
  wvtt: 'Legenda (WebVTT)',
  c608: 'Closed captions (CEA-608)',
};

export function codecLabel(fourcc: string): string {
  return CODEC_LABELS[fourcc] ?? fourcc;
}

/** Segundos desde 1904-01-01 (época do QuickTime) → Date; 0 vira null. */
export function macTimeToDate(seconds: number): Date | null {
  if (!seconds) return null;
  const d = new Date((seconds - 2082844800) * 1000);
  return Number.isFinite(d.getTime()) && d.getUTCFullYear() > 1970 ? d : null;
}

interface Box {
  type: string;
  start: number;
  /** Início do conteúdo (depois do cabeçalho). */
  body: number;
  end: number;
}

const fourcc = (b: Uint8Array, o: number) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);

function readBoxes(b: Uint8Array, from: number, to: number): Box[] {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const out: Box[] = [];
  let o = from;
  while (o + 8 <= to) {
    let size = dv.getUint32(o);
    const type = fourcc(b, o + 4);
    let body = o + 8;
    if (size === 1) {
      if (o + 16 > to) break;
      size = Number(dv.getBigUint64(o + 8));
      body = o + 16;
    } else if (size === 0) size = to - o;
    if (size < body - o) break;
    const end = Math.min(o + size, to);
    out.push({ type, start: o, body, end });
    o += size;
  }
  return out;
}

const child = (b: Uint8Array, box: Box | undefined, type: string, skip = 0) => (box ? readBoxes(b, box.body + skip, box.end).find((x) => x.type === type) : undefined);

function language(code: number): string {
  if (!code || code === 0x7fff) return '';
  const s = String.fromCharCode(((code >> 10) & 31) + 0x60, ((code >> 5) & 31) + 0x60, (code & 31) + 0x60);
  return s === 'und' ? '' : s;
}

function parseTrack(b: Uint8Array, dv: DataView, trak: Box): Mp4Track {
  const t: Mp4Track = { id: 0, kind: 'other', handler: '', codec: '', codecLabel: '', width: 0, height: 0, durationSec: 0, language: '', sampleCount: 0, fps: null, sampleRate: null, channels: null, bytes: 0, bitrateKbps: null };
  const tkhd = child(b, trak, 'tkhd');
  if (tkhd) {
    const v = b[tkhd.body];
    t.id = dv.getUint32(tkhd.body + (v === 1 ? 20 : 12));
    const wOff = tkhd.body + (v === 1 ? 88 : 76);
    if (wOff + 8 <= tkhd.end) {
      t.width = Math.round(dv.getUint32(wOff) / 65536);
      t.height = Math.round(dv.getUint32(wOff + 4) / 65536);
    }
  }
  const mdia = child(b, trak, 'mdia');
  const mdhd = child(b, mdia, 'mdhd');
  let timescale = 0;
  if (mdhd) {
    const v = b[mdhd.body];
    const o = mdhd.body + (v === 1 ? 20 : 12);
    timescale = dv.getUint32(o);
    const dur = v === 1 ? Number(dv.getBigUint64(o + 4)) : dv.getUint32(o + 4);
    t.durationSec = timescale ? dur / timescale : 0;
    t.language = language(dv.getUint16(o + (v === 1 ? 12 : 8)));
  }
  const hdlr = child(b, mdia, 'hdlr');
  if (hdlr) {
    t.handler = fourcc(b, hdlr.body + 8);
    t.kind = t.handler === 'vide' ? 'video' : t.handler === 'soun' ? 'audio' : ['text', 'sbtl', 'subt', 'clcp'].includes(t.handler) ? 'text' : 'other';
  }
  const stbl = child(b, child(b, mdia, 'minf'), 'stbl');
  const stsd = child(b, stbl, 'stsd');
  if (stsd) {
    const entry = readBoxes(b, stsd.body + 8, stsd.end)[0];
    if (entry) {
      t.codec = entry.type;
      if (t.kind === 'audio' && entry.body + 28 <= entry.end) {
        t.channels = dv.getUint16(entry.body + 16);
        t.sampleRate = dv.getUint32(entry.body + 24) / 65536;
      }
      if (t.kind === 'video' && entry.body + 28 <= entry.end) {
        t.width ||= dv.getUint16(entry.body + 24);
        t.height ||= dv.getUint16(entry.body + 26);
      }
      // Perfil do H.264 (avc1.PPCCLL), como os navegadores esperam em canPlayType.
      if ((entry.type === 'avc1' || entry.type === 'avc3') && entry.body + 78 < entry.end) {
        const avcC = readBoxes(b, entry.body + 78, entry.end).find((x) => x.type === 'avcC');
        if (avcC) t.codec = `${entry.type}.${[1, 2, 3].map((i) => b[avcC.body + i].toString(16).padStart(2, '0')).join('')}`;
      }
    }
    t.codecLabel = codecLabel(t.codec.split('.')[0]);
  }
  const stts = child(b, stbl, 'stts');
  if (stts) {
    const n = dv.getUint32(stts.body + 4);
    let samples = 0;
    for (let i = 0; i < n && stts.body + 16 + i * 8 <= stts.end; i++) samples += dv.getUint32(stts.body + 8 + i * 8);
    t.sampleCount = samples;
    if (t.kind === 'video' && t.durationSec > 0 && samples > 0) t.fps = Math.round((samples / t.durationSec) * 100) / 100;
  }
  const stsz = child(b, stbl, 'stsz');
  if (stsz) {
    const size = dv.getUint32(stsz.body + 4);
    const count = dv.getUint32(stsz.body + 8);
    if (size) t.bytes = size * count;
    else for (let i = 0; i < count && stsz.body + 16 + i * 4 <= stsz.end; i++) t.bytes += dv.getUint32(stsz.body + 12 + i * 4);
    if (t.durationSec > 0 && t.bytes > 0) t.bitrateKbps = Math.round((t.bytes * 8) / t.durationSec / 1000);
  }
  return t;
}

/** Interpreta caixas de nível superior (o arquivo inteiro ou só ftyp + moov). */
export function parseMp4(bytes: Uint8Array, topLevel?: string[]): Mp4Info {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const top = readBoxes(bytes, 0, bytes.length);
  const order = topLevel ?? top.map((x) => x.type);
  const info: Mp4Info = { brand: '', compatibleBrands: [], durationSec: 0, created: null, tracks: [], topLevel: order, fastStart: false };
  const ftyp = top.find((x) => x.type === 'ftyp');
  if (ftyp) {
    info.brand = fourcc(bytes, ftyp.body).trim();
    for (let o = ftyp.body + 8; o + 4 <= ftyp.end; o += 4) {
      const c = fourcc(bytes, o).trim();
      if (c && !info.compatibleBrands.includes(c)) info.compatibleBrands.push(c);
    }
  }
  const moov = top.find((x) => x.type === 'moov');
  if (!moov) throw new Error('Não encontrei a caixa "moov": o arquivo não é MP4/MOV ou está incompleto.');
  const mvhd = child(bytes, moov, 'mvhd');
  if (mvhd) {
    const v = bytes[mvhd.body];
    const created = v === 1 ? Number(dv.getBigUint64(mvhd.body + 4)) : dv.getUint32(mvhd.body + 4);
    const o = mvhd.body + (v === 1 ? 20 : 12);
    const timescale = dv.getUint32(o);
    const dur = v === 1 ? Number(dv.getBigUint64(o + 4)) : dv.getUint32(o + 4);
    info.durationSec = timescale ? dur / timescale : 0;
    info.created = macTimeToDate(created);
  }
  info.tracks = readBoxes(bytes, moov.body, moov.end)
    .filter((x) => x.type === 'trak')
    .map((trak) => parseTrack(bytes, dv, trak));
  const iMoov = order.indexOf('moov');
  const iMdat = order.indexOf('mdat');
  info.fastStart = iMoov >= 0 && (iMdat < 0 || iMoov < iMdat);
  return info;
}

export type ContainerKind = 'mp4' | 'webm' | 'avi' | 'mpeg-ts' | 'unknown';

/** Identifica o contêiner pelos primeiros bytes. */
export function detectContainer(head: Uint8Array): ContainerKind {
  if (head.length >= 8 && ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(fourcc(head, 4))) return 'mp4';
  if (head.length >= 4 && head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return 'webm';
  if (head.length >= 12 && fourcc(head, 0) === 'RIFF' && fourcc(head, 8) === 'AVI ') return 'avi';
  if (head.length >= 189 && head[0] === 0x47 && head[188] === 0x47) return 'mpeg-ts';
  return 'unknown';
}

/** Percorre só os cabeçalhos das caixas do arquivo e lê ftyp + moov (até 64 MB). */
export async function readMp4Structure(file: Blob): Promise<Mp4Info> {
  const order: string[] = [];
  const keep: Uint8Array[] = [];
  let o = 0;
  while (o + 8 <= file.size && order.length < 1000) {
    const head = new Uint8Array(await file.slice(o, o + 16).arrayBuffer());
    const dv = new DataView(head.buffer);
    let size = dv.getUint32(0);
    const type = fourcc(head, 4);
    if (size === 1) size = Number(dv.getBigUint64(8));
    else if (size === 0) size = file.size - o;
    if (size < 8) break;
    order.push(type);
    if (type === 'ftyp' || type === 'moov') {
      if (size > 64 * 1024 * 1024) throw new Error('Cabeçalho do vídeo grande demais para ler.');
      keep.push(new Uint8Array(await file.slice(o, o + size).arrayBuffer()));
    }
    o += size;
  }
  const total = keep.reduce((s, k) => s + k.length, 0);
  const joined = new Uint8Array(total);
  let off = 0;
  for (const k of keep) {
    joined.set(k, off);
    off += k.length;
  }
  return parseMp4(joined, order);
}

/** Proporção reduzida (1920×1080 → 16:9). */
export function aspectRatio(w: number, h: number): string {
  if (!w || !h) return '—';
  const g = (a: number, b: number): number => (b ? g(b, a % b) : a);
  const d = g(w, h);
  const r = `${w / d}:${h / d}`;
  const known: Record<string, string> = { '64:27': '21:9 (64:27)', '43:18': '21:9 (43:18)', '8:5': '16:10' };
  return known[r] ?? r;
}

/** Rótulo de resolução (720p, 1080p, 4K…), pela menor dimensão. */
export function resolutionLabel(w: number, h: number): string {
  const s = Math.min(w, h);
  if (s >= 4320) return '8K';
  if (s >= 2160) return '4K UHD';
  if (s >= 1440) return '1440p (QHD)';
  if (s >= 1080) return '1080p (Full HD)';
  if (s >= 720) return '720p (HD)';
  if (s >= 480) return '480p (SD)';
  return s > 0 ? `${s}p` : '—';
}
