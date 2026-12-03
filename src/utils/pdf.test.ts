import { describe, it, expect } from 'vitest';
import { EncryptedPDFError } from 'pdf-lib';
import {
  PDF_MARGIN_PRESETS,
  PDF_PAGE_SIZES,
  PDF_WORKER_URL,
  buildExportPlan,
  computeImagePlacement,
  computeThumbnailScale,
  createOrganizePages,
  formatPageFilename,
  formatPdfError,
  moveOrganizePage,
  normalizeRotation,
  parsePageRanges,
  reorderList,
  resetOrganizePages,
  resolvePdfPageDimensions,
  rotateAllOrganizePages,
  rotateOrganizePage,
  toggleDeleteOrganizePage,
} from './pdf';

describe('pdf utils — ambiente Node e worker local', () => {
  it('executa em Node sem exigir globals de DOM no topo do módulo', () => {
    expect(typeof window).toBe('undefined');
    expect(typeof document).toBe('undefined');
  });

  it('configura URL local para o worker do pdfjs-dist sem CDN externo', () => {
    expect(typeof PDF_WORKER_URL).toBe('string');
    expect(PDF_WORKER_URL.length).toBeGreaterThan(0);
    expect(PDF_WORKER_URL).toContain('pdf.worker.min.mjs');
    expect(PDF_WORKER_URL).not.toMatch(/unpkg|jsdelivr|cdnjs|googleapis/i);
  });
});

describe('parsePageRanges', () => {
  it('interpreta páginas únicas, intervalos e espaços em branco', () => {
    const res = parsePageRanges('1-3, 5, 8 - 10', 10);
    expect(res).toEqual({
      valid: true,
      pages: [1, 2, 3, 5, 8, 9, 10],
      indices: [0, 1, 2, 4, 7, 8, 9],
    });
  });

  it('preserva a ordem informada pelo usuário e remove duplicatas', () => {
    const res = parsePageRanges('5, 1-3, 2, 3-4, 5', 6);
    expect(res).toEqual({
      valid: true,
      pages: [5, 1, 2, 3, 4],
      indices: [4, 0, 1, 2, 3],
    });
  });

  it('aceita intervalo de página única como 4-4', () => {
    const res = parsePageRanges('4-4', 5);
    expect(res).toEqual({
      valid: true,
      pages: [4],
      indices: [3],
    });
  });

  it('rejeita expressão vazia ou somente espaços', () => {
    expect(parsePageRanges('', 5).valid).toBe(false);
    expect(parsePageRanges('   ', 5).valid).toBe(false);
  });

  it('rejeita sintaxe malformada (vírgulas extras, texto, múltiplos hífens, decimais)', () => {
    for (const expr of ['1,', ',1', '1,,2', 'abc', '-1', '1.5', '1-2-3', '1-']) {
      const res = parsePageRanges(expr, 10);
      expect(res.valid).toBe(false);
      expect(res.indices).toEqual([]);
      expect(res.error).toBeTruthy();
    }
  });

  it('rejeita páginas fora do intervalo permitido (0 ou maior que totalPages)', () => {
    expect(parsePageRanges('0', 5)).toMatchObject({ valid: false, indices: [] });
    expect(parsePageRanges('6', 5)).toMatchObject({ valid: false, indices: [] });
    expect(parsePageRanges('0-2', 5)).toMatchObject({ valid: false, indices: [] });
    expect(parsePageRanges('4-8', 5)).toMatchObject({ valid: false, indices: [] });
  });

  it('rejeita intervalos invertidos (início maior que fim)', () => {
    const res = parsePageRanges('5-2', 10);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('Intervalo invertido');
  });

  it('rejeita totalPages inválido (0, negativo, decimal ou NaN)', () => {
    for (const total of [0, -3, 2.5, Number.NaN]) {
      const res = parsePageRanges('1', total);
      expect(res.valid).toBe(false);
      expect(res.error).toBeTruthy();
    }
  });
});

describe('normalizeRotation', () => {
  it('normaliza ângulos positivos e voltas completas', () => {
    expect(normalizeRotation(0)).toBe(0);
    expect(normalizeRotation(90)).toBe(90);
    expect(normalizeRotation(180)).toBe(180);
    expect(normalizeRotation(270)).toBe(270);
    expect(normalizeRotation(360)).toBe(0);
    expect(normalizeRotation(450)).toBe(90);
    expect(normalizeRotation(540)).toBe(180);
    expect(normalizeRotation(720)).toBe(0);
  });

  it('normaliza ângulos negativos corretamente sem retornar -0', () => {
    expect(normalizeRotation(-90)).toBe(270);
    expect(normalizeRotation(-180)).toBe(180);
    expect(normalizeRotation(-270)).toBe(90);
    expect(normalizeRotation(-360)).toBe(0);
    expect(normalizeRotation(-450)).toBe(270);
    expect(Object.is(normalizeRotation(-0), 0)).toBe(true);
    expect(Object.is(normalizeRotation(-360), 0)).toBe(true);
  });

  it('arredonda para múltiplo de 90 e trata valores não finitos', () => {
    expect(normalizeRotation(89)).toBe(90);
    expect(normalizeRotation(-91)).toBe(270);
    expect(normalizeRotation(Number.NaN)).toBe(0);
    expect(normalizeRotation(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe('reorderList', () => {
  it('move item para frente e para trás sem mutar o array original', () => {
    const original = ['a', 'b', 'c', 'd'];
    expect(reorderList(original, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(reorderList(original, 3, 1)).toEqual(['a', 'd', 'b', 'c']);
    expect(original).toEqual(['a', 'b', 'c', 'd']);
  });

  it('retorna cópia rasa quando índices são iguais, inválidos ou fora dos limites', () => {
    const original = [1, 2, 3];
    expect(reorderList(original, 1, 1)).toEqual([1, 2, 3]);
    expect(reorderList(original, -1, 1)).toEqual([1, 2, 3]);
    expect(reorderList(original, 0, 5)).toEqual([1, 2, 3]);
    expect(reorderList(original, 0.5, 1)).toEqual([1, 2, 3]);
    expect(reorderList([], 0, 0)).toEqual([]);
    expect(reorderList(original, 1, 1)).not.toBe(original);
  });
});

describe('computeImagePlacement e resolvePdfPageDimensions', () => {
  it('centraliza imagem paisagem em página A4 retrato com margem', () => {
    const [pageW, pageH] = PDF_PAGE_SIZES.a4;
    const margin = PDF_MARGIN_PRESETS.small;
    const placement = computeImagePlacement(1600, 800, pageW, pageH, margin);

    const availW = pageW - 2 * margin;
    expect(placement.width).toBeCloseTo(availW, 4);
    expect(placement.height).toBeCloseTo(availW / 2, 4);
    expect(placement.x).toBeCloseTo(margin, 4);
    expect(placement.y).toBeCloseTo((pageH - placement.height) / 2, 4);
  });

  it('centraliza imagem retrato limitada pela altura em página A4', () => {
    const [pageW, pageH] = PDF_PAGE_SIZES.a4;
    const margin = PDF_MARGIN_PRESETS.medium;
    const placement = computeImagePlacement(500, 2000, pageW, pageH, margin);

    const availH = pageH - 2 * margin;
    expect(placement.height).toBeCloseTo(availH, 4);
    expect(placement.width).toBeCloseTo(availH / 4, 4);
    expect(placement.y).toBeCloseTo(margin, 4);
    expect(placement.x).toBeCloseTo((pageW - placement.width) / 2, 4);
  });

  it('ajusta exatamente quando proporções de página e imagem coincidem', () => {
    const placement = computeImagePlacement(100, 200, 120, 220, 10);
    expect(placement).toEqual({ x: 10, y: 10, width: 100, height: 200 });
  });

  it('retorna zeros para dimensões inválidas e limita margens excessivas', () => {
    expect(computeImagePlacement(0, 100, 500, 500, 10)).toEqual({
      x: 0,
      y: 0,
      width: 0,
      height: 0,
    });
    expect(computeImagePlacement(100, Number.NaN, 500, 500, 10)).toEqual({
      x: 0,
      y: 0,
      width: 0,
      height: 0,
    });

    const clamped = computeImagePlacement(100, 100, 100, 100, 500);
    expect(clamped.width).toBeGreaterThan(0);
    expect(clamped.height).toBeGreaterThan(0);
    expect(clamped.x).toBeGreaterThanOrEqual(0);
    expect(clamped.y).toBeGreaterThanOrEqual(0);
  });

  it('resolve dimensões de página para presets A4, Carta e Ajustar à imagem', () => {
    expect(resolvePdfPageDimensions(1920, 1080, 'a4', 'auto')).toEqual({
      width: PDF_PAGE_SIZES.a4[1],
      height: PDF_PAGE_SIZES.a4[0],
    });
    expect(resolvePdfPageDimensions(1080, 1920, 'a4', 'auto')).toEqual({
      width: PDF_PAGE_SIZES.a4[0],
      height: PDF_PAGE_SIZES.a4[1],
    });
    expect(resolvePdfPageDimensions(1000, 1000, 'letter', 'landscape')).toEqual({
      width: PDF_PAGE_SIZES.letter[1],
      height: PDF_PAGE_SIZES.letter[0],
    });
    expect(resolvePdfPageDimensions(800, 600, 'fit', 'portrait', 20)).toEqual({
      width: 840,
      height: 640,
    });
  });
});

describe('formatPageFilename e computeThumbnailScale', () => {
  it('aplica padding de zeros de acordo com o total de páginas', () => {
    expect(formatPageFilename('relatorio', 1, 9, 'pdf')).toBe('relatorio-pagina-01.pdf');
    expect(formatPageFilename('relatorio', 12, 120, '.PNG')).toBe('relatorio-pagina-012.png');
    expect(formatPageFilename('  ', 3, 5, '')).toBe('documento-pagina-03.pdf');
  });

  it('calcula escala de miniatura limitada entre 0.15 e 0.6', () => {
    expect(computeThumbnailScale(600, 800, 240)).toBeCloseTo(0.3, 5);
    expect(computeThumbnailScale(100, 100, 240)).toBe(0.6);
    expect(computeThumbnailScale(5000, 5000, 240)).toBe(0.15);
    expect(computeThumbnailScale(0, 100)).toBe(0.3);
  });
});

describe('helpers puros de organização de páginas', () => {
  it('cria, rotaciona, reordena, marca exclusão, restaura e gera plano de exportação', () => {
    const initial = createOrganizePages([0, -90, 180]);
    expect(initial).toEqual([
      { sourceIndex: 0, originalPageNumber: 1, initialRotation: 0, rotation: 0, deleted: false },
      { sourceIndex: 1, originalPageNumber: 2, initialRotation: 270, rotation: 270, deleted: false },
      { sourceIndex: 2, originalPageNumber: 3, initialRotation: 180, rotation: 180, deleted: false },
    ]);

    const rotatedOne = rotateOrganizePage(initial, 1, 90);
    expect(rotatedOne[1].rotation).toBe(0);

    const rotatedNegative = rotateOrganizePage(rotatedOne, 0, -90);
    expect(rotatedNegative[0].rotation).toBe(270);

    const moved = moveOrganizePage(rotatedNegative, 2, 0);
    expect(moved.map((p) => p.originalPageNumber)).toEqual([3, 1, 2]);

    const deleted = toggleDeleteOrganizePage(moved, 1);
    expect(deleted[1].deleted).toBe(true);

    const rotatedActive = rotateAllOrganizePages(deleted, 90);
    expect(rotatedActive[0].rotation).toBe(270);
    expect(rotatedActive[1].rotation).toBe(270); // página removida não foi girada
    expect(rotatedActive[2].rotation).toBe(90);

    const plan = buildExportPlan(rotatedActive);
    expect(plan).toEqual({
      valid: true,
      operations: [
        { sourceIndex: 2, rotation: 270 },
        { sourceIndex: 1, rotation: 90 },
      ],
    });

    const restored = resetOrganizePages(rotatedActive);
    expect(restored).toEqual(initial);
  });

  it('impede plano de exportação quando todas as páginas foram removidas', () => {
    let pages = createOrganizePages([0, 90]);
    pages = toggleDeleteOrganizePage(pages, 0);
    pages = toggleDeleteOrganizePage(pages, 1);

    const plan = buildExportPlan(pages);
    expect(plan.valid).toBe(false);
    expect(plan.operations).toEqual([]);
    expect(plan.error).toBeTruthy();
  });
});

describe('formatPdfError', () => {
  it('identifica PDF criptografado, PDF inválido e fallback genérico', () => {
    expect(formatPdfError(new EncryptedPDFError(), 'fallback')).toContain('criptografia');
    expect(formatPdfError(new Error('No PDF header found'), 'fallback')).toContain('não é um PDF válido');
    expect(formatPdfError('desconhecido', 'Erro padrão')).toBe('Erro padrão');
  });
});
