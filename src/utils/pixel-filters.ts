/**
 * Fase 3 (onda 3A-3): efeitos de pixel e de convolução aplicados depois dos filtros CSS
 * do editor de fotos. Trabalham sobre dados RGBA crus (como ImageData), sem DOM, para
 * poderem ser testados fora do navegador.
 */

export interface PixelBuffer {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export type Stylize = 'none' | 'emboss' | 'edges' | 'sketch' | 'halftone';

export interface PixelEffects {
  /** 0 a 100. */
  sharpen: number;
  /** 0,2 a 3 (1 = neutro). */
  gamma: number;
  /** 0 a 100. */
  vignette: number;
  /** 0 a 100. */
  grain: number;
  /** 0 = desligado; 2 a 16 níveis por canal. */
  posterize: number;
  /** -1 = desligado; 0 a 255. */
  threshold: number;
  solarize: boolean;
  duotone: boolean;
  duotoneDark: string;
  duotoneLight: string;
  stylize: Stylize;
}

export const DEFAULT_PIXEL_EFFECTS: PixelEffects = {
  sharpen: 0,
  gamma: 1,
  vignette: 0,
  grain: 0,
  posterize: 0,
  threshold: -1,
  solarize: false,
  duotone: false,
  duotoneDark: '#191A23',
  duotoneLight: '#B9FF66',
  stylize: 'none',
};

export function hasPixelEffects(e: PixelEffects): boolean {
  return (
    e.sharpen > 0 ||
    e.gamma !== 1 ||
    e.vignette > 0 ||
    e.grain > 0 ||
    e.posterize > 0 ||
    e.threshold >= 0 ||
    e.solarize ||
    e.duotone ||
    e.stylize !== 'none'
  );
}

const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

export function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [0, 0, 0];
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

function clone(src: PixelBuffer): PixelBuffer {
  return { data: new Uint8ClampedArray(src.data), width: src.width, height: src.height };
}

/** Convolução 3×3 nos canais RGB (alfa preservado). Bordas usam o pixel mais próximo. */
export function convolve3x3(src: PixelBuffer, k: readonly number[], bias = 0): PixelBuffer {
  const { width: w, height: h, data } = src;
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let ky = -1; ky <= 1; ky++) {
        const yy = Math.min(h - 1, Math.max(0, y + ky));
        for (let kx = -1; kx <= 1; kx++) {
          const xx = Math.min(w - 1, Math.max(0, x + kx));
          const wgt = k[(ky + 1) * 3 + (kx + 1)];
          if (wgt === 0) continue;
          const i = (yy * w + xx) * 4;
          r += data[i] * wgt;
          g += data[i + 1] * wgt;
          b += data[i + 2] * wgt;
        }
      }
      const o = (y * w + x) * 4;
      out[o] = r + bias;
      out[o + 1] = g + bias;
      out[o + 2] = b + bias;
      out[o + 3] = data[o + 3];
    }
  }
  return { data: out, width: w, height: h };
}

function sobelEdges(src: PixelBuffer): PixelBuffer {
  const { width: w, height: h, data } = src;
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) gray[i] = luma(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
  const out = new Uint8ClampedArray(data.length);
  const at = (x: number, y: number) => gray[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const gx = -at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1) + at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1);
      const gy = -at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1) + at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1);
      const m = Math.min(255, Math.hypot(gx, gy));
      const o = (y * w + x) * 4;
      out[o] = out[o + 1] = out[o + 2] = m;
      out[o + 3] = data[o + 3];
    }
  }
  return { data: out, width: w, height: h };
}

function halftone(src: PixelBuffer, cell: number): PixelBuffer {
  const { width: w, height: h, data } = src;
  const out = new Uint8ClampedArray(data.length).fill(255);
  for (let i = 3; i < out.length; i += 4) out[i] = data[i];
  for (let cy = 0; cy < h; cy += cell) {
    for (let cx = 0; cx < w; cx += cell) {
      let sum = 0;
      let n = 0;
      for (let y = cy; y < Math.min(h, cy + cell); y++) {
        for (let x = cx; x < Math.min(w, cx + cell); x++) {
          const i = (y * w + x) * 4;
          sum += luma(data[i], data[i + 1], data[i + 2]);
          n++;
        }
      }
      const darkness = 1 - sum / n / 255;
      const radius = (cell / 2) * Math.sqrt(darkness) * 1.15;
      const mx = cx + cell / 2;
      const my = cy + cell / 2;
      for (let y = cy; y < Math.min(h, cy + cell); y++) {
        for (let x = cx; x < Math.min(w, cx + cell); x++) {
          if ((x + 0.5 - mx) ** 2 + (y + 0.5 - my) ** 2 <= radius * radius) {
            const o = (y * w + x) * 4;
            out[o] = out[o + 1] = out[o + 2] = 0;
          }
        }
      }
    }
  }
  return { data: out, width: w, height: h };
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Aplica os efeitos numa ordem fixa: estilização → nitidez → gama → posterizar → solarizar
 * → limiar → duotone → vinheta → granulação. Retorna um novo buffer; a entrada não muda.
 */
export function applyPixelEffects(src: PixelBuffer, e: PixelEffects, seed = 1): PixelBuffer {
  let buf = clone(src);
  const { width: w, height: h } = buf;

  if (e.stylize === 'emboss') buf = convolve3x3(buf, [-2, -1, 0, -1, 1, 1, 0, 1, 2], 0);
  else if (e.stylize === 'edges') buf = sobelEdges(buf);
  else if (e.stylize === 'sketch') {
    buf = sobelEdges(buf);
    for (let i = 0; i < buf.data.length; i += 4) buf.data[i] = buf.data[i + 1] = buf.data[i + 2] = 255 - buf.data[i];
  } else if (e.stylize === 'halftone') buf = halftone(buf, Math.max(4, Math.round(Math.min(w, h) / 120)));

  if (e.sharpen > 0) {
    const a = (e.sharpen / 100) * 1.5;
    buf = convolve3x3(buf, [0, -a, 0, -a, 1 + 4 * a, -a, 0, -a, 0]);
  }

  const d = buf.data;
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) {
    let x = v;
    if (e.gamma !== 1 && e.gamma > 0) x = 255 * Math.pow(x / 255, 1 / e.gamma);
    if (e.posterize >= 2) {
      const step = 255 / (Math.round(e.posterize) - 1);
      x = Math.round(Math.round(x / step) * step);
    }
    if (e.solarize && x > 127) x = 255 - x;
    lut[v] = x;
  }
  const dark = hexToRgb(e.duotoneDark);
  const light = hexToRgb(e.duotoneLight);
  const rand = e.grain > 0 ? mulberry32(seed) : null;
  const grainAmp = (e.grain / 100) * 60;
  const cx = w / 2;
  const cy = h / 2;
  const maxDist = Math.hypot(cx, cy) || 1;
  const vig = e.vignette / 100;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let r = lut[d[i]];
      let g = lut[d[i + 1]];
      let b = lut[d[i + 2]];
      if (e.threshold >= 0) {
        const v = luma(r, g, b) >= e.threshold ? 255 : 0;
        r = g = b = v;
      }
      if (e.duotone) {
        const t = luma(r, g, b) / 255;
        r = dark[0] + (light[0] - dark[0]) * t;
        g = dark[1] + (light[1] - dark[1]) * t;
        b = dark[2] + (light[2] - dark[2]) * t;
      }
      if (vig > 0) {
        const dist = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / maxDist;
        const f = 1 - vig * Math.pow(Math.max(0, (dist - 0.35) / 0.65), 2);
        r *= f;
        g *= f;
        b *= f;
      }
      if (rand) {
        const n = (rand() - 0.5) * 2 * grainAmp;
        r += n;
        g += n;
        b += n;
      }
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
    }
  }
  return buf;
}
