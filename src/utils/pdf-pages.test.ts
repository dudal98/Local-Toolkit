import { describe, expect, it } from 'vitest';
import { buildExportPlan, createOrganizePages, resetOrganizePages } from './pdf';
import {
  duplicateOrganizePage,
  inkRatio,
  interleaveOrder,
  isBlankPage,
  keepParity,
  markSourcesDeleted,
  organizePageKey,
  reverseOrganizePages,
} from './pdf-pages';

const order = (pages: ReturnType<typeof createOrganizePages>) => buildExportPlan(pages).operations.map((op) => op.sourceIndex);

describe('organizar páginas', () => {
  it('inverte a ordem sem mutar a entrada', () => {
    const pages = createOrganizePages([0, 90, 0]);
    const rev = reverseOrganizePages(pages);
    expect(order(rev)).toEqual([2, 1, 0]);
    expect(rev[1].rotation).toBe(90);
    expect(order(pages)).toEqual([0, 1, 2]);
  });

  it('duplica com chave única e o restaurar descarta as cópias', () => {
    let pages = createOrganizePages([0, 0]);
    pages = duplicateOrganizePage(pages, 0);
    pages = duplicateOrganizePage(pages, 0);
    expect(order(pages)).toEqual([0, 0, 0, 1]);
    expect(pages.map((p) => p.copy ?? 0)).toEqual([0, 2, 1, 0]);
    expect(new Set(pages.map(organizePageKey)).size).toBe(4);
    expect(order(resetOrganizePages(pages))).toEqual([0, 1]);
    expect(duplicateOrganizePage(pages, 99)).toHaveLength(4);
  });

  it('mantém só ímpares ou só pares pelo número original', () => {
    const pages = createOrganizePages([0, 0, 0, 0, 0]);
    expect(order(keepParity(pages, 'odd'))).toEqual([0, 2, 4]);
    expect(order(keepParity(pages, 'even'))).toEqual([1, 3]);
    expect(order(keepParity(reverseOrganizePages(pages), 'even'))).toEqual([3, 1]);
  });

  it('marca páginas de origem como removidas, incluindo cópias', () => {
    const pages = duplicateOrganizePage(createOrganizePages([0, 0, 0]), 1);
    expect(order(markSourcesDeleted(pages, [1]))).toEqual([0, 2]);
  });
});

describe('intercalar documentos', () => {
  it('alterna páginas e continua com o documento mais longo', () => {
    expect(interleaveOrder([3, 2])).toEqual([
      { doc: 0, page: 0 },
      { doc: 1, page: 0 },
      { doc: 0, page: 1 },
      { doc: 1, page: 1 },
      { doc: 0, page: 2 },
    ]);
  });
  it('lê o verso de trás para frente (digitalização frente e verso)', () => {
    expect(interleaveOrder([3, 3], [false, true]).map((r) => `${r.doc}:${r.page}`)).toEqual(['0:0', '1:2', '0:1', '1:1', '0:2', '1:0']);
  });
  it('sem documentos', () => {
    expect(interleaveOrder([])).toEqual([]);
  });
});

describe('página em branco', () => {
  const page = (w: number, h: number, dots: number, rgba: [number, number, number, number] = [0, 0, 0, 255]) => {
    const data = new Uint8ClampedArray(w * h * 4).fill(255);
    for (let i = 0; i < dots; i++) data.set(rgba, i * 4);
    return data;
  };
  it('branco puro e ruído leve contam como em branco', () => {
    expect(isBlankPage(page(100, 100, 0))).toBe(true);
    expect(isBlankPage(page(100, 100, 10))).toBe(true);
    expect(isBlankPage(page(100, 100, 10, [240, 240, 240, 255]))).toBe(true);
  });
  it('texto suficiente não é em branco', () => {
    expect(isBlankPage(page(100, 100, 300))).toBe(false);
    expect(inkRatio(page(10, 10, 5))).toBeCloseTo(0.05);
  });
  it('pixels transparentes contam como branco', () => {
    expect(inkRatio(page(10, 10, 50, [0, 0, 0, 0]))).toBe(0);
    expect(inkRatio(new Uint8ClampedArray(0))).toBe(0);
  });
});
