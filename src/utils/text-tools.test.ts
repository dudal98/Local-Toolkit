import { describe, expect, it } from 'vitest';
import {
  cleanText,
  computeReadability,
  computeTextStats,
  convertCase,
  countSyllablesPt,
  DEFAULT_CLEAN_OPTIONS,
  formatSocialLineBreaks,
  generateLorem,
  slugify,
  toUnicodeStyle,
} from './text-tools';
import { computeTextStats as fromPdf } from './pdf-edit';

describe('estatísticas', () => {
  it('mantém o re-export do pdf-edit', () => {
    expect(fromPdf).toBe(computeTextStats);
    expect(computeTextStats('Olá mundo. Tudo bem?').sentences).toBe(2);
  });
  it('conta sílabas e legibilidade', () => {
    expect(countSyllablesPt('casa')).toBe(2);
    expect(countSyllablesPt('pássaro')).toBe(3);
    expect(countSyllablesPt('coração')).toBe(3);
    expect(countSyllablesPt('quero')).toBe(2);
    const easy = computeReadability('O gato come. O cão late. A casa é bela.');
    const hard = computeReadability('A interdisciplinaridade epistemológica contemporânea problematiza paradigmas historicamente consolidados nas instituições universitárias brasileiras.');
    expect(easy.score).toBeGreaterThan(hard.score);
    expect(easy.level).toBe('Muito fácil');
  });
});

describe('caixa e slug', () => {
  it('converte', () => {
    expect(convertCase('olá mundo da web', 'title')).toBe('Olá Mundo da Web');
    expect(convertCase('OLÁ. tudo bem? sim', 'sentence')).toBe('Olá. Tudo bem? Sim');
    expect(convertCase('Ação rápida XMLParser', 'camel')).toBe('acaoRapidaXmlParser');
    expect(convertCase('nomeDoUsuario', 'snake')).toBe('nome_do_usuario');
    expect(convertCase('nome do usuário', 'constant')).toBe('NOME_DO_USUARIO');
    expect(convertCase('Nome Do', 'kebab')).toBe('nome-do');
    expect(convertCase('aB', 'inverse')).toBe('Ab');
  });
  it('gera slug', () => {
    expect(slugify('Ação Rápida 2026!')).toBe('acao-rapida-2026');
    expect(slugify('  São Paulo — Centro ', '_')).toBe('sao_paulo_centro');
    expect(slugify('um dois tres quatro', '-', 9)).toBe('um-dois-t');
  });
});

describe('limpeza e lorem', () => {
  it('limpa', () => {
    const t = '  a   b \n\n  a   b\u200B \n c';
    expect(cleanText(t, { ...DEFAULT_CLEAN_OPTIONS, removeEmptyLines: true, removeDuplicateLines: true })).toBe('a b\nc');
    expect(cleanText('“oi” – <b>x</b>', { ...DEFAULT_CLEAN_OPTIONS, smartQuotesToStraight: true, stripHtml: true })).toBe('"oi" - x');
    expect(cleanText('b\na\nc', { ...DEFAULT_CLEAN_OPTIONS, sortLines: 'asc' })).toBe('a\nb\nc');
  });
  it('lorem determinístico', () => {
    expect(generateLorem('paragraphs', 2, 3)).toBe(generateLorem('paragraphs', 2, 3));
    expect(generateLorem('paragraphs', 2, 3).split('\n\n')).toHaveLength(2);
    expect(generateLorem('words', 3)).toBe('Lorem ipsum dolor');
    expect(generateLorem('sentences', 1)).toMatch(/^Lorem ipsum dolor sit amet/);
  });
});

describe('redes sociais', () => {
  it('insere caractere invisível nas linhas vazias', () => {
    const out = formatSocialLineBreaks('Linha 1  \n\n\n\nLinha 2\n\n', { invisible: 'u2063', trimTrailing: true, keepMultipleBlankLines: false });
    expect(out).toBe('Linha 1\n\u2063\nLinha 2');
    expect(formatSocialLineBreaks('a\n\n\nb', { invisible: 'braille', trimTrailing: true, keepMultipleBlankLines: true })).toBe('a\n⠀\n⠀\nb');
  });
  it('aplica estilos Unicode', () => {
    expect(toUnicodeStyle('Ab1', 'bold')).toBe('𝐀𝐛𝟏');
    expect(toUnicodeStyle('h', 'italic')).toBe('ℎ');
    expect(toUnicodeStyle('é', 'bold')).toBe('𝐞\u0301');
  });
});
