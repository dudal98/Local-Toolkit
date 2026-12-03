/**
 * Anotações vetoriais (texto, marca-texto, formas, desenho livre e imagens)
 * gravadas nativamente no PDF com pdf-lib usando coordenadas normalizadas [0..1].
 */
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { hexToRgb } from './pixel-filters';

export type AnnotationBase = {
  id: number;
  page: number; // 1-based
};

export type PdfAnnotation =
  | (AnnotationBase & {
      kind: 'text';
      x: number;
      y: number;
      text: string;
      fontSize: number;
      color: string;
      bold: boolean;
    })
  | (AnnotationBase & {
      kind: 'highlight';
      x: number;
      y: number;
      w: number;
      h: number;
      color: string;
      opacity: number;
    })
  | (AnnotationBase & {
      kind: 'rect';
      x: number;
      y: number;
      w: number;
      h: number;
      color: string;
      filled: boolean;
      lineWidth: number;
    })
  | (AnnotationBase & {
      kind: 'draw';
      points: Array<{ x: number; y: number }>;
      color: string;
      lineWidth: number;
    })
  | (AnnotationBase & {
      kind: 'image';
      x: number;
      y: number;
      w: number;
      h: number;
      pngBytes: Uint8Array;
    });

function toPdfRgb(hex: string) {
  const [r, g, b] = hexToRgb(hex);
  return rgb(r / 255, g / 255, b / 255);
}

/** Grava todas as anotações nas respectivas páginas do PDF sem rasterizar o documento. */
export async function applyAnnotationsToPdf(
  pdfBytes: Uint8Array,
  annotations: readonly PdfAnnotation[],
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages = doc.getPages();

  for (const ann of annotations) {
    const page = pages[ann.page - 1];
    if (!page) continue;
    const { width, height } = page.getSize();

    if (ann.kind === 'text') {
      const font = ann.bold ? fontBold : fontRegular;
      const lines = ann.text.split(/\r?\n/);
      const color = toPdfRgb(ann.color);
      const lineHeight = ann.fontSize * 1.2;
      lines.forEach((line, idx) => {
        if (!line) return;
        const px = ann.x * width;
        const py = height - ann.y * height - ann.fontSize - idx * lineHeight;
        page.drawText(line, { x: px, y: py, size: ann.fontSize, font, color });
      });
    } else if (ann.kind === 'highlight') {
      const rx = ann.x * width;
      const rw = ann.w * width;
      const rh = ann.h * height;
      const ry = height - ann.y * height - rh;
      page.drawRectangle({
        x: rx,
        y: ry,
        width: rw,
        height: rh,
        color: toPdfRgb(ann.color),
        opacity: ann.opacity,
      });
    } else if (ann.kind === 'rect') {
      const rx = ann.x * width;
      const rw = ann.w * width;
      const rh = ann.h * height;
      const ry = height - ann.y * height - rh;
      const c = toPdfRgb(ann.color);
      page.drawRectangle({
        x: rx,
        y: ry,
        width: rw,
        height: rh,
        color: ann.filled ? c : undefined,
        borderColor: ann.filled ? undefined : c,
        borderWidth: ann.filled ? 0 : ann.lineWidth,
      });
    } else if (ann.kind === 'draw' && ann.points.length >= 2) {
      const c = toPdfRgb(ann.color);
      for (let i = 1; i < ann.points.length; i++) {
        const a = ann.points[i - 1];
        const b = ann.points[i];
        page.drawLine({
          start: { x: a.x * width, y: height - a.y * height },
          end: { x: b.x * width, y: height - b.y * height },
          thickness: ann.lineWidth,
          color: c,
        });
      }
    } else if (ann.kind === 'image') {
      const embedded = await doc.embedPng(ann.pngBytes);
      const ix = ann.x * width;
      const iw = ann.w * width;
      const ih = ann.h * height;
      const iy = height - ann.y * height - ih;
      page.drawImage(embedded, { x: ix, y: iy, width: iw, height: ih });
    }
  }

  return doc.save();
}
