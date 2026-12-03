import { describe, expect, it } from 'vitest';
import { buildConcatList, captionAt, parseSubtitles, splitForCaptions, wrapCaption } from './burn-subtitles';

describe('legenda embutida: leitura', () => {
  it('lê SRT', () => {
    const srt = '1\r\n00:00:01,500 --> 00:00:03,000\r\nOlá <i>mundo</i>\r\n\r\n2\r\n00:01:00,000 --> 00:01:02,250\r\nLinha 1\r\nLinha 2\r\n';
    expect(parseSubtitles(srt)).toEqual([
      { start: 1.5, end: 3, text: 'Olá mundo' },
      { start: 60, end: 62.25, text: 'Linha 1\nLinha 2' },
    ]);
  });
  it('lê VTT com tempo curto (mm:ss.mmm)', () => {
    const vtt = 'WEBVTT\n\n00:05.000 --> 00:07.500\nOi\n';
    expect(parseSubtitles(vtt)).toEqual([{ start: 5, end: 7.5, text: 'Oi' }]);
  });
});

describe('legenda embutida: texto', () => {
  it('quebra linhas sem cortar palavras', () => {
    expect(wrapCaption('um dois três quatro cinco', 10)).toEqual(['um dois', 'três', 'quatro', 'cinco']);
  });
  it('divide segmento longo e reparte o tempo', () => {
    const parts = splitForCaptions([{ start: 0, end: 8, text: 'aaaa bbbb cccc dddd eeee ffff gggg hhhh' }], 9, 2);
    expect(parts.length).toBe(2);
    expect(parts[0].start).toBe(0);
    expect(parts[1].end).toBe(8);
    expect(parts[0].end).toBeCloseTo(4, 0);
    expect(parts[0].text).toBe('aaaa bbbb\ncccc dddd');
  });
  it('acha a legenda do instante', () => {
    const s = [{ start: 1, end: 2, text: 'a' }];
    expect(captionAt(s, 1.5)?.text).toBe('a');
    expect(captionAt(s, 2)).toBeNull();
  });
});

describe('legenda embutida: lista do FFmpeg', () => {
  it('intercala vazio e legendas com as durações certas', () => {
    const list = buildConcatList(
      [
        { start: 1, end: 2.5, text: 'a' },
        { start: 2.5, end: 4, text: 'b' },
      ],
      6,
    );
    expect(list).toBe(
      'ffconcat version 1.0\nfile vazio.png\nduration 1.000\nfile leg0.png\nduration 1.500\nfile leg1.png\nduration 1.500\nfile vazio.png\nduration 2.000\nfile vazio.png\n',
    );
  });
  it('corta legendas que passam do fim do vídeo', () => {
    const list = buildConcatList([{ start: 5, end: 9, text: 'a' }], 6);
    expect(list).toContain('file leg0.png\nduration 1.000');
  });
});
