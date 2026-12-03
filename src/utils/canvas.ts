/**
 * Helpers de Canvas para o navegador (usados apenas dentro de handlers/efeitos,
 * nunca durante a renderização, para manter os componentes seguros em SSR).
 */
import { decodeImageSource, MAX_CANVAS_DIMENSION, type ImageOutputMime } from './image';
import type { Rect } from './image-edit';

export interface LoadedImage {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  name: string;
}

export function createCanvas(width: number, height: number): HTMLCanvasElement {
  const w = Math.round(width);
  const h = Math.round(height);
  if (w < 1 || h < 1 || w > MAX_CANVAS_DIMENSION || h > MAX_CANVAS_DIMENSION) {
    throw new Error(`Dimensões inválidas (máximo ${MAX_CANVAS_DIMENSION} px por lado).`);
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

export function get2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Não foi possível inicializar o Canvas 2D.');
  return ctx;
}

/** Decodifica um arquivo de imagem (respeitando EXIF) para um canvas próprio. */
export async function loadImageToCanvas(file: File): Promise<LoadedImage> {
  const decoded = await decodeImageSource(file);
  try {
    const canvas = createCanvas(decoded.width, decoded.height);
    get2d(canvas).drawImage(decoded.source, 0, 0);
    return { canvas, width: decoded.width, height: decoded.height, name: file.name };
  } finally {
    decoded.release();
  }
}

export function canvasToBlob(canvas: HTMLCanvasElement, mime: ImageOutputMime = 'image/png', quality = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Falha ao gerar a imagem.'))),
      mime,
      mime === 'image/png' ? undefined : quality,
    );
  });
}

export async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await canvasToBlob(canvas, 'image/png');
  return new Uint8Array(await blob.arrayBuffer());
}

/** Copia uma região do canvas de origem (opcionalmente redimensionada) para um novo canvas. */
export function cropCanvas(source: HTMLCanvasElement, rect: Rect, outW = rect.width, outH = rect.height): HTMLCanvasElement {
  const out = createCanvas(outW, outH);
  const ctx = get2d(out);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, rect.x, rect.y, rect.width, rect.height, 0, 0, out.width, out.height);
  return out;
}

/** Redimensiona para um quadrado size×size cobrindo a área (corte centralizado). */
export function squareCanvas(source: HTMLCanvasElement, size: number, background?: string): HTMLCanvasElement {
  const out = createCanvas(size, size);
  const ctx = get2d(out);
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, size, size);
  }
  const scale = Math.max(size / source.width, size / source.height);
  const w = source.width * scale;
  const h = source.height * scale;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, (size - w) / 2, (size - h) / 2, w, h);
  return out;
}

export function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** Converte coordenadas do ponteiro (em CSS px) para pixels reais do canvas. */
export function pointerToCanvas(
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number,
): { x: number; y: number } {
  const box = canvas.getBoundingClientRect();
  return {
    x: Math.round(((clientX - box.left) / box.width) * canvas.width),
    y: Math.round(((clientY - box.top) / box.height) * canvas.height),
  };
}

/** Cria um canvas com os pixels de um buffer RGBA (aceita qualquer Uint8ClampedArray). */
export function pixelsToCanvas(data: Uint8ClampedArray, width: number, height: number): HTMLCanvasElement {
  const canvas = createCanvas(width, height);
  const ctx = get2d(canvas);
  const image = ctx.createImageData(width, height);
  image.data.set(data);
  ctx.putImageData(image, 0, 0);
  return canvas;
}
