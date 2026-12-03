import { toString as qrToString } from 'qrcode';

// ── 1. QR Code Helpers ────────────────────────────────────────────────────────

export type QrErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';

export interface QrOptions {
  errorCorrectionLevel: QrErrorCorrectionLevel;
  width: number;
  margin: number;
  darkColor: string;
  lightColor: string;
}

export interface QrValidationResult {
  valid: boolean;
  error: string | null;
  normalized: QrOptions;
}

export const QR_ERROR_CORRECTION_LEVELS: readonly QrErrorCorrectionLevel[] = ['L', 'M', 'Q', 'H'];

export const QR_BOUNDS = {
  minWidth: 64,
  maxWidth: 1024,
  minMargin: 0,
  maxMargin: 16,
} as const;

export const DEFAULT_QR_OPTIONS: QrOptions = {
  errorCorrectionLevel: 'M',
  width: 288,
  margin: 4,
  darkColor: '#000000',
  lightColor: '#ffffff',
};

export function validateQrOptions(
  text: string,
  options: Partial<QrOptions> = {},
): QrValidationResult {
  const merged: QrOptions = {
    ...DEFAULT_QR_OPTIONS,
    ...options,
  };

  if (typeof text !== 'string' || text.trim().length === 0) {
    return {
      valid: false,
      error: 'Digite um texto ou URL para gerar o QR Code.',
      normalized: merged,
    };
  }

  if (!QR_ERROR_CORRECTION_LEVELS.includes(merged.errorCorrectionLevel)) {
    return {
      valid: false,
      error: 'Nível de correção de erro inválido. Use L, M, Q ou H.',
      normalized: merged,
    };
  }

  if (
    !Number.isFinite(merged.width) ||
    merged.width < QR_BOUNDS.minWidth ||
    merged.width > QR_BOUNDS.maxWidth
  ) {
    return {
      valid: false,
      error: `O tamanho deve estar entre ${QR_BOUNDS.minWidth} e ${QR_BOUNDS.maxWidth} px.`,
      normalized: merged,
    };
  }

  if (
    !Number.isFinite(merged.margin) ||
    merged.margin < QR_BOUNDS.minMargin ||
    merged.margin > QR_BOUNDS.maxMargin
  ) {
    return {
      valid: false,
      error: `A margem deve estar entre ${QR_BOUNDS.minMargin} e ${QR_BOUNDS.maxMargin} módulos.`,
      normalized: merged,
    };
  }

  const parsedDark = parseHexColor(merged.darkColor);
  if (!parsedDark) {
    return {
      valid: false,
      error: 'Cor dos módulos inválida. Use formato hexadecimal (#000000).',
      normalized: merged,
    };
  }

  const parsedLight = parseHexColor(merged.lightColor);
  if (!parsedLight) {
    return {
      valid: false,
      error: 'Cor de fundo inválida. Use formato hexadecimal (#ffffff).',
      normalized: merged,
    };
  }

  return {
    valid: true,
    error: null,
    normalized: {
      errorCorrectionLevel: merged.errorCorrectionLevel,
      width: Math.round(merged.width),
      margin: Math.round(merged.margin),
      darkColor: rgbToHex(parsedDark),
      lightColor: rgbToHex(parsedLight),
    },
  };
}

export const validateQrInput = validateQrOptions;

export async function generateQrSvg(
  text: string,
  options: Partial<QrOptions> = {},
): Promise<string> {
  const validation = validateQrOptions(text, options);
  if (!validation.valid) {
    throw new Error(validation.error ?? 'Opções inválidas para geração de QR Code.');
  }

  const { normalized } = validation;

  try {
    return await qrToString(text, {
      type: 'svg' as const,
      errorCorrectionLevel: normalized.errorCorrectionLevel,
      width: normalized.width,
      margin: normalized.margin,
      color: {
        dark: normalized.darkColor,
        light: normalized.lightColor,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (/too big|code length|overflow/i.test(message)) {
      throw new Error(
        'O conteúdo excede a capacidade máxima do QR Code para este nível de correção de erro. Reduza o texto ou selecione um nível menor (ex: L).',
      );
    }
    throw new Error(`Não foi possível gerar o QR Code: ${message}`);
  }
}

// ── 2. Color Conversion & WCAG 2.1 Contrast ───────────────────────────────────

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface HslColor {
  h: number;
  s: number;
  l: number;
}

export interface WcagContrastResult {
  ratio: number;
  ratioFormatted: string;
  aaNormal: boolean;
  aaLarge: boolean;
  aaaNormal: boolean;
  aaaLarge: boolean;
}

export function clampByte(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(255, Math.max(0, Math.round(value)));
}

export function parseHexColor(input: string): RgbColor | null {
  if (typeof input !== 'string') return null;
  const cleaned = input.trim().replace(/^#/, '');

  if (/^[0-9a-f]{3}$/i.test(cleaned)) {
    const r = parseInt(cleaned[0] + cleaned[0], 16);
    const g = parseInt(cleaned[1] + cleaned[1], 16);
    const b = parseInt(cleaned[2] + cleaned[2], 16);
    return { r, g, b };
  }

  if (/^[0-9a-f]{6}$/i.test(cleaned)) {
    const r = parseInt(cleaned.slice(0, 2), 16);
    const g = parseInt(cleaned.slice(2, 4), 16);
    const b = parseInt(cleaned.slice(4, 6), 16);
    return { r, g, b };
  }

  return null;
}

export const hexToRgb = parseHexColor;

export function rgbToHex(rgb: RgbColor): string {
  const toHex = (n: number): string => clampByte(n).toString(16).padStart(2, '0');
  return `#${toHex(rgb.r)}${toHex(rgb.g)}${toHex(rgb.b)}`;
}

export function rgbToHsl(rgb: RgbColor): HslColor {
  const r = clampByte(rgb.r) / 255;
  const g = clampByte(rgb.g) / 255;
  const b = clampByte(rgb.b) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const l = (max + min) / 2;

  if (delta === 0) {
    return { h: 0, s: 0, l: Math.round(l * 100) };
  }

  const s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);

  let h = 0;
  if (max === r) {
    h = (g - b) / delta + (g < b ? 6 : 0);
  } else if (max === g) {
    h = (b - r) / delta + 2;
  } else {
    h = (r - g) / delta + 4;
  }
  h *= 60;

  return {
    h: Math.round(h) % 360,
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

export function hslToRgb(hsl: HslColor): RgbColor {
  const rawH = Number.isFinite(hsl.h) ? hsl.h : 0;
  const h = ((rawH % 360) + 360) % 360;
  const s = Math.min(100, Math.max(0, Number.isFinite(hsl.s) ? hsl.s : 0)) / 100;
  const l = Math.min(100, Math.max(0, Number.isFinite(hsl.l) ? hsl.l : 0)) / 100;

  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;

  if (h < 60) {
    r1 = c;
    g1 = x;
  } else if (h < 120) {
    r1 = x;
    g1 = c;
  } else if (h < 180) {
    g1 = c;
    b1 = x;
  } else if (h < 240) {
    g1 = x;
    b1 = c;
  } else if (h < 300) {
    r1 = x;
    b1 = c;
  } else {
    r1 = c;
    b1 = x;
  }

  return {
    r: clampByte((r1 + m) * 255),
    g: clampByte((g1 + m) * 255),
    b: clampByte((b1 + m) * 255),
  };
}

export function hexToHsl(hex: string): HslColor | null {
  const rgb = parseHexColor(hex);
  return rgb ? rgbToHsl(rgb) : null;
}

export function hslToHex(hsl: HslColor): string {
  return rgbToHex(hslToRgb(hsl));
}

export function parseRgbInput(input: string): RgbColor | null {
  if (typeof input !== 'string') return null;
  const match = input
    .trim()
    .match(
      /^(?:rgb\s*\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)|(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?))$/i,
    );
  if (!match) return null;

  const r = Number(match[1] ?? match[4]);
  const g = Number(match[2] ?? match[5]);
  const b = Number(match[3] ?? match[6]);

  if (
    !Number.isFinite(r) ||
    !Number.isFinite(g) ||
    !Number.isFinite(b) ||
    r < 0 ||
    r > 255 ||
    g < 0 ||
    g > 255 ||
    b < 0 ||
    b > 255
  ) {
    return null;
  }

  return {
    r: Math.round(r) || 0,
    g: Math.round(g) || 0,
    b: Math.round(b) || 0,
  };
}

export function parseHslInput(input: string): HslColor | null {
  if (typeof input !== 'string') return null;
  const match = input
    .trim()
    .match(
      /^(?:hsl\s*\(\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)%?\s*,\s*(-?\d+(?:\.\d+)?)%?\s*\)|(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)%?\s*,\s*(-?\d+(?:\.\d+)?)%?)$/i,
    );
  if (!match) return null;

  const rawH = Number(match[1] ?? match[4]);
  const s = Number(match[2] ?? match[5]);
  const l = Number(match[3] ?? match[6]);

  if (
    !Number.isFinite(rawH) ||
    !Number.isFinite(s) ||
    !Number.isFinite(l) ||
    s < 0 ||
    s > 100 ||
    l < 0 ||
    l > 100
  ) {
    return null;
  }

  const h = (((Math.round(rawH) % 360) + 360) % 360) || 0;
  return {
    h,
    s: Math.round(s) || 0,
    l: Math.round(l) || 0,
  };
}

export function formatRgb(rgb: RgbColor): string {
  return `rgb(${clampByte(rgb.r)}, ${clampByte(rgb.g)}, ${clampByte(rgb.b)})`;
}

export function formatHsl(hsl: HslColor): string {
  const rawH = Number.isFinite(hsl.h) ? hsl.h : 0;
  const h = ((Math.round(rawH) % 360) + 360) % 360;
  const s = Math.min(100, Math.max(0, Math.round(Number.isFinite(hsl.s) ? hsl.s : 0)));
  const l = Math.min(100, Math.max(0, Math.round(Number.isFinite(hsl.l) ? hsl.l : 0)));
  return `hsl(${h}, ${s}%, ${l}%)`;
}

function linearizeChannel(channelByte: number): number {
  const srgb = clampByte(channelByte) / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
}

export function getRelativeLuminance(rgb: RgbColor): number {
  const r = linearizeChannel(rgb.r);
  const g = linearizeChannel(rgb.g);
  const b = linearizeChannel(rgb.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getContrastRatio(fg: RgbColor, bg: RgbColor): number {
  const l1 = getRelativeLuminance(fg);
  const l2 = getRelativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function evaluateWcagContrast(fg: RgbColor, bg: RgbColor): WcagContrastResult {
  const ratio = getContrastRatio(fg, bg);
  return {
    ratio,
    ratioFormatted: `${ratio.toFixed(2)}:1`,
    aaNormal: ratio >= 4.5,
    aaLarge: ratio >= 3.0,
    aaaNormal: ratio >= 7.0,
    aaaLarge: ratio >= 4.5,
  };
}

// ── 3. CSS Gradient & Box-Shadow Builders ─────────────────────────────────────

export type GradientType = 'linear' | 'radial';
export type RadialShape = 'circle' | 'ellipse';

export interface GradientStop {
  id: string;
  color: string;
  position: number;
}

export interface GradientStopInput {
  color: string;
  position: number;
}

export interface GradientConfig {
  type: GradientType;
  angle: number;
  radialShape?: RadialShape;
  radialPosition?: string;
  stops: ReadonlyArray<GradientStopInput>;
}

export interface BoxShadowLayer {
  id: string;
  offsetX: number;
  offsetY: number;
  blur: number;
  spread: number;
  color: string;
  opacity: number;
  inset: boolean;
}

export type BoxShadowLayerInput = Omit<BoxShadowLayer, 'id'>;

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function normalizeStopColor(color: string): string {
  const parsed = parseHexColor(color);
  return parsed ? rgbToHex(parsed) : '#000000';
}

export function buildGradientCss(config: GradientConfig): string {
  const sortedStops = [...config.stops]
    .map((stop) => ({
      color: normalizeStopColor(stop.color),
      position: Math.min(100, Math.max(0, Math.round(finiteOr(stop.position, 0)))),
    }))
    .sort((a, b) => a.position - b.position);

  let stopsCss: string;
  if (sortedStops.length === 0) {
    stopsCss = '#6366f1 0%, #ec4899 100%';
  } else if (sortedStops.length === 1) {
    stopsCss = `${sortedStops[0].color} 0%, ${sortedStops[0].color} 100%`;
  } else {
    stopsCss = sortedStops.map((s) => `${s.color} ${s.position}%`).join(', ');
  }

  if (config.type === 'radial') {
    const shape: RadialShape = config.radialShape === 'ellipse' ? 'ellipse' : 'circle';
    const pos = config.radialPosition?.trim() || 'center';
    return `radial-gradient(${shape} at ${pos}, ${stopsCss})`;
  }

  const deg = ((Math.round(finiteOr(config.angle, 135)) % 360) + 360) % 360;
  return `linear-gradient(${deg}deg, ${stopsCss})`;
}

export function hexToRgba(hex: string, opacity: number): string {
  const rgb = parseHexColor(hex) ?? { r: 0, g: 0, b: 0 };
  const clampedOpacity = Math.min(1, Math.max(0, finiteOr(opacity, 1)));
  const alpha = Number(clampedOpacity.toFixed(2));
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

export function buildBoxShadowCss(layers: ReadonlyArray<BoxShadowLayerInput>): string {
  if (layers.length === 0) return 'none';

  return layers
    .map((layer) => {
      const x = Math.round(finiteOr(layer.offsetX, 0));
      const y = Math.round(finiteOr(layer.offsetY, 0));
      const blur = Math.max(0, Math.round(finiteOr(layer.blur, 0)));
      const spread = Math.round(finiteOr(layer.spread, 0));
      const rgba = hexToRgba(layer.color, layer.opacity);
      return `${layer.inset ? 'inset ' : ''}${x}px ${y}px ${blur}px ${spread}px ${rgba}`;
    })
    .join(', ');
}

// ── 4. RegExp Tester Helpers ──────────────────────────────────────────────────

export const REGEX_FLAGS = ['g', 'i', 'm', 's', 'u', 'y'] as const;
export type RegexFlag = (typeof REGEX_FLAGS)[number];
export const MAX_REGEX_MATCHES = 1000;

export interface RegexPreset {
  id: string;
  label: string;
  pattern: string;
  flags: string;
  sampleText: string;
}

export const REGEX_PRESETS: readonly RegexPreset[] = [
  {
    id: 'email',
    label: 'E-mail',
    pattern: '([a-zA-Z0-9._%+-]+)@([a-zA-Z0-9.-]+\\.[a-zA-Z]{2,})',
    flags: 'g',
    sampleText: 'Contatos: ana.silva@empresa.com.br, suporte@local-toolkit.dev e invalido@',
  },
  {
    id: 'url',
    label: 'URL',
    pattern: 'https?:\\/\\/(?<host>[\\w.-]+)(?<caminho>\\/[^\\s]*)?',
    flags: 'gi',
    sampleText: 'Acesse https://exemplo.com.br/docs/guia ou http://localhost:5173/teste.',
  },
  {
    id: 'date-br',
    label: 'Data DD/MM/AAAA',
    pattern: '(?<dia>0[1-9]|[12]\\d|3[01])\\/(?<mes>0[1-9]|1[0-2])\\/(?<ano>\\d{4})',
    flags: 'g',
    sampleText: 'Datas válidas: 05/03/2026 e 31/12/2025. Inválida: 45/13/2026.',
  },
  {
    id: 'cpf',
    label: 'CPF',
    pattern: '\\b\\d{3}\\.\\d{3}\\.\\d{3}-\\d{2}\\b',
    flags: 'g',
    sampleText: 'Documentos fictícios: 123.456.789-00 e 987.654.321-11.',
  },
  {
    id: 'cep',
    label: 'CEP',
    pattern: '\\b\\d{5}-?\\d{3}\\b',
    flags: 'g',
    sampleText: 'CEPs de teste: 01310-100, 20040020 e 30140-071.',
  },
  {
    id: 'hex',
    label: 'Cor HEX',
    pattern: '#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})\\b',
    flags: 'gi',
    sampleText: 'Paleta: #6366f1, #ec4899, #fff e #zzzzzz.',
  },
  {
    id: 'ipv4',
    label: 'IPv4',
    pattern:
      '\\b(?:(?:25[0-5]|2[0-4]\\d|[01]?\\d\\d?)\\.){3}(?:25[0-5]|2[0-4]\\d|[01]?\\d\\d?)\\b',
    flags: 'g',
    sampleText: 'Servidores locais: 127.0.0.1, 192.168.0.254 e inválido 999.10.0.1.',
  },
  {
    id: 'cnpj',
    label: 'CNPJ',
    pattern: '\\b\\d{2}\\.?\\d{3}\\.?\\d{3}\\/?\\d{4}-?\\d{2}\\b',
    flags: 'g',
    sampleText: 'Empresas fictícias: 11.222.333/0001-81, 11222333000181 e 12.345/0001.',
  },
  {
    id: 'semver',
    label: 'SemVer',
    pattern:
      '\\bv?(?<major>0|[1-9]\\d*)\\.(?<minor>0|[1-9]\\d*)\\.(?<patch>0|[1-9]\\d*)(?:-(?<pre>[0-9A-Za-z.-]+))?(?:\\+(?<build>[0-9A-Za-z.-]+))?\\b',
    flags: 'g',
    sampleText: 'Versões: 1.0.0, v2.13.4-beta.1, 3.0.0-rc.2+build.77 e inválida 01.2.3.',
  },
  {
    id: 'uuid',
    label: 'UUID',
    pattern: '\\b[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\b',
    flags: 'gi',
    sampleText: 'IDs: 550e8400-e29b-41d4-a716-446655440000, 018bcfe5-6800-7000-8000-000000000000 e 1234-abcd.',
  },
  {
    id: 'telefone-br',
    label: 'Telefone BR',
    pattern: '(?:\\+55\\s?)?\\(?(?<ddd>[1-9]{2})\\)?\\s?(?<numero>9?\\d{4})-?\\d{4}\\b',
    flags: 'g',
    sampleText: 'Contato: (11) 91234-5678, +55 21 3456-7890 e 4002-8922.',
  },
  {
    id: 'slug',
    label: 'Slug de URL',
    pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$',
    flags: 'gm',
    sampleText: 'acao-rapida-2026\nTitulo Com Espaco\nmeu-post\n-invalido-',
  },
  {
    id: 'hora',
    label: 'Hora HH:MM',
    pattern: '\\b(?:[01]\\d|2[0-3]):[0-5]\\d(?::[0-5]\\d)?\\b',
    flags: 'g',
    sampleText: 'Reuniões às 09:30, 14:00:15 e 23:59. Inválida: 24:10.',
  },
];

export interface RegexMatchItem {
  index: number;
  end: number;
  match: string;
  captures: Array<string | undefined>;
  groups: Record<string, string | undefined>;
}

export interface HighlightSegment {
  text: string;
  isMatch: boolean;
  matchIndex?: number;
}

export interface RegexExecutionResult {
  valid: boolean;
  error: string | null;
  flags: string;
  matches: RegexMatchItem[];
  segments: HighlightSegment[];
  truncated: boolean;
  maxMatches: number;
}

export function normalizeRegexFlags(flags: Iterable<string> | string): string {
  const seen = new Set<string>();
  for (const ch of flags) {
    if ((REGEX_FLAGS as readonly string[]).includes(ch)) {
      seen.add(ch);
    }
  }
  return REGEX_FLAGS.filter((flag) => seen.has(flag)).join('');
}

export function compileRegex(
  pattern: string,
  flags: Iterable<string> | string,
): { regex: RegExp | null; flags: string; error: string | null } {
  const cleanFlags = normalizeRegexFlags(flags);
  try {
    return {
      regex: new RegExp(pattern, cleanFlags),
      flags: cleanFlags,
      error: null,
    };
  } catch (err) {
    return {
      regex: null,
      flags: cleanFlags,
      error: err instanceof Error ? err.message : 'Expressão regular inválida.',
    };
  }
}

export function buildHighlightSegments(
  text: string,
  matches: ReadonlyArray<RegexMatchItem>,
): HighlightSegment[] {
  if (text.length === 0 && matches.length === 0) {
    return [];
  }

  const segments: HighlightSegment[] = [];
  let cursor = 0;

  matches.forEach((item, idx) => {
    const start = Math.max(cursor, Math.min(item.index, text.length));
    const end = Math.max(start, Math.min(item.end, text.length));

    if (start > cursor) {
      segments.push({ text: text.slice(cursor, start), isMatch: false });
    }

    segments.push({
      text: text.slice(start, end),
      isMatch: true,
      matchIndex: idx,
    });

    cursor = end;
  });

  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), isMatch: false });
  }

  return segments;
}

export function executeRegex(
  pattern: string,
  flags: Iterable<string> | string,
  text: string,
  maxMatches = MAX_REGEX_MATCHES,
): RegexExecutionResult {
  const cleanFlags = normalizeRegexFlags(flags);
  const safeMax = Number.isFinite(maxMatches) && maxMatches > 0 ? Math.floor(maxMatches) : MAX_REGEX_MATCHES;

  if (pattern === '') {
    return {
      valid: true,
      error: null,
      flags: cleanFlags,
      matches: [],
      segments: text.length > 0 ? [{ text, isMatch: false }] : [],
      truncated: false,
      maxMatches: safeMax,
    };
  }

  const compiled = compileRegex(pattern, cleanFlags);
  if (!compiled.regex) {
    return {
      valid: false,
      error: compiled.error,
      flags: compiled.flags,
      matches: [],
      segments: text.length > 0 ? [{ text, isMatch: false }] : [],
      truncated: false,
      maxMatches: safeMax,
    };
  }

  const regex = compiled.regex;
  const matches: RegexMatchItem[] = [];
  let truncated = false;

  if (!regex.global && !regex.sticky) {
    const m = regex.exec(text);
    if (m) {
      matches.push({
        index: m.index,
        end: m.index + m[0].length,
        match: m[0],
        captures: m.slice(1),
        groups: m.groups ? { ...m.groups } : {},
      });
    }
  } else {
    let m: RegExpExecArray | null;
    while ((m = regex.exec(text)) !== null) {
      if (matches.length >= safeMax) {
        truncated = true;
        break;
      }

      matches.push({
        index: m.index,
        end: m.index + m[0].length,
        match: m[0],
        captures: m.slice(1),
        groups: m.groups ? { ...m.groups } : {},
      });

      if (m[0].length === 0) {
        if (regex.lastIndex >= text.length) {
          break;
        }
        const cp = text.codePointAt(regex.lastIndex);
        regex.lastIndex += regex.unicode && cp !== undefined && cp > 0xffff ? 2 : 1;
      }
    }
  }

  return {
    valid: true,
    error: null,
    flags: compiled.flags,
    matches,
    segments: buildHighlightSegments(text, matches),
    truncated,
    maxMatches: safeMax,
  };
}

export const evaluateRegex = executeRegex;
