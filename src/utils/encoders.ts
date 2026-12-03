/**
 * Fase 3 (onda 3A): codificadores de texto. Funções puras, sem DOM, usadas pela ferramenta
 * "Codificadores". Texto é sempre tratado como UTF-8.
 */

const enc = new TextEncoder();

function utf8Decode(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('Os bytes não formam um texto UTF-8 válido.');
  }
}

// ============================================================================
// Entidades HTML
// ============================================================================

/** Nomes das entidades Latin-1 (U+00A0 a U+00FF), na ordem dos códigos. */
const LATIN1_NAMES =
  'nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml'.split(
    ' ',
  );

export const NAMED_ENTITIES: Readonly<Record<string, number>> = {
  amp: 38,
  lt: 60,
  gt: 62,
  quot: 34,
  apos: 39,
  ...Object.fromEntries(LATIN1_NAMES.map((n, i) => [n, 0xa0 + i])),
  ndash: 0x2013,
  mdash: 0x2014,
  lsquo: 0x2018,
  rsquo: 0x2019,
  ldquo: 0x201c,
  rdquo: 0x201d,
  bull: 0x2022,
  hellip: 0x2026,
  euro: 0x20ac,
  trade: 0x2122,
};

export type HtmlEncodeMode = 'basic' | 'named' | 'numeric';

/**
 * basic: só & < > " ' (seguro para inserir em HTML).
 * named: também usa nomes (&aacute;) quando existem e &#x…; para o resto fora do ASCII.
 * numeric: tudo fora do ASCII vira &#x…;.
 */
export function encodeHtmlEntities(text: string, mode: HtmlEncodeMode = 'basic'): string {
  const byCode = new Map(Object.entries(NAMED_ENTITIES).map(([n, c]) => [c, n]));
  let out = '';
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (ch === '&') out += '&amp;';
    else if (ch === '<') out += '&lt;';
    else if (ch === '>') out += '&gt;';
    else if (ch === '"') out += '&quot;';
    else if (ch === "'") out += '&#39;';
    else if (cp < 128 || mode === 'basic') out += ch;
    else if (mode === 'named' && byCode.has(cp)) out += `&${byCode.get(cp)};`;
    else out += `&#x${cp.toString(16).toUpperCase()};`;
  }
  return out;
}

export function decodeHtmlEntities(text: string): string {
  return text.replace(/&(#[xX][0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]*);/g, (whole, body: string) => {
    let cp: number | undefined;
    if (body[0] === '#') cp = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
    else cp = NAMED_ENTITIES[body];
    if (cp === undefined || !Number.isFinite(cp) || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return whole;
    return String.fromCodePoint(cp);
  });
}

// ============================================================================
// Bytes em hex / binário / octal / decimal
// ============================================================================

export type ByteRadix = 2 | 8 | 10 | 16;

export const BYTE_RADIXES: ReadonlyArray<{ id: ByteRadix; label: string; width: number }> = [
  { id: 16, label: 'Hexadecimal', width: 2 },
  { id: 2, label: 'Binário', width: 8 },
  { id: 8, label: 'Octal', width: 3 },
  { id: 10, label: 'Decimal (ASCII/UTF-8)', width: 0 },
];

export function textToRadix(text: string, radix: ByteRadix, separator = ' ', uppercase = true): string {
  const width = BYTE_RADIXES.find((r) => r.id === radix)!.width;
  return Array.from(enc.encode(text), (b) => {
    const s = b.toString(radix).padStart(width, '0');
    return uppercase ? s.toUpperCase() : s;
  }).join(separator);
}

export function radixToText(input: string, radix: ByteRadix): string {
  const width = BYTE_RADIXES.find((r) => r.id === radix)!.width;
  let clean = input.trim();
  if (radix === 16) clean = clean.replace(/\\x/gi, ' ').replace(/\b0x/gi, '').trim();
  if (!clean) return '';
  let parts = clean.split(/[\s,;:]+/).filter(Boolean);
  // Sequência contínua (ex.: "48656c6c6f") é fatiada pelo tamanho fixo do byte.
  if (parts.length === 1 && width > 0 && parts[0].length > width && parts[0].length % width === 0) {
    clean = parts[0];
    parts = clean.match(new RegExp(`.{${width}}`, 'g')) ?? [];
  }
  const validChar = { 2: /^[01]+$/, 8: /^[0-7]+$/, 10: /^\d+$/, 16: /^[0-9a-fA-F]+$/ }[radix];
  const bytes = parts.map((p) => {
    if (!validChar.test(p)) throw new Error(`"${p}" não é um valor válido nessa base.`);
    const n = parseInt(p, radix);
    if (n > 255) throw new Error(`"${p}" passa de 255: cada valor precisa ser um byte.`);
    return n;
  });
  return utf8Decode(Uint8Array.from(bytes));
}

// ============================================================================
// Base32 (RFC 4648)
// ============================================================================

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function encodeBase32(text: string, padding = true): string {
  const bytes = enc.encode(text);
  let bits = 0;
  let value = 0;
  let out = '';
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  if (padding) while (out.length % 8 !== 0) out += '=';
  return out;
}

export function decodeBase32(input: string): string {
  const clean = input.toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx < 0) throw new Error(`Caractere inválido em Base32: "${ch}".`);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return utf8Decode(Uint8Array.from(bytes));
}

// ============================================================================
// ROT13 / ROT47
// ============================================================================

export function rot13(text: string): string {
  return text.replace(/[a-zA-Z]/g, (c) => {
    const base = c <= 'Z' ? 65 : 97;
    return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
  });
}

export function rot47(text: string): string {
  return text.replace(/[!-~]/g, (c) => String.fromCharCode(33 + ((c.charCodeAt(0) - 33 + 47) % 94)));
}

// ============================================================================
// Código Morse
// ============================================================================

const MORSE: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--',
  N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', "'": '.----.', '!': '-.-.--', '/': '-..-.', '(': '-.--.', ')': '-.--.-', '&': '.-...',
  ':': '---...', ';': '-.-.-.', '=': '-...-', '+': '.-.-.', '-': '-....-', _: '..--.-', '"': '.-..-.', $: '...-..-', '@': '.--.-.',
};
const MORSE_BACK: Record<string, string> = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));

/** Letras separadas por espaço, palavras por " / ". Acentos são removidos; o que não existe em Morse vira "?". */
export function encodeMorse(text: string): { output: string; unknown: string[] } {
  const unknown = new Set<string>();
  const output = text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) =>
      [...word]
        .map((c) => {
          const m = MORSE[c];
          if (!m) unknown.add(c);
          return m ?? '?';
        })
        .join(' '),
    )
    .join(' / ');
  return { output, unknown: [...unknown] };
}

export function decodeMorse(input: string): string {
  return input
    .replace(/[•·]/g, '.')
    .replace(/[—–_]/g, '-')
    .trim()
    .split(/\s*[/|]\s*|\s{3,}|\n+/)
    .filter(Boolean)
    .map((word) =>
      word
        .trim()
        .split(/\s+/)
        .map((code) => MORSE_BACK[code] ?? '?')
        .join(''),
    )
    .join(' ');
}

// ============================================================================
// Pontos de código Unicode
// ============================================================================

export type CodePointFormat = 'uplus' | 'js' | 'html' | 'css' | 'decimal';

export const CODE_POINT_FORMATS: ReadonlyArray<{ id: CodePointFormat; label: string }> = [
  { id: 'uplus', label: 'U+00E1' },
  { id: 'js', label: '\\u{E1} (JavaScript)' },
  { id: 'html', label: '&#xE1; (HTML)' },
  { id: 'css', label: '\\E1 (CSS)' },
  { id: 'decimal', label: '225 (decimal)' },
];

export function toCodePoints(text: string, format: CodePointFormat = 'uplus'): string {
  return Array.from(text, (ch) => {
    const cp = ch.codePointAt(0)!;
    const hex = cp.toString(16).toUpperCase();
    switch (format) {
      case 'uplus':
        return `U+${hex.padStart(4, '0')}`;
      case 'js':
        return `\\u{${hex}}`;
      case 'html':
        return `&#x${hex};`;
      case 'css':
        return `\\${hex}`;
      case 'decimal':
        return String(cp);
    }
  }).join(format === 'html' || format === 'js' || format === 'css' ? '' : ' ');
}

/** Aceita U+1F600, \u{1F600}, 😀, &#x1F600;, &#128512;, 0x1F600 e números decimais soltos. */
export function fromCodePoints(input: string): string {
  const tokens = input.match(/U\+[0-9a-fA-F]{1,6}|\\u\{[0-9a-fA-F]{1,6}\}|\\u[0-9a-fA-F]{4}|&#x[0-9a-fA-F]+;|&#\d+;|0x[0-9a-fA-F]+|\\[0-9a-fA-F]{1,6}|\d+/g) ?? [];
  const units: number[] = [];
  for (const t of tokens) {
    let cp: number;
    if (/^U\+/i.test(t)) cp = parseInt(t.slice(2), 16);
    else if (t.startsWith('\\u{')) cp = parseInt(t.slice(3, -1), 16);
    else if (t.startsWith('\\u')) cp = parseInt(t.slice(2), 16);
    else if (t.startsWith('&#x')) cp = parseInt(t.slice(3, -1), 16);
    else if (t.startsWith('&#')) cp = parseInt(t.slice(2, -1), 10);
    else if (/^0x/i.test(t)) cp = parseInt(t.slice(2), 16);
    else if (t.startsWith('\\')) cp = parseInt(t.slice(1), 16);
    else cp = parseInt(t, 10);
    if (!Number.isFinite(cp) || cp > 0x10ffff) throw new Error(`"${t}" não é um ponto de código válido.`);
    units.push(cp);
  }
  // Pares substitutos (😀) são juntados por String.fromCharCode.
  return units.map((cp) => (cp >= 0xd800 && cp <= 0xdfff ? String.fromCharCode(cp) : String.fromCodePoint(cp))).join('');
}

// ============================================================================
// Conversão de bases numéricas (2 a 36, inteiros de qualquer tamanho)
// ============================================================================

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';

export function convertNumberBase(value: string, from: number, to: number): string {
  if (from < 2 || from > 36 || to < 2 || to > 36) throw new Error('As bases precisam estar entre 2 e 36.');
  let s = value.trim().toLowerCase().replace(/[\s_]/g, '');
  if (!s) return '';
  const negative = s.startsWith('-');
  if (negative) s = s.slice(1);
  if (from === 16) s = s.replace(/^0x/, '');
  if (from === 2) s = s.replace(/^0b/, '');
  if (from === 8) s = s.replace(/^0o/, '');
  if (!s) throw new Error('Número vazio.');
  let n = 0n;
  const big = BigInt(from);
  for (const c of s) {
    const d = DIGITS.indexOf(c);
    if (d < 0 || d >= from) throw new Error(`"${c}" não é um dígito válido na base ${from}.`);
    n = n * big + BigInt(d);
  }
  const out = n.toString(to);
  return (negative && n !== 0n ? '-' : '') + (to > 10 ? out.toUpperCase() : out);
}
