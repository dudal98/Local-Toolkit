import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import {
  addTextWatermark,
  applyScanFilter,
  applyVectorOverlays,
  computeTextStats,
  cropPdfMargins,
  formatMinutes,
  hasEncryptDictionary,
  inlineRuns,
  isPdfEncrypted,
  markdownToPdf,
  overlayToPdfRect,
  replacePagesWithImages,
  wrapRuns,
} from './pdf-edit';
import { Lexer, type Tokens } from 'marked';

async function makePdf(pages: number, text = 'Texto da pagina'): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pages; i++) {
    const p = doc.addPage([600, 800]);
    p.drawText(`${text} ${i + 1}`, { x: 50, y: 700, size: 14, font });
  }
  return doc.save();
}

// PNG 1x1 vermelho válido
const PNG_1X1 = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg=='),
  (c) => c.charCodeAt(0),
);

describe('pdf-edit: watermark & crop', () => {
  it('watermarks only the selected pages and keeps page count', async () => {
    const out = await addTextWatermark(await makePdf(3), {
      text: 'CONFIDENCIAL — não copiar',
      fontSize: 48,
      opacity: 0.3,
      color: '#cc0000',
      layout: 'diagonal',
      bold: true,
      pageIndices: [0, 2],
    });
    const doc = await PDFDocument.load(out);
    expect(doc.getPageCount()).toBe(3);
    expect(out.length).toBeGreaterThan((await makePdf(3)).length);
  });

  it('rejects empty watermark text', async () => {
    await expect(
      addTextWatermark(await makePdf(1), { text: '  ', fontSize: 20, opacity: 1, color: '#000000', layout: 'center', bold: false }),
    ).rejects.toThrow();
  });

  it('sets CropBox from margins', async () => {
    const out = await cropPdfMargins(await makePdf(2), { top: 40, right: 50, bottom: 40, left: 50 }, [0]);
    const doc = await PDFDocument.load(out);
    expect(doc.getPage(0).getCropBox()).toEqual({ x: 50, y: 40, width: 500, height: 720 });
    expect(doc.getPage(1).getCropBox()).toEqual({ x: 0, y: 0, width: 600, height: 800 });
    await expect(cropPdfMargins(await makePdf(1), { top: 400, right: 0, bottom: 400, left: 0 })).rejects.toThrow();
  });
});

describe('pdf-edit: text stats', () => {
  it('counts words, sentences, paragraphs and top words', () => {
    const s = computeTextStats('Contrato de serviço. O contrato vale por um ano!\n\nAssinatura do contrato.');
    expect(s.words).toBe(12);
    expect(s.sentences).toBe(3);
    expect(s.paragraphs).toBe(2);
    expect(s.topWords[0]).toEqual({ word: 'contrato', count: 3 });
    expect(s.topWords.some((w) => w.word === 'por')).toBe(false);
  });

  it('formats reading time', () => {
    expect(formatMinutes(0.5)).toBe('30 s');
    expect(formatMinutes(75)).toBe('1 h 15 min');
  });
});

describe('pdf-edit: markdown to pdf', () => {
  it('renders all block types into a valid multi-page PDF', async () => {
    const md = [
      '# Título',
      'Parágrafo com **negrito**, _itálico_, `código` e [link](https://exemplo.local) → seta.',
      '- item 1',
      '- [x] tarefa',
      '1. primeiro',
      '> citação',
      '```js\nconst a = 1;\n```',
      '| A | B |\n|---|---|\n| 1 | 2 |',
      '---',
      ...Array.from({ length: 80 }, (_, i) => `Linha ${i} com bastante texto para forçar quebra de página.`),
    ].join('\n\n');
    const out = await markdownToPdf(md, { pageSize: 'a4', fontSize: 11, marginMm: 20, title: 'Teste', pageNumbers: true });
    const doc = await PDFDocument.load(out);
    expect(doc.getPageCount()).toBeGreaterThan(1);
    expect(doc.getTitle()).toBe('Teste');
    expect(doc.getPage(0).getSize().width).toBeCloseTo(595.28, 1);
  });
});

describe('pdf-edit: rasterized redaction & overlays', () => {
  it('replaces selected pages with images and keeps others', async () => {
    const out = await replacePagesWithImages(await makePdf(3), [{ index: 1, bytes: PNG_1X1, format: 'png' }]);
    const doc = await PDFDocument.load(out);
    expect(doc.getPageCount()).toBe(3);
    expect(doc.getPage(1).getSize()).toEqual({ width: 600, height: 800 });
  });

  it('maps normalized overlay rects to PDF coordinates', () => {
    expect(overlayToPdfRect({ x: 0.1, y: 0.1, width: 0.5, height: 0.25 }, { x: 0, y: 0, width: 600, height: 800 })).toEqual({
      x: 60,
      y: 520,
      width: 300,
      height: 200,
    });
  });

  it('applies vector overlays and ignores redact entries', async () => {
    const out = await applyVectorOverlays(await makePdf(1), [
      { id: 'a', page: 0, kind: 'text', x: 0.1, y: 0.1, width: 0.5, height: 0.1, text: 'Olá', fontSize: 12 },
      { id: 'b', page: 0, kind: 'highlight', x: 0.1, y: 0.3, width: 0.5, height: 0.05 },
      { id: 'c', page: 0, kind: 'whiteout', x: 0.1, y: 0.5, width: 0.5, height: 0.05 },
      { id: 'd', page: 0, kind: 'redact', x: 0.1, y: 0.7, width: 0.5, height: 0.05 },
      { id: 'e', page: 5, kind: 'text', x: 0, y: 0, width: 1, height: 1, text: 'fora' },
    ]);
    expect((await PDFDocument.load(out)).getPageCount()).toBe(1);
  });

  it('detects unencrypted PDFs', async () => {
    expect(await isPdfEncrypted(await makePdf(1))).toBe(false);
  });

  it('falls back to the /Encrypt entry when pdf-lib cannot parse the file', async () => {
    const enc = (t: string) => new TextEncoder().encode(t);
    const broken = enc('%PDF-1.7\n1 0 obj <</Type/XRef/Encrypt 5 0 R/Size 6>> stream\nxx\nendstream\n%%EOF');
    expect(hasEncryptDictionary(broken)).toBe(true);
    expect(hasEncryptDictionary(await makePdf(1))).toBe(false);
    expect(hasEncryptDictionary(enc('/EncryptMetadata false'))).toBe(false);
    expect(await isPdfEncrypted(broken)).toBe(true);
    await expect(isPdfEncrypted(enc('não é um pdf'))).rejects.toThrow();
  });
});

describe('pdf-edit: scan filters', () => {
  it('stretches contrast and thresholds to black & white', () => {
    const data = new Uint8ClampedArray([100, 100, 100, 255, 150, 150, 150, 255, 200, 200, 200, 255]);
    const bw = { data: data.slice(), width: 3, height: 1 };
    applyScanFilter(bw, 'bw', 100); // 150 → 127,5 após esticar
    expect([bw.data[0], bw.data[4], bw.data[8]]).toEqual([0, 255, 255]);
    const gray = { data: data.slice(), width: 3, height: 1 };
    applyScanFilter(gray, 'grayscale');
    expect([gray.data[0], gray.data[8]]).toEqual([0, 255]);
    const color = { data: data.slice(), width: 3, height: 1 };
    applyScanFilter(color, 'color');
    expect(Array.from(color.data)).toEqual(Array.from(data));
  });
});

describe('pdf-edit: Markdown com estilo', () => {
  const para = (md: string) => (new Lexer({ gfm: true }).lex(md)[0] as Tokens.Paragraph).tokens;

  it('mantém negrito, itálico, código, riscado e link', () => {
    const runs = inlineRuns(para('Feito **100% no navegador**, *rápido*, `npm i`, ~~velho~~ e [site](http://a).'), '');
    const styled = (text: string) => runs.find((r) => r.text === text)?.style;
    expect(styled('100% no navegador')).toEqual({ bold: true });
    expect(styled('rápido')).toEqual({ italic: true });
    expect(styled('npm i')).toEqual({ code: true });
    expect(styled('velho')).toEqual({ strike: true });
    expect(styled('site')).toEqual({ link: true });
    expect(runs.map((r) => r.text).join('')).toBe('Feito 100% no navegador, rápido, npm i, velho e site.');
  });

  it('negrito dentro de itálico vira negrito itálico', () => {
    const runs = inlineRuns(para('*a **b** c*'), '');
    expect(runs.find((r) => r.text === 'b')?.style).toEqual({ italic: true, bold: true });
  });

  it('quebra linhas sem separar a palavra que muda de estilo no meio', () => {
    const measure = (t: string) => t.length;
    const lines = wrapRuns(
      [
        { text: 'gerado ', style: {} },
        { text: 'no navegador', style: { bold: true } },
        { text: ', sem enviar', style: {} },
      ],
      13,
      measure,
    );
    const text = lines.map((l) => l.map((r) => r.text).join(''));
    expect(text).toEqual(['gerado no', 'navegador,', 'sem enviar']);
    expect(lines[1]).toEqual([
      { text: 'navegador', style: { bold: true } },
      { text: ',', style: {} },
    ]);
  });

  it('corta palavra maior que a linha e respeita quebra manual', () => {
    const lines = wrapRuns([{ text: 'abcdefghij\nxy', style: {} }], 4, (t) => t.length);
    expect(lines.map((l) => l.map((r) => r.text).join(''))).toEqual(['abcd', 'efgh', 'ij', 'xy']);
  });
});
