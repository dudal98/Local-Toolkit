/**
 * Ampliar imagem com IA (Swin2SR, licença Apache-2.0) rodando no navegador.
 * A imagem é processada em blocos com sobreposição: cada bloco é ampliado e só o
 * "miolo" dele é colado no resultado, para não aparecerem emendas.
 */
import { loadTransformers, progressTracker, type DownloadProgress } from './local-ai';

export const UPSCALE_MODELS = [
  // gpu: arquivo usado na placa de vídeo; cpu: no processador (o q8 é leve, mas lento na GPU).
  { id: 'Xenova/swin2SR-lightweight-x2-64', label: 'Rápido 2×', scale: 2, gpu: 'fp32', cpu: 'fp32' },
  { id: 'Xenova/swin2SR-realworld-sr-x4-64-bsrgan-psnr', label: 'Fotos 4× (mais detalhe)', scale: 4, gpu: 'fp32', cpu: 'q8' },
] as const;
export type UpscaleModelId = (typeof UPSCALE_MODELS)[number]['id'];

/** Maior lado do resultado: acima disso o navegador pode não conseguir criar o canvas. */
export const MAX_OUTPUT_SIDE = 4096;

export interface Tile {
  /** Área lida da imagem original (com sobreposição). */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Parte útil (sem a sobreposição), em coordenadas da imagem original. */
  coreX: number;
  coreY: number;
  coreWidth: number;
  coreHeight: number;
}

/** Divide a imagem em blocos de `size` com `overlap` pixels de sobra de cada lado. */
export function planTiles(width: number, height: number, size = 192, overlap = 16): Tile[] {
  const tiles: Tile[] = [];
  for (let cy = 0; cy < height; cy += size) {
    for (let cx = 0; cx < width; cx += size) {
      const coreWidth = Math.min(size, width - cx);
      const coreHeight = Math.min(size, height - cy);
      const x = Math.max(0, cx - overlap);
      const y = Math.max(0, cy - overlap);
      const x2 = Math.min(width, cx + coreWidth + overlap);
      const y2 = Math.min(height, cy + coreHeight + overlap);
      tiles.push({ x, y, width: x2 - x, height: y2 - y, coreX: cx, coreY: cy, coreWidth, coreHeight });
    }
  }
  return tiles;
}

/** Fator de redução da entrada para o resultado caber em MAX_OUTPUT_SIDE (1 = não precisa). */
export function inputScaleFor(width: number, height: number, scale: number, maxSide = MAX_OUTPUT_SIDE): number {
  return Math.min(1, maxSide / (Math.max(width, height) * scale));
}

type Upscaler = (image: unknown) => Promise<{ data: Uint8Array | Uint8ClampedArray; width: number; height: number; channels: number }>;
type Device = 'webgpu' | 'wasm';
const loaded = new Map<string, Promise<Upscaler>>();
/** Vira true se a placa de vídeo falhar: daí em diante, tudo no processador. */
let gpuBroken = false;

/** Se a ampliação vai rodar na placa de vídeo (para estimar o tempo). */
export const usesGpu = () => hasGpu();

const hasGpu = () => !gpuBroken && typeof navigator !== 'undefined' && 'gpu' in navigator;

function loadOn(id: UpscaleModelId, device: Device, onProgress?: (p: DownloadProgress) => void): Promise<Upscaler> {
  const key = `${id}|${device}`;
  let p = loaded.get(key);
  if (!p) {
    const model = UPSCALE_MODELS.find((m) => m.id === id)!;
    p = loadTransformers()
      .then(
        (t) =>
          t.pipeline('image-to-image', id, {
            dtype: device === 'webgpu' ? model.gpu : model.cpu,
            device,
            progress_callback: onProgress ? progressTracker(onProgress) : undefined,
          } as never) as unknown as Promise<Upscaler>,
      )
      .catch((e) => {
        loaded.delete(key);
        throw e;
      });
    loaded.set(key, p);
  }
  return p;
}

/** Usa a placa de vídeo (WebGPU, ~20× mais rápida) quando dá; senão, o processador. */
async function loadUpscaler(id: UpscaleModelId, onProgress?: (p: DownloadProgress) => void): Promise<{ run: Upscaler; device: Device }> {
  if (hasGpu()) {
    try {
      return { run: await loadOn(id, 'webgpu', onProgress), device: 'webgpu' };
    } catch {
      gpuBroken = true;
    }
  }
  return { run: await loadOn(id, 'wasm', onProgress), device: 'wasm' };
}

export interface UpscaleOptions {
  model: UpscaleModelId;
  onDownload?: (p: DownloadProgress) => void;
  onTile?: (done: number, total: number) => void;
  signal?: AbortSignal;
}

/** Amplia o canvas inteiro. A transparência (se houver) é ampliada à parte, sem IA. */
export async function upscaleCanvas(source: HTMLCanvasElement, o: UpscaleOptions): Promise<HTMLCanvasElement> {
  const model = UPSCALE_MODELS.find((m) => m.id === o.model)!;
  const s = model.scale;
  let { run, device } = await loadUpscaler(o.model, o.onDownload);
  const t = await loadTransformers();
  const out = document.createElement('canvas');
  out.width = source.width * s;
  out.height = source.height * s;
  const octx = out.getContext('2d');
  if (!octx) throw new Error('Canvas indisponível.');
  const tiles = planTiles(source.width, source.height);
  const piece = document.createElement('canvas');
  const pctx = piece.getContext('2d', { willReadFrequently: true });
  if (!pctx) throw new Error('Canvas indisponível.');
  for (let i = 0; i < tiles.length; i++) {
    if (o.signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
    const tile = tiles[i];
    piece.width = tile.width;
    piece.height = tile.height;
    pctx.drawImage(source, tile.x, tile.y, tile.width, tile.height, 0, 0, tile.width, tile.height);
    const img = t.RawImage.fromCanvas(piece).rgb();
    let res;
    try {
      res = await run(img);
    } catch (e) {
      if (device !== 'webgpu') throw e;
      // A placa de vídeo falhou no meio: continua pelo processador.
      gpuBroken = true;
      ({ run, device } = await loadUpscaler(o.model, o.onDownload));
      res = await run(img);
    }
    // O modelo completa a borda até múltiplo de 8; só a área real interessa.
    const rgba = new Uint8ClampedArray(res.width * res.height * 4);
    for (let p = 0; p < res.width * res.height; p++) {
      rgba[p * 4] = res.data[p * res.channels];
      rgba[p * 4 + 1] = res.data[p * res.channels + 1];
      rgba[p * 4 + 2] = res.data[p * res.channels + 2];
      rgba[p * 4 + 3] = 255;
    }
    const sx = (tile.coreX - tile.x) * s;
    const sy = (tile.coreY - tile.y) * s;
    octx.putImageData(new ImageData(rgba, res.width, res.height), tile.coreX * s - sx, tile.coreY * s - sy, sx, sy, tile.coreWidth * s, tile.coreHeight * s);
    o.onTile?.(i + 1, tiles.length);
    // Devolve a vez ao navegador para a barra de progresso andar.
    await new Promise((r) => setTimeout(r, 0));
  }
  if (hasTransparency(source)) {
    const alpha = document.createElement('canvas');
    alpha.width = out.width;
    alpha.height = out.height;
    const actx = alpha.getContext('2d')!;
    actx.imageSmoothingQuality = 'high';
    actx.drawImage(source, 0, 0, out.width, out.height);
    octx.globalCompositeOperation = 'destination-in';
    octx.drawImage(alpha, 0, 0);
    octx.globalCompositeOperation = 'source-over';
  }
  return out;
}

function hasTransparency(c: HTMLCanvasElement): boolean {
  const d = c.getContext('2d', { willReadFrequently: true })?.getImageData(0, 0, c.width, c.height).data;
  if (!d) return false;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return true;
  return false;
}
