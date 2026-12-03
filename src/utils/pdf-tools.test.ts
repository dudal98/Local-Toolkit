import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts, degrees } from 'pdf-lib';
import {
  bookletOrder,
  bookletPdf,
  comparePdfTexts,
  compactPageList,
  detectPdfVersion,
  fillStampTemplate,
  flattenPdfForm,
  formatBates,
  inspectPdf,
  listFormFields,
  nUpCells,
  nUpGrid,
  nUpPdf,
  pageSizeName,
  readPdfMetadata,
  resizePdf,
  signPdf,
  stampPdf,
  textItemsToHtml,
  visualBox,
  visualToUser,
  writePdfMetadata,
  type StampOptions,
} from './pdf-tools';

const PNG_1X1 = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));

async function makePdf(pages: number, size: [number, number] = [595.28, 841.89], rotateFirst = 0): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.setTitle('Relatório secreto');
  doc.setAuthor('Fulano');
  for (let i = 0; i < pages; i++) {
    const p = doc.addPage(size);
    p.drawText(`Pagina ${i + 1}`, { x: 50, y: 700, size: 14, font });
    if (i === 0 && rotateFirst) p.setRotation(degrees(rotateFirst));
  }
  return doc.save();
}

describe('tamanhos e coordenadas', () => {
  it('reconhece formatos e compacta listas', () => {
    expect(pageSizeName(595, 842)).toBe('A4');
    expect(pageSizeName(842, 595)).toBe('A4');
    expect(pageSizeName(612, 792)).toBe('Carta (Letter)');
    expect(pageSizeName(500, 500)).toBeNull();
    expect(compactPageList([1, 2, 3, 5, 7, 8])).toBe('1–3, 5, 7–8');
    expect(detectPdfVersion(new TextEncoder().encode('%PDF-1.7\n'))).toBe('1.7');
  });
  it('converte pontos visuais conforme a rotação', async () => {
    const doc = await PDFDocument.create();
    const p = doc.addPage([600, 800]);
    p.setRotation(degrees(90));
    const v = visualBox(p);
    expect([v.width, v.height, v.rotation]).toEqual([800, 600, 90]);
    // Canto inferior esquerdo visual de uma página girada 90° é o canto inferior direito do PDF.
    expect(visualToUser(v, 0, 0)).toEqual({ x: 600, y: 0, rotate: 90 });
    p.setRotation(degrees(270));
    expect(visualToUser(visualBox(p), 0, 0)).toEqual({ x: 0, y: 800, rotate: 270 });
  });
});

describe('inspetor e metadados', () => {
  it('inspeciona um PDF', async () => {
    const doc = await PDFDocument.create();
    doc.setTitle('Teste');
    doc.addPage([595.28, 841.89]);
    doc.addPage([612, 792]).setRotation(degrees(90));
    const font = await doc.embedFont(StandardFonts.Helvetica);
    doc.getPage(0).drawText('oi', { font, x: 10, y: 10 });
    const png = await doc.embedPng(PNG_1X1);
    doc.getPage(0).drawImage(png, { x: 0, y: 0, width: 10, height: 10 });
    await doc.attach(new TextEncoder().encode('conteudo do anexo'), 'nota.txt', { mimeType: 'text/plain', description: 'Uma nota' });
    const info = await inspectPdf(await doc.save());
    expect(info.pageCount).toBe(2);
    expect(info.rotatedPages).toBe(1);
    expect(info.pageSizes.map((s) => s.name)).toEqual(['A4', 'Carta (Letter)']);
    expect(info.pageSizes[1]).toMatchObject({ width: 792, height: 612 });
    expect(info.fonts).toEqual([{ name: 'Helvetica', type: 'Type1', embedded: false, subset: false }]);
    expect(info.images[0]).toMatchObject({ width: 1, height: 1, colorSpace: 'DeviceRGB' });
    expect(info.attachments).toEqual([{ name: 'nota.txt', size: 17, description: 'Uma nota' }]);
    expect(info.metadata.find(([k]) => k === 'Título')?.[1]).toBe('Teste');
    expect(info.sizeBreakdown.reduce((s, x) => s + x.bytes, 0)).toBeGreaterThan(0);
  });
  it('edita e remove metadados', async () => {
    const src = await makePdf(1);
    const edited = await writePdfMetadata(src, { title: 'Novo', author: '', subject: 'Assunto', keywords: 'a, b', creator: '', producer: 'Eu' }, { strip: false, removeXmp: false });
    const m = await readPdfMetadata(edited);
    expect(m).toMatchObject({ title: 'Novo', author: 'Fulano', subject: 'Assunto', keywords: 'a b', producer: 'Eu' });
    const stripped = await readPdfMetadata(await writePdfMetadata(src, null, { strip: true, removeXmp: true }));
    expect(stripped).toMatchObject({ title: '', author: '', producer: '' });
    expect(stripped.created).toBeNull();
  });
});

describe('carimbos e formulários', () => {
  it('preenche modelos e Bates', () => {
    expect(formatBates('ABC', 7, 6)).toBe('ABC000007');
    expect(fillStampTemplate('Página {n} de {total} · {bates} · {data}', { n: 2, total: 9, date: new Date(2026, 11, 3), fileName: 'x.pdf', bates: 'B01' })).toBe('Página 2 de 9 · B01 · 03/12/2026');
  });
  it('carimba páginas, inclusive giradas', async () => {
    const o: StampOptions = { slots: { bc: 'Página {n} de {total}', tr: '{bates}' }, fontSize: 10, color: '#000000', marginMm: 10, bold: false, startNumber: 1, batesPrefix: 'DOC', batesStart: 1, batesDigits: 4, batesSuffix: '', fileName: 'a.pdf', date: new Date(), background: true };
    const out = await stampPdf(await makePdf(3, undefined, 90), o);
    const doc = await PDFDocument.load(out);
    expect(doc.getPageCount()).toBe(3);
    expect(out.length).toBeGreaterThan(1000);
  });
  it('lista e achata campos', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage();
    const form = doc.getForm();
    const tf = form.createTextField('nome');
    tf.setText('Maria');
    tf.addToPage(page, { x: 50, y: 700 });
    const cb = form.createCheckBox('aceito');
    cb.check();
    cb.addToPage(page, { x: 50, y: 650 });
    const bytes = await doc.save();
    expect(await listFormFields(bytes)).toEqual([
      { name: 'nome', type: 'TextField', value: 'Maria' },
      { name: 'aceito', type: 'CheckBox', value: 'marcado' },
    ]);
    const flat = await flattenPdfForm(bytes);
    expect(flat.fields).toBe(2);
    expect(await listFormFields(flat.bytes)).toEqual([]);
    await expect(flattenPdfForm(await makePdf(1))).rejects.toThrow();
  });
});

describe('imposição', () => {
  it('calcula grade e ordem de livreto', () => {
    expect(nUpGrid(2)).toEqual({ cols: 2, rows: 1, landscape: true });
    const cells = nUpCells(200, 100, 2, 1, 10, 10, 'horizontal');
    expect(cells).toEqual([{ x: 10, y: 10, width: 85, height: 80 }, { x: 105, y: 10, width: 85, height: 80 }]);
    const v = nUpCells(100, 200, 2, 2, 0, 0, 'vertical');
    expect(v[1]).toEqual({ x: 0, y: 0, width: 50, height: 100 });
    expect(bookletOrder(8)).toEqual([[7, 0], [1, 6], [5, 2], [3, 4]]);
    expect(bookletOrder(5)).toHaveLength(4);
  });
  it('gera N por folha, livreto e redimensiona', async () => {
    const src = await makePdf(5, [612, 792], 90);
    const nup = await PDFDocument.load(await nUpPdf(src, { perSheet: 4, sheet: 'a4', order: 'horizontal', marginMm: 5, gapMm: 3, borders: true }));
    expect(nup.getPageCount()).toBe(2);
    const book = await PDFDocument.load(await bookletPdf(src, { sheet: 'a4', marginMm: 5, gutterMm: 5 }));
    expect(book.getPageCount()).toBe(4);
    expect(book.getPage(0).getSize().width).toBeGreaterThan(book.getPage(0).getSize().height);
    const resized = await PDFDocument.load(await resizePdf(src, { mode: 'size', size: 'a4', customWmm: 0, customHmm: 0, matchOrientation: true, top: 0, right: 0, bottom: 0, left: 0, scaleContent: true }));
    // A 1ª página estava girada (paisagem visual): continua paisagem.
    expect(resized.getPage(0).getSize().width).toBeCloseTo(841.89, 1);
    expect(resized.getPage(1).getSize().width).toBeCloseTo(595.28, 1);
    const margins = await PDFDocument.load(await resizePdf(src, { mode: 'margins', size: 'a4', customWmm: 0, customHmm: 0, matchOrientation: false, top: 10, right: 10, bottom: 10, left: 10, scaleContent: false }));
    expect(margins.getPage(1).getSize().width).toBeCloseTo(612 + 20 * (72 / 25.4), 1);
  });
  it('assina com imagem', async () => {
    const out = await signPdf(await makePdf(2), PNG_1X1, [{ pageIndex: 1, fx: 0.6, fy: 0.8, fw: 0.3, fh: 0.08 }], { text: 'Assinado em 03/12/2026', fontSize: 8 });
    expect((await PDFDocument.load(out)).getPageCount()).toBe(2);
    await expect(signPdf(await makePdf(1), PNG_1X1, [])).rejects.toThrow();
  });
});

describe('comparar e converter texto', () => {
  it('compara páginas por palavra', () => {
    const r = comparePdfTexts(['o contrato vale por um ano', 'igual'], ['o contrato vale por dois anos', 'igual', 'nova página']);
    expect(r.changedPages).toBe(2);
    expect(r.pages[0].added).toBe(2);
    expect(r.pages[0].removed).toBe(2);
    expect(r.pages[1].changed).toBe(false);
    expect(r.pages[2].added).toBe(2);
  });
  it('monta HTML com títulos e parágrafos', () => {
    const page = [
      { str: 'Relatório Anual', height: 24, y: 800, hasEOL: true },
      { str: 'Primeira linha do', height: 11, y: 760, hasEOL: true },
      { str: 'parágrafo.', height: 11, y: 747, hasEOL: true },
      { str: 'Segundo parágrafo <b>', height: 11, y: 700, hasEOL: true },
    ];
    const r = textItemsToHtml([page], 'Teste');
    expect(r.body).toContain('<h1>Relatório Anual</h1>');
    expect(r.body).toContain('<p>Primeira linha do parágrafo.</p>');
    expect(r.body).toContain('<p>Segundo parágrafo &lt;b&gt;</p>');
    expect(r.markdown.startsWith('# Relatório Anual')).toBe(true);
    expect(r.html).toContain('<title>Teste</title>');
  });
  it('acha o corpo pelo volume de texto, mesmo com muitos títulos', () => {
    const pages = [1, 2, 3].map((n) => [
      { str: `Capítulo ${n}`, height: 24, y: 800, hasEOL: true },
      { str: 'Um parágrafo de corpo de texto bem mais longo que o título.', height: 11, y: 760, hasEOL: true },
    ]);
    const r = textItemsToHtml(pages);
    expect(r.body).toContain('<h1>Capítulo 2</h1>');
    expect(r.body).toContain('<p>Um parágrafo');
  });
});
