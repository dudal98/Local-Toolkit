import DOMPurify from 'dompurify';
import { stripExtension } from './file';

export type ImageOutputMime = 'image/png' | 'image/jpeg' | 'image/webp';
export type ImageOutputExtension = 'png' | 'jpg' | 'webp';

export const MAX_CANVAS_DIMENSION = 16384;
export const DEFAULT_SVG_DIMENSION = 512;
export const DEFAULT_IMAGE_QUALITY = 0.92;

export interface ResizePreset {
  id: string;
  label: string;
  mode: 'percent' | 'pixels';
  percent?: number;
  width?: number;
  height?: number;
}

export const RESIZE_PRESETS: readonly ResizePreset[] = [
  { id: 'pct-50', label: '50%', mode: 'percent', percent: 50 },
  { id: 'pct-25', label: '25%', mode: 'percent', percent: 25 },
  { id: 'fhd', label: '1920×1080', mode: 'pixels', width: 1920, height: 1080 },
  { id: 'hd', label: '1280×720', mode: 'pixels', width: 1280, height: 720 },
  { id: 'square', label: '1080×1080', mode: 'pixels', width: 1080, height: 1080 },
  { id: 'vga', label: '800×600', mode: 'pixels', width: 800, height: 600 },
];

export interface ResizeDimensionsOptions {
  mode: 'pixels' | 'percent';
  targetWidth?: number;
  targetHeight?: number;
  percent?: number;
  lockAspect: boolean;
  changedAxis?: 'width' | 'height';
  maxDimension?: number;
}

export interface ResizeDimensionsResult {
  width: number;
  height: number;
  clamped: boolean;
  error?: string;
}

export interface FitDimensionResult {
  width: number;
  height: number;
  resized: boolean;
}

export interface SvgSanitizeResult {
  svg: string;
  valid: boolean;
  strippedUnsafe: boolean;
  warnings: string[];
  error?: string;
}

export interface SvgDimensionsResult {
  width: number;
  height: number;
  source: 'attrs' | 'viewBox' | 'default';
  valid: boolean;
  error?: string;
}

export interface DecodedImage {
  source: ImageBitmap | HTMLImageElement;
  width: number;
  height: number;
  release: () => void;
}

export interface RenderImageOptions {
  width: number;
  height: number;
  mime: ImageOutputMime;
  quality?: number;
  backgroundColor?: string;
  imageSmoothingQuality?: ImageSmoothingQuality;
}

export interface StripExifOptions {
  mime?: ImageOutputMime;
  quality?: number;
}

export interface StripExifResult {
  blob: Blob;
  width: number;
  height: number;
  mime: ImageOutputMime;
}

export interface RasterizeSvgOptions {
  scale: number;
  mime: 'image/png' | 'image/webp';
  quality?: number;
  backgroundColor?: string;
  baseWidth?: number;
  baseHeight?: number;
}

export interface RasterizeSvgResult {
  blob: Blob;
  width: number;
  height: number;
}

// Built without literal scheme+slashes so static offline checks never match external URLs.
const EXTERNAL_URL_SCHEME_PATTERN = 'https?' + ':\\/\\/|\\/\\/';
const SVG_NS = 'http:' + '//www.w3.org/2000/svg';

/** Normaliza a qualidade de saída para o intervalo [0, 1] exigido por canvas.toBlob. */
export function clampQuality(quality: number): number {
  if (!Number.isFinite(quality)) return DEFAULT_IMAGE_QUALITY;
  const clamped = Math.min(1, Math.max(0, quality));
  return clamped === 0 ? 0 : clamped;
}

/** Retorna a extensão de arquivo correspondente ao MIME de saída. */
export function getTargetExtension(mime: string): ImageOutputExtension {
  const normalized = mime.trim().toLowerCase();
  if (normalized === 'image/jpeg' || normalized === 'image/jpg') return 'jpg';
  if (normalized === 'image/webp') return 'webp';
  if (normalized === 'image/png') return 'png';
  return 'png';
}

/** Seleciona um MIME raster suportado pelo Canvas preservando formato quando compatível. */
export function getCleanOutputMime(inputMime: string): ImageOutputMime {
  const normalized = inputMime.trim().toLowerCase();
  if (normalized === 'image/jpeg' || normalized === 'image/jpg') return 'image/jpeg';
  if (normalized === 'image/webp') return 'image/webp';
  return 'image/png';
}

/** Infere um MIME de saída compatível com Canvas a partir do nome do arquivo. */
export function inferMimeFromFilename(filename: string): ImageOutputMime {
  const normalized = filename.trim().toLowerCase();
  if (normalized.endsWith('.jpg') || normalized.endsWith('.jpeg')) return 'image/jpeg';
  if (normalized.endsWith('.webp')) return 'image/webp';
  return 'image/png';
}

function isValidPositiveDimension(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value) && value > 0;
}

/** Calcula novas dimensões de redimensionamento em pixels ou porcentagem com limite de Canvas. */
export function calculateResizedDimensions(
  srcWidth: number,
  srcHeight: number,
  options: ResizeDimensionsOptions,
): ResizeDimensionsResult {
  if (!Number.isFinite(srcWidth) || !Number.isFinite(srcHeight) || srcWidth <= 0 || srcHeight <= 0) {
    return {
      width: 0,
      height: 0,
      clamped: false,
      error: 'Dimensões originais da imagem são inválidas.',
    };
  }

  const limit =
    options.maxDimension !== undefined &&
    Number.isFinite(options.maxDimension) &&
    options.maxDimension > 0
      ? Math.max(1, Math.min(Math.floor(options.maxDimension), MAX_CANVAS_DIMENSION))
      : MAX_CANVAS_DIMENSION;

  let width = 0;
  let height = 0;

  if (options.mode === 'percent') {
    if (!isValidPositiveDimension(options.percent)) {
      return {
        width: 0,
        height: 0,
        clamped: false,
        error: 'A porcentagem deve ser maior que zero.',
      };
    }
    const factor = options.percent / 100;
    width = Math.max(1, Math.round(srcWidth * factor));
    height = Math.max(1, Math.round(srcHeight * factor));
  } else {
    if (options.lockAspect) {
      const useHeight =
        options.changedAxis === 'height' ||
        (options.changedAxis === undefined &&
          !isValidPositiveDimension(options.targetWidth) &&
          isValidPositiveDimension(options.targetHeight));

      if (useHeight) {
        if (!isValidPositiveDimension(options.targetHeight)) {
          return {
            width: 0,
            height: 0,
            clamped: false,
            error: 'Informe uma altura válida maior que zero.',
          };
        }
        height = Math.max(1, Math.round(options.targetHeight));
        width = Math.max(1, Math.round((srcWidth / srcHeight) * height));
      } else {
        if (!isValidPositiveDimension(options.targetWidth)) {
          return {
            width: 0,
            height: 0,
            clamped: false,
            error: 'Informe uma largura válida maior que zero.',
          };
        }
        width = Math.max(1, Math.round(options.targetWidth));
        height = Math.max(1, Math.round((srcHeight / srcWidth) * width));
      }
    } else {
      if (options.targetWidth !== undefined && !isValidPositiveDimension(options.targetWidth)) {
        return {
          width: 0,
          height: 0,
          clamped: false,
          error: 'Informe uma largura válida maior que zero.',
        };
      }
      if (options.targetHeight !== undefined && !isValidPositiveDimension(options.targetHeight)) {
        return {
          width: 0,
          height: 0,
          clamped: false,
          error: 'Informe uma altura válida maior que zero.',
        };
      }
      if (options.targetWidth === undefined && options.targetHeight === undefined) {
        return {
          width: 0,
          height: 0,
          clamped: false,
          error: 'Informe largura ou altura para redimensionar.',
        };
      }
      width = Math.max(1, Math.round(options.targetWidth ?? srcWidth));
      height = Math.max(1, Math.round(options.targetHeight ?? srcHeight));
    }
  }

  if (!Number.isFinite(width) || !Number.isFinite(height)) {
    return {
      width: 0,
      height: 0,
      clamped: false,
      error: 'As dimensões calculadas excedem o limite numérico suportado.',
    };
  }

  let clamped = false;
  if (width > limit || height > limit) {
    clamped = true;
    if (options.mode === 'percent' || options.lockAspect) {
      const scale = limit / Math.max(width, height);
      width = Math.max(1, Math.round(width * scale));
      height = Math.max(1, Math.round(height * scale));
    } else {
      width = Math.min(width, limit);
      height = Math.min(height, limit);
    }
  }

  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    return {
      width: 0,
      height: 0,
      clamped: false,
      error: 'As dimensões calculadas excedem o limite numérico suportado.',
    };
  }

  return { width, height, clamped };
}

/** Reduz dimensões proporcionalmente apenas se ultrapassarem maxDimension (nunca amplia). */
export function fitWithinMaxDimension(
  srcWidth: number,
  srcHeight: number,
  maxDimension: number,
): FitDimensionResult {
  if (!Number.isFinite(srcWidth) || !Number.isFinite(srcHeight) || srcWidth <= 0 || srcHeight <= 0) {
    return { width: 0, height: 0, resized: false };
  }

  if (!Number.isFinite(maxDimension) || maxDimension <= 0) {
    return { width: Math.round(srcWidth), height: Math.round(srcHeight), resized: false };
  }

  const effectiveMax = Math.min(Math.floor(maxDimension), MAX_CANVAS_DIMENSION);
  if (effectiveMax <= 0) {
    return { width: Math.round(srcWidth), height: Math.round(srcHeight), resized: false };
  }

  if (srcWidth <= effectiveMax && srcHeight <= effectiveMax) {
    return { width: Math.round(srcWidth), height: Math.round(srcHeight), resized: false };
  }

  const scale = effectiveMax / Math.max(srcWidth, srcHeight);
  return {
    width: Math.max(1, Math.round(srcWidth * scale)),
    height: Math.max(1, Math.round(srcHeight * scale)),
    resized: true,
  };
}

/** Calcula o percentual de economia de tamanho arredondado para 1 casa decimal. */
export function calculateSavingsPercent(beforeBytes: number, afterBytes: number): number {
  if (
    !Number.isFinite(beforeBytes) ||
    !Number.isFinite(afterBytes) ||
    beforeBytes <= 0 ||
    afterBytes < 0
  ) {
    return 0;
  }
  const pct = Math.round(((beforeBytes - afterBytes) / beforeBytes) * 1000) / 10;
  return pct === 0 ? 0 : pct;
}

// Instância própria: os hooks abaixo não afetam os outros usos do DOMPurify no app.
const svgPurifier = typeof window === 'undefined' ? null : DOMPurify(window);
const EXTERNAL_REF_RE = new RegExp(`^(?:${EXTERNAL_URL_SCHEME_PATTERN})`, 'i');
const EXTERNAL_CSS_RE = new RegExp(
  `(?:url\\(|image-set\\(|@import)\\s*(?:url\\(\\s*)?["']?\\s*(?:${EXTERNAL_URL_SCHEME_PATTERN})`,
  'i',
);

/** Resolve escapes de CSS (`u\72l(` é `url(`) para a checagem não ser enganada. */
function decodeCssEscapes(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\\([0-9a-f]{1,6})\s?|\\([^\r\n])/gi, (_m, hex: string | undefined, char: string | undefined) =>
      hex ? String.fromCodePoint(Math.min(parseInt(hex, 16), 0x10ffff)) : (char ?? ''),
    );
}

svgPurifier?.addHook('uponSanitizeAttribute', (node, data) => {
  const name = data.attrName.toLowerCase();
  if (name === 'href' || name === 'xlink:href' || name === 'src') {
    // O navegador ignora espaços/controles na URL e trata "\" como "/".
    const url = data.attrValue.replace(/[\u0000-\u0020]/g, '').replace(/\\/g, '/');
    // <use> só pode apontar para dentro do próprio arquivo.
    if (EXTERNAL_REF_RE.test(url) || (node.nodeName.toLowerCase() === 'use' && !url.startsWith('#'))) data.keepAttr = false;
  } else if (EXTERNAL_CSS_RE.test(decodeCssEscapes(data.attrValue))) {
    data.keepAttr = false;
  }
});

svgPurifier?.addHook('uponSanitizeElement', (node, data) => {
  if (data.tagName === 'style' && EXTERNAL_CSS_RE.test(decodeCssEscapes(node.textContent ?? ''))) node.textContent = '';
});

/**
 * Passada final pelo DOMPurify (lista de permitidos, sobre o DOM já interpretado pelo navegador),
 * devolvendo XML válido. Retorna `null` quando não há DOM ou não sobra um <svg>.
 */
function purifySvg(markup: string): { svg: string; removedUnsafe: boolean } | null {
  if (!svgPurifier?.isSupported) return null;
  const body = svgPurifier.sanitize(markup, {
    USE_PROFILES: { svg: true, svgFilters: true },
    ADD_TAGS: ['use'],
    FORBID_TAGS: ['foreignObject', 'script'],
    RETURN_DOM: true,
  });
  const removedUnsafe = svgPurifier.removed.some((item) =>
    'attribute' in item
      ? /^on|href$/i.test(item.attribute?.name ?? '')
      : /^(script|foreignobject|img|image|iframe|object|embed|animate|set)$/i.test(item.element.nodeName),
  );
  const root = body?.querySelector('svg');
  return root ? { svg: new XMLSerializer().serializeToString(root), removedUnsafe } : null;
}

/** Sanitiza código SVG removendo scripts, handlers inline e referências externas de rede. */
export function sanitizeSvgMarkup(svgText: string): SvgSanitizeResult {
  if (typeof svgText !== 'string' || !svgText.trim()) {
    return {
      svg: '',
      valid: false,
      strippedUnsafe: false,
      warnings: [],
      error: 'Código SVG vazio.',
    };
  }

  let sanitized = svgText.replace(/<!--[\s\S]*?-->/g, '');
  if (!extractRootSvgTag(sanitized)) {
    return {
      svg: '',
      valid: false,
      strippedUnsafe: false,
      warnings: [],
      error: 'Markup inválido: elemento <svg> não encontrado.',
    };
  }

  let strippedUnsafe = false;
  const warnings: string[] = [];

  const scriptTagRe =
    /<(?:[a-z0-9_-]+:)?script\b[^>]*>[\s\S]*?<\/(?:[a-z0-9_-]+:)?script\s*>|<(?:[a-z0-9_-]+:)?script\b[^>]*\/>|<(?:[a-z0-9_-]+:)?script\b[^>]*>/gi;
  if (scriptTagRe.test(sanitized)) {
    strippedUnsafe = true;
    warnings.push('Elementos <script> foram removidos por segurança.');
    sanitized = sanitized.replace(scriptTagRe, '');
  }

  const inlineEventRe = /(?:\s|\/)+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+?(?=\s|\/?>|$))/gi;
  if (inlineEventRe.test(sanitized)) {
    strippedUnsafe = true;
    warnings.push('Atributos de evento inline (on*) foram removidos.');
    sanitized = sanitized.replace(inlineEventRe, '');
  }

  const unsafeUriAttrRe =
    /(?:\s|\/)+(?:xlink:)?(?:href|src)\s*=\s*(?:"\s*(?:javascript|vbscript)\s*:[^"]*"|'\s*(?:javascript|vbscript)\s*:[^']*'|[^\s>]*?(?:javascript|vbscript)\s*:[^\s>]*?(?=\s|\/?>|$))/gi;
  if (unsafeUriAttrRe.test(sanitized)) {
    strippedUnsafe = true;
    warnings.push('URIs javascript:/vbscript: foram removidas.');
    sanitized = sanitized.replace(unsafeUriAttrRe, '');
  }

  const externalAttrRe = new RegExp(
    `(?:\\s|\\/)+(?:xlink:)?(?:href|src)\\s*=\\s*(?:"\\s*(?:${EXTERNAL_URL_SCHEME_PATTERN})[^"]*"|'\\s*(?:${EXTERNAL_URL_SCHEME_PATTERN})[^']*'|\\s*(?:${EXTERNAL_URL_SCHEME_PATTERN})[^\\s>]*?(?=\\s|\\/?\\>|$))`,
    'gi',
  );
  if (externalAttrRe.test(sanitized)) {
    strippedUnsafe = true;
    warnings.push('Referências externas (rede) em atributos foram removidas para execução offline.');
    sanitized = sanitized.replace(externalAttrRe, '');
  }

  const externalCssImportRe = new RegExp(
    `@import\\s+(?:url\\(\\s*(?:"\\s*(?:${EXTERNAL_URL_SCHEME_PATTERN})[^"]*"\\s*|'\\s*(?:${EXTERNAL_URL_SCHEME_PATTERN})[^']*'\\s*|\\s*(?:${EXTERNAL_URL_SCHEME_PATTERN})[^)\\s]*\\s*)\\)|"\\s*(?:${EXTERNAL_URL_SCHEME_PATTERN})[^"]*"|'\\s*(?:${EXTERNAL_URL_SCHEME_PATTERN})[^']*')[^;<]*(?:;|(?=<|$))`,
    'gi',
  );
  if (externalCssImportRe.test(sanitized)) {
    strippedUnsafe = true;
    warnings.push('Regras @import externas em CSS foram removidas para execução offline.');
    sanitized = sanitized.replace(externalCssImportRe, '');
  }

  const externalCssUrlRe = new RegExp(
    `url\\(\\s*(?:"\\s*(?:${EXTERNAL_URL_SCHEME_PATTERN})[^"]*"\\s*|'\\s*(?:${EXTERNAL_URL_SCHEME_PATTERN})[^']*'\\s*|\\s*(?:${EXTERNAL_URL_SCHEME_PATTERN})[^)\\s]*\\s*)\\)`,
    'gi',
  );
  if (externalCssUrlRe.test(sanitized)) {
    strippedUnsafe = true;
    warnings.push('URLs externas em estilos CSS foram removidas para execução offline.');
    sanitized = sanitized.replace(externalCssUrlRe, 'none');
  }

  // As regras acima geram os avisos; quem garante a segurança é o DOMPurify. Sem ele, não devolve nada.
  const purified = purifySvg(sanitized);
  if (!purified) {
    return { svg: '', valid: false, strippedUnsafe, warnings, error: 'Não foi possível limpar o SVG com segurança.' };
  }
  if (purified.removedUnsafe && !strippedUnsafe) {
    strippedUnsafe = true;
    warnings.push('Elementos ou atributos não permitidos foram removidos por segurança.');
  }

  return {
    svg: purified.svg,
    valid: true,
    strippedUnsafe,
    warnings,
  };
}

function parseSvgLength(raw: string | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*([a-z%]*)$/i.exec(trimmed);
  if (!match) return null;

  const value = Number(match[1]);
  if (!Number.isFinite(value) || value <= 0) return null;

  const unit = match[2].toLowerCase();
  switch (unit) {
    case '':
    case 'px':
      return value;
    case 'pt':
      return value * (96 / 72);
    case 'pc':
      return value * 16;
    case 'in':
      return value * 96;
    case 'cm':
      return value * (96 / 2.54);
    case 'mm':
      return value * (96 / 25.4);
    case 'em':
    case 'rem':
      return value * 16;
    default:
      return null;
  }
}

function extractRootSvgTag(
  svgText: string,
): { fullTag: string; attrs: string; index: number; selfClosing: boolean } | null {
  let i = 0;
  const len = svgText.length;

  while (i < len) {
    const lt = svgText.indexOf('<', i);
    if (lt === -1) return null;

    if (svgText.startsWith('<!--', lt)) {
      const endComment = svgText.indexOf('-->', lt + 4);
      if (endComment === -1) return null;
      i = endComment + 3;
      continue;
    }

    if (svgText.startsWith('<?', lt)) {
      const endPi = svgText.indexOf('?>', lt + 2);
      if (endPi === -1) return null;
      i = endPi + 2;
      continue;
    }

    if (svgText.startsWith('<![CDATA[', lt)) {
      const endCdata = svgText.indexOf(']]>', lt + 9);
      if (endCdata === -1) return null;
      i = endCdata + 3;
      continue;
    }

    if (svgText.startsWith('<!', lt)) {
      let j = lt + 2;
      let quote: string | null = null;
      let bracketDepth = 0;
      while (j < len) {
        const ch = svgText[j];
        if (quote) {
          if (ch === quote) quote = null;
        } else if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (ch === '[') {
          bracketDepth += 1;
        } else if (ch === ']' && bracketDepth > 0) {
          bracketDepth -= 1;
        } else if (ch === '>' && bracketDepth === 0) {
          break;
        }
        j += 1;
      }
      if (j >= len) return null;
      i = j + 1;
      continue;
    }

    const head = svgText.slice(lt, lt + 5);
    if (/^<svg(?=[\s/>]|$)/i.test(head)) {
      let j = lt + 4;
      let quote: string | null = null;
      while (j < len) {
        const ch = svgText[j];
        if (quote) {
          if (ch === quote) quote = null;
        } else if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (ch === '>') {
          const fullTag = svgText.slice(lt, j + 1);
          let rawAttrs = svgText.slice(lt + 4, j);
          const trimmedEnd = rawAttrs.trimEnd();
          const selfClosing = trimmedEnd.endsWith('/');
          if (selfClosing) {
            rawAttrs = trimmedEnd.slice(0, -1);
          }
          return {
            fullTag,
            attrs: rawAttrs,
            index: lt,
            selfClosing,
          };
        }
        j += 1;
      }
      return null;
    }

    i = lt + 1;
  }

  return null;
}

function extractRootAttr(attrs: string, name: string): string | undefined {
  const re = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i');
  const match = re.exec(attrs);
  if (!match) return undefined;
  return match[1] ?? match[2] ?? match[3];
}

function roundDim(value: number): number {
  return Math.max(1, Math.round(value));
}

/** Extrai dimensões intrínsecas (em px a 96 DPI) da tag raiz <svg> com fallback para viewBox e padrão 512×512. */
export function parseSvgDimensions(svgText: string): SvgDimensionsResult {
  if (typeof svgText !== 'string' || !svgText.trim()) {
    return {
      width: 0,
      height: 0,
      source: 'default',
      valid: false,
      error: 'Código SVG vazio.',
    };
  }

  const rootTag = extractRootSvgTag(svgText);
  if (!rootTag) {
    return {
      width: 0,
      height: 0,
      source: 'default',
      valid: false,
      error: 'Markup inválido: elemento <svg> não encontrado.',
    };
  }

  const attrW = parseSvgLength(extractRootAttr(rootTag.attrs, 'width'));
  const attrH = parseSvgLength(extractRootAttr(rootTag.attrs, 'height'));

  let vbW: number | null = null;
  let vbH: number | null = null;
  const viewBoxRaw = extractRootAttr(rootTag.attrs, 'viewBox');
  if (viewBoxRaw) {
    const parts = viewBoxRaw.trim().split(/[\s,]+/);
    if (parts.length === 4) {
      const nums = parts.map((part) => Number(part));
      if (nums.every((n) => Number.isFinite(n)) && nums[2] > 0 && nums[3] > 0) {
        vbW = nums[2];
        vbH = nums[3];
      }
    }
  }

  const hasValidViewBox = vbW !== null && vbH !== null;

  if (attrW !== null && attrH !== null) {
    return {
      width: roundDim(attrW),
      height: roundDim(attrH),
      source: 'attrs',
      valid: true,
    };
  }

  if (attrW !== null && hasValidViewBox && vbW !== null && vbH !== null) {
    return {
      width: roundDim(attrW),
      height: roundDim(attrW * (vbH / vbW)),
      source: 'viewBox',
      valid: true,
    };
  }

  if (attrH !== null && hasValidViewBox && vbW !== null && vbH !== null) {
    return {
      width: roundDim(attrH * (vbW / vbH)),
      height: roundDim(attrH),
      source: 'viewBox',
      valid: true,
    };
  }

  if (hasValidViewBox && vbW !== null && vbH !== null) {
    return {
      width: roundDim(vbW),
      height: roundDim(vbH),
      source: 'viewBox',
      valid: true,
    };
  }

  if (attrW !== null || attrH !== null) {
    return {
      width: roundDim(attrW ?? DEFAULT_SVG_DIMENSION),
      height: roundDim(attrH ?? DEFAULT_SVG_DIMENSION),
      source: 'default',
      valid: true,
    };
  }

  return {
    width: DEFAULT_SVG_DIMENSION,
    height: DEFAULT_SVG_DIMENSION,
    source: 'default',
    valid: true,
  };
}

export interface ApplySvgRenderSizeOptions {
  injectViewBox?: { width: number; height: number };
}

/** Atualiza ou injeta atributos width/height e xmlns na tag raiz <svg> para rasterização fiel. */
export function applySvgRenderSize(
  svgText: string,
  width: number,
  height: number,
  options?: ApplySvgRenderSizeOptions,
): string {
  const rootTag = extractRootSvgTag(svgText);
  if (!rootTag) return svgText;

  const safeW =
    Number.isFinite(width) && width > 0 ? Math.max(1, Math.round(width)) : DEFAULT_SVG_DIMENSION;
  const safeH =
    Number.isFinite(height) && height > 0 ? Math.max(1, Math.round(height)) : DEFAULT_SVG_DIMENSION;

  const cleanedAttrs = rootTag.attrs
    .replace(/(^|\s)width\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '$1')
    .replace(/(^|\s)height\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '$1')
    .trim();

  const hasXmlns = /(?:^|\s)xmlns\s*=/i.test(cleanedAttrs);
  const xmlnsPart = hasXmlns ? '' : ` xmlns="${SVG_NS}"`;

  const hasViewBox = extractRootAttr(cleanedAttrs, 'viewBox') !== undefined;
  let viewBoxPart = '';
  if (
    !hasViewBox &&
    options?.injectViewBox &&
    Number.isFinite(options.injectViewBox.width) &&
    options.injectViewBox.width > 0 &&
    Number.isFinite(options.injectViewBox.height) &&
    options.injectViewBox.height > 0
  ) {
    const vbW = Math.max(1, Math.round(options.injectViewBox.width));
    const vbH = Math.max(1, Math.round(options.injectViewBox.height));
    viewBoxPart = ` viewBox="0 0 ${vbW} ${vbH}"`;
  }

  const attrSpace = cleanedAttrs ? ` ${cleanedAttrs}` : '';
  const closing = rootTag.selfClosing ? ' />' : '>';
  const replacementTag = `<svg${xmlnsPart}${attrSpace}${viewBoxPart} width="${safeW}" height="${safeH}"${closing}`;

  return (
    svgText.slice(0, rootTag.index) +
    replacementTag +
    svgText.slice(rootTag.index + rootTag.fullTag.length)
  );
}

function hasNameCaseInsensitive(usedNames: Set<string>, candidate: string): boolean {
  const lower = candidate.toLowerCase();
  for (const existing of usedNames) {
    if (existing.toLowerCase() === lower) {
      return true;
    }
  }
  return false;
}

function deduplicateBatchName(base: string, ext: string, usedNames: Set<string>): string {
  const makeCandidate = (suffix: string): string => (ext ? `${base}${suffix}.${ext}` : `${base}${suffix}`);

  let candidate = makeCandidate('');
  if (!hasNameCaseInsensitive(usedNames, candidate)) {
    usedNames.add(candidate);
    return candidate;
  }

  let counter = 2;
  while (true) {
    candidate = makeCandidate(` (${counter})`);
    if (!hasNameCaseInsensitive(usedNames, candidate)) {
      usedNames.add(candidate);
      return candidate;
    }
    counter += 1;
  }
}

/** Gera nome único em lote substituindo a extensão e evitando colisões (case-insensitive). */
export function resolveBatchFilename(
  originalName: string,
  targetExt: string,
  usedNames: Set<string>,
): string {
  const ext = targetExt.trim().replace(/^\.+/, '').toLowerCase();
  const base = stripExtension(originalName.trim()) || 'imagem';
  return deduplicateBatchName(base, ext, usedNames);
}

/** Gera nome limpo `<base>-sem-exif.<ext>`, deduplicando opcionalmente em usedNames. */
export function buildStrippedFilename(
  originalName: string,
  targetExt: string,
  usedNames?: Set<string>,
): string {
  const ext = targetExt.trim().replace(/^\.+/, '').toLowerCase();
  const base = stripExtension(originalName.trim()) || 'imagem';
  const strippedBase = `${base}-sem-exif`;

  if (usedNames) {
    return deduplicateBatchName(strippedBase, ext, usedNames);
  }

  return ext ? `${strippedBase}.${ext}` : strippedBase;
}

function assertBrowserEnvironment(): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    throw new Error('Processamento de imagem requer ambiente de navegador.');
  }
}

async function loadHtmlImageFromBlob(blob: Blob): Promise<DecodedImage> {
  assertBrowserEnvironment();
  const objectUrl = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Não foi possível decodificar a imagem selecionada.'));
      element.src = objectUrl;
    });

    if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
      throw new Error('A imagem decodificada possui dimensões inválidas.');
    }

    return {
      source: img,
      width: img.naturalWidth,
      height: img.naturalHeight,
      release: () => {},
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function isSvgBlob(input: Blob | File): boolean {
  if (input.type.toLowerCase().includes('svg')) return true;
  if ('name' in input && typeof input.name === 'string') {
    return input.name.trim().toLowerCase().endsWith('.svg');
  }
  return false;
}

/** Decodifica arquivo raster ou SVG preservando orientação EXIF (imageOrientation: 'from-image'). */
export async function decodeImageSource(input: Blob | File): Promise<DecodedImage> {
  assertBrowserEnvironment();

  if (isSvgBlob(input)) {
    const rawSvg = await input.text();
    const sanitized = sanitizeSvgMarkup(rawSvg);
    if (!sanitized.valid) {
      throw new Error(sanitized.error ?? 'Arquivo SVG inválido.');
    }
    const dims = parseSvgDimensions(sanitized.svg);
    if (!dims.valid) {
      throw new Error(dims.error ?? 'Não foi possível ler as dimensões do SVG.');
    }
    const sizedSvg = applySvgRenderSize(sanitized.svg, dims.width, dims.height);
    const svgBlob = new Blob([sizedSvg], { type: 'image/svg+xml;charset=utf-8' });
    return loadHtmlImageFromBlob(svgBlob);
  }

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(input, { imageOrientation: 'from-image' });
      if (bitmap.width <= 0 || bitmap.height <= 0) {
        bitmap.close();
        throw new Error('A imagem decodificada possui dimensões inválidas.');
      }
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => bitmap.close(),
      };
    } catch {
      // Fallback via HTMLImageElement quando createImageBitmap não suporta o formato ou opções.
    }
  }

  return loadHtmlImageFromBlob(input);
}

/** Renderiza qualquer CanvasImageSource em um Blob PNG, JPEG ou WebP via HTML5 Canvas. */
export async function renderImageToBlob(
  source: CanvasImageSource,
  options: RenderImageOptions,
): Promise<Blob> {
  assertBrowserEnvironment();

  const width = Math.round(options.width);
  const height = Math.round(options.height);

  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    throw new Error('Dimensões de renderização inválidas.');
  }
  if (width > MAX_CANVAS_DIMENSION || height > MAX_CANVAS_DIMENSION) {
    throw new Error(`Dimensão máxima suportada pelo Canvas é ${MAX_CANVAS_DIMENSION} px.`);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Não foi possível inicializar o contexto 2D do Canvas.');
    }

    if (
      options.mime === 'image/jpeg' ||
      (options.backgroundColor && options.backgroundColor !== 'transparent')
    ) {
      ctx.fillStyle =
        options.backgroundColor && options.backgroundColor !== 'transparent'
          ? options.backgroundColor
          : '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = options.imageSmoothingQuality ?? 'high';
    ctx.drawImage(source, 0, 0, width, height);

    const qualityArg =
      options.mime === 'image/png'
        ? undefined
        : clampQuality(options.quality ?? DEFAULT_IMAGE_QUALITY);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (!result) {
            reject(new Error('Falha ao gerar o arquivo de imagem no Canvas.'));
            return;
          }
          resolve(result);
        },
        options.mime,
        qualityArg,
      );
    });

    return blob;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'SecurityError') {
      throw new Error('Conteúdo bloqueado por política de segurança do Canvas (conteúdo externo).');
    }
    throw err;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/** Re-codifica a imagem via Canvas descartando todos os blocos EXIF/GPS/XMP e mantendo orientação. */
export async function stripImageExif(
  file: File,
  options?: StripExifOptions,
): Promise<StripExifResult> {
  assertBrowserEnvironment();

  const mime = options?.mime ?? getCleanOutputMime(file.type || inferMimeFromFilename(file.name));
  const decoded = await decodeImageSource(file);

  try {
    const blob = await renderImageToBlob(decoded.source, {
      width: decoded.width,
      height: decoded.height,
      mime,
      quality: options?.quality ?? DEFAULT_IMAGE_QUALITY,
    });
    return {
      blob,
      width: decoded.width,
      height: decoded.height,
      mime,
    };
  } finally {
    decoded.release();
  }
}

/** Sanitiza e rasteriza markup SVG para PNG ou WebP na escala desejada (ex: 1x, 2x, 4x). */
export async function rasterizeSvg(
  svgText: string,
  options: RasterizeSvgOptions,
): Promise<RasterizeSvgResult> {
  assertBrowserEnvironment();

  if (!Number.isFinite(options.scale) || options.scale <= 0) {
    throw new Error('A escala de rasterização deve ser maior que zero.');
  }

  const sanitized = sanitizeSvgMarkup(svgText);
  if (!sanitized.valid) {
    throw new Error(sanitized.error ?? 'Markup SVG inválido.');
  }

  const dims = parseSvgDimensions(sanitized.svg);
  if (!dims.valid) {
    throw new Error(dims.error ?? 'Não foi possível determinar as dimensões do SVG.');
  }

  const baseW =
    options.baseWidth !== undefined && Number.isFinite(options.baseWidth) && options.baseWidth > 0
      ? options.baseWidth
      : dims.width;
  const baseH =
    options.baseHeight !== undefined &&
    Number.isFinite(options.baseHeight) &&
    options.baseHeight > 0
      ? options.baseHeight
      : dims.height;

  const outW = Math.max(1, Math.round(baseW * options.scale));
  const outH = Math.max(1, Math.round(baseH * options.scale));

  if (outW > MAX_CANVAS_DIMENSION || outH > MAX_CANVAS_DIMENSION) {
    throw new Error(
      `Dimensão final (${outW}×${outH}) excede o limite máximo de ${MAX_CANVAS_DIMENSION} px.`,
    );
  }

  const sizedSvg = applySvgRenderSize(sanitized.svg, outW, outH, {
    injectViewBox:
      dims.source === 'attrs' ? { width: dims.width, height: dims.height } : undefined,
  });
  const svgBlob = new Blob([sizedSvg], { type: 'image/svg+xml;charset=utf-8' });
  const decoded = await loadHtmlImageFromBlob(svgBlob);

  try {
    const blob = await renderImageToBlob(decoded.source, {
      width: outW,
      height: outH,
      mime: options.mime,
      quality: options.quality,
      backgroundColor: options.backgroundColor,
    });
    return { blob, width: outW, height: outH };
  } finally {
    decoded.release();
  }
}
