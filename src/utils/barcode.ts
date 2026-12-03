// Codificadores de código de barras 1D em TypeScript puro: EAN-13, UPC-A e Code 128.
// Saída: sequência de módulos (true = barra) e um SVG pronto para baixar.

export type BarcodeFormat = 'ean13' | 'upca' | 'code128';

export interface BarcodeResult {
  /** Um item por módulo; true = barra escura. Sem zonas de silêncio. */
  modules: boolean[];
  /** Texto legível que vai embaixo das barras. */
  text: string;
}

export type BarcodeOutcome = ({ valid: true } & BarcodeResult) | { valid: false; error: string };

// ---------------------------------------------------------------- EAN-13 / UPC-A

const L_CODES = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const G_CODES = L_CODES.map((c) => [...c].reverse().map((b) => (b === '1' ? '0' : '1')).join(''));
const R_CODES = L_CODES.map((c) => [...c].map((b) => (b === '1' ? '0' : '1')).join(''));
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

/** Dígito verificador GTIN (EAN-8/12/13/14): pesos 3 e 1 a partir da direita. */
export function gtinCheckDigit(digits: string): number {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    const d = Number(digits[digits.length - 1 - i]);
    sum += i % 2 === 0 ? d * 3 : d;
  }
  return (10 - (sum % 10)) % 10;
}

const bits = (s: string) => [...s].map((c) => c === '1');

export function encodeEan13(input: string): BarcodeOutcome {
  const digits = input.replace(/\s|-/g, '');
  if (!/^\d{12,13}$/.test(digits)) return { valid: false, error: 'EAN-13 aceita 12 dígitos (o 13º é calculado) ou 13 dígitos.' };
  const check = gtinCheckDigit(digits.slice(0, 12));
  if (digits.length === 13 && Number(digits[12]) !== check) {
    return { valid: false, error: `Dígito verificador incorreto: deveria ser ${check}.` };
  }
  const full = digits.slice(0, 12) + check;
  const parity = PARITY[Number(full[0])];
  let pattern = '101';
  for (let i = 1; i <= 6; i++) pattern += (parity[i - 1] === 'L' ? L_CODES : G_CODES)[Number(full[i])];
  pattern += '01010';
  for (let i = 7; i <= 12; i++) pattern += R_CODES[Number(full[i])];
  pattern += '101';
  return { valid: true, modules: bits(pattern), text: full };
}

export function encodeUpcA(input: string): BarcodeOutcome {
  const digits = input.replace(/\s|-/g, '');
  if (!/^\d{11,12}$/.test(digits)) return { valid: false, error: 'UPC-A aceita 11 dígitos (o 12º é calculado) ou 12 dígitos.' };
  const check = gtinCheckDigit(digits.slice(0, 11));
  if (digits.length === 12 && Number(digits[11]) !== check) {
    return { valid: false, error: `Dígito verificador incorreto: deveria ser ${check}.` };
  }
  // UPC-A é um EAN-13 que começa com 0.
  const ean = encodeEan13('0' + digits.slice(0, 11) + check);
  return ean.valid ? { ...ean, text: digits.slice(0, 11) + check } : ean;
}

// ---------------------------------------------------------------- Code 128

/** Larguras (barra, espaço, barra, ...) dos 107 símbolos do Code 128. */
const CODE128_WIDTHS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];
const START_B = 104;
const START_C = 105;
const CODE_B = 100;
const CODE_C = 99;
const STOP = 106;

/** Quantos dígitos seguidos existem a partir de `i`. */
function digitRun(s: string, i: number): number {
  let n = 0;
  while (i + n < s.length && s.charCodeAt(i + n) >= 48 && s.charCodeAt(i + n) <= 57) n++;
  return n;
}

/**
 * Converte o texto em valores Code 128 usando os conjuntos B (ASCII 32–126) e C
 * (pares de dígitos), trocando para C em sequências de 4+ dígitos para encurtar o código.
 */
export function code128Values(text: string): number[] | null {
  if (text.length === 0) return null;
  for (const ch of text) {
    const c = ch.charCodeAt(0);
    if (ch.length !== 1 || c < 32 || c > 126) return null;
  }
  const values: number[] = [];
  let i = 0;
  const startRun = digitRun(text, 0);
  let set: 'B' | 'C' = startRun >= 4 || (startRun === text.length && startRun % 2 === 0 && startRun >= 2) ? 'C' : 'B';
  values.push(set === 'C' ? START_C : START_B);
  while (i < text.length) {
    const run = digitRun(text, i);
    if (set === 'B' && run >= 4) {
      // Se a sequência for ímpar, o primeiro dígito vai em B e o resto em pares.
      if (run % 2 === 1) {
        values.push(text.charCodeAt(i) - 32);
        i++;
      }
      values.push(CODE_C);
      set = 'C';
      continue;
    }
    if (set === 'C') {
      if (run >= 2) {
        values.push(Number(text.slice(i, i + 2)));
        i += 2;
        continue;
      }
      values.push(CODE_B);
      set = 'B';
      continue;
    }
    values.push(text.charCodeAt(i) - 32);
    i++;
  }
  let checksum = values[0];
  for (let k = 1; k < values.length; k++) checksum += values[k] * k;
  values.push(checksum % 103, STOP);
  return values;
}

export function encodeCode128(text: string): BarcodeOutcome {
  const values = code128Values(text);
  if (!values) return { valid: false, error: 'Code 128 aceita de 1 caractere em diante, só ASCII visível (letras sem acento, números e símbolos).' };
  const modules: boolean[] = [];
  for (const v of values) {
    [...CODE128_WIDTHS[v]].forEach((w, idx) => {
      for (let k = 0; k < Number(w); k++) modules.push(idx % 2 === 0);
    });
  }
  return { valid: true, modules, text };
}

export function encodeBarcode(format: BarcodeFormat, input: string): BarcodeOutcome {
  if (format === 'ean13') return encodeEan13(input);
  if (format === 'upca') return encodeUpcA(input);
  return encodeCode128(input);
}

// ---------------------------------------------------------------- SVG

export interface BarcodeSvgOptions {
  moduleWidth?: number;
  height?: number;
  /** Zona de silêncio em módulos de cada lado. */
  quiet?: number;
  showText?: boolean;
  dark?: string;
  light?: string;
}

const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function barcodeSvg(result: BarcodeResult, opts: BarcodeSvgOptions = {}): string {
  const mw = opts.moduleWidth ?? 2;
  const h = opts.height ?? 80;
  const quiet = opts.quiet ?? 10;
  const showText = opts.showText ?? true;
  const dark = opts.dark ?? '#000000';
  const light = opts.light ?? '#ffffff';
  const fontSize = Math.max(10, Math.round(mw * 7));
  const width = (result.modules.length + quiet * 2) * mw;
  const height = h + (showText ? fontSize + 8 : 0) + 8;
  let path = '';
  let i = 0;
  while (i < result.modules.length) {
    if (!result.modules[i]) {
      i++;
      continue;
    }
    let run = 1;
    while (result.modules[i + run]) run++;
    path += `M${(quiet + i) * mw} 4h${run * mw}v${h}h${-run * mw}z`;
    i += run;
  }
  const ns = 'http:' + '//www.w3.org/2000/svg';
  const text = showText
    ? `<text x="${width / 2}" y="${h + 4 + fontSize}" font-family="monospace" font-size="${fontSize}" text-anchor="middle" fill="${dark}">${escapeXml(result.text)}</text>`
    : '';
  return `<svg xmlns="${ns}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${light}"/><path d="${path}" fill="${dark}"/>${text}</svg>`;
}
