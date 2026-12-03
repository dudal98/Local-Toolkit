/**
 * Lógica de PDF da Fase 2 (M3) que roda tanto em Node quanto no navegador (pdf-lib + marked):
 * marca d'água, recorte por CropBox, estatísticas de texto, Markdown → PDF,
 * substituição de páginas por imagem (redação destrutiva) e filtros de digitalização.
 */
import { Lexer, type Token, type Tokens } from 'marked';
import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { normalizePdfWinAnsiText, wrapPdfLines } from './business';
import type { PixelBuffer } from './image-edit';

export function hexToPdfRgb(hex: string): ReturnType<typeof rgb> {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0;
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

// ============================================================================
// Marca d'água
// ============================================================================

export type WatermarkLayout = 'center' | 'diagonal' | 'tile' | 'footer';

export interface WatermarkOptions {
  text: string;
  fontSize: number;
  opacity: number; // 0–1
  color: string;
  layout: WatermarkLayout;
  bold: boolean;
  /** Índices 0-based; vazio/undefined = todas as páginas. */
  pageIndices?: number[];
}

function drawCenteredRotated(page: PDFPage, text: string, font: PDFFont, size: number, cx: number, cy: number, angle: number, o: WatermarkOptions) {
  const w = font.widthOfTextAtSize(text, size);
  const h = font.heightAtSize(size);
  const rad = (angle * Math.PI) / 180;
  // Posiciona a origem para que o centro do texto caia em (cx, cy) após a rotação.
  const x = cx - (w / 2) * Math.cos(rad) + (h / 4) * Math.sin(rad);
  const y = cy - (w / 2) * Math.sin(rad) - (h / 4) * Math.cos(rad);
  page.drawText(text, { x, y, size, font, color: hexToPdfRgb(o.color), opacity: o.opacity, rotate: degrees(angle) });
}

export async function addTextWatermark(bytes: Uint8Array, o: WatermarkOptions): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const font = await doc.embedFont(o.bold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica);
  const text = normalizePdfWinAnsiText(o.text).replace(/\n+/g, ' ').trim();
  if (!text) throw new Error('Informe o texto da marca d\'água.');
  const pages = doc.getPages();
  const targets = o.pageIndices?.length ? o.pageIndices.filter((i) => i >= 0 && i < pages.length) : pages.map((_, i) => i);
  for (const i of targets) {
    const page = pages[i];
    const { width, height } = page.getSize();
    const size = Math.max(6, o.fontSize);
    if (o.layout === 'center') drawCenteredRotated(page, text, font, size, width / 2, height / 2, 0, o);
    else if (o.layout === 'diagonal') drawCenteredRotated(page, text, font, size, width / 2, height / 2, (Math.atan2(height, width) * 180) / Math.PI, o);
    else if (o.layout === 'footer') {
      const w = font.widthOfTextAtSize(text, size);
      page.drawText(text, { x: (width - w) / 2, y: 24, size, font, color: hexToPdfRgb(o.color), opacity: o.opacity });
    } else {
      const stepX = font.widthOfTextAtSize(text, size) + size * 3;
      const stepY = size * 5;
      for (let y = -height; y < height * 2; y += stepY) {
        for (let x = -width; x < width * 2; x += stepX) {
          drawCenteredRotated(page, text, font, size, x, y, 30, o);
        }
      }
    }
  }
  return doc.save();
}

// ============================================================================
// Recorte (CropBox)
// ============================================================================

export interface CropMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const MM_TO_PT = 72 / 25.4;

export async function cropPdfMargins(bytes: Uint8Array, margins: CropMargins, pageIndices?: number[]): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const pages = doc.getPages();
  const targets = pageIndices?.length ? pageIndices : pages.map((_, i) => i);
  for (const i of targets) {
    const page = pages[i];
    if (!page) continue;
    const box = page.getCropBox();
    const width = box.width - margins.left - margins.right;
    const height = box.height - margins.top - margins.bottom;
    if (width < 10 || height < 10) throw new Error(`As margens são maiores que a página ${i + 1}.`);
    const x = box.x + margins.left;
    const y = box.y + margins.bottom;
    page.setCropBox(x, y, width, height);
    page.setTrimBox(x, y, width, height);
  }
  return doc.save();
}

// Contagem de palavras: movida para text-tools.ts (sem pdf-lib no chunk das ferramentas de texto).
export { computeTextStats, formatMinutes, type TextStats } from './text-tools';

// ============================================================================
// Markdown → PDF (texto selecionável, fontes padrão)
// ============================================================================

export interface MarkdownPdfOptions {
  pageSize: 'a4' | 'letter';
  fontSize: number;
  marginMm: number;
  title?: string;
  pageNumbers: boolean;
}

const PAGE_SIZES: Record<MarkdownPdfOptions['pageSize'], [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

/** Converte tokens inline do marked em texto plano. */
function inlineText(tokens: Token[] | undefined, fallback: string): string {
  if (!tokens) return decodeEntities(fallback);
  return tokens
    .map((t) => {
      if (t.type === 'br') return '\n';
      if (t.type === 'image') return `[${(t as Tokens.Image).text || 'imagem'}]`;
      if (t.type === 'link') return inlineText((t as Tokens.Link).tokens, (t as Tokens.Link).text);
      if ('tokens' in t && Array.isArray(t.tokens)) return inlineText(t.tokens as Token[], 'text' in t ? String(t.text) : '');
      return decodeEntities('text' in t ? String(t.text) : t.raw);
    })
    .join('');
}

function decodeEntities(s: string): string {
  return s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

export async function markdownToPdf(markdown: string, o: MarkdownPdfOptions): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  if (o.title) doc.setTitle(normalizePdfWinAnsiText(o.title));
  doc.setProducer('Local Toolkit');
  const fonts = {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    italic: await doc.embedFont(StandardFonts.HelveticaOblique),
    mono: await doc.embedFont(StandardFonts.Courier),
  };
  const [pw, ph] = PAGE_SIZES[o.pageSize];
  const margin = Math.max(5, o.marginMm) * MM_TO_PT;
  const contentW = pw - margin * 2;
  const base = Math.max(7, o.fontSize);
  let page = doc.addPage([pw, ph]);
  let y = ph - margin;

  const ensure = (needed: number) => {
    if (y - needed < margin) {
      page = doc.addPage([pw, ph]);
      y = ph - margin;
    }
  };

  const writeLines = (text: string, font: PDFFont, size: number, opts: { indent?: number; color?: ReturnType<typeof rgb>; lineGap?: number; prefix?: string } = {}) => {
    const indent = opts.indent ?? 0;
    const lineH = size * (opts.lineGap ?? 1.4);
    const lines = wrapPdfLines(text, contentW - indent, font, size);
    lines.forEach((line, i) => {
      ensure(lineH);
      y -= lineH;
      if (i === 0 && opts.prefix) {
        page.drawText(opts.prefix, { x: margin + indent - font.widthOfTextAtSize(opts.prefix, size) - 4, y, size, font, color: opts.color });
      }
      page.drawText(line, { x: margin + indent, y, size, font, color: opts.color ?? rgb(0.1, 0.1, 0.12) });
    });
  };

  const renderBlock = (token: Token, listIndent = 0) => {
    switch (token.type) {
      case 'heading': {
        const t = token as Tokens.Heading;
        const size = base * ([0, 2, 1.6, 1.3, 1.15, 1.05, 1][t.depth] ?? 1);
        y -= size * 0.6;
        ensure(size * 2);
        writeLines(inlineText(t.tokens, t.text), fonts.bold, size, { lineGap: 1.25 });
        if (t.depth <= 2) {
          y -= 4;
          page.drawLine({ start: { x: margin, y }, end: { x: pw - margin, y }, thickness: 0.6, color: rgb(0.8, 0.82, 0.86) });
        }
        y -= size * 0.3;
        break;
      }
      case 'paragraph': {
        const t = token as Tokens.Paragraph;
        writeLines(inlineText(t.tokens, t.text), fonts.regular, base);
        y -= base * 0.6;
        break;
      }
      case 'list': {
        const t = token as Tokens.List;
        const start = typeof t.start === 'number' ? t.start : 1;
        t.items.forEach((item, idx) => {
          const prefix = t.ordered ? `${start + idx}.` : '-';
          const marker = item.task ? (item.checked ? '[x] ' : '[ ] ') : '';
          const textTokens = item.tokens.filter((x) => x.type === 'text' || x.type === 'paragraph');
          const text = marker + textTokens.map((x) => inlineText((x as Tokens.Text).tokens, (x as Tokens.Text).text)).join(' ');
          writeLines(text, fonts.regular, base, { indent: listIndent + 18, prefix });
          item.tokens.filter((x) => x.type === 'list').forEach((nested) => renderBlock(nested, listIndent + 18));
        });
        y -= base * 0.5;
        break;
      }
      case 'code': {
        const t = token as Tokens.Code;
        const size = base * 0.88;
        const lines = t.text.split('\n');
        const lineH = size * 1.35;
        for (const raw of lines) {
          const parts = wrapPdfLines(raw || ' ', contentW - 16, fonts.mono, size);
          for (const part of parts) {
            ensure(lineH);
            page.drawRectangle({ x: margin, y: y - lineH - 2, width: contentW, height: lineH, color: rgb(0.95, 0.96, 0.97) });
            y -= lineH;
            page.drawText(part, { x: margin + 8, y: y + 2, size, font: fonts.mono, color: rgb(0.15, 0.15, 0.2) });
          }
        }
        y -= base * 0.8;
        break;
      }
      case 'blockquote': {
        const t = token as Tokens.Blockquote;
        const top = y;
        t.tokens.forEach((inner) => {
          if (inner.type === 'paragraph') {
            writeLines(inlineText((inner as Tokens.Paragraph).tokens, (inner as Tokens.Paragraph).text), fonts.italic, base, { indent: 14, color: rgb(0.35, 0.37, 0.42) });
          } else renderBlock(inner, listIndent);
        });
        if (y < top) page.drawLine({ start: { x: margin + 3, y: Math.min(top, ph - margin) }, end: { x: margin + 3, y }, thickness: 2, color: rgb(0.6, 0.62, 0.9) });
        y -= base * 0.6;
        break;
      }
      case 'hr':
        ensure(base);
        y -= base * 0.6;
        page.drawLine({ start: { x: margin, y }, end: { x: pw - margin, y }, thickness: 0.8, color: rgb(0.75, 0.77, 0.8) });
        y -= base * 0.6;
        break;
      case 'table': {
        const t = token as Tokens.Table;
        const cols = t.header.length;
        const colW = contentW / Math.max(1, cols);
        const size = base * 0.9;
        const rows = [t.header, ...t.rows];
        rows.forEach((row, ri) => {
          const cellLines = row.map((cell) => wrapPdfLines(inlineText(cell.tokens, cell.text), colW - 8, ri === 0 ? fonts.bold : fonts.regular, size));
          const rowH = Math.max(...cellLines.map((l) => l.length)) * size * 1.3 + 6;
          ensure(rowH);
          if (ri === 0) page.drawRectangle({ x: margin, y: y - rowH, width: contentW, height: rowH, color: rgb(0.94, 0.95, 0.97) });
          cellLines.forEach((lines, ci) => {
            lines.forEach((line, li) => {
              page.drawText(line, { x: margin + ci * colW + 4, y: y - 3 - (li + 1) * size * 1.3 + size * 0.3, size, font: ri === 0 ? fonts.bold : fonts.regular });
            });
          });
          y -= rowH;
          page.drawLine({ start: { x: margin, y }, end: { x: pw - margin, y }, thickness: 0.4, color: rgb(0.85, 0.86, 0.88) });
        });
        y -= base * 0.8;
        break;
      }
      case 'space':
        break;
      case 'html': {
        const text = (token as Tokens.HTML).text.replace(/<[^>]*>/g, '').trim();
        if (text) writeLines(text, fonts.regular, base);
        break;
      }
      default:
        if ('text' in token && typeof token.text === 'string' && token.text.trim()) writeLines(token.text, fonts.regular, base);
    }
  };

  for (const token of new Lexer({ gfm: true }).lex(markdown)) renderBlock(token);

  if (o.pageNumbers) {
    const pages = doc.getPages();
    pages.forEach((p, i) => {
      const label = `${i + 1} / ${pages.length}`;
      const size = 9;
      p.drawText(label, { x: (pw - fonts.regular.widthOfTextAtSize(label, size)) / 2, y: margin / 2, size, font: fonts.regular, color: rgb(0.5, 0.52, 0.56) });
    });
  }
  return doc.save();
}

// ============================================================================
// Substituição de páginas por imagens (redação destrutiva / compressão agressiva)
// ============================================================================

export interface RasterPage {
  /** Índice 0-based da página original. */
  index: number;
  bytes: Uint8Array;
  format: 'png' | 'jpeg';
}

/**
 * Reconstrói o PDF trocando as páginas indicadas por uma imagem do mesmo tamanho.
 * As páginas substituídas deixam de ter texto, vetores ou anotações recuperáveis.
 */
export async function replacePagesWithImages(bytes: Uint8Array, rasters: readonly RasterPage[]): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const byIndex = new Map(rasters.map((r) => [r.index, r]));
  const count = src.getPageCount();
  for (let i = 0; i < count; i++) {
    const raster = byIndex.get(i);
    const srcPage = src.getPage(i);
    if (!raster) {
      const [copied] = await out.copyPages(src, [i]);
      out.addPage(copied);
      continue;
    }
    const box = srcPage.getCropBox();
    const rotation = srcPage.getRotation().angle % 360;
    const swap = rotation === 90 || rotation === 270;
    const w = swap ? box.height : box.width;
    const h = swap ? box.width : box.height;
    const image = raster.format === 'png' ? await out.embedPng(raster.bytes) : await out.embedJpg(raster.bytes);
    const page = out.addPage([w, h]);
    page.drawImage(image, { x: 0, y: 0, width: w, height: h });
  }
  return out.save();
}

// ============================================================================
// Overlays vetoriais simples (PDF Studio)
// ============================================================================

export type OverlayKind = 'text' | 'highlight' | 'whiteout' | 'redact';

export interface PdfOverlay {
  id: string;
  page: number; // 0-based
  kind: OverlayKind;
  /** Coordenadas normalizadas 0–1 a partir do canto superior esquerdo da página visível. */
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  color?: string;
  fontSize?: number;
}

/** Converte retângulo normalizado (origem no topo) para coordenadas PDF (origem embaixo). */
export function overlayToPdfRect(o: Pick<PdfOverlay, 'x' | 'y' | 'width' | 'height'>, box: { x: number; y: number; width: number; height: number }) {
  return {
    x: box.x + o.x * box.width,
    y: box.y + (1 - o.y - o.height) * box.height,
    width: o.width * box.width,
    height: o.height * box.height,
  };
}

/** Desenha overlays não destrutivos (texto, marca-texto, cobertura branca) com pdf-lib. */
export async function applyVectorOverlays(bytes: Uint8Array, overlays: readonly PdfOverlay[]): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  for (const ov of overlays) {
    const page = pages[ov.page];
    if (!page || ov.kind === 'redact') continue;
    const r = overlayToPdfRect(ov, page.getCropBox());
    if (ov.kind === 'highlight') {
      page.drawRectangle({ ...r, color: hexToPdfRgb(ov.color ?? '#facc15'), opacity: 0.35 });
    } else if (ov.kind === 'whiteout') {
      page.drawRectangle({ ...r, color: rgb(1, 1, 1) });
    } else if (ov.kind === 'text' && ov.text) {
      const size = ov.fontSize ?? 12;
      const lines = wrapPdfLines(ov.text, Math.max(20, r.width), font, size);
      lines.forEach((line, i) => {
        page.drawText(line, { x: r.x, y: r.y + r.height - size * (i + 1), size, font, color: hexToPdfRgb(ov.color ?? '#111827') });
      });
    }
  }
  return doc.save();
}

// ============================================================================
// Digitalização: filtros de documento
// ============================================================================

export type ScanFilter = 'color' | 'enhance' | 'grayscale' | 'bw';

/** Aplica filtro de "scanner" in-place: estica contraste, cinza ou preto & branco. */
export function applyScanFilter(buffer: PixelBuffer, filter: ScanFilter, threshold = 160): void {
  if (filter === 'color') return;
  const d = buffer.data;
  // Percentis 2%–98% de luminância para esticar o contraste.
  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) hist[Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2])]++;
  const total = d.length / 4;
  let lo = 0;
  let hi = 255;
  for (let acc = 0, v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= total * 0.02) {
      lo = v;
      break;
    }
  }
  for (let acc = 0, v = 255; v >= 0; v--) {
    acc += hist[v];
    if (acc >= total * 0.02) {
      hi = v;
      break;
    }
  }
  const range = Math.max(1, hi - lo);
  const stretch = (v: number) => Math.max(0, Math.min(255, ((v - lo) * 255) / range));
  for (let i = 0; i < d.length; i += 4) {
    if (filter === 'enhance') {
      d[i] = stretch(d[i]);
      d[i + 1] = stretch(d[i + 1]);
      d[i + 2] = stretch(d[i + 2]);
      continue;
    }
    const lum = stretch(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
    const v = filter === 'bw' ? (lum >= threshold ? 255 : 0) : lum;
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
  }
}

/** Verifica se o PDF está criptografado sem precisar da senha. */
export async function isPdfEncrypted(bytes: Uint8Array): Promise<boolean> {
  try {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    return doc.isEncrypted;
  } catch (err) {
    // O pdf-lib não lê PDFs com fluxos de objetos cifrados (ex: saída AES-256 do qpdf).
    if (hasEncryptDictionary(bytes)) return true;
    throw err;
  }
}

/**
 * Procura a entrada /Encrypt no trailer ou no dicionário do fluxo de xref, que ficam
 * sempre sem cifra. Serve de plano B quando o pdf-lib não consegue abrir o arquivo.
 */
export function hasEncryptDictionary(bytes: Uint8Array): boolean {
  const text = new TextDecoder('latin1').decode(bytes);
  return /\/Encrypt[\s/<\d]/.test(text);
}
