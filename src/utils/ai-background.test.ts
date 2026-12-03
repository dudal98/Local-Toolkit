import { describe, expect, it } from 'vitest';
import { adjustMask, applyMask, maskBounds } from './ai-background';

describe('remover fundo com IA: máscara', () => {
  it('sem ajuste a máscara fica igual', () => {
    const m = new Uint8ClampedArray([0, 64, 128, 200, 255]);
    expect([...adjustMask(m, { shift: 0, hardness: 0 })]).toEqual([0, 64, 128, 200, 255]);
  });
  it('borda mais dura empurra para 0 ou 255', () => {
    const out = adjustMask(new Uint8ClampedArray([90, 170]), { shift: 0, hardness: 100 });
    expect(out[0]).toBe(0);
    expect(out[1]).toBe(255);
  });
  it('recortar mais deixa a máscara menor', () => {
    const m = new Uint8ClampedArray([140]);
    expect(adjustMask(m, { shift: 30, hardness: 0 })[0]).toBeLessThan(140);
    expect(adjustMask(m, { shift: -30, hardness: 0 })[0]).toBeGreaterThan(140);
  });
  it('caixa do que sobrou, com margem', () => {
    const w = 5;
    const m = new Uint8ClampedArray(25);
    m[2 * w + 2] = 255;
    m[3 * w + 3] = 255;
    expect(maskBounds(m, 5, 5)).toEqual({ x: 2, y: 2, width: 2, height: 2 });
    expect(maskBounds(m, 5, 5, 1)).toEqual({ x: 1, y: 1, width: 4, height: 4 });
    expect(maskBounds(new Uint8ClampedArray(25), 5, 5)).toBeNull();
  });
  it('aplica a máscara no alfa', () => {
    const rgba = new Uint8ClampedArray([10, 20, 30, 255, 10, 20, 30, 128]);
    expect([...applyMask(rgba, new Uint8ClampedArray([0, 255]))]).toEqual([10, 20, 30, 0, 10, 20, 30, 128]);
  });
});
