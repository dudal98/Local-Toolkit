/**
 * Helpers de pdf.js para o navegador (renderização de páginas e extração de texto).
 * Só chamar dentro de handlers/efeitos.
 */
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { MAX_CANVAS_DIMENSION, loadPdfJs } from './pdf';

export async function openPdf(bytes: Uint8Array, password?: string): Promise<PDFDocumentProxy> {
  const pdfjs = await loadPdfJs();
  // pdf.js transfere o buffer para o worker: passe uma cópia para manter os bytes originais.
  return pdfjs.getDocument({ data: bytes.slice(), password }).promise;
}

/** Renderiza uma página (1-based) em canvas, limitando o lado maior a maxSide px. */
export async function renderPdfPage(
  doc: PDFDocumentProxy,
  pageNumber: number,
  scale: number,
  options: { maxSide?: number; background?: string } = {},
): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNumber);
  try {
    let viewport = page.getViewport({ scale });
    const limit = Math.min(options.maxSide ?? MAX_CANVAS_DIMENSION, MAX_CANVAS_DIMENSION);
    const longest = Math.max(viewport.width, viewport.height);
    if (longest > limit) viewport = page.getViewport({ scale: (scale * limit) / longest });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D indisponível neste navegador.');
    ctx.fillStyle = options.background ?? '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    return canvas;
  } finally {
    page.cleanup();
  }
}

/** Extrai o texto de cada página, preservando quebras de linha do PDF. */
export async function extractPdfPagesText(doc: PDFDocumentProxy, onProgress?: (done: number, total: number) => void): Promise<string[]> {
  const out: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    let text = '';
    for (const item of content.items) {
      if ('str' in item) {
        text += item.str;
        if (item.hasEOL) text += '\n';
        else if (item.str && !item.str.endsWith(' ')) text += ' ';
      }
    }
    out.push(text.replace(/[ \t]+\n/g, '\n').trim());
    page.cleanup();
    onProgress?.(i, doc.numPages);
  }
  return out;
}

export function isPasswordError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'name' in err && (err as { name: string }).name === 'PasswordException';
}
