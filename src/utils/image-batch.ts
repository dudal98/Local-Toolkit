/**
 * Lógica pura de girar, espelhar e recortar várias imagens com as mesmas regras.
 * A ordem aplicada é sempre: girar → espelhar → recortar (o recorte usa a imagem já girada).
 */
import type { Rect } from './image-edit';
import type { Anchor } from './image-tools';

export type RotateWhen = 'all' | 'portrait' | 'landscape';

export interface RotateSpec {
  /** Graus no sentido horário (qualquer valor; múltiplos de 90 não perdem qualidade). */
  angle: number;
  /** Quais imagens giram: todas, só as em retrato ou só as em paisagem. */
  when: RotateWhen;
  /** Em ângulos livres: aumentar a tela para caber tudo (true) ou manter o tamanho original. */
  expand: boolean;
}

export type CropSpec =
  | { mode: 'none' }
  | { mode: 'aspect'; ratioW: number; ratioH: number; anchor: Anchor }
  | { mode: 'margins'; top: number; right: number; bottom: number; left: number; unit: 'px' | '%' }
  | { mode: 'size'; width: number; height: number; anchor: Anchor; unit: 'px' | '%' };

/** Ângulo normalizado em [0, 360). */
export function normalizeAngle(deg: number): number {
  const a = deg % 360;
  return a < 0 ? a + 360 : a;
}

export function shouldRotate(width: number, height: number, when: RotateWhen): boolean {
  if (when === 'portrait') return height > width;
  if (when === 'landscape') return width > height;
  return true;
}

/** Ângulo efetivo para uma imagem, considerando a condição de retrato/paisagem. */
export function effectiveAngle(width: number, height: number, spec: RotateSpec): number {
  return shouldRotate(width, height, spec.when) ? normalizeAngle(spec.angle) : 0;
}

/** Tamanho da tela depois de girar. Ângulos retos trocam os lados; os livres usam a caixa envolvente. */
export function rotatedCanvasSize(width: number, height: number, angle: number, expand = true): { width: number; height: number } {
  const a = normalizeAngle(angle);
  if (a === 0 || a === 180) return { width, height };
  if (a === 90 || a === 270) return { width: height, height: width };
  if (!expand) return { width, height };
  const r = (a * Math.PI) / 180;
  const cos = Math.abs(Math.cos(r));
  const sin = Math.abs(Math.sin(r));
  return { width: Math.round(width * cos + height * sin), height: Math.round(width * sin + height * cos) };
}

/** Posição de uma caixa w×h dentro de W×H conforme a âncora (9 posições). */
export function anchoredRect(W: number, H: number, w: number, h: number, anchor: Anchor): Rect {
  const width = Math.max(1, Math.min(Math.round(w), W));
  const height = Math.max(1, Math.min(Math.round(h), H));
  const col = anchor[1];
  const row = anchor[0];
  const x = col === 'l' ? 0 : col === 'r' ? W - width : Math.floor((W - width) / 2);
  const y = row === 't' ? 0 : row === 'b' ? H - height : Math.floor((H - height) / 2);
  return { x, y, width, height };
}

/** Área de recorte para uma imagem W×H. Sempre devolve um retângulo válido dentro da imagem. */
export function batchCropRect(W: number, H: number, spec: CropSpec): Rect {
  if (spec.mode === 'none') return { x: 0, y: 0, width: W, height: H };
  if (spec.mode === 'aspect') {
    if (spec.ratioW <= 0 || spec.ratioH <= 0) return { x: 0, y: 0, width: W, height: H };
    const ratio = spec.ratioW / spec.ratioH;
    let w = W;
    let h = Math.round(W / ratio);
    if (h > H) {
      h = H;
      w = Math.round(H * ratio);
    }
    return anchoredRect(W, H, w, h, spec.anchor);
  }
  if (spec.mode === 'margins') {
    const px = (v: number, total: number) => Math.max(0, spec.unit === '%' ? (total * v) / 100 : v);
    let left = Math.round(px(spec.left, W));
    let right = Math.round(px(spec.right, W));
    let top = Math.round(px(spec.top, H));
    let bottom = Math.round(px(spec.bottom, H));
    // Margens maiores que a imagem: encolhe proporcionalmente até sobrar 1 px.
    if (left + right >= W) {
      const k = (W - 1) / (left + right);
      left = Math.floor(left * k);
      right = Math.floor(right * k);
    }
    if (top + bottom >= H) {
      const k = (H - 1) / (top + bottom);
      top = Math.floor(top * k);
      bottom = Math.floor(bottom * k);
    }
    return { x: left, y: top, width: W - left - right, height: H - top - bottom };
  }
  const w = spec.unit === '%' ? (W * spec.width) / 100 : spec.width;
  const h = spec.unit === '%' ? (H * spec.height) / 100 : spec.height;
  return anchoredRect(W, H, w, h, spec.anchor);
}

/** Nome do arquivo de saída: base + sufixo + extensão, evitando repetir nomes no ZIP. */
export function uniqueName(base: string, ext: string, used: Set<string>): string {
  let name = `${base}.${ext}`;
  let n = 2;
  while (used.has(name.toLowerCase())) name = `${base} (${n++}).${ext}`;
  used.add(name.toLowerCase());
  return name;
}

/** Descrição curta do que será feito, para o botão e o resumo. */
export function describeOps(rotate: RotateSpec, flipH: boolean, flipV: boolean, crop: CropSpec): string {
  const parts: string[] = [];
  const a = normalizeAngle(rotate.angle);
  if (a !== 0) parts.push(`girar ${a}°${rotate.when === 'portrait' ? ' (só retrato)' : rotate.when === 'landscape' ? ' (só paisagem)' : ''}`);
  if (flipH) parts.push('espelhar na horizontal');
  if (flipV) parts.push('espelhar na vertical');
  if (crop.mode === 'aspect') parts.push(`recortar em ${crop.ratioW}:${crop.ratioH}`);
  else if (crop.mode === 'margins') parts.push('cortar as margens');
  else if (crop.mode === 'size') parts.push(`recortar ${crop.width}×${crop.height}${crop.unit}`);
  return parts.length ? parts.join(', ') : 'nenhuma alteração';
}
