import { describe, expect, it } from 'vitest';
import { joinPieces, planRoute, splitText } from './translate';

describe('tradutor: rota de modelos', () => {
  it('inglês → português usa um modelo com o marcador pt_br', () => {
    expect(planRoute('en', 'pt')).toEqual([{ model: 'Xenova/opus-mt-en-ROMANCE', prefix: '>>pt_br<< ' }]);
  });
  it('português → inglês usa o modelo de volta, sem marcador', () => {
    expect(planRoute('pt', 'en')).toEqual([{ model: 'Xenova/opus-mt-ROMANCE-en', prefix: '' }]);
  });
  it('português → espanhol passa pelo inglês', () => {
    expect(planRoute('pt', 'es').map((s) => s.model)).toEqual(['Xenova/opus-mt-ROMANCE-en', 'Xenova/opus-mt-en-ROMANCE']);
    expect(planRoute('pt', 'es')[1].prefix).toBe('>>es<< ');
  });
  it('mesma língua não traduz', () => {
    expect(planRoute('fr', 'fr')).toEqual([]);
  });
});

describe('tradutor: divisão do texto', () => {
  it('mantém parágrafos e separa as frases', () => {
    const text = 'Olá. Tudo bem?\n\nSegundo parágrafo!';
    const pieces = splitText(text);
    expect(pieces.map((p) => p.text)).toEqual(['Olá.', 'Tudo bem?', '', 'Segundo parágrafo!']);
    expect(joinPieces(pieces)).toBe(text);
  });
  it('cada frase vira um pedaço terminado na pontuação', () => {
    const sentence = 'Esta é uma frase de teste com algumas palavras. ';
    const pieces = splitText(sentence.repeat(30), 200);
    expect(pieces.length).toBe(30);
    for (const p of pieces) {
      expect(p.text.length).toBeLessThanOrEqual(200);
      expect(p.text.endsWith('.')).toBe(true);
    }
  });
  it('corta frase gigante sem pontuação em espaços', () => {
    const words = Array.from({ length: 200 }, (_, i) => `palavra${i}`).join(' ');
    const pieces = splitText(words, 100);
    for (const p of pieces) expect(p.text.length).toBeLessThanOrEqual(100);
    expect(pieces.map((p) => p.text).join(' ')).toBe(words);
  });
  it('não perde texto sem pontuação final', () => {
    expect(splitText('Primeira frase. segunda sem ponto').map((p) => p.text)).toEqual(['Primeira frase.', 'segunda sem ponto']);
  });
});
