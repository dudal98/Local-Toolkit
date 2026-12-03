import { describe, expect, it } from 'vitest';
import { ocrStatusLabel, tidyOcrText } from './ocr';

describe('OCR: texto e status', () => {
  it('limpa espaços e linhas em branco sobrando', () => {
    expect(tidyOcrText('  Olá   mundo \r\n\n\n\nSegunda\tlinha  \n')).toBe('Olá mundo\n\nSegunda linha');
  });
  it('traduz o status do Tesseract', () => {
    expect(ocrStatusLabel('recognizing text')).toBe('Reconhecendo o texto');
    expect(ocrStatusLabel('outro')).toBe('outro');
  });
});
