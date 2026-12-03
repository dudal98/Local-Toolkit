/**
 * Detecção automática de margens (bordas transparentes ou de cor sólida) para recorte.
 */
import type { PixelBuffer, Rect } from './image-edit';
import { hexToRgb } from './pixel-filters';

export type TrimMode = 'transparent' | 'corners' | 'color';

export interface TrimOptions {
  mode: TrimMode;
  /** Tolerância de cor (0..100) ou limiar de alfa (0..255) conforme o modo. */
  tolerance: number;
  /** Cor alvo quando mode === 'color'. */
  color: string;
  /** Margem extra (em px) mantida ao redor do conteúdo. */
  padding: number;
}

function cornerColor(src: PixelBuffer): [number, number, number, number] {
  const { data, width, height } = src;
  const corners = [
    0,
    (width - 1) * 4,
    (height - 1) * width * 4,
    ((height - 1) * width + (width - 1)) * 4,
  ];
  let r = 0;
  let g = 0;
  let b = 0;
  let a = 0;
  for (const idx of corners) {
    r += data[idx];
    g += data[idx + 1];
    b += data[idx + 2];
    a += data[idx + 3];
  }
  return [Math.round(r / 4), Math.round(g / 4), Math.round(b / 4), Math.round(a / 4)];
}

/** Calcula o retângulo mínimo contendo o conteúdo útil (sem as bordas). */
export function computeTrimRect(src: PixelBuffer, opts: TrimOptions): Rect {
  const { data, width, height } = src;
  if (width <= 0 || height <= 0) return { x: 0, y: 0, width: 0, height: 0 };

  const target: [number, number, number, number] =
    opts.mode === 'corners'
      ? cornerColor(src)
      : opts.mode === 'color'
        ? [...hexToRgb(opts.color), 255]
        : [0, 0, 0, 0];

  const maxDist = (opts.tolerance / 100) * 441.67; // sqrt(255^2 * 3)
  const alphaThresh = Math.max(1, Math.min(254, Math.round((opts.tolerance / 100) * 255) || 8));

  const isBg = (i: number): boolean => {
    const a = data[i + 3];
    if (opts.mode === 'transparent') return a <= alphaThresh;
    if (a <= 8 && target[3] <= 8) return true;
    if (a <= 8) return true;
    const dr = data[i] - target[0];
    const dg = data[i + 1] - target[1];
    const db = data[i + 2] - target[2];
    return Math.hypot(dr, dg, db) <= maxDist;
  };

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (!isBg(i)) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { x: 0, y: 0, width, height };
  }

  const pad = Math.max(0, Math.round(opts.padding));
  const x0 = Math.max(0, minX - pad);
  const y0 = Math.max(0, minY - pad);
  const x1 = Math.min(width, maxX + 1 + pad);
  const y1 = Math.min(height, maxY + 1 + pad);

  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}
