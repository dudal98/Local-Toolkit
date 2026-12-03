/**
 * Extração de imagens embutidas em arquivos PDF usando pdf-lib (sem renderizar
 * a página inteira). Lógica pura de leitura de streams, preditores e espaços de cor.
 */
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
  decodePDFRawStream,
} from 'pdf-lib';

export interface ExtractedPdfImage {
  id: string;
  /** Páginas (1-based) em que a imagem aparece. */
  pages: number[];
  width: number;
  height: number;
  bits: number;
  colorSpace: string;
  filter: string;
  kind: 'jpeg' | 'jp2' | 'rgba' | 'unsupported';
  jpegBytes?: Uint8Array;
  jp2Bytes?: Uint8Array;
  rgba?: Uint8ClampedArray;
  hasAlpha: boolean;
  rawBytes: number;
}

function resolveObj<T>(doc: PDFDocument, val: unknown): T | undefined {
  if (val instanceof PDFRef) return doc.context.lookup(val) as T;
  return val as T | undefined;
}

function numVal(doc: PDFDocument, val: unknown): number | undefined {
  const r = resolveObj<unknown>(doc, val);
  return r instanceof PDFNumber ? r.asNumber() : undefined;
}

function nameStr(val: unknown): string {
  return val instanceof PDFName ? val.decodeText() : '';
}

function filterNames(doc: PDFDocument, dict: PDFDict): string[] {
  const f = resolveObj<unknown>(doc, dict.get(PDFName.of('Filter')));
  if (f instanceof PDFName) return [f.decodeText()];
  if (f instanceof PDFArray) {
    const out: string[] = [];
    for (let i = 0; i < f.size(); i++) {
      const item = resolveObj<unknown>(doc, f.get(i));
      if (item instanceof PDFName) out.push(item.decodeText());
    }
    return out;
  }
  return [];
}

/** Desfaz o filtro PNG Predictor (Predictor >= 10) aplicado a streams Flate/LZW em PDFs. */
export function unfilterPngPredictor(
  data: Uint8Array,
  columns: number,
  colors: number,
  bpc: number,
): Uint8Array {
  const bpp = Math.max(1, Math.ceil((colors * bpc) / 8));
  const rowBytes = Math.ceil((columns * colors * bpc) / 8);
  const stride = rowBytes + 1;
  const rows = Math.floor(data.length / stride);
  const out = new Uint8Array(rows * rowBytes);

  for (let r = 0; r < rows; r++) {
    const srcOff = r * stride;
    const dstOff = r * rowBytes;
    const filterType = data[srcOff];
    const prevOff = dstOff - rowBytes;

    for (let i = 0; i < rowBytes; i++) {
      const x = data[srcOff + 1 + i];
      const a = i >= bpp ? out[dstOff + i - bpp] : 0;
      const b = r > 0 ? out[prevOff + i] : 0;
      const c = r > 0 && i >= bpp ? out[prevOff + i - bpp] : 0;

      let val = x;
      if (filterType === 1) val = x + a;
      else if (filterType === 2) val = x + b;
      else if (filterType === 3) val = x + ((a + b) >> 1);
      else if (filterType === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        val = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      }
      out[dstOff + i] = val & 0xff;
    }
  }
  return out;
}

/** Desfaz o predictor TIFF 2 (diferenciação horizontal). */
function unfilterTiffPredictor(data: Uint8Array, columns: number, colors: number, bpc: number): Uint8Array {
  if (bpc !== 8) return data;
  const rowBytes = columns * colors;
  const rows = Math.floor(data.length / rowBytes);
  const out = data.slice();
  for (let r = 0; r < rows; r++) {
    const off = r * rowBytes;
    for (let i = colors; i < rowBytes; i++) {
      out[off + i] = (out[off + i] + out[off + i - colors]) & 0xff;
    }
  }
  return out;
}

function decodeStreamBytes(doc: PDFDocument, stream: PDFRawStream): Uint8Array {
  const decoded = decodePDFRawStream(stream).decode();
  const dict = stream.dict;
  const parms = resolveObj<unknown>(doc, dict.get(PDFName.of('DecodeParms')));
  const pDict = parms instanceof PDFArray ? resolveObj<PDFDict>(doc, parms.get(0)) : parms instanceof PDFDict ? parms : undefined;
  if (!pDict) return decoded;

  const predictor = numVal(doc, pDict.get(PDFName.of('Predictor'))) ?? 1;
  if (predictor <= 1) return decoded;

  const columns = numVal(doc, pDict.get(PDFName.of('Columns'))) ?? numVal(doc, dict.get(PDFName.of('Width'))) ?? 1;
  const colors = numVal(doc, pDict.get(PDFName.of('Colors'))) ?? 1;
  const bpc = numVal(doc, pDict.get(PDFName.of('BitsPerComponent'))) ?? 8;

  if (predictor >= 10) return unfilterPngPredictor(decoded, columns, colors, bpc);
  if (predictor === 2) return unfilterTiffPredictor(decoded, columns, colors, bpc);
  return decoded;
}

/** Lê amostras de 1, 2, 4 ou 8 bits por componente e normaliza para 0..255. */
function unpackSamples(raw: Uint8Array, width: number, height: number, channels: number, bpc: number): Uint8Array {
  if (bpc === 8) return raw;
  const total = width * height * channels;
  const out = new Uint8Array(total);
  const rowSamples = width * channels;
  const rowBytes = Math.ceil((rowSamples * bpc) / 8);
  const mask = (1 << bpc) - 1;
  const scale = 255 / mask;

  for (let y = 0; y < height; y++) {
    const rOff = y * rowBytes;
    const dOff = y * rowSamples;
    for (let s = 0; s < rowSamples; s++) {
      const bitPos = s * bpc;
      const byteIdx = rOff + (bitPos >> 3);
      if (byteIdx >= raw.length) break;
      const shift = 8 - bpc - (bitPos & 7);
      const val = (raw[byteIdx] >> shift) & mask;
      out[dOff + s] = Math.round(val * scale);
    }
  }
  return out;
}

export interface SampleConversionOptions {
  width: number;
  height: number;
  bpc: number;
  channels: number;
  palette?: Uint8Array;
  paletteChannels?: number;
  invert?: boolean;
  smask?: Uint8Array;
}

/** Converte amostras decodificadas (RGB, Gray, CMYK ou Indexado) para RGBA. */
export function rawSamplesToRgba(raw: Uint8Array, o: SampleConversionOptions): Uint8ClampedArray {
  const { width, height, bpc, channels, palette, paletteChannels = 3, invert = false, smask } = o;
  const pixels = width * height;
  const rgba = new Uint8ClampedArray(pixels * 4);

  if (palette) {
    const idxSamples = bpc === 8 ? raw : unpackSamples(raw, width, height, 1, bpc);
    // Quando bpc < 8 em Indexed, unpackSamples escala para 0..255; precisamos do índice cru.
    const rawIndices =
      bpc === 8
        ? idxSamples
        : (() => {
            const out = new Uint8Array(pixels);
            const rowBytes = Math.ceil((width * bpc) / 8);
            const mask = (1 << bpc) - 1;
            for (let y = 0; y < height; y++) {
              for (let x = 0; x < width; x++) {
                const bitPos = x * bpc;
                const b = raw[y * rowBytes + (bitPos >> 3)] ?? 0;
                out[y * width + x] = (b >> (8 - bpc - (bitPos & 7))) & mask;
              }
            }
            return out;
          })();

    for (let i = 0; i < pixels; i++) {
      const idx = rawIndices[i] ?? 0;
      const pOff = idx * paletteChannels;
      let r = 0;
      let g = 0;
      let b = 0;
      if (paletteChannels === 1) {
        r = g = b = palette[pOff] ?? 0;
      } else if (paletteChannels === 4) {
        const c = (palette[pOff] ?? 0) / 255;
        const m = (palette[pOff + 1] ?? 0) / 255;
        const y = (palette[pOff + 2] ?? 0) / 255;
        const k = (palette[pOff + 3] ?? 0) / 255;
        r = Math.round(255 * (1 - c) * (1 - k));
        g = Math.round(255 * (1 - m) * (1 - k));
        b = Math.round(255 * (1 - y) * (1 - k));
      } else {
        r = palette[pOff] ?? 0;
        g = palette[pOff + 1] ?? 0;
        b = palette[pOff + 2] ?? 0;
      }
      const d = i * 4;
      rgba[d] = r;
      rgba[d + 1] = g;
      rgba[d + 2] = b;
      rgba[d + 3] = smask ? (smask[i] ?? 255) : 255;
    }
    return rgba;
  }

  const samples = unpackSamples(raw, width, height, channels, bpc);
  for (let i = 0; i < pixels; i++) {
    const s = i * channels;
    const d = i * 4;
    let r = 0;
    let g = 0;
    let b = 0;
    if (channels === 1) {
      const v = samples[s] ?? 0;
      r = g = b = invert ? 255 - v : v;
    } else if (channels === 3) {
      r = samples[s] ?? 0;
      g = samples[s + 1] ?? 0;
      b = samples[s + 2] ?? 0;
      if (invert) {
        r = 255 - r;
        g = 255 - g;
        b = 255 - b;
      }
    } else if (channels === 4) {
      let c = (samples[s] ?? 0) / 255;
      let m = (samples[s + 1] ?? 0) / 255;
      let y = (samples[s + 2] ?? 0) / 255;
      let k = (samples[s + 3] ?? 0) / 255;
      if (invert) {
        c = 1 - c;
        m = 1 - m;
        y = 1 - y;
        k = 1 - k;
      }
      r = Math.round(255 * (1 - c) * (1 - k));
      g = Math.round(255 * (1 - m) * (1 - k));
      b = Math.round(255 * (1 - y) * (1 - k));
    }
    rgba[d] = r;
    rgba[d + 1] = g;
    rgba[d + 2] = b;
    rgba[d + 3] = smask ? (smask[i] ?? 255) : 255;
  }
  return rgba;
}

interface ColorSpaceInfo {
  label: string;
  channels: number;
  palette?: Uint8Array;
  paletteChannels?: number;
}

function readLookupBytes(doc: PDFDocument, val: unknown): Uint8Array | undefined {
  const obj = resolveObj<unknown>(doc, val);
  if (obj instanceof PDFRawStream) return decodeStreamBytes(doc, obj);
  if (obj instanceof PDFHexString) return obj.asBytes();
  if (obj instanceof PDFString) return obj.asBytes();
  return undefined;
}

function resolveColorSpace(doc: PDFDocument, csVal: unknown): ColorSpaceInfo {
  const cs = resolveObj<unknown>(doc, csVal);
  if (cs instanceof PDFName) {
    const n = cs.decodeText();
    if (n === 'DeviceGray' || n === 'CalGray') return { label: n, channels: 1 };
    if (n === 'DeviceCMYK') return { label: n, channels: 4 };
    return { label: n || 'DeviceRGB', channels: 3 };
  }
  if (cs instanceof PDFArray && cs.size() > 0) {
    const head = nameStr(resolveObj<unknown>(doc, cs.get(0)));
    if (head === 'ICCBased' && cs.size() > 1) {
      const icc = resolveObj<PDFStream>(doc, cs.get(1));
      const n = icc ? numVal(doc, icc.dict.get(PDFName.of('N'))) ?? 3 : 3;
      return { label: `ICCBased (${n} canais)`, channels: n };
    }
    if (head === 'CalGray') return { label: 'CalGray', channels: 1 };
    if (head === 'CalRGB') return { label: 'CalRGB', channels: 3 };
    if (head === 'Indexed' && cs.size() >= 4) {
      const base = resolveColorSpace(doc, cs.get(1));
      const palette = readLookupBytes(doc, cs.get(3));
      return { label: `Indexed (${base.label})`, channels: 1, palette, paletteChannels: base.channels };
    }
    if (head === 'Separation' || head === 'DeviceN') {
      return { label: head, channels: 1 };
    }
    return { label: head || 'Desconhecido', channels: 3 };
  }
  return { label: 'DeviceRGB', channels: 3 };
}

function readSMask(doc: PDFDocument, dict: PDFDict, width: number, height: number): Uint8Array | undefined {
  const smask = resolveObj<unknown>(doc, dict.get(PDFName.of('SMask')));
  if (!(smask instanceof PDFRawStream)) return undefined;
  try {
    const filters = filterNames(doc, smask.dict);
    if (filters.includes('DCTDecode') || filters.includes('JPXDecode')) return undefined;
    const raw = decodeStreamBytes(doc, smask);
    const sw = numVal(doc, smask.dict.get(PDFName.of('Width'))) ?? width;
    const sh = numVal(doc, smask.dict.get(PDFName.of('Height'))) ?? height;
    const sbpc = numVal(doc, smask.dict.get(PDFName.of('BitsPerComponent'))) ?? 8;
    if (sw !== width || sh !== height) return undefined;
    return unpackSamples(raw, sw, sh, 1, sbpc);
  } catch {
    return undefined;
  }
}

/** Percorre os XObjects de uma página (incluindo Form XObjects aninhados) para mapear imagem → página. */
function collectPageImageRefs(
  doc: PDFDocument,
  resourcesVal: unknown,
  pageNumber: number,
  pageMap: Map<string, Set<number>>,
  smaskRefs: Set<string>,
  visitedForms: Set<string>,
): void {
  const res = resolveObj<PDFDict>(doc, resourcesVal);
  if (!(res instanceof PDFDict)) return;
  const xobjs = resolveObj<PDFDict>(doc, res.get(PDFName.of('XObject')));
  if (!(xobjs instanceof PDFDict)) return;

  for (const [, refOrObj] of xobjs.entries()) {
    const refStr = refOrObj instanceof PDFRef ? refOrObj.toString() : undefined;
    const obj = resolveObj<unknown>(doc, refOrObj);
    if (!(obj instanceof PDFRawStream)) continue;
    const subtype = nameStr(resolveObj<unknown>(doc, obj.dict.get(PDFName.of('Subtype'))));
    if (subtype === 'Image' && refStr) {
      let set = pageMap.get(refStr);
      if (!set) {
        set = new Set<number>();
        pageMap.set(refStr, set);
      }
      set.add(pageNumber);
      const sm = obj.dict.get(PDFName.of('SMask'));
      if (sm instanceof PDFRef) smaskRefs.add(sm.toString());
    } else if (subtype === 'Form') {
      if (refStr && visitedForms.has(refStr)) continue;
      if (refStr) visitedForms.add(refStr);
      const formRes = obj.dict.get(PDFName.of('Resources'));
      if (formRes) collectPageImageRefs(doc, formRes, pageNumber, pageMap, smaskRefs, visitedForms);
    }
  }
}

/** Extrai todas as imagens embutidas de um PDF sem renderizar páginas. */
export async function extractPdfImages(bytes: Uint8Array): Promise<ExtractedPdfImage[]> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });

  const pageMap = new Map<string, Set<number>>();
  const smaskRefs = new Set<string>();
  const pages = doc.getPages();
  for (let i = 0; i < pages.length; i++) {
    collectPageImageRefs(doc, pages[i].node.Resources(), i + 1, pageMap, smaskRefs, new Set());
  }

  const out: ExtractedPdfImage[] = [];
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const refStr = ref.toString();
    // Ignorar máscaras de transparência puras (elas já são aplicadas às imagens principais).
    if (smaskRefs.has(refStr)) continue;

    const subtype = nameStr(resolveObj<unknown>(doc, obj.dict.get(PDFName.of('Subtype'))));
    if (subtype !== 'Image') continue;

    const width = numVal(doc, obj.dict.get(PDFName.of('Width'))) ?? 0;
    const height = numVal(doc, obj.dict.get(PDFName.of('Height'))) ?? 0;
    if (width < 1 || height < 1) continue;

    const bits = numVal(doc, obj.dict.get(PDFName.of('BitsPerComponent'))) ?? 1;
    const isMask = obj.dict.get(PDFName.of('ImageMask'))?.toString() === 'true';
    const filters = filterNames(doc, obj.dict);
    const filterLabel = filters.length ? filters.join(' + ') : 'Sem compressão';
    const csInfo = isMask ? { label: 'Máscara', channels: 1 } : resolveColorSpace(doc, obj.dict.get(PDFName.of('ColorSpace')));
    const pageNums = [...(pageMap.get(refStr) ?? [])].sort((a, b) => a - b);

    // JPEG embutido diretamente (DCTDecode).
    if (filters.length === 1 && filters[0] === 'DCTDecode') {
      out.push({
        id: refStr,
        pages: pageNums,
        width,
        height,
        bits,
        colorSpace: csInfo.label,
        filter: filterLabel,
        kind: 'jpeg',
        jpegBytes: obj.contents.slice(),
        hasAlpha: false,
        rawBytes: obj.contents.length,
      });
      continue;
    }

    // JPEG 2000 (JPXDecode).
    if (filters.length === 1 && filters[0] === 'JPXDecode') {
      out.push({
        id: refStr,
        pages: pageNums,
        width,
        height,
        bits,
        colorSpace: csInfo.label,
        filter: filterLabel,
        kind: 'jp2',
        jp2Bytes: obj.contents.slice(),
        hasAlpha: false,
        rawBytes: obj.contents.length,
      });
      continue;
    }

    try {
      const raw = decodeStreamBytes(doc, obj);
      const smask = readSMask(doc, obj.dict, width, height);
      const decodeArr = resolveObj<unknown>(doc, obj.dict.get(PDFName.of('Decode')));
      const firstDecode = decodeArr instanceof PDFArray ? numVal(doc, decodeArr.get(0)) : undefined;
      const invert = firstDecode === 1;

      const rgba = rawSamplesToRgba(raw, {
        width,
        height,
        bpc: bits,
        channels: csInfo.channels,
        palette: csInfo.palette,
        paletteChannels: csInfo.paletteChannels,
        invert,
        smask,
      });

      out.push({
        id: refStr,
        pages: pageNums,
        width,
        height,
        bits,
        colorSpace: csInfo.label,
        filter: filterLabel,
        kind: 'rgba',
        rgba,
        hasAlpha: !!smask,
        rawBytes: obj.contents.length,
      });
    } catch {
      out.push({
        id: refStr,
        pages: pageNums,
        width,
        height,
        bits,
        colorSpace: csInfo.label,
        filter: filterLabel,
        kind: 'unsupported',
        hasAlpha: false,
        rawBytes: obj.contents.length,
      });
    }
  }

  // Ordenar pela primeira página em que aparecem.
  out.sort((a, b) => (a.pages[0] ?? Infinity) - (b.pages[0] ?? Infinity));
  return out;
}
