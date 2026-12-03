/**
 * Otimizador/minificador de SVG em TypeScript puro (sem dependências externas).
 */

export interface SvgOptimizeOptions {
  removeComments: boolean;
  removeMetadata: boolean;
  removeEditorAttrs: boolean;
  removeEmptyGroups: boolean;
  roundNumbers: boolean;
  precision: number;
  collapseWhitespace: boolean;
}

export const DEFAULT_SVG_OPTIMIZE: SvgOptimizeOptions = {
  removeComments: true,
  removeMetadata: true,
  removeEditorAttrs: true,
  removeEmptyGroups: true,
  roundNumbers: true,
  precision: 2,
  collapseWhitespace: true,
};

export interface SvgOptimizeResult {
  svg: string;
  beforeBytes: number;
  afterBytes: number;
  savedPercent: number;
}

function roundDecimalsInString(text: string, precision: number): string {
  const factor = 10 ** precision;
  return text.replace(/-?\d*\.\d+/g, (m) => {
    const n = Math.round(Number(m) * factor) / factor;
    if (Object.is(n, -0) || n === 0) return '0';
    return String(n);
  });
}

const NUMERIC_ATTRS = /\b(d|points|viewBox|x|y|x1|y1|x2|y2|cx|cy|r|rx|ry|width|height|stroke-width|opacity|fill-opacity|stroke-opacity)="([^"]*)"/g;

export function optimizeSvg(raw: string, opts: SvgOptimizeOptions = DEFAULT_SVG_OPTIMIZE): SvgOptimizeResult {
  const beforeBytes = new TextEncoder().encode(raw).length;
  let svg = raw.trim();

  if (opts.removeComments) {
    svg = svg.replace(/<!--[\s\S]*?-->/g, '');
  }

  if (opts.removeMetadata) {
    svg = svg.replace(/<\?xml[\s\S]*?\?>/gi, '');
    svg = svg.replace(/<!DOCTYPE[\s\S]*?>/gi, '');
    svg = svg.replace(/<(metadata|title|desc)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  }

  if (opts.removeEditorAttrs) {
    svg = svg.replace(/\s+(?:xmlns:(?:inkscape|sodipodi|sketch|dc|cc|rdf)|(?:inkscape|sodipodi|sketch):[a-zA-Z0-9_-]+|data-name)="[^"]*"/g, '');
    svg = svg.replace(/<(?:sodipodi|inkscape):[a-zA-Z0-9_-]+\b[^>]*\/\s*>/g, '');
    svg = svg.replace(/<(?:sodipodi|inkscape):[a-zA-Z0-9_-]+\b[^>]*>[\s\S]*?<\/(?:sodipodi|inkscape):[a-zA-Z0-9_-]+>/g, '');
  }

  if (opts.roundNumbers) {
    svg = svg.replace(NUMERIC_ATTRS, (_full, attr, val) => `${attr}="${roundDecimalsInString(val, opts.precision)}"`);
  }

  if (opts.removeEmptyGroups) {
    let prev = '';
    while (prev !== svg) {
      prev = svg;
      svg = svg.replace(/<(g|defs)\b[^>]*>\s*<\/\1>/gi, '');
    }
  }

  if (opts.collapseWhitespace) {
    svg = svg
      .replace(/>\s+</g, '><')
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+(\/?>)/g, '$1')
      .trim();
  }

  const afterBytes = new TextEncoder().encode(svg).length;
  const savedPercent = beforeBytes > 0 ? Math.max(0, Math.round(((beforeBytes - afterBytes) / beforeBytes) * 1000) / 10) : 0;

  return { svg, beforeBytes, afterBytes, savedPercent };
}

export function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
