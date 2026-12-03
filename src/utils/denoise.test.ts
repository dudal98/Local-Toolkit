import { describe, expect, it } from 'vitest';
import { FRAME, denoiseChannel, normalizePeak } from './denoise';

const input = (n: number) => Float32Array.from({ length: n }, (_, i) => 0.5 * Math.sin(i / 7));

describe('remover ruído', () => {
  it('força 0 devolve o original', () => {
    const src = input(FRAME * 3 + 17);
    const r = denoiseChannel(src, (f) => (f.fill(0), 1), { strength: 0, gateSilence: false });
    expect(r.samples.length).toBe(src.length);
    for (let i = 0; i < src.length; i++) expect(r.samples[i]).toBeCloseTo(src[i], 5);
  });
  it('força 100 usa o resultado do filtro, inclusive no último bloco incompleto', () => {
    const src = input(FRAME * 2 + 100);
    const r = denoiseChannel(src, (f) => (f.forEach((v, i) => (f[i] = v / 2)), 1), { strength: 100, gateSilence: false });
    expect(r.samples[FRAME * 2 + 50]).toBeCloseTo(src[FRAME * 2 + 50] / 2, 4);
  });
  it('conta os blocos com voz', () => {
    let k = 0;
    const r = denoiseChannel(input(FRAME * 4), () => (k++ % 2 ? 0.9 : 0.1), { strength: 100, gateSilence: false });
    expect(r.voiceRatio).toBe(0.5);
  });
  it('portão abaixa trechos sem voz', () => {
    const src = input(FRAME * 40);
    const r = denoiseChannel(src, () => 0, { strength: 0, gateSilence: true });
    const tail = r.samples.subarray(FRAME * 35).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    expect(tail).toBeLessThan(0.1);
  });
  it('normaliza o pico', () => {
    const [c] = normalizePeak([Float32Array.from([0.1, -0.2, 0.05])]);
    expect(Math.max(...c.map(Math.abs))).toBeCloseTo(0.95);
  });
});
