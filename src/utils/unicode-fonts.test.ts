import { describe, expect, it } from 'vitest';
import { FONT_STYLES, toPlainText, zalgo } from './unicode-fonts';

const conv = (id: string, t: string) => FONT_STYLES.find((s) => s.id === id)!.convert(t);

describe('letras Unicode estilizadas', () => {
  it('negrito, itálico e cursiva com exceções', () => {
    expect(conv('bold', 'Ab1')).toBe('𝐀𝐛𝟏');
    expect(conv('italic', 'h')).toBe('ℎ');
    expect(conv('script', 'Be')).toBe('ℬℯ');
    expect(conv('double', 'R')).toBe('ℝ');
  });
  it('mantém acentos e pontuação', () => {
    expect(conv('bold', 'ação!')).toBe('𝐚𝐜\u0327𝐚\u0303𝐨!');
  });
  it('outros estilos', () => {
    expect(conv('small-caps', 'Oi')).toBe('ᴏɪ');
    expect(conv('circled', 'a1')).toBe('ⓐ①');
    expect(conv('fullwidth', 'A b')).toBe('Ａ　ｂ');
    expect(conv('upside-down', 'abc')).toBe('ɔqɐ');
    expect(conv('strike', 'ab')).toBe('a\u0336b\u0336');
  });
  it('todos os estilos voltam ao normal', () => {
    const text = 'Olá Mundo 2026';
    for (const s of FONT_STYLES) {
      if (['upside-down', 'small-caps', 'circled-negative', 'squared', 'squared-negative'].includes(s.id)) continue;
      expect(toPlainText(s.convert(text)), s.id).toBe(text);
    }
    expect(toPlainText(conv('small-caps', 'ola'))).toBe('ola');
    expect(toPlainText(conv('squared-negative', 'OI'))).toBe('OI');
    expect(toPlainText(conv('upside-down', 'abc!'), true)).toBe('abc!');
  });
});

describe('zalgo', () => {
  it('empilha marcas e some ao limpar', () => {
    let seed = 1;
    const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const z = zalgo('oi', 2, {}, rng);
    expect(z.length).toBeGreaterThan(4);
    expect(toPlainText(z)).toBe('oi');
  });
});
