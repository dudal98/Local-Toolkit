import { describe, expect, it } from 'vitest';
import { inputScaleFor, planTiles } from './upscale';

describe('ampliar imagem: blocos', () => {
  it('os miolos cobrem a imagem inteira sem sobrar nem repetir', () => {
    const w = 300;
    const h = 170;
    const hits = new Uint8Array(w * h);
    for (const t of planTiles(w, h, 128, 16)) {
      for (let y = t.coreY; y < t.coreY + t.coreHeight; y++) for (let x = t.coreX; x < t.coreX + t.coreWidth; x++) hits[y * w + x]++;
      expect(t.x).toBeGreaterThanOrEqual(0);
      expect(t.x + t.width).toBeLessThanOrEqual(w);
      expect(t.coreX).toBeGreaterThanOrEqual(t.x);
      expect(t.coreX + t.coreWidth).toBeLessThanOrEqual(t.x + t.width);
    }
    expect(hits.every((v) => v === 1)).toBe(true);
  });
  it('blocos do meio têm sobra dos dois lados', () => {
    const middle = planTiles(400, 400, 128, 16).find((t) => t.coreX === 128 && t.coreY === 128)!;
    expect(middle).toMatchObject({ x: 112, y: 112, width: 160, height: 160 });
  });
  it('reduz a entrada quando o resultado passaria do limite', () => {
    expect(inputScaleFor(1000, 800, 4)).toBe(1);
    expect(inputScaleFor(4000, 3000, 4)).toBeCloseTo(0.256);
  });
});
