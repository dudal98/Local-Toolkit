import { describe, expect, it } from 'vitest';
import { LAYOUTS, cellAt, computeCells, coverSource, defaultLayoutFor, layoutCount, panDelta, parseAreas } from './collage';

describe('colagem: modelos', () => {
  it('todos os modelos são válidos e têm ids únicos', () => {
    for (const l of LAYOUTS) expect(() => parseAreas(l.areas), l.id).not.toThrow();
    expect(new Set(LAYOUTS.map((l) => l.id)).size).toBe(LAYOUTS.length);
  });
  it('lê áreas na ordem das letras', () => {
    expect(parseAreas(['aab', 'aac'])).toEqual([
      { col: 0, row: 0, cols: 2, rows: 2 },
      { col: 2, row: 0, cols: 1, rows: 1 },
      { col: 2, row: 1, cols: 1, rows: 1 },
    ]);
  });
  it('recusa área que não é retângulo', () => {
    expect(() => parseAreas(['ab', 'ba'])).toThrow();
  });
  it('modelo padrão comporta as fotos', () => {
    for (const n of [1, 2, 3, 5, 7, 9, 11, 16]) expect(layoutCount(defaultLayoutFor(n))).toBeGreaterThanOrEqual(n);
  });
});

describe('colagem: posições', () => {
  it('células respeitam margem e espaçamento', () => {
    const cells = computeCells({ id: 't', areas: ['ab'] }, 1000, 500, 20, 10);
    expect(cells[0]).toEqual({ x: 10, y: 10, width: 480, height: 480 });
    expect(cells[1].x).toBe(510);
    expect(cells[1].x + cells[1].width).toBe(990);
    expect(cellAt(cells, 600, 100)).toBe(1);
    expect(cellAt(cells, 500, 100)).toBe(-1);
  });
  it('recorte cobre a célula sem distorcer', () => {
    const src = coverSource(4000, 3000, { width: 500, height: 500 });
    expect(src.width).toBe(3000);
    expect(src.height).toBe(3000);
    expect(src.x).toBe(500);
    const left = coverSource(4000, 3000, { width: 500, height: 500 }, { zoom: 1, panX: -1, panY: 0 });
    expect(left.x).toBe(0);
    const zoomed = coverSource(4000, 3000, { width: 500, height: 500 }, { zoom: 2, panX: 0, panY: 0 });
    expect(zoomed.width).toBe(1500);
  });
  it('arrastar para a direita mostra mais da esquerda', () => {
    const v = panDelta(4000, 3000, { width: 500, height: 500 }, { zoom: 1, panX: 0, panY: 0 }, 50, 0);
    expect(v.panX).toBeLessThan(0);
    expect(v.panY).toBe(0);
  });
});
