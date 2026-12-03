/**
 * Fase 3 (onda 3A): operações extras de texto usadas pelo text-transforms.
 * Tudo puro e síncrono, sem acesso ao DOM, para rodar em testes e no SSR.
 */

// ============================================================================
// Linhas
// ============================================================================

function splitLines(text: string): string[] {
  return text.split(/\r\n|\r|\n/);
}

export function reverseLines(text: string): string {
  return splitLines(text).reverse().join('\n');
}

/** Gerador pseudoaleatório determinístico (mulberry32), para embaralhar de forma reproduzível. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleLines(text: string, seed = 1): string {
  const lines = splitLines(text);
  const rand = mulberry32(seed);
  for (let i = lines.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [lines[i], lines[j]] = [lines[j], lines[i]];
  }
  return lines.join('\n');
}

export interface NumberLinesOptions {
  start: number;
  separator: string;
  padZeros: boolean;
  skipEmpty: boolean;
}

export const DEFAULT_NUMBER_LINES: NumberLinesOptions = { start: 1, separator: '. ', padZeros: false, skipEmpty: false };

export function numberLines(text: string, o: NumberLinesOptions = DEFAULT_NUMBER_LINES): string {
  const lines = splitLines(text);
  const total = o.skipEmpty ? lines.filter((l) => l.trim()).length : lines.length;
  const width = String(o.start + Math.max(0, total - 1)).length;
  let n = o.start;
  return lines
    .map((line) => {
      if (o.skipEmpty && !line.trim()) return line;
      const label = o.padZeros ? String(n).padStart(width, '0') : String(n);
      n++;
      return `${label}${o.separator}${line}`;
    })
    .join('\n');
}

/** Torna espaços, tabulações, quebras e caracteres invisíveis visíveis. */
export function visualizeWhitespace(text: string): string {
  return text
    .replace(/\r\n/g, '␍↵\n')
    .replace(/\r/g, '␍\n')
    .replace(/[​-‏‪-‮⁠-⁤⁦-⁩﻿­]/g, (c) => `⟦U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}⟧`)
    .replace(/ /g, '⍽')
    .replace(/ /g, '·')
    .replace(/\t/g, '→   ')
    .replace(/(?<!↵)\n/g, '↵\n');
}

// ============================================================================
// Localizar e substituir
// ============================================================================

export interface FindReplaceOptions {
  regex: boolean;
  caseSensitive: boolean;
  wholeWord: boolean;
}

export interface FindReplaceResult {
  output: string;
  count: number;
  error: string | null;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Substitui todas as ocorrências. No modo regex, `$1`, `$&` etc. funcionam na substituição;
 * no modo texto, a substituição é literal.
 */
export function findReplace(text: string, find: string, replacement: string, o: FindReplaceOptions): FindReplaceResult {
  if (!find) return { output: text, count: 0, error: null };
  let source = o.regex ? find : escapeRegExp(find);
  if (o.wholeWord) source = `(?<![\\p{L}\\p{N}_])(?:${source})(?![\\p{L}\\p{N}_])`;
  let re: RegExp;
  try {
    re = new RegExp(source, `g${o.caseSensitive ? '' : 'i'}u`);
  } catch (e) {
    return { output: text, count: 0, error: e instanceof Error ? `Expressão inválida: ${e.message}` : 'Expressão inválida.' };
  }
  let count = 0;
  const output = text.replace(re, (...args: unknown[]) => {
    count++;
    if (!o.regex) return replacement;
    const match = args[0] as string;
    const groupsIndex = args.findIndex((a) => typeof a === 'number');
    const groups = args.slice(1, groupsIndex) as (string | undefined)[];
    return replacement.replace(/\$(\$|&|\d{1,2})/g, (_, k: string) => {
      if (k === '$') return '$';
      if (k === '&') return match;
      return groups[Number(k) - 1] ?? '';
    });
  });
  return { output, count, error: null };
}

// ============================================================================
// Extração
// ============================================================================

export type ExtractKind = 'urls' | 'emails' | 'phones' | 'numbers' | 'hashtags' | 'mentions';

export const EXTRACT_KINDS: ReadonlyArray<{ id: ExtractKind; label: string }> = [
  { id: 'urls', label: 'URLs' },
  { id: 'emails', label: 'E-mails' },
  { id: 'phones', label: 'Telefones' },
  { id: 'numbers', label: 'Números' },
  { id: 'hashtags', label: 'Hashtags' },
  { id: 'mentions', label: 'Menções (@)' },
];

const EXTRACT_RE: Record<ExtractKind, RegExp> = {
  urls: /\b(?:https?:\/\/|www\.)[^\s<>"'`]+/giu,
  emails: /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}/gu,
  phones: /(?<![\d\w])(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,3}\)|\d{2,3})?[\s.-]?\d{4,5}[\s.-]?\d{4}(?!\d)/g,
  numbers: /(?<![\p{L}\d])-?(?:\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?)(?![\p{L}\d])/gu,
  hashtags: /(?<![\p{L}\p{N}_&])#[\p{L}\p{N}_]+/gu,
  mentions: /(?<![\p{L}\p{N}_.@])@[\p{L}\p{N}_](?:[\p{L}\p{N}_.]*[\p{L}\p{N}_])?/gu,
};

export function extractMatches(text: string, kind: ExtractKind, unique = true): string[] {
  const found = (text.match(EXTRACT_RE[kind]) ?? []).map((m) => {
    if (kind === 'urls') return m.replace(/[.,;:!?)\]}]+$/u, '');
    return m.trim();
  });
  const cleaned = kind === 'phones' ? found.filter((p) => p.replace(/\D/g, '').length >= 8) : found;
  return unique ? [...new Set(cleaned)] : cleaned;
}

// ============================================================================
// Repetições
// ============================================================================

export interface RepeatedItem {
  text: string;
  count: number;
}

const STOPWORDS_PT = new Set(
  'a o as os de do da dos das e é em no na nos nas um uma uns umas por para com sem que se ao à às aos ou mas mais como foi ser são há já não sim eu tu ele ela nós vós eles elas me te lhe seu sua seus suas meu minha isso isto aquilo este esta esse essa the of and to in is it for on'.split(
    ' ',
  ),
);

function tokenize(text: string): string[] {
  return text.toLocaleLowerCase('pt-BR').match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? [];
}

/** Palavras que aparecem `minCount` vezes ou mais, da mais frequente para a menos frequente. */
export function findRepeatedWords(text: string, minCount = 2, ignoreStopwords = true): RepeatedItem[] {
  const counts = new Map<string, number>();
  for (const w of tokenize(text)) {
    if (ignoreStopwords && STOPWORDS_PT.has(w)) continue;
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  return [...counts]
    .filter(([, c]) => c >= minCount)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR'))
    .map(([t, count]) => ({ text: t, count }));
}

/** Palavras repetidas em sequência ("de de", "o o"), um erro comum de digitação. */
export function findDoubledWords(text: string): RepeatedItem[] {
  const tokens = tokenize(text);
  const counts = new Map<string, number>();
  for (let i = 1; i < tokens.length; i++) {
    if (tokens[i] === tokens[i - 1]) counts.set(`${tokens[i]} ${tokens[i]}`, (counts.get(`${tokens[i]} ${tokens[i]}`) ?? 0) + 1);
  }
  return [...counts].map(([t, count]) => ({ text: t, count }));
}

/**
 * Frases (sequências de `minWords` a `maxWords` palavras) repetidas. Frases contidas em
 * uma frase maior com a mesma contagem são omitidas, para a lista não ficar redundante.
 */
export function findRepeatedPhrases(text: string, minWords = 3, maxWords = 8, minCount = 2): RepeatedItem[] {
  const tokens = tokenize(text);
  const kept: RepeatedItem[] = [];
  for (let n = Math.min(maxWords, tokens.length); n >= minWords; n--) {
    const counts = new Map<string, number>();
    for (let i = 0; i + n <= tokens.length; i++) {
      const gram = tokens.slice(i, i + n).join(' ');
      counts.set(gram, (counts.get(gram) ?? 0) + 1);
    }
    for (const [gram, count] of counts) {
      if (count < minCount) continue;
      if (kept.some((k) => k.count === count && ` ${k.text} `.includes(` ${gram} `))) continue;
      kept.push({ text: gram, count });
    }
  }
  return kept.sort((a, b) => b.count - a.count || b.text.length - a.text.length);
}
