import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { applyAnnotationsToPdf, type PdfAnnotation } from './pdf-annotator';

describe('applyAnnotationsToPdf', () => {
  it('aplica anotações de texto, marca-texto, retângulo e desenho livre e gera um PDF válido', async () => {
    const src = await PDFDocument.create();
    src.addPage([600, 800]);
    const srcBytes = await src.save();

    const annotations: PdfAnnotation[] = [
      {
        id: 1,
        kind: 'text',
        page: 1,
        x: 0.1,
        y: 0.15,
        text: 'Aprovado em 2026',
        fontSize: 16,
        color: '#dc2626',
        bold: true,
      },
      {
        id: 2,
        kind: 'highlight',
        page: 1,
        x: 0.1,
        y: 0.25,
        w: 0.4,
        h: 0.05,
        color: '#facc15',
        opacity: 0.4,
      },
      {
        id: 3,
        kind: 'rect',
        page: 1,
        x: 0.2,
        y: 0.4,
        w: 0.3,
        h: 0.1,
        color: '#000000',
        filled: true,
        lineWidth: 2,
      },
      {
        id: 4,
        kind: 'draw',
        page: 1,
        points: [
          { x: 0.1, y: 0.6 },
          { x: 0.2, y: 0.65 },
          { x: 0.3, y: 0.62 },
        ],
        color: '#2563eb',
        lineWidth: 3,
      },
    ];

    const outBytes = await applyAnnotationsToPdf(srcBytes, annotations);
    expect(outBytes.byteLength).toBeGreaterThan(srcBytes.byteLength);

    const loaded = await PDFDocument.load(outBytes);
    expect(loaded.getPageCount()).toBe(1);
    const page = loaded.getPage(0);
    expect(page.getWidth()).toBe(600);
    expect(page.getHeight()).toBe(800);
  });

  it('ignora anotações em páginas inexistentes sem falhar', async () => {
    const src = await PDFDocument.create();
    src.addPage([400, 400]);
    const srcBytes = await src.save();

    const outBytes = await applyAnnotationsToPdf(srcBytes, [
      {
        id: 1,
        kind: 'text',
        page: 5,
        x: 0.5,
        y: 0.5,
        text: 'Fora do intervalo',
        fontSize: 12,
        color: '#000000',
        bold: false,
      },
    ]);

    const loaded = await PDFDocument.load(outBytes);
    expect(loaded.getPageCount()).toBe(1);
  });
});
