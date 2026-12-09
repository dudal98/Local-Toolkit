/**
 * Lógica de PDF da onda 3B-6 (pdf-lib, roda no Node e no navegador): inspeção, metadados,
 * carimbos e numeração Bates, achatar formulários, N por folha, livreto, redimensionar,
 * margens, assinatura, comparação e PDF → HTML.
 */
import { diffWordsWithSpace } from 'diff';
import {
  PDFArray,
  PDFButton,
  PDFCheckBox,
  PDFDict,
  PDFDocument,
  PDFDropdown,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFOptionList,
  PDFRadioGroup,
  PDFRawStream,
  PDFRef,
  PDFSignature,
  PDFStream,
  PDFString,
  PDFTextField,
  StandardFonts,
  degrees,
  type PDFEmbeddedPage,
  type PDFObject,
  type PDFPage,
} from 'pdf-lib';
import { normalizePdfWinAnsiText } from './business';
import { hexToPdfRgb } from './pdf-edit';
import { locale } from '../i18n';

export const MM = 72 / 25.4;

// ============================================================================
// Tamanhos de página
// ============================================================================

export const PAGE_SIZES: ReadonlyArray<{ id: string; label: string; w: number; h: number }> = [
  { id: 'a3', label: 'A3', w: 841.89, h: 1190.55 },
  { id: 'a4', label: 'A4', w: 595.28, h: 841.89 },
  { id: 'a5', label: 'A5', w: 419.53, h: 595.28 },
  { id: 'a6', label: 'A6', w: 297.64, h: 419.53 },
  { id: 'letter', label: 'Carta (Letter)', w: 612, h: 792 },
  { id: 'legal', label: 'Ofício (Legal)', w: 612, h: 1008 },
  { id: 'tabloid', label: 'Tabloide', w: 792, h: 1224 },
  { id: 'b5', label: 'B5', w: 498.9, h: 708.66 },
];

/** Nome do formato (A4, Carta…) com 3 pt de tolerância, em qualquer orientação. */
export function pageSizeName(w: number, h: number): string | null {
  const a = Math.min(w, h);
  const b = Math.max(w, h);
  const hit = PAGE_SIZES.find((s) => Math.abs(s.w - a) <= 3 && Math.abs(s.h - b) <= 3);
  return hit ? hit.label : null;
}

export function ptToMm(pt: number): number {
  return Math.round((pt / MM) * 10) / 10;
}

// ============================================================================
// Coordenadas visuais (considerando /Rotate e CropBox)
// ============================================================================

export interface VisualBox {
  /** Largura e altura como a página aparece na tela. */
  width: number;
  height: number;
  rotation: 0 | 90 | 180 | 270;
  box: { x: number; y: number; width: number; height: number };
}

export function visualBox(page: PDFPage): VisualBox {
  const box = page.getCropBox();
  const r = (((page.getRotation().angle % 360) + 360) % 360) as 0 | 90 | 180 | 270;
  const swap = r === 90 || r === 270;
  return { width: swap ? box.height : box.width, height: swap ? box.width : box.height, rotation: r, box };
}

/**
 * Converte um ponto visual (origem embaixo à esquerda da página como aparece) para o espaço
 * do PDF, e diz quantos graus girar o que for desenhado para ficar "em pé" na tela.
 */
export function visualToUser(v: VisualBox, vx: number, vy: number): { x: number; y: number; rotate: number } {
  const { x: bx, y: by, width: W, height: H } = v.box;
  switch (v.rotation) {
    case 90:
      return { x: bx + W - vy, y: by + vx, rotate: 90 };
    case 180:
      return { x: bx + W - vx, y: by + H - vy, rotate: 180 };
    case 270:
      return { x: bx + vy, y: by + H - vx, rotate: 270 };
    default:
      return { x: bx + vx, y: by + vy, rotate: 0 };
  }
}

// ============================================================================
// Inspetor
// ============================================================================

export interface PdfFontInfo {
  name: string;
  type: string;
  embedded: boolean;
  subset: boolean;
}

export interface PdfImageInfo {
  width: number;
  height: number;
  colorSpace: string;
  bits: number;
  filter: string;
  bytes: number;
}

export interface PdfAttachmentInfo {
  name: string;
  size: number | null;
  description: string;
}

export interface PdfInspection {
  version: string;
  pageCount: number;
  encrypted: boolean;
  linearized: boolean;
  tagged: boolean;
  hasOutlines: boolean;
  hasJavaScript: boolean;
  hasXmp: boolean;
  formFields: number;
  objectCount: number;
  metadata: Array<[string, string]>;
  pageSizes: Array<{ width: number; height: number; name: string | null; pages: number[] }>;
  rotatedPages: number;
  fonts: PdfFontInfo[];
  images: PdfImageInfo[];
  colorSpaces: string[];
  attachments: PdfAttachmentInfo[];
  /** Bytes por tipo de conteúdo (streams, sem a estrutura). */
  sizeBreakdown: Array<{ label: string; bytes: number }>;
}

export function detectPdfVersion(bytes: Uint8Array): string {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 1024));
  const m = /%PDF-(\d\.\d)/.exec(head);
  // A versão do catálogo (/Version) sobrepõe a do cabeçalho em atualizações incrementais.
  return m ? m[1] : 'desconhecida';
}

function str(o: PDFObject | undefined): string {
  if (!o) return '';
  if (o instanceof PDFName) return o.decodeText();
  if (o instanceof PDFString || o instanceof PDFHexString) return o.decodeText();
  if (o instanceof PDFNumber) return String(o.asNumber());
  return o.toString();
}

function resolve<T extends PDFObject>(doc: PDFDocument, o: PDFObject | undefined): T | undefined {
  if (!o) return undefined;
  return (o instanceof PDFRef ? doc.context.lookup(o) : o) as T | undefined;
}

function colorSpaceName(doc: PDFDocument, o: PDFObject | undefined): string {
  const v = resolve<PDFObject>(doc, o);
  if (!v) return '—';
  if (v instanceof PDFName) return v.decodeText();
  if (v instanceof PDFArray && v.size() > 0) {
    const first = str(resolve(doc, v.get(0)));
    if (first === 'ICCBased') {
      const stream = resolve<PDFStream>(doc, v.get(1));
      const n = stream?.dict.get(PDFName.of('N'));
      const comps = n instanceof PDFNumber ? n.asNumber() : 0;
      return `ICCBased (${comps === 4 ? 'CMYK' : comps === 1 ? 'cinza' : 'RGB'})`;
    }
    if (first === 'Indexed') return `Indexed (${colorSpaceName(doc, v.get(1))})`;
    return first;
  }
  return v.toString();
}

function collectNameTree(doc: PDFDocument, node: PDFDict | undefined, out: Array<[string, PDFObject]>, depth = 0): void {
  if (!node || depth > 10) return;
  const names = resolve<PDFArray>(doc, node.get(PDFName.of('Names')));
  if (names instanceof PDFArray) {
    for (let i = 0; i + 1 < names.size(); i += 2) out.push([str(resolve(doc, names.get(i))), names.get(i + 1)]);
  }
  const kids = resolve<PDFArray>(doc, node.get(PDFName.of('Kids')));
  if (kids instanceof PDFArray) for (let i = 0; i < kids.size(); i++) collectNameTree(doc, resolve<PDFDict>(doc, kids.get(i)), out, depth + 1);
}

export async function inspectPdf(bytes: Uint8Array): Promise<PdfInspection> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const catalog = doc.catalog;
  const fonts: PdfFontInfo[] = [];
  const images: PdfImageInfo[] = [];
  const colorSpaces = new Set<string>();
  const fontFileRefs = new Set<string>();
  let objectCount = 0;
  let imageBytes = 0;
  let otherStreamBytes = 0;
  const streamSizes = new Map<string, number>();

  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    objectCount++;
    const dict = obj instanceof PDFDict ? obj : obj instanceof PDFStream ? obj.dict : null;
    if (!dict) continue;
    if (obj instanceof PDFRawStream) streamSizes.set(ref.toString(), obj.contents.length);
    const type = str(dict.get(PDFName.of('Type')));
    const subtype = str(dict.get(PDFName.of('Subtype')));
    if (type === 'Font' && subtype !== 'Type0') {
      const base = str(dict.get(PDFName.of('BaseFont'))) || '(sem nome)';
      const desc = resolve<PDFDict>(doc, dict.get(PDFName.of('FontDescriptor')));
      let embedded = false;
      if (desc instanceof PDFDict) {
        for (const k of ['FontFile', 'FontFile2', 'FontFile3']) {
          const f = desc.get(PDFName.of(k));
          if (f) {
            embedded = true;
            if (f instanceof PDFRef) fontFileRefs.add(f.toString());
          }
        }
      }
      if (subtype === 'Type3') embedded = true;
      fonts.push({ name: base.replace(/^[A-Z]{6}\+/, ''), type: subtype || '—', embedded, subset: /^[A-Z]{6}\+/.test(base) });
    }
    if (subtype === 'Image' && obj instanceof PDFRawStream) {
      const w = dict.get(PDFName.of('Width'));
      const h = dict.get(PDFName.of('Height'));
      const bpc = dict.get(PDFName.of('BitsPerComponent'));
      const cs = dict.get(PDFName.of('ImageMask')) ? 'Máscara' : colorSpaceName(doc, dict.get(PDFName.of('ColorSpace')));
      const filter = resolve<PDFObject>(doc, dict.get(PDFName.of('Filter')));
      const filterName = filter instanceof PDFArray ? Array.from({ length: filter.size() }, (_, i) => str(filter.get(i))).join(' + ') : str(filter) || 'nenhum';
      images.push({
        width: w instanceof PDFNumber ? w.asNumber() : 0,
        height: h instanceof PDFNumber ? h.asNumber() : 0,
        colorSpace: cs,
        bits: bpc instanceof PDFNumber ? bpc.asNumber() : 0,
        filter: filterName,
        bytes: obj.contents.length,
      });
      imageBytes += obj.contents.length;
      if (cs !== 'Máscara') colorSpaces.add(cs.replace(/ \(.*/, '') === 'ICCBased' ? cs : cs);
    }
  }

  let fontBytes = 0;
  for (const r of fontFileRefs) fontBytes += streamSizes.get(r) ?? 0;
  for (const v of streamSizes.values()) otherStreamBytes += v;
  otherStreamBytes -= fontBytes + imageBytes;

  // Espaços de cor declarados nos recursos das páginas.
  const pages = doc.getPages();
  let contentBytes = 0;
  const sizeMap = new Map<string, { width: number; height: number; name: string | null; pages: number[] }>();
  let rotatedPages = 0;
  pages.forEach((p, i) => {
    const v = visualBox(p);
    if (v.rotation) rotatedPages++;
    const w = Math.round(v.width * 100) / 100;
    const h = Math.round(v.height * 100) / 100;
    const key = `${w}x${h}`;
    const e = sizeMap.get(key) ?? { width: w, height: h, name: pageSizeName(w, h), pages: [] };
    e.pages.push(i + 1);
    sizeMap.set(key, e);
    const res = resolve<PDFDict>(doc, p.node.get(PDFName.of('Resources')));
    const csDict = res instanceof PDFDict ? resolve<PDFDict>(doc, res.get(PDFName.of('ColorSpace'))) : undefined;
    if (csDict instanceof PDFDict) for (const [, val] of csDict.entries()) colorSpaces.add(colorSpaceName(doc, val));
    const contents = p.node.get(PDFName.of('Contents'));
    const refs = contents instanceof PDFRef ? [contents] : contents instanceof PDFArray ? Array.from({ length: contents.size() }, (_, k) => contents.get(k)) : [];
    for (const r of refs) if (r instanceof PDFRef) contentBytes += streamSizes.get(r.toString()) ?? 0;
  });
  otherStreamBytes -= contentBytes;

  // Anexos (árvore EmbeddedFiles).
  const attachments: PdfAttachmentInfo[] = [];
  const namesDict = resolve<PDFDict>(doc, catalog.get(PDFName.of('Names')));
  const embedded = namesDict instanceof PDFDict ? resolve<PDFDict>(doc, namesDict.get(PDFName.of('EmbeddedFiles'))) : undefined;
  const entries: Array<[string, PDFObject]> = [];
  if (embedded instanceof PDFDict) collectNameTree(doc, embedded, entries);
  let attachmentBytes = 0;
  for (const [key, spec] of entries) {
    const fs = resolve<PDFDict>(doc, spec);
    if (!(fs instanceof PDFDict)) continue;
    const ef = resolve<PDFDict>(doc, fs.get(PDFName.of('EF')));
    const stream = ef instanceof PDFDict ? resolve<PDFObject>(doc, ef.get(PDFName.of('F')) ?? ef.get(PDFName.of('UF'))) : undefined;
    let size: number | null = null;
    if (stream instanceof PDFRawStream) {
      const params = resolve<PDFDict>(doc, stream.dict.get(PDFName.of('Params')));
      const s = params instanceof PDFDict ? params.get(PDFName.of('Size')) : undefined;
      size = s instanceof PDFNumber ? s.asNumber() : stream.contents.length;
      attachmentBytes += stream.contents.length;
    }
    attachments.push({ name: str(fs.get(PDFName.of('UF'))) || str(fs.get(PDFName.of('F'))) || key, size, description: str(fs.get(PDFName.of('Desc'))) });
  }
  otherStreamBytes -= attachmentBytes;

  const markInfo = resolve<PDFDict>(doc, catalog.get(PDFName.of('MarkInfo')));
  const marked = markInfo instanceof PDFDict ? str(markInfo.get(PDFName.of('Marked'))) === 'true' : false;
  const hasJs = (namesDict instanceof PDFDict && !!namesDict.get(PDFName.of('JavaScript'))) || /\/(JavaScript|JS)\b/.test(new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 8 * 1024 * 1024))));
  let formFields = 0;
  try {
    formFields = doc.getForm().getFields().length;
  } catch {
    formFields = 0;
  }
  const catVersion = str(catalog.get(PDFName.of('Version')));
  const fmtDate = (d: Date | undefined) => (d ? d.toLocaleString(locale()) : '');
  const metadata: Array<[string, string]> = (
    [
      ['Título', doc.getTitle() ?? ''],
      ['Autor', doc.getAuthor() ?? ''],
      ['Assunto', doc.getSubject() ?? ''],
      ['Palavras-chave', doc.getKeywords() ?? ''],
      ['Criado com', doc.getCreator() ?? ''],
      ['Gerado por', doc.getProducer() ?? ''],
      ['Criado em', fmtDate(doc.getCreationDate())],
      ['Modificado em', fmtDate(doc.getModificationDate())],
    ] as Array<[string, string]>
  ).filter(([, v]) => v);

  const uniqueFonts = new Map<string, PdfFontInfo>();
  for (const f of fonts) uniqueFonts.set(`${f.name}|${f.type}|${f.embedded}`, f);

  return {
    version: catVersion || detectPdfVersion(bytes),
    pageCount: pages.length,
    encrypted: doc.isEncrypted,
    linearized: /\/Linearized\s/.test(new TextDecoder('latin1').decode(bytes.subarray(0, 2048))),
    tagged: marked,
    hasOutlines: !!catalog.get(PDFName.of('Outlines')),
    hasJavaScript: hasJs,
    hasXmp: !!catalog.get(PDFName.of('Metadata')),
    formFields,
    objectCount,
    metadata,
    pageSizes: [...sizeMap.values()],
    rotatedPages,
    fonts: [...uniqueFonts.values()].sort((a, b) => a.name.localeCompare(b.name)),
    images,
    colorSpaces: [...colorSpaces].filter((c) => c && c !== '—').sort(),
    attachments,
    sizeBreakdown: [
      { label: 'Imagens', bytes: imageBytes },
      { label: 'Fontes', bytes: fontBytes },
      { label: 'Conteúdo das páginas', bytes: contentBytes },
      { label: 'Anexos', bytes: attachmentBytes },
      { label: 'Outros fluxos', bytes: Math.max(0, otherStreamBytes) },
      { label: 'Estrutura (objetos, tabela xref)', bytes: Math.max(0, bytes.length - imageBytes - fontBytes - contentBytes - attachmentBytes - Math.max(0, otherStreamBytes)) },
    ],
  };
}

/** Lista de páginas como "1–3, 5". */
export function compactPageList(pages: readonly number[]): string {
  const out: string[] = [];
  let i = 0;
  while (i < pages.length) {
    let j = i;
    while (j + 1 < pages.length && pages[j + 1] === pages[j] + 1) j++;
    out.push(j > i ? `${pages[i]}–${pages[j]}` : String(pages[i]));
    i = j + 1;
  }
  return out.join(', ');
}

// ============================================================================
// Metadados
// ============================================================================

export interface PdfMetadata {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
}

export async function readPdfMetadata(bytes: Uint8Array): Promise<PdfMetadata & { created: Date | null; modified: Date | null; hasXmp: boolean }> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  return {
    title: doc.getTitle() ?? '',
    author: doc.getAuthor() ?? '',
    subject: doc.getSubject() ?? '',
    keywords: doc.getKeywords() ?? '',
    creator: doc.getCreator() ?? '',
    producer: doc.getProducer() ?? '',
    created: doc.getCreationDate() ?? null,
    modified: doc.getModificationDate() ?? null,
    hasXmp: !!doc.catalog.get(PDFName.of('Metadata')),
  };
}

/** Grava os campos informados; com `strip`, apaga o dicionário Info e o XMP antes. */
export async function writePdfMetadata(bytes: Uint8Array, meta: PdfMetadata | null, opts: { strip: boolean; removeXmp: boolean }): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  if (opts.strip || opts.removeXmp) {
    const xmp = doc.catalog.get(PDFName.of('Metadata'));
    if (xmp instanceof PDFRef) doc.context.delete(xmp);
    doc.catalog.delete(PDFName.of('Metadata'));
  }
  if (opts.strip) {
    const info = doc.context.trailerInfo.Info;
    if (info instanceof PDFRef) doc.context.delete(info);
    // Um Info vazio no lugar: o pdf-lib não grava nada se não houver chaves.
    doc.context.trailerInfo.Info = doc.context.register(doc.context.obj({}));
  }
  if (meta) {
    const set = (v: string, fn: (s: string) => void) => {
      if (v.trim()) fn(v.trim());
    };
    set(meta.title, (s) => doc.setTitle(s));
    set(meta.author, (s) => doc.setAuthor(s));
    set(meta.subject, (s) => doc.setSubject(s));
    set(meta.keywords, (s) => doc.setKeywords(s.split(/\s*[,;]\s*/).filter(Boolean)));
    set(meta.creator, (s) => doc.setCreator(s));
    set(meta.producer, (s) => doc.setProducer(s));
    if (!opts.strip) doc.setModificationDate(new Date());
  }
  return doc.save({ useObjectStreams: true });
}

// ============================================================================
// Carimbar: numeração, cabeçalho/rodapé, data e Bates
// ============================================================================

export type StampSlot = 'tl' | 'tc' | 'tr' | 'bl' | 'bc' | 'br';

export interface StampOptions {
  slots: Partial<Record<StampSlot, string>>;
  fontSize: number;
  color: string;
  marginMm: number;
  bold: boolean;
  /** 1-based; números de página começam aqui. */
  startNumber: number;
  /** Páginas (0-based) que recebem o carimbo; vazio = todas. */
  pageIndices?: number[];
  batesPrefix: string;
  batesStart: number;
  batesDigits: number;
  batesSuffix: string;
  fileName: string;
  date: Date;
  /** Fundo branco atrás do texto (útil sobre conteúdo). */
  background: boolean;
}

export function formatBates(prefix: string, n: number, digits: number, suffix = ''): string {
  return `${prefix}${String(n).padStart(Math.max(1, digits), '0')}${suffix}`;
}

/** Substitui {n}, {total}, {data}/{date}, {arquivo}/{file} e {bates}. */
export function fillStampTemplate(tpl: string, ctx: { n: number; total: number; date: Date; fileName: string; bates: string }): string {
  const d = ctx.date;
  const date = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  return tpl
    .replace(/\{n\}/g, String(ctx.n))
    .replace(/\{total\}/g, String(ctx.total))
    .replace(/\{(?:data|date)\}/g, date)
    .replace(/\{(?:arquivo|file)\}/g, ctx.fileName)
    .replace(/\{bates\}/g, ctx.bates);
}

export async function stampPdf(bytes: Uint8Array, o: StampOptions): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const font = await doc.embedFont(o.bold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica);
  const pages = doc.getPages();
  const targets = o.pageIndices?.length ? o.pageIndices.filter((i) => i >= 0 && i < pages.length) : pages.map((_, i) => i);
  const total = o.startNumber + targets.length - 1;
  const size = Math.max(4, o.fontSize);
  const margin = o.marginMm * MM;
  const color = hexToPdfRgb(o.color);
  targets.forEach((pi, k) => {
    const page = pages[pi];
    const v = visualBox(page);
    const ctx = { n: o.startNumber + k, total, date: o.date, fileName: o.fileName, bates: formatBates(o.batesPrefix, o.batesStart + k, o.batesDigits, o.batesSuffix) };
    for (const [slot, tpl] of Object.entries(o.slots) as Array<[StampSlot, string]>) {
      if (!tpl?.trim()) continue;
      const text = normalizePdfWinAnsiText(fillStampTemplate(tpl, ctx)).replace(/\n+/g, ' ');
      const w = font.widthOfTextAtSize(text, size);
      const vx = slot[1] === 'l' ? margin : slot[1] === 'c' ? (v.width - w) / 2 : v.width - margin - w;
      const vy = slot[0] === 't' ? v.height - margin - size * 0.8 : margin;
      if (o.background) {
        const pad = size * 0.25;
        const p = visualToUser(v, vx - pad, vy - pad);
        page.drawRectangle({ x: p.x, y: p.y, width: w + pad * 2, height: size + pad * 2, color: hexToPdfRgb('#ffffff'), rotate: degrees(p.rotate) });
      }
      const p = visualToUser(v, vx, vy);
      page.drawText(text, { x: p.x, y: p.y, size, font, color, rotate: degrees(p.rotate) });
    }
  });
  return doc.save({ useObjectStreams: true });
}

// ============================================================================
// Achatar formulário
// ============================================================================

export interface FormFieldInfo {
  name: string;
  type: string;
  value: string;
}

export async function listFormFields(bytes: Uint8Array): Promise<FormFieldInfo[]> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  return doc
    .getForm()
    .getFields()
    .map((f) => {
      // Nada de constructor.name: o bundler renomeia as classes.
      const type =
        f instanceof PDFTextField ? 'TextField' : f instanceof PDFCheckBox ? 'CheckBox' : f instanceof PDFRadioGroup ? 'RadioGroup' : f instanceof PDFDropdown ? 'Dropdown' : f instanceof PDFOptionList ? 'OptionList' : f instanceof PDFButton ? 'Button' : f instanceof PDFSignature ? 'Signature' : 'Campo';
      let value = '';
      const any = f as unknown as Record<string, unknown>;
      try {
        if (typeof any.getText === 'function') value = String((any.getText as () => string | undefined).call(f) ?? '');
        else if (typeof any.isChecked === 'function') value = (any.isChecked as () => boolean).call(f) ? 'marcado' : 'desmarcado';
        else if (typeof any.getSelected === 'function') value = ([] as string[]).concat((any.getSelected as () => string | string[]).call(f) ?? []).join(', ');
      } catch {
        value = '';
      }
      return { name: f.getName(), type, value };
    });
}

export async function flattenPdfForm(bytes: Uint8Array): Promise<{ bytes: Uint8Array; fields: number }> {
  const doc = await PDFDocument.load(bytes);
  const form = doc.getForm();
  const fields = form.getFields().length;
  if (fields === 0) throw new Error('Este PDF não tem campos de formulário para achatar.');
  // Gera a aparência de cada campo antes de achatar, para o valor preenchido aparecer.
  const font = await doc.embedFont(StandardFonts.Helvetica);
  form.updateFieldAppearances(font);
  form.flatten();
  return { bytes: await doc.save({ useObjectStreams: true }), fields };
}

// ============================================================================
// Colocar páginas em outras páginas (N por folha, livreto, redimensionar, margens)
// ============================================================================

/** Desenha uma página incorporada dentro do retângulo, girando conforme o /Rotate de origem. */
function drawFitted(target: PDFPage, emb: PDFEmbeddedPage, rotation: number, rect: { x: number; y: number; width: number; height: number }, scaleMode: 'fit' | 'none' = 'fit') {
  const swap = rotation === 90 || rotation === 270;
  const vw = swap ? emb.height : emb.width;
  const vh = swap ? emb.width : emb.height;
  const s = scaleMode === 'fit' ? Math.min(rect.width / vw, rect.height / vh) : 1;
  const X = rect.x + (rect.width - vw * s) / 2;
  const Y = rect.y + (rect.height - vh * s) / 2;
  const w = emb.width * s;
  const h = emb.height * s;
  // A rotação da origem é horária; o pdf-lib gira no sentido anti-horário a partir do canto.
  if (rotation === 90) target.drawPage(emb, { x: X, y: Y + w, width: w, height: h, rotate: degrees(-90) });
  else if (rotation === 180) target.drawPage(emb, { x: X + w, y: Y + h, width: w, height: h, rotate: degrees(-180) });
  else if (rotation === 270) target.drawPage(emb, { x: X + h, y: Y, width: w, height: h, rotate: degrees(-270) });
  else target.drawPage(emb, { x: X, y: Y, width: w, height: h });
}

async function embedAll(out: PDFDocument, src: PDFDocument): Promise<Array<{ emb: PDFEmbeddedPage; rotation: number }>> {
  const pages = src.getPages();
  const embs = await out.embedPages(pages, pages.map((p) => {
    const b = p.getCropBox();
    return { left: b.x, bottom: b.y, right: b.x + b.width, top: b.y + b.height };
  }));
  return embs.map((emb, i) => ({ emb, rotation: (((pages[i].getRotation().angle % 360) + 360) % 360) }));
}

export interface NUpOptions {
  perSheet: 2 | 4 | 6 | 8 | 9 | 16;
  sheet: string;
  order: 'horizontal' | 'vertical';
  marginMm: number;
  gapMm: number;
  borders: boolean;
}

export function nUpGrid(perSheet: number): { cols: number; rows: number; landscape: boolean } {
  switch (perSheet) {
    case 2:
      return { cols: 2, rows: 1, landscape: true };
    case 4:
      return { cols: 2, rows: 2, landscape: false };
    case 6:
      return { cols: 2, rows: 3, landscape: false };
    case 8:
      return { cols: 2, rows: 4, landscape: false };
    case 9:
      return { cols: 3, rows: 3, landscape: false };
    case 16:
      return { cols: 4, rows: 4, landscape: false };
    default:
      throw new Error('Quantidade de páginas por folha não suportada.');
  }
}

/** Retângulos das células numa folha (origem PDF embaixo à esquerda), na ordem de leitura. */
export function nUpCells(sheetW: number, sheetH: number, cols: number, rows: number, margin: number, gap: number, order: 'horizontal' | 'vertical'): Array<{ x: number; y: number; width: number; height: number }> {
  const cw = (sheetW - margin * 2 - gap * (cols - 1)) / cols;
  const ch = (sheetH - margin * 2 - gap * (rows - 1)) / rows;
  if (cw <= 0 || ch <= 0) throw new Error('As margens não cabem na folha.');
  const cells = [];
  for (let i = 0; i < cols * rows; i++) {
    const c = order === 'horizontal' ? i % cols : Math.floor(i / rows);
    const r = order === 'horizontal' ? Math.floor(i / cols) : i % rows;
    cells.push({ x: margin + c * (cw + gap), y: sheetH - margin - (r + 1) * ch - r * gap, width: cw, height: ch });
  }
  return cells;
}

function sheetSize(id: string, landscape: boolean): [number, number] {
  const s = PAGE_SIZES.find((p) => p.id === id) ?? PAGE_SIZES[1];
  return landscape ? [s.h, s.w] : [s.w, s.h];
}

export async function nUpPdf(bytes: Uint8Array, o: NUpOptions): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const embs = await embedAll(out, src);
  const g = nUpGrid(o.perSheet);
  const [W, H] = sheetSize(o.sheet, g.landscape);
  const cells = nUpCells(W, H, g.cols, g.rows, o.marginMm * MM, o.gapMm * MM, o.order);
  for (let i = 0; i < embs.length; i += o.perSheet) {
    const sheet = out.addPage([W, H]);
    for (let k = 0; k < o.perSheet && i + k < embs.length; k++) {
      drawFitted(sheet, embs[i + k].emb, embs[i + k].rotation, cells[k]);
      if (o.borders) sheet.drawRectangle({ ...cells[k], borderColor: hexToPdfRgb('#999999'), borderWidth: 0.5 });
    }
  }
  return out.save({ useObjectStreams: true });
}

/**
 * Ordem de impressão de livreto (grampo no meio): para cada folha, [esquerda, direita]
 * da frente e depois do verso. Índices ≥ total são páginas em branco.
 */
export function bookletOrder(pageCount: number): Array<[number, number]> {
  const n = Math.ceil(pageCount / 4) * 4;
  const out: Array<[number, number]> = [];
  for (let i = 0; i < n / 4; i++) {
    out.push([n - 1 - 2 * i, 2 * i]);
    out.push([2 * i + 1, n - 2 - 2 * i]);
  }
  return out;
}

export async function bookletPdf(bytes: Uint8Array, o: { sheet: string; marginMm: number; gutterMm: number }): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const embs = await embedAll(out, src);
  const [W, H] = sheetSize(o.sheet, true);
  const m = o.marginMm * MM;
  const gutter = o.gutterMm * MM;
  const half = (W - gutter) / 2;
  for (const [l, r] of bookletOrder(embs.length)) {
    const side = out.addPage([W, H]);
    if (l < embs.length) drawFitted(side, embs[l].emb, embs[l].rotation, { x: m, y: m, width: half - m, height: H - 2 * m });
    if (r < embs.length) drawFitted(side, embs[r].emb, embs[r].rotation, { x: half + gutter, y: m, width: half - m, height: H - 2 * m });
  }
  return out.save({ useObjectStreams: true });
}

export interface ResizeOptions {
  mode: 'size' | 'margins';
  size: string;
  customWmm: number;
  customHmm: number;
  /** Mantém a orientação de cada página (paisagem continua paisagem). */
  matchOrientation: boolean;
  /** Margem interna ao redimensionar, ou margens a acrescentar no modo "margins". */
  top: number;
  right: number;
  bottom: number;
  left: number;
  scaleContent: boolean;
}

export async function resizePdf(bytes: Uint8Array, o: ResizeOptions): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const embs = await embedAll(out, src);
  const t = o.top * MM;
  const r = o.right * MM;
  const b = o.bottom * MM;
  const l = o.left * MM;
  for (const { emb, rotation } of embs) {
    const swap = rotation === 90 || rotation === 270;
    const vw = swap ? emb.height : emb.width;
    const vh = swap ? emb.width : emb.height;
    let W: number;
    let H: number;
    if (o.mode === 'margins') {
      W = vw + l + r;
      H = vh + t + b;
    } else {
      const s = o.size === 'custom' ? { w: o.customWmm * MM, h: o.customHmm * MM } : PAGE_SIZES.find((p) => p.id === o.size) ?? PAGE_SIZES[1];
      W = s.w;
      H = s.h;
      if (o.matchOrientation && (vw > vh) !== (W > H)) [W, H] = [H, W];
    }
    if (W < 36 || H < 36 || W > 14400 || H > 14400) throw new Error('Tamanho de página fora do limite (1,3 cm a 5 m).');
    const page = out.addPage([W, H]);
    const rect = { x: l, y: b, width: W - l - r, height: H - t - b };
    if (rect.width <= 0 || rect.height <= 0) throw new Error('As margens não cabem na página.');
    drawFitted(page, emb, rotation, rect, o.mode === 'margins' || !o.scaleContent ? 'none' : 'fit');
  }
  return out.save({ useObjectStreams: true });
}

// ============================================================================
// Assinatura (imagem)
// ============================================================================

export interface SignaturePlacement {
  pageIndex: number;
  /** Posição e tamanho como fração da página visível, a partir do canto superior esquerdo. */
  fx: number;
  fy: number;
  fw: number;
  fh: number;
}

export async function signPdf(bytes: Uint8Array, png: Uint8Array, placements: readonly SignaturePlacement[], extra?: { text: string; fontSize: number }): Promise<Uint8Array> {
  if (placements.length === 0) throw new Error('Posicione a assinatura em ao menos uma página.');
  const doc = await PDFDocument.load(bytes);
  const img = await doc.embedPng(png);
  const font = extra?.text ? await doc.embedFont(StandardFonts.Helvetica) : null;
  const pages = doc.getPages();
  for (const pl of placements) {
    const page = pages[pl.pageIndex];
    if (!page) continue;
    const v = visualBox(page);
    const w = pl.fw * v.width;
    const h = pl.fh * v.height;
    const vx = pl.fx * v.width;
    const vy = v.height - pl.fy * v.height - h;
    const p = visualToUser(v, vx, vy);
    page.drawImage(img, { x: p.x, y: p.y, width: w, height: h, rotate: degrees(p.rotate) });
    if (font && extra) {
      const text = normalizePdfWinAnsiText(extra.text);
      const q = visualToUser(v, vx, vy - extra.fontSize * 1.3);
      page.drawText(text, { x: q.x, y: q.y, size: extra.fontSize, font, color: hexToPdfRgb('#333333'), rotate: degrees(q.rotate) });
    }
  }
  return doc.save({ useObjectStreams: true });
}

// ============================================================================
// Comparar textos de dois PDFs
// ============================================================================

export interface PageDiff {
  page: number;
  parts: Array<{ value: string; added?: boolean; removed?: boolean }>;
  added: number;
  removed: number;
  changed: boolean;
}

const words = (s: string) => (s.match(/\S+/g) ?? []).length;

export function comparePdfTexts(a: readonly string[], b: readonly string[]): { pages: PageDiff[]; addedWords: number; removedWords: number; changedPages: number } {
  const n = Math.max(a.length, b.length);
  const pages: PageDiff[] = [];
  let addedWords = 0;
  let removedWords = 0;
  for (let i = 0; i < n; i++) {
    const ta = (a[i] ?? '').replace(/\s+/g, ' ').trim();
    const tb = (b[i] ?? '').replace(/\s+/g, ' ').trim();
    const parts: PageDiff['parts'] = ta === tb ? [{ value: ta }] : diffWordsWithSpace(ta, tb).map((p) => ({ value: p.value, added: p.added || undefined, removed: p.removed || undefined }));
    const added = parts.filter((p) => p.added).reduce((s, p) => s + words(p.value), 0);
    const removed = parts.filter((p) => p.removed).reduce((s, p) => s + words(p.value), 0);
    addedWords += added;
    removedWords += removed;
    pages.push({ page: i + 1, parts, added, removed, changed: added + removed > 0 || (a[i] === undefined) !== (b[i] === undefined) });
  }
  return { pages, addedWords, removedWords, changedPages: pages.filter((p) => p.changed).length };
}

// ============================================================================
// PDF → HTML (texto)
// ============================================================================

export interface TextItemLite {
  str: string;
  /** Altura da fonte em pontos. */
  height: number;
  /** Coordenada y da linha de base (PDF, de baixo para cima). */
  y: number;
  hasEOL: boolean;
  bold?: boolean;
}

interface Line {
  text: string;
  height: number;
  y: number;
  bold: boolean;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function groupLines(items: readonly TextItemLite[]): Line[] {
  const lines: Line[] = [];
  let cur: Line | null = null;
  for (const it of items) {
    if (!cur || (cur.text && Math.abs(it.y - cur.y) > Math.max(2, it.height * 0.5) && it.str.trim())) {
      if (cur && cur.text.trim()) lines.push(cur);
      cur = { text: '', height: 0, y: it.y, bold: true };
    }
    if (it.str) {
      const sep = cur.text && !cur.text.endsWith(' ') && !it.str.startsWith(' ') ? ' ' : '';
      cur.text += sep + it.str;
      if (it.str.trim()) {
        cur.height = Math.max(cur.height, it.height);
        cur.bold = cur.bold && !!it.bold;
      }
    }
    if (it.hasEOL) {
      if (cur.text.trim()) lines.push(cur);
      cur = null;
    }
  }
  if (cur && cur.text.trim()) lines.push(cur);
  return lines.map((l) => ({ ...l, text: l.text.replace(/\s+/g, ' ').trim() }));
}

/** Converte os itens de texto de cada página em HTML semântico simples (títulos, parágrafos). */
export function textItemsToHtml(pages: ReadonlyArray<readonly TextItemLite[]>, title = 'Documento'): { html: string; body: string; markdown: string } {
  const allLines = pages.map(groupLines);
  // Tamanho do corpo = altura com mais caracteres (títulos são poucos e curtos).
  const chars = new Map<number, number>();
  for (const l of allLines.flat()) if (l.height > 0) chars.set(Math.round(l.height * 2) / 2, (chars.get(Math.round(l.height * 2) / 2) ?? 0) + l.text.length);
  const median = chars.size ? [...chars.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0] : 12;
  const body: string[] = [];
  const md: string[] = [];
  allLines.forEach((lines, pi) => {
    body.push(`<section class="page" id="pagina-${pi + 1}">`);
    let para: string[] = [];
    let prevY: number | null = null;
    let prevH = median;
    const flush = () => {
      if (para.length) {
        const text = para.join(' ').replace(/(\w)- (\w)/g, '$1$2');
        body.push(`<p>${escapeHtml(text)}</p>`);
        md.push(text, '');
      }
      para = [];
    };
    for (const l of lines) {
      const level = l.height >= median * 1.8 ? 1 : l.height >= median * 1.3 ? 2 : l.bold && l.text.length < 90 && l.height >= median ? 3 : 0;
      const gap = prevY === null ? 0 : Math.abs(prevY - l.y);
      if (level) {
        flush();
        body.push(`<h${level}>${escapeHtml(l.text)}</h${level}>`);
        md.push(`${'#'.repeat(level)} ${l.text}`, '');
      } else {
        // Espaço vertical maior que ~1,6 linha separa parágrafos.
        if (prevY !== null && gap > Math.max(prevH, l.height) * 1.6) flush();
        para.push(l.text);
      }
      prevY = l.y;
      prevH = l.height || median;
    }
    flush();
    body.push('</section>');
    if (pi < allLines.length - 1) md.push('---', '');
  });
  const bodyHtml = body.join('\n');
  const html = `<!DOCTYPE html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${escapeHtml(title)}</title>\n<style>body{font:16px/1.6 system-ui,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem;color:#1e293b}.page+.page{border-top:1px dashed #cbd5e1;margin-top:2rem;padding-top:1rem}</style>\n</head>\n<body>\n${bodyHtml}\n</body>\n</html>\n`;
  return { html, body: bodyHtml, markdown: md.join('\n').trim() + '\n' };
}
