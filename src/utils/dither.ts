/**
 * Dithering: reduz uma imagem a poucas cores espalhando o erro (difusão) ou usando
 * matrizes de limiar (ordenado). Trabalha sobre RGBA cru, sem DOM, para ser testável.
 */
import { hexToRgb, type PixelBuffer } from './pixel-filters';

export type Rgb = readonly [number, number, number];

export type DitherAlgorithm =
  | 'floyd-steinberg'
  | 'atkinson'
  | 'jarvis'
  | 'stucki'
  | 'burkes'
  | 'sierra'
  | 'sierra-lite'
  | 'bayer2'
  | 'bayer4'
  | 'bayer8'
  | 'random'
  | 'threshold';

/** Núcleos de difusão: [dx, dy, peso]; o divisor é a soma dos pesos (Atkinson espalha só 6/8). */
const KERNELS: Record<string, { divisor: number; taps: readonly (readonly [number, number, number])[] }> = {
  'floyd-steinberg': { divisor: 16, taps: [[1, 0, 7], [-1, 1, 3], [0, 1, 5], [1, 1, 1]] },
  atkinson: { divisor: 8, taps: [[1, 0, 1], [2, 0, 1], [-1, 1, 1], [0, 1, 1], [1, 1, 1], [0, 2, 1]] },
  jarvis: {
    divisor: 48,
    taps: [[1, 0, 7], [2, 0, 5], [-2, 1, 3], [-1, 1, 5], [0, 1, 7], [1, 1, 5], [2, 1, 3], [-2, 2, 1], [-1, 2, 3], [0, 2, 5], [1, 2, 3], [2, 2, 1]],
  },
  stucki: {
    divisor: 42,
    taps: [[1, 0, 8], [2, 0, 4], [-2, 1, 2], [-1, 1, 4], [0, 1, 8], [1, 1, 4], [2, 1, 2], [-2, 2, 1], [-1, 2, 2], [0, 2, 4], [1, 2, 2], [2, 2, 1]],
  },
  burkes: { divisor: 32, taps: [[1, 0, 8], [2, 0, 4], [-2, 1, 2], [-1, 1, 4], [0, 1, 8], [1, 1, 4], [2, 1, 2]] },
  sierra: {
    divisor: 32,
    taps: [[1, 0, 5], [2, 0, 3], [-2, 1, 2], [-1, 1, 4], [0, 1, 5], [1, 1, 4], [2, 1, 2], [-1, 2, 2], [0, 2, 3], [1, 2, 2]],
  },
  'sierra-lite': { divisor: 4, taps: [[1, 0, 2], [-1, 1, 1], [0, 1, 1]] },
};

export const DITHER_ALGORITHMS: ReadonlyArray<{ id: DitherAlgorithm; label: string; group: 'difusão' | 'ordenado' | 'simples' }> = [
  { id: 'floyd-steinberg', label: 'Floyd–Steinberg', group: 'difusão' },
  { id: 'atkinson', label: 'Atkinson (contraste alto)', group: 'difusão' },
  { id: 'jarvis', label: 'Jarvis, Judice e Ninke', group: 'difusão' },
  { id: 'stucki', label: 'Stucki', group: 'difusão' },
  { id: 'burkes', label: 'Burkes', group: 'difusão' },
  { id: 'sierra', label: 'Sierra', group: 'difusão' },
  { id: 'sierra-lite', label: 'Sierra Lite', group: 'difusão' },
  { id: 'bayer2', label: 'Bayer 2×2', group: 'ordenado' },
  { id: 'bayer4', label: 'Bayer 4×4', group: 'ordenado' },
  { id: 'bayer8', label: 'Bayer 8×8', group: 'ordenado' },
  { id: 'random', label: 'Ruído aleatório', group: 'simples' },
  { id: 'threshold', label: 'Limiar (sem dithering)', group: 'simples' },
];

export const isDiffusion = (a: DitherAlgorithm) => a in KERNELS;

export interface PalettePreset {
  id: string;
  label: string;
  colors: readonly string[];
}

export const PALETTE_PRESETS: readonly PalettePreset[] = [
  { id: 'bw', label: 'Preto e branco (1 bit)', colors: ['#000000', '#ffffff'] },
  { id: 'gray4', label: '4 tons de cinza', colors: ['#000000', '#555555', '#aaaaaa', '#ffffff'] },
  { id: 'green4', label: 'Verde de portátil antigo', colors: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'] },
  { id: 'cga', label: 'CGA (preto, ciano, magenta, branco)', colors: ['#000000', '#55ffff', '#ff55ff', '#ffffff'] },
  { id: 'rgb8', label: '8 cores primárias', colors: ['#000000', '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#00ffff', '#ff00ff', '#ffffff'] },
  { id: 'sepia', label: 'Sépia', colors: ['#2b1d0e', '#6b4a2b', '#b08a5a', '#f1e3c6'] },
  { id: 'blueprint', label: 'Planta azul', colors: ['#0b2a5b', '#e8f0ff'] },
  { id: 'newspaper', label: 'Jornal (tinta e papel)', colors: ['#1a1a1a', '#f4efe3'] },
];

export interface Preprocess {
  /** -100 a 100 */
  brightness: number;
  /** -100 a 100 */
  contrast: number;
  /** 0.2 a 3 (1 = neutro) */
  gamma: number;
  grayscale: boolean;
  invert: boolean;
}

export const DEFAULT_PREPROCESS: Preprocess = { brightness: 0, contrast: 0, gamma: 1, grayscale: false, invert: false };

const luma = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/** Ajustes antes do dithering. Não muta a entrada. */
export function preprocess(src: PixelBuffer, p: Preprocess): PixelBuffer {
  const out = new Uint8ClampedArray(src.data);
  const b = (p.brightness / 100) * 255;
  const c = Math.max(-99.9, Math.min(100, p.contrast));
  // Fórmula clássica de contraste: 259(C+255)/(255(259−C)), com C em −255..255.
  const C = (c / 100) * 255;
  const factor = (259 * (C + 255)) / (255 * (259 - C));
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) {
    let x = factor * (v - 128) + 128 + b;
    x = Math.max(0, Math.min(255, x));
    if (p.gamma !== 1) x = 255 * Math.pow(x / 255, 1 / p.gamma);
    if (p.invert) x = 255 - x;
    lut[v] = x;
  }
  for (let i = 0; i < out.length; i += 4) {
    let r = lut[out[i]];
    let g = lut[out[i + 1]];
    let bl = lut[out[i + 2]];
    if (p.grayscale) r = g = bl = Math.round(luma(r, g, bl));
    out[i] = r;
    out[i + 1] = g;
    out[i + 2] = bl;
  }
  return { data: out, width: src.width, height: src.height };
}

/** Matriz de Bayer n×n (n potência de 2) normalizada para limiares em [0, 1). */
export function bayerMatrix(n: number): number[] {
  let m = [0];
  let size = 1;
  while (size < n) {
    const next = new Array<number>(size * 2 * size * 2);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const v = m[y * size + x] * 4;
        const w = size * 2;
        next[y * w + x] = v;
        next[y * w + x + size] = v + 2;
        next[(y + size) * w + x] = v + 3;
        next[(y + size) * w + x + size] = v + 1;
      }
    }
    m = next;
    size *= 2;
  }
  const total = size * size;
  return m.map((v) => (v + 0.5) / total);
}

/** Índice da cor mais próxima (distância RGB ponderada pela percepção). */
export function nearestColor(r: number, g: number, b: number, palette: readonly Rgb[]): number {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < palette.length; i++) {
    const p = palette[i];
    const dr = r - p[0];
    const dg = g - p[1];
    const db = b - p[2];
    const d = 0.299 * dr * dr + 0.587 * dg * dg + 0.114 * db * db;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** Lê cores em hexadecimal de um texto livre ("#000 #fff, 336699"). */
export function parsePaletteText(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/#?\b([0-9a-f]{6}|[0-9a-f]{3})\b/gi)) {
    const hex = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
    const norm = `#${hex.toLowerCase()}`;
    if (!out.includes(norm)) out.push(norm);
  }
  return out;
}

export const paletteFromHex = (colors: readonly string[]): Rgb[] => colors.map((c) => hexToRgb(c));

export const rgbToHex = ([r, g, b]: Rgb) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

/** Paleta automática por corte na mediana, a partir de uma amostra dos pixels opacos. */
export function medianCutPalette(src: PixelBuffer, count: number, maxSamples = 20000): Rgb[] {
  const n = src.width * src.height;
  const step = Math.max(1, Math.floor(n / maxSamples));
  const pixels: Rgb[] = [];
  for (let i = 0; i < n; i += step) {
    const o = i * 4;
    if (src.data[o + 3] < 128) continue;
    pixels.push([src.data[o], src.data[o + 1], src.data[o + 2]]);
  }
  if (pixels.length === 0) return [[0, 0, 0]];
  let boxes: Rgb[][] = [pixels];
  while (boxes.length < count) {
    // Divide a caixa com maior amplitude em algum canal.
    let pick = -1;
    let pickRange = 0;
    let pickCh = 0;
    boxes.forEach((box, i) => {
      if (box.length < 2) return;
      for (let ch = 0; ch < 3; ch++) {
        let lo = 255;
        let hi = 0;
        for (const p of box) {
          if (p[ch] < lo) lo = p[ch];
          if (p[ch] > hi) hi = p[ch];
        }
        if (hi - lo > pickRange) {
          pickRange = hi - lo;
          pick = i;
          pickCh = ch;
        }
      }
    });
    if (pick < 0) break;
    const box = [...boxes[pick]].sort((a, b) => a[pickCh] - b[pickCh]);
    const mid = box.length >> 1;
    boxes = [...boxes.slice(0, pick), box.slice(0, mid), box.slice(mid), ...boxes.slice(pick + 1)];
  }
  return boxes.map((box) => {
    const s = [0, 0, 0];
    for (const p of box) {
      s[0] += p[0];
      s[1] += p[1];
      s[2] += p[2];
    }
    return [Math.round(s[0] / box.length), Math.round(s[1] / box.length), Math.round(s[2] / box.length)] as Rgb;
  });
}

export interface DitherOptions {
  algorithm: DitherAlgorithm;
  palette: readonly Rgb[];
  /** 0 a 1: quanto do erro (ou do padrão ordenado) é aplicado. */
  strength: number;
  /** Varre linhas alternando o sentido (reduz “minhocas” na difusão). */
  serpentine: boolean;
  /** 0 a 255: usado pelo limiar simples com 2 cores. */
  threshold: number;
  seed?: number;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Espaçamento médio entre cores da paleta, para dosar o ruído ordenado. */
function paletteSpread(palette: readonly Rgb[]): number {
  if (palette.length < 2) return 255;
  const l = palette.map((p) => luma(p[0], p[1], p[2])).sort((a, b) => a - b);
  const range = l[l.length - 1] - l[0];
  return Math.max(32, range / (palette.length - 1));
}

/** Aplica o dithering. Pixels transparentes (alfa < 128) ficam transparentes. Não muta a entrada. */
export function ditherPixels(src: PixelBuffer, o: DitherOptions): PixelBuffer {
  const { width: w, height: h } = src;
  const out = new Uint8ClampedArray(src.data.length);
  const pal = o.palette.length ? o.palette : ([[0, 0, 0], [255, 255, 255]] as Rgb[]);
  const kernel = KERNELS[o.algorithm];
  const strength = Math.max(0, Math.min(1, o.strength));

  const put = (i: number, idx: number, a: number) => {
    const c = pal[idx];
    out[i] = c[0];
    out[i + 1] = c[1];
    out[i + 2] = c[2];
    out[i + 3] = a >= 128 ? 255 : 0;
  };

  if (kernel) {
    // Buffer em ponto flutuante para acumular o erro sem cortar em 0..255.
    const buf = new Float32Array(w * h * 3);
    for (let p = 0, i = 0; p < w * h; p++, i += 4) {
      buf[p * 3] = src.data[i];
      buf[p * 3 + 1] = src.data[i + 1];
      buf[p * 3 + 2] = src.data[i + 2];
    }
    for (let y = 0; y < h; y++) {
      const rtl = o.serpentine && y % 2 === 1;
      for (let k = 0; k < w; k++) {
        const x = rtl ? w - 1 - k : k;
        const p = y * w + x;
        const i = p * 4;
        const a = src.data[i + 3];
        if (a < 128) {
          out[i + 3] = 0;
          continue;
        }
        const r = Math.max(0, Math.min(255, buf[p * 3]));
        const g = Math.max(0, Math.min(255, buf[p * 3 + 1]));
        const b = Math.max(0, Math.min(255, buf[p * 3 + 2]));
        const idx = nearestColor(r, g, b, pal);
        put(i, idx, a);
        const c = pal[idx];
        const er = (r - c[0]) * strength;
        const eg = (g - c[1]) * strength;
        const eb = (b - c[2]) * strength;
        for (const [dx0, dy, wt] of kernel.taps) {
          const dx = rtl ? -dx0 : dx0;
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || nx >= w || ny >= h) continue;
          const q = (ny * w + nx) * 3;
          const f = wt / kernel.divisor;
          buf[q] += er * f;
          buf[q + 1] += eg * f;
          buf[q + 2] += eb * f;
        }
      }
    }
    return { data: out, width: w, height: h };
  }

  const bayerN = o.algorithm === 'bayer2' ? 2 : o.algorithm === 'bayer4' ? 4 : o.algorithm === 'bayer8' ? 8 : 0;
  const matrix = bayerN ? bayerMatrix(bayerN) : null;
  const rand = mulberry32(o.seed ?? 1);
  const spread = paletteSpread(pal) * strength;
  // Limiar simples com 2 cores: escolhe pela luminância comparada ao limiar ajustável.
  const twoTone = o.algorithm === 'threshold' && pal.length === 2;
  const dark = twoTone ? (luma(...pal[0]) <= luma(...pal[1]) ? 0 : 1) : 0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = src.data[i + 3];
      if (a < 128) {
        out[i + 3] = 0;
        continue;
      }
      let r = src.data[i];
      let g = src.data[i + 1];
      let b = src.data[i + 2];
      if (twoTone) {
        put(i, luma(r, g, b) < o.threshold ? dark : 1 - dark, a);
        continue;
      }
      let t = 0;
      if (matrix) t = matrix[(y % bayerN) * bayerN + (x % bayerN)] - 0.5;
      else if (o.algorithm === 'random') t = rand() - 0.5;
      const d = t * spread;
      r += d;
      g += d;
      b += d;
      put(i, nearestColor(r, g, b, pal), a);
    }
  }
  return { data: out, width: w, height: h };
}

/** Conta quantas cores diferentes aparecem (útil para conferir o resultado). */
export function countColors(buf: PixelBuffer): number {
  const seen = new Set<number>();
  for (let i = 0; i < buf.data.length; i += 4) {
    if (buf.data[i + 3] === 0) continue;
    seen.add((buf.data[i] << 16) | (buf.data[i + 1] << 8) | buf.data[i + 2]);
  }
  return seen.size;
}
