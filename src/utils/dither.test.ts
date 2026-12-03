import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PREPROCESS,
  DITHER_ALGORITHMS,
  bayerMatrix,
  countColors,
  ditherPixels,
  medianCutPalette,
  nearestColor,
  paletteFromHex,
  parsePaletteText,
  preprocess,
  rgbToHex,
  type DitherOptions,
  type Rgb,
} from './dither';
import type { PixelBuffer } from './pixel-filters';

function solid(w: number, h: number, rgba: [number, number, number, number]): PixelBuffer {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set(rgba, i * 4);
  return { data, width: w, height: h };
}

const BW: Rgb[] = [
  [0, 0, 0],
  [255, 255, 255],
];
const opts = (over: Partial<DitherOptions> = {}): DitherOptions => ({ algorithm: 'floyd-steinberg', palette: BW, strength: 1, serpentine: true, threshold: 128, ...over });

/** Fração de pixels brancos. */
const whiteShare = (b: PixelBuffer) => {
  let white = 0;
  for (let i = 0; i < b.data.length; i += 4) if (b.data[i] === 255) white++;
  return white / (b.width * b.height);
};

describe('matriz de Bayer', () => {
  it('gera 2×2, 4×4 e 8×8 com todos os níveis', () => {
    expect(bayerMatrix(2).map((v) => v * 4 - 0.5)).toEqual([0, 2, 3, 1]);
    for (const n of [4, 8]) {
      const m = bayerMatrix(n).map((v) => Math.round(v * n * n - 0.5));
      expect([...m].sort((a, b) => a - b)).toEqual(Array.from({ length: n * n }, (_, i) => i));
    }
  });
});

describe('dithering', () => {
  it('mantém o tom médio de um cinza 50% em todos os algoritmos', () => {
    const gray = solid(32, 32, [128, 128, 128, 255]);
    for (const a of DITHER_ALGORITHMS) {
      if (a.id === 'threshold') continue;
      const out = ditherPixels(gray, opts({ algorithm: a.id }));
      expect(countColors(out)).toBe(2);
      const share = whiteShare(out);
      // Atkinson descarta 1/4 do erro, então fica um pouco mais longe da média.
      expect(share, a.id).toBeGreaterThan(a.id === 'atkinson' ? 0.3 : 0.4);
      expect(share, a.id).toBeLessThan(a.id === 'atkinson' ? 0.7 : 0.6);
    }
  });

  it('respeita a proporção de um cinza claro e não muta a entrada', () => {
    const light = solid(40, 40, [191, 191, 191, 255]);
    const out = ditherPixels(light, opts());
    expect(whiteShare(out)).toBeCloseTo(0.75, 1);
    expect(Array.from(light.data.slice(0, 4))).toEqual([191, 191, 191, 255]);
  });

  it('limiar simples usa o valor escolhido e força zero ruído', () => {
    const g = solid(4, 4, [100, 100, 100, 255]);
    expect(whiteShare(ditherPixels(g, opts({ algorithm: 'threshold', threshold: 90 })))).toBe(1);
    expect(whiteShare(ditherPixels(g, opts({ algorithm: 'threshold', threshold: 110 })))).toBe(0);
    // Intensidade zero no ordenado vira quantização pura.
    expect(whiteShare(ditherPixels(g, opts({ algorithm: 'bayer4', strength: 0 })))).toBe(0);
  });

  it('mantém transparência e usa as cores da paleta', () => {
    const img = solid(4, 4, [200, 30, 30, 255]);
    img.data[3] = 0;
    const pal = paletteFromHex(['#000000', '#ff0000', '#ffffff']);
    const out = ditherPixels(img, opts({ palette: pal, strength: 0 }));
    expect(out.data[3]).toBe(0);
    expect(Array.from(out.data.slice(4, 8))).toEqual([255, 0, 0, 255]);
  });

  it('ruído aleatório é reproduzível pela semente', () => {
    const g = solid(16, 16, [128, 128, 128, 255]);
    const a = ditherPixels(g, opts({ algorithm: 'random', seed: 7 }));
    const b = ditherPixels(g, opts({ algorithm: 'random', seed: 7 }));
    expect(Array.from(a.data)).toEqual(Array.from(b.data));
  });
});

describe('paletas e ajustes', () => {
  it('cor mais próxima e leitura de texto', () => {
    expect(nearestColor(250, 10, 10, paletteFromHex(['#000', '#f00', '#fff']))).toBe(1);
    expect(parsePaletteText('#000 fff, #336699; 336699 xyz #12')).toEqual(['#000000', '#ffffff', '#336699']);
    expect(rgbToHex([15, 56, 15])).toBe('#0f380f');
  });

  it('corte na mediana encontra as cores dominantes', () => {
    const img = solid(10, 10, [255, 0, 0, 255]);
    for (let i = 0; i < 50; i++) img.data.set([0, 0, 255, 255], i * 4);
    const pal = medianCutPalette(img, 2).map(rgbToHex).sort();
    expect(pal).toEqual(['#0000ff', '#ff0000']);
  });

  it('brilho, contraste, cinza e inversão', () => {
    const px = solid(1, 1, [100, 150, 200, 255]);
    expect(Array.from(preprocess(px, DEFAULT_PREPROCESS).data)).toEqual([100, 150, 200, 255]);
    expect(preprocess(px, { ...DEFAULT_PREPROCESS, brightness: 100 }).data[0]).toBe(255);
    const gray = preprocess(px, { ...DEFAULT_PREPROCESS, grayscale: true }).data;
    expect(gray[0]).toBe(gray[1]);
    expect(gray[1]).toBe(gray[2]);
    expect(preprocess(px, { ...DEFAULT_PREPROCESS, invert: true }).data[0]).toBe(155);
    const strong = preprocess(px, { ...DEFAULT_PREPROCESS, contrast: 50 }).data;
    expect(strong[0]).toBeLessThan(100);
    expect(strong[2]).toBeGreaterThan(200);
  });
});
