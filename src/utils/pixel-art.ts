/**
 * Lógica pura do editor de pixel art: a grade é um Uint32Array com uma cor RGBA
 * empacotada por célula (0 = transparente). Nenhuma função muta a grade recebida.
 */
import { nearestColor, type Rgb } from './dither';
import type { PixelBuffer } from './image-edit';
import { hexToRgb } from './pixel-filters';

export interface Grid {
  width: number;
  height: number;
  cells: Uint32Array;
}

export const TRANSPARENT = 0;
export const MAX_GRID = 256;

export function createGrid(width: number, height: number, fill = TRANSPARENT): Grid {
  const w = Math.max(1, Math.min(MAX_GRID, Math.round(width)));
  const h = Math.max(1, Math.min(MAX_GRID, Math.round(height)));
  const cells = new Uint32Array(w * h);
  if (fill) cells.fill(fill);
  return { width: w, height: h, cells };
}

export const packRgba = (r: number, g: number, b: number, a = 255) => ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
export const unpackRgba = (c: number): [number, number, number, number] => [(c >>> 24) & 255, (c >>> 16) & 255, (c >>> 8) & 255, c & 255];

export function hexToPacked(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return packRgba(r, g, b, 255);
}

export function packedToHex(c: number): string {
  const [r, g, b] = unpackRgba(c);
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export interface Point {
  x: number;
  y: number;
}

const inside = (g: Grid, x: number, y: number) => x >= 0 && y >= 0 && x < g.width && y < g.height;

export function getCell(g: Grid, x: number, y: number): number {
  return inside(g, x, y) ? g.cells[y * g.width + x] : TRANSPARENT;
}

/** Pinta uma lista de pontos (fora da grade são ignorados). */
export function paint(g: Grid, points: readonly Point[], color: number): Grid {
  const cells = g.cells.slice();
  for (const p of points) if (inside(g, p.x, p.y)) cells[p.y * g.width + p.x] = color;
  return { ...g, cells };
}

/** Pontos de um pincel quadrado de lado `size` centrado em (x, y). */
export function brushPoints(x: number, y: number, size: number): Point[] {
  const out: Point[] = [];
  const s = Math.max(1, Math.round(size));
  const o = Math.floor((s - 1) / 2);
  for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) out.push({ x: x - o + dx, y: y - o + dy });
  return out;
}

/** Linha de Bresenham entre dois pontos, incluindo as pontas. */
export function linePoints(x0: number, y0: number, x1: number, y1: number): Point[] {
  const out: Point[] = [];
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let x = x0;
  let y = y0;
  for (;;) {
    out.push({ x, y });
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
  return out;
}

export function rectPoints(x0: number, y0: number, x1: number, y1: number, filled: boolean): Point[] {
  const out: Point[] = [];
  const [ax, bx] = x0 < x1 ? [x0, x1] : [x1, x0];
  const [ay, by] = y0 < y1 ? [y0, y1] : [y1, y0];
  for (let y = ay; y <= by; y++) {
    for (let x = ax; x <= bx; x++) {
      if (filled || x === ax || x === bx || y === ay || y === by) out.push({ x, y });
    }
  }
  return out;
}

/** Elipse inscrita no retângulo entre os dois pontos (algoritmo do ponto médio). */
export function ellipsePoints(x0: number, y0: number, x1: number, y1: number, filled: boolean): Point[] {
  const [ax, bx] = x0 < x1 ? [x0, x1] : [x1, x0];
  const [ay, by] = y0 < y1 ? [y0, y1] : [y1, y0];
  const cx = (ax + bx) / 2;
  const cy = (ay + by) / 2;
  const rx = (bx - ax) / 2 + 0.5;
  const ry = (by - ay) / 2 + 0.5;
  const seen = new Set<number>();
  const out: Point[] = [];
  const push = (x: number, y: number) => {
    const k = y * 4096 + x;
    if (!seen.has(k)) {
      seen.add(k);
      out.push({ x, y });
    }
  };
  const isIn = (x: number, y: number) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  for (let y = ay; y <= by; y++) {
    for (let x = ax; x <= bx; x++) {
      if (!isIn(x, y)) continue;
      // Borda: célula dentro com algum vizinho de 4 fora.
      if (filled || !isIn(x - 1, y) || !isIn(x + 1, y) || !isIn(x, y - 1) || !isIn(x, y + 1)) push(x, y);
    }
  }
  return out;
}

export type Symmetry = 'none' | 'x' | 'y' | 'xy';

/** Duplica os pontos espelhados conforme a simetria (eixo vertical, horizontal ou ambos). */
export function mirrorPoints(points: readonly Point[], width: number, height: number, sym: Symmetry): Point[] {
  if (sym === 'none') return [...points];
  const out: Point[] = [];
  for (const p of points) {
    out.push(p);
    if (sym === 'x' || sym === 'xy') out.push({ x: width - 1 - p.x, y: p.y });
    if (sym === 'y' || sym === 'xy') out.push({ x: p.x, y: height - 1 - p.y });
    if (sym === 'xy') out.push({ x: width - 1 - p.x, y: height - 1 - p.y });
  }
  return out;
}

/** Balde de tinta: preenche a região contígua (4 vizinhos) ou todas as células da mesma cor. */
export function floodFill(g: Grid, x: number, y: number, color: number, contiguous = true): Grid {
  if (!inside(g, x, y)) return g;
  const target = g.cells[y * g.width + x];
  if (target === color) return g;
  const cells = g.cells.slice();
  if (!contiguous) {
    for (let i = 0; i < cells.length; i++) if (cells[i] === target) cells[i] = color;
    return { ...g, cells };
  }
  const stack = [y * g.width + x];
  while (stack.length) {
    const i = stack.pop()!;
    if (cells[i] !== target) continue;
    cells[i] = color;
    const cx = i % g.width;
    const cy = (i - cx) / g.width;
    if (cx > 0) stack.push(i - 1);
    if (cx < g.width - 1) stack.push(i + 1);
    if (cy > 0) stack.push(i - g.width);
    if (cy < g.height - 1) stack.push(i + g.width);
  }
  return { ...g, cells };
}

/** Troca uma cor por outra na grade inteira. */
export function replaceColor(g: Grid, from: number, to: number): Grid {
  return floodFill(g, ...firstOf(g, from), to, false);
}

function firstOf(g: Grid, color: number): [number, number] {
  const i = g.cells.indexOf(color);
  return i < 0 ? [-1, -1] : [i % g.width, Math.floor(i / g.width)];
}

export function flipGrid(g: Grid, axis: 'h' | 'v'): Grid {
  const cells = new Uint32Array(g.cells.length);
  for (let y = 0; y < g.height; y++) {
    for (let x = 0; x < g.width; x++) {
      const sx = axis === 'h' ? g.width - 1 - x : x;
      const sy = axis === 'v' ? g.height - 1 - y : y;
      cells[y * g.width + x] = g.cells[sy * g.width + sx];
    }
  }
  return { ...g, cells };
}

/** Gira 90° no sentido horário (troca largura e altura). */
export function rotateGrid90(g: Grid): Grid {
  const w = g.height;
  const h = g.width;
  const cells = new Uint32Array(w * h);
  for (let y = 0; y < g.height; y++) {
    for (let x = 0; x < g.width; x++) {
      cells[x * w + (w - 1 - y)] = g.cells[y * g.width + x];
    }
  }
  return { width: w, height: h, cells };
}

/** Desloca todo o desenho, dando a volta pelas bordas. */
export function shiftGrid(g: Grid, dx: number, dy: number): Grid {
  const cells = new Uint32Array(g.cells.length);
  for (let y = 0; y < g.height; y++) {
    for (let x = 0; x < g.width; x++) {
      const nx = (((x + dx) % g.width) + g.width) % g.width;
      const ny = (((y + dy) % g.height) + g.height) % g.height;
      cells[ny * g.width + nx] = g.cells[y * g.width + x];
    }
  }
  return { ...g, cells };
}

/** Muda o tamanho da tela mantendo o desenho no canto superior esquerdo ou centralizado. */
export function resizeGrid(g: Grid, width: number, height: number, center = false): Grid {
  const out = createGrid(width, height);
  const ox = center ? Math.floor((out.width - g.width) / 2) : 0;
  const oy = center ? Math.floor((out.height - g.height) / 2) : 0;
  for (let y = 0; y < g.height; y++) {
    for (let x = 0; x < g.width; x++) {
      const nx = x + ox;
      const ny = y + oy;
      if (inside(out, nx, ny)) out.cells[ny * out.width + nx] = g.cells[y * g.width + x];
    }
  }
  return out;
}

/** Cores usadas no desenho, da mais frequente para a menos (sem o transparente). */
export function usedColors(g: Grid): number[] {
  const count = new Map<number, number>();
  for (const c of g.cells) if (c !== TRANSPARENT) count.set(c, (count.get(c) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c);
}

/** RGBA ampliado: cada célula vira um bloco scale×scale (sem suavização). */
export function gridToPixels(g: Grid, scale = 1): PixelBuffer {
  const s = Math.max(1, Math.round(scale));
  const w = g.width * s;
  const h = g.height * s;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    const gy = Math.floor(y / s);
    for (let x = 0; x < w; x++) {
      const c = g.cells[gy * g.width + Math.floor(x / s)];
      if (c === TRANSPARENT) continue;
      const i = (y * w + x) * 4;
      data[i] = (c >>> 24) & 255;
      data[i + 1] = (c >>> 16) & 255;
      data[i + 2] = (c >>> 8) & 255;
      data[i + 3] = c & 255;
    }
  }
  return { data, width: w, height: h };
}

/** SVG com um retângulo por sequência horizontal de mesma cor (arquivo pequeno e nítido). */
export function gridToSvg(g: Grid, scale = 10): string {
  const rects: string[] = [];
  for (let y = 0; y < g.height; y++) {
    let x = 0;
    while (x < g.width) {
      const c = g.cells[y * g.width + x];
      let run = 1;
      while (x + run < g.width && g.cells[y * g.width + x + run] === c) run++;
      if (c !== TRANSPARENT) {
        const a = (c & 255) / 255;
        rects.push(`<rect x="${x}" y="${y}" width="${run}" height="1" fill="${packedToHex(c)}"${a < 1 ? ` fill-opacity="${a.toFixed(3)}"` : ''}/>`);
      }
      x += run;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${g.width * scale}" height="${g.height * scale}" viewBox="0 0 ${g.width} ${g.height}" shape-rendering="crispEdges">\n${rects.join('\n')}\n</svg>\n`;
}

/**
 * Converte uma imagem para a grade: média de cada bloco, alfa abaixo do limiar vira transparente
 * e, se houver paleta, cada cor vai para a mais próxima dela.
 */
export function pixelsToGrid(src: PixelBuffer, width: number, height: number, palette?: readonly Rgb[], alphaThreshold = 128): Grid {
  const g = createGrid(width, height);
  const bw = src.width / g.width;
  const bh = src.height / g.height;
  for (let gy = 0; gy < g.height; gy++) {
    for (let gx = 0; gx < g.width; gx++) {
      const x0 = Math.floor(gx * bw);
      const y0 = Math.floor(gy * bh);
      const x1 = Math.max(x0 + 1, Math.floor((gx + 1) * bw));
      const y1 = Math.max(y0 + 1, Math.floor((gy + 1) * bh));
      let r = 0;
      let gg = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let y = y0; y < y1 && y < src.height; y++) {
        for (let x = x0; x < x1 && x < src.width; x++) {
          const i = (y * src.width + x) * 4;
          const al = src.data[i + 3];
          r += src.data[i] * al;
          gg += src.data[i + 1] * al;
          b += src.data[i + 2] * al;
          a += al;
          n++;
        }
      }
      const alpha = n ? a / n : 0;
      if (alpha < alphaThreshold || a === 0) continue;
      let rgb: Rgb = [Math.round(r / a), Math.round(gg / a), Math.round(b / a)];
      if (palette && palette.length) rgb = palette[nearestColor(rgb[0], rgb[1], rgb[2], palette)];
      g.cells[gy * g.width + gx] = packRgba(rgb[0], rgb[1], rgb[2], 255);
    }
  }
  return g;
}

/** Serializa para salvar no navegador ou em arquivo .json. */
export function serializeGrid(g: Grid): string {
  const palette = [...new Set(g.cells)];
  const index = new Map(palette.map((c, i) => [c, i]));
  return JSON.stringify({ v: 1, w: g.width, h: g.height, p: palette.map((c) => (c === TRANSPARENT ? null : packedToHex(c) + (c & 255).toString(16).padStart(2, '0'))), d: Array.from(g.cells, (c) => index.get(c)) });
}

export function deserializeGrid(text: string): Grid {
  const o = JSON.parse(text) as { v?: number; w: number; h: number; p: Array<string | null>; d: number[] };
  if (!o || typeof o.w !== 'number' || typeof o.h !== 'number' || !Array.isArray(o.p) || !Array.isArray(o.d)) throw new Error('Arquivo de desenho inválido.');
  const g = createGrid(o.w, o.h);
  if (o.d.length !== g.width * g.height) throw new Error('Arquivo de desenho incompleto.');
  const pal = o.p.map((h) => {
    if (!h) return TRANSPARENT;
    const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(h);
    if (!m) throw new Error('Cor inválida no arquivo.');
    const n = parseInt(m[1], 16);
    return packRgba((n >> 16) & 255, (n >> 8) & 255, n & 255, m[2] ? parseInt(m[2], 16) : 255);
  });
  for (let i = 0; i < o.d.length; i++) g.cells[i] = pal[o.d[i]] ?? TRANSPARENT;
  return g;
}

export interface PixelPalette {
  id: string;
  label: string;
  colors: readonly string[];
}

export const PIXEL_PALETTES: readonly PixelPalette[] = [
  {
    id: 'fantasy16',
    label: '16 cores de console fantasia',
    colors: ['#000000', '#1d2b53', '#7e2553', '#008751', '#ab5236', '#5f574f', '#c2c3c7', '#fff1e8', '#ff004d', '#ffa300', '#ffec27', '#00e436', '#29adff', '#83769c', '#ff77a8', '#ffccaa'],
  },
  {
    id: 'sweetie16',
    label: 'Sweetie 16',
    colors: ['#1a1c2c', '#5d275d', '#b13e53', '#ef7d57', '#ffcd75', '#a7f070', '#38b764', '#257179', '#29366f', '#3b5dc9', '#41a6f6', '#73eff7', '#f4f4f4', '#94b0c2', '#566c86', '#333c57'],
  },
  { id: 'green4', label: 'Verde de portátil antigo', colors: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'] },
  { id: 'gray8', label: '8 tons de cinza', colors: ['#000000', '#242424', '#494949', '#6d6d6d', '#929292', '#b6b6b6', '#dbdbdb', '#ffffff'] },
  {
    id: 'basic',
    label: 'Cores básicas',
    colors: ['#000000', '#ffffff', '#7f7f7f', '#c3c3c3', '#880015', '#ed1c24', '#ff7f27', '#fff200', '#22b14c', '#00a2e8', '#3f48cc', '#a349a4', '#b97a57', '#ffaec9', '#ffc90e', '#99d9ea'],
  },
];
