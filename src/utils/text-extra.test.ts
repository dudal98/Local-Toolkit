import { describe, expect, it } from 'vitest';
import {
  extractMatches,
  findDoubledWords,
  findRepeatedPhrases,
  findRepeatedWords,
  findReplace,
  numberLines,
  reverseLines,
  shuffleLines,
  visualizeWhitespace,
} from './text-extra';
import { convertCase, fancyToPlain, toUnicodeStyle, UNICODE_STYLES } from './text-tools';

describe('linhas', () => {
  it('inverte e embaralha de forma reproduzível', () => {
    expect(reverseLines('a\nb\r\nc')).toBe('c\nb\na');
    const s1 = shuffleLines('1\n2\n3\n4\n5\n6', 7);
    expect(s1).toBe(shuffleLines('1\n2\n3\n4\n5\n6', 7));
    expect(s1.split('\n').sort()).toEqual(['1', '2', '3', '4', '5', '6']);
  });

  it('numera com zeros e pulando vazias', () => {
    expect(numberLines('a\nb', { start: 1, separator: '. ', padZeros: false, skipEmpty: false })).toBe('1. a\n2. b');
    const many = Array.from({ length: 10 }, (_, i) => `l${i}`).join('\n');
    expect(numberLines(many, { start: 1, separator: ') ', padZeros: true, skipEmpty: false }).split('\n')[0]).toBe('01) l0');
    expect(numberLines('a\n\nb', { start: 5, separator: ' ', padZeros: false, skipEmpty: true })).toBe('5 a\n\n6 b');
  });

  it('mostra espaços, tabs, quebras e invisíveis', () => {
    expect(visualizeWhitespace('a b\tc\nd')).toBe('a·b→   c↵\nd');
    expect(visualizeWhitespace('x​y')).toBe('x⟦U+200B⟧y');
    expect(visualizeWhitespace('a\r\nb')).toBe('a␍↵\nb');
  });
});

describe('localizar e substituir', () => {
  it('texto literal, sem diferenciar maiúsculas', () => {
    expect(findReplace('Gato gato GATO', 'gato', 'cão', { regex: false, caseSensitive: false, wholeWord: false })).toEqual({ output: 'cão cão cão', count: 3, error: null });
  });
  it('trata símbolos literalmente fora do modo regex', () => {
    expect(findReplace('1+1=2 e 1+1', '1+1', 'dois', { regex: false, caseSensitive: true, wholeWord: false }).output).toBe('dois=2 e dois');
  });
  it('regex com grupos e palavra inteira', () => {
    expect(findReplace('10-20 e 30-40', '(\\d+)-(\\d+)', '$2-$1', { regex: true, caseSensitive: true, wholeWord: false }).output).toBe('20-10 e 40-30');
    expect(findReplace('ação reação', 'ação', 'X', { regex: false, caseSensitive: true, wholeWord: true }).output).toBe('X reação');
  });
  it('regex inválida vira erro sem quebrar', () => {
    const r = findReplace('abc', '(', 'x', { regex: true, caseSensitive: true, wholeWord: false });
    expect(r.output).toBe('abc');
    expect(r.error).toMatch(/inválida/);
  });
});

describe('extração', () => {
  const text = `Fale com ana@exemplo.com.br ou bruno.silva@empresa.io (bruno.silva@empresa.io).
Site: www.exemplo.com/pagina?x=1, e outro https://foo.dev/a.
Tel: (11) 98765-4321 ou +55 21 3456-7890. Total: R$ 1.234,56 e -3.5 em 2026.
#Promo #promoção @maria_s e @joao.`;

  it('e-mails e URLs sem pontuação final, sem repetidos', () => {
    expect(extractMatches(text, 'emails')).toEqual(['ana@exemplo.com.br', 'bruno.silva@empresa.io']);
    expect(extractMatches(text, 'emails', false)).toHaveLength(3);
    expect(extractMatches(text, 'urls')).toEqual(['www.exemplo.com/pagina?x=1', 'https://foo.dev/a']);
  });
  it('telefones, números, hashtags e menções', () => {
    expect(extractMatches(text, 'phones')).toEqual(['(11) 98765-4321', '+55 21 3456-7890']);
    expect(extractMatches(text, 'numbers')).toEqual(expect.arrayContaining(['1.234,56', '-3.5', '2026']));
    expect(extractMatches(text, 'hashtags')).toEqual(['#Promo', '#promoção']);
    expect(extractMatches(text, 'mentions')).toEqual(['@maria_s', '@joao']);
  });
});

describe('repetições', () => {
  it('palavras repetidas ignorando palavras comuns', () => {
    const words = findRepeatedWords('O projeto e o projeto novo: projeto bom e novo.');
    expect(words[0]).toEqual({ text: 'projeto', count: 3 });
    expect(words.find((w) => w.text === 'o')).toBeUndefined();
    expect(findRepeatedWords('o o o', 2, false)).toEqual([{ text: 'o', count: 3 }]);
  });
  it('palavras dobradas', () => {
    expect(findDoubledWords('Isso é é um teste de de digitação.')).toEqual([
      { text: 'é é', count: 1 },
      { text: 'de de', count: 1 },
    ]);
  });
  it('frases repetidas sem sub-frases redundantes', () => {
    const r = findRepeatedPhrases('no fim do dia tudo deu certo. no fim do dia voltamos.', 3);
    expect(r).toEqual([{ text: 'no fim do dia', count: 2 }]);
  });
});

describe('caixa path/case', () => {
  it('gera caminho', () => {
    expect(convertCase('Ação Rápida de Teste', 'path')).toBe('acao/rapida/de/teste');
  });
});

describe('estilos Unicode e volta para texto simples', () => {
  it('todos os estilos voltam ao texto original', () => {
    for (const s of UNICODE_STYLES) {
      const styled = toUnicodeStyle('Ola Mundo 123', s.id);
      expect(styled, s.id).not.toBe('Ola Mundo 123');
      const back = fancyToPlain(styled);
      expect(back.toLowerCase(), s.id).toBe('ola mundo 123');
    }
  });
  it('cursiva, bolhas e de cabeça para baixo', () => {
    expect(toUnicodeStyle('Ab', 'script')).toBe('\u{1D4D0}\u{1D4EB}');
    expect(toUnicodeStyle('a0', 'bubble')).toBe('ⓐ⓪');
    expect(toUnicodeStyle('hello!', 'upsideDown')).toBe('¡oʃʃǝɥ'.replace('ʃʃ', 'll'));
  });
  it('mantém acentos ao desfazer', () => {
    expect(fancyToPlain(toUnicodeStyle('Ação', 'bold'))).toBe('Ação');
    expect(fancyToPlain('T̶a̶c̶h̶a̶d̶o̶')).toBe('Tachado');
  });
});
