import { describe, expect, it } from 'vitest';
import { cssFont, wrapText } from './text-image';

// Cada caractere mede 10 px.
const measure = (s: string) => s.length * 10;

describe('texto para imagem: quebra de linha', () => {
  it('sem largura máxima mantém as linhas como estão', () => {
    expect(wrapText('um dois\n\ntrês', 0, measure)).toEqual(['um dois', '', 'três']);
  });
  it('quebra por palavra respeitando a largura', () => {
    expect(wrapText('um dois três quatro', 80, measure)).toEqual(['um dois', 'três', 'quatro']);
  });
  it('corta palavra maior que a largura', () => {
    expect(wrapText('abcdefghij', 40, measure)).toEqual(['abcd', 'efgh', 'ij']);
  });
  it('mantém parágrafos em branco', () => {
    expect(wrapText('a\n\nb', 100, measure)).toEqual(['a', '', 'b']);
  });
  it('monta a fonte CSS', () => {
    expect(cssFont({ font: 'Georgia', size: 20, bold: true, italic: true }, 2)).toBe('italic 700 40px Georgia');
  });
});
