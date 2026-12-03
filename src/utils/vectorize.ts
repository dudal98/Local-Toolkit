/**
 * Vetorizador de imagens raster para SVG em TypeScript puro:
 * quantização de cores, extração de contornos fechados e simplificação Ramer–Douglas–Peucker.
 */
import { medianCutPalette, nearestColor, rgbToHex, type Rgb } from './dither';
import type { PixelBuffer } from './image-edit';

export interface VectorizeOptions {
  mode: 'mono' | 'color';
  colors: number;
  /** Limiar de luminância (0..255) no modo P&B. */
  threshold: number;
  /** Tolerância de simplificação de pontos (0 = exato/pixelado, 0.5..3 = suave). */
  simplify: number;
  ignoreWhite: boolean;
  monoColor: string;
}

interface Pt {
  x: number;
  y: number;
}

function perpDist(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 0 && dy === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy);
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function rdp(pts: readonly Pt[], eps: number): Pt[] {
  if (pts.length <= 2 || eps <= 0) return [...pts];
  let maxD = 0;
  let idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = perpDist(pts[i], pts[0], pts[pts.length - 1]);
    if (d > maxD) {
      maxD = d;
      idx = i;
    }
  }
  if (maxD > eps) {
    const left = rdp(pts.slice(0, idx + 1), eps);
    const right = rdp(pts.slice(idx), eps);
    return [...left.slice(0, -1), ...right];
  }
  return [pts[0], pts[pts.length - 1]];
}

function removeCollinear(pts: readonly Pt[]): Pt[] {
  if (pts.length <= 3) return [...pts];
  const out: Pt[] = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n];
    const b = pts[i];
    const c = pts[(i + 1) % n];
    if ((b.x - a.x) * (c.y - b.y) !== (b.y - a.y) * (c.x - b.x)) {
      out.push(b);
    }
  }
  return out.length >= 3 ? out : [...pts];
}

function traceMaskLoops(mask: Uint8Array, w: number, h: number): Pt[][] {
  const stride = w + 1;
  const key = (x: number, y: number) => y * stride + x;
  const edges = new Map<number, number[]>();

  const addEdge = (x0: number, y0: number, x1: number, y1: number) => {
    const k0 = key(x0, y0);
    const k1 = key(x1, y1);
    let list = edges.get(k0);
    if (!list) {
      list = [];
      edges.set(k0, list);
    }
    list.push(k1);
  };

  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] === 1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(x, y)) continue;
      if (!at(x, y - 1)) addEdge(x, y, x + 1, y);
      if (!at(x + 1, y)) addEdge(x + 1, y, x + 1, y + 1);
      if (!at(x, y + 1)) addEdge(x + 1, y + 1, x, y + 1);
      if (!at(x - 1, y)) addEdge(x, y + 1, x, y);
    }
  }

  const loops: Pt[][] = [];
  for (const [startKey, outs] of edges.entries()) {
    while (outs.length > 0) {
      const loop: Pt[] = [];
      let cur = startKey;
      for (;;) {
        const list = edges.get(cur);
        if (!list || list.length === 0) break;
        const next = list.pop()!;
        loop.push({ x: cur % stride, y: Math.floor(cur / stride) });
        cur = next;
        if (cur === startKey) break;
      }
      if (loop.length >= 3) loops.push(loop);
    }
  }
  return loops;
}

export function vectorizePixels(src: PixelBuffer, opts: VectorizeOptions): { svg: string; pathCount: number; colorCount: number } {
  const { width, height, data } = src;
  const labels = new Int32Array(width * height).fill(-1);
  let paletteHex: string[] = [];

  if (opts.mode === 'mono') {
    paletteHex = [opts.monoColor || '#0f172a'];
    for (let i = 0; i < width * height; i++) {
      const o = i * 4;
      if (data[o + 3] < 128) continue;
      const luma = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
      if (luma < opts.threshold) labels[i] = 0;
    }
  } else {
    const pal: Rgb[] = medianCutPalette(src, Math.max(2, Math.min(16, opts.colors)));
    paletteHex = pal.map(rgbToHex);
    for (let i = 0; i < width * height; i++) {
      const o = i * 4;
      if (data[o + 3] < 128) continue;
      if (opts.ignoreWhite && data[o] > 240 && data[o + 1] > 240 && data[o + 2] > 240) continue;
      labels[i] = nearestColor(data[o], data[o + 1], data[o + 2], pal);
    }
  }

  const paths: string[] = [];
  const mask = new Uint8Array(width * height);
  let usedColors = 0;

  for (let c = 0; c < paletteHex.length; c++) {
    let any = false;
    for (let i = 0; i < labels.length; i++) {
      const hit = labels[i] === c ? 1 : 0;
      mask[i] = hit;
      if (hit) any = true;
    }
    if (!any) continue;
    usedColors++;

    const loops = traceMaskLoops(mask, width, height);
    const dParts: string[] = [];
    for (const rawLoop of loops) {
      const clean = removeCollinear(rawLoop);
      const simp = opts.simplify > 0 ? rdp([...clean, clean[0]], opts.simplify).slice(0, -1) : clean;
      if (simp.length < 3) continue;
      const segs = simp.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${Number(p.x.toFixed(1))} ${Number(p.y.toFixed(1))}`);
      dParts.push(`${segs.join('')}Z`);
    }
    if (dParts.length > 0) {
      paths.push(`<path d="${dParts.join('')}" fill="${paletteHex[c]}" fill-rule="evenodd"/>`);
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">\n${paths.join('\n')}\n</svg>`;
  return { svg, pathCount: paths.length, colorCount: usedColors };
}
