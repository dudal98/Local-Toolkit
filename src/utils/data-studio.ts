/**
 * Lógica pura das ferramentas de Dados da Fase 2 (M4):
 * CSV Studio, conversão de delimitadores, JSON Schema/Diff, XML, SQL e dados fictícios.
 */
import { escapeCsvCell } from './data';
import { seededRandom } from './design';

// ============================================================================
// CSV
// ============================================================================

export function serializeCsv(rows: readonly (readonly string[])[], delimiter = ',', lineEnding: '\n' | '\r\n' = '\n'): string {
  return rows.map((r) => r.map((c) => escapeCsvCell(c, delimiter)).join(delimiter)).join(lineEnding);
}

/**
 * Neutraliza "CSV injection": células que começam com = + - @ (ou TAB/CR) podem virar fórmulas
 * ao abrir no Excel/Planilhas (ex.: =HYPERLINK(...)). Prefixa com apóstrofo, como recomenda a OWASP.
 * Números negativos legítimos ("-12,5") são preservados.
 */
export function neutralizeCsvFormula(cell: string): string {
  if (!/^[=+\-@\t\r]/.test(cell)) return cell;
  if (/^[-+]?\d[\d.,]*$/.test(cell.trim())) return cell;
  return `'${cell}`;
}

export function protectCsvFormulas(rows: readonly (readonly string[])[]): string[][] {
  return rows.map((r) => r.map(neutralizeCsvFormula));
}

export type ColumnType = 'vazio' | 'inteiro' | 'decimal' | 'booleano' | 'data' | 'e-mail' | 'texto';

export interface ColumnStats {
  name: string;
  type: ColumnType;
  filled: number;
  empty: number;
  unique: number;
  min?: number;
  max?: number;
  mean?: number;
  topValues: Array<{ value: string; count: number }>;
}

/** Interpreta números em formato BR ("1.234,56") e internacional ("1234.56"). */
export function parseLooseNumber(raw: string): number | null {
  const v = raw.trim().replace(/^R\$\s*/, '').replace(/%$/, '');
  if (!v) return null;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(v) || /^-?\d+,\d+$/.test(v)) return Number(v.replace(/\./g, '').replace(',', '.'));
  if (/^-?\d+(\.\d+)?$/.test(v) || /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(v)) return Number(v.replace(/,/g, ''));
  return null;
}

function detectType(values: readonly string[]): ColumnType {
  const filled = values.filter((v) => v.trim() !== '');
  if (filled.length === 0) return 'vazio';
  const all = (fn: (v: string) => boolean) => filled.every(fn);
  if (all((v) => /^-?\d+$/.test(v.trim()))) return 'inteiro';
  if (all((v) => parseLooseNumber(v) !== null)) return 'decimal';
  if (all((v) => /^(true|false|sim|não|nao|yes|no|0|1)$/i.test(v.trim()))) return 'booleano';
  if (all((v) => /^\d{4}-\d{2}-\d{2}([T ][\d:.]+Z?)?$/.test(v.trim()) || /^\d{2}\/\d{2}\/\d{4}$/.test(v.trim()))) return 'data';
  if (all((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()))) return 'e-mail';
  return 'texto';
}

export function analyzeColumns(headers: readonly string[], rows: readonly (readonly string[])[]): ColumnStats[] {
  return headers.map((name, ci) => {
    const values = rows.map((r) => r[ci] ?? '');
    const filled = values.filter((v) => v.trim() !== '');
    const type = detectType(values);
    const counts = new Map<string, number>();
    for (const v of filled) counts.set(v, (counts.get(v) ?? 0) + 1);
    const stats: ColumnStats = {
      name,
      type,
      filled: filled.length,
      empty: values.length - filled.length,
      unique: counts.size,
      topValues: [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([value, count]) => ({ value, count })),
    };
    if (type === 'inteiro' || type === 'decimal') {
      const nums = filled.map((v) => parseLooseNumber(v)!).filter((n) => Number.isFinite(n));
      if (nums.length) {
        stats.min = Math.min(...nums);
        stats.max = Math.max(...nums);
        stats.mean = nums.reduce((a, b) => a + b, 0) / nums.length;
      }
    }
    return stats;
  });
}

export interface CsvCleanOptions {
  trimCells: boolean;
  removeEmptyRows: boolean;
  dedupe: boolean;
  /** Índices de colunas que definem duplicidade; vazio = linha inteira. */
  dedupeColumns?: number[];
  sortColumn?: number;
  sortDirection?: 'asc' | 'desc';
  keepColumns?: number[];
}

export interface CsvCleanResult {
  headers: string[];
  rows: string[][];
  removedEmpty: number;
  removedDuplicates: number;
}

export function cleanCsv(headers: readonly string[], rows: readonly (readonly string[])[], o: CsvCleanOptions): CsvCleanResult {
  const width = headers.length;
  let data = rows.map((r) => Array.from({ length: width }, (_, i) => (o.trimCells ? (r[i] ?? '').trim() : r[i] ?? '')));
  let removedEmpty = 0;
  if (o.removeEmptyRows) {
    const before = data.length;
    data = data.filter((r) => r.some((c) => c.trim() !== ''));
    removedEmpty = before - data.length;
  }
  let removedDuplicates = 0;
  if (o.dedupe) {
    const seen = new Set<string>();
    const cols = o.dedupeColumns?.length ? o.dedupeColumns : null;
    const before = data.length;
    data = data.filter((r) => {
      const key = JSON.stringify(cols ? cols.map((c) => r[c].toLocaleLowerCase('pt-BR')) : r);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    removedDuplicates = before - data.length;
  }
  if (o.sortColumn !== undefined && o.sortColumn >= 0 && o.sortColumn < width) {
    const c = o.sortColumn;
    const dir = o.sortDirection === 'desc' ? -1 : 1;
    const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });
    data = [...data].sort((a, b) => {
      const na = parseLooseNumber(a[c]);
      const nb = parseLooseNumber(b[c]);
      if (na !== null && nb !== null) return (na - nb) * dir;
      return collator.compare(a[c], b[c]) * dir;
    });
  }
  let outHeaders = [...headers];
  if (o.keepColumns?.length) {
    const keep = o.keepColumns.filter((i) => i >= 0 && i < width);
    outHeaders = keep.map((i) => headers[i]);
    data = data.map((r) => keep.map((i) => r[i]));
  }
  return { headers: outHeaders, rows: data, removedEmpty, removedDuplicates };
}

// ============================================================================
// JSON Schema & Diff
// ============================================================================

type JsonValue = null | boolean | number | string | JsonValue[] | { [k: string]: JsonValue };

export interface JsonSchema {
  $schema?: string;
  type?: string | string[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  items?: JsonSchema;
  format?: string;
  additionalProperties?: boolean;
}

function schemaType(v: JsonValue): string {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'number') return Number.isInteger(v) ? 'integer' : 'number';
  return typeof v;
}

function mergeSchemas(a: JsonSchema, b: JsonSchema): JsonSchema {
  const ta = ([] as string[]).concat(a.type ?? []);
  const tb = ([] as string[]).concat(b.type ?? []);
  let types = [...new Set([...ta, ...tb])];
  if (types.includes('integer') && types.includes('number')) types = types.filter((t) => t !== 'integer');
  const merged: JsonSchema = { type: types.length === 1 ? types[0] : types };
  if (a.properties || b.properties) {
    const keys = new Set([...Object.keys(a.properties ?? {}), ...Object.keys(b.properties ?? {})]);
    merged.properties = {};
    for (const k of keys) {
      const pa = a.properties?.[k];
      const pb = b.properties?.[k];
      merged.properties[k] = pa && pb ? mergeSchemas(pa, pb) : (pa ?? pb)!;
    }
    const ra = new Set(a.required ?? []);
    merged.required = (b.required ?? []).filter((k) => ra.has(k));
  }
  if (a.items || b.items) merged.items = a.items && b.items ? mergeSchemas(a.items, b.items) : a.items ?? b.items;
  if (a.format && a.format === b.format) merged.format = a.format;
  return merged;
}

function inferNode(v: JsonValue): JsonSchema {
  const type = schemaType(v);
  if (type === 'object') {
    const obj = v as Record<string, JsonValue>;
    const properties: Record<string, JsonSchema> = {};
    for (const [k, child] of Object.entries(obj)) properties[k] = inferNode(child);
    return { type, properties, required: Object.keys(obj) };
  }
  if (type === 'array') {
    const arr = v as JsonValue[];
    return arr.length ? { type, items: arr.map(inferNode).reduce(mergeSchemas) } : { type, items: {} };
  }
  if (type === 'string') {
    const s = v as string;
    if (/^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+-]\d{2}:\d{2})$/.test(s)) return { type, format: 'date-time' };
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return { type, format: 'date' };
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) return { type, format: 'email' };
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return { type, format: 'uuid' };
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) return { type, format: 'uri' };
  }
  return { type };
}

/** Infere um JSON Schema (draft 2020-12) a partir de um exemplo; arrays mesclam todos os itens. */
export function inferJsonSchema(value: unknown): JsonSchema {
  return { $schema: 'https://json-schema.org/draft/2020-12/schema', ...inferNode(value as JsonValue) };
}

export interface JsonDiffEntry {
  path: string;
  kind: 'added' | 'removed' | 'changed';
  before?: unknown;
  after?: unknown;
}

function pathJoin(base: string, key: string | number): string {
  if (typeof key === 'number') return `${base}[${key}]`;
  return /^[A-Za-z_$][\w$]*$/.test(key) ? `${base}.${key}` : `${base}[${JSON.stringify(key)}]`;
}

/** Diferença estrutural entre dois valores JSON (caminhos no estilo $.a.b[0]). */
export function diffJson(a: unknown, b: unknown, path = '$', out: JsonDiffEntry[] = []): JsonDiffEntry[] {
  const ta = schemaType(a as JsonValue);
  const tb = schemaType(b as JsonValue);
  const isObj = (t: string) => t === 'object';
  if (isObj(ta) && isObj(tb)) {
    const oa = a as Record<string, unknown>;
    const ob = b as Record<string, unknown>;
    for (const k of Object.keys(oa)) {
      if (!Object.hasOwn(ob, k)) out.push({ path: pathJoin(path, k), kind: 'removed', before: oa[k] });
      else diffJson(oa[k], ob[k], pathJoin(path, k), out);
    }
    for (const k of Object.keys(ob)) if (!Object.hasOwn(oa, k)) out.push({ path: pathJoin(path, k), kind: 'added', after: ob[k] });
    return out;
  }
  if (ta === 'array' && tb === 'array') {
    const aa = a as unknown[];
    const ab = b as unknown[];
    for (let i = 0; i < Math.max(aa.length, ab.length); i++) {
      if (i >= aa.length) out.push({ path: pathJoin(path, i), kind: 'added', after: ab[i] });
      else if (i >= ab.length) out.push({ path: pathJoin(path, i), kind: 'removed', before: aa[i] });
      else diffJson(aa[i], ab[i], pathJoin(path, i), out);
    }
    return out;
  }
  if (JSON.stringify(a) !== JSON.stringify(b)) out.push({ path, kind: 'changed', before: a, after: b });
  return out;
}

/** Consulta simples por caminho: "usuarios[0].nome", "$.a.b", "itens[*].id". */
export function queryJsonPath(value: unknown, rawPath: string): unknown[] {
  const path = rawPath.trim().replace(/^\$\.?/, '');
  if (!path) return [value];
  const tokens = path.match(/[^.[\]]+|\[\*\]|\[\d+\]|\["[^"]*"\]/g) ?? [];
  let current: unknown[] = [value];
  for (const tok of tokens) {
    const next: unknown[] = [];
    for (const node of current) {
      if (node === null || typeof node !== 'object') continue;
      if (tok === '[*]' || tok === '*') next.push(...(Array.isArray(node) ? node : Object.values(node)));
      else if (/^\[\d+\]$/.test(tok)) {
        const idx = Number(tok.slice(1, -1));
        if (Array.isArray(node) && idx < node.length) next.push(node[idx]);
      } else {
        const key = tok.startsWith('["') ? JSON.parse(tok.slice(1, -1)) : tok;
        if (Object.hasOwn(node as object, key)) next.push((node as Record<string, unknown>)[key]);
      }
    }
    current = next;
  }
  return current;
}

// ============================================================================
// XML
// ============================================================================

export interface XmlValidation {
  valid: boolean;
  error?: string;
  line?: number;
  elements: number;
  maxDepth: number;
}

type XmlToken = { kind: 'open' | 'close' | 'self' | 'text' | 'decl' | 'comment' | 'cdata' | 'doctype' | 'stray'; raw: string; name?: string; start: number };

function tokenizeXml(xml: string): XmlToken[] {
  const tokens: XmlToken[] = [];
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>[]*(\[[\s\S]*?\])?\s*>|<\/?[^<>]+>|[^<]+|</gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const raw = m[0];
    const start = m.index;
    // "<" solto (sem fechar a tag) é ilegal em XML; [^<>] evita varredura quadrática em "<<<<…".
    if (raw === '<') tokens.push({ kind: 'stray', raw, start });
    else if (raw.startsWith('<!--')) tokens.push({ kind: 'comment', raw, start });
    else if (raw.startsWith('<![CDATA[')) tokens.push({ kind: 'cdata', raw, start });
    else if (raw.startsWith('<?')) tokens.push({ kind: 'decl', raw, start });
    else if (/^<!DOCTYPE/i.test(raw)) tokens.push({ kind: 'doctype', raw, start });
    else if (raw.startsWith('</')) tokens.push({ kind: 'close', raw, name: raw.slice(2, -1).trim(), start });
    else if (raw.startsWith('<')) {
      const name = /^<([^\s/>]+)/.exec(raw)?.[1] ?? '';
      tokens.push({ kind: raw.endsWith('/>') ? 'self' : 'open', raw, name, start });
    } else tokens.push({ kind: 'text', raw, start });
  }
  return tokens;
}

function lineOf(xml: string, index: number): number {
  return xml.slice(0, index).split('\n').length;
}

/** Validação de boa formação (tags balanceadas, raiz única, atributos entre aspas). */
export function validateXml(xml: string): XmlValidation {
  const trimmed = xml.trim();
  if (!trimmed) return { valid: false, error: 'Entrada vazia.', elements: 0, maxDepth: 0 };
  const stack: XmlToken[] = [];
  let elements = 0;
  let maxDepth = 0;
  let roots = 0;
  for (const t of tokenizeXml(xml)) {
    if (t.kind === 'stray') {
      return { valid: false, error: 'Caractere "<" solto ou tag sem fechamento ">". Use &lt; para escrever "<" no texto.', line: lineOf(xml, t.start), elements, maxDepth };
    }
    if (t.kind === 'open' || t.kind === 'self') {
      if (!/^<[A-Za-z_][\w.:-]*(\s+[A-Za-z_:][\w.:-]*\s*=\s*("[^"]*"|'[^']*'))*\s*\/?>$/.test(t.raw)) {
        return { valid: false, error: `Tag ou atributo malformado: ${t.raw.slice(0, 60)}`, line: lineOf(xml, t.start), elements, maxDepth };
      }
      if (stack.length === 0) roots++;
      if (roots > 1) return { valid: false, error: 'O XML deve ter um único elemento raiz.', line: lineOf(xml, t.start), elements, maxDepth };
      elements++;
      if (t.kind === 'open') {
        stack.push(t);
        maxDepth = Math.max(maxDepth, stack.length);
      } else maxDepth = Math.max(maxDepth, stack.length + 1);
    } else if (t.kind === 'close') {
      const top = stack.pop();
      if (!top) return { valid: false, error: `Tag de fechamento sem abertura: </${t.name}>`, line: lineOf(xml, t.start), elements, maxDepth };
      if (top.name !== t.name) {
        return { valid: false, error: `Esperado </${top.name}>, encontrado </${t.name}>`, line: lineOf(xml, t.start), elements, maxDepth };
      }
    } else if (t.kind === 'text' && stack.length === 0 && t.raw.trim()) {
      return { valid: false, error: 'Texto fora do elemento raiz.', line: lineOf(xml, t.start), elements, maxDepth };
    }
  }
  if (stack.length) {
    const open = stack[stack.length - 1];
    return { valid: false, error: `Tag não fechada: <${open.name}>`, line: lineOf(xml, open.start), elements, maxDepth };
  }
  if (roots === 0) return { valid: false, error: 'Nenhum elemento encontrado.', elements, maxDepth };
  return { valid: true, elements, maxDepth };
}

/** Reindenta XML; elementos com apenas texto curto ficam na mesma linha. */
export function formatXml(xml: string, indent = 2): string {
  const pad = (d: number) => ' '.repeat(indent * d);
  const tokens = tokenizeXml(xml).filter((t) => !(t.kind === 'text' && !t.raw.trim()));
  const lines: string[] = [];
  let depth = 0;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.kind === 'open') {
      const text = tokens[i + 1];
      const close = tokens[i + 2];
      if (text?.kind === 'text' && close?.kind === 'close' && close.name === t.name) {
        lines.push(`${pad(depth)}${t.raw}${text.raw.trim()}${close.raw}`);
        i += 2;
        continue;
      }
      if (close === undefined && text?.kind === 'close' && text.name === t.name) {
        lines.push(`${pad(depth)}${t.raw}${text.raw}`);
        i += 1;
        continue;
      }
      if (text?.kind === 'close' && text.name === t.name) {
        lines.push(`${pad(depth)}${t.raw}${text.raw}`);
        i += 1;
        continue;
      }
      lines.push(pad(depth) + t.raw);
      depth++;
    } else if (t.kind === 'close') {
      depth = Math.max(0, depth - 1);
      lines.push(pad(depth) + t.raw);
    } else {
      lines.push(pad(depth) + (t.kind === 'text' ? t.raw.trim() : t.raw));
    }
  }
  return lines.join('\n');
}

export function minifyXml(xml: string): string {
  return tokenizeXml(xml)
    .filter((t) => t.kind !== 'comment')
    .map((t) => (t.kind === 'text' ? t.raw.replace(/\s+/g, ' ').trim() : t.raw))
    .join('');
}

// ============================================================================
// SQL
// ============================================================================

const SQL_KEYWORDS = [
  'SELECT', 'FROM', 'WHERE', 'AND', 'OR', 'NOT', 'IN', 'IS', 'NULL', 'AS', 'ON', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'OUTER', 'FULL', 'CROSS',
  'GROUP', 'BY', 'ORDER', 'HAVING', 'LIMIT', 'OFFSET', 'UNION', 'ALL', 'DISTINCT', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE',
  'CREATE', 'TABLE', 'ALTER', 'DROP', 'INDEX', 'PRIMARY', 'KEY', 'FOREIGN', 'REFERENCES', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'ASC',
  'DESC', 'LIKE', 'ILIKE', 'BETWEEN', 'EXISTS', 'WITH', 'RETURNING', 'DEFAULT', 'COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'COALESCE', 'CAST',
];
const SQL_KEYWORD_SET = new Set(SQL_KEYWORDS);
const SQL_NEWLINE_BEFORE = ['SELECT', 'FROM', 'WHERE', 'GROUP BY', 'ORDER BY', 'HAVING', 'LIMIT', 'OFFSET', 'UNION', 'UNION ALL', 'VALUES', 'SET', 'RETURNING', 'INSERT INTO', 'UPDATE', 'DELETE FROM', 'WITH',
  'LEFT JOIN', 'RIGHT JOIN', 'INNER JOIN', 'FULL JOIN', 'CROSS JOIN', 'JOIN', 'LEFT OUTER JOIN', 'RIGHT OUTER JOIN', 'FULL OUTER JOIN'];

type SqlTok = { t: 'str' | 'comment' | 'word' | 'num' | 'punct' | 'space'; v: string };

function tokenizeSql(sql: string): SqlTok[] {
  const re = /('(?:[^']|'')*'|"(?:[^"]|"")*"|`[^`]*`)|(--[^\n]*|\/\*[\s\S]*?\*\/)|([A-Za-z_][\w$]*)|(\d+(?:\.\d+)?)|(\s+)|([^\s])/g;
  const out: SqlTok[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(sql))) {
    if (m[1]) out.push({ t: 'str', v: m[1] });
    else if (m[2]) out.push({ t: 'comment', v: m[2] });
    else if (m[3]) out.push({ t: 'word', v: m[3] });
    else if (m[4]) out.push({ t: 'num', v: m[4] });
    else if (m[5]) out.push({ t: 'space', v: ' ' });
    else out.push({ t: 'punct', v: m[6] });
  }
  return out;
}

export function formatSql(sql: string, opts: { uppercase?: boolean; indent?: number } = {}): string {
  const indent = ' '.repeat(opts.indent ?? 2);
  const toks = tokenizeSql(sql).filter((t) => t.t !== 'space');
  const words = toks.map((t) => (t.t === 'word' && SQL_KEYWORD_SET.has(t.v.toUpperCase()) ? { ...t, v: opts.uppercase === false ? t.v.toLowerCase() : t.v.toUpperCase() } : t));
  let out = '';
  let depth = 0;
  const nl = () => '\n' + indent.repeat(depth);
  for (let i = 0; i < words.length; i++) {
    const tok = words[i];
    const upper = tok.v.toUpperCase();
    const two = `${upper} ${words[i + 1]?.v.toUpperCase() ?? ''}`;
    const three = `${two} ${words[i + 2]?.v.toUpperCase() ?? ''}`;
    const clause = tok.t === 'word' ? [three, two, upper].find((c) => SQL_NEWLINE_BEFORE.includes(c)) : undefined;
    if (clause) {
      const n = clause.split(' ').length;
      const text = words.slice(i, i + n).map((w) => w.v).join(' ');
      out += (out ? nl() : '') + text;
      i += n - 1;
      if (['SELECT', 'SET', 'VALUES'].includes(clause)) out += nl() + indent;
      else out += ' ';
      continue;
    }
    if (tok.t === 'word' && (upper === 'AND' || upper === 'OR') && depth >= 0) {
      out += nl() + indent + tok.v + ' ';
      continue;
    }
    if (tok.v === '(') {
      out = out.replace(/ $/, '') + (/[\w)]$/.test(out) && words[i - 1]?.t === 'word' && !SQL_KEYWORD_SET.has(words[i - 1].v.toUpperCase()) ? '(' : ' (');
      depth++;
      continue;
    }
    if (tok.v === ')') {
      depth = Math.max(0, depth - 1);
      out = out.replace(/ $/, '') + ') ';
      continue;
    }
    if (tok.v === ',') {
      out = out.replace(/ $/, '') + ',';
      const ctxSelect = /\n\s*(SELECT|select)\s*\n?[^\n]*$/.test(out) || /(SELECT|select)\n(\s+)[^\n]*$/.test(out);
      out += ctxSelect ? nl() + indent : ' ';
      continue;
    }
    if (tok.v === ';') {
      out = out.replace(/ $/, '') + ';\n';
      continue;
    }
    if (tok.v === '.') {
      out = out.replace(/ $/, '') + '.';
      continue;
    }
    out += tok.v + (words[i + 1]?.v === '.' ? '' : ' ');
  }
  return out
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function minifySql(sql: string): string {
  // Opera por token: strings e identificadores entre aspas ficam intactos.
  const toks = tokenizeSql(sql).filter((t) => t.t !== 'comment');
  const tight = /^[(),;=<>+*/.-]$/;
  let out = '';
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.t !== 'space') {
      out += t.v;
      continue;
    }
    const prev = out[out.length - 1];
    const next = toks.slice(i + 1).find((n) => n.t !== 'space');
    if (!prev || !next || prev === ' ' || tight.test(prev) || (next.t === 'punct' && tight.test(next.v))) continue;
    out += ' ';
  }
  return out.trim();
}

export interface InClauseOptions {
  quote: 'single' | 'none' | 'auto';
  dedupe: boolean;
  column?: string;
  /** Oracle aceita até 1000 itens por IN; quebra em blocos combinados com OR. */
  chunkSize?: number;
}

/** Gera cláusula IN a partir de uma lista (linhas, vírgulas ou ponto e vírgula), escapando aspas. */
export function buildInClause(raw: string, o: InClauseOptions): string {
  let items = raw.split(/[\n,;\t]+/).map((s) => s.trim()).filter(Boolean);
  if (o.dedupe) items = [...new Set(items)];
  if (items.length === 0) return '';
  const numeric = items.every((v) => /^-?\d+(\.\d+)?$/.test(v));
  const useQuotes = o.quote === 'single' || (o.quote === 'auto' && !numeric);
  const fmt = (v: string) => (useQuotes ? `'${v.replace(/'/g, "''")}'` : v);
  const size = o.chunkSize && o.chunkSize > 0 ? o.chunkSize : items.length;
  const chunks: string[] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(`IN (${items.slice(i, i + size).map(fmt).join(', ')})`);
  if (!o.column) return chunks.join('\nOR ');
  return chunks.length === 1 ? `${o.column} ${chunks[0]}` : `(${chunks.map((c) => `${o.column} ${c}`).join('\n  OR ')})`;
}

// ============================================================================
// Dados fictícios (pt-BR, determinísticos por semente)
// ============================================================================

export type MockFieldType =
  | 'id'
  | 'uuid'
  | 'nome'
  | 'email'
  | 'telefone'
  | 'cpf'
  | 'cnpj'
  | 'cep'
  | 'cidade'
  | 'uf'
  | 'endereco'
  | 'empresa'
  | 'data'
  | 'inteiro'
  | 'decimal'
  | 'booleano'
  | 'lista';

export interface MockField {
  name: string;
  type: MockFieldType;
  min?: number;
  max?: number;
  /** Para 'lista': valores separados por vírgula. */
  options?: string;
}

export const MOCK_FIELD_TYPES: ReadonlyArray<{ id: MockFieldType; label: string }> = [
  { id: 'id', label: 'ID sequencial' },
  { id: 'uuid', label: 'UUID v4' },
  { id: 'nome', label: 'Nome completo' },
  { id: 'email', label: 'E-mail' },
  { id: 'telefone', label: 'Telefone' },
  { id: 'cpf', label: 'CPF (válido)' },
  { id: 'cnpj', label: 'CNPJ (válido)' },
  { id: 'cep', label: 'CEP' },
  { id: 'cidade', label: 'Cidade' },
  { id: 'uf', label: 'UF' },
  { id: 'endereco', label: 'Endereço' },
  { id: 'empresa', label: 'Empresa' },
  { id: 'data', label: 'Data' },
  { id: 'inteiro', label: 'Inteiro' },
  { id: 'decimal', label: 'Decimal' },
  { id: 'booleano', label: 'Booleano' },
  { id: 'lista', label: 'Lista de valores' },
];

const FIRST_NAMES = ['Ana', 'Bruno', 'Carla', 'Diego', 'Eduarda', 'Felipe', 'Gabriela', 'Heitor', 'Isabela', 'João', 'Larissa', 'Mateus', 'Natália', 'Otávio', 'Paula', 'Rafael', 'Sofia', 'Thiago', 'Valentina', 'Lucas', 'Beatriz', 'Miguel', 'Helena', 'Arthur'];
const LAST_NAMES = ['Silva', 'Santos', 'Oliveira', 'Souza', 'Rodrigues', 'Ferreira', 'Alves', 'Pereira', 'Lima', 'Gomes', 'Costa', 'Ribeiro', 'Martins', 'Carvalho', 'Almeida', 'Lopes', 'Barbosa', 'Rocha'];
const CITIES: Array<[string, string]> = [['São Paulo', 'SP'], ['Rio de Janeiro', 'RJ'], ['Belo Horizonte', 'MG'], ['Curitiba', 'PR'], ['Porto Alegre', 'RS'], ['Salvador', 'BA'], ['Recife', 'PE'], ['Fortaleza', 'CE'], ['Brasília', 'DF'], ['Manaus', 'AM'], ['Goiânia', 'GO'], ['Florianópolis', 'SC']];
const STREETS = ['Rua das Flores', 'Avenida Brasil', 'Rua XV de Novembro', 'Avenida Paulista', 'Rua do Comércio', 'Travessa da Paz', 'Alameda Santos', 'Rua Sete de Setembro'];
const COMPANY_A = ['Nova', 'Prime', 'Alfa', 'Sol', 'Verde', 'Rede', 'Lume', 'Vale'];
const COMPANY_B = ['Tecnologia', 'Serviços', 'Comércio', 'Logística', 'Alimentos', 'Consultoria', 'Digital', 'Engenharia'];
const DOMAINS = ['exemplo.com.br', 'teste.local', 'example.org', 'mail.test'];

function slugAscii(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036F]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '.');
}

export function cpfFromBase(base9: number[]): string {
  const dv = (digits: number[], factor: number) => {
    const sum = digits.reduce((acc, d, i) => acc + d * (factor - i), 0);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  const d1 = dv(base9, 10);
  const d2 = dv([...base9, d1], 11);
  const all = [...base9, d1, d2].join('');
  return `${all.slice(0, 3)}.${all.slice(3, 6)}.${all.slice(6, 9)}-${all.slice(9)}`;
}

export function cnpjFromBase(base12: number[]): string {
  const dv = (digits: number[]) => {
    const weights = digits.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const r = digits.reduce((acc, d, i) => acc + d * weights[i], 0) % 11;
    return r < 2 ? 0 : 11 - r;
  };
  const d1 = dv(base12);
  const d2 = dv([...base12, d1]);
  const a = [...base12, d1, d2].join('');
  return `${a.slice(0, 2)}.${a.slice(2, 5)}.${a.slice(5, 8)}/${a.slice(8, 12)}-${a.slice(12)}`;
}

export function generateMockRows(fields: readonly MockField[], count: number, seed = 42): Array<Record<string, string | number | boolean>> {
  const rand = seededRandom(seed);
  const int = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
  const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)];
  const hex = (n: number) => Array.from({ length: n }, () => Math.floor(rand() * 16).toString(16)).join('');
  const rows: Array<Record<string, string | number | boolean>> = [];
  for (let i = 0; i < Math.max(0, Math.min(10_000, Math.floor(count))); i++) {
    const first = pick(FIRST_NAMES);
    const last = pick(LAST_NAMES);
    const [city, uf] = pick(CITIES);
    const row: Record<string, string | number | boolean> = {};
    for (const f of fields) {
      const min = f.min ?? 0;
      const max = f.max ?? 1000;
      switch (f.type) {
        case 'id': row[f.name] = i + 1; break;
        case 'uuid': row[f.name] = `${hex(8)}-${hex(4)}-4${hex(3)}-${'89ab'[int(0, 3)]}${hex(3)}-${hex(12)}`; break;
        case 'nome': row[f.name] = `${first} ${last}`; break;
        case 'email': row[f.name] = `${slugAscii(first)}.${slugAscii(last)}${int(1, 99)}@${pick(DOMAINS)}`; break;
        case 'telefone': row[f.name] = `(${int(11, 99)}) 9${int(1000, 9999)}-${int(1000, 9999)}`; break;
        case 'cpf': row[f.name] = cpfFromBase(Array.from({ length: 9 }, () => int(0, 9))); break;
        case 'cnpj': row[f.name] = cnpjFromBase([...Array.from({ length: 8 }, () => int(0, 9)), 0, 0, 0, 1]); break;
        case 'cep': row[f.name] = `${int(10000, 99999)}-${String(int(0, 999)).padStart(3, '0')}`; break;
        case 'cidade': row[f.name] = city; break;
        case 'uf': row[f.name] = uf; break;
        case 'endereco': row[f.name] = `${pick(STREETS)}, ${int(1, 2500)}`; break;
        case 'empresa': row[f.name] = `${pick(COMPANY_A)} ${pick(COMPANY_B)} Ltda`; break;
        case 'data': {
          const start = Date.UTC(2020, 0, 1);
          const end = Date.UTC(2026, 11, 31);
          row[f.name] = new Date(start + rand() * (end - start)).toISOString().slice(0, 10);
          break;
        }
        case 'inteiro': row[f.name] = int(Math.ceil(min), Math.floor(max)); break;
        case 'decimal': row[f.name] = Math.round((min + rand() * (max - min)) * 100) / 100; break;
        case 'booleano': row[f.name] = rand() < 0.5; break;
        case 'lista': {
          const opts = (f.options ?? '').split(',').map((s) => s.trim()).filter(Boolean);
          row[f.name] = opts.length ? pick(opts) : '';
          break;
        }
      }
    }
    rows.push(row);
  }
  return rows;
}

export function rowsToSqlInserts(table: string, rows: ReadonlyArray<Record<string, string | number | boolean>>): string {
  if (rows.length === 0) return '';
  const cols = Object.keys(rows[0]);
  const ident = (s: string) => (/^[A-Za-z_][\w]*$/.test(s) ? s : `"${s.replace(/"/g, '""')}"`);
  const val = (v: string | number | boolean) => (typeof v === 'number' ? String(v) : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : `'${v.replace(/'/g, "''")}'`);
  return rows.map((r) => `INSERT INTO ${ident(table || 'tabela')} (${cols.map(ident).join(', ')}) VALUES (${cols.map((c) => val(r[c])).join(', ')});`).join('\n');
}
