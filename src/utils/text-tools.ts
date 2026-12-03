/**
 * Lógica pura das ferramentas de Texto (M4): estatísticas, legibilidade,
 * transformações de caixa, slug, limpeza, lorem ipsum e quebra de linha para redes sociais.
 */
import { seededRandom } from './design';

// ============================================================================
// Estatísticas
// ============================================================================

const STOPWORDS_PT = new Set(
  'a o as os um uma uns umas de do da dos das e é em no na nos nas por para com sem que se ao aos à às ou como mais mas foi ser são seu sua seus suas ele ela eles elas não sim já também the and of to in is for on with this that are be'.split(' '),
);

const WORD_RE = /[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu;

export interface TextStats {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  sentences: number;
  paragraphs: number;
  readingMinutes: number;
  speakingMinutes: number;
  topWords: Array<{ word: string; count: number }>;
}

export function computeTextStats(text: string, topN = 15): TextStats {
  const words = text.match(WORD_RE) ?? [];
  const freq = new Map<string, number>();
  for (const w of words) {
    const lower = w.toLocaleLowerCase('pt-BR');
    if (lower.length < 3 || STOPWORDS_PT.has(lower) || /^\d+$/.test(lower)) continue;
    freq.set(lower, (freq.get(lower) ?? 0) + 1);
  }
  return {
    words: words.length,
    characters: [...text].length,
    charactersNoSpaces: [...text.replace(/\s/g, '')].length,
    sentences: (text.match(/[^.!?…]+[.!?…]+/g) ?? []).filter((s) => /[\p{L}\p{N}]/u.test(s)).length || (words.length ? 1 : 0),
    paragraphs: text.split(/\n\s*\n/).filter((p) => p.trim()).length,
    readingMinutes: words.length / 230,
    speakingMinutes: words.length / 140,
    topWords: [...freq.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, topN)
      .map(([word, count]) => ({ word, count })),
  };
}

export function formatMinutes(minutes: number): string {
  if (minutes < 1) return `${Math.max(1, Math.round(minutes * 60))} s`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return h > 0 ? `${h} h ${m} min` : `${m} min`;
}

/** Contagem aproximada de sílabas em português (grupos vocálicos, ditongos comuns colapsados). */
export function countSyllablesPt(word: string): number {
  const w = word
    .toLocaleLowerCase('pt-BR')
    .replace(/[^a-zà-ÿ]/g, '')
    .replace(/([qg])u(?=[eiéíê])/g, '$1');
  if (!w) return 0;
  const groups = w.match(/[aeiouáéíóúâêôãõàü]+/g) ?? [];
  let count = 0;
  for (const g of groups) {
    const diphthongs = g.match(/ai|ei|oi|ui|au|eu|ou|iu|ão|ãe|õe/g)?.length ?? 0;
    count += Math.max(1, g.length - diphthongs);
  }
  return Math.max(1, count);
}

export interface Readability {
  score: number;
  level: string;
  wordsPerSentence: number;
  syllablesPerWord: number;
  longWords: number;
}

/** Índice Flesch adaptado ao português (Martins et al., 1996). */
export function computeReadability(text: string): Readability {
  const words = text.match(WORD_RE) ?? [];
  const stats = computeTextStats(text, 0);
  if (words.length === 0) return { score: 0, level: '—', wordsPerSentence: 0, syllablesPerWord: 0, longWords: 0 };
  const syllables = words.reduce((acc, w) => acc + countSyllablesPt(w), 0);
  const wps = words.length / Math.max(1, stats.sentences);
  const spw = syllables / words.length;
  const raw = 248.835 - 1.015 * wps - 84.6 * spw;
  const score = Math.max(0, Math.min(100, Math.round(raw * 10) / 10));
  const level =
    score >= 75 ? 'Muito fácil' : score >= 50 ? 'Fácil' : score >= 25 ? 'Difícil' : 'Muito difícil';
  return {
    score,
    level,
    wordsPerSentence: Math.round(wps * 10) / 10,
    syllablesPerWord: Math.round(spw * 100) / 100,
    longWords: words.filter((w) => countSyllablesPt(w) >= 4).length,
  };
}

/** Limites de caracteres comuns para conferência rápida. */
export const TEXT_LIMITS: ReadonlyArray<{ id: string; label: string; max: number }> = [
  { id: 'x', label: 'X / Twitter', max: 280 },
  { id: 'threads', label: 'Threads', max: 500 },
  { id: 'instagram', label: 'Legenda do Instagram', max: 2200 },
  { id: 'linkedin', label: 'Post do LinkedIn', max: 3000 },
  { id: 'meta-title', label: 'Título SEO', max: 60 },
  { id: 'meta-desc', label: 'Meta description', max: 160 },
  { id: 'sms', label: 'SMS', max: 160 },
];

// ============================================================================
// Transformações de caixa
// ============================================================================

export type CaseMode =
  | 'upper'
  | 'lower'
  | 'title'
  | 'sentence'
  | 'camel'
  | 'pascal'
  | 'snake'
  | 'kebab'
  | 'constant'
  | 'dot'
  | 'path'
  | 'alternating'
  | 'inverse';

export const CASE_MODES: ReadonlyArray<{ id: CaseMode; label: string }> = [
  { id: 'upper', label: 'MAIÚSCULAS' },
  { id: 'lower', label: 'minúsculas' },
  { id: 'title', label: 'Título' },
  { id: 'sentence', label: 'Frase' },
  { id: 'camel', label: 'camelCase' },
  { id: 'pascal', label: 'PascalCase' },
  { id: 'snake', label: 'snake_case' },
  { id: 'kebab', label: 'kebab-case' },
  { id: 'constant', label: 'CONSTANT_CASE' },
  { id: 'dot', label: 'dot.case' },
  { id: 'path', label: 'path/case' },
  { id: 'alternating', label: 'aLtErNaDo' },
  { id: 'inverse', label: 'iNVERTER' },
];

const TITLE_SMALL_WORDS = new Set(['a', 'o', 'as', 'os', 'de', 'do', 'da', 'dos', 'das', 'e', 'em', 'no', 'na', 'nos', 'nas', 'por', 'para', 'com', 'um', 'uma', 'ou', 'à', 'ao']);

function splitIdentifierWords(text: string): string[] {
  return text
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
    .replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

const cap = (w: string) => w.charAt(0).toLocaleUpperCase('pt-BR') + w.slice(1).toLocaleLowerCase('pt-BR');

export function convertCase(text: string, mode: CaseMode): string {
  const lower = (s: string) => s.toLocaleLowerCase('pt-BR');
  switch (mode) {
    case 'upper':
      return text.toLocaleUpperCase('pt-BR');
    case 'lower':
      return lower(text);
    case 'title': {
      let first = true;
      return text.replace(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu, (w) => {
        const out = !first && TITLE_SMALL_WORDS.has(lower(w)) ? lower(w) : cap(w);
        first = false;
        return out;
      });
    }
    case 'sentence':
      return lower(text).replace(/(^\s*|[.!?…]\s+|\n\s*)(\p{L})/gu, (_, pre: string, ch: string) => pre + ch.toLocaleUpperCase('pt-BR'));
    case 'camel':
    case 'pascal': {
      const words = splitIdentifierWords(stripDiacritics(text));
      return words.map((w, i) => (i === 0 && mode === 'camel' ? lower(w) : cap(w))).join('');
    }
    case 'snake':
      return splitIdentifierWords(stripDiacritics(text)).map(lower).join('_');
    case 'kebab':
      return splitIdentifierWords(stripDiacritics(text)).map(lower).join('-');
    case 'constant':
      return splitIdentifierWords(stripDiacritics(text)).map((w) => w.toUpperCase()).join('_');
    case 'dot':
      return splitIdentifierWords(stripDiacritics(text)).map(lower).join('.');
    case 'path':
      return splitIdentifierWords(stripDiacritics(text)).map(lower).join('/');
    case 'alternating': {
      let i = 0;
      return [...text].map((c) => (/\p{L}/u.test(c) ? (i++ % 2 ? c.toLocaleUpperCase('pt-BR') : lower(c)) : c)).join('');
    }
    case 'inverse':
      return [...text].map((c) => (c === c.toLocaleUpperCase('pt-BR') ? lower(c) : c.toLocaleUpperCase('pt-BR'))).join('');
  }
}

export function stripDiacritics(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036F]/g, '').normalize('NFC');
}

export function slugify(text: string, separator: '-' | '_' = '-', maxLength = 0): string {
  // NFKD também converte formas de largura total e ligaduras (ｆｉ → fi) antes de remover acentos.
  let slug = text
    .normalize('NFKD')
    .replace(/[\u0300-\u036F]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, separator)
    .replace(new RegExp(`^\\${separator}+|\\${separator}+$`, 'g'), '');
  if (maxLength > 0 && slug.length > maxLength) slug = slug.slice(0, maxLength).replace(new RegExp(`\\${separator}+$`), '');
  return slug;
}

// ============================================================================
// Limpeza
// ============================================================================

export interface CleanOptions {
  trimLines: boolean;
  collapseSpaces: boolean;
  removeEmptyLines: boolean;
  removeLineBreaks: boolean;
  removeDuplicateLines: boolean;
  sortLines: 'none' | 'asc' | 'desc';
  removeDiacritics: boolean;
  smartQuotesToStraight: boolean;
  removeInvisible: boolean;
  stripHtml: boolean;
}

export const DEFAULT_CLEAN_OPTIONS: CleanOptions = {
  trimLines: true,
  collapseSpaces: true,
  removeEmptyLines: false,
  removeLineBreaks: false,
  removeDuplicateLines: false,
  sortLines: 'none',
  removeDiacritics: false,
  smartQuotesToStraight: false,
  removeInvisible: true,
  stripHtml: false,
};

// Largura zero, joiners, BOM, hífen suave e controles de direção (bidi) usados em golpes "Trojan Source".
const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u00AD]/g;

export function cleanText(text: string, o: CleanOptions): string {
  let t = text.replace(/\r\n?/g, '\n');
  if (o.stripHtml) t = t.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  if (o.removeInvisible) t = t.replace(INVISIBLE_RE, '');
  if (o.smartQuotesToStraight) t = t.replace(/[“”„]/g, '"').replace(/[‘’‚]/g, "'").replace(/[–—]/g, '-').replace(/…/g, '...');
  if (o.removeDiacritics) t = stripDiacritics(t);
  let lines = t.split('\n');
  if (o.collapseSpaces) lines = lines.map((l) => l.replace(/[ \t ]+/g, ' '));
  if (o.trimLines) lines = lines.map((l) => l.trim());
  if (o.removeEmptyLines) lines = lines.filter((l) => l.trim() !== '');
  if (o.removeDuplicateLines) {
    const seen = new Set<string>();
    lines = lines.filter((l) => (seen.has(l) ? false : (seen.add(l), true)));
  }
  if (o.sortLines !== 'none') {
    const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });
    lines = [...lines].sort((a, b) => collator.compare(a, b) * (o.sortLines === 'desc' ? -1 : 1));
  }
  return o.removeLineBreaks ? lines.filter((l) => l.trim()).join(' ').replace(/ {2,}/g, ' ') : lines.join('\n');
}

// ============================================================================
// Lorem ipsum (determinístico)
// ============================================================================

const LOREM_WORDS =
  'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum'.split(' ');

export type LoremUnit = 'paragraphs' | 'sentences' | 'words';

export function generateLorem(unit: LoremUnit, count: number, seed = 1, startWithLorem = true): string {
  const rand = seededRandom(seed);
  const n = Math.max(1, Math.min(500, Math.floor(count)));
  const word = () => LOREM_WORDS[Math.floor(rand() * LOREM_WORDS.length)];
  const sentence = () => {
    const len = 6 + Math.floor(rand() * 10);
    const ws = Array.from({ length: len }, word);
    if (len > 9) ws[Math.floor(len / 2)] += ',';
    const s = ws.join(' ');
    return s.charAt(0).toUpperCase() + s.slice(1) + '.';
  };
  const paragraph = () => Array.from({ length: 3 + Math.floor(rand() * 4) }, sentence).join(' ');
  const prefix = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit';
  if (unit === 'words') {
    const ws = Array.from({ length: n }, word);
    if (startWithLorem) prefix.toLowerCase().replace(',', '').split(' ').slice(0, n).forEach((w, i) => (ws[i] = w));
    const s = ws.join(' ');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  const parts = Array.from({ length: n }, unit === 'sentences' ? sentence : paragraph);
  if (startWithLorem) parts[0] = prefix + '. ' + parts[0];
  return parts.join(unit === 'sentences' ? ' ' : '\n\n');
}

// ============================================================================
// Quebra de linha para redes sociais e estilos Unicode
// ============================================================================

export type InvisibleChar = 'u2063' | 'braille';

export const INVISIBLE_CHARS: Record<InvisibleChar, { char: string; label: string }> = {
  u2063: { char: '\u2063', label: 'Separador invisível (U+2063)' },
  braille: { char: '⠀', label: 'Braille em branco (U+2800)' },
};

export interface SocialFormatOptions {
  invisible: InvisibleChar;
  /** Remove espaços no fim das linhas (o Instagram descarta linhas com só espaços). */
  trimTrailing: boolean;
  /** Preserva múltiplas linhas vazias seguidas (cada uma recebe o caractere invisível). */
  keepMultipleBlankLines: boolean;
}

/** Garante que linhas em branco sobrevivam em Instagram/LinkedIn inserindo um caractere invisível. */
export function formatSocialLineBreaks(text: string, o: SocialFormatOptions): string {
  const ch = INVISIBLE_CHARS[o.invisible].char;
  let lines = text.replace(/\r\n?/g, '\n').split('\n');
  if (o.trimTrailing) lines = lines.map((l) => l.replace(/[ \t]+$/, ''));
  const out: string[] = [];
  let prevBlank = false;
  for (const line of lines) {
    const blank = line.trim() === '';
    if (blank) {
      if (prevBlank && !o.keepMultipleBlankLines) continue;
      out.push(ch);
    } else out.push(line);
    prevBlank = blank;
  }
  while (out.length && out[out.length - 1] === ch) out.pop();
  while (out.length && out[0] === ch) out.shift();
  return out.join('\n');
}

type AlphabetStyle = 'bold' | 'italic' | 'boldItalic' | 'monospace' | 'sans' | 'sansBold' | 'script';
export type UnicodeStyle = AlphabetStyle | 'bubble' | 'smallCaps' | 'strike' | 'underline' | 'upsideDown';

export const UNICODE_STYLES: ReadonlyArray<{ id: UnicodeStyle; label: string }> = [
  { id: 'bold', label: '𝐍𝐞𝐠𝐫𝐢𝐭𝐨' },
  { id: 'italic', label: '𝐼𝑡á𝑙𝑖𝑐𝑜' },
  { id: 'boldItalic', label: '𝑵𝒆𝒈𝒓𝒊𝒕𝒐 𝒊𝒕á𝒍𝒊𝒄𝒐' },
  { id: 'sansBold', label: '𝗦𝗮𝗻𝘀 𝗻𝗲𝗴𝗿𝗶𝘁𝗼' },
  { id: 'sans', label: '𝖲𝖺𝗇𝗌' },
  { id: 'monospace', label: '𝙼𝚘𝚗𝚘' },
  { id: 'script', label: '𝓒𝓾𝓻𝓼𝓲𝓿𝓪' },
  { id: 'bubble', label: 'Ⓑⓞⓛⓗⓐⓢ' },
  { id: 'smallCaps', label: 'Vᴇʀꜱᴀʟᴇᴛᴇ' },
  { id: 'strike', label: 'T̶a̶c̶h̶a̶d̶o̶' },
  { id: 'underline', label: 'S̲u̲b̲l̲i̲n̲h̲a̲d̲o̲' },
  { id: 'upsideDown', label: 'oɔᴉʇɹǝʌuI' },
];

const STYLE_BASES: Record<AlphabetStyle, { upper: number; lower: number; digit?: number }> = {
  script: { upper: 0x1d4d0, lower: 0x1d4ea },
  bold: { upper: 0x1d400, lower: 0x1d41a, digit: 0x1d7ce },
  italic: { upper: 0x1d434, lower: 0x1d44e },
  boldItalic: { upper: 0x1d468, lower: 0x1d482 },
  sans: { upper: 0x1d5a0, lower: 0x1d5ba, digit: 0x1d7e2 },
  sansBold: { upper: 0x1d5d4, lower: 0x1d5ee, digit: 0x1d7ec },
  monospace: { upper: 0x1d670, lower: 0x1d68a, digit: 0x1d7f6 },
};

/**
 * Converte A–Z/a–z/0–9 em caracteres matemáticos Unicode. Letras acentuadas recebem
 * a base estilizada + acento combinante. Atenção: leitores de tela leem esses caracteres mal.
 */
export function toUnicodeStyle(text: string, style: UnicodeStyle): string {
  switch (style) {
    case 'bubble':
      return toBubble(text);
    case 'smallCaps':
      return [...text].map((c) => SMALL_CAPS[c] ?? c).join('');
    case 'strike':
      return withCombining(text, '̶');
    case 'underline':
      return withCombining(text, '̲');
    case 'upsideDown':
      return [...stripDiacritics(text).toLowerCase()]
        .reverse()
        .map((c) => FLIP[c] ?? c)
        .join('');
    default:
      return toAlphabetStyle(text, style);
  }
}

const SMALL_CAPS: Record<string, string> = Object.fromEntries(
  [...'abcdefghijklmnopqrstuvwxyz'].map((c, i) => [c, [...'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ'][i]]),
);

const FLIP_PAIRS: ReadonlyArray<[string, string]> = [
  ['a', 'ɐ'], ['b', 'q'], ['c', 'ɔ'], ['d', 'p'], ['e', 'ǝ'], ['f', 'ɟ'], ['g', 'ƃ'], ['h', 'ɥ'], ['i', 'ᴉ'],
  ['j', 'ɾ'], ['k', 'ʞ'], ['m', 'ɯ'], ['n', 'u'], ['r', 'ɹ'], ['t', 'ʇ'], ['v', 'ʌ'], ['w', 'ʍ'], ['y', 'ʎ'],
  ['1', 'Ɩ'], ['2', 'ᄅ'], ['3', 'Ɛ'], ['4', 'ㄣ'], ['5', 'ϛ'], ['6', '9'], ['7', 'ㄥ'],
  ['.', '˙'], [',', "'"], ['?', '¿'], ['!', '¡'], ['(', ')'], ['[', ']'], ['{', '}'], ['<', '>'], ['_', '‾'],
];
const FLIP: Record<string, string> = {};
for (const [a, b] of FLIP_PAIRS) {
  FLIP[a] = b;
  if (FLIP[b] === undefined) FLIP[b] = a;
}

function withCombining(text: string, mark: string): string {
  return [...text].map((c) => (/\s/.test(c) ? c : c + mark)).join('');
}

function toBubble(text: string): string {
  return [...text.normalize('NFD')]
    .map((c) => {
      const code = c.charCodeAt(0);
      if (c.length !== 1) return c;
      if (code >= 65 && code <= 90) return String.fromCodePoint(0x24b6 + code - 65);
      if (code >= 97 && code <= 122) return String.fromCodePoint(0x24d0 + code - 97);
      if (c === '0') return '⓪';
      if (code >= 49 && code <= 57) return String.fromCodePoint(0x2460 + code - 49);
      return c;
    })
    .join('')
    .normalize('NFC');
}

const UPSIDE_DOWN_MARKERS = /[ɐǝɹʇɥɯʎʍʌɟƃᴉɾʞɔ¿¡˙ƖᄅƐㄣϛㄥ‾]/u;
const SMALL_CAPS_BACK: Record<string, string> = Object.fromEntries(Object.entries(SMALL_CAPS).map(([k, v]) => [v, k]));

/**
 * Converte "texto fancy" (negrito/itálico/cursiva matemáticos, bolhas, versalete, tachado,
 * sublinhado e de cabeça para baixo) de volta para texto simples.
 */
export function fancyToPlain(text: string): string {
  let out = text;
  if (UPSIDE_DOWN_MARKERS.test(out)) {
    out = [...out]
      .reverse()
      .map((c) => FLIP[c] ?? c)
      .join('');
  }
  out = out.replace(/[̵̶̸̲]/g, '');
  out = [...out].map((c) => SMALL_CAPS_BACK[c] ?? c).join('');
  // NFKC desfaz letras matemáticas (𝐀 → A) e circuladas (Ⓐ → A) e mantém acentos compostos.
  return out.normalize('NFKC');
}

function toAlphabetStyle(text: string, style: AlphabetStyle): string {
  const base = STYLE_BASES[style];
  return [...text.normalize('NFD')]
    .map((c) => {
      const code = c.charCodeAt(0);
      if (c.length !== 1) return c;
      if (code >= 65 && code <= 90) return String.fromCodePoint(base.upper + code - 65);
      if (code >= 97 && code <= 122) {
        // "h" itálico é um caractere legado fora do bloco.
        if (style === 'italic' && c === 'h') return 'ℎ';
        return String.fromCodePoint(base.lower + code - 97);
      }
      if (code >= 48 && code <= 57 && base.digit) return String.fromCodePoint(base.digit + code - 48);
      return c;
    })
    .join('')
    .normalize('NFC');
}
