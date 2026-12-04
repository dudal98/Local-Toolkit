/**
 * Fase 3 (onda 3A-2): operações extras para JSON Studio e CSV Studio.
 * Funções puras, sem DOM, seguras para SSR e testes.
 */

import { parseLooseNumber, serializeCsv } from './data-studio';
import { locale } from '../i18n';

const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

// ============================================================================
// JSON: achatar e desachatar
// ============================================================================

export type FlatValue = string | number | boolean | null | Record<string, never> | never[];

/**
 * Achata objetos e listas em chaves com caminho: {"a":{"b":[1]}} → {"a.b.0": 1}
 * (ou "a.b[0]" com `bracketArrays`). Objetos e listas vazios são mantidos.
 */
export function flattenJson(value: unknown, separator = '.', bracketArrays = false): Record<string, FlatValue> {
  const out: Record<string, FlatValue> = {};
  const walk = (v: unknown, path: string) => {
    if (Array.isArray(v)) {
      if (v.length === 0) {
        if (path) out[path] = [];
        return;
      }
      v.forEach((item, i) => walk(item, bracketArrays ? `${path}[${i}]` : path ? `${path}${separator}${i}` : String(i)));
      return;
    }
    if (v !== null && typeof v === 'object') {
      const entries = Object.entries(v as Record<string, unknown>);
      if (entries.length === 0) {
        if (path) out[path] = {};
        return;
      }
      for (const [k, child] of entries) walk(child, path ? `${path}${separator}${k}` : k);
      return;
    }
    out[path || '$'] = v as FlatValue;
  };
  walk(value, '');
  return out;
}

/** Desfaz o `flattenJson`. Segmentos numéricos viram índices de lista. */
export function unflattenJson(flat: Record<string, unknown>, separator = '.'): unknown {
  if (flat === null || typeof flat !== 'object' || Array.isArray(flat)) throw new Error('Esperado um objeto de chaves achatadas.');
  let root: unknown = undefined;
  const isIndex = (s: string) => /^(0|[1-9]\d*)$/.test(s);
  for (const [key, value] of Object.entries(flat)) {
    if (key === '$') {
      root = value;
      continue;
    }
    const parts = key
      .replace(/\[(\d+)\]/g, `${separator}$1`)
      .split(separator)
      .filter((p, i) => p !== '' || i > 0);
    if (parts.some((p) => FORBIDDEN_KEYS.has(p))) throw new Error(`Chave não permitida: "${key}".`);
    if (root === undefined) root = isIndex(parts[0]) ? [] : {};
    let node = root as Record<string, unknown>;
    parts.forEach((part, i) => {
      const last = i === parts.length - 1;
      if (last) {
        node[part] = value;
        return;
      }
      const existing = node[part];
      if (existing === undefined || existing === null || typeof existing !== 'object') {
        node[part] = isIndex(parts[i + 1]) ? [] : {};
      }
      node = node[part] as Record<string, unknown>;
    });
  }
  return root ?? {};
}

// ============================================================================
// JSON: escapar e desescapar strings
// ============================================================================

/** Texto → conteúdo de string JSON (sem as aspas externas). */
export function escapeJsonString(text: string): string {
  return JSON.stringify(text).slice(1, -1);
}

/** Conteúdo de string JSON (com ou sem aspas externas) → texto. */
export function unescapeJsonString(input: string): string {
  const t = input.trim();
  const quoted = t.length >= 2 && t.startsWith('"') && t.endsWith('"') ? t : `"${input}"`;
  try {
    const v: unknown = JSON.parse(quoted);
    if (typeof v !== 'string') throw new Error();
    return v;
  } catch {
    throw new Error('Sequência de escape inválida. Confira barras invertidas e aspas sem escape.');
  }
}

// ============================================================================
// JSON → TypeScript
// ============================================================================

export interface TsOptions {
  rootName: string;
  useType: boolean;
  readonly: boolean;
}

export const DEFAULT_TS_OPTIONS: TsOptions = { rootName: 'Root', useType: false, readonly: false };

function pascal(s: string): string {
  const words = s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean);
  const name = words.map((w) => w[0].toUpperCase() + w.slice(1)).join('');
  return /^[A-Za-z_]/.test(name) ? name : `T${name}`;
}

function singular(s: string): string {
  if (/ies$/i.test(s)) return s.slice(0, -3) + 'y';
  if (/oes$/i.test(s) || /ses$/i.test(s)) return s.slice(0, -2);
  if (/s$/i.test(s) && !/ss$/i.test(s)) return s.slice(0, -1);
  return `${s}Item`;
}

/** Gera interfaces (ou types) TypeScript a partir de um exemplo de JSON. */
export function jsonToTypeScript(value: unknown, o: TsOptions = DEFAULT_TS_OPTIONS): string {
  const decls: string[] = [];
  const used = new Set<string>();
  const uniqueName = (base: string) => {
    let name = pascal(base) || 'Item';
    let n = 2;
    while (used.has(name)) name = `${pascal(base)}${n++}`;
    used.add(name);
    return name;
  };
  const keyName = (k: string) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k));

  const typeOf = (samples: unknown[], nameHint: string): string => {
    const kinds = new Set<string>();
    const objects: Record<string, unknown>[] = [];
    const arrays: unknown[][] = [];
    for (const s of samples) {
      if (s === null) kinds.add('null');
      else if (Array.isArray(s)) arrays.push(s);
      else if (typeof s === 'object') objects.push(s as Record<string, unknown>);
      else kinds.add(typeof s);
    }
    const parts = [...kinds].filter((k) => k !== 'null');
    if (objects.length) parts.push(declareObject(objects, nameHint));
    if (arrays.length) {
      const inner = typeOf(arrays.flat(), singular(nameHint));
      parts.push(inner.includes('|') ? `(${inner})[]` : `${inner}[]`);
    }
    if (kinds.has('null')) parts.push('null');
    if (parts.length === 0) return 'unknown';
    return parts.join(' | ');
  };

  const declareObject = (objects: Record<string, unknown>[], nameHint: string): string => {
    const name = uniqueName(nameHint);
    const keys: string[] = [];
    for (const obj of objects) for (const k of Object.keys(obj)) if (!keys.includes(k)) keys.push(k);
    const ro = o.readonly ? 'readonly ' : '';
    const lines = keys.map((k) => {
      const present = objects.filter((obj) => k in obj).map((obj) => obj[k]);
      const optional = present.length < objects.length ? '?' : '';
      return `  ${ro}${keyName(k)}${optional}: ${typeOf(present, k)};`;
    });
    const body = lines.length ? `{\n${lines.join('\n')}\n}` : '{}';
    decls.push(o.useType ? `export type ${name} = ${body};` : `export interface ${name} ${body}`);
    return name;
  };

  const root = typeOf([value], o.rootName || 'Root');
  if (!used.has(root.replace(/\[\]$/, ''))) decls.push(`export type ${pascal(o.rootName || 'Root')} = ${root};`);
  return decls.reverse().join('\n\n');
}

// ============================================================================
// SQL INSERT a partir de JSON e CSV
// ============================================================================

export type SqlValue = string | number | boolean | null;

export interface SqlInsertOptions {
  table: string;
  multiRow: boolean;
  createTable: boolean;
}

export const DEFAULT_SQL_INSERT: SqlInsertOptions = { table: 'tabela', multiRow: false, createTable: false };

function sqlIdent(s: string): string {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(s) ? s : `"${s.replace(/"/g, '""')}"`;
}

function sqlLiteral(v: SqlValue): string {
  if (v === null) return 'NULL';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  return `'${v.replace(/'/g, "''")}'`;
}

function sqlColumnType(values: SqlValue[]): string {
  const present = values.filter((v) => v !== null);
  if (present.length === 0) return 'TEXT';
  if (present.every((v) => typeof v === 'boolean')) return 'BOOLEAN';
  if (present.every((v) => typeof v === 'number' && Number.isInteger(v))) return 'INTEGER';
  if (present.every((v) => typeof v === 'number')) return 'NUMERIC';
  const maxLen = Math.max(...present.map((v) => String(v).length));
  return maxLen <= 255 ? `VARCHAR(${Math.max(16, 2 ** Math.ceil(Math.log2(maxLen || 1)))})` : 'TEXT';
}

export function buildSqlInserts(columns: readonly string[], rows: readonly (readonly SqlValue[])[], o: SqlInsertOptions = DEFAULT_SQL_INSERT): string {
  if (columns.length === 0 || rows.length === 0) return '';
  const table = sqlIdent(o.table.trim() || 'tabela');
  const cols = columns.map(sqlIdent).join(', ');
  const out: string[] = [];
  if (o.createTable) {
    const defs = columns.map((c, i) => `  ${sqlIdent(c)} ${sqlColumnType(rows.map((r) => r[i] ?? null))}`);
    out.push(`CREATE TABLE ${table} (\n${defs.join(',\n')}\n);`);
  }
  const tuple = (r: readonly SqlValue[]) => `(${columns.map((_, i) => sqlLiteral(r[i] ?? null)).join(', ')})`;
  if (o.multiRow) out.push(`INSERT INTO ${table} (${cols}) VALUES\n${rows.map((r) => `  ${tuple(r)}`).join(',\n')};`);
  else out.push(rows.map((r) => `INSERT INTO ${table} (${cols}) VALUES ${tuple(r)};`).join('\n'));
  return out.join('\n\n');
}

/** Lista de objetos (ou um objeto) JSON → INSERTs. Valores aninhados viram texto JSON. */
export function jsonToSqlInserts(value: unknown, o: SqlInsertOptions = DEFAULT_SQL_INSERT): string {
  const list = Array.isArray(value) ? value : [value];
  if (!list.every((r) => r !== null && typeof r === 'object' && !Array.isArray(r))) {
    throw new Error('Para gerar INSERT, use um objeto ou uma lista de objetos.');
  }
  const objs = list as Record<string, unknown>[];
  const columns: string[] = [];
  for (const obj of objs) for (const k of Object.keys(obj)) if (!columns.includes(k)) columns.push(k);
  const rows = objs.map((obj) =>
    columns.map((c): SqlValue => {
      const v = obj[c];
      if (v === undefined || v === null) return null;
      if (typeof v === 'object') return JSON.stringify(v);
      return v as SqlValue;
    }),
  );
  return buildSqlInserts(columns, rows, o);
}

/**
 * Linhas CSV → INSERTs. Colunas em que todo valor preenchido é número viram números
 * (aceita "1.234,56"); células vazias viram NULL (opcional).
 */
export function csvToSqlInserts(headers: readonly string[], rows: readonly (readonly string[])[], o: SqlInsertOptions = DEFAULT_SQL_INSERT, emptyAsNull = true): string {
  const numeric = headers.map((_, c) => {
    const filled = rows.map((r) => (r[c] ?? '').trim()).filter(Boolean);
    return filled.length > 0 && filled.every((v) => parseLooseNumber(v) !== null && !/^0\d/.test(v));
  });
  const values = rows.map((r) =>
    headers.map((_, c): SqlValue => {
      const raw = r[c] ?? '';
      if (!raw.trim()) return emptyAsNull ? null : '';
      return numeric[c] ? parseLooseNumber(raw) : raw;
    }),
  );
  return buildSqlInserts(headers, values, o);
}

// ============================================================================
// CSV: dividir, juntar e filtrar colunas
// ============================================================================

export interface Table {
  headers: string[];
  rows: string[][];
}

export function splitColumn(t: Table, column: number, separator: string, maxParts = 0): Table {
  if (column < 0 || column >= t.headers.length) return t;
  if (!separator) return t;
  const pieces = t.rows.map((r) => {
    const cell = r[column] ?? '';
    const parts = cell.split(separator);
    if (maxParts > 1 && parts.length > maxParts) return [...parts.slice(0, maxParts - 1), parts.slice(maxParts - 1).join(separator)];
    return parts;
  });
  const width = Math.max(1, ...pieces.map((p) => p.length));
  const base = t.headers[column];
  const newHeaders = Array.from({ length: width }, (_, i) => `${base}_${i + 1}`);
  return {
    headers: [...t.headers.slice(0, column), ...newHeaders, ...t.headers.slice(column + 1)],
    rows: t.rows.map((r, ri) => [...r.slice(0, column), ...Array.from({ length: width }, (_, i) => (pieces[ri][i] ?? '').trim()), ...r.slice(column + 1)]),
  };
}

export function mergeColumns(t: Table, columns: readonly number[], separator: string, newName: string, keepOriginals = false): Table {
  const cols = [...new Set(columns)].filter((c) => c >= 0 && c < t.headers.length).sort((a, b) => a - b);
  if (cols.length < 2) return t;
  const at = cols[0];
  const merged = t.rows.map((r) =>
    cols
      .map((c) => r[c] ?? '')
      .filter((v) => v.trim() !== '')
      .join(separator),
  );
  const drop = keepOriginals ? new Set<number>() : new Set(cols);
  const headers: string[] = [];
  const rowsOut: string[][] = t.rows.map(() => []);
  t.headers.forEach((h, i) => {
    if (i === at) {
      headers.push(newName || t.headers.filter((_, j) => cols.includes(j)).join('_'));
      rowsOut.forEach((row, ri) => row.push(merged[ri]));
    }
    if (!drop.has(i)) {
      headers.push(h);
      rowsOut.forEach((row, ri) => row.push(t.rows[ri][i] ?? ''));
    }
  });
  return { headers, rows: rowsOut };
}

export type FilterOp = 'contains' | 'notContains' | 'equals' | 'notEquals' | 'startsWith' | 'endsWith' | 'gt' | 'lt' | 'empty' | 'notEmpty' | 'regex';

export const FILTER_OPS: ReadonlyArray<{ id: FilterOp; label: string }> = [
  { id: 'contains', label: 'contém' },
  { id: 'notContains', label: 'não contém' },
  { id: 'equals', label: 'é igual a' },
  { id: 'notEquals', label: 'é diferente de' },
  { id: 'startsWith', label: 'começa com' },
  { id: 'endsWith', label: 'termina com' },
  { id: 'gt', label: 'maior que (número)' },
  { id: 'lt', label: 'menor que (número)' },
  { id: 'empty', label: 'está vazia' },
  { id: 'notEmpty', label: 'está preenchida' },
  { id: 'regex', label: 'casa com regex' },
];

export function filterRows(t: Table, column: number, op: FilterOp, value: string, caseSensitive = false): { table: Table; error: string | null } {
  if (column < 0 || column >= t.headers.length) return { table: t, error: null };
  const norm = (s: string) => (caseSensitive ? s : s.toLocaleLowerCase('pt-BR'));
  const needle = norm(value);
  let re: RegExp | null = null;
  if (op === 'regex') {
    try {
      re = new RegExp(value, caseSensitive ? 'u' : 'iu');
    } catch (e) {
      return { table: t, error: e instanceof Error ? `Regex inválida: ${e.message}` : 'Regex inválida.' };
    }
  }
  const target = parseLooseNumber(value);
  const test = (raw: string): boolean => {
    const cell = norm(raw.trim());
    switch (op) {
      case 'contains':
        return cell.includes(needle);
      case 'notContains':
        return !cell.includes(needle);
      case 'equals':
        return cell === needle.trim();
      case 'notEquals':
        return cell !== needle.trim();
      case 'startsWith':
        return cell.startsWith(needle);
      case 'endsWith':
        return cell.endsWith(needle);
      case 'gt':
      case 'lt': {
        const n = parseLooseNumber(raw);
        if (n === null || target === null) return false;
        return op === 'gt' ? n > target : n < target;
      }
      case 'empty':
        return cell === '';
      case 'notEmpty':
        return cell !== '';
      case 'regex':
        return re!.test(raw);
    }
  };
  return { table: { headers: t.headers, rows: t.rows.filter((r) => test(r[column] ?? '')) }, error: null };
}

// ============================================================================
// CSV: validação
// ============================================================================

export interface CsvIssue {
  line: number;
  severity: 'erro' | 'aviso';
  message: string;
}

export interface CsvValidation {
  valid: boolean;
  rows: number;
  columns: number;
  issues: CsvIssue[];
}

/** Valida estrutura de CSV (RFC 4180) com o número da linha física de cada problema. */
export function validateCsv(text: string, delimiter = ','): CsvValidation {
  const src = text.startsWith('﻿') ? text.slice(1) : text;
  const issues: CsvIssue[] = [];
  const records: { line: number; cells: string[]; rawCells: string[] }[] = [];
  let line = 1;
  let recordLine = 1;
  let cells: string[] = [];
  let rawCells: string[] = [];
  let field = '';
  let raw = '';
  let inQuotes = false;
  let quoteOpenedAt = 0;
  let afterQuote = false;
  const pushField = () => {
    cells.push(field);
    rawCells.push(raw);
    field = '';
    raw = '';
    afterQuote = false;
  };
  const pushRecord = () => {
    pushField();
    records.push({ line: recordLine, cells, rawCells });
    cells = [];
    rawCells = [];
  };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          raw += '""';
          i++;
        } else {
          inQuotes = false;
          afterQuote = true;
          raw += ch;
        }
      } else {
        if (ch === '\n') line++;
        field += ch;
        raw += ch;
      }
      continue;
    }
    if (ch === delimiter) {
      pushField();
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      pushRecord();
      line++;
      recordLine = line;
    } else if (ch === '"') {
      if (raw === '') {
        inQuotes = true;
        quoteOpenedAt = line;
        raw += ch;
      } else {
        issues.push({ line, severity: 'aviso', message: 'Aspas no meio de um campo sem estar entre aspas; use "" para escapar.' });
        field += ch;
        raw += ch;
      }
    } else {
      if (afterQuote && !/\s/.test(ch)) {
        issues.push({ line, severity: 'erro', message: 'Texto depois de fechar as aspas de um campo.' });
        afterQuote = false;
      }
      field += ch;
      raw += ch;
    }
  }
  if (inQuotes) issues.push({ line: quoteOpenedAt, severity: 'erro', message: 'Aspas abertas e nunca fechadas.' });
  if (src.length > 0 && !/[\r\n]$/.test(src)) pushRecord();
  else if (raw !== '' || cells.length) pushRecord();

  const nonEmpty = records.filter((r) => !(r.cells.length === 1 && r.cells[0] === ''));
  records.forEach((r) => {
    if (r.cells.length === 1 && r.cells[0] === '') issues.push({ line: r.line, severity: 'aviso', message: 'Linha vazia.' });
  });
  if (nonEmpty.length === 0) return { valid: false, rows: 0, columns: 0, issues: [{ line: 1, severity: 'erro', message: 'Arquivo vazio.' }] };

  const header = nonEmpty[0];
  const expected = header.cells.length;
  const seen = new Map<string, number>();
  header.cells.forEach((h, i) => {
    const name = h.trim();
    if (!name) issues.push({ line: header.line, severity: 'aviso', message: `Cabeçalho da coluna ${i + 1} está vazio.` });
    else if (seen.has(name.toLowerCase())) issues.push({ line: header.line, severity: 'aviso', message: `Cabeçalho repetido: "${name}".` });
    seen.set(name.toLowerCase(), i);
  });
  for (const r of nonEmpty.slice(1)) {
    if (r.cells.length !== expected) {
      issues.push({ line: r.line, severity: 'erro', message: `Tem ${r.cells.length} coluna(s); o cabeçalho tem ${expected}.` });
    }
    if (r.rawCells.some((c) => c !== c.trim() && !c.startsWith('"'))) {
      issues.push({ line: r.line, severity: 'aviso', message: 'Espaços antes ou depois de algum valor.' });
    }
  }
  issues.sort((a, b) => a.line - b.line);
  return { valid: !issues.some((i) => i.severity === 'erro'), rows: nonEmpty.length - 1, columns: expected, issues };
}

// ============================================================================
// CSV: formatos de saída
// ============================================================================

export type CsvFormat = 'minimal' | 'quoteAll' | 'markdown' | 'aligned';

export const CSV_FORMATS: ReadonlyArray<{ id: CsvFormat; label: string }> = [
  { id: 'minimal', label: 'CSV padrão (aspas só quando precisa)' },
  { id: 'quoteAll', label: 'CSV com todas as células entre aspas' },
  { id: 'markdown', label: 'Tabela Markdown' },
  { id: 'aligned', label: 'Texto alinhado (largura fixa)' },
];

function displayWidth(s: string): number {
  return [...s].length;
}

export function formatTable(t: Table, format: CsvFormat, delimiter = ','): string {
  const all = [t.headers, ...t.rows];
  if (format === 'minimal') return serializeCsv(all, delimiter);
  if (format === 'quoteAll') return all.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(delimiter)).join('\n');
  const width = t.headers.length;
  const norm = all.map((r) => Array.from({ length: width }, (_, i) => (r[i] ?? '').replace(/\r?\n/g, ' ')));
  if (format === 'markdown') {
    const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\|/g, '\\|');
    const widths = Array.from({ length: width }, (_, i) => Math.max(3, ...norm.map((r) => displayWidth(esc(r[i])))));
    const line = (r: string[]) => `| ${r.map((c, i) => esc(c) + ' '.repeat(widths[i] - displayWidth(esc(c)))).join(' | ')} |`;
    return [line(norm[0]), `| ${widths.map((w) => '-'.repeat(w)).join(' | ')} |`, ...norm.slice(1).map(line)].join('\n');
  }
  const widths = Array.from({ length: width }, (_, i) => Math.max(...norm.map((r) => displayWidth(r[i]))));
  const line = (r: string[]) => r.map((c, i) => c + ' '.repeat(widths[i] - displayWidth(c))).join('  ').trimEnd();
  return [line(norm[0]), widths.map((w) => '-'.repeat(w)).join('  '), ...norm.slice(1).map(line)].join('\n');
}

// ============================================================================
// CSV: gráfico simples em SVG
// ============================================================================

export type ChartKind = 'bar' | 'line';
export type Aggregate = 'sum' | 'avg' | 'count' | 'none';

export interface ChartPoint {
  label: string;
  value: number;
}

/** Agrupa linhas por uma coluna de rótulo e agrega uma coluna numérica. */
export function chartSeries(t: Table, labelCol: number, valueCol: number, agg: Aggregate, limit = 30): ChartPoint[] {
  if (agg === 'none') {
    return t.rows
      .map((r) => ({ label: r[labelCol] ?? '', value: parseLooseNumber(r[valueCol] ?? '') }))
      .filter((p): p is ChartPoint => p.value !== null)
      .slice(0, limit);
  }
  const groups = new Map<string, { sum: number; n: number; count: number }>();
  for (const r of t.rows) {
    const label = (r[labelCol] ?? '').trim() || '(vazio)';
    const g = groups.get(label) ?? { sum: 0, n: 0, count: 0 };
    g.count++;
    const v = parseLooseNumber(r[valueCol] ?? '');
    if (v !== null) {
      g.sum += v;
      g.n++;
    }
    groups.set(label, g);
  }
  return [...groups]
    .map(([label, g]) => ({ label, value: agg === 'count' ? g.count : agg === 'sum' ? g.sum : g.n ? g.sum / g.n : 0 }))
    .slice(0, limit);
}

function xmlEscape(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function niceNumber(n: number): string {
  return n.toLocaleString(locale(), { maximumFractionDigits: Math.abs(n) < 10 ? 2 : 0 });
}

/** Gera um SVG autônomo (sem scripts nem recursos externos) para baixar ou exibir via <img>. */
export function buildChartSvg(points: readonly ChartPoint[], kind: ChartKind, title = '', color = '#191A23'): string {
  const W = 800;
  const H = 420;
  const m = { top: title ? 48 : 20, right: 20, bottom: 90, left: 70 };
  const iw = W - m.left - m.right;
  const ih = H - m.top - m.bottom;
  const ns = 'http:' + '//www.w3.org/2000/svg';
  const max = Math.max(0, ...points.map((p) => p.value));
  const min = Math.min(0, ...points.map((p) => p.value));
  const span = max - min || 1;
  const y = (v: number) => m.top + ih - ((v - min) / span) * ih;
  const step = points.length ? iw / points.length : iw;
  const parts: string[] = [];
  parts.push(`<svg xmlns="${ns}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="system-ui, sans-serif">`);
  parts.push(`<rect width="${W}" height="${H}" fill="#FFFFFF"/>`);
  if (title) parts.push(`<text x="${W / 2}" y="30" text-anchor="middle" font-size="18" font-weight="600" fill="#191A23">${xmlEscape(title)}</text>`);
  for (let i = 0; i <= 4; i++) {
    const v = min + (span * i) / 4;
    const yy = y(v);
    parts.push(`<line x1="${m.left}" x2="${W - m.right}" y1="${yy.toFixed(1)}" y2="${yy.toFixed(1)}" stroke="#E5E5E5"/>`);
    parts.push(`<text x="${m.left - 8}" y="${(yy + 4).toFixed(1)}" text-anchor="end" font-size="11" fill="#555">${xmlEscape(niceNumber(v))}</text>`);
  }
  parts.push(`<line x1="${m.left}" x2="${W - m.right}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}" stroke="#191A23"/>`);
  if (kind === 'bar') {
    points.forEach((p, i) => {
      const x = m.left + i * step + step * 0.15;
      const top = y(Math.max(0, p.value));
      const h = Math.abs(y(p.value) - y(0));
      parts.push(`<rect x="${x.toFixed(1)}" y="${top.toFixed(1)}" width="${(step * 0.7).toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${xmlEscape(color)}"><title>${xmlEscape(`${p.label}: ${niceNumber(p.value)}`)}</title></rect>`);
    });
  } else if (points.length) {
    const coords = points.map((p, i) => `${(m.left + i * step + step / 2).toFixed(1)},${y(p.value).toFixed(1)}`);
    parts.push(`<polyline points="${coords.join(' ')}" fill="none" stroke="${xmlEscape(color)}" stroke-width="2.5"/>`);
    points.forEach((p, i) => {
      parts.push(`<circle cx="${(m.left + i * step + step / 2).toFixed(1)}" cy="${y(p.value).toFixed(1)}" r="3.5" fill="${xmlEscape(color)}"><title>${xmlEscape(`${p.label}: ${niceNumber(p.value)}`)}</title></circle>`);
    });
  }
  points.forEach((p, i) => {
    const x = m.left + i * step + step / 2;
    const label = p.label.length > 14 ? `${p.label.slice(0, 13)}…` : p.label;
    parts.push(`<text transform="translate(${x.toFixed(1)} ${H - m.bottom + 14}) rotate(-40)" text-anchor="end" font-size="11" fill="#333">${xmlEscape(label)}</text>`);
  });
  parts.push('</svg>');
  return parts.join('');
}
