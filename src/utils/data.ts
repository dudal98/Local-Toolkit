import { load, loadAll, dump, YAMLException } from 'js-yaml';
import {
  diffLines,
  diffWords,
  diffChars,
  createTwoFilesPatch,
  type Change,
  type BaseOptions,
  type WordsOptions,
  type LinesOptions,
} from 'diff';

// ============================================================================
// JSON & YAML
// ============================================================================

export interface StructuredValidationResult {
  valid: boolean;
  format: 'json' | 'yaml';
  error?: string;
  line?: number;
  column?: number;
}

export interface YamlConvertOptions {
  indent?: number;
  sortKeys?: boolean;
  allowMultiDoc?: boolean;
}

function clampIndent(indent: number): number {
  if (!Number.isFinite(indent)) return 2;
  return Math.min(8, Math.max(1, Math.floor(indent)));
}

const CIRCULAR_DATA_ERROR =
  'Referência circular detectada nos dados; não é possível ordenar/converter para JSON.';

function hasCircularReference(value: unknown, ancestors = new WeakSet<object>()): boolean {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  if (ancestors.has(value)) {
    return true;
  }
  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      for (const item of value) {
        if (hasCircularReference(item, ancestors)) {
          return true;
        }
      }
      return false;
    }
    const proto = Object.getPrototypeOf(value);
    if (proto === Object.prototype || proto === null) {
      for (const val of Object.values(value as Record<string, unknown>)) {
        if (hasCircularReference(val, ancestors)) {
          return true;
        }
      }
    }
    return false;
  } finally {
    ancestors.delete(value);
  }
}

/** Ordena recursivamente as chaves de objetos simples em ordem alfabética. */
export function sortObjectKeys(value: unknown, ancestors = new WeakSet<object>()): unknown {
  if (Array.isArray(value)) {
    if (ancestors.has(value)) {
      throw new Error(CIRCULAR_DATA_ERROR);
    }
    ancestors.add(value);
    try {
      return value.map((item) => sortObjectKeys(item, ancestors));
    } finally {
      ancestors.delete(value);
    }
  }
  if (typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype) {
    if (ancestors.has(value)) {
      throw new Error(CIRCULAR_DATA_ERROR);
    }
    ancestors.add(value);
    try {
      const record = value as Record<string, unknown>;
      const sorted: Record<string, unknown> = {};
      for (const key of Object.keys(record).sort()) {
        Object.defineProperty(sorted, key, {
          value: sortObjectKeys(record[key], ancestors),
          enumerable: true,
          configurable: true,
          writable: true,
        });
      }
      return sorted;
    } finally {
      ancestors.delete(value);
    }
  }
  return value;
}

/** Extrai mensagem amigável e coordenadas 1-indexed de erros JSON/YAML. */
export function extractStructuredError(
  error: unknown,
  input?: string,
): { message: string; line?: number; column?: number } {
  if (error instanceof YAMLException) {
    const line = error.mark ? error.mark.line + 1 : undefined;
    const column = error.mark ? error.mark.column + 1 : undefined;
    if (error.reason === 'expected a single document in the stream, but found more') {
      return {
        message:
          'YAML contém múltiplos documentos (---). Ative o modo multi-documento ou mantenha apenas um documento.',
        line,
        column,
      };
    }
    return {
      message: error.reason || error.message,
      line,
      column,
    };
  }

  if (error instanceof SyntaxError) {
    const lineColMatch = /line\s+(\d+)\s+column\s+(\d+)/i.exec(error.message);
    if (lineColMatch) {
      return {
        message: error.message,
        line: Number(lineColMatch[1]),
        column: Number(lineColMatch[2]),
      };
    }

    const posMatch = /at position\s+(\d+)/i.exec(error.message);
    if (posMatch && typeof input === 'string') {
      const pos = Math.min(Number(posMatch[1]), input.length);
      const prefix = input.slice(0, pos);
      const lines = prefix.split('\n');
      const line = lines.length;
      const column = lines[lines.length - 1].length + 1;
      return {
        message: error.message,
        line,
        column,
      };
    }

    return { message: error.message };
  }

  return {
    message: error instanceof Error ? error.message : String(error),
  };
}

/** Valida texto JSON retornando status e linha/coluna em caso de falha. */
export function validateJson(input: string): StructuredValidationResult {
  if (input.trim() === '') {
    return { valid: false, format: 'json', error: 'Entrada JSON vazia.' };
  }
  try {
    JSON.parse(input);
    return { valid: true, format: 'json' };
  } catch (err: unknown) {
    const details = extractStructuredError(err, input);
    return {
      valid: false,
      format: 'json',
      error: details.message,
      line: details.line,
      column: details.column,
    };
  }
}

/** Valida texto YAML (único ou multi-documento) com coordenadas 1-indexed. */
export function validateYaml(input: string, allowMultiDoc = false): StructuredValidationResult {
  if (input.trim() === '') {
    return { valid: false, format: 'yaml', error: 'Entrada YAML vazia.' };
  }
  try {
    if (allowMultiDoc) {
      loadAll(input);
    } else {
      load(input);
    }
    return { valid: true, format: 'yaml' };
  } catch (err: unknown) {
    const details = extractStructuredError(err, input);
    return {
      valid: false,
      format: 'yaml',
      error: details.message,
      line: details.line,
      column: details.column,
    };
  }
}

/** Formata JSON com indentação configurável e ordenação opcional de chaves. */
export function formatJson(input: string, indent = 2, sortKeys = false): string {
  if (input.trim() === '') {
    throw new Error('Entrada JSON vazia.');
  }
  const parsed: unknown = JSON.parse(input);
  const normalized = sortKeys ? sortObjectKeys(parsed) : parsed;
  return JSON.stringify(normalized, null, clampIndent(indent));
}

/** Minifica JSON removendo espaços desnecessários. */
export function minifyJson(input: string, sortKeys = false): string {
  if (input.trim() === '') {
    throw new Error('Entrada JSON vazia.');
  }
  const parsed: unknown = JSON.parse(input);
  const normalized = sortKeys ? sortObjectKeys(parsed) : parsed;
  return JSON.stringify(normalized);
}

/** Converte entrada JSON para YAML sem quebra de linha automática (lineWidth: -1). */
export function jsonToYaml(input: string, indent = 2, sortKeys = false): string {
  if (input.trim() === '') {
    throw new Error('Entrada JSON vazia.');
  }
  const parsed: unknown = JSON.parse(input);
  const normalized = sortKeys ? sortObjectKeys(parsed) : parsed;
  return dump(normalized, {
    indent: clampIndent(indent),
    sortKeys,
    lineWidth: -1,
    noRefs: true,
  }).trimEnd();
}

function parseYamlValue(input: string, allowMultiDoc: boolean): unknown {
  if (input.trim() === '') {
    throw new Error('Entrada YAML vazia.');
  }
  try {
    if (allowMultiDoc) {
      const docs = loadAll(input);
      if (docs.length === 0) {
        throw new Error('Entrada YAML vazia.');
      }
      return docs.length === 1 ? docs[0] : docs;
    }
    const doc = load(input);
    if (doc === undefined) {
      throw new Error('Entrada YAML vazia.');
    }
    return doc;
  } catch (err: unknown) {
    if (err instanceof YAMLException) {
      const details = extractStructuredError(err, input);
      const loc =
        details.line !== undefined && details.column !== undefined
          ? ` (Linha ${details.line}, Coluna ${details.column})`
          : '';
      throw new Error(`${details.message}${loc}`);
    }
    throw err;
  }
}

/** Converte YAML para JSON formatado, com suporte opcional a múltiplos documentos. */
export function yamlToJson(input: string, opts: YamlConvertOptions = {}): string {
  const indent = clampIndent(opts.indent ?? 2);
  const sortKeys = opts.sortKeys ?? false;
  const allowMultiDoc = opts.allowMultiDoc ?? false;
  const value = parseYamlValue(input, allowMultiDoc);
  if (hasCircularReference(value)) {
    throw new Error(CIRCULAR_DATA_ERROR);
  }
  const normalized = sortKeys ? sortObjectKeys(value) : value;
  try {
    const json = JSON.stringify(normalized, null, indent);
    if (json === undefined) {
      throw new Error('O conteúdo YAML não pôde ser serializado em JSON.');
    }
    return json;
  } catch (err: unknown) {
    if (err instanceof TypeError || err instanceof RangeError) {
      throw new Error(CIRCULAR_DATA_ERROR);
    }
    throw err;
  }
}

/** Normaliza e formata YAML mantendo lineWidth: -1 e noRefs: true. */
export function formatYaml(input: string, opts: YamlConvertOptions = {}): string {
  const indent = clampIndent(opts.indent ?? 2);
  const sortKeys = opts.sortKeys ?? false;
  const allowMultiDoc = opts.allowMultiDoc ?? false;

  if (input.trim() === '') {
    throw new Error('Entrada YAML vazia.');
  }

  try {
    if (allowMultiDoc) {
      const docs = loadAll(input);
      if (docs.length === 0) {
        throw new Error('Entrada YAML vazia.');
      }
      return docs
        .map((doc) => {
          if (hasCircularReference(doc)) {
            throw new Error(CIRCULAR_DATA_ERROR);
          }
          return dump(sortKeys ? sortObjectKeys(doc) : doc, {
            indent,
            sortKeys,
            lineWidth: -1,
            noRefs: true,
          }).trimEnd();
        })
        .join('\n---\n');
    }

    const doc = load(input);
    if (doc === undefined) {
      throw new Error('Entrada YAML vazia.');
    }
    if (hasCircularReference(doc)) {
      throw new Error(CIRCULAR_DATA_ERROR);
    }
    return dump(sortKeys ? sortObjectKeys(doc) : doc, {
      indent,
      sortKeys,
      lineWidth: -1,
      noRefs: true,
    }).trimEnd();
  } catch (err: unknown) {
    if (err instanceof YAMLException) {
      const details = extractStructuredError(err, input);
      const loc =
        details.line !== undefined && details.column !== undefined
          ? ` (Linha ${details.line}, Coluna ${details.column})`
          : '';
      throw new Error(`${details.message}${loc}`);
    }
    if (err instanceof RangeError) {
      throw new Error(CIRCULAR_DATA_ERROR);
    }
    throw err;
  }
}

// ============================================================================
// CSV <-> JSON (RFC-4180)
// ============================================================================

export type CsvDelimiter = ',' | ';' | '\t';

export interface CsvParseOptions {
  delimiter?: CsvDelimiter | string;
}

export interface CsvToJsonOptions extends CsvParseOptions {
  hasHeader?: boolean;
  indent?: number;
}

export interface JsonToCsvOptions {
  delimiter?: CsvDelimiter | string;
  lineEnding?: '\n' | '\r\n';
  includeHeader?: boolean;
}

export interface CsvToJsonResult {
  json: string;
  records: Record<string, string>[];
  headers: string[];
  rowCount: number;
}

function validateDelimiter(delimiter: string): string {
  if (delimiter.length !== 1 || delimiter === '"' || delimiter === '\n' || delimiter === '\r') {
    throw new Error('Delimitador CSV inválido. Use apenas um caractere válido (ex: ",", ";" ou "\\t").');
  }
  return delimiter;
}

/** Detecta automaticamente o delimitador provável (',', ';' ou '\t') fora de aspas. */
export function detectCsvDelimiter(csvText: string): CsvDelimiter {
  const cleaned = csvText.startsWith('\uFEFF') ? csvText.slice(1) : csvText;
  const candidates: CsvDelimiter[] = [',', ';', '\t'];
  const sampleLines: string[] = [];

  let inQuotes = false;
  let currentLine = '';
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === '"') {
      if (inQuotes && cleaned[i + 1] === '"') {
        currentLine += '""';
        i++;
      } else {
        inQuotes = !inQuotes;
        currentLine += ch;
      }
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && cleaned[i + 1] === '\n') i++;
      if (currentLine.trim().length > 0) {
        sampleLines.push(currentLine);
        if (sampleLines.length >= 5) break;
      }
      currentLine = '';
    } else {
      currentLine += ch;
    }
  }
  if (sampleLines.length < 5 && currentLine.trim().length > 0) {
    sampleLines.push(currentLine);
  }

  if (sampleLines.length === 0) return ',';

  let bestDelimiter: CsvDelimiter = ',';
  let bestScore = -1;

  for (const cand of candidates) {
    const counts = sampleLines.map((line) => {
      let count = 0;
      let quoted = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (quoted && line[i + 1] === '"') {
            i++;
          } else {
            quoted = !quoted;
          }
        } else if (ch === cand && !quoted) {
          count++;
        }
      }
      return count;
    });

    const total = counts.reduce((acc, c) => acc + c, 0);
    if (total === 0) continue;

    const minCount = Math.min(...counts);
    const maxCount = Math.max(...counts);
    const consistencyBonus = minCount > 0 && minCount === maxCount ? 1000 : 0;
    const score = consistencyBonus + total;

    if (score > bestScore) {
      bestScore = score;
      bestDelimiter = cand;
    }
  }

  return bestDelimiter;
}

/** Faz parsing RFC-4180 completo de texto CSV via máquina de estados. */
export function parseCsv(csvText: string, options: CsvParseOptions = {}): string[][] {
  const delimiter = validateDelimiter(options.delimiter ?? ',');
  const text = csvText.startsWith('\uFEFF') ? csvText.slice(1) : csvText;

  if (text.length === 0) {
    return [];
  }

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let hasField = false;
  let justClosedQuote = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
          justClosedQuote = true;
        }
      } else {
        field += ch;
      }
    } else if (justClosedQuote) {
      if (ch === delimiter) {
        row.push(field);
        field = '';
        hasField = false;
        justClosedQuote = false;
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && text[i + 1] === '\n') {
          i++;
        }
        row.push(field);
        rows.push(row);
        field = '';
        row = [];
        hasField = false;
        justClosedQuote = false;
      } else {
        throw new Error('CSV inválido: caractere inesperado após aspas de fechamento.');
      }
    } else {
      if (ch === '"') {
        if (!hasField && field.length === 0) {
          inQuotes = true;
          hasField = true;
        } else {
          throw new Error('CSV inválido: aspas inesperadas no meio de um campo não entre aspas.');
        }
      } else if (ch === delimiter) {
        row.push(field);
        field = '';
        hasField = false;
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && text[i + 1] === '\n') {
          i++;
        }
        row.push(field);
        rows.push(row);
        field = '';
        row = [];
        hasField = false;
      } else {
        field += ch;
        hasField = true;
      }
    }
  }

  if (inQuotes) {
    throw new Error('CSV inválido: aspas não fechadas.');
  }

  if (hasField || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

function makeUniqueHeader(raw: string, index: number, used: Set<string>): string {
  const base = raw.trim() !== '' ? raw.trim() : `col_${index + 1}`;
  if (!used.has(base)) {
    used.add(base);
    return base;
  }
  let suffix = 2;
  while (used.has(`${base}_${suffix}`)) {
    suffix++;
  }
  const unique = `${base}_${suffix}`;
  used.add(unique);
  return unique;
}

/** Converte texto CSV para JSON formatado, lidando com cabeçalhos duplicados e linhas irregulares. */
export function csvToJson(csvText: string, options: CsvToJsonOptions = {}): CsvToJsonResult {
  const hasHeader = options.hasHeader ?? true;
  const indent = clampIndent(options.indent ?? 2);
  const rows = parseCsv(csvText, options);

  if (rows.length === 0) {
    return {
      json: '[]',
      records: [],
      headers: [],
      rowCount: 0,
    };
  }

  const usedHeaders = new Set<string>();
  const headers: string[] = [];
  let dataRows: string[][];

  if (hasHeader) {
    for (let i = 0; i < rows[0].length; i++) {
      headers.push(makeUniqueHeader(rows[0][i], i, usedHeaders));
    }
    dataRows = rows.slice(1);
  } else {
    const maxCols = Math.max(...rows.map((r) => r.length));
    for (let i = 0; i < maxCols; i++) {
      headers.push(makeUniqueHeader('', i, usedHeaders));
    }
    dataRows = rows;
  }

  for (const dataRow of dataRows) {
    while (headers.length < dataRow.length) {
      headers.push(makeUniqueHeader('', headers.length, usedHeaders));
    }
  }

  const records: Record<string, string>[] = dataRows.map((dataRow) => {
    const obj: Record<string, string> = {};
    for (let i = 0; i < headers.length; i++) {
      Object.defineProperty(obj, headers[i], {
        value: dataRow[i] ?? '',
        enumerable: true,
        configurable: true,
        writable: true,
      });
    }
    return obj;
  });

  return {
    json: JSON.stringify(records, null, indent),
    records,
    headers,
    rowCount: records.length,
  };
}

export function escapeCsvCell(value: unknown, delimiter: string): string {
  if (value === null || value === undefined) {
    return '';
  }
  const str = typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (
    str.includes(delimiter) ||
    str.includes('"') ||
    str.includes('\n') ||
    str.includes('\r')
  ) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Converte um array JSON de objetos (ou string JSON) para texto CSV RFC-4180. */
export function jsonToCsv(jsonInput: string | unknown[], options: JsonToCsvOptions = {}): string {
  const delimiter = validateDelimiter(options.delimiter ?? ',');
  const lineEnding = options.lineEnding ?? '\n';
  const includeHeader = options.includeHeader ?? true;

  let parsed: unknown;
  if (typeof jsonInput === 'string') {
    if (jsonInput.trim() === '') {
      throw new Error('Entrada JSON vazia.');
    }
    parsed = JSON.parse(jsonInput);
  } else {
    parsed = jsonInput;
  }

  if (!Array.isArray(parsed)) {
    throw new Error('O JSON deve ser um array de objetos (ex: [{"nome": "Ana"}]).');
  }

  if (parsed.length === 0) {
    return '';
  }

  const headerSet = new Set<string>();
  const objects: Record<string, unknown>[] = [];

  for (const item of parsed) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      throw new Error('Todos os itens do array JSON devem ser objetos.');
    }
    const rec = item as Record<string, unknown>;
    objects.push(rec);
    for (const key of Object.keys(rec)) {
      headerSet.add(key);
    }
  }

  const headers = Array.from(headerSet);
  if (headers.length === 0) {
    return '';
  }

  const lines: string[] = [];
  if (includeHeader) {
    lines.push(headers.map((h) => escapeCsvCell(h, delimiter)).join(delimiter));
  }

  for (const obj of objects) {
    lines.push(
      headers
        .map((h) => escapeCsvCell(Object.hasOwn(obj, h) ? obj[h] : undefined, delimiter))
        .join(delimiter),
    );
  }

  return lines.join(lineEnding);
}

// ============================================================================
// Base64 (UTF-8 seguro) & URL Encoding
// ============================================================================

export type UrlEncodeMode = 'component' | 'full';

/** Remove prefixo opcional `data:<mime>;base64,` retornando MIME e payload Base64 em tempo linear. */
export function stripDataUrlPrefix(input: string): { base64: string; mimeType?: string } {
  const trimmed = input.trim();
  if (!trimmed.slice(0, 5).toLowerCase().startsWith('data:')) {
    return { base64: input };
  }
  const commaIndex = trimmed.indexOf(',');
  if (commaIndex === -1) {
    return { base64: input };
  }
  const header = trimmed.slice(5, commaIndex);
  const parts = header.split(';');
  if (parts.length < 2 || parts[parts.length - 1].toLowerCase() !== 'base64') {
    return { base64: input };
  }
  const mime = parts[0].trim();
  return {
    base64: trimmed.slice(commaIndex + 1),
    mimeType: mime.length > 0 ? mime : undefined,
  };
}

/** Converte Uint8Array em Base64 usando leitura em blocos (evita stack overflow). */
export function bytesToBase64(bytes: Uint8Array, urlSafe = false): string {
  const CHUNK_SIZE = 0x8000;
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
    const slice = bytes.subarray(i, Math.min(i + CHUNK_SIZE, bytes.length));
    chunks.push(String.fromCharCode(...slice));
  }
  const base64 = globalThis.btoa(chunks.join(''));
  if (!urlSafe) {
    return base64;
  }
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Decodifica Base64 (padrão, URL-safe ou Data URL) validando caracteres e padding. */
export function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const { base64: payload } = stripDataUrlPrefix(base64);
  const cleaned = payload.replace(/\s+/g, '');
  if (cleaned.length === 0) {
    return new Uint8Array(0);
  }

  const normalized = cleaned.replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(normalized)) {
    throw new Error('Base64 inválido: caracteres ou preenchimento incorretos.');
  }

  const hasPadding = normalized.includes('=');
  let padded = normalized;

  if (hasPadding) {
    if (normalized.length % 4 !== 0) {
      throw new Error('Base64 inválido: caracteres ou preenchimento incorretos.');
    }
  } else {
    if (normalized.length % 4 === 1) {
      throw new Error('Base64 inválido: caracteres ou preenchimento incorretos.');
    }
    const rem = normalized.length % 4;
    if (rem !== 0) {
      padded = normalized + '='.repeat(4 - rem);
    }
  }

  let binary: string;
  try {
    binary = globalThis.atob(padded);
  } catch {
    throw new Error('Base64 inválido: caracteres ou preenchimento incorretos.');
  }

  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** Codifica texto UTF-8 em Base64 (padrão ou URL-safe). */
export function encodeBase64Utf8(text: string, urlSafe = false): string {
  const bytes = new TextEncoder().encode(text);
  return bytesToBase64(bytes, urlSafe);
}

/** Decodifica Base64 para string UTF-8 estrita (rejeita sequências inválidas). */
export function decodeBase64Utf8(base64: string): string {
  const bytes = base64ToBytes(base64);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('Os bytes decodificados não formam texto UTF-8 válido.');
  }
}

/** Codifica texto/URL usando encodeURIComponent ('component') ou encodeURI ('full'). */
export function encodeUrlValue(text: string, mode: UrlEncodeMode = 'component'): string {
  return mode === 'component' ? encodeURIComponent(text) : encodeURI(text);
}

/** Decodifica texto/URL validando sequências %XX malformadas. */
export function decodeUrlValue(text: string, mode: UrlEncodeMode = 'component'): string {
  try {
    return mode === 'component' ? decodeURIComponent(text) : decodeURI(text);
  } catch {
    throw new Error('Sequência de URL malformada (%XX inválido).');
  }
}

// ============================================================================
// Web Crypto Hashing
// ============================================================================

export const HASH_ALGORITHMS = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'] as const;
export type HashAlgorithm = (typeof HASH_ALGORITHMS)[number];
export type HashInput = string | ArrayBuffer | Uint8Array;
export type AllHashesResult = Record<HashAlgorithm, string>;

/** Converte ArrayBuffer ou Uint8Array para string hexadecimal. */
export function bufferToHex(buffer: ArrayBuffer | Uint8Array, uppercase = false): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return uppercase ? hex.toUpperCase() : hex;
}

function toBufferSource(data: HashInput): BufferSource {
  if (typeof data === 'string') {
    return new TextEncoder().encode(data);
  }
  if (data instanceof ArrayBuffer) {
    return data;
  }
  if (data.buffer instanceof ArrayBuffer) {
    if (data.byteOffset === 0 && data.byteLength === data.buffer.byteLength) {
      return data.buffer;
    }
    return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  }
  return new Uint8Array(data);
}

/** Verifica se Web Crypto (`crypto.subtle.digest`) está disponível no contexto atual. */
export function isWebCryptoAvailable(): boolean {
  return typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.subtle?.digest === 'function';
}

/** Calcula o digest criptográfico usando Web Crypto API (`crypto.subtle`). */
export async function computeHash(
  data: HashInput,
  algorithm: HashAlgorithm,
  uppercase = false,
): Promise<string> {
  if (!isWebCryptoAvailable()) {
    throw new Error('Web Crypto API (crypto.subtle) indisponível neste contexto. Utilize HTTPS ou localhost.');
  }
  const source = toBufferSource(data);
  const digest = await globalThis.crypto.subtle.digest(algorithm, source);
  return bufferToHex(digest, uppercase);
}

/** Calcula SHA-1, SHA-256, SHA-384 e SHA-512 em paralelo para um mesmo conteúdo. */
export async function computeAllHashes(data: HashInput, uppercase = false): Promise<AllHashesResult> {
  if (!isWebCryptoAvailable()) {
    throw new Error('Web Crypto API (crypto.subtle) indisponível neste contexto. Utilize HTTPS ou localhost.');
  }
  const source = toBufferSource(data);
  const [sha1, sha256, sha384, sha512] = await Promise.all([
    globalThis.crypto.subtle.digest('SHA-1', source),
    globalThis.crypto.subtle.digest('SHA-256', source),
    globalThis.crypto.subtle.digest('SHA-384', source),
    globalThis.crypto.subtle.digest('SHA-512', source),
  ]);

  return {
    'SHA-1': bufferToHex(sha1, uppercase),
    'SHA-256': bufferToHex(sha256, uppercase),
    'SHA-384': bufferToHex(sha384, uppercase),
    'SHA-512': bufferToHex(sha512, uppercase),
  };
}

/** Compara dois checksums ignorando espaços extras e caixa (case-insensitive). */
export function compareChecksums(actual: string, expected: string): boolean {
  const normActual = actual.trim().toLowerCase();
  const normExpected = expected.trim().toLowerCase();
  return normActual.length > 0 && normActual === normExpected;
}

/** Retorna o algoritmo correspondente ao checksum esperado ou null caso não corresponda. */
export function findMatchingAlgorithm(
  expected: string,
  hashes: Partial<Record<HashAlgorithm, string>>,
): HashAlgorithm | null {
  const normExpected = expected.trim().toLowerCase();
  if (normExpected.length === 0) {
    return null;
  }
  for (const alg of HASH_ALGORITHMS) {
    const candidate = hashes[alg];
    if (candidate && compareChecksums(candidate, normExpected)) {
      return alg;
    }
  }
  return null;
}

// ============================================================================
// Text Diff
// ============================================================================

export type DiffMode = 'lines' | 'words' | 'chars';

export interface TextDiffOptions {
  ignoreCase?: boolean;
  ignoreWhitespace?: boolean;
  maxEditLength?: number;
}

export interface DiffSummary {
  additions: number;
  removals: number;
  unchanged: number;
}

export interface TextDiffResult {
  changes: Change[];
  truncated: boolean;
  summary: DiffSummary;
}

/** Resume quantidades de tokens adicionados, removidos e inalterados. */
export function summarizeDiff(changes: readonly Change[]): DiffSummary {
  let additions = 0;
  let removals = 0;
  let unchanged = 0;

  for (const change of changes) {
    const count = change.count ?? (change.value.length > 0 ? 1 : 0);
    if (change.added) {
      additions += count;
    } else if (change.removed) {
      removals += count;
    } else {
      unchanged += count;
    }
  }

  return { additions, removals, unchanged };
}

/** Calcula diff por linhas, palavras ou caracteres com proteção contra undefined em maxEditLength. */
export function computeTextDiff(
  oldText: string,
  newText: string,
  mode: DiffMode = 'lines',
  options: TextDiffOptions = {},
): TextDiffResult {
  let raw: Change[] | undefined;

  if (mode === 'lines') {
    const opts: LinesOptions = {
      ignoreCase: options.ignoreCase,
      ignoreWhitespace: options.ignoreWhitespace,
      maxEditLength: options.maxEditLength,
    };
    raw = diffLines(oldText, newText, opts);
  } else if (mode === 'words') {
    const opts: WordsOptions = {
      ignoreCase: options.ignoreCase,
      ignoreWhitespace: options.ignoreWhitespace,
      maxEditLength: options.maxEditLength,
    };
    raw = diffWords(oldText, newText, opts);
  } else {
    const opts: BaseOptions = {
      ignoreCase: options.ignoreCase,
      maxEditLength: options.maxEditLength,
    };
    raw = diffChars(oldText, newText, opts);
  }

  if (raw === undefined) {
    return {
      changes: [],
      truncated: true,
      summary: { additions: 0, removals: 0, unchanged: 0 },
    };
  }

  return {
    changes: raw,
    truncated: false,
    summary: summarizeDiff(raw),
  };
}

/** Gera patch unificado padrão entre dois textos. */
export function formatUnifiedPatch(
  oldText: string,
  newText: string,
  oldFileName = 'original.txt',
  newFileName = 'modificado.txt',
): string {
  return createTwoFilesPatch(oldFileName, newFileName, oldText, newText);
}
