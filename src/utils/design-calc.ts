import { parseHexColor, rgbToHex } from './dev';

const r2 = (v: number, d = 3) => Number(v.toFixed(d));

// ============================================================================
// Efeitos de CSS
// ============================================================================

export interface TextShadowLayer {
  x: number;
  y: number;
  blur: number;
  color: string;
  opacity: number;
}

function rgba(hex: string, opacity: number): string {
  const c = parseHexColor(hex) ?? { r: 0, g: 0, b: 0 };
  return opacity >= 1 ? rgbToHex(c) : `rgba(${c.r}, ${c.g}, ${c.b}, ${r2(opacity, 2)})`;
}

export function buildTextShadow(layers: readonly TextShadowLayer[]): string {
  if (layers.length === 0) return 'none';
  return layers.map((l) => `${l.x}px ${l.y}px ${l.blur}px ${rgba(l.color, l.opacity)}`).join(', ');
}

export const TEXT_SHADOW_PRESETS: ReadonlyArray<{ id: string; label: string; layers: TextShadowLayer[] }> = [
  { id: 'soft', label: 'Suave', layers: [{ x: 2, y: 2, blur: 6, color: '#000000', opacity: 0.35 }] },
  { id: 'neon', label: 'Neon', layers: [{ x: 0, y: 0, blur: 4, color: '#ffffff', opacity: 1 }, { x: 0, y: 0, blur: 12, color: '#22d3ee', opacity: 1 }, { x: 0, y: 0, blur: 28, color: '#22d3ee', opacity: 0.8 }] },
  { id: 'retro', label: 'Retrô 3D', layers: [{ x: 3, y: 3, blur: 0, color: '#f43f5e', opacity: 1 }, { x: 6, y: 6, blur: 0, color: '#0ea5e9', opacity: 1 }] },
  { id: 'outline', label: 'Contorno', layers: [{ x: 1, y: 1, blur: 0, color: '#000000', opacity: 1 }, { x: -1, y: -1, blur: 0, color: '#000000', opacity: 1 }, { x: 1, y: -1, blur: 0, color: '#000000', opacity: 1 }, { x: -1, y: 1, blur: 0, color: '#000000', opacity: 1 }] },
  { id: 'emboss', label: 'Relevo', layers: [{ x: -1, y: -1, blur: 0, color: '#ffffff', opacity: 0.6 }, { x: 1, y: 1, blur: 0, color: '#000000', opacity: 0.4 }] },
];

/** Clareia (amount > 0) ou escurece (amount < 0) uma cor, de -1 a 1. */
export function shadeHex(hex: string, amount: number): string {
  const c = parseHexColor(hex);
  if (!c) return hex;
  const t = amount < 0 ? 0 : 255;
  const p = Math.min(1, Math.abs(amount));
  return rgbToHex({ r: c.r + (t - c.r) * p, g: c.g + (t - c.g) * p, b: c.b + (t - c.b) * p });
}

export type NeuShape = 'flat' | 'concave' | 'convex' | 'pressed';

export interface NeumorphismOptions {
  color: string;
  size: number;
  radius: number;
  distance: number;
  blur: number;
  intensity: number;
  shape: NeuShape;
  /** Direção da luz: 0 = de cima à esquerda, 1 = de cima à direita, 2 = de baixo à direita, 3 = de baixo à esquerda. */
  light: 0 | 1 | 2 | 3;
}

/** Multiplica os canais (1 + amount); em fundos claros a sombra clara chega ao branco. */
export function scaleHex(hex: string, amount: number): string {
  const c = parseHexColor(hex);
  if (!c) return hex;
  const f = 1 + amount;
  return rgbToHex({ r: c.r * f, g: c.g * f, b: c.b * f });
}

export function buildNeumorphismCss(o: NeumorphismOptions): string {
  const dark = scaleHex(o.color, -o.intensity);
  const light = scaleHex(o.color, o.intensity);
  const sx = o.light === 0 || o.light === 3 ? 1 : -1;
  const sy = o.light === 0 || o.light === 1 ? 1 : -1;
  const dx = o.distance * sx;
  const dy = o.distance * sy;
  const inset = o.shape === 'pressed' ? 'inset ' : '';
  const lines = [`border-radius: ${o.radius}px;`];
  if (o.shape === 'concave') lines.push(`background: linear-gradient(145deg, ${shadeHex(o.color, -0.07)}, ${shadeHex(o.color, 0.07)});`);
  else if (o.shape === 'convex') lines.push(`background: linear-gradient(145deg, ${shadeHex(o.color, 0.07)}, ${shadeHex(o.color, -0.07)});`);
  else lines.push(`background: ${o.color};`);
  lines.push(`box-shadow: ${inset}${dx}px ${dy}px ${o.blur}px ${dark}, ${inset}${-dx}px ${-dy}px ${o.blur}px ${light};`);
  return lines.join('\n');
}

export interface BrutalOptions {
  background: string;
  border: string;
  borderWidth: number;
  shadowX: number;
  shadowY: number;
  shadowColor: string;
  radius: number;
}

export function buildBrutalCss(o: BrutalOptions): string {
  return [
    `background: ${o.background};`,
    `border: ${o.borderWidth}px solid ${o.border};`,
    `border-radius: ${o.radius}px;`,
    `box-shadow: ${o.shadowX}px ${o.shadowY}px 0 0 ${o.shadowColor};`,
  ].join('\n');
}

/** Estado de clique: a sombra some e o elemento "afunda" na mesma medida. */
export function buildBrutalActiveCss(o: BrutalOptions): string {
  return [`transform: translate(${o.shadowX}px, ${o.shadowY}px);`, 'box-shadow: none;'].join('\n');
}

// ============================================================================
// Calculadoras
// ============================================================================

export function pxToRem(px: number, root = 16): number {
  if (root <= 0) throw new Error('A fonte raiz precisa ser maior que zero.');
  return r2(px / root, 4);
}

export function remToPx(rem: number, root = 16): number {
  return r2(rem * root, 2);
}

export const REM_TABLE_PX = [1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 80, 96, 128];

/** Converte px num viewport de referência para vw/vh. */
export function pxToViewport(px: number, viewport: number): number {
  if (viewport <= 0) throw new Error('O viewport precisa ser maior que zero.');
  return r2((px / viewport) * 100, 4);
}

export function viewportToPx(units: number, viewport: number): number {
  return r2((units / 100) * viewport, 2);
}

export interface GridResult {
  columnWidth: number;
  /** Largura de N colunas somando as calhas entre elas. */
  spans: Array<{ cols: number; width: number; percent: number }>;
  css: string;
}

export function computeGrid(container: number, columns: number, gutter: number, margin = 0): GridResult {
  if (columns < 1 || !Number.isInteger(columns)) throw new Error('Use um número inteiro de colunas.');
  const inner = container - margin * 2;
  const columnWidth = (inner - gutter * (columns - 1)) / columns;
  if (columnWidth <= 0) throw new Error('As calhas e margens não cabem no container.');
  const spans = Array.from({ length: columns }, (_, i) => {
    const cols = i + 1;
    const width = columnWidth * cols + gutter * i;
    return { cols, width: r2(width, 2), percent: r2((width / inner) * 100, 4) };
  });
  const css = [
    '.grid {',
    `  max-width: ${container}px;`,
    margin ? `  padding-inline: ${margin}px;` : '',
    '  margin-inline: auto;',
    '  display: grid;',
    `  grid-template-columns: repeat(${columns}, minmax(0, 1fr));`,
    `  gap: ${gutter}px;`,
    '}',
  ]
    .filter(Boolean)
    .join('\n');
  return { columnWidth: r2(columnWidth, 2), spans, css };
}

export const PHI = (1 + Math.sqrt(5)) / 2;

export function goldenRatio(value: number): { larger: number; smaller: number; total: number; sequence: number[] } {
  return {
    larger: r2(value * PHI, 2),
    smaller: r2(value / PHI, 2),
    total: r2(value + value / PHI, 2),
    sequence: [-3, -2, -1, 0, 1, 2, 3].map((k) => r2(value * PHI ** k, 2)),
  };
}

export function spacingScale(base: number, mode: 'linear' | 'ratio', ratio = 1.5, steps = 10): Array<{ name: string; px: number; rem: number }> {
  const names = ['3xs', '2xs', 'xs', 'sm', 'md', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl'];
  const out: Array<{ name: string; px: number; rem: number }> = [];
  const mid = 4;
  for (let i = 0; i < Math.min(steps, names.length); i++) {
    const px = mode === 'linear' ? base * (i < mid ? [0.25, 0.5, 0.75, 1][i] : i - mid + 2) : base * ratio ** (i - mid + 1);
    const rounded = Math.round(px * 100) / 100;
    out.push({ name: names[i], px: rounded, rem: r2(rounded / 16, 4) });
  }
  return out;
}

export function spacingToCss(scale: ReadonlyArray<{ name: string; rem: number }>, prefix = 'space'): string {
  return `:root {\n${scale.map((s) => `  --${prefix}-${s.name}: ${s.rem}rem;`).join('\n')}\n}`;
}

const CM_PER_INCH = 2.54;

/** Tamanho físico de uma imagem impressa. */
export function printSize(widthPx: number, heightPx: number, dpi: number): { widthCm: number; heightCm: number; widthIn: number; heightIn: number } {
  if (dpi <= 0) throw new Error('O DPI precisa ser maior que zero.');
  return {
    widthIn: r2(widthPx / dpi, 2),
    heightIn: r2(heightPx / dpi, 2),
    widthCm: r2((widthPx / dpi) * CM_PER_INCH, 2),
    heightCm: r2((heightPx / dpi) * CM_PER_INCH, 2),
  };
}

/** Pixels necessários para imprimir um tamanho em cm. */
export function pixelsForPrint(widthCm: number, heightCm: number, dpi: number): { width: number; height: number; megapixels: number } {
  const width = Math.round((widthCm / CM_PER_INCH) * dpi);
  const height = Math.round((heightCm / CM_PER_INCH) * dpi);
  return { width, height, megapixels: r2((width * height) / 1e6, 1) };
}

/** Densidade de uma tela a partir da resolução e da diagonal em polegadas. */
export function screenPpi(widthPx: number, heightPx: number, diagonalIn: number): { ppi: number; dotPitchMm: number; widthCm: number; heightCm: number } {
  if (diagonalIn <= 0) throw new Error('A diagonal precisa ser maior que zero.');
  const diagPx = Math.hypot(widthPx, heightPx);
  const ppi = diagPx / diagonalIn;
  return {
    ppi: r2(ppi, 1),
    dotPitchMm: r2(25.4 / ppi, 4),
    widthCm: r2((widthPx / ppi) * CM_PER_INCH, 1),
    heightCm: r2((heightPx / ppi) * CM_PER_INCH, 1),
  };
}

export const PRINT_SIZES: ReadonlyArray<{ label: string; w: number; h: number }> = [
  { label: '10×15 cm (foto)', w: 10, h: 15 },
  { label: '13×18 cm', w: 13, h: 18 },
  { label: '15×21 cm', w: 15, h: 21 },
  { label: '20×30 cm', w: 20, h: 30 },
  { label: 'A4 (21×29,7 cm)', w: 21, h: 29.7 },
  { label: 'A3 (29,7×42 cm)', w: 29.7, h: 42 },
  { label: 'Cartão de visita (9×5 cm)', w: 9, h: 5 },
];
