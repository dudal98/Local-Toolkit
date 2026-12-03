/**
 * Lógica pura (sem DOM) das ferramentas de imagem da onda 3B-5.
 */
import type { PixelBuffer, Rect } from './image-edit';

// ============================================================================
// Folha de contatos e sprite sheet
// ============================================================================

export interface GridLayoutOptions {
  columns: number;
  cellWidth: number;
  cellHeight: number;
  gap: number;
  padding: number;
  /** Altura extra abaixo de cada célula para a legenda. */
  labelHeight: number;
}

export interface GridLayout {
  width: number;
  height: number;
  rows: number;
  cells: Rect[];
}

export function computeGridLayout(count: number, o: GridLayoutOptions): GridLayout {
  if (count < 1) throw new Error('Adicione ao menos uma imagem.');
  const columns = Math.max(1, Math.min(Math.round(o.columns), count));
  const rows = Math.ceil(count / columns);
  const rowH = o.cellHeight + o.labelHeight;
  const cells: Rect[] = [];
  for (let i = 0; i < count; i++) {
    const c = i % columns;
    const r = Math.floor(i / columns);
    cells.push({ x: o.padding + c * (o.cellWidth + o.gap), y: o.padding + r * (rowH + o.gap), width: o.cellWidth, height: o.cellHeight });
  }
  return {
    width: o.padding * 2 + columns * o.cellWidth + (columns - 1) * o.gap,
    height: o.padding * 2 + rows * rowH + (rows - 1) * o.gap,
    rows,
    cells,
  };
}

/** Encaixa (contain) ou preenche (cover) uma imagem numa célula. */
export function fitInto(srcW: number, srcH: number, box: Rect, mode: 'contain' | 'cover'): { dx: number; dy: number; dw: number; dh: number } {
  const scale = mode === 'cover' ? Math.max(box.width / srcW, box.height / srcH) : Math.min(box.width / srcW, box.height / srcH);
  const dw = srcW * scale;
  const dh = srcH * scale;
  return { dx: box.x + (box.width - dw) / 2, dy: box.y + (box.height - dh) / 2, dw, dh };
}

export function spriteClassName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '');
  const slug = base
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return /^[a-z]/.test(slug) ? slug : `s-${slug || 'img'}`;
}

export function buildSpriteCss(names: readonly string[], cells: readonly Rect[], sheetFile: string, sheetW: number, sheetH: number): string {
  const used = new Map<string, number>();
  const lines = [`.sprite {\n  background-image: url('${sheetFile}');\n  background-repeat: no-repeat;\n  display: inline-block;\n}`];
  names.forEach((n, i) => {
    let cls = spriteClassName(n);
    const count = used.get(cls) ?? 0;
    used.set(cls, count + 1);
    if (count) cls = `${cls}-${count + 1}`;
    const c = cells[i];
    lines.push(`.sprite-${cls} { width: ${c.width}px; height: ${c.height}px; background-position: -${c.x}px -${c.y}px; }`);
  });
  lines.push(`/* Folha: ${sheetW}×${sheetH}px */`);
  return lines.join('\n');
}

export function buildSpriteJson(names: readonly string[], cells: readonly Rect[], sheetW: number, sheetH: number): string {
  const frames: Record<string, { frame: { x: number; y: number; w: number; h: number } }> = {};
  names.forEach((n, i) => {
    let key = n;
    let k = 2;
    while (frames[key]) key = `${n} (${k++})`;
    frames[key] = { frame: { x: cells[i].x, y: cells[i].y, w: cells[i].width, h: cells[i].height } };
  });
  return JSON.stringify({ frames, meta: { size: { w: sheetW, h: sheetH }, format: 'RGBA8888' } }, null, 2);
}

// ============================================================================
// Comparar imagens
// ============================================================================

export interface DiffResult {
  diff: PixelBuffer;
  changedPixels: number;
  totalPixels: number;
  percent: number;
  bounds: Rect | null;
}

/**
 * Compara duas imagens do mesmo tamanho. Pixels que mudam mais que `threshold`
 * (0–255, maior diferença entre canais) ficam em destaque; o resto fica apagado.
 */
export function diffImages(a: PixelBuffer, b: PixelBuffer, threshold = 16, highlight: [number, number, number] = [255, 0, 80]): DiffResult {
  if (a.width !== b.width || a.height !== b.height) throw new Error('As imagens precisam ter o mesmo tamanho.');
  const out = new Uint8ClampedArray(a.data.length);
  let changed = 0;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -1;
  let maxY = -1;
  for (let i = 0, p = 0; i < a.data.length; i += 4, p++) {
    const d = Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2]), Math.abs(a.data[i + 3] - b.data[i + 3]));
    if (d > threshold) {
      changed++;
      out[i] = highlight[0];
      out[i + 1] = highlight[1];
      out[i + 2] = highlight[2];
      out[i + 3] = 255;
      const x = p % a.width;
      const y = Math.floor(p / a.width);
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    } else {
      const g = (a.data[i] * 0.299 + a.data[i + 1] * 0.587 + a.data[i + 2] * 0.114) * 0.35 + 165;
      out[i] = g;
      out[i + 1] = g;
      out[i + 2] = g;
      out[i + 3] = 255;
    }
  }
  const total = a.width * a.height;
  return {
    diff: { data: out, width: a.width, height: a.height },
    changedPixels: changed,
    totalPixels: total,
    percent: total ? (changed / total) * 100 : 0,
    bounds: maxX >= 0 ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 } : null,
  };
}

// ============================================================================
// Imagem → ASCII
// ============================================================================

export const ASCII_RAMPS = {
  classic: '@%#*+=-:. ',
  detailed: '$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/\\|()1{}[]?-_+~<>i!lI;:,"^`\'. ',
  blocks: '█▓▒░ ',
  simple: '#+-. ',
} as const;

export type AsciiRamp = keyof typeof ASCII_RAMPS;

export interface AsciiCell {
  ch: string;
  r: number;
  g: number;
  b: number;
}

/**
 * Converte uma imagem em linhas de caracteres. `charAspect` compensa o fato de
 * o caractere ser mais alto que largo (≈ 0,5 em fontes monoespaçadas).
 */
export function imageToAscii(img: PixelBuffer, columns: number, ramp: string, invert = false, charAspect = 0.5): AsciiCell[][] {
  const cols = Math.max(4, Math.min(Math.round(columns), 400));
  const cellW = img.width / cols;
  const cellH = cellW / charAspect;
  const rows = Math.max(1, Math.round(img.height / cellH));
  const chars = [...ramp];
  const out: AsciiCell[][] = [];
  for (let ry = 0; ry < rows; ry++) {
    const line: AsciiCell[] = [];
    const y0 = Math.floor(ry * cellH);
    const y1 = Math.min(img.height, Math.max(y0 + 1, Math.floor((ry + 1) * cellH)));
    for (let cx = 0; cx < cols; cx++) {
      const x0 = Math.floor(cx * cellW);
      const x1 = Math.min(img.width, Math.max(x0 + 1, Math.floor((cx + 1) * cellW)));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * img.width + x) * 4;
          const alpha = img.data[i + 3] / 255;
          // Transparente conta como branco.
          r += img.data[i] * alpha + 255 * (1 - alpha);
          g += img.data[i + 1] * alpha + 255 * (1 - alpha);
          b += img.data[i + 2] * alpha + 255 * (1 - alpha);
          a += alpha;
          n++;
        }
      }
      r /= n;
      g /= n;
      b /= n;
      let lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      if (invert) lum = 1 - lum;
      const idx = Math.min(chars.length - 1, Math.floor(lum * chars.length));
      line.push({ ch: chars[idx], r: Math.round(r), g: Math.round(g), b: Math.round(b) });
    }
    out.push(line);
  }
  return out;
}

export function asciiToText(cells: AsciiCell[][]): string {
  return cells.map((l) => l.map((c) => c.ch).join('').replace(/\s+$/, '')).join('\n');
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function asciiToHtml(cells: AsciiCell[][], background = '#000000'): string {
  const body = cells
    .map((l) => l.map((c) => `<span style="color:rgb(${c.r},${c.g},${c.b})">${escapeHtml(c.ch)}</span>`).join(''))
    .join('\n');
  return `<!DOCTYPE html>\n<html><head><meta charset="utf-8"><title>ASCII</title></head>\n<body style="margin:0;background:${background}"><pre style="font:10px/1 monospace;margin:0">${body}</pre></body></html>`;
}

// ============================================================================
// Daltonismo (Machado, Oliveira & Fernandes 2009, severidade 1,0; acromatopsia por luminância)
// ============================================================================

export type VisionType = 'normal' | 'protanopia' | 'deuteranopia' | 'tritanopia' | 'protanomaly' | 'deuteranomaly' | 'tritanomaly' | 'achromatopsia';

export const VISION_TYPES: ReadonlyArray<{ id: VisionType; label: string; note: string }> = [
  { id: 'normal', label: 'Visão típica', note: 'Referência.' },
  { id: 'deuteranomaly', label: 'Deuteranomalia', note: 'Verde fraco; o tipo mais comum (~5% dos homens).' },
  { id: 'protanomaly', label: 'Protanomalia', note: 'Vermelho fraco (~1% dos homens).' },
  { id: 'deuteranopia', label: 'Deuteranopia', note: 'Sem verde (~1% dos homens).' },
  { id: 'protanopia', label: 'Protanopia', note: 'Sem vermelho; vermelhos parecem escuros (~1% dos homens).' },
  { id: 'tritanomaly', label: 'Tritanomalia', note: 'Azul fraco; raro.' },
  { id: 'tritanopia', label: 'Tritanopia', note: 'Sem azul; confunde azul com verde e amarelo com rosa. Raro.' },
  { id: 'achromatopsia', label: 'Acromatopsia', note: 'Sem cores; muito raro.' },
];

type M3 = readonly [number, number, number, number, number, number, number, number, number];

const FULL: Record<'protanopia' | 'deuteranopia' | 'tritanopia', M3> = {
  protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};

/** Matrizes de severidade 0,6 (anomalias moderadas) do mesmo modelo. */
const ANOMALY: Record<'protanomaly' | 'deuteranomaly' | 'tritanomaly', M3> = {
  protanomaly: [0.385450, 0.769005, -0.154455, 0.100526, 0.829802, 0.069673, -0.007442, -0.022190, 1.029632],
  deuteranomaly: [0.547494, 0.607765, -0.155259, 0.181692, 0.781742, 0.036566, -0.010410, 0.027275, 0.983136],
  tritanomaly: [1.193214, -0.109812, -0.083402, -0.058496, 0.979410, 0.079086, -0.002346, 0.403492, 0.598854],
};

const toLinear = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (v: number) => {
  const c = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
  return Math.max(0, Math.min(255, Math.round(c * 255)));
};

const LUT = Array.from({ length: 256 }, (_, i) => toLinear(i));

export function simulateVision(src: PixelBuffer, type: VisionType): PixelBuffer {
  const out = new Uint8ClampedArray(src.data);
  if (type === 'normal') return { data: out, width: src.width, height: src.height };
  const m = type === 'achromatopsia' ? null : (FULL as Record<string, M3>)[type] ?? (ANOMALY as Record<string, M3>)[type];
  for (let i = 0; i < out.length; i += 4) {
    const r = LUT[src.data[i]];
    const g = LUT[src.data[i + 1]];
    const b = LUT[src.data[i + 2]];
    if (!m) {
      const y = fromLinear(0.2126 * r + 0.7152 * g + 0.0722 * b);
      out[i] = y;
      out[i + 1] = y;
      out[i + 2] = y;
    } else {
      out[i] = fromLinear(m[0] * r + m[1] * g + m[2] * b);
      out[i + 1] = fromLinear(m[3] * r + m[4] * g + m[5] * b);
      out[i + 2] = fromLinear(m[6] * r + m[7] * g + m[8] * b);
    }
  }
  return { data: out, width: src.width, height: src.height };
}

// ============================================================================
// Remover fundo por cor (branco, assinatura, chroma key)
// ============================================================================

export function colorDistance(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  // Distância "redmean": barata e mais próxima da percepção que a euclidiana pura.
  const rm = (r1 + r2) / 2;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db) / 3;
}

export interface KeyOptions {
  color: [number, number, number];
  /** Até esta distância o pixel some (0–255). */
  tolerance: number;
  /** Faixa extra com transparência gradual, para bordas suaves. */
  softness: number;
  /** Reduz o vazamento da cor-chave nas bordas (chroma key). */
  despill: boolean;
}

export function keyOutColor(src: PixelBuffer, o: KeyOptions): PixelBuffer {
  const out = new Uint8ClampedArray(src.data);
  const [kr, kg, kb] = o.color;
  const dominant = kg >= kr && kg >= kb ? 1 : kb >= kr ? 2 : 0;
  for (let i = 0; i < out.length; i += 4) {
    const d = colorDistance(out[i], out[i + 1], out[i + 2], kr, kg, kb);
    let alpha = 1;
    if (d <= o.tolerance) alpha = 0;
    else if (o.softness > 0 && d < o.tolerance + o.softness) alpha = (d - o.tolerance) / o.softness;
    out[i + 3] = Math.round(out[i + 3] * alpha);
    if (o.despill && alpha > 0) {
      const ch = i + dominant;
      const others = [out[i], out[i + 1], out[i + 2]].filter((_, k) => k !== dominant);
      const limit = Math.max(others[0], others[1]);
      if (out[ch] > limit) out[ch] = limit;
    }
  }
  return { data: out, width: src.width, height: src.height };
}

export interface InkOptions {
  /** Luminância (0–255) acima da qual o pixel vira transparente. */
  threshold: number;
  /** Faixa de transição abaixo do limiar. */
  softness: number;
  /** Recolore o traço (assinatura em azul ou preto puro); null mantém a cor original. */
  inkColor: [number, number, number] | null;
}

/** Fundo claro some e a "tinta" fica com alfa proporcional ao quão escura é. */
export function extractInk(src: PixelBuffer, o: InkOptions): PixelBuffer {
  const out = new Uint8ClampedArray(src.data);
  const lo = Math.max(0, o.threshold - o.softness);
  for (let i = 0; i < out.length; i += 4) {
    const lum = 0.299 * out[i] + 0.587 * out[i + 1] + 0.114 * out[i + 2];
    let alpha: number;
    if (lum >= o.threshold) alpha = 0;
    else if (lum <= lo || o.softness <= 0) alpha = 1;
    else alpha = (o.threshold - lum) / (o.threshold - lo);
    out[i + 3] = Math.round(out[i + 3] * alpha);
    if (o.inkColor && alpha > 0) {
      out[i] = o.inkColor[0];
      out[i + 1] = o.inkColor[1];
      out[i + 2] = o.inkColor[2];
    }
  }
  return { data: out, width: src.width, height: src.height };
}

/** Retângulo que contém todos os pixels com alfa acima de `minAlpha`, com margem. */
export function opaqueBounds(img: PixelBuffer, minAlpha = 8, margin = 0): Rect | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if (img.data[(y * img.width + x) * 4 + 3] > minAlpha) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  const x = Math.max(0, minX - margin);
  const y = Math.max(0, minY - margin);
  return { x, y, width: Math.min(img.width, maxX + margin + 1) - x, height: Math.min(img.height, maxY + margin + 1) - y };
}

// ============================================================================
// Marca d'água
// ============================================================================

export type Anchor = 'tl' | 'tc' | 'tr' | 'ml' | 'mc' | 'mr' | 'bl' | 'bc' | 'br';

export function anchorPosition(anchor: Anchor, canvasW: number, canvasH: number, itemW: number, itemH: number, margin: number): { x: number; y: number } {
  const col = anchor[1] === 'l' ? 0 : anchor[1] === 'c' ? 1 : 2;
  const row = anchor[0] === 't' ? 0 : anchor[0] === 'm' ? 1 : 2;
  const x = col === 0 ? margin : col === 1 ? (canvasW - itemW) / 2 : canvasW - itemW - margin;
  const y = row === 0 ? margin : row === 1 ? (canvasH - itemH) / 2 : canvasH - itemH - margin;
  return { x, y };
}

/** Centros dos ladrilhos para cobrir a imagem inteira mesmo com rotação. */
export function tilePositions(canvasW: number, canvasH: number, stepX: number, stepY: number): Array<{ x: number; y: number }> {
  if (stepX <= 0 || stepY <= 0) return [];
  const diag = Math.hypot(canvasW, canvasH);
  const out: Array<{ x: number; y: number }> = [];
  let row = 0;
  for (let y = -diag / 2; y <= diag / 2 + stepY; y += stepY, row++) {
    const shift = row % 2 ? stepX / 2 : 0;
    for (let x = -diag / 2; x <= diag / 2 + stepX; x += stepX) out.push({ x: x + shift, y });
  }
  return out;
}

// ============================================================================
// Imagem de placeholder
// ============================================================================

export interface PlaceholderOptions {
  width: number;
  height: number;
  background: string;
  foreground: string;
  text: string;
  fontSize: number;
}

export function placeholderLabel(o: Pick<PlaceholderOptions, 'width' | 'height' | 'text'>): string {
  return o.text.trim() ? o.text.replace(/\{w\}/g, String(o.width)).replace(/\{h\}/g, String(o.height)) : `${o.width} × ${o.height}`;
}

export function autoFontSize(width: number, height: number, label: string): number {
  return Math.max(8, Math.round(Math.min(height * 0.25, (width * 0.9) / Math.max(1, label.length * 0.6))));
}

export function buildPlaceholderSvg(o: PlaceholderOptions): string {
  const label = placeholderLabel(o);
  const size = o.fontSize > 0 ? o.fontSize : autoFontSize(o.width, o.height, label);
  const esc = label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${o.width}" height="${o.height}" viewBox="0 0 ${o.width} ${o.height}"><rect width="100%" height="100%" fill="${o.background}"/><text x="50%" y="50%" fill="${o.foreground}" font-family="system-ui, sans-serif" font-size="${size}" font-weight="600" text-anchor="middle" dominant-baseline="central">${esc}</text></svg>`;
}

export function parseSizeList(input: string): Array<{ width: number; height: number }> {
  const out: Array<{ width: number; height: number }> = [];
  for (const m of input.matchAll(/(\d{1,5})\s*[x×*]\s*(\d{1,5})/gi)) {
    const w = Number(m[1]);
    const h = Number(m[2]);
    if (w >= 1 && h >= 1 && w <= 8192 && h <= 8192) out.push({ width: w, height: h });
  }
  return out;
}

// ============================================================================
// Ícones de app
// ============================================================================

export interface IconTarget {
  file: string;
  size: number;
  group: 'favicon' | 'ios' | 'android' | 'pwa' | 'windows';
}

export const APP_ICON_TARGETS: readonly IconTarget[] = [
  { file: 'favicon-16.png', size: 16, group: 'favicon' },
  { file: 'favicon-32.png', size: 32, group: 'favicon' },
  { file: 'favicon-48.png', size: 48, group: 'favicon' },
  { file: 'apple-touch-icon.png', size: 180, group: 'ios' },
  { file: 'ios/AppIcon-1024.png', size: 1024, group: 'ios' },
  { file: 'ios/AppIcon-60@2x.png', size: 120, group: 'ios' },
  { file: 'ios/AppIcon-60@3x.png', size: 180, group: 'ios' },
  { file: 'ios/AppIcon-76@2x.png', size: 152, group: 'ios' },
  { file: 'ios/AppIcon-83.5@2x.png', size: 167, group: 'ios' },
  { file: 'android/mipmap-mdpi/ic_launcher.png', size: 48, group: 'android' },
  { file: 'android/mipmap-hdpi/ic_launcher.png', size: 72, group: 'android' },
  { file: 'android/mipmap-xhdpi/ic_launcher.png', size: 96, group: 'android' },
  { file: 'android/mipmap-xxhdpi/ic_launcher.png', size: 144, group: 'android' },
  { file: 'android/mipmap-xxxhdpi/ic_launcher.png', size: 192, group: 'android' },
  { file: 'android/play-store-512.png', size: 512, group: 'android' },
  { file: 'icon-192.png', size: 192, group: 'pwa' },
  { file: 'icon-512.png', size: 512, group: 'pwa' },
  { file: 'icon-maskable-512.png', size: 512, group: 'pwa' },
  { file: 'mstile-150.png', size: 150, group: 'windows' },
];

export function buildIosContentsJson(): string {
  const images = [
    { size: '60x60', idiom: 'iphone', scale: '2x', filename: 'AppIcon-60@2x.png' },
    { size: '60x60', idiom: 'iphone', scale: '3x', filename: 'AppIcon-60@3x.png' },
    { size: '76x76', idiom: 'ipad', scale: '2x', filename: 'AppIcon-76@2x.png' },
    { size: '83.5x83.5', idiom: 'ipad', scale: '2x', filename: 'AppIcon-83.5@2x.png' },
    { size: '1024x1024', idiom: 'ios-marketing', scale: '1x', filename: 'AppIcon-1024.png' },
  ];
  return JSON.stringify({ images, info: { version: 1, author: 'local-toolkit' } }, null, 2);
}

/** Texto curto para ícone: até 2 letras de iniciais ou o primeiro emoji/grafema. */
export function iconText(input: string, maxChars = 2): string {
  const t = input.trim();
  if (!t) return '';
  const graphemes = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? [...new Intl.Segmenter('pt-BR', { granularity: 'grapheme' }).segment(t)].map((s) => s.segment) : [...t];
  return graphemes.slice(0, maxChars).join('');
}
