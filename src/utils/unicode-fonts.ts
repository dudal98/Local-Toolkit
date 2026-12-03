/**
 * "Fontes" Unicode para redes sociais: não são fontes de verdade, e sim letras de
 * outros blocos do Unicode (símbolos matemáticos, letras circuladas etc.) que
 * parecem negrito, itálico, cursiva... e por isso podem ser coladas em qualquer lugar.
 */

export interface FontStyle {
  id: string;
  label: string;
  convert: (text: string) => string;
}

type Ranges = { upper?: number; lower?: number; digit?: number; exceptions?: Record<string, number> };

function fromRanges({ upper, lower, digit, exceptions = {} }: Ranges): (ch: string) => string | null {
  return (ch) => {
    if (exceptions[ch] !== undefined) return String.fromCodePoint(exceptions[ch]);
    const c = ch.charCodeAt(0);
    if (upper !== undefined && c >= 65 && c <= 90) return String.fromCodePoint(upper + c - 65);
    if (lower !== undefined && c >= 97 && c <= 122) return String.fromCodePoint(lower + c - 97);
    if (digit !== undefined && c >= 48 && c <= 57) return String.fromCodePoint(digit + c - 48);
    return null;
  };
}

function fromTable(upper: string, lower = upper, digits?: string): (ch: string) => string | null {
  const up = [...upper];
  const low = [...lower];
  const dig = digits ? [...digits] : null;
  return (ch) => {
    const c = ch.charCodeAt(0);
    if (c >= 65 && c <= 90) return up[c - 65];
    if (c >= 97 && c <= 122) return low[c - 97];
    if (dig && c >= 48 && c <= 57) return dig[c - 48];
    return null;
  };
}

/** Troca letra por letra; acentos (á, ç, ã) viram letra estilizada + acento combinado. */
function mapLetters(text: string, map: (ch: string) => string | null): string {
  let out = '';
  for (const ch of text.normalize('NFD')) out += map(ch) ?? ch;
  return out.normalize('NFC');
}

const style = (id: string, label: string, map: (ch: string) => string | null): FontStyle => ({
  id,
  label,
  convert: (t) => mapLetters(t, map),
});

const combine = (mark: string) => (t: string) => [...t].map((ch) => (/\s/.test(ch) ? ch : ch + mark)).join('');

const UPSIDE: Record<string, string> = {
  a: 'ɐ', b: 'q', c: 'ɔ', d: 'p', e: 'ǝ', f: 'ɟ', g: 'ƃ', h: 'ɥ', i: 'ᴉ', j: 'ɾ', k: 'ʞ', l: 'l', m: 'ɯ', n: 'u', o: 'o', p: 'd', q: 'b', r: 'ɹ', s: 's', t: 'ʇ', u: 'n', v: 'ʌ', w: 'ʍ', x: 'x', y: 'ʎ', z: 'z',
  A: '∀', B: 'ꓭ', C: 'Ɔ', D: 'ꓷ', E: 'Ǝ', F: 'Ⅎ', G: '⅁', H: 'H', I: 'I', J: 'ſ', K: 'ꓘ', L: '˥', M: 'W', N: 'N', O: 'O', P: 'Ԁ', Q: 'Ό', R: 'ꓤ', S: 'S', T: '⊥', U: '∩', V: 'Λ', W: 'M', X: 'X', Y: '⅄', Z: 'Z',
  '1': 'Ɩ', '2': 'ᄅ', '3': 'Ɛ', '4': 'ㄣ', '5': 'ϛ', '6': '9', '7': 'ㄥ', '8': '8', '9': '6', '0': '0',
  '.': '˙', ',': "'", "'": ',', '"': '„', '?': '¿', '!': '¡', '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '&': '⅋', _: '‾',
};

function upsideDown(text: string): string {
  return [...text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')].reverse().map((ch) => UPSIDE[ch] ?? ch).join('');
}

const SMALL_CAPS = 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ';

export const FONT_STYLES: readonly FontStyle[] = [
  style('bold', 'Negrito', fromRanges({ upper: 0x1d400, lower: 0x1d41a, digit: 0x1d7ce })),
  style('italic', 'Itálico', fromRanges({ upper: 0x1d434, lower: 0x1d44e, exceptions: { h: 0x210e } })),
  style('bold-italic', 'Negrito itálico', fromRanges({ upper: 0x1d468, lower: 0x1d482 })),
  style('sans-bold', 'Negrito sem serifa', fromRanges({ upper: 0x1d5d4, lower: 0x1d5ee, digit: 0x1d7ec })),
  style('sans-italic', 'Itálico sem serifa', fromRanges({ upper: 0x1d608, lower: 0x1d622 })),
  style('sans-bold-italic', 'Negrito itálico sem serifa', fromRanges({ upper: 0x1d63c, lower: 0x1d656 })),
  style('script', 'Cursiva', fromRanges({
    upper: 0x1d49c,
    lower: 0x1d4b6,
    exceptions: { B: 0x212c, E: 0x2130, F: 0x2131, H: 0x210b, I: 0x2110, L: 0x2112, M: 0x2133, R: 0x211b, e: 0x212f, g: 0x210a, o: 0x2134 },
  })),
  style('bold-script', 'Cursiva negrito', fromRanges({ upper: 0x1d4d0, lower: 0x1d4ea })),
  style('fraktur', 'Gótica', fromRanges({ upper: 0x1d504, lower: 0x1d51e, exceptions: { C: 0x212d, H: 0x210c, I: 0x2111, R: 0x211c, Z: 0x2128 } })),
  style('bold-fraktur', 'Gótica negrito', fromRanges({ upper: 0x1d56c, lower: 0x1d586 })),
  style('double', 'Contorno (double-struck)', fromRanges({
    upper: 0x1d538,
    lower: 0x1d552,
    digit: 0x1d7d8,
    exceptions: { C: 0x2102, H: 0x210d, N: 0x2115, P: 0x2119, Q: 0x211a, R: 0x211d, Z: 0x2124 },
  })),
  style('mono', 'Máquina de escrever', fromRanges({ upper: 0x1d670, lower: 0x1d68a, digit: 0x1d7f6 })),
  style('sans', 'Sem serifa', fromRanges({ upper: 0x1d5a0, lower: 0x1d5ba, digit: 0x1d7e2 })),
  style('small-caps', 'Versalete', fromTable(SMALL_CAPS)),
  style('circled', 'Circulado', fromRanges({ upper: 0x24b6, lower: 0x24d0, exceptions: { '0': 0x24ea, '1': 0x2460, '2': 0x2461, '3': 0x2462, '4': 0x2463, '5': 0x2464, '6': 0x2465, '7': 0x2466, '8': 0x2467, '9': 0x2468 } })),
  style('circled-negative', 'Circulado preto', fromRanges({ upper: 0x1f150, lower: 0x1f150 })),
  style('squared', 'Quadrado', fromRanges({ upper: 0x1f130, lower: 0x1f130 })),
  style('squared-negative', 'Quadrado preto', fromRanges({ upper: 0x1f170, lower: 0x1f170 })),
  style('fullwidth', 'Largo (fullwidth)', fromRanges({ upper: 0xff21, lower: 0xff41, digit: 0xff10, exceptions: { ' ': 0x3000 } })),
  { id: 'upside-down', label: 'De cabeça para baixo', convert: upsideDown },
  { id: 'strike', label: 'Riscado', convert: combine('\u0336') },
  { id: 'underline', label: 'Sublinhado', convert: combine('\u0332') },
];

// ----------------------------------------------------------------------------
// Zalgo (texto "glitch" com acentos empilhados)
// Sem os acentos do português, para que "voltar ao normal" consiga separar um do outro.
// ----------------------------------------------------------------------------

const ZALGO_UP = [...'\u030d\u030e\u0304\u0305\u033f\u0311\u0306\u0310\u0352\u0357\u0351\u0307\u030a\u0342\u034a\u034b\u034c\u030c\u0350\u030b\u030f\u0312\u0313\u0314\u033d\u0309\u0363\u0364\u0365\u0366\u0367\u0368\u0369\u036a\u036b\u036c\u036d\u036e\u036f\u033e\u035b'];
const ZALGO_MID = [...'\u0315\u031b\u0358\u0321\u0322\u0328\u0334\u0335\u0336\u035c\u035d\u035e\u035f\u0360\u0362\u0338\u0337\u0361'];
const ZALGO_DOWN = [...'\u0316\u0317\u0318\u0319\u031c\u031d\u031e\u031f\u0320\u0324\u0325\u0326\u0329\u032a\u032b\u032c\u032d\u032e\u032f\u0330\u0331\u0332\u0333\u0339\u033a\u033b\u033c\u0345\u0347\u0348\u0349\u034d\u034e\u0353\u0354\u0355\u0356\u0359\u035a\u0323'];

export type ZalgoLevel = 1 | 2 | 3;

export function zalgo(text: string, level: ZalgoLevel, opts: { up?: boolean; mid?: boolean; down?: boolean } = {}, rng: () => number = Math.random): string {
  const { up = true, mid = true, down = true } = opts;
  const max = level === 1 ? 3 : level === 2 ? 8 : 16;
  const pick = (set: string[], n: number) => Array.from({ length: n }, () => set[Math.floor(rng() * set.length)]).join('');
  return [...text]
    .map((ch) => {
      if (/\s/.test(ch)) return ch;
      let out = ch;
      if (up) out += pick(ZALGO_UP, 1 + Math.floor(rng() * max));
      if (mid) out += pick(ZALGO_MID, Math.floor(rng() * Math.ceil(max / 4)));
      if (down) out += pick(ZALGO_DOWN, 1 + Math.floor(rng() * max));
      return out;
    })
    .join('');
}

// ----------------------------------------------------------------------------
// Voltar ao normal
// ----------------------------------------------------------------------------

/** Letras sem decomposição no Unicode: versalete e letras em círculo/quadrado pretos. */
const REVERSE: Record<string, string> = {};
[...SMALL_CAPS].forEach((ch, i) => (REVERSE[ch] = String.fromCharCode(97 + i)));
for (let i = 0; i < 26; i++) {
  REVERSE[String.fromCodePoint(0x1f150 + i)] = String.fromCharCode(65 + i);
  REVERSE[String.fromCodePoint(0x1f170 + i)] = String.fromCharCode(65 + i);
}

const UPSIDE_REVERSE: Record<string, string> = {};
for (const [k, v] of Object.entries(UPSIDE)) if (v !== k && !(v in UPSIDE_REVERSE)) UPSIDE_REVERSE[v] = k;

/** Acentos usados em português (e afins) que são mantidos ao limpar. */
const KEEP_MARKS = new Set(['\u0300', '\u0301', '\u0302', '\u0303', '\u0308', '\u0327']);

/**
 * Converte letras estilizadas de volta para texto comum e tira zalgo, riscado e
 * sublinhado. Mantém um acento normal por letra (á, ç, ã...). Com `upsideDown`,
 * também desvira texto de cabeça para baixo.
 */
export function toPlainText(text: string, upsideDown = false): string {
  // NFKC desfaz negrito, itálico, cursiva, circulado, largo etc.
  const source = upsideDown ? [...text].reverse().map((ch) => UPSIDE_REVERSE[ch] ?? ch).join('') : text;
  let out = '';
  let kept = false;
  for (const ch of source.normalize('NFKC').normalize('NFD')) {
    if (/\p{M}/u.test(ch)) {
      if (KEEP_MARKS.has(ch) && !kept) {
        out += ch;
        kept = true;
      }
      continue;
    }
    kept = false;
    out += REVERSE[ch] ?? ch;
  }
  return out.normalize('NFC');
}
