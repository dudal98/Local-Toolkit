import { randomInt } from './security';
import { stripDiacritics } from './text-tools';
import { countGraphemes, countTwitterWeighted } from './social';

// ============================================================================
// Threads
// ============================================================================

export interface ThreadPlatform {
  id: string;
  label: string;
  limit: number;
  /** O X conta URLs como 23 e alguns caracteres como 2. */
  weighted: boolean;
}

export const THREAD_PLATFORMS: readonly ThreadPlatform[] = [
  { id: 'x', label: 'X (Twitter)', limit: 280, weighted: true },
  { id: 'threads', label: 'Threads', limit: 500, weighted: false },
  { id: 'bluesky', label: 'Bluesky', limit: 300, weighted: false },
  { id: 'mastodon', label: 'Mastodon', limit: 500, weighted: false },
  { id: 'linkedin', label: 'Comentários do LinkedIn', limit: 1250, weighted: false },
];

export type NumberingStyle = 'none' | 'slash' | 'slash-top' | 'emoji';

export interface ThreadOptions {
  limit: number;
  weighted: boolean;
  numbering: NumberingStyle;
  /** Linha em branco separa posts à força. */
  respectBlankLines: boolean;
  /** Marcador manual de quebra. */
  breakMarker: string;
}

const EMOJI_DIGITS = ['0️⃣', '1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣'];

export function measure(text: string, weighted: boolean): number {
  return weighted ? countTwitterWeighted(text) : countGraphemes(text);
}

function numberLabel(i: number, total: number, style: NumberingStyle): string {
  if (style === 'slash' || style === 'slash-top') return `${i}/${total}`;
  if (style === 'emoji') return String(i).split('').map((d) => EMOJI_DIGITS[Number(d)]).join('');
  return '';
}

function decorate(body: string, i: number, total: number, style: NumberingStyle): string {
  const label = numberLabel(i, total, style);
  if (!label) return body;
  return style === 'slash-top' || style === 'emoji' ? `${label} ${body}` : `${body} ${label}`;
}

/** Quebra um bloco em pedaços que caibam em `limit`, preferindo fim de frase, depois espaço. */
function splitBlock(block: string, limit: number, weighted: boolean): string[] {
  const out: string[] = [];
  const sentences = block.match(/[^.!?…]+[.!?…]+["'”’)\]]*\s*|[^.!?…]+$/g) ?? [block];
  let current = '';
  const push = () => {
    if (current.trim()) out.push(current.trim());
    current = '';
  };
  for (const s of sentences) {
    const candidate = current ? `${current}${s}` : s;
    if (measure(candidate.trim(), weighted) <= limit) {
      current = candidate;
      continue;
    }
    push();
    if (measure(s.trim(), weighted) <= limit) {
      current = s;
      continue;
    }
    // Frase longa: quebra por palavras.
    for (const word of s.split(/(\s+)/)) {
      const cand = current + word;
      if (measure(cand.trim(), weighted) <= limit) {
        current = cand;
      } else {
        push();
        if (measure(word, weighted) <= limit) {
          current = word.trimStart();
        } else {
          // Palavra maior que o limite (ex.: URL gigante): corta à força.
          const chars = [...word];
          let piece = '';
          for (const ch of chars) {
            if (measure(piece + ch, weighted) > limit) {
              out.push(piece);
              piece = '';
            }
            piece += ch;
          }
          current = piece;
        }
      }
    }
  }
  push();
  return out;
}

export function splitThread(text: string, o: ThreadOptions): string[] {
  const clean = text.replace(/\r\n/g, '\n').trim();
  if (!clean) return [];
  if (o.limit < 20) throw new Error('Use um limite de pelo menos 20 caracteres.');
  let blocks: string[] = [clean];
  if (o.breakMarker.trim()) blocks = blocks.flatMap((b) => b.split(o.breakMarker));
  if (o.respectBlankLines) blocks = blocks.flatMap((b) => b.split(/\n\s*\n/));
  blocks = blocks.map((b) => b.trim()).filter(Boolean);

  // A numeração ocupa espaço; reserva conforme o total estimado e refaz se o total mudar de dígitos.
  let reserve = o.numbering === 'none' ? 0 : 4;
  for (let attempt = 0; attempt < 4; attempt++) {
    const parts = blocks.flatMap((b) => splitBlock(b, o.limit - reserve, o.weighted));
    if (o.numbering === 'none') return parts;
    // O rótulo do último post é o mais longo ("12/12").
    const need = measure(` ${numberLabel(parts.length, parts.length, o.numbering)}`, o.weighted);
    if (need <= reserve) return parts.map((p, i) => decorate(p, i + 1, parts.length, o.numbering));
    reserve = need;
  }
  const parts = blocks.flatMap((b) => splitBlock(b, o.limit - reserve, o.weighted));
  return parts.map((p, i) => decorate(p, i + 1, parts.length, o.numbering));
}

// ============================================================================
// Hashtags
// ============================================================================

export type HashtagCase = 'camel' | 'pascal' | 'lower' | 'keep';

export interface HashtagOptions {
  style: HashtagCase;
  removeAccents: boolean;
  dedupe: boolean;
  max: number;
  separator: 'space' | 'newline' | 'comma';
}

const STOPWORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o', 'as', 'os', 'em', 'no', 'na', 'nos', 'nas', 'para', 'por', 'com', 'um', 'uma', 'the', 'of', 'and']);

/** Transforma uma expressão ("marketing digital") numa hashtag (#MarketingDigital). */
export function toHashtag(phrase: string, style: HashtagCase, removeAccents: boolean): string {
  let p = phrase.trim().replace(/^#+/, '');
  if (removeAccents) p = stripDiacritics(p);
  const words = p.split(/[^\p{L}\p{N}_]+/u).filter(Boolean);
  if (words.length === 0) return '';
  let body: string;
  switch (style) {
    case 'lower':
      body = words.join('').toLowerCase();
      break;
    case 'keep':
      body = words.join('');
      break;
    case 'camel':
    case 'pascal':
      body = words
        .map((w, i) => (style === 'camel' && i === 0 ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
        .join('');
      break;
  }
  // Hashtag só de números não funciona nas redes.
  if (/^\d+$/.test(body)) return '';
  return `#${body}`;
}

/** Cada linha ou item separado por vírgula vira uma hashtag. */
export function formatHashtags(input: string, o: HashtagOptions): { tags: string[]; text: string; dropped: number } {
  const items = input.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
  let tags = items.map((i) => toHashtag(i, o.style, o.removeAccents)).filter(Boolean);
  if (o.dedupe) {
    const seen = new Set<string>();
    tags = tags.filter((t) => {
      const k = stripDiacritics(t.toLowerCase());
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
  const total = tags.length;
  if (o.max > 0) tags = tags.slice(0, o.max);
  const sep = o.separator === 'newline' ? '\n' : o.separator === 'comma' ? ', ' : ' ';
  return { tags, text: tags.join(sep), dropped: total - tags.length };
}

/** Sugere hashtags a partir das palavras mais frequentes de um texto. */
export function suggestHashtags(text: string, count = 10): string[] {
  const freq = new Map<string, { word: string; n: number }>();
  for (const raw of text.split(/[^\p{L}\p{N}]+/u)) {
    if (raw.length < 4) continue;
    const key = stripDiacritics(raw.toLowerCase());
    if (STOPWORDS.has(key) || /^\d+$/.test(key)) continue;
    const e = freq.get(key);
    if (e) e.n++;
    else freq.set(key, { word: raw.toLowerCase(), n: 1 });
  }
  return [...freq.values()]
    .sort((a, b) => b.n - a.n || a.word.localeCompare(b.word))
    .slice(0, count)
    .map((e) => `#${e.word}`);
}

// ============================================================================
// PIN
// ============================================================================

export interface PinOptions {
  length: number;
  count: number;
  noRepeatedDigits: boolean;
  noSequences: boolean;
  avoidCommon: boolean;
  /** Proíbe o mesmo dígito em posições vizinhas (1123). */
  noAdjacentRepeat: boolean;
}

/** PINs mais usados segundo estudos públicos de vazamentos; evitados por padrão. */
export const COMMON_PINS = new Set([
  '1234', '1111', '0000', '1212', '7777', '1004', '2000', '4444', '2222', '6969', '9999', '3333', '5555', '6666', '1122', '1313', '8888', '4321', '2001', '1010',
  '123456', '654321', '111111', '000000', '121212', '123123', '112233', '159753', '696969', '102030', '123321', '666666', '777777', '888888', '999999', '555555',
]);

export function hasSequence(pin: string, run = 3): boolean {
  for (let i = 0; i + run <= pin.length; i++) {
    let up = true;
    let down = true;
    for (let k = 1; k < run; k++) {
      const d = Number(pin[i + k]) - Number(pin[i + k - 1]);
      if (d !== 1) up = false;
      if (d !== -1) down = false;
    }
    if (up || down) return true;
  }
  return false;
}

export function pinIssues(pin: string): string[] {
  const issues: string[] = [];
  if (COMMON_PINS.has(pin)) issues.push('está entre os PINs mais usados');
  if (/^(\d)\1+$/.test(pin)) issues.push('repete um único dígito');
  else if (/(\d)\1\1/.test(pin)) issues.push('repete o mesmo dígito três vezes seguidas');
  if (hasSequence(pin)) issues.push('tem uma sequência (123, 987…)');
  if (pin.length >= 4 && /^(19|20)\d\d$/.test(pin)) issues.push('parece um ano');
  if (pin.length === 4 || pin.length === 6) {
    const dd = Number(pin.slice(0, 2));
    const mm = Number(pin.slice(2, 4));
    if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) issues.push('parece uma data (DDMM)');
  }
  if (pin.length % 2 === 0 && pin.slice(0, pin.length / 2) === pin.slice(pin.length / 2)) issues.push('é um padrão repetido');
  return issues;
}

export function generatePins(o: PinOptions): string[] {
  if (o.length < 3 || o.length > 12) throw new Error('Use de 3 a 12 dígitos.');
  if (o.noRepeatedDigits && o.length > 10) throw new Error('Sem dígitos repetidos o máximo é 10.');
  const count = Math.min(Math.max(1, o.count), 500);
  const out = new Set<string>();
  let guard = 0;
  while (out.size < count && guard++ < count * 500) {
    let pin = '';
    if (o.noRepeatedDigits) {
      const pool = [...'0123456789'];
      for (let i = 0; i < o.length; i++) pin += pool.splice(randomInt(pool.length), 1)[0];
    } else {
      for (let i = 0; i < o.length; i++) pin += String(randomInt(10));
    }
    if (o.noSequences && hasSequence(pin)) continue;
    if (o.avoidCommon && (COMMON_PINS.has(pin) || /^(\d)\1+$/.test(pin))) continue;
    if (o.noAdjacentRepeat && /(\d)\1/.test(pin)) continue;
    out.add(pin);
  }
  if (out.size === 0) throw new Error('As regras escolhidas não deixam gerar PINs.');
  return [...out];
}

export function pinEntropyBits(length: number, noRepeatedDigits: boolean): number {
  if (!noRepeatedDigits) return Number((length * Math.log2(10)).toFixed(1));
  let combos = 1;
  for (let i = 0; i < length; i++) combos *= 10 - i;
  return Number(Math.log2(combos).toFixed(1));
}
