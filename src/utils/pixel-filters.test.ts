import { describe, expect, it } from 'vitest';
import { DEFAULT_PIXEL_EFFECTS, applyPixelEffects, convolve3x3, hasPixelEffects, hexToRgb, type PixelBuffer, type PixelEffects } from './pixel-filters';
import { computeDeviceLayout, computeStitchLayout } from './mockups';

function solid(w: number, h: number, rgba: [number, number, number, number]): PixelBuffer {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set(rgba, i * 4);
  return { data, width: w, height: h };
}

function px(b: PixelBuffer, x: number, y: number): number[] {
  const i = (y * b.width + x) * 4;
  return Array.from(b.data.slice(i, i + 4));
}

const fx = (over: Partial<PixelEffects>): PixelEffects => ({ ...DEFAULT_PIXEL_EFFECTS, ...over });

describe('efeitos de pixel', () => {
  it('padrão não altera nada e não muta a entrada', () => {
    const src = solid(3, 3, [10, 20, 30, 200]);
    expect(hasPixelEffects(DEFAULT_PIXEL_EFFECTS)).toBe(false);
    const out = applyPixelEffects(src, DEFAULT_PIXEL_EFFECTS);
    expect(Array.from(out.data)).toEqual(Array.from(src.data));
    const changed = applyPixelEffects(src, fx({ solarize: true, gamma: 2 }));
    expect(changed.data).not.toBe(src.data);
    expect(px(src, 0, 0)).toEqual([10, 20, 30, 200]);
  });

  it('gama, posterizar, solarizar e limiar', () => {
    const mid = solid(1, 1, [64, 128, 200, 255]);
    expect(px(applyPixelEffects(mid, fx({ gamma: 2 })), 0, 0).slice(0, 3)).toEqual([128, 181, 226]);
    expect(px(applyPixelEffects(mid, fx({ posterize: 2 })), 0, 0).slice(0, 3)).toEqual([0, 255, 255]);
    expect(px(applyPixelEffects(mid, fx({ solarize: true })), 0, 0).slice(0, 3)).toEqual([64, 127, 55]);
    expect(px(applyPixelEffects(mid, fx({ threshold: 100 })), 0, 0).slice(0, 3)).toEqual([255, 255, 255]);
    expect(px(applyPixelEffects(mid, fx({ threshold: 200 })), 0, 0).slice(0, 3)).toEqual([0, 0, 0]);
  });

  it('duotone mapeia preto e branco para as duas cores', () => {
    const e = fx({ duotone: true, duotoneDark: '#191A23', duotoneLight: '#B9FF66' });
    expect(px(applyPixelEffects(solid(1, 1, [0, 0, 0, 255]), e), 0, 0)).toEqual([25, 26, 35, 255]);
    expect(px(applyPixelEffects(solid(1, 1, [255, 255, 255, 255]), e), 0, 0)).toEqual([185, 255, 102, 255]);
    expect(hexToRgb('#abc')).toEqual([170, 187, 204]);
    expect(hexToRgb('inválido')).toEqual([0, 0, 0]);
  });

  it('vinheta escurece os cantos e preserva o centro', () => {
    const out = applyPixelEffects(solid(21, 21, [200, 200, 200, 255]), fx({ vignette: 100 }));
    expect(px(out, 10, 10)[0]).toBe(200);
    expect(px(out, 0, 0)[0]).toBeLessThan(60);
  });

  it('granulação é reproduzível pela semente', () => {
    const src = solid(8, 8, [128, 128, 128, 255]);
    const a = applyPixelEffects(src, fx({ grain: 50 }), 3);
    expect(Array.from(a.data)).toEqual(Array.from(applyPixelEffects(src, fx({ grain: 50 }), 3).data));
    expect(Array.from(a.data)).not.toEqual(Array.from(applyPixelEffects(src, fx({ grain: 50 }), 4).data));
  });

  it('nitidez e bordas: área lisa não muda, degrau gera borda', () => {
    const flat = solid(5, 5, [90, 90, 90, 255]);
    expect(px(applyPixelEffects(flat, fx({ sharpen: 100 })), 2, 2)).toEqual([90, 90, 90, 255]);
    expect(px(applyPixelEffects(flat, fx({ stylize: 'edges' })), 2, 2).slice(0, 3)).toEqual([0, 0, 0]);
    const step = solid(6, 3, [0, 0, 0, 255]);
    for (let y = 0; y < 3; y++) for (let x = 3; x < 6; x++) step.data.set([255, 255, 255, 255], (y * 6 + x) * 4);
    const edges = applyPixelEffects(step, fx({ stylize: 'edges' }));
    expect(px(edges, 3, 1)[0]).toBe(255);
    expect(px(edges, 0, 1)[0]).toBe(0);
    const sketch = applyPixelEffects(step, fx({ stylize: 'sketch' }));
    expect(px(sketch, 0, 1)[0]).toBe(255);
    expect(px(sketch, 3, 1)[0]).toBe(0);
  });

  it('relevo e retícula preservam o alfa', () => {
    const src = solid(12, 12, [100, 150, 200, 77]);
    expect(px(applyPixelEffects(src, fx({ stylize: 'emboss' })), 5, 5)[3]).toBe(77);
    const ht = applyPixelEffects(src, fx({ stylize: 'halftone' }));
    expect(px(ht, 5, 5)[3]).toBe(77);
    const values = new Set(Array.from({ length: 144 }, (_, i) => ht.data[i * 4]));
    expect([...values].every((v) => v === 0 || v === 255)).toBe(true);
  });

  it('convolução identidade devolve a imagem', () => {
    const src = solid(4, 4, [1, 2, 3, 4]);
    src.data.set([250, 5, 9, 255], 20);
    expect(Array.from(convolve3x3(src, [0, 0, 0, 0, 1, 0, 0, 0, 0]).data)).toEqual(Array.from(src.data));
  });
});

describe('mockups de aparelho', () => {
  it('celular mantém a tela do tamanho da imagem, centralizada, com entalhe', () => {
    const d = computeDeviceLayout('phone', 390, 844);
    expect(d.screen.width).toBe(390);
    expect(d.screen.height).toBe(844);
    expect(d.screen.x).toBe((d.width - 390) / 2);
    expect(d.screen.y).toBe(d.screen.x);
    expect(Math.abs(d.notch!.x + d.notch!.width / 2 - d.width / 2)).toBeLessThanOrEqual(1);
    expect(d.screenRadius).toBeGreaterThan(0);
  });
  it('notebook tem base mais larga que a tampa e tela dentro da tampa', () => {
    const d = computeDeviceLayout('laptop', 1440, 900);
    expect(d.base!.width).toBeGreaterThan(d.body.width);
    expect(d.height).toBe(d.body.height + d.base!.height);
    expect(d.screen.x).toBeGreaterThan(d.body.x);
    expect(d.screen.x + d.screen.width).toBeLessThan(d.body.x + d.body.width);
  });
});

describe('juntar capturas', () => {
  const sizes = [
    { width: 100, height: 50 },
    { width: 200, height: 100 },
  ];
  it('vertical igualando larguras', () => {
    expect(computeStitchLayout(sizes, { direction: 'vertical', gap: 10, padding: 5, align: 'center', matchSize: true })).toEqual({
      width: 210,
      height: 5 + 100 + 10 + 100 + 5,
      rects: [
        { x: 5, y: 5, width: 200, height: 100 },
        { x: 5, y: 115, width: 200, height: 100 },
      ],
    });
  });
  it('horizontal sem igualar, alinhado embaixo', () => {
    const l = computeStitchLayout(sizes, { direction: 'horizontal', gap: 0, padding: 0, align: 'end', matchSize: false });
    expect(l.width).toBe(300);
    expect(l.height).toBe(100);
    expect(l.rects[0]).toEqual({ x: 0, y: 50, width: 100, height: 50 });
    expect(l.rects[1]).toEqual({ x: 100, y: 0, width: 200, height: 100 });
  });
  it('lista vazia', () => {
    expect(computeStitchLayout([], { direction: 'vertical', gap: 0, padding: 0, align: 'start', matchSize: false })).toEqual({ width: 0, height: 0, rects: [] });
  });
});
