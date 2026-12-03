import JSZip from 'jszip';
import type { ToolCategoryId } from '../registry/types';

// ============================================================================
// Magic Bytes & File Signature Detection
// ============================================================================

export type FileCategoryKind =
  | 'empty'
  | 'image'
  | 'document'
  | 'archive'
  | 'audio'
  | 'video'
  | 'executable'
  | 'text'
  | 'unknown';

export interface FileSignatureResult {
  isEmpty: boolean;
  id: string;
  label: string;
  mime: string;
  extensions: string[];
  kind: FileCategoryKind;
  confidence: 'alta' | 'media' | 'baixa';
  details?: string;
}

export interface ExtensionMismatchResult {
  status: 'match' | 'mismatch' | 'unknown';
  declaredExtension: string;
  declaredMime: string;
  message: string;
  severity: 'ok' | 'warning' | 'danger';
}

export interface HexDumpRow {
  offset: string;
  hexBytes: string[];
  ascii: string;
}

function matchBytesAt(bytes: Uint8Array, offset: number, sig: readonly number[]): boolean {
  if (bytes.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (bytes[offset + i] !== sig[i]) return false;
  }
  return true;
}

function asciiSlice(bytes: Uint8Array, start: number, len: number): string {
  if (bytes.length < start + len) return '';
  let s = '';
  for (let i = 0; i < len; i++) {
    s += String.fromCharCode(bytes[start + i]!);
  }
  return s;
}

function containsAsciiNeedle(bytes: Uint8Array, needle: string, maxScan = 4096): boolean {
  const limit = Math.min(bytes.length, maxScan);
  const needleLen = needle.length;
  if (needleLen === 0 || limit < needleLen) return false;
  outer: for (let i = 0; i <= limit - needleLen; i++) {
    for (let j = 0; j < needleLen; j++) {
      if (bytes[i + j] !== needle.charCodeAt(j)) continue outer;
    }
    return true;
  }
  return false;
}

function getLowerExtension(filename?: string): string {
  if (!filename) return '';
  const base = filename.split(/[\\/]/).pop() ?? filename;
  const idx = base.lastIndexOf('.');
  if (idx <= 0 || idx === base.length - 1) return '';
  return base.slice(idx + 1).toLowerCase();
}

export function detectFileType(
  bytes: Uint8Array,
  filename?: string,
  declaredMime?: string,
): FileSignatureResult {
  if (bytes.length === 0) {
    return {
      isEmpty: true,
      id: 'empty',
      label: 'Arquivo vazio (0 bytes)',
      mime: 'application/x-empty',
      extensions: [],
      kind: 'empty',
      confidence: 'alta',
      details: 'O arquivo não contém bytes para inspeção de assinatura.',
    };
  }

  const ext = getLowerExtension(filename);

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (matchBytesAt(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return {
      isEmpty: false,
      id: 'png',
      label: 'Imagem PNG',
      mime: 'image/png',
      extensions: ['png'],
      kind: 'image',
      confidence: 'alta',
    };
  }

  // JPEG: FF D8 FF
  if (matchBytesAt(bytes, 0, [0xff, 0xd8, 0xff])) {
    return {
      isEmpty: false,
      id: 'jpeg',
      label: 'Imagem JPEG',
      mime: 'image/jpeg',
      extensions: ['jpg', 'jpeg', 'jpe'],
      kind: 'image',
      confidence: 'alta',
    };
  }

  // GIF: GIF87a / GIF89a
  if (asciiSlice(bytes, 0, 6) === 'GIF87a' || asciiSlice(bytes, 0, 6) === 'GIF89a') {
    return {
      isEmpty: false,
      id: 'gif',
      label: 'Imagem GIF',
      mime: 'image/gif',
      extensions: ['gif'],
      kind: 'image',
      confidence: 'alta',
    };
  }

  // RIFF containers: WebP / WAV / AVI
  if (asciiSlice(bytes, 0, 4) === 'RIFF' && bytes.length >= 12) {
    const fourcc = asciiSlice(bytes, 8, 4);
    if (fourcc === 'WEBP') {
      return {
        isEmpty: false,
        id: 'webp',
        label: 'Imagem WebP',
        mime: 'image/webp',
        extensions: ['webp'],
        kind: 'image',
        confidence: 'alta',
      };
    }
    if (fourcc === 'WAVE') {
      return {
        isEmpty: false,
        id: 'wav',
        label: 'Áudio WAV (RIFF)',
        mime: 'audio/wav',
        extensions: ['wav', 'wave'],
        kind: 'audio',
        confidence: 'alta',
      };
    }
    if (fourcc === 'AVI ') {
      return {
        isEmpty: false,
        id: 'avi',
        label: 'Vídeo AVI (RIFF)',
        mime: 'video/x-msvideo',
        extensions: ['avi'],
        kind: 'video',
        confidence: 'alta',
      };
    }
  }

  // ISO BMFF (ftyp): AVIF / M4A / MP4
  if (asciiSlice(bytes, 4, 4) === 'ftyp' && bytes.length >= 12) {
    const majorBrand = asciiSlice(bytes, 8, 4);
    const headerScan = asciiSlice(bytes, 8, Math.min(32, bytes.length - 8));
    if (majorBrand === 'avif' || majorBrand === 'avis' || headerScan.includes('avif')) {
      return {
        isEmpty: false,
        id: 'avif',
        label: 'Imagem AVIF',
        mime: 'image/avif',
        extensions: ['avif'],
        kind: 'image',
        confidence: 'alta',
      };
    }
    if (majorBrand === 'M4A ' || majorBrand === 'M4B ') {
      return {
        isEmpty: false,
        id: 'm4a',
        label: 'Áudio M4A (MP4 Audio)',
        mime: 'audio/mp4',
        extensions: ['m4a', 'mp4', 'aac'],
        kind: 'audio',
        confidence: 'alta',
      };
    }
    if (
      ['isom', 'iso2', 'mp41', 'mp42', 'avc1', 'qt  ', 'M4V '].includes(majorBrand) ||
      headerScan.includes('mp4')
    ) {
      return {
        isEmpty: false,
        id: 'mp4',
        label: 'Vídeo MP4 / ISO BMFF',
        mime: 'video/mp4',
        extensions: ['mp4', 'm4v', 'mov'],
        kind: 'video',
        confidence: 'alta',
      };
    }
  }

  // PDF: %PDF-
  if (asciiSlice(bytes, 0, 5) === '%PDF-') {
    return {
      isEmpty: false,
      id: 'pdf',
      label: 'Documento PDF',
      mime: 'application/pdf',
      extensions: ['pdf'],
      kind: 'document',
      confidence: 'alta',
    };
  }

  // WebM / Matroska EBML: 1A 45 DF A3
  if (matchBytesAt(bytes, 0, [0x1a, 0x45, 0xdf, 0xa3])) {
    const isWebm = containsAsciiNeedle(bytes, 'webm', 256);
    if (isWebm) {
      return {
        isEmpty: false,
        id: 'webm',
        label: 'Vídeo WebM',
        mime: 'video/webm',
        extensions: ['webm'],
        kind: 'video',
        confidence: 'alta',
      };
    }
    return {
      isEmpty: false,
      id: 'mkv',
      label: 'Contêiner Matroska / MKV',
      mime: 'video/x-matroska',
      extensions: ['mkv', 'mka', 'webm'],
      kind: 'video',
      confidence: 'alta',
    };
  }

  // FLAC: fLaC
  if (asciiSlice(bytes, 0, 4) === 'fLaC') {
    return {
      isEmpty: false,
      id: 'flac',
      label: 'Áudio FLAC',
      mime: 'audio/flac',
      extensions: ['flac'],
      kind: 'audio',
      confidence: 'alta',
    };
  }

  // OGG: OggS
  if (asciiSlice(bytes, 0, 4) === 'OggS') {
    return {
      isEmpty: false,
      id: 'ogg',
      label: 'Áudio/Contêiner Ogg',
      mime: 'audio/ogg',
      extensions: ['ogg', 'oga', 'ogv', 'opus'],
      kind: 'audio',
      confidence: 'alta',
    };
  }

  // MP3: ID3 or MPEG frame sync
  if (
    asciiSlice(bytes, 0, 3) === 'ID3' ||
    (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0 && (bytes[1]! & 0x06) !== 0)
  ) {
    return {
      isEmpty: false,
      id: 'mp3',
      label: 'Áudio MP3',
      mime: 'audio/mpeg',
      extensions: ['mp3'],
      kind: 'audio',
      confidence: asciiSlice(bytes, 0, 3) === 'ID3' ? 'alta' : 'media',
    };
  }

  // WASM: 00 61 73 6D
  if (matchBytesAt(bytes, 0, [0x00, 0x61, 0x73, 0x6d])) {
    return {
      isEmpty: false,
      id: 'wasm',
      label: 'Módulo WebAssembly (WASM)',
      mime: 'application/wasm',
      extensions: ['wasm'],
      kind: 'executable',
      confidence: 'alta',
    };
  }

  // ELF: 7F 45 4C 46
  if (matchBytesAt(bytes, 0, [0x7f, 0x45, 0x4c, 0x46])) {
    return {
      isEmpty: false,
      id: 'elf',
      label: 'Executável / Biblioteca ELF (Linux/Unix)',
      mime: 'application/x-elf',
      extensions: ['elf', 'so', 'bin', 'o'],
      kind: 'executable',
      confidence: 'alta',
    };
  }

  // PE / MZ: 4D 5A
  if (matchBytesAt(bytes, 0, [0x4d, 0x5a])) {
    return {
      isEmpty: false,
      id: 'pe',
      label: 'Executável Windows PE / MZ',
      mime: 'application/vnd.microsoft.portable-executable',
      extensions: ['exe', 'dll', 'sys', 'msi'],
      kind: 'executable',
      confidence: 'alta',
    };
  }

  // ZIP / OOXML: 50 4B 03 04 or 50 4B 05 06
  if (
    matchBytesAt(bytes, 0, [0x50, 0x4b, 0x03, 0x04]) ||
    matchBytesAt(bytes, 0, [0x50, 0x4b, 0x05, 0x06])
  ) {
    if (containsAsciiNeedle(bytes, 'word/') || ext === 'docx') {
      return {
        isEmpty: false,
        id: 'docx',
        label: 'Documento Word (DOCX / ZIP)',
        mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        extensions: ['docx', 'zip'],
        kind: 'document',
        confidence: 'alta',
        details: 'Contêiner ZIP contendo estrutura OOXML (word/).',
      };
    }
    if (containsAsciiNeedle(bytes, 'xl/') || ext === 'xlsx') {
      return {
        isEmpty: false,
        id: 'xlsx',
        label: 'Planilha Excel (XLSX / ZIP)',
        mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        extensions: ['xlsx', 'zip'],
        kind: 'document',
        confidence: 'alta',
        details: 'Contêiner ZIP contendo estrutura OOXML (xl/).',
      };
    }
    if (containsAsciiNeedle(bytes, 'ppt/') || ext === 'pptx') {
      return {
        isEmpty: false,
        id: 'pptx',
        label: 'Apresentação PowerPoint (PPTX / ZIP)',
        mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        extensions: ['pptx', 'zip'],
        kind: 'document',
        confidence: 'alta',
        details: 'Contêiner ZIP contendo estrutura OOXML (ppt/).',
      };
    }
    return {
      isEmpty: false,
      id: 'zip',
      label: 'Arquivo Compactado ZIP',
      mime: 'application/zip',
      extensions: ['zip', 'docx', 'xlsx', 'pptx', 'odt', 'ods', 'epub', 'jar', 'apk'],
      kind: 'archive',
      confidence: 'alta',
      details: 'Assinatura PKZIP válida (também usada por formatos Office/EPUB).',
    };
  }

  // UTF-8 Text / JSON / SVG / XML / CSV probe
  const sample = bytes.subarray(0, Math.min(bytes.length, 8192));
  let hasNulOrControl = false;
  for (let i = 0; i < sample.length; i++) {
    const b = sample[i]!;
    if (b === 0 || (b < 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d)) {
      hasNulOrControl = true;
      break;
    }
  }

  if (!hasNulOrControl) {
    try {
      const decoded = new TextDecoder('utf-8', { fatal: true }).decode(sample);
      const trimmed = decoded.trimStart();
      if (trimmed.startsWith('<svg') || (trimmed.startsWith('<?xml') && decoded.includes('<svg'))) {
        return {
          isEmpty: false,
          id: 'svg',
          label: 'Imagem Vetorial SVG',
          mime: 'image/svg+xml',
          extensions: ['svg'],
          kind: 'image',
          confidence: 'alta',
        };
      }
      if (trimmed.startsWith('<?xml')) {
        return {
          isEmpty: false,
          id: 'xml',
          label: 'Documento XML',
          mime: 'application/xml',
          extensions: ['xml', 'xsl', 'xsd', 'rss'],
          kind: 'text',
          confidence: 'media',
        };
      }
      if (
        (trimmed.startsWith('{') || trimmed.startsWith('[')) &&
        (ext === 'json' || declaredMime === 'application/json' || tryParseJsonPrefix(decoded))
      ) {
        return {
          isEmpty: false,
          id: 'json',
          label: 'Dados JSON (UTF-8)',
          mime: 'application/json',
          extensions: ['json', 'geojson'],
          kind: 'text',
          confidence: 'media',
        };
      }
      return {
        isEmpty: false,
        id: 'text',
        label: 'Texto Plano UTF-8',
        mime: 'text/plain',
        extensions: ['txt', 'csv', 'tsv', 'md', 'log', 'yaml', 'yml', 'sql', 'js', 'ts', 'html', 'css', 'json', 'xml'],
        kind: 'text',
        confidence: 'media',
      };
    } catch {
      // Not valid UTF-8
    }
  }

  return {
    isEmpty: false,
    id: 'unknown',
    label: 'Formato binário desconhecido',
    mime: 'application/octet-stream',
    extensions: [],
    kind: 'unknown',
    confidence: 'baixa',
  };
}

function tryParseJsonPrefix(decoded: string): boolean {
  try {
    JSON.parse(decoded);
    return true;
  } catch {
    return false;
  }
}

const EXTENSION_ALIASES: Record<string, string> = {
  jpeg: 'jpg',
  jpe: 'jpg',
  tiff: 'tif',
  htm: 'html',
  yml: 'yaml',
  wave: 'wav',
};

const ZIP_CONTAINER_EXTENSIONS = new Set([
  'zip',
  'docx',
  'xlsx',
  'pptx',
  'odt',
  'ods',
  'odp',
  'epub',
  'jar',
  'apk',
]);

export function checkExtensionMismatch(
  detected: FileSignatureResult,
  filename?: string,
  declaredMime?: string,
): ExtensionMismatchResult {
  const ext = getLowerExtension(filename);
  const normExt = EXTENSION_ALIASES[ext] ?? ext;
  const cleanMime = (declaredMime ?? '').trim().toLowerCase();

  if (detected.isEmpty) {
    return {
      status: 'unknown',
      declaredExtension: ext,
      declaredMime: cleanMime,
      message: 'Arquivo vazio (0 bytes) — impossível validar extensão contra conteúdo.',
      severity: 'warning',
    };
  }

  if (detected.id === 'unknown') {
    return {
      status: 'unknown',
      declaredExtension: ext,
      declaredMime: cleanMime,
      message: 'Assinatura binária não catalogada; confira o dump hexadecimal manualmente.',
      severity: 'warning',
    };
  }

  if (!ext) {
    return {
      status: 'unknown',
      declaredExtension: '',
      declaredMime: cleanMime,
      message: `Arquivo sem extensão; assinatura real indica ${detected.label} (${detected.mime}).`,
      severity: 'warning',
    };
  }

  const normalizedAllowed = new Set(detected.extensions.map((e) => EXTENSION_ALIASES[e] ?? e));
  if (detected.id === 'zip' && ZIP_CONTAINER_EXTENSIONS.has(normExt)) {
    return {
      status: 'match',
      declaredExtension: ext,
      declaredMime: cleanMime,
      message: `Extensão .${ext} compatível com contêiner ZIP (${detected.mime}).`,
      severity: 'ok',
    };
  }

  if (normalizedAllowed.has(normExt)) {
    if (cleanMime && cleanMime !== detected.mime && cleanMime !== 'application/octet-stream') {
      const bothText = cleanMime.startsWith('text/') && detected.mime.startsWith('text/');
      const bothZip =
        detected.id === 'zip' &&
        (cleanMime.includes('zip') || cleanMime.includes('openxmlformats') || cleanMime.includes('oasis'));
      if (!bothText && !bothZip) {
        return {
          status: 'mismatch',
          declaredExtension: ext,
          declaredMime: cleanMime,
          message: `Extensão .${ext} corresponde aos bytes (${detected.mime}), mas o MIME declarado pelo navegador é "${cleanMime}".`,
          severity: 'warning',
        };
      }
    }
    return {
      status: 'match',
      declaredExtension: ext,
      declaredMime: cleanMime,
      message: `Extensão .${ext} compatível com a assinatura real (${detected.label}).`,
      severity: 'ok',
    };
  }

  const dangerousSpoof = detected.kind === 'executable' || detected.id === 'pe' || detected.id === 'elf';
  return {
    status: 'mismatch',
    declaredExtension: ext,
    declaredMime: cleanMime,
    message: `Incompatibilidade detectada: o arquivo tem extensão .${ext}, mas os magic bytes correspondem a ${detected.label} (${detected.mime}).`,
    severity: dangerousSpoof ? 'danger' : 'warning',
  };
}

export function buildHexDump(bytes: Uint8Array, maxBytes = 256): HexDumpRow[] {
  const limit = Math.min(bytes.length, Math.max(0, maxBytes));
  const rows: HexDumpRow[] = [];
  for (let offset = 0; offset < limit; offset += 16) {
    const hexBytes: string[] = [];
    let ascii = '';
    for (let i = 0; i < 16; i++) {
      if (offset + i < limit) {
        const b = bytes[offset + i]!;
        hexBytes.push(b.toString(16).padStart(2, '0').toUpperCase());
        ascii += b >= 0x20 && b <= 0x7e ? String.fromCharCode(b) : '.';
      } else {
        hexBytes.push('  ');
        ascii += ' ';
      }
    }
    rows.push({
      offset: offset.toString(16).padStart(8, '0').toUpperCase(),
      hexBytes,
      ascii,
    });
  }
  return rows;
}

// ============================================================================
// ZIP Manager (JSZip + Strict Zip-Slip Sanitization)
// ============================================================================

export interface ZipPathSafetyResult {
  rawPath: string;
  safePath: string;
  unsafe: boolean;
  reason?: string;
}

export interface ZipEntryInfo {
  rawName: string;
  safeName: string;
  dir: boolean;
  compressedSize: number;
  uncompressedSize: number;
  compressionRatio: number;
  unsafe: boolean;
  unsafeReason?: string;
  date?: Date;
}

export interface ZipInspectionResult {
  entries: ZipEntryInfo[];
  totalFiles: number;
  totalCompressedSize: number;
  totalUncompressedSize: number;
  unsafeCount: number;
}

export interface ZipExtractedEntry {
  rawName: string;
  safePath: string;
  data: Uint8Array<ArrayBuffer>;
  size: number;
}

interface JsZipInternalEntry {
  name: string;
  unsafeOriginalName?: string;
  dir: boolean;
  date?: Date;
  _data?: {
    compressedSize?: number;
    uncompressedSize?: number;
  };
  async: (type: 'uint8array') => Promise<Uint8Array>;
}

export function inspectZipPathSafety(rawPath: string): ZipPathSafetyResult {
  if (rawPath.includes('\0')) {
    return { rawPath, safePath: '', unsafe: true, reason: 'Contém byte nulo (\\0).' };
  }
  const hasBackslash = rawPath.includes('\\');
  const normalized = rawPath.replace(/\\/g, '/');

  if (/^[a-zA-Z]:/.test(normalized)) {
    return {
      rawPath,
      safePath: '',
      unsafe: true,
      reason: 'Caminho absoluto com letra de unidade Windows.',
    };
  }
  if (normalized.startsWith('/')) {
    return {
      rawPath,
      safePath: '',
      unsafe: true,
      reason: 'Caminho absoluto começando com "/".',
    };
  }

  const segments = normalized.split('/').filter((seg) => seg.length > 0 && seg !== '.');
  if (segments.some((seg) => seg === '..')) {
    return {
      rawPath,
      safePath: '',
      unsafe: true,
      reason: 'Tentativa de travessia de diretório ("..").',
    };
  }

  const safePath = segments.join('/');
  if (safePath.length === 0) {
    return {
      rawPath,
      safePath: '',
      unsafe: true,
      reason: 'Caminho vazio após normalização.',
    };
  }

  if (hasBackslash) {
    return {
      rawPath,
      safePath,
      unsafe: true,
      reason: 'Contém separador invertido ("\\").',
    };
  }

  return { rawPath, safePath, unsafe: false };
}

function readEntrySizes(entry: JsZipInternalEntry): {
  compressedSize: number;
  uncompressedSize: number;
} {
  const data = entry._data;
  const compressedSize =
    data && typeof data.compressedSize === 'number' && Number.isFinite(data.compressedSize)
      ? Math.max(0, data.compressedSize)
      : 0;
  const uncompressedSize =
    data && typeof data.uncompressedSize === 'number' && Number.isFinite(data.uncompressedSize)
      ? Math.max(0, data.uncompressedSize)
      : 0;
  return { compressedSize, uncompressedSize };
}

export async function inspectZip(bytes: ArrayBuffer | Uint8Array): Promise<ZipInspectionResult> {
  const zip = await JSZip.loadAsync(bytes);
  const entries: ZipEntryInfo[] = [];
  let totalFiles = 0;
  let totalCompressedSize = 0;
  let totalUncompressedSize = 0;
  let unsafeCount = 0;

  for (const key of Object.keys(zip.files)) {
    const entry = zip.files[key] as unknown as JsZipInternalEntry;
    const rawName = entry.unsafeOriginalName ?? entry.name;
    // Ignorar diretório raiz sintético '/' criado pelo JSZip
    if (entry.dir && (rawName === '/' || entry.name === '/')) {
      continue;
    }

    const safety = inspectZipPathSafety(rawName);
    const { compressedSize, uncompressedSize } = readEntrySizes(entry);
    const ratio =
      uncompressedSize > 0
        ? Number((((uncompressedSize - compressedSize) / uncompressedSize) * 100).toFixed(1))
        : 0;

    if (safety.unsafe) {
      unsafeCount += 1;
    }
    if (!entry.dir) {
      totalFiles += 1;
      totalCompressedSize += compressedSize;
      totalUncompressedSize += uncompressedSize;
    }

    entries.push({
      rawName,
      safeName: safety.safePath || entry.name,
      dir: entry.dir,
      compressedSize,
      uncompressedSize,
      compressionRatio: ratio,
      unsafe: safety.unsafe,
      unsafeReason: safety.reason,
      date: entry.date,
    });
  }

  return {
    entries,
    totalFiles,
    totalCompressedSize,
    totalUncompressedSize,
    unsafeCount,
  };
}

export async function createZip(
  items: ReadonlyArray<{ path: string; data: Uint8Array | string }>,
  compressionLevel = 6,
): Promise<Uint8Array<ArrayBuffer>> {
  if (items.length === 0) {
    throw new Error('Adicione pelo menos um arquivo para criar o ZIP.');
  }
  const level = Math.max(0, Math.min(9, Math.trunc(compressionLevel)));
  const zip = new JSZip();

  for (const item of items) {
    const safety = inspectZipPathSafety(item.path);
    const targetPath = safety.unsafe ? sanitizeZipEntryPath(item.path) : safety.safePath;
    if (!targetPath) {
      throw new Error(`Caminho inválido para entrada do ZIP: "${item.path}".`);
    }
    zip.file(targetPath, item.data, {
      compression: level === 0 ? 'STORE' : 'DEFLATE',
      compressionOptions: { level },
    });
  }

  const raw = await zip.generateAsync({
    type: 'uint8array',
    compression: level === 0 ? 'STORE' : 'DEFLATE',
    compressionOptions: { level },
  });
  const out = new Uint8Array(raw.byteLength);
  out.set(raw);
  return out;
}

/** Limites contra "zip bombs" (arquivos minúsculos que descompactam em gigabytes). */
export const ZIP_MAX_TOTAL_UNCOMPRESSED_BYTES = 1024 * 1024 * 1024;
export const ZIP_MAX_ENTRIES = 20_000;

export interface ZipExtractLimits {
  maxTotalBytes?: number;
  maxEntries?: number;
}

/**
 * Reescreve um caminho inseguro como relativo e contido: remove unidade (C:), barras iniciais,
 * segmentos "." e "..", bytes nulos e troca "\" por "/". Usado ao CRIAR um ZIP para nunca
 * gravar entradas com travessia de diretório.
 */
export function sanitizeZipEntryPath(rawPath: string): string {
  return rawPath
    .replace(/\0/g, '')
    .replace(/\\/g, '/')
    .replace(/^[a-zA-Z]:/, '')
    .split('/')
    .filter((seg) => seg.length > 0 && seg !== '.' && seg !== '..')
    .join('/');
}

/** Descompacta em fluxo e aborta assim que passar do limite, sem materializar a "bomba" inteira. */
interface JsZipStreamHelper {
  on(event: 'data', cb: (chunk: Uint8Array) => void): JsZipStreamHelper;
  on(event: 'error', cb: (err: Error) => void): JsZipStreamHelper;
  on(event: 'end', cb: () => void): JsZipStreamHelper;
  pause(): JsZipStreamHelper;
  resume(): JsZipStreamHelper;
}

function readZipEntryWithLimit(file: JSZip.JSZipObject, remaining: number, overLimit: () => Error): Promise<Uint8Array<ArrayBuffer>> {
  return new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    let size = 0;
    let done = false;
    // internalStream existe no JSZip 3, mas não está nas tipagens públicas.
    const stream = (file as unknown as { internalStream(type: 'uint8array'): JsZipStreamHelper }).internalStream('uint8array');
    stream
      .on('data', (chunk: Uint8Array) => {
        if (done) return;
        size += chunk.byteLength;
        if (size > remaining) {
          done = true;
          stream.pause();
          reject(overLimit());
          return;
        }
        chunks.push(chunk);
      })
      .on('error', (err: Error) => {
        if (done) return;
        done = true;
        reject(err);
      })
      .on('end', () => {
        if (done) return;
        done = true;
        const out = new Uint8Array(size);
        let offset = 0;
        for (const c of chunks) {
          out.set(c, offset);
          offset += c.byteLength;
        }
        resolve(out);
      })
      .resume();
  });
}

function formatLimit(bytes: number): string {
  return bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(0)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;
}

export async function extractZipEntries(
  bytes: ArrayBuffer | Uint8Array,
  selectedRawNames?: ReadonlySet<string>,
  limits: ZipExtractLimits = {},
): Promise<{ extracted: ZipExtractedEntry[]; skippedUnsafe: string[] }> {
  const maxTotal = limits.maxTotalBytes ?? ZIP_MAX_TOTAL_UNCOMPRESSED_BYTES;
  const maxEntries = limits.maxEntries ?? ZIP_MAX_ENTRIES;
  const zip = await JSZip.loadAsync(bytes);
  const extracted: ZipExtractedEntry[] = [];
  const skippedUnsafe: string[] = [];
  const fileCount = Object.values(zip.files).filter((f) => !f.dir).length;
  if (fileCount > maxEntries) {
    throw new Error(`O ZIP tem ${fileCount} arquivos (limite de segurança: ${maxEntries}). Extração cancelada.`);
  }
  let totalBytes = 0;
  const overLimit = () => new Error(`O conteúdo descompactado passaria de ${formatLimit(maxTotal)} (possível "zip bomb"). Extração cancelada.`);

  for (const key of Object.keys(zip.files)) {
    const entry = zip.files[key] as unknown as JsZipInternalEntry;
    const rawName = entry.unsafeOriginalName ?? entry.name;
    if (entry.dir) continue;
    if (selectedRawNames && !selectedRawNames.has(rawName) && !selectedRawNames.has(entry.name)) {
      continue;
    }

    const safety = inspectZipPathSafety(rawName);
    if (safety.unsafe || !safety.safePath) {
      skippedUnsafe.push(rawName);
      continue;
    }

    // Confere o tamanho declarado antes de descompactar e o real depois (o declarado pode mentir).
    if (totalBytes + readEntrySizes(entry).uncompressedSize > maxTotal) throw overLimit();
    const copy = await readZipEntryWithLimit(zip.files[key], maxTotal - totalBytes, overLimit);
    totalBytes += copy.byteLength;

    extracted.push({
      rawName,
      safePath: safety.safePath,
      data: copy,
      size: copy.byteLength,
    });
  }

  return { extracted, skippedUnsafe };
}

// ============================================================================
// Universal Drop — File Classification & Decoupled Tool Ranking
// ============================================================================

export interface ToolMetadata {
  id: string;
  name: string;
  description: string;
  category: ToolCategoryId;
  keywords: string[];
}

export interface UniversalFileClassification {
  filename: string;
  extension: string;
  declaredMime: string;
  byteLength: number;
  signature: FileSignatureResult;
  mismatch: ExtensionMismatchResult;
  suggestedToolIds: string[];
}

export interface RecommendedTool {
  tool: ToolMetadata;
  score: number;
  reason: string;
}

const SIGNATURE_TO_TOOL_IDS: Record<string, string[]> = {
  png: ['image-convert', 'image-compress', 'image-resize', 'image-crop', 'image-photo-editor', 'background-remover', 'image-dither', 'qr-reader', 'favicon-generator', 'image-palette', 'image-strip-exif', 'file-type-checker'],
  jpeg: ['image-compress', 'image-convert', 'image-resize', 'image-crop', 'image-photo-editor', 'exif-viewer', 'image-strip-exif', 'image-dither', 'qr-reader', 'file-type-checker'],
  webp: ['image-convert', 'image-compress', 'image-resize', 'image-crop', 'file-type-checker'],
  gif: ['gif-frames', 'image-convert', 'gif-maker', 'file-type-checker'],
  avif: ['avif-converter', 'image-convert', 'file-type-checker'],
  svg: ['svg-to-image', 'svg-inspector', 'favicon-generator', 'file-type-checker'],
  pdf: ['pdf-viewer', 'pdf-inspector', 'pdf-merge', 'pdf-split', 'pdf-to-images', 'pdf-organize', 'pdf-watermark', 'pdf-word-counter', 'pdf-compress', 'pdf-security', 'file-type-checker'],
  zip: ['zip-manager', 'file-type-checker', 'hash-generator'],
  mp3: ['audio-trimmer', 'audio-inspector', 'audio-waveform', 'media-converter', 'file-type-checker'],
  wav: ['audio-trimmer', 'audio-inspector', 'audio-waveform', 'media-converter', 'file-type-checker'],
  flac: ['audio-inspector', 'audio-waveform', 'media-converter', 'file-type-checker'],
  ogg: ['audio-inspector', 'audio-waveform', 'media-converter', 'file-type-checker'],
  m4a: ['audio-inspector', 'audio-waveform', 'media-converter', 'file-type-checker'],
  mp4: ['video-inspector', 'video-trimmer', 'video-frame-extractor', 'media-converter', 'gif-maker', 'file-type-checker'],
  webm: ['video-inspector', 'video-trimmer', 'video-frame-extractor', 'media-converter', 'gif-maker', 'file-type-checker'],
  mkv: ['video-trimmer', 'media-converter', 'file-type-checker'],
  json: ['json-yaml-formatter', 'json-studio', 'csv-json-converter', 'file-type-checker'],
  xml: ['xml-formatter', 'file-type-checker'],
  text: ['text-analyzer', 'text-diff', 'text-redactor', 'hash-generator', 'base64-url-tool', 'file-type-checker'],
};

const EXT_EXTRA_TOOL_IDS: Record<string, string[]> = {
  csv: ['csv-json-converter', 'csv-studio', 'tsv-csv-converter'],
  tsv: ['tsv-csv-converter', 'csv-studio'],
  yaml: ['json-yaml-formatter'],
  yml: ['json-yaml-formatter'],
  md: ['markdown-editor', 'markdown-tools', 'markdown-to-pdf', 'markdown-diff', 'text-analyzer'],
  html: ['markdown-tools', 'html-to-pdf', 'code-formatter', 'web-playground'],
  htm: ['markdown-tools', 'html-to-pdf', 'code-formatter'],
  css: ['code-formatter'],
  ttf: ['font-preview'],
  otf: ['font-preview'],
  woff: ['font-preview'],
  woff2: ['font-preview'],
  sql: ['sql-formatter'],
  ltke: ['file-encryption'],
  enc: ['file-encryption'],
};

export function classifyFileForRouting(
  bytes: Uint8Array,
  filename: string,
  declaredMime: string,
): UniversalFileClassification {
  const signature = detectFileType(bytes, filename, declaredMime);
  const mismatch = checkExtensionMismatch(signature, filename, declaredMime);
  const extension = getLowerExtension(filename);

  const suggested = new Set<string>([
    ...(EXT_EXTRA_TOOL_IDS[extension] ?? []),
    ...(SIGNATURE_TO_TOOL_IDS[signature.id] ?? ['file-type-checker', 'hash-generator', 'zip-manager', 'file-encryption']),
  ]);

  return {
    filename,
    extension,
    declaredMime,
    byteLength: bytes.byteLength,
    signature,
    mismatch,
    suggestedToolIds: Array.from(suggested),
  };
}

export function recommendToolsForFile(
  classification: UniversalFileClassification,
  tools: readonly ToolMetadata[],
): RecommendedTool[] {
  const results: RecommendedTool[] = [];
  const preferredOrder = classification.suggestedToolIds;

  for (const tool of tools) {
    if (tool.id === 'universal-drop') continue;

    let score = 0;
    const reasons: string[] = [];

    const exactIdx = preferredOrder.indexOf(tool.id);
    if (exactIdx !== -1) {
      score += Math.max(40, 120 - exactIdx * 10);
      reasons.push(`Compatível com ${classification.signature.label}`);
    }

    if (
      classification.extension &&
      tool.keywords.some((kw) => kw.toLowerCase() === classification.extension)
    ) {
      score += 25;
      if (reasons.length === 0) reasons.push(`Suporta extensão .${classification.extension}`);
    }

    if (
      classification.signature.id !== 'unknown' &&
      tool.keywords.some((kw) => kw.toLowerCase() === classification.signature.id)
    ) {
      score += 20;
    }

    if (
      classification.mismatch.status === 'mismatch' &&
      tool.id === 'file-type-checker'
    ) {
      score += 60;
      reasons.unshift('Incompatibilidade extensão/MIME detectada');
    }

    if (score > 0) {
      results.push({
        tool,
        score,
        reason: reasons[0] ?? 'Ferramenta recomendada',
      });
    }
  }

  results.sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name, 'pt-BR'));
  return results;
}
