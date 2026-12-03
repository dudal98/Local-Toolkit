import { describe, expect, it } from 'vitest';
import { analyzeFolder, buildTree, compareBytes, DEFAULT_RENAME_RULES, groupDuplicates, hexWindow, planRenames, renameOne, sanitizeFileName, sizesWithCollisions, splitFileName } from './file-tools';
import { buildBrutalCss, buildNeumorphismCss, buildTextShadow, computeGrid, goldenRatio, pixelsForPrint, printSize, pxToRem, pxToViewport, screenPpi, shadeHex, spacingScale } from './design-calc';
import { formatHashtags, generatePins, hasSequence, measure, pinEntropyBits, pinIssues, splitThread, suggestHashtags, toHashtag } from './social-text';

const R = DEFAULT_RENAME_RULES;

describe('renomear em lote', () => {
  it('separa nome e extensão', () => {
    expect(splitFileName('foto.final.JPG')).toEqual({ base: 'foto.final', ext: 'JPG' });
    expect(splitFileName('.gitignore')).toEqual({ base: '.gitignore', ext: '' });
    expect(splitFileName('README')).toEqual({ base: 'README', ext: '' });
  });
  it('aplica localizar, caixa, numeração e extensão', () => {
    expect(renameOne('IMG_001.JPG', 0, { ...R, find: 'img_', replace: 'Viagem ' })).toBe('Viagem 001.JPG');
    expect(renameOne('Férias na Praia.jpg', 4, { ...R, nameCase: 'slug', numbering: true, padding: 3, start: 1 })).toBe('ferias-na-praia-005.jpg');
    expect(renameOne('a.PNG', 0, { ...R, template: 'foto_{n}', start: 7, padding: 2, extension: 'lower' })).toBe('foto_07.png');
    expect(renameOne('relatorio.txt', 0, { ...R, prefix: '2026-', extension: 'custom', customExtension: '.md' })).toBe('2026-relatorio.md');
    expect(renameOne('x1y22.txt', 0, { ...R, find: '\\d+', replace: '#', useRegex: true })).toBe('x#y#.txt');
  });
  it('limpa caracteres proibidos e resolve conflitos', () => {
    expect(sanitizeFileName('a:b?c.')).toBe('a_b_c');
    const plan = planRenames(['a.txt', 'b.txt', 'C.txt'], { ...R, template: 'arquivo' });
    expect(plan.map((p) => p.renamed)).toEqual(['arquivo.txt', 'arquivo (2).txt', 'arquivo (3).txt']);
    expect(plan[1].conflict).toBe(true);
    expect(() => renameOne('a', 0, { ...R, find: '(', useRegex: true })).toThrow();
  });
});

describe('duplicados, comparação e pasta', () => {
  it('agrupa por tamanho e hash', () => {
    const groups = groupDuplicates([
      { path: 'a/1.jpg', size: 100, hash: 'aa' },
      { path: 'b/1.jpg', size: 100, hash: 'aa' },
      { path: 'c.jpg', size: 100, hash: 'bb' },
      { path: 'd.txt', size: 5, hash: 'cc' },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ files: ['a/1.jpg', 'b/1.jpg'], wasted: 100 });
    expect([...sizesWithCollisions([1, 2, 2, 3, 3, 3])].sort()).toEqual([2, 3]);
  });
  it('compara bytes e acha trechos diferentes', () => {
    const a = new Uint8Array([1, 2, 3, 4, 5, 6]);
    const b = new Uint8Array([1, 9, 9, 4, 5, 7, 8]);
    const r = compareBytes(a, b);
    expect(r).toMatchObject({ identical: false, firstDiff: 1, differentBytes: 3, ranges: [{ start: 1, end: 2 }, { start: 5, end: 5 }] });
    expect(compareBytes(a, a.slice()).identical).toBe(true);
    expect(compareBytes(a, a.slice(0, 4)).firstDiff).toBe(4);
    expect(hexWindow(a, b, 1)[0].b[6]).toBe(8);
  });
  it('resume uma pasta', () => {
    const r = analyzeFolder([
      { path: 'proj/src/a.ts', size: 300, lastModified: 2 },
      { path: 'proj/src/b.ts', size: 100, lastModified: 5 },
      { path: 'proj/README.md', size: 0, lastModified: 1 },
      { path: 'proj/.git/HEAD', size: 20 },
    ]);
    expect(r.totalSize).toBe(420);
    expect(r.byExtension[0]).toEqual({ ext: 'ts', count: 2, size: 400 });
    expect(r.byFolder.map((f) => f.folder)).toEqual(['src', '.git', '(raiz)']);
    expect(r.emptyFiles).toEqual(['proj/README.md']);
    expect(r.hidden).toBe(1);
    expect(r.folders).toBe(3);
    expect(r.newest?.path).toBe('proj/src/b.ts');
    expect(buildTree([{ path: 'p/a/b.txt', size: 3 }]).children.get('p')?.children.get('a')?.size).toBe(3);
  });
});

describe('design', () => {
  it('gera CSS de efeitos', () => {
    expect(buildTextShadow([{ x: 2, y: 2, blur: 4, color: '#000000', opacity: 0.5 }])).toBe('2px 2px 4px rgba(0, 0, 0, 0.5)');
    expect(shadeHex('#808080', 1)).toBe('#ffffff');
    expect(shadeHex('#808080', -1)).toBe('#000000');
    const neu = buildNeumorphismCss({ color: '#e0e0e0', size: 200, radius: 30, distance: 10, blur: 20, intensity: 0.15, shape: 'pressed', light: 0 });
    expect(neu).toContain('inset 10px 10px 20px');
    expect(neu).toContain('inset -10px -10px 20px #ffffff');
    expect(neu).toContain('inset 10px 10px 20px #bebebe');
    expect(buildBrutalCss({ background: '#fde047', border: '#000', borderWidth: 3, shadowX: 6, shadowY: 6, shadowColor: '#000', radius: 0 })).toContain('box-shadow: 6px 6px 0 0 #000;');
  });
  it('calcula unidades, grid e proporção áurea', () => {
    expect(pxToRem(24)).toBe(1.5);
    expect(pxToViewport(192, 1920)).toBe(10);
    const g = computeGrid(1200, 12, 24);
    expect(g.columnWidth).toBe(78);
    expect(g.spans[11].width).toBe(1200);
    expect(() => computeGrid(100, 12, 24)).toThrow();
    expect(goldenRatio(100).larger).toBe(161.8);
    expect(spacingScale(8, 'linear').map((s) => s.px).slice(0, 6)).toEqual([2, 4, 6, 8, 16, 24]);
    expect(spacingScale(16, 'ratio', 2)[3].px).toBe(16);
  });
  it('calcula DPI e PPI', () => {
    expect(printSize(3000, 2000, 300)).toMatchObject({ widthIn: 10, widthCm: 25.4 });
    expect(pixelsForPrint(10, 15, 300)).toMatchObject({ width: 1181, height: 1772 });
    expect(screenPpi(1920, 1080, 24).ppi).toBe(91.8);
  });
});

describe('redes sociais e PIN', () => {
  it('divide threads respeitando o limite', () => {
    const text = 'Primeira frase curta. ' + 'Palavra '.repeat(80) + 'fim.';
    const parts = splitThread(text, { limit: 100, weighted: false, numbering: 'slash', respectBlankLines: true, breakMarker: '' });
    expect(parts.length).toBeGreaterThan(3);
    for (const p of parts) expect(measure(p, false)).toBeLessThanOrEqual(100);
    expect(parts[0].startsWith('Primeira frase curta.')).toBe(true);
    expect(parts[parts.length - 1].endsWith(`${parts.length}/${parts.length}`)).toBe(true);
    expect(splitThread('A\n\nB', { limit: 280, weighted: true, numbering: 'none', respectBlankLines: true, breakMarker: '' })).toEqual(['A', 'B']);
    expect(splitThread('A --- B', { limit: 280, weighted: true, numbering: 'none', respectBlankLines: false, breakMarker: '---' })).toEqual(['A', 'B']);
  });
  it('formata hashtags', () => {
    expect(toHashtag('marketing digital', 'pascal', false)).toBe('#MarketingDigital');
    expect(toHashtag('São Paulo', 'camel', true)).toBe('#saoPaulo');
    expect(toHashtag('2026', 'lower', false)).toBe('');
    const r = formatHashtags('viagem, Viagem\nfotografia de rua', { style: 'lower', removeAccents: false, dedupe: true, max: 0, separator: 'space' });
    expect(r.text).toBe('#viagem #fotografiaderua');
    expect(suggestHashtags('café café café torrado torrado moído', 2)).toEqual(['#café', '#torrado']);
  });
  it('gera PINs seguros', () => {
    expect(hasSequence('4123')).toBe(true);
    expect(hasSequence('4193')).toBe(false);
    expect(pinIssues('1234')).toContain('está entre os PINs mais usados');
    expect(pinIssues('2512')).toContain('parece uma data (DDMM)');
    const pins = generatePins({ length: 6, count: 50, noRepeatedDigits: true, noSequences: true, avoidCommon: true, noAdjacentRepeat: true });
    expect(pins).toHaveLength(50);
    for (const p of pins) {
      expect(p).toMatch(/^\d{6}$/);
      expect(new Set(p).size).toBe(6);
      expect(hasSequence(p)).toBe(false);
    }
    expect(pinEntropyBits(4, false)).toBe(13.3);
    expect(() => generatePins({ length: 11, count: 1, noRepeatedDigits: true, noSequences: false, avoidCommon: false, noAdjacentRepeat: false })).toThrow();
  });
});
