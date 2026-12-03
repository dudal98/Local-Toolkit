/**
 * Colagem de fotos: modelos descritos como "áreas" (igual ao grid-template-areas
 * do CSS). Cada letra é uma foto e precisa formar um retângulo.
 */

export interface FracRect {
  col: number;
  row: number;
  cols: number;
  rows: number;
}

export interface CollageLayout {
  id: string;
  areas: readonly string[];
}

export interface PxRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const FORMATS: ReadonlyArray<{ id: string; label: string; width: number; height: number }> = [
  { id: 'square', label: 'Quadrado 1:1', width: 1080, height: 1080 },
  { id: 'feed', label: 'Feed 4:5', width: 1080, height: 1350 },
  { id: 'story', label: 'Stories 9:16', width: 1080, height: 1920 },
  { id: 'wide', label: 'Paisagem 16:9', width: 1920, height: 1080 },
  { id: 'photo', label: 'Foto 3:2', width: 1800, height: 1200 },
  { id: 'a4', label: 'A4 retrato', width: 2480, height: 3508 },
];

const L = (id: string, ...areas: string[]): CollageLayout => ({ id, areas });

export const LAYOUTS: readonly CollageLayout[] = [
  L('1', 'a'),
  L('2h', 'ab'),
  L('2v', 'a', 'b'),
  L('2big', 'aab'),
  L('3cols', 'abc'),
  L('3rows', 'a', 'b', 'c'),
  L('3left', 'ab', 'ac'),
  L('3top', 'aa', 'bc'),
  L('4grid', 'ab', 'cd'),
  L('4top', 'aaa', 'bcd'),
  L('4left', 'ab', 'ac', 'ad'),
  L('5', 'aab', 'aac', 'dde'),
  L('5mix', 'aabb', 'cdde'),
  L('6grid', 'abc', 'def'),
  L('6big', 'aab', 'aac', 'def'),
  L('7', 'aabc', 'aade', 'fghh'),
  L('8', 'aabc', 'aade', 'fghi'),
  L('9grid', 'abc', 'def', 'ghi'),
  L('10', 'aabc', 'aade', 'fghi', 'jjjj'),
  L('12grid', 'abcd', 'efgh', 'ijkl'),
  L('16grid', 'abcd', 'efgh', 'ijkl', 'mnop'),
];

/** Converte as áreas em retângulos na grade, na ordem das letras. Erra se uma letra não for retângulo. */
export function parseAreas(areas: readonly string[]): FracRect[] {
  const rows = areas.length;
  const cols = areas[0]?.length ?? 0;
  if (!rows || !cols || areas.some((r) => r.length !== cols)) throw new Error('Linhas de tamanhos diferentes.');
  const seen = new Map<string, { c0: number; r0: number; c1: number; r1: number; n: number }>();
  areas.forEach((line, r) =>
    [...line].forEach((ch, c) => {
      const b = seen.get(ch);
      if (!b) seen.set(ch, { c0: c, r0: r, c1: c, r1: r, n: 1 });
      else {
        b.c0 = Math.min(b.c0, c);
        b.r0 = Math.min(b.r0, r);
        b.c1 = Math.max(b.c1, c);
        b.r1 = Math.max(b.r1, r);
        b.n++;
      }
    }),
  );
  return [...seen.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([ch, b]) => {
      const w = b.c1 - b.c0 + 1;
      const h = b.r1 - b.r0 + 1;
      if (w * h !== b.n) throw new Error(`A área "${ch}" não é um retângulo.`);
      return { col: b.c0, row: b.r0, cols: w, rows: h };
    });
}

export function layoutSize(layout: CollageLayout): { cols: number; rows: number } {
  return { cols: layout.areas[0].length, rows: layout.areas.length };
}

export function layoutCount(layout: CollageLayout): number {
  return parseAreas(layout.areas).length;
}

/** Modelo padrão para N fotos (o primeiro que comporta todas). */
export function defaultLayoutFor(count: number): CollageLayout {
  return LAYOUTS.find((l) => layoutCount(l) >= count) ?? LAYOUTS[LAYOUTS.length - 1];
}

/** Posição em pixels de cada célula, com espaçamento entre fotos e margem externa. */
export function computeCells(layout: CollageLayout, width: number, height: number, gap: number, padding: number): PxRect[] {
  const { cols, rows } = layoutSize(layout);
  const colW = (width - 2 * padding - (cols - 1) * gap) / cols;
  const rowH = (height - 2 * padding - (rows - 1) * gap) / rows;
  if (colW <= 1 || rowH <= 1) throw new Error('Espaçamento grande demais para este tamanho.');
  return parseAreas(layout.areas).map((f) => ({
    x: padding + f.col * (colW + gap),
    y: padding + f.row * (rowH + gap),
    width: f.cols * colW + (f.cols - 1) * gap,
    height: f.rows * rowH + (f.rows - 1) * gap,
  }));
}

export interface CellView {
  /** 1 = preenche a célula; maior que 1 aproxima. */
  zoom: number;
  /** Deslocamento de -1 a 1 em cada eixo (0 = centralizado). */
  panX: number;
  panY: number;
}

export const DEFAULT_VIEW: CellView = { zoom: 1, panX: 0, panY: 0 };

/** Recorte da foto original que preenche a célula (cobre tudo, sem distorcer). */
export function coverSource(imgW: number, imgH: number, box: { width: number; height: number }, view: CellView = DEFAULT_VIEW): PxRect {
  const scale = Math.max(box.width / imgW, box.height / imgH) * Math.max(1, view.zoom);
  const width = Math.min(imgW, box.width / scale);
  const height = Math.min(imgH, box.height / scale);
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  return {
    x: ((imgW - width) * (1 + clamp(view.panX))) / 2,
    y: ((imgH - height) * (1 + clamp(view.panY))) / 2,
    width,
    height,
  };
}

/** Quanto o pan muda ao arrastar `dx` pixels de tela numa célula (arrastar move a foto junto com o mouse). */
export function panDelta(imgW: number, imgH: number, box: { width: number; height: number }, view: CellView, dx: number, dy: number): CellView {
  const src = coverSource(imgW, imgH, box, view);
  const sx = src.width / box.width;
  const freeX = imgW - src.width;
  const freeY = imgH - src.height;
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  return {
    ...view,
    panX: freeX > 0 ? clamp(view.panX - (2 * dx * sx) / freeX) : 0,
    panY: freeY > 0 ? clamp(view.panY - (2 * dy * sx) / freeY) : 0,
  };
}

export function cellAt(cells: readonly PxRect[], x: number, y: number): number {
  return cells.findIndex((c) => x >= c.x && x <= c.x + c.width && y >= c.y && y <= c.y + c.height);
}
