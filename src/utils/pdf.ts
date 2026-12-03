import { EncryptedPDFError } from 'pdf-lib';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export type PdfJsModule = typeof import('pdfjs-dist');
export const PDF_WORKER_URL: string = pdfWorkerUrl;

export const MAX_CANVAS_DIMENSION = 16384;

export const PDF_PAGE_SIZES = {
  a4: [595.28, 841.89] as const,
  letter: [612, 792] as const,
} as const;

export const PDF_MARGIN_PRESETS = {
  none: 0,
  small: 20,
  medium: 40,
} as const;

export type PdfPageSizePreset = 'a4' | 'letter' | 'fit';
export type PdfPageOrientation = 'auto' | 'portrait' | 'landscape';
export type PdfMarginPreset = 'none' | 'small' | 'medium';
export type RotationDegrees = 0 | 90 | 180 | 270;

export interface PageRangeResult {
  valid: boolean;
  indices: number[];
  pages: number[];
  error?: string;
}

export interface ImagePlacement {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OrganizePageState {
  sourceIndex: number;
  originalPageNumber: number;
  initialRotation: RotationDegrees;
  rotation: RotationDegrees;
  deleted: boolean;
  /** 0 ou ausente = página original; 1, 2... = cópias criadas pelo usuário. */
  copy?: number;
}

export interface OrganizeExportOperation {
  sourceIndex: number;
  rotation: RotationDegrees;
}

export interface OrganizeExportPlan {
  valid: boolean;
  operations: OrganizeExportOperation[];
  error?: string;
}

let pdfJsPromise: Promise<PdfJsModule> | null = null;

/**
 * Carrega `pdfjs-dist` sob demanda e configura o worker local empacotado (`?url`).
 * Evita importar `pdfjs-dist` no topo para manter os testes Vitest em Node limpos.
 */
export async function loadPdfJs(): Promise<PdfJsModule> {
  if (!pdfJsPromise) {
    pdfJsPromise = import('pdfjs-dist')
      .then((pdfjsLib) => {
        if (pdfjsLib.GlobalWorkerOptions.workerSrc !== pdfWorkerUrl) {
          pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
        }
        return pdfjsLib;
      })
      .catch((err) => {
        pdfJsPromise = null;
        throw err;
      });
  }
  return pdfJsPromise;
}

/** Alias semântico para configurar o worker local de `pdfjs-dist`. */
export async function configurePdfWorker(): Promise<PdfJsModule> {
  return loadPdfJs();
}

/**
 * Interpreta expressões de páginas 1-based (ex: "1-3, 5, 8-10") preservando a ordem
 * de aparição e removendo duplicatas. Retorna índices 0-based (`indices`) e páginas 1-based (`pages`).
 */
export function parsePageRanges(expr: string, totalPages: number): PageRangeResult {
  if (!Number.isInteger(totalPages) || totalPages < 1) {
    return {
      valid: false,
      indices: [],
      pages: [],
      error: 'O documento não possui páginas válidas.',
    };
  }

  const trimmed = expr.trim();
  if (trimmed.length === 0) {
    return {
      valid: false,
      indices: [],
      pages: [],
      error: 'Informe ao menos uma página ou intervalo (ex: 1-3, 5).',
    };
  }

  const rawParts = trimmed.split(',');
  const seen = new Set<number>();
  const pages: number[] = [];

  for (const rawPart of rawParts) {
    const part = rawPart.trim();
    if (part.length === 0) {
      return {
        valid: false,
        indices: [],
        pages: [],
        error: 'Sintaxe inválida: remova vírgulas extras ou vazias.',
      };
    }

    const singleMatch = /^(\d+)$/.exec(part);
    if (singleMatch) {
      const pageNum = Number(singleMatch[1]);
      if (!Number.isSafeInteger(pageNum) || pageNum < 1 || pageNum > totalPages) {
        return {
          valid: false,
          indices: [],
          pages: [],
          error: `Página fora do intervalo permitido (1 a ${totalPages}): "${part}".`,
        };
      }
      if (!seen.has(pageNum)) {
        seen.add(pageNum);
        pages.push(pageNum);
      }
      continue;
    }

    const rangeMatch = /^(\d+)\s*-\s*(\d+)$/.exec(part);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);

      if (
        !Number.isSafeInteger(start) ||
        !Number.isSafeInteger(end) ||
        start < 1 ||
        end < 1 ||
        start > totalPages ||
        end > totalPages
      ) {
        return {
          valid: false,
          indices: [],
          pages: [],
          error: `Página fora do intervalo permitido (1 a ${totalPages}): "${part}".`,
        };
      }

      if (start > end) {
        return {
          valid: false,
          indices: [],
          pages: [],
          error: `Intervalo invertido: "${part}". O número inicial deve ser menor ou igual ao final.`,
        };
      }

      for (let p = start; p <= end; p += 1) {
        if (!seen.has(p)) {
          seen.add(p);
          pages.push(p);
        }
      }
      continue;
    }

    return {
      valid: false,
      indices: [],
      pages: [],
      error: `Intervalo inválido: "${part}". Use números ou faixas como 1-3, 5.`,
    };
  }

  return {
    valid: true,
    indices: pages.map((p) => p - 1),
    pages,
  };
}

/**
 * Normaliza qualquer ângulo em graus para múltiplos canônicos de 90° (`0 | 90 | 180 | 270`),
 * evitando valores negativos, voltas completas e `-0`.
 */
export function normalizeRotation(deg: number): RotationDegrees {
  if (!Number.isFinite(deg)) return 0;
  const snapped = Math.round(deg / 90) * 90;
  const mod = ((snapped % 360) + 360) % 360;
  if (mod === 90) return 90;
  if (mod === 180) return 180;
  if (mod === 270) return 270;
  return 0;
}

/**
 * Reordena uma lista de forma imutável movendo o item de `fromIndex` para `toIndex`.
 * Retorna uma cópia rasa se os índices forem inválidos ou iguais.
 */
export function reorderList<T>(items: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (
    !Number.isInteger(fromIndex) ||
    !Number.isInteger(toIndex) ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return [...items];
  }

  const copy = [...items];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

/**
 * Calcula o retângulo centralizado com ajuste proporcional (aspect-fit) na origem
 * inferior-esquerda utilizada por `pdf-lib` (`page.drawImage`).
 */
export function computeImagePlacement(
  imgW: number,
  imgH: number,
  pageW: number,
  pageH: number,
  margin = 0,
): ImagePlacement {
  if (
    !Number.isFinite(imgW) ||
    !Number.isFinite(imgH) ||
    !Number.isFinite(pageW) ||
    !Number.isFinite(pageH) ||
    imgW <= 0 ||
    imgH <= 0 ||
    pageW <= 0 ||
    pageH <= 0
  ) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }

  const rawMargin = Number.isFinite(margin) && margin > 0 ? margin : 0;
  const maxAllowedMargin =
    pageW <= 2 || pageH <= 2 ? 0 : Math.max(0, Math.min(pageW, pageH) / 2 - 1);
  const effectiveMargin = Math.min(rawMargin, maxAllowedMargin);

  const availW = Math.max(1, pageW - 2 * effectiveMargin);
  const availH = Math.max(1, pageH - 2 * effectiveMargin);
  const scale = Math.min(availW / imgW, availH / imgH);

  const width = imgW * scale;
  const height = imgH * scale;
  const x = (pageW - width) / 2;
  const y = (pageH - height) / 2;

  return { x, y, width, height };
}

/**
 * Resolve as dimensões da página PDF em pontos (pt) conforme preset, orientação e margem.
 */
export function resolvePdfPageDimensions(
  imgW: number,
  imgH: number,
  sizePreset: PdfPageSizePreset,
  orientation: PdfPageOrientation,
  marginPt = 0,
): { width: number; height: number } {
  const safeImgW = Number.isFinite(imgW) && imgW > 0 ? imgW : 1;
  const safeImgH = Number.isFinite(imgH) && imgH > 0 ? imgH : 1;
  const safeMargin = Number.isFinite(marginPt) && marginPt > 0 ? marginPt : 0;

  if (sizePreset === 'fit') {
    return {
      width: Math.max(1, safeImgW) + 2 * safeMargin,
      height: Math.max(1, safeImgH) + 2 * safeMargin,
    };
  }

  const [shortSide, longSide] = PDF_PAGE_SIZES[sizePreset];
  const effectiveOrientation =
    orientation === 'auto'
      ? safeImgW > safeImgH
        ? 'landscape'
        : 'portrait'
      : orientation;

  return effectiveOrientation === 'landscape'
    ? { width: longSide, height: shortSide }
    : { width: shortSide, height: longSide };
}

/**
 * Gera um nome de arquivo com número de página preenchido com zeros à esquerda.
 */
export function formatPageFilename(
  base: string,
  pageNum: number,
  totalPages: number,
  ext: string,
): string {
  const cleanBase = base.trim() || 'documento';
  const cleanExt = ext.trim().replace(/^\.+/, '').toLowerCase() || 'pdf';
  const safeTotal = Number.isFinite(totalPages) && totalPages >= 1 ? Math.floor(totalPages) : 1;
  const safePage = Number.isFinite(pageNum) && pageNum >= 1 ? Math.floor(pageNum) : 1;
  const padWidth = Math.max(2, String(safeTotal).length);
  const padded = String(safePage).padStart(padWidth, '0');
  return `${cleanBase}-pagina-${padded}.${cleanExt}`;
}

/**
 * Calcula uma escala adequada para miniaturas de páginas PDF sem sobrecarregar a memória.
 */
export function computeThumbnailScale(
  pageWidth: number,
  pageHeight: number,
  maxSidePx = 240,
): number {
  if (
    !Number.isFinite(pageWidth) ||
    !Number.isFinite(pageHeight) ||
    pageWidth <= 0 ||
    pageHeight <= 0
  ) {
    return 0.3;
  }
  const targetMax = Number.isFinite(maxSidePx) && maxSidePx > 0 ? maxSidePx : 240;
  const longestSide = Math.max(pageWidth, pageHeight);
  return Math.min(0.6, Math.max(0.15, targetMax / longestSide));
}

/** Cria a lista inicial de páginas para organização a partir das rotações iniciais (0-based). */
export function createOrganizePages(initialRotations: readonly number[]): OrganizePageState[] {
  return initialRotations.map((deg, idx) => {
    const normalized = normalizeRotation(deg);
    return {
      sourceIndex: idx,
      originalPageNumber: idx + 1,
      initialRotation: normalized,
      rotation: normalized,
      deleted: false,
    };
  });
}

/** Rotaciona uma página específica no estado de organização de forma imutável. */
export function rotateOrganizePage(
  pages: readonly OrganizePageState[],
  index: number,
  deltaDeg: number,
): OrganizePageState[] {
  if (!Number.isInteger(index) || index < 0 || index >= pages.length) {
    return [...pages];
  }
  return pages.map((page, idx) =>
    idx === index
      ? { ...page, rotation: normalizeRotation(page.rotation + deltaDeg) }
      : page,
  );
}

/** Rotaciona todas as páginas (por padrão todas as não removidas, ou todas se especificado). */
export function rotateAllOrganizePages(
  pages: readonly OrganizePageState[],
  deltaDeg: number,
  includeDeleted = false,
): OrganizePageState[] {
  return pages.map((page) =>
    includeDeleted || !page.deleted
      ? { ...page, rotation: normalizeRotation(page.rotation + deltaDeg) }
      : page,
  );
}

/** Alterna o estado de exclusão (`deleted`) de uma página específica. */
export function toggleDeleteOrganizePage(
  pages: readonly OrganizePageState[],
  index: number,
): OrganizePageState[] {
  if (!Number.isInteger(index) || index < 0 || index >= pages.length) {
    return [...pages];
  }
  return pages.map((page, idx) =>
    idx === index ? { ...page, deleted: !page.deleted } : page,
  );
}

/** Reordena uma página no estado de organização. */
export function moveOrganizePage(
  pages: readonly OrganizePageState[],
  fromIndex: number,
  toIndex: number,
): OrganizePageState[] {
  return reorderList(pages, fromIndex, toIndex);
}

/** Restaura a ordem original, rotação inicial, desmarca páginas removidas e descarta cópias. */
export function resetOrganizePages(pages: readonly OrganizePageState[]): OrganizePageState[] {
  return pages
    .filter((page) => !page.copy)
    .sort((a, b) => a.sourceIndex - b.sourceIndex)
    .map((page) => ({
      ...page,
      rotation: page.initialRotation,
      deleted: false,
    }));
}

/** Constrói o plano de exportação validando que ao menos uma página ativa permaneça. */
export function buildExportPlan(pages: readonly OrganizePageState[]): OrganizeExportPlan {
  const operations: OrganizeExportOperation[] = [];
  for (const page of pages) {
    if (!page.deleted) {
      operations.push({
        sourceIndex: page.sourceIndex,
        rotation: normalizeRotation(page.rotation),
      });
    }
  }

  if (operations.length === 0) {
    return {
      valid: false,
      operations: [],
      error: 'Selecione pelo menos uma página para exportar o PDF.',
    };
  }

  return {
    valid: true,
    operations,
  };
}

/**
 * Converte erros de `pdf-lib` e `pdfjs-dist` em mensagens claras em português.
 */
export function formatPdfError(err: unknown, fallback: string): string {
  if (err instanceof EncryptedPDFError) {
    return 'Este PDF está protegido por senha/criptografia e não pode ser processado diretamente.';
  }

  if (err instanceof Error) {
    const name = err.name.toLowerCase();
    const msg = err.message.toLowerCase();

    if (
      name === 'encryptedpdferror' ||
      name === 'passwordexception' ||
      msg.includes('encrypted') ||
      msg.includes('password')
    ) {
      return 'Este PDF está protegido por senha/criptografia e não pode ser processado diretamente.';
    }

    if (
      msg.includes('no pdf header') ||
      msg.includes('invalid pdf') ||
      name === 'invalidpdfexception'
    ) {
      return 'O arquivo selecionado não é um PDF válido ou está corrompido.';
    }

    if (err.message.trim().length > 0) {
      return err.message;
    }
  }

  return fallback;
}

/**
 * Converte um `Uint8Array` de PDF em `Blob`, usando `.slice()` para compatibilidade
 * estrita com `BlobPart` no TypeScript 5.7+.
 */
export function pdfBytesToBlob(bytes: Uint8Array): Blob {
  return new Blob([bytes.slice()], { type: 'application/pdf' });
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Não foi possível decodificar a imagem "${file.name}".`));
    };
    img.src = objectUrl;
  });
}

/**
 * Transcodifica uma imagem suportada pelo navegador (WebP, GIF, BMP, SVG ou fallback PNG/JPEG)
 * para bytes PNG usando Canvas local em memória.
 */
export async function transcodeImageToPngBytes(file: File): Promise<Uint8Array> {
  if (typeof document === 'undefined') {
    throw new Error('A transcodificação de imagens requer um ambiente de navegador com DOM.');
  }

  let bitmap: ImageBitmap | null = null;
  let source: CanvasImageSource;
  let width = 0;
  let height = 0;

  if (typeof createImageBitmap === 'function') {
    try {
      bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      source = bitmap;
      width = bitmap.width;
      height = bitmap.height;
    } catch {
      bitmap = null;
      const img = await loadImageElement(file);
      source = img;
      width = img.naturalWidth || img.width;
      height = img.naturalHeight || img.height;
    }
  } else {
    const img = await loadImageElement(file);
    source = img;
    width = img.naturalWidth || img.width;
    height = img.naturalHeight || img.height;
  }

  const canvas = document.createElement('canvas');
  try {
    if (width <= 0 || height <= 0) {
      throw new Error(`A imagem "${file.name}" possui dimensões inválidas.`);
    }
    if (width > MAX_CANVAS_DIMENSION || height > MAX_CANVAS_DIMENSION) {
      throw new Error(
        `A imagem "${file.name}" excede o limite de ${MAX_CANVAS_DIMENSION}px por lado.`,
      );
    }

    canvas.width = Math.round(width);
    canvas.height = Math.round(height);

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Contexto Canvas 2D indisponível neste navegador.');
    }

    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error(`Falha ao converter "${file.name}" para PNG.`));
        }
      }, 'image/png');
    });

    const buffer = await pngBlob.arrayBuffer();
    return new Uint8Array(buffer);
  } finally {
    bitmap?.close();
    canvas.width = 0;
    canvas.height = 0;
  }
}
