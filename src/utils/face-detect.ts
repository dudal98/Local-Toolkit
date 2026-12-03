/**
 * Detecção de rostos com o UltraFace (RFB-640, licença MIT, 1,6 MB) rodando no navegador.
 * O modelo enxerga a imagem em 640×480; para achar rostos pequenos em fotos grandes,
 * a foto também é analisada em pedaços (com sobreposição) e os resultados são unidos.
 */
import { loadOrt, modelUrl } from './local-ai';

export const FACE_MODEL = 'ultraface/version-RFB-640.onnx';
const IN_W = 640;
const IN_H = 480;

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  score: number;
}

export interface Region {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function iou(a: Box, b: Box): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.width * a.height + b.width * b.height - inter;
  return union > 0 ? inter / union : 0;
}

/** Supressão de não-máximos: entre caixas muito sobrepostas, fica a de maior confiança. */
export function nms(boxes: readonly Box[], threshold = 0.3): Box[] {
  const sorted = [...boxes].sort((a, b) => b.score - a.score);
  const keep: Box[] = [];
  for (const b of sorted) if (keep.every((k) => iou(k, b) < threshold)) keep.push(b);
  return keep;
}

/** Converte a saída do modelo (pontuações e caixas normalizadas) em caixas na imagem inteira. */
export function decodeFaces(scores: ArrayLike<number>, boxes: ArrayLike<number>, region: Region, threshold: number): Box[] {
  const out: Box[] = [];
  const n = scores.length / 2;
  for (let i = 0; i < n; i++) {
    const score = scores[i * 2 + 1];
    if (score < threshold) continue;
    const x1 = Math.max(0, boxes[i * 4]);
    const y1 = Math.max(0, boxes[i * 4 + 1]);
    const x2 = Math.min(1, boxes[i * 4 + 2]);
    const y2 = Math.min(1, boxes[i * 4 + 3]);
    if (x2 <= x1 || y2 <= y1) continue;
    out.push({ x: region.x + x1 * region.width, y: region.y + y1 * region.height, width: (x2 - x1) * region.width, height: (y2 - y1) * region.height, score });
  }
  return out;
}

/** Imagem inteira + pedaços 4:3 sobrepostos quando a foto é bem maior que 640×480. */
export function planRegions(width: number, height: number): Region[] {
  const regions: Region[] = [{ x: 0, y: 0, width, height }];
  const cols = Math.min(4, Math.max(1, Math.round(width / 900)));
  const rows = Math.min(4, Math.max(1, Math.round(height / 700)));
  if (cols * rows === 1) return regions;
  const tw = width / cols;
  const th = height / rows;
  const padX = tw * 0.25;
  const padY = th * 0.25;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = Math.max(0, c * tw - padX);
      const y = Math.max(0, r * th - padY);
      regions.push({ x, y, width: Math.min(width, (c + 1) * tw + padX) - x, height: Math.min(height, (r + 1) * th + padY) - y });
    }
  }
  return regions;
}

/** Aumenta a caixa (rostos detectados costumam cortar testa e queixo). */
export function growBox(b: Region, factor: number, maxW: number, maxH: number): Region {
  const dw = (b.width * factor) / 2;
  const dh = (b.height * factor) / 2;
  const x = Math.max(0, b.x - dw);
  const y = Math.max(0, b.y - dh);
  return { x, y, width: Math.min(maxW, b.x + b.width + dw) - x, height: Math.min(maxH, b.y + b.height + dh) - y };
}

/** Pixels de uma região redimensionados para 640×480 em tensor NCHW normalizado ((v−127)/128). */
function toTensorData(source: HTMLCanvasElement, r: Region): Float32Array {
  const c = document.createElement('canvas');
  c.width = IN_W;
  c.height = IN_H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas indisponível.');
  ctx.drawImage(source, r.x, r.y, r.width, r.height, 0, 0, IN_W, IN_H);
  const px = ctx.getImageData(0, 0, IN_W, IN_H).data;
  const plane = IN_W * IN_H;
  const data = new Float32Array(plane * 3);
  for (let i = 0; i < plane; i++) {
    data[i] = (px[i * 4] - 127) / 128;
    data[plane + i] = (px[i * 4 + 1] - 127) / 128;
    data[plane * 2 + i] = (px[i * 4 + 2] - 127) / 128;
  }
  return data;
}

type Session = Awaited<ReturnType<Awaited<ReturnType<typeof loadOrt>>['InferenceSession']['create']>>;
let session: Promise<Session> | null = null;

export async function detectFaces(canvas: HTMLCanvasElement, threshold = 0.7, onStep?: (done: number, total: number) => void): Promise<Box[]> {
  const ort = await loadOrt();
  session ??= ort.InferenceSession.create(modelUrl(FACE_MODEL), { executionProviders: ['wasm'] }).catch((e) => {
    session = null;
    throw e;
  });
  const s = await session;
  const regions = planRegions(canvas.width, canvas.height);
  const found: Box[] = [];
  for (let i = 0; i < regions.length; i++) {
    const r = regions[i];
    const input = new ort.Tensor('float32', toTensorData(canvas, r), [1, 3, IN_H, IN_W]);
    const out = await s.run({ [s.inputNames[0]]: input });
    const [scoresName, boxesName] = s.outputNames;
    found.push(...decodeFaces(out[scoresName].data as Float32Array, out[boxesName].data as Float32Array, r, threshold));
    onStep?.(i + 1, regions.length);
  }
  return nms(found, 0.3);
}
