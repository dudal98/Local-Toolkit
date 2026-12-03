/**
 * Remover fundo com IA (modelo MODNet, licença Apache-2.0, ~26 MB), rodando no navegador.
 * O modelo devolve uma máscara (0 = fundo, 255 = pessoa); o resto é ajuste e composição.
 */
import { loadTransformers, pickDevice, progressTracker, type DownloadProgress } from './local-ai';

export const BG_MODEL = 'Xenova/modnet';

export interface MaskAdjust {
  /** -50 a 50: positivo recorta mais (tira mais fundo), negativo guarda mais borda. */
  shift: number;
  /** 0 a 100: quanto mais alto, mais dura (menos transparência parcial) a borda. */
  hardness: number;
}

/** Ajusta níveis da máscara: desloca o ponto de corte e endurece a transição. */
export function adjustMask(mask: Uint8ClampedArray, o: MaskAdjust): Uint8ClampedArray {
  const center = 128 + o.shift * 2.2;
  const gain = 1 + (o.hardness / 100) * 6;
  const lut = new Uint8ClampedArray(256);
  for (let v = 0; v < 256; v++) lut[v] = Math.round((v - center) * gain + 128);
  const out = new Uint8ClampedArray(mask.length);
  for (let i = 0; i < mask.length; i++) out[i] = lut[mask[i]];
  return out;
}

/** Caixa que contém tudo que não é fundo (alfa acima do limite), com margem. */
export function maskBounds(mask: Uint8ClampedArray, width: number, height: number, margin = 0, limit = 16) {
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x] > limit) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  x0 = Math.max(0, x0 - margin);
  y0 = Math.max(0, y0 - margin);
  x1 = Math.min(width - 1, x1 + margin);
  y1 = Math.min(height - 1, y1 + margin);
  return { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

/** Aplica a máscara como canal alfa (cópia nova). */
export function applyMask(rgba: Uint8ClampedArray, mask: Uint8ClampedArray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(rgba);
  for (let i = 0; i < mask.length; i++) out[i * 4 + 3] = Math.round((rgba[i * 4 + 3] * mask[i]) / 255);
  return out;
}

type Segmenter = (image: unknown) => Promise<{ data: Uint8ClampedArray | Uint8Array; width: number; height: number; channels: number }>;
let segmenter: Promise<Segmenter> | null = null;

async function createSegmenter(onProgress?: (p: DownloadProgress) => void): Promise<Segmenter> {
  const t = await loadTransformers();
  const progress_callback = onProgress ? progressTracker(onProgress) : undefined;
  const make = (device: 'webgpu' | 'wasm') =>
    t.pipeline('background-removal', BG_MODEL, { dtype: 'fp32', device, progress_callback } as never) as unknown as Promise<Segmenter>;
  const device = await pickDevice();
  try {
    return await make(device);
  } catch (e) {
    if (device === 'wasm') throw e;
    return make('wasm');
  }
}

/** Calcula a máscara (um byte por pixel) para a imagem do canvas. */
export async function segmentForeground(canvas: HTMLCanvasElement, onProgress?: (p: DownloadProgress) => void): Promise<Uint8ClampedArray> {
  segmenter ??= createSegmenter(onProgress).catch((e) => {
    segmenter = null;
    throw e;
  });
  const run = await segmenter;
  const t = await loadTransformers();
  const out = await run(t.RawImage.fromCanvas(canvas));
  if (out.width !== canvas.width || out.height !== canvas.height) throw new Error('A máscara voltou com tamanho diferente da imagem.');
  const mask = new Uint8ClampedArray(out.width * out.height);
  for (let i = 0; i < mask.length; i++) mask[i] = out.data[i * out.channels + out.channels - 1];
  return mask;
}
