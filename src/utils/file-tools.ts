import { slugify, stripDiacritics } from './text-tools';

// ============================================================================
// Renomear em lote
// ============================================================================

export type NameCase = 'keep' | 'lower' | 'upper' | 'title' | 'slug' | 'snake';

export interface RenameRules {
  find: string;
  replace: string;
  useRegex: boolean;
  caseSensitive: boolean;
  prefix: string;
  suffix: string;
  nameCase: NameCase;
  removeAccents: boolean;
  /** Substitui o nome inteiro por este modelo; {n} = número, {nome} = nome original, {ext} = extensão. */
  template: string;
  numbering: boolean;
  start: number;
  step: number;
  padding: number;
  /** Onde o número entra quando não há modelo. */
  numberPosition: 'before' | 'after';
  separator: string;
  extension: 'keep' | 'lower' | 'upper' | 'custom';
  customExtension: string;
}

export const DEFAULT_RENAME_RULES: RenameRules = {
  find: '',
  replace: '',
  useRegex: false,
  caseSensitive: false,
  prefix: '',
  suffix: '',
  nameCase: 'keep',
  removeAccents: false,
  template: '',
  numbering: false,
  start: 1,
  step: 1,
  padding: 2,
  numberPosition: 'after',
  separator: '-',
  extension: 'keep',
  customExtension: '',
};

export function splitFileName(name: string): { base: string; ext: string } {
  const i = name.lastIndexOf('.');
  if (i <= 0 || i === name.length - 1) return { base: name, ext: '' };
  return { base: name.slice(0, i), ext: name.slice(i + 1) };
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function applyCase(text: string, mode: NameCase): string {
  switch (mode) {
    case 'lower':
      return text.toLowerCase();
    case 'upper':
      return text.toUpperCase();
    case 'title':
      return text.toLowerCase().replace(/(^|[\s_\-.])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
    case 'slug':
      return slugify(text) || text;
    case 'snake':
      return slugify(text, '_') || text;
    default:
      return text;
  }
}

/** Caracteres proibidos no Windows, macOS e Linux. */
const INVALID_CHARS = /[<>:"/\\|?*\u0000-\u001F]/g;

export function sanitizeFileName(name: string): string {
  const cleaned = name.replace(INVALID_CHARS, '_').replace(/[. ]+$/, '');
  return cleaned || '_';
}

/** Aplica as regras a um nome; `index` começa em 0. Lança erro se a regex for inválida. */
export function renameOne(name: string, index: number, rules: RenameRules): string {
  const { base: origBase, ext: origExt } = splitFileName(name);
  let base = origBase;
  if (rules.find) {
    const flags = rules.caseSensitive ? 'g' : 'gi';
    const re = new RegExp(rules.useRegex ? rules.find : escapeRegex(rules.find), flags);
    base = base.replace(re, rules.replace);
  }
  if (rules.removeAccents) base = stripDiacritics(base);
  base = applyCase(base, rules.nameCase);
  const n = String(rules.start + index * rules.step).padStart(Math.max(0, rules.padding), '0');
  let ext = origExt;
  if (rules.extension === 'lower') ext = ext.toLowerCase();
  else if (rules.extension === 'upper') ext = ext.toUpperCase();
  else if (rules.extension === 'custom') ext = rules.customExtension.replace(/^\./, '');

  if (rules.template.trim()) {
    base = rules.template.replace(/\{n\}/g, n).replace(/\{nome\}/g, base).replace(/\{ext\}/g, ext);
  } else if (rules.numbering) {
    base = rules.numberPosition === 'before' ? `${n}${rules.separator}${base}` : `${base}${rules.separator}${n}`;
  }
  base = `${rules.prefix}${base}${rules.suffix}`;
  return sanitizeFileName(ext ? `${base}.${ext}` : base);
}

export interface RenamePlanItem {
  original: string;
  renamed: string;
  changed: boolean;
  conflict: boolean;
}

/**
 * Gera o plano completo. Nomes repetidos (sem diferenciar maiúsculas, como no Windows)
 * são marcados e ganham sufixo " (2)", " (3)" para o ZIP não sobrescrever arquivos.
 */
export function planRenames(names: readonly string[], rules: RenameRules): RenamePlanItem[] {
  const seen = new Map<string, number>();
  return names.map((original, i) => {
    let renamed = renameOne(original, i, rules);
    const key = renamed.toLowerCase();
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    let conflict = false;
    if (count > 1) {
      conflict = true;
      const { base, ext } = splitFileName(renamed);
      renamed = `${base} (${count})${ext ? `.${ext}` : ''}`;
    }
    return { original, renamed, changed: renamed !== original, conflict };
  });
}

// ============================================================================
// Duplicados
// ============================================================================

export interface HashedFile {
  path: string;
  size: number;
  hash: string;
}

export interface DuplicateGroup {
  hash: string;
  size: number;
  files: string[];
  /** Espaço que sobra se ficar só uma cópia. */
  wasted: number;
}

export function groupDuplicates(files: readonly HashedFile[]): DuplicateGroup[] {
  const map = new Map<string, HashedFile[]>();
  for (const f of files) {
    const key = `${f.size}:${f.hash}`;
    const list = map.get(key);
    if (list) list.push(f);
    else map.set(key, [f]);
  }
  return [...map.values()]
    .filter((l) => l.length > 1)
    .map((l) => ({ hash: l[0].hash, size: l[0].size, files: l.map((f) => f.path).sort(), wasted: l[0].size * (l.length - 1) }))
    .sort((a, b) => b.wasted - a.wasted);
}

/** Só vale calcular hash de arquivos cujo tamanho aparece mais de uma vez. */
export function sizesWithCollisions(sizes: readonly number[]): Set<number> {
  const count = new Map<number, number>();
  for (const s of sizes) count.set(s, (count.get(s) ?? 0) + 1);
  return new Set([...count].filter(([, c]) => c > 1).map(([s]) => s));
}

export function toHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ============================================================================
// Comparar dois arquivos
// ============================================================================

export interface ByteCompareResult {
  identical: boolean;
  sizeA: number;
  sizeB: number;
  /** Primeiro byte diferente, ou null quando um é prefixo exato do outro (ou são iguais). */
  firstDiff: number | null;
  /** Bytes diferentes na parte comum. */
  differentBytes: number;
  /** Trechos contíguos diferentes na parte comum (no máximo `maxRanges`). */
  ranges: Array<{ start: number; end: number }>;
  rangesTruncated: boolean;
}

export function compareBytes(a: Uint8Array, b: Uint8Array, maxRanges = 200): ByteCompareResult {
  const common = Math.min(a.length, b.length);
  let differentBytes = 0;
  let firstDiff: number | null = null;
  const ranges: Array<{ start: number; end: number }> = [];
  let rangesTruncated = false;
  let open = -1;
  for (let i = 0; i < common; i++) {
    if (a[i] !== b[i]) {
      differentBytes++;
      if (firstDiff === null) firstDiff = i;
      if (open < 0) open = i;
    } else if (open >= 0) {
      if (ranges.length < maxRanges) ranges.push({ start: open, end: i - 1 });
      else rangesTruncated = true;
      open = -1;
    }
  }
  if (open >= 0) {
    if (ranges.length < maxRanges) ranges.push({ start: open, end: common - 1 });
    else rangesTruncated = true;
  }
  if (firstDiff === null && a.length !== b.length) firstDiff = common;
  return {
    identical: a.length === b.length && differentBytes === 0,
    sizeA: a.length,
    sizeB: b.length,
    firstDiff,
    differentBytes,
    ranges,
    rangesTruncated,
  };
}

export interface HexCompareRow {
  offset: number;
  a: Array<number | null>;
  b: Array<number | null>;
}

/** Linhas de 16 bytes ao redor de `offset` para mostrar lado a lado. */
export function hexWindow(a: Uint8Array, b: Uint8Array, offset: number, rows = 8): HexCompareRow[] {
  const startRow = Math.max(0, Math.floor(offset / 16) - 2);
  const out: HexCompareRow[] = [];
  const maxLen = Math.max(a.length, b.length);
  for (let r = startRow; r < startRow + rows && r * 16 < maxLen; r++) {
    const off = r * 16;
    const pick = (arr: Uint8Array) => Array.from({ length: 16 }, (_, k) => (off + k < arr.length ? arr[off + k] : null));
    out.push({ offset: off, a: pick(a), b: pick(b) });
  }
  return out;
}

// ============================================================================
// Inspecionar pasta
// ============================================================================

export interface FolderEntry {
  path: string;
  size: number;
  lastModified?: number;
}

export interface ExtensionStat {
  ext: string;
  count: number;
  size: number;
}

export interface FolderStat {
  folder: string;
  count: number;
  size: number;
}

export interface FolderReport {
  totalFiles: number;
  totalSize: number;
  folders: number;
  byExtension: ExtensionStat[];
  byFolder: FolderStat[];
  largest: FolderEntry[];
  emptyFiles: string[];
  hidden: number;
  newest: FolderEntry | null;
  oldest: FolderEntry | null;
}

export function extensionOf(path: string): string {
  const name = path.split('/').pop() ?? path;
  const { ext } = splitFileName(name);
  return ext ? ext.toLowerCase() : '(sem extensão)';
}

/** Pasta de primeiro nível abaixo da raiz (ou "(raiz)"). */
export function topFolderOf(path: string): string {
  const parts = path.split('/').filter(Boolean);
  if (parts.length <= 2) return '(raiz)';
  return parts[1];
}

export function analyzeFolder(entries: readonly FolderEntry[], largestCount = 20): FolderReport {
  const ext = new Map<string, ExtensionStat>();
  const top = new Map<string, FolderStat>();
  const dirs = new Set<string>();
  let totalSize = 0;
  let hidden = 0;
  const emptyFiles: string[] = [];
  let newest: FolderEntry | null = null;
  let oldest: FolderEntry | null = null;
  for (const e of entries) {
    totalSize += e.size;
    const x = extensionOf(e.path);
    const es = ext.get(x) ?? { ext: x, count: 0, size: 0 };
    es.count++;
    es.size += e.size;
    ext.set(x, es);
    const t = topFolderOf(e.path);
    const ts = top.get(t) ?? { folder: t, count: 0, size: 0 };
    ts.count++;
    ts.size += e.size;
    top.set(t, ts);
    const parts = e.path.split('/').filter(Boolean);
    for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/'));
    if (parts.some((p) => p.startsWith('.'))) hidden++;
    if (e.size === 0) emptyFiles.push(e.path);
    if (e.lastModified !== undefined) {
      if (!newest || e.lastModified > (newest.lastModified ?? 0)) newest = e;
      if (!oldest || e.lastModified < (oldest.lastModified ?? Infinity)) oldest = e;
    }
  }
  return {
    totalFiles: entries.length,
    totalSize,
    folders: dirs.size,
    byExtension: [...ext.values()].sort((a, b) => b.size - a.size || b.count - a.count),
    byFolder: [...top.values()].sort((a, b) => b.size - a.size),
    largest: [...entries].sort((a, b) => b.size - a.size).slice(0, largestCount),
    emptyFiles,
    hidden,
    newest,
    oldest,
  };
}

function csvCell(v: string | number): string {
  const s = String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function entriesToCsv(entries: readonly FolderEntry[]): string {
  const rows = [['caminho', 'tamanho_bytes', 'extensao', 'modificado'].join(',')];
  for (const e of entries) {
    rows.push([csvCell(e.path), e.size, csvCell(extensionOf(e.path)), e.lastModified ? new Date(e.lastModified).toISOString() : ''].join(','));
  }
  return rows.join('\n');
}

export interface TreeNode {
  name: string;
  size: number;
  files: number;
  children: Map<string, TreeNode>;
}

export function buildTree(entries: readonly FolderEntry[]): TreeNode {
  const root: TreeNode = { name: '', size: 0, files: 0, children: new Map() };
  for (const e of entries) {
    const parts = e.path.split('/').filter(Boolean);
    let node = root;
    node.size += e.size;
    node.files++;
    for (const p of parts) {
      let child = node.children.get(p);
      if (!child) {
        child = { name: p, size: 0, files: 0, children: new Map() };
        node.children.set(p, child);
      }
      child.size += e.size;
      child.files++;
      node = child;
    }
  }
  return root;
}
