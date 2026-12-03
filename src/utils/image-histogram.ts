/**
 * Cálculo de histograma RGB/luminância e estatísticas de exposição de imagens.
 */
import type { PixelBuffer } from './image-edit';

export interface HistogramData {
  r: Uint32Array;
  g: Uint32Array;
  b: Uint32Array;
  luma: Uint32Array;
  pixelCount: number;
  meanLuma: number;
  shadowClipPct: number;
  highlightClipPct: number;
  meanRgb: [number, number, number];
}

export function computeHistogram(src: PixelBuffer): HistogramData {
  const r = new Uint32Array(256);
  const g = new Uint32Array(256);
  const b = new Uint32Array(256);
  const luma = new Uint32Array(256);

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumL = 0;
  let shadows = 0;
  let highlights = 0;
  let count = 0;

  const { data } = src;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const rv = data[i];
    const gv = data[i + 1];
    const bv = data[i + 2];
    const lv = Math.min(255, Math.round(0.299 * rv + 0.587 * gv + 0.114 * bv));

    r[rv]++;
    g[gv]++;
    b[bv]++;
    luma[lv]++;

    sumR += rv;
    sumG += gv;
    sumB += bv;
    sumL += lv;
    if (rv <= 2 && gv <= 2 && bv <= 2) shadows++;
    if (rv >= 253 && gv >= 253 && bv >= 253) highlights++;
    count++;
  }

  const denom = count || 1;
  return {
    r,
    g,
    b,
    luma,
    pixelCount: count,
    meanLuma: Math.round((sumL / denom) * 10) / 10,
    shadowClipPct: Math.round((shadows / denom) * 1000) / 10,
    highlightClipPct: Math.round((highlights / denom) * 1000) / 10,
    meanRgb: [Math.round(sumR / denom), Math.round(sumG / denom), Math.round(sumB / denom)],
  };
}

/** Destaca áreas estouradas: azul para pretos no limite, vermelho para brancos estourados. */
export function clippingOverlay(src: PixelBuffer): PixelBuffer {
  const out = new Uint8ClampedArray(src.data);
  for (let i = 0; i < out.length; i += 4) {
    if (out[i + 3] === 0) continue;
    const r = out[i];
    const g = out[i + 1];
    const b = out[i + 2];
    if (r >= 253 && g >= 253 && b >= 253) {
      out[i] = 239;
      out[i + 1] = 68;
      out[i + 2] = 68;
    } else if (r <= 2 && g <= 2 && b <= 2) {
      out[i] = 59;
      out[i + 1] = 130;
      out[i + 2] = 246;
    }
  }
  return { data: out, width: src.width, height: src.height };
}
