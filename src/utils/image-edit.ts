/**
 * Lógica pura (sem DOM) das ferramentas de imagem da Fase 2 (M2):
 * recorte, grade, favicon .ico, paleta, redação, filtros, quebra de texto e molduras.
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Estrutura mínima compatível com ImageData, para permitir testes sem DOM. */
export interface PixelBuffer {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

// ============================================================================
// Recorte
// ============================================================================

export interface AspectPreset {
  id: string;
  label: string;
  ratioW: number;
  ratioH: number;
}

export const CROP_ASPECT_PRESETS: readonly AspectPreset[] = [
  { id: 'free', label: 'Livre', ratioW: 0, ratioH: 0 },
  { id: '1:1', label: '1:1', ratioW: 1, ratioH: 1 },
  { id: '4:3', label: '4:3', ratioW: 4, ratioH: 3 },
  { id: '3:2', label: '3:2', ratioW: 3, ratioH: 2 },
  { id: '16:9', label: '16:9', ratioW: 16, ratioH: 9 },
  { id: '9:16', label: '9:16', ratioW: 9, ratioH: 16 },
  { id: '4:5', label: '4:5', ratioW: 4, ratioH: 5 },
  { id: '1.91:1', label: '1.91:1 (OG)', ratioW: 1200, ratioH: 630 },
];

/** Maior retângulo centralizado com a proporção pedida que cabe na imagem. */
export function computeAspectCrop(srcW: number, srcH: number, ratioW: number, ratioH: number): Rect {
  if (srcW <= 0 || srcH <= 0) return { x: 0, y: 0, width: 0, height: 0 };
  if (ratioW <= 0 || ratioH <= 0) return { x: 0, y: 0, width: srcW, height: srcH };
  const ratio = ratioW / ratioH;
  let width = Math.min(srcW, Math.round(srcH * ratio));
  let height = Math.round(width / ratio);
  if (height > srcH) {
    height = srcH;
    width = Math.round(height * ratio);
  }
  return {
    x: Math.floor((srcW - width) / 2),
    y: Math.floor((srcH - height) / 2),
    width,
    height,
  };
}

/** Garante que o retângulo fique dentro da imagem e tenha pelo menos 1×1 px. */
export function clampRect(rect: Rect, srcW: number, srcH: number): Rect {
  const width = Math.max(1, Math.min(Math.round(rect.width), srcW));
  const height = Math.max(1, Math.min(Math.round(rect.height), srcH));
  const x = Math.max(0, Math.min(Math.round(rect.x), srcW - width));
  const y = Math.max(0, Math.min(Math.round(rect.y), srcH - height));
  return { x, y, width, height };
}

/** Interseção do retângulo com a imagem (sem deslocar a área); pode resultar vazio. */
export function intersectRect(rect: Rect, srcW: number, srcH: number): Rect {
  const x0 = Math.max(0, Math.round(rect.x));
  const y0 = Math.max(0, Math.round(rect.y));
  const x1 = Math.min(srcW, Math.round(rect.x + rect.width));
  const y1 = Math.min(srcH, Math.round(rect.y + rect.height));
  return { x: x0, y: y0, width: Math.max(0, x1 - x0), height: Math.max(0, y1 - y0) };
}

/** Converte dois pontos (arraste) em retângulo normalizado. */
export function rectFromPoints(ax: number, ay: number, bx: number, by: number): Rect {
  return {
    x: Math.min(ax, bx),
    y: Math.min(ay, by),
    width: Math.abs(bx - ax),
    height: Math.abs(by - ay),
  };
}

// ============================================================================
// Divisor em grade
// ============================================================================

export interface GridTile extends Rect {
  row: number;
  col: number;
  name: string;
}

/** Divide a imagem em linhas × colunas; a última linha/coluna absorve o resto da divisão. */
export function computeGridTiles(width: number, height: number, rows: number, cols: number): GridTile[] {
  const r = Math.max(1, Math.floor(rows));
  const c = Math.max(1, Math.floor(cols));
  if (width < c || height < r) return [];
  const tileW = Math.floor(width / c);
  const tileH = Math.floor(height / r);
  const tiles: GridTile[] = [];
  for (let row = 0; row < r; row++) {
    for (let col = 0; col < c; col++) {
      const x = col * tileW;
      const y = row * tileH;
      tiles.push({
        row: row + 1,
        col: col + 1,
        x,
        y,
        width: col === c - 1 ? width - x : tileW,
        height: row === r - 1 ? height - y : tileH,
        name: `tile-${row + 1}-${col + 1}.png`,
      });
    }
  }
  return tiles;
}

// ============================================================================
// Favicon (.ico com payload PNG) + manifest
// ============================================================================

export const FAVICON_PNG_SIZES = [16, 32, 48, 180, 192, 512] as const;
export const ICO_EMBEDDED_SIZES = [16, 32, 48] as const;

export interface IcoEntryInput {
  width: number;
  height: number;
  png: Uint8Array;
}

/** Monta um arquivo .ico (ICONDIR + ICONDIRENTRY) com imagens PNG embutidas. */
export function encodeIco(entries: readonly IcoEntryInput[]): Uint8Array {
  if (entries.length === 0) throw new Error('O .ico precisa de ao menos uma imagem.');
  const headerSize = 6 + entries.length * 16;
  const total = headerSize + entries.reduce((sum, e) => sum + e.png.length, 0);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint16(0, 0, true); // reservado
  view.setUint16(2, 1, true); // tipo 1 = ícone
  view.setUint16(4, entries.length, true);
  let offset = headerSize;
  entries.forEach((entry, i) => {
    if (entry.width < 1 || entry.width > 256 || entry.height < 1 || entry.height > 256) {
      throw new Error('Cada imagem do .ico deve ter entre 1 e 256 px.');
    }
    const base = 6 + i * 16;
    out[base] = entry.width === 256 ? 0 : entry.width;
    out[base + 1] = entry.height === 256 ? 0 : entry.height;
    out[base + 2] = 0; // paleta
    out[base + 3] = 0; // reservado
    view.setUint16(base + 4, 1, true); // planos
    view.setUint16(base + 6, 32, true); // bits por pixel
    view.setUint32(base + 8, entry.png.length, true);
    view.setUint32(base + 12, offset, true);
    out.set(entry.png, offset);
    offset += entry.png.length;
  });
  return out;
}

export function buildWebManifest(name: string, themeColor: string): string {
  const safeName = name.trim() || 'Meu App';
  return JSON.stringify(
    {
      name: safeName,
      short_name: safeName.slice(0, 12),
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
      theme_color: themeColor,
      background_color: themeColor,
      display: 'standalone',
    },
    null,
    2,
  );
}

export const FAVICON_HTML_SNIPPET = [
  '<link rel="icon" href="/favicon.ico" sizes="any">',
  '<link rel="icon" type="image/png" sizes="32x32" href="/icon-32.png">',
  '<link rel="apple-touch-icon" href="/icon-180.png">',
  '<link rel="manifest" href="/site.webmanifest">',
].join('\n');

// ============================================================================
// Paleta de cores (median cut)
// ============================================================================

export interface PaletteColor {
  hex: string;
  r: number;
  g: number;
  b: number;
  /** Fração (0–1) dos pixels amostrados representados por esta cor. */
  share: number;
}

export function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}

type Rgb = [number, number, number];

/** Extrai as cores dominantes via median cut, ignorando pixels quase transparentes. */
export function extractPalette(
  buffer: PixelBuffer,
  colorCount = 6,
  maxSamples = 40_000,
): PaletteColor[] {
  const totalPixels = buffer.width * buffer.height;
  if (totalPixels === 0) return [];
  const step = Math.max(1, Math.floor(totalPixels / maxSamples));
  const pixels: Rgb[] = [];
  for (let i = 0; i < totalPixels; i += step) {
    const o = i * 4;
    if (buffer.data[o + 3] < 128) continue;
    pixels.push([buffer.data[o], buffer.data[o + 1], buffer.data[o + 2]]);
  }
  if (pixels.length === 0) return [];

  let boxes: Rgb[][] = [pixels];
  const target = Math.max(1, Math.floor(colorCount));
  while (boxes.length < target) {
    let splitIndex = -1;
    let bestRange = 0;
    let bestChannel = 0;
    boxes.forEach((box, idx) => {
      if (box.length < 2) return;
      for (let ch = 0; ch < 3; ch++) {
        let min = 255;
        let max = 0;
        for (const p of box) {
          if (p[ch] < min) min = p[ch];
          if (p[ch] > max) max = p[ch];
        }
        if (max - min > bestRange) {
          bestRange = max - min;
          splitIndex = idx;
          bestChannel = ch;
        }
      }
    });
    if (splitIndex < 0 || bestRange === 0) break;
    const box = boxes[splitIndex].slice().sort((a, b) => a[bestChannel] - b[bestChannel]);
    const mid = Math.floor(box.length / 2);
    boxes = [...boxes.slice(0, splitIndex), box.slice(0, mid), box.slice(mid), ...boxes.slice(splitIndex + 1)];
  }

  const merged = new Map<string, PaletteColor>();
  for (const box of boxes) {
    const sum = box.reduce<Rgb>((acc, p) => [acc[0] + p[0], acc[1] + p[1], acc[2] + p[2]], [0, 0, 0]);
    const r = Math.round(sum[0] / box.length);
    const g = Math.round(sum[1] / box.length);
    const b = Math.round(sum[2] / box.length);
    const hex = toHex(r, g, b);
    const prev = merged.get(hex);
    const share = box.length / pixels.length;
    merged.set(hex, prev ? { ...prev, share: prev.share + share } : { hex, r, g, b, share });
  }
  return [...merged.values()].sort((a, b) => b.share - a.share);
}

export function paletteToCss(colors: readonly PaletteColor[]): string {
  return `:root {\n${colors.map((c, i) => `  --color-${i + 1}: ${c.hex};`).join('\n')}\n}`;
}

// ============================================================================
// Redação: pixelização e tarja sólida (alteram os pixels de fato)
// ============================================================================

export function pixelateRegion(buffer: PixelBuffer, rect: Rect, blockSize: number): void {
  const r = intersectRect(rect, buffer.width, buffer.height);
  const size = Math.max(2, Math.floor(blockSize));
  for (let by = r.y; by < r.y + r.height; by += size) {
    for (let bx = r.x; bx < r.x + r.width; bx += size) {
      const bw = Math.min(size, r.x + r.width - bx);
      const bh = Math.min(size, r.y + r.height - by);
      const acc = [0, 0, 0, 0];
      for (let y = by; y < by + bh; y++) {
        for (let x = bx; x < bx + bw; x++) {
          const o = (y * buffer.width + x) * 4;
          acc[0] += buffer.data[o];
          acc[1] += buffer.data[o + 1];
          acc[2] += buffer.data[o + 2];
          acc[3] += buffer.data[o + 3];
        }
      }
      const n = bw * bh;
      for (let y = by; y < by + bh; y++) {
        for (let x = bx; x < bx + bw; x++) {
          const o = (y * buffer.width + x) * 4;
          buffer.data[o] = acc[0] / n;
          buffer.data[o + 1] = acc[1] / n;
          buffer.data[o + 2] = acc[2] / n;
          buffer.data[o + 3] = acc[3] / n;
        }
      }
    }
  }
}

export function fillRegion(buffer: PixelBuffer, rect: Rect, rgb: Rgb = [0, 0, 0]): void {
  const r = intersectRect(rect, buffer.width, buffer.height);
  for (let y = r.y; y < r.y + r.height; y++) {
    for (let x = r.x; x < r.x + r.width; x++) {
      const o = (y * buffer.width + x) * 4;
      buffer.data[o] = rgb[0];
      buffer.data[o + 1] = rgb[1];
      buffer.data[o + 2] = rgb[2];
      buffer.data[o + 3] = 255;
    }
  }
}

// ============================================================================
// Editor de fotos: ajustes → filtro CSS/Canvas
// ============================================================================

export interface PhotoAdjustments {
  brightness: number; // %
  contrast: number; // %
  saturation: number; // %
  hue: number; // graus
  blur: number; // px
  grayscale: number; // %
  sepia: number; // %
  invert: number; // %
}

export const DEFAULT_PHOTO_ADJUSTMENTS: PhotoAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hue: 0,
  blur: 0,
  grayscale: 0,
  sepia: 0,
  invert: 0,
};

export const PHOTO_FILTER_PRESETS: ReadonlyArray<{ id: string; label: string; values: Partial<PhotoAdjustments> }> = [
  { id: 'none', label: 'Original', values: {} },
  { id: 'vivid', label: 'Vívido', values: { contrast: 115, saturation: 140 } },
  { id: 'mono', label: 'P&B', values: { grayscale: 100, contrast: 110 } },
  { id: 'vintage', label: 'Vintage', values: { sepia: 55, contrast: 90, brightness: 105 } },
  { id: 'cool', label: 'Frio', values: { hue: 190, saturation: 90 } },
  { id: 'fade', label: 'Desbotado', values: { contrast: 80, brightness: 110, saturation: 70 } },
];

export function buildPhotoFilter(adj: PhotoAdjustments): string {
  const parts = [
    adj.brightness !== 100 && `brightness(${adj.brightness}%)`,
    adj.contrast !== 100 && `contrast(${adj.contrast}%)`,
    adj.saturation !== 100 && `saturate(${adj.saturation}%)`,
    adj.hue !== 0 && `hue-rotate(${adj.hue}deg)`,
    adj.blur > 0 && `blur(${adj.blur}px)`,
    adj.grayscale > 0 && `grayscale(${adj.grayscale}%)`,
    adj.sepia > 0 && `sepia(${adj.sepia}%)`,
    adj.invert > 0 && `invert(${adj.invert}%)`,
  ].filter(Boolean);
  return parts.length ? parts.join(' ') : 'none';
}

/** Dimensões finais após rotação em múltiplos de 90°. */
export function rotatedSize(width: number, height: number, rotation: number): { width: number; height: number } {
  const quarter = ((Math.round(rotation / 90) % 4) + 4) % 4;
  return quarter % 2 === 1 ? { width: height, height: width } : { width, height };
}

// ============================================================================
// Texto em canvas (meme / OG)
// ============================================================================

/** Quebra o texto em linhas que cabem em maxWidth, usando a função de medida fornecida. */
export function wrapTextLines(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (measure(candidate) <= maxWidth || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = word;
      }
    }
    lines.push(current);
  }
  return lines;
}

/** Maior tamanho de fonte (entre min e max) cujo texto quebrado cabe na caixa. */
export function fitFontSize(
  text: string,
  box: { width: number; height: number },
  measureAt: (s: string, fontSize: number) => number,
  min = 16,
  max = 120,
  lineHeight = 1.15,
): { fontSize: number; lines: string[] } {
  for (let size = max; size >= min; size -= 2) {
    const lines = wrapTextLines(text, box.width, (s) => measureAt(s, size));
    const fitsWidth = lines.every((l) => measureAt(l, size) <= box.width);
    if (fitsWidth && lines.length * size * lineHeight <= box.height) return { fontSize: size, lines };
  }
  return { fontSize: min, lines: wrapTextLines(text, box.width, (s) => measureAt(s, min)) };
}

// ============================================================================
// Screenshot Studio: moldura, padding e janela
// ============================================================================

export interface ScreenshotLayoutOptions {
  padding: number;
  windowChrome: boolean;
  chromeHeight?: number;
}

export interface ScreenshotLayout {
  canvasWidth: number;
  canvasHeight: number;
  frame: Rect;
  image: Rect;
}

export function computeScreenshotLayout(
  imgW: number,
  imgH: number,
  { padding, windowChrome, chromeHeight = 36 }: ScreenshotLayoutOptions,
): ScreenshotLayout {
  const pad = Math.max(0, Math.round(padding));
  const bar = windowChrome ? chromeHeight : 0;
  const frame = { x: pad, y: pad, width: imgW, height: imgH + bar };
  return {
    canvasWidth: imgW + pad * 2,
    canvasHeight: imgH + bar + pad * 2,
    frame,
    image: { x: pad, y: pad + bar, width: imgW, height: imgH },
  };
}

// ============================================================================
// Foto de perfil
// ============================================================================

export const PROFILE_PICTURE_SIZES = [
  { id: 'generic', label: 'Genérico 1024', size: 1024 },
  { id: 'instagram', label: 'Instagram 320', size: 320 },
  { id: 'linkedin', label: 'LinkedIn 400', size: 400 },
  { id: 'x', label: 'X 400', size: 400 },
  { id: 'whatsapp', label: 'WhatsApp 640', size: 640 },
  { id: 'discord', label: 'Discord 128', size: 128 },
] as const;

/** Iniciais (até 2 letras) para avatar sem foto. */
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  const first = Array.from(parts[0])[0] ?? '';
  const last = parts.length > 1 ? Array.from(parts[parts.length - 1])[0] ?? '' : '';
  return (first + last).toLocaleUpperCase('pt-BR');
}
