import { describe, expect, it } from 'vitest';
import { isHeifBytes } from './heic';

const head = (brand: string) => new Uint8Array([0, 0, 0, 24, ...'ftyp'.split('').map((c) => c.charCodeAt(0)), ...brand.split('').map((c) => c.charCodeAt(0))]);

describe('detecção de HEIC', () => {
  it('reconhece marcas HEIC/HEIF', () => {
    expect(isHeifBytes(head('heic'))).toBe(true);
    expect(isHeifBytes(head('mif1'))).toBe(true);
  });
  it('recusa AVIF, MP4 e bytes curtos', () => {
    expect(isHeifBytes(head('avif'))).toBe(false);
    expect(isHeifBytes(head('isom'))).toBe(false);
    expect(isHeifBytes(new Uint8Array([1, 2, 3]))).toBe(false);
  });
});
