/**
 * Leitura e gravação de metadados (tags) de áudio, 100% no navegador e sem dependências.
 *
 * - MP3: lê ID3v2.2/2.3/2.4 e ID3v1; grava ID3v2.3 (texto em UTF-16, o formato que o
 *   Windows Explorer, iTunes e celulares leem sem problema). Quadros que a ferramenta não
 *   edita (letras, BPM, etc.) são preservados. A tag ID3v1 antiga no fim do arquivo é removida
 *   para não contradizer a nova.
 * - FLAC: lê e grava os comentários Vorbis e o bloco PICTURE; os demais blocos são mantidos.
 *
 * O áudio em si nunca é reprocessado: só o cabeçalho de metadados muda.
 */

export type AudioTagFormat = 'mp3' | 'flac';

export interface AudioCover {
  mime: string;
  data: Uint8Array;
}

export interface AudioTags {
  title: string;
  artist: string;
  album: string;
  albumArtist: string;
  /** AAAA, AAAA-MM ou AAAA-MM-DD. */
  date: string;
  /** "3" ou "3/12". */
  track: string;
  /** "1" ou "1/2". */
  disc: string;
  genre: string;
  composer: string;
  comment: string;
}

export const EMPTY_TAGS: AudioTags = {
  title: '',
  artist: '',
  album: '',
  albumArtist: '',
  date: '',
  track: '',
  disc: '',
  genre: '',
  composer: '',
  comment: '',
};

export const TAG_FIELDS: ReadonlyArray<keyof AudioTags> = [
  'title',
  'artist',
  'album',
  'albumArtist',
  'date',
  'track',
  'disc',
  'genre',
  'composer',
  'comment',
];

export interface ParsedAudio {
  format: AudioTagFormat;
  tags: AudioTags;
  cover: AudioCover | null;
}

/** Instrução de capa ao gravar: manter a atual, trocar por outra ou remover. */
export type CoverChange = { kind: 'keep' } | { kind: 'set'; cover: AudioCover } | { kind: 'remove' };

// ---------------------------------------------------------------------------
// Utilidades de bytes e texto
// ---------------------------------------------------------------------------

const ascii = (b: Uint8Array, start: number, len: number) => String.fromCharCode(...b.subarray(start, start + len));
const syncsafe = (b: Uint8Array, o: number) => ((b[o]! & 0x7f) << 21) | ((b[o + 1]! & 0x7f) << 14) | ((b[o + 2]! & 0x7f) << 7) | (b[o + 3]! & 0x7f);
const be32 = (b: Uint8Array, o: number) => ((b[o]! << 24) >>> 0) + (b[o + 1]! << 16) + (b[o + 2]! << 8) + b[o + 3]!;
const be24 = (b: Uint8Array, o: number) => (b[o]! << 16) + (b[o + 1]! << 8) + b[o + 2]!;
const le32 = (b: Uint8Array, o: number) => b[o]! + (b[o + 1]! << 8) + (b[o + 2]! << 16) + ((b[o + 3]! << 24) >>> 0);

function concat(parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

function u32be(n: number): Uint8Array {
  return new Uint8Array([(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]);
}
function u32le(n: number): Uint8Array {
  return new Uint8Array([n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff]);
}
function u24be(n: number): Uint8Array {
  return new Uint8Array([(n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]);
}
function syncsafeBytes(n: number): Uint8Array {
  return new Uint8Array([(n >>> 21) & 0x7f, (n >>> 14) & 0x7f, (n >>> 7) & 0x7f, n & 0x7f]);
}

const utf8 = new TextEncoder();
const latin1Decoder = new TextDecoder('latin1');
const utf8Decoder = new TextDecoder('utf-8');

function decodeUtf16(b: Uint8Array, bigEndianDefault: boolean): string {
  let le = !bigEndianDefault;
  let start = 0;
  if (b.length >= 2 && b[0] === 0xff && b[1] === 0xfe) {
    le = true;
    start = 2;
  } else if (b.length >= 2 && b[0] === 0xfe && b[1] === 0xff) {
    le = false;
    start = 2;
  }
  let s = '';
  for (let i = start; i + 1 < b.length; i += 2) s += String.fromCharCode(le ? b[i]! | (b[i + 1]! << 8) : (b[i]! << 8) | b[i + 1]!);
  return s;
}

/** Decodifica texto ID3 segundo o byte de codificação (0 Latin-1, 1 UTF-16 com BOM, 2 UTF-16BE, 3 UTF-8). */
function decodeId3Text(enc: number, b: Uint8Array): string {
  const s = enc === 1 ? decodeUtf16(b, false) : enc === 2 ? decodeUtf16(b, true) : enc === 3 ? utf8Decoder.decode(b) : latin1Decoder.decode(b);
  // Vários valores são separados por \0; mostramos o primeiro… e o restante unido por "; ".
  return s.split('\0').filter(Boolean).join('; ').trim();
}

/** Posição do fim de uma string terminada em zero, a partir de `start`. */
function findTerminator(b: Uint8Array, start: number, enc: number): number {
  if (enc === 1 || enc === 2) {
    for (let i = start; i + 1 < b.length; i += 2) if (b[i] === 0 && b[i + 1] === 0) return i;
    return b.length;
  }
  const i = b.indexOf(0, start);
  return i < 0 ? b.length : i;
}

/** Texto em UTF-16LE com BOM (codificação 1 do ID3v2.3). */
function encodeUtf16(s: string): Uint8Array {
  const out = new Uint8Array(2 + s.length * 2);
  out[0] = 0xff;
  out[1] = 0xfe;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    out[2 + i * 2] = c & 0xff;
    out[3 + i * 2] = c >>> 8;
  }
  return out;
}

const isLatin1 = (s: string) => /^[\x20-\x7e]*$/.test(s);

/** Codifica texto ID3v2.3: ASCII puro em Latin-1 (mais compatível), o resto em UTF-16. */
function encodeId3Text(s: string): { enc: number; bytes: Uint8Array } {
  if (isLatin1(s)) return { enc: 0, bytes: utf8.encode(s) };
  return { enc: 1, bytes: encodeUtf16(s) };
}

export function detectAudioTagFormat(head: Uint8Array, name = ''): AudioTagFormat | null {
  if (head.length >= 4 && ascii(head, 0, 4) === 'fLaC') return 'flac';
  if (head.length >= 3 && ascii(head, 0, 3) === 'ID3') {
    // FLAC com ID3 na frente (raro, mas existe).
    const end = 10 + syncsafe(head, 6);
    if (head.length >= end + 4 && ascii(head, end, 4) === 'fLaC') return 'flac';
    return /\.flac$/i.test(name) ? 'flac' : 'mp3';
  }
  if (head.length >= 2 && head[0] === 0xff && (head[1]! & 0xe0) === 0xe0) return 'mp3';
  if (/\.mp3$/i.test(name)) return 'mp3';
  if (/\.flac$/i.test(name)) return 'flac';
  return null;
}

/** Detecta JPEG/PNG/GIF/WebP pelos bytes iniciais. */
export function imageMime(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif';
  if (b.length > 11 && ascii(b, 8, 4) === 'WEBP') return 'image/webp';
  return 'image/jpeg';
}

// ---------------------------------------------------------------------------
// ID3v2
// ---------------------------------------------------------------------------

interface Id3Frame {
  id: string;
  /** Conteúdo já sem "unsynchronisation" e no formato v2.3/v2.4 (não v2.2). */
  data: Uint8Array;
  flags: number;
}

interface Id3Info {
  /** Tamanho total da tag no início do arquivo (cabeçalho + corpo + rodapé). */
  size: number;
  version: number;
  frames: Id3Frame[];
}

function removeUnsync(b: Uint8Array): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < b.length; i++) {
    out.push(b[i]!);
    if (b[i] === 0xff && b[i + 1] === 0x00) i++;
  }
  return new Uint8Array(out);
}

/** Nomes de quadros v2.2 (3 letras) para os equivalentes v2.3. */
const V22_TO_V23: Record<string, string> = {
  TT2: 'TIT2',
  TP1: 'TPE1',
  TP2: 'TPE2',
  TAL: 'TALB',
  TYE: 'TYER',
  TDA: 'TDAT',
  TRK: 'TRCK',
  TPA: 'TPOS',
  TCO: 'TCON',
  TCM: 'TCOM',
  COM: 'COMM',
  PIC: 'APIC',
};

function readId3v2(b: Uint8Array): Id3Info | null {
  if (b.length < 10 || ascii(b, 0, 3) !== 'ID3') return null;
  const version = b[3]!;
  const flags = b[5]!;
  const bodySize = syncsafe(b, 6);
  const size = 10 + bodySize + (version === 4 && flags & 0x10 ? 10 : 0);
  let body = b.subarray(10, Math.min(b.length, 10 + bodySize));
  if (flags & 0x80 && version < 4) body = removeUnsync(body);
  let o = 0;
  if (flags & 0x40 && version >= 3) {
    // Cabeçalho estendido: v2.3 tamanho sem contar os 4 bytes; v2.4 syncsafe incluindo.
    o = version === 4 ? syncsafe(body, 0) : be32(body, 0) + 4;
  }
  const frames: Id3Frame[] = [];
  const idLen = version === 2 ? 3 : 4;
  const headLen = version === 2 ? 6 : 10;
  while (o + headLen <= body.length) {
    const id = ascii(body, o, idLen);
    if (!/^[A-Z0-9]+$/.test(id)) break; // chegou ao preenchimento (zeros)
    const fsize = version === 2 ? be24(body, o + 3) : version === 4 ? syncsafe(body, o + 4) : be32(body, o + 4);
    const fflags = version === 2 ? 0 : (body[o + 8]! << 8) | body[o + 9]!;
    const start = o + headLen;
    if (fsize <= 0 || start + fsize > body.length) break;
    let data = body.subarray(start, start + fsize);
    if (version === 4) {
      // v2.4: bit 1 = unsynchronisation por quadro, bit 0 = indicador de tamanho (4 bytes extras).
      if (fflags & 0x0001) data = data.subarray(4);
      if (fflags & 0x0002) data = removeUnsync(data);
    }
    const compressedOrEncrypted = version === 3 ? fflags & 0x00c0 : version === 4 ? fflags & 0x000c : 0;
    let frameId = id;
    if (version === 2) {
      frameId = V22_TO_V23[id] ?? '';
      if (frameId === 'APIC') {
        // PIC v2.2: enc, formato de 3 letras (JPG/PNG), tipo, descrição, dados.
        const fmt = ascii(data, 1, 3).toUpperCase();
        const mime = fmt === 'PNG' ? 'image/png' : 'image/jpeg';
        data = concat([data.subarray(0, 1), utf8.encode(mime), new Uint8Array([0]), data.subarray(4)]);
      }
    }
    if (frameId && !compressedOrEncrypted) frames.push({ id: frameId, data: new Uint8Array(data), flags: version === 3 ? fflags & 0xe000 : 0 });
    o = start + fsize;
  }
  return { size, version, frames };
}

function textFrame(frames: Id3Frame[], id: string): string {
  const f = frames.find((x) => x.id === id);
  return f && f.data.length > 1 ? decodeId3Text(f.data[0]!, f.data.subarray(1)) : '';
}

function parseComm(data: Uint8Array): { description: string; text: string } {
  const enc = data[0]!;
  const descEnd = findTerminator(data, 4, enc);
  const step = enc === 1 || enc === 2 ? 2 : 1;
  return {
    description: decodeId3Text(enc, data.subarray(4, descEnd)),
    text: decodeId3Text(enc, data.subarray(descEnd + step)),
  };
}

function parseApic(data: Uint8Array): { type: number; cover: AudioCover } | null {
  const enc = data[0]!;
  const mimeEnd = data.indexOf(0, 1);
  if (mimeEnd < 0) return null;
  let mime = latin1Decoder.decode(data.subarray(1, mimeEnd)).toLowerCase();
  const type = data[mimeEnd + 1] ?? 0;
  const descEnd = findTerminator(data, mimeEnd + 2, enc);
  const step = enc === 1 || enc === 2 ? 2 : 1;
  const img = data.subarray(descEnd + step);
  if (!img.length) return null;
  if (!mime.includes('/')) mime = imageMime(img);
  return { type, cover: { mime, data: new Uint8Array(img) } };
}

/** "(17)Rock" ou "(17)" → nome do gênero; texto livre passa direto. */
function cleanGenre(g: string): string {
  const m = /^\((\d+)\)(.*)$/.exec(g);
  if (m) return m[2]?.trim() || ID3V1_GENRES[Number(m[1])] || g;
  if (/^\d+$/.test(g)) return ID3V1_GENRES[Number(g)] ?? g;
  return g;
}

function dateFromId3(frames: Id3Frame[]): string {
  const tdrc = textFrame(frames, 'TDRC') || textFrame(frames, 'TDRL') || textFrame(frames, 'TDOR');
  if (tdrc) return tdrc.slice(0, 10);
  const year = textFrame(frames, 'TYER') || textFrame(frames, 'TORY');
  const tdat = textFrame(frames, 'TDAT'); // DDMM
  if (year && /^\d{4}$/.test(tdat)) return `${year}-${tdat.slice(2, 4)}-${tdat.slice(0, 2)}`;
  return year;
}

function readId3v1(b: Uint8Array): AudioTags | null {
  if (b.length < 128) return null;
  const t = b.subarray(b.length - 128);
  if (ascii(t, 0, 3) !== 'TAG') return null;
  const str = (s: number, l: number) => latin1Decoder.decode(t.subarray(s, s + l)).replace(/\0.*$/s, '').trim();
  const hasTrack = t[125] === 0 && t[126] !== 0;
  return {
    ...EMPTY_TAGS,
    title: str(3, 30),
    artist: str(33, 30),
    album: str(63, 30),
    date: str(93, 4),
    comment: str(97, hasTrack ? 28 : 30),
    track: hasTrack ? String(t[126]) : '',
    genre: ID3V1_GENRES[t[127]!] ?? '',
  };
}

function parseMp3(b: Uint8Array): ParsedAudio {
  const id3 = readId3v2(b);
  const v1 = readId3v1(b);
  const tags: AudioTags = { ...EMPTY_TAGS };
  let cover: AudioCover | null = null;
  if (id3) {
    const f = id3.frames;
    tags.title = textFrame(f, 'TIT2');
    tags.artist = textFrame(f, 'TPE1');
    tags.album = textFrame(f, 'TALB');
    tags.albumArtist = textFrame(f, 'TPE2');
    tags.date = dateFromId3(f);
    tags.track = textFrame(f, 'TRCK');
    tags.disc = textFrame(f, 'TPOS');
    tags.genre = cleanGenre(textFrame(f, 'TCON'));
    tags.composer = textFrame(f, 'TCOM');
    const comms = f.filter((x) => x.id === 'COMM').map((x) => parseComm(x.data));
    tags.comment = (comms.find((c) => !c.description) ?? comms[0])?.text ?? '';
    const pics = f.filter((x) => x.id === 'APIC').map((x) => parseApic(x.data)).filter((x): x is NonNullable<typeof x> => x !== null);
    cover = (pics.find((p) => p.type === 3) ?? pics[0])?.cover ?? null;
  }
  // Campos vazios no ID3v2 podem vir do ID3v1.
  if (v1) for (const k of TAG_FIELDS) if (!tags[k] && v1[k]) tags[k] = v1[k];
  return { format: 'mp3', tags, cover };
}

/** Quadros que a ferramenta reescreve (os demais são preservados). */
const MANAGED_ID3 = new Set([
  'TIT2', 'TPE1', 'TALB', 'TPE2', 'TYER', 'TDAT', 'TDRC', 'TDRL', 'TORY', 'TRCK', 'TPOS', 'TCON', 'TCOM', 'COMM', 'APIC',
  // Quadros exclusivos da v2.4, inválidos numa tag v2.3.
  'TDOR', 'TDEN', 'TDTG', 'TSST', 'TMOO', 'TPRO', 'TSOA', 'TSOP', 'TSOT', 'TIPL', 'TMCL', 'SEEK', 'ASPI', 'RVA2', 'EQU2', 'SIGN',
]);

function id3Frame(id: string, data: Uint8Array, flags = 0): Uint8Array {
  return concat([utf8.encode(id), u32be(data.length), new Uint8Array([(flags >>> 8) & 0xff, flags & 0xff]), data]);
}

function id3TextFrame(id: string, value: string): Uint8Array {
  const { enc, bytes } = encodeId3Text(value);
  return id3Frame(id, concat([new Uint8Array([enc]), bytes]));
}

function buildId3v23(tags: AudioTags, cover: AudioCover | null, preserved: Id3Frame[]): Uint8Array {
  const frames: Uint8Array[] = [];
  const text: Array<[string, string]> = [
    ['TIT2', tags.title],
    ['TPE1', tags.artist],
    ['TALB', tags.album],
    ['TPE2', tags.albumArtist],
    ['TRCK', tags.track],
    ['TPOS', tags.disc],
    ['TCON', tags.genre],
    ['TCOM', tags.composer],
  ];
  for (const [id, v] of text) if (v.trim()) frames.push(id3TextFrame(id, v.trim()));
  const date = tags.date.trim();
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(date);
  if (m) {
    frames.push(id3TextFrame('TYER', m[1]!));
    if (m[2] && m[3]) frames.push(id3TextFrame('TDAT', `${m[3]}${m[2]}`));
  } else if (date) {
    frames.push(id3TextFrame('TYER', date));
  }
  if (tags.comment.trim()) {
    const { enc, bytes } = encodeId3Text(tags.comment.trim());
    const empty = enc === 1 ? new Uint8Array([0xff, 0xfe, 0, 0]) : new Uint8Array([0]);
    frames.push(id3Frame('COMM', concat([new Uint8Array([enc]), utf8.encode('por'), empty, bytes])));
  }
  if (cover) {
    frames.push(id3Frame('APIC', concat([new Uint8Array([0]), utf8.encode(cover.mime), new Uint8Array([0, 3, 0]), cover.data])));
  }
  for (const f of preserved) {
    if (MANAGED_ID3.has(f.id)) continue;
    if (f.id.startsWith('T') && f.data.length > 0 && f.data[0] === 3) {
      // UTF-8 (só existe na v2.4): reescreve em UTF-16 para continuar válido na v2.3.
      const value = utf8Decoder.decode(f.data.subarray(1)).replace(/\0+$/, '');
      if (f.id === 'TXXX') {
        const [desc = '', val = ''] = value.split('\0');
        frames.push(id3Frame('TXXX', concat([new Uint8Array([1]), encodeUtf16(desc), new Uint8Array([0, 0]), encodeUtf16(val)])));
      } else {
        frames.push(id3Frame(f.id, concat([new Uint8Array([1]), encodeUtf16(value.split('\0').join('/'))])));
      }
      continue;
    }
    frames.push(id3Frame(f.id, f.data, f.flags));
  }
  const body = concat(frames);
  // 1 KB de preenchimento: editores podem regravar a tag sem mover o áudio.
  const padding = new Uint8Array(1024);
  const header = concat([utf8.encode('ID3'), new Uint8Array([3, 0, 0]), syncsafeBytes(body.length + padding.length)]);
  return concat([header, body, padding]);
}

function writeMp3(b: Uint8Array, tags: AudioTags, coverChange: CoverChange): Uint8Array<ArrayBuffer> {
  const id3 = readId3v2(b);
  // Algumas ferramentas gravam mais de uma tag seguida: remove todas.
  let start = 0;
  let info = id3;
  const preserved: Id3Frame[] = [];
  while (info) {
    preserved.push(...info.frames);
    start += info.size;
    info = readId3v2(b.subarray(start));
  }
  let end = b.length;
  if (end - start >= 128 && ascii(b, end - 128, 3) === 'TAG') end -= 128;
  const existingCover = parseMp3(b).cover;
  const cover = coverChange.kind === 'set' ? coverChange.cover : coverChange.kind === 'remove' ? null : existingCover;
  return concat([buildId3v23(tags, cover, preserved), b.subarray(start, end)]);
}

// ---------------------------------------------------------------------------
// FLAC
// ---------------------------------------------------------------------------

interface FlacBlock {
  type: number;
  data: Uint8Array;
}

function readFlac(b: Uint8Array): { audioStart: number; blocks: FlacBlock[] } {
  let o = 0;
  if (ascii(b, 0, 3) === 'ID3') o = 10 + syncsafe(b, 6);
  if (ascii(b, o, 4) !== 'fLaC') throw new Error('Arquivo FLAC inválido.');
  o += 4;
  const blocks: FlacBlock[] = [];
  for (;;) {
    if (o + 4 > b.length) throw new Error('Arquivo FLAC incompleto.');
    const last = (b[o]! & 0x80) !== 0;
    const type = b[o]! & 0x7f;
    const len = be24(b, o + 1);
    blocks.push({ type, data: b.subarray(o + 4, o + 4 + len) });
    o += 4 + len;
    if (last) break;
  }
  return { audioStart: o, blocks };
}

const VORBIS_KEYS: Record<keyof AudioTags, string> = {
  title: 'TITLE',
  artist: 'ARTIST',
  album: 'ALBUM',
  albumArtist: 'ALBUMARTIST',
  date: 'DATE',
  track: 'TRACKNUMBER',
  disc: 'DISCNUMBER',
  genre: 'GENRE',
  composer: 'COMPOSER',
  comment: 'COMMENT',
};
const VORBIS_ALIASES: Record<string, keyof AudioTags> = { 'ALBUM ARTIST': 'albumArtist', DESCRIPTION: 'comment', YEAR: 'date' };

function parseVorbis(data: Uint8Array): { vendor: string; comments: Array<[string, string]> } {
  let o = 0;
  const vlen = le32(data, o);
  const vendor = utf8Decoder.decode(data.subarray(4, 4 + vlen));
  o = 4 + vlen;
  const n = le32(data, o);
  o += 4;
  const comments: Array<[string, string]> = [];
  for (let i = 0; i < n && o + 4 <= data.length; i++) {
    const len = le32(data, o);
    const s = utf8Decoder.decode(data.subarray(o + 4, o + 4 + len));
    o += 4 + len;
    const eq = s.indexOf('=');
    if (eq > 0) comments.push([s.slice(0, eq), s.slice(eq + 1)]);
  }
  return { vendor, comments };
}

function parseFlacPicture(d: Uint8Array): { type: number; cover: AudioCover } | null {
  const type = be32(d, 0);
  const mlen = be32(d, 4);
  const mime = latin1Decoder.decode(d.subarray(8, 8 + mlen));
  let o = 8 + mlen;
  const dlen = be32(d, o);
  o += 4 + dlen + 16;
  const len = be32(d, o);
  const img = d.subarray(o + 4, o + 4 + len);
  if (!img.length) return null;
  return { type, cover: { mime: mime.includes('/') ? mime : imageMime(img), data: new Uint8Array(img) } };
}

function parseFlac(b: Uint8Array): ParsedAudio {
  const { blocks } = readFlac(b);
  const tags: AudioTags = { ...EMPTY_TAGS };
  const vc = blocks.find((x) => x.type === 4);
  if (vc) {
    const byKey = new Map<keyof AudioTags, string[]>();
    for (const [k, v] of parseVorbis(vc.data).comments) {
      const up = k.toUpperCase();
      const field = (Object.keys(VORBIS_KEYS) as Array<keyof AudioTags>).find((f) => VORBIS_KEYS[f] === up) ?? VORBIS_ALIASES[up];
      if (field) byKey.set(field, [...(byKey.get(field) ?? []), v]);
    }
    for (const [f, vals] of byKey) tags[f] = vals.join('; ');
    // TRACKTOTAL / DISCTOTAL viram "3/12".
    const comments = parseVorbis(vc.data).comments;
    const total = (key: string) => comments.find(([k]) => k.toUpperCase() === key)?.[1];
    const tt = total('TRACKTOTAL') ?? total('TOTALTRACKS');
    if (tags.track && tt && !tags.track.includes('/')) tags.track = `${tags.track}/${tt}`;
    const dt = total('DISCTOTAL') ?? total('TOTALDISCS');
    if (tags.disc && dt && !tags.disc.includes('/')) tags.disc = `${tags.disc}/${dt}`;
  }
  const pics = blocks.filter((x) => x.type === 6).map((x) => parseFlacPicture(x.data)).filter((x): x is NonNullable<typeof x> => x !== null);
  const cover = (pics.find((p) => p.type === 3) ?? pics[0])?.cover ?? null;
  return { format: 'flac', tags, cover };
}

function buildVorbis(vendor: string, tags: AudioTags, others: Array<[string, string]>): Uint8Array {
  const entries: string[] = [];
  for (const f of TAG_FIELDS) {
    const v = tags[f].trim();
    if (!v) continue;
    if ((f === 'track' || f === 'disc') && v.includes('/')) {
      const [n, t] = v.split('/');
      entries.push(`${VORBIS_KEYS[f]}=${n!.trim()}`);
      if (t?.trim()) entries.push(`${f === 'track' ? 'TRACKTOTAL' : 'DISCTOTAL'}=${t.trim()}`);
    } else {
      entries.push(`${VORBIS_KEYS[f]}=${v}`);
    }
  }
  const managed = new Set([...Object.values(VORBIS_KEYS), ...Object.keys(VORBIS_ALIASES), 'TRACKTOTAL', 'TOTALTRACKS', 'DISCTOTAL', 'TOTALDISCS']);
  for (const [k, v] of others) if (!managed.has(k.toUpperCase())) entries.push(`${k}=${v}`);
  const parts: Uint8Array[] = [];
  const vb = utf8.encode(vendor || 'Local Toolkit');
  parts.push(u32le(vb.length), vb, u32le(entries.length));
  for (const e of entries) {
    const eb = utf8.encode(e);
    parts.push(u32le(eb.length), eb);
  }
  return concat(parts);
}

function buildFlacPicture(cover: AudioCover): Uint8Array {
  const mime = utf8.encode(cover.mime);
  return concat([u32be(3), u32be(mime.length), mime, u32be(0), u32be(0), u32be(0), u32be(0), u32be(0), u32be(cover.data.length), cover.data]);
}

function writeFlac(b: Uint8Array, tags: AudioTags, coverChange: CoverChange): Uint8Array<ArrayBuffer> {
  const { audioStart, blocks } = readFlac(b);
  const vc = blocks.find((x) => x.type === 4);
  const parsed = vc ? parseVorbis(vc.data) : { vendor: '', comments: [] };
  const out: FlacBlock[] = [];
  for (const blk of blocks) {
    if (blk.type === 4 || blk.type === 1) continue; // comentários são recriados; padding é refeito
    if (blk.type === 6 && coverChange.kind !== 'keep') continue;
    out.push(blk);
  }
  // STREAMINFO tem de ser o primeiro bloco; o resto entra depois dele.
  const at = out.findIndex((x) => x.type === 0) + 1;
  const extra: FlacBlock[] = [{ type: 4, data: buildVorbis(parsed.vendor, tags, parsed.comments) }];
  if (coverChange.kind === 'set') extra.push({ type: 6, data: buildFlacPicture(coverChange.cover) });
  out.splice(at, 0, ...extra);
  out.push({ type: 1, data: new Uint8Array(1024) });
  const parts: Uint8Array[] = [utf8.encode('fLaC')];
  out.forEach((blk, i) => {
    if (blk.data.length > 0xffffff) throw new Error('Imagem de capa grande demais para FLAC (máx. 16 MB).');
    parts.push(new Uint8Array([(i === out.length - 1 ? 0x80 : 0) | blk.type]), u24be(blk.data.length), blk.data);
  });
  parts.push(b.subarray(audioStart));
  return concat(parts);
}

// ---------------------------------------------------------------------------
// API pública
// ---------------------------------------------------------------------------

export function readAudioTags(bytes: Uint8Array, name = ''): ParsedAudio {
  const format = detectAudioTagFormat(bytes.subarray(0, 1 << 16), name);
  if (format === 'flac') return parseFlac(bytes);
  if (format === 'mp3') return parseMp3(bytes);
  throw new Error('Formato não suportado: use MP3 ou FLAC.');
}

export function writeAudioTags(bytes: Uint8Array, format: AudioTagFormat, tags: AudioTags, cover: CoverChange = { kind: 'keep' }): Uint8Array<ArrayBuffer> {
  return format === 'flac' ? writeFlac(bytes, tags, cover) : writeMp3(bytes, tags, cover);
}

/** Aplica só os campos preenchidos de `patch` (os vazios mantêm o valor atual). */
export function mergeTags(base: AudioTags, patch: Partial<AudioTags>): AudioTags {
  const out = { ...base };
  for (const k of TAG_FIELDS) {
    const v = patch[k];
    if (v !== undefined && v.trim() !== '') out[k] = v.trim();
  }
  return out;
}

export type FilenamePattern = 'title' | 'artist-title' | 'track-title' | 'track-artist-title';

/** Extrai faixa, artista e título do nome do arquivo segundo o padrão escolhido. */
export function tagsFromFilename(filename: string, pattern: FilenamePattern): Partial<AudioTags> {
  const base = filename.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
  const parts = base.split(/\s+-\s+/).map((s) => s.trim());
  const takeTrack = (s: string) => {
    const m = /^(\d{1,3})[\s.)_-]*(.*)$/.exec(s);
    return m ? { track: String(Number(m[1])), rest: m[2]!.trim() } : { track: '', rest: s };
  };
  switch (pattern) {
    case 'title':
      return { title: base };
    case 'artist-title':
      return parts.length >= 2 ? { artist: parts[0], title: parts.slice(1).join(' - ') } : { title: base };
    case 'track-title': {
      const { track, rest } = takeTrack(parts.length >= 2 && /^\d+$/.test(parts[0]!) ? `${parts[0]} ${parts.slice(1).join(' - ')}` : base);
      return { track, title: rest || base };
    }
    case 'track-artist-title': {
      if (parts.length >= 3 && /^\d+$/.test(parts[0]!)) return { track: String(Number(parts[0])), artist: parts[1], title: parts.slice(2).join(' - ') };
      const { track, rest } = takeTrack(base);
      const p2 = rest.split(/\s+-\s+/);
      return p2.length >= 2 ? { track, artist: p2[0], title: p2.slice(1).join(' - ') } : { track, title: rest };
    }
  }
}

export const ID3V1_GENRES: readonly string[] = [
  'Blues', 'Classic Rock', 'Country', 'Dance', 'Disco', 'Funk', 'Grunge', 'Hip-Hop', 'Jazz', 'Metal', 'New Age', 'Oldies', 'Other', 'Pop',
  'R&B', 'Rap', 'Reggae', 'Rock', 'Techno', 'Industrial', 'Alternative', 'Ska', 'Death Metal', 'Pranks', 'Soundtrack', 'Euro-Techno',
  'Ambient', 'Trip-Hop', 'Vocal', 'Jazz+Funk', 'Fusion', 'Trance', 'Classical', 'Instrumental', 'Acid', 'House', 'Game', 'Sound Clip',
  'Gospel', 'Noise', 'AlternRock', 'Bass', 'Soul', 'Punk', 'Space', 'Meditative', 'Instrumental Pop', 'Instrumental Rock', 'Ethnic',
  'Gothic', 'Darkwave', 'Techno-Industrial', 'Electronic', 'Pop-Folk', 'Eurodance', 'Dream', 'Southern Rock', 'Comedy', 'Cult',
  'Gangsta', 'Top 40', 'Christian Rap', 'Pop/Funk', 'Jungle', 'Native American', 'Cabaret', 'New Wave', 'Psychadelic', 'Rave',
  'Showtunes', 'Trailer', 'Lo-Fi', 'Tribal', 'Acid Punk', 'Acid Jazz', 'Polka', 'Retro', 'Musical', 'Rock & Roll', 'Hard Rock',
];
