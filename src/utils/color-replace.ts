/** Troca uma cor da imagem por outra, com tolerância, borda suave e opção de manter sombras. */

export type Rgb = [number, number, number];

export interface ColorReplaceOptions {
  from: Rgb;
  to: Rgb;
  tolerance: number; // 0..100 (% da distância máxima entre cores)
  softness: number; // 0..100 (% extra com transição gradual)
  keepShading: boolean; // desloca a cor (mantém luz e sombra) em vez de pintar chapado
}

const MAX_DIST = Math.sqrt(3 * 255 * 255);

/** Distância entre cores de 0 (iguais) a 100 (preto × branco). */
export function colorDistance(a: Rgb, b: Rgb): number {
  return (Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / MAX_DIST) * 100;
}

/** Quanto do efeito aplicar a um pixel: 1 dentro da tolerância, 0 fora da borda suave. */
export function replaceWeight(distance: number, tolerance: number, softness: number): number {
  if (distance <= tolerance) return 1;
  if (softness <= 0 || distance >= tolerance + softness) return 0;
  return 1 - (distance - tolerance) / softness;
}

export function luminance([r, g, b]: Rgb): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/**
 * Nova cor com a mesma luz/sombra do pixel original: mais escuro que a cor de
 * referência escurece a nova cor; mais claro puxa para o branco.
 */
export function shadeLike(to: Rgb, pixelLum: number, fromLum: number): Rgb {
  if (pixelLum <= fromLum && fromLum > 0) {
    const k = pixelLum / fromLum;
    return [to[0] * k, to[1] * k, to[2] * k];
  }
  const k = fromLum >= 255 ? 0 : Math.min(1, (pixelLum - fromLum) / (255 - fromLum));
  return [to[0] + (255 - to[0]) * k, to[1] + (255 - to[1]) * k, to[2] + (255 - to[2]) * k];
}

/** Devolve uma cópia dos pixels com a cor trocada e quantos pixels mudaram. */
export function replaceColor(data: ImageData | { data: Uint8ClampedArray; width: number; height: number }, o: ColorReplaceOptions): { data: Uint8ClampedArray; changed: number } {
  const src = data.data;
  const out = new Uint8ClampedArray(src);
  let changed = 0;
  const fromLum = luminance(o.from);
  for (let i = 0; i < src.length; i += 4) {
    if (src[i + 3] === 0) continue;
    const px: Rgb = [src[i], src[i + 1], src[i + 2]];
    const w = replaceWeight(colorDistance(px, o.from), o.tolerance, o.softness);
    if (w <= 0) continue;
    const target = o.keepShading ? shadeLike(o.to, luminance(px), fromLum) : o.to;
    for (let c = 0; c < 3; c++) out[i + c] = Math.round(px[c] + (target[c] - px[c]) * w);
    changed++;
  }
  return { data: out, changed };
}

/** Cores mais frequentes (agrupadas), para sugerir o que trocar. */
export function dominantColors(data: Uint8ClampedArray, count = 8): Rgb[] {
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  const step = Math.max(4, Math.floor(data.length / 4 / 40000) * 4);
  for (let i = 0; i < data.length; i += step) {
    if (data[i + 3] < 128) continue;
    const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
    const b = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    b.n++;
    b.r += data[i];
    b.g += data[i + 1];
    b.b += data[i + 2];
    buckets.set(key, b);
  }
  return [...buckets.values()]
    .sort((a, b) => b.n - a.n)
    .slice(0, count)
    .map((b) => [Math.round(b.r / b.n), Math.round(b.g / b.n), Math.round(b.b / b.n)] as Rgb);
}
