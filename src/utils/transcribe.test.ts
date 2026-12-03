import { describe, expect, it } from 'vitest';
import { dropRepeats, offsetChunks, planWindows, quietestPoint, toPlainText, toSrt, toTimestampedText, toVtt } from './transcribe';

const RATE = 16000;
const tone = (seconds: number, quietAt: number[] = []) => {
  const s = new Float32Array(seconds * RATE);
  for (let i = 0; i < s.length; i++) s[i] = 0.5 * Math.sin(i / 5);
  for (const q of quietAt) s.fill(0, q * RATE, (q + 0.5) * RATE);
  return s;
};

describe('transcrição: janelas', () => {
  it('áudio curto vira uma janela', () => {
    expect(planWindows(tone(10))).toEqual([{ start: 0, end: 10 * RATE }]);
  });
  it('corta no silêncio perto do fim e cobre tudo', () => {
    const s = tone(70, [26, 52]);
    const w = planWindows(s);
    expect(w.length).toBe(3);
    expect(w[0].end / RATE).toBeGreaterThan(26);
    expect(w[0].end / RATE).toBeLessThan(26.6);
    expect(w[1].start).toBe(w[0].end);
    expect(w[w.length - 1].end).toBe(s.length);
    for (const x of w) expect(x.end - x.start).toBeLessThanOrEqual(29 * RATE);
  });
  it('ponto mais quieto', () => {
    const s = tone(3, [1]);
    const p = quietestPoint(s, 0, s.length) / RATE;
    expect(p).toBeGreaterThan(1);
    expect(p).toBeLessThan(1.5);
  });
});

describe('transcrição: segmentos e formatos', () => {
  const segs = offsetChunks(
    [
      { timestamp: [0, 2.5], text: ' Olá, tudo bem?' },
      { timestamp: [2.5, null], text: ' [Música]' },
      { timestamp: [3, null], text: ' Vamos começar.' },
    ],
    60,
    68,
  );
  it('soma o início da janela e descarta marcações', () => {
    expect(segs).toEqual([
      { start: 60, end: 62.5, text: 'Olá, tudo bem?' },
      { start: 63, end: 68, text: 'Vamos começar.' },
    ]);
  });
  it('SRT e VTT', () => {
    expect(toSrt(segs)).toBe('1\n00:01:00,000 --> 00:01:02,500\nOlá, tudo bem?\n\n2\n00:01:03,000 --> 00:01:08,000\nVamos começar.\n');
    expect(toVtt(segs).startsWith('WEBVTT\n\n00:01:00.000 --> 00:01:02.500\n')).toBe(true);
    expect(toTimestampedText(segs)).toBe('[00:01:00] Olá, tudo bem?\n[00:01:03] Vamos começar.');
  });
  it('texto corrido com parágrafo após pausa', () => {
    expect(toPlainText([{ start: 0, end: 1, text: 'A.' }, { start: 1.2, end: 2, text: 'B.' }, { start: 6, end: 7, text: 'C.' }])).toBe('A. B.\n\nC.');
  });
  it('corta repetições em loop', () => {
    const r = Array.from({ length: 6 }, (_, i) => ({ start: i, end: i + 1, text: 'Obrigado.' }));
    expect(dropRepeats(r).length).toBe(2);
  });
});
