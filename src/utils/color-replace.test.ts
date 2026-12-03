import { describe, expect, it } from 'vitest';
import { colorDistance, dominantColors, replaceColor, replaceWeight, type Rgb } from './color-replace';

const img = (...px: number[][]) => ({ data: new Uint8ClampedArray(px.flat()), width: px.length, height: 1 });
const red: Rgb = [255, 0, 0];
const blue: Rgb = [0, 0, 255];

describe('trocar cor', () => {
  it('distância e peso', () => {
    expect(colorDistance([0, 0, 0], [255, 255, 255])).toBeCloseTo(100);
    expect(replaceWeight(5, 10, 10)).toBe(1);
    expect(replaceWeight(15, 10, 10)).toBe(0.5);
    expect(replaceWeight(25, 10, 10)).toBe(0);
    expect(replaceWeight(11, 10, 0)).toBe(0);
  });
  it('pinta só a cor parecida e conta os pixels', () => {
    const r = replaceColor(img([250, 5, 5, 255], [0, 255, 0, 255], [255, 0, 0, 0]), { from: red, to: blue, tolerance: 10, softness: 0, keepShading: false });
    expect([...r.data.slice(0, 4)]).toEqual([0, 0, 255, 255]);
    expect([...r.data.slice(4, 8)]).toEqual([0, 255, 0, 255]);
    expect([...r.data.slice(8, 12)]).toEqual([255, 0, 0, 0]); // transparente fica igual
    expect(r.changed).toBe(1);
  });
  it('manter sombras desloca a cor', () => {
    const r = replaceColor(img([200, 0, 0, 255]), { from: red, to: blue, tolerance: 30, softness: 0, keepShading: true });
    expect([...r.data.slice(0, 3)]).toEqual([0, 0, 200]);
    const dark = replaceColor(img([155, 0, 0, 255]), { from: red, to: [0, 0, 200], tolerance: 40, softness: 0, keepShading: true });
    expect([...dark.data.slice(0, 3)]).toEqual([0, 0, 122]);
  });
  it('cores dominantes', () => {
    const many = img(...Array(30).fill([10, 20, 30, 255]), ...Array(5).fill([250, 250, 250, 255]));
    expect(dominantColors(many.data, 2)).toEqual([[10, 20, 30], [250, 250, 250]]);
  });
});
