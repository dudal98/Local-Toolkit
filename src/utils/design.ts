/**
 * Lógica pura das ferramentas de Design & Tipografia (M2):
 * escala tipográfica fluida, paletas/harmonias, fundos CSS e geradores de UI.
 */
import {
  evaluateWcagContrast,
  hexToHsl,
  hslToHex,
  parseHexColor,
  type WcagContrastResult,
} from './dev';

const SVG_NS = 'http:' + '//www.w3.org/2000/svg';

function round(value: number, digits = 3): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

// ============================================================================
// Escala tipográfica + clamp()
// ============================================================================

export const TYPE_SCALE_RATIOS = [
  { id: 'minor-second', label: 'Segunda menor', value: 1.067 },
  { id: 'major-second', label: 'Segunda maior', value: 1.125 },
  { id: 'minor-third', label: 'Terça menor', value: 1.2 },
  { id: 'major-third', label: 'Terça maior', value: 1.25 },
  { id: 'perfect-fourth', label: 'Quarta justa', value: 1.333 },
  { id: 'augmented-fourth', label: 'Quarta aumentada', value: 1.414 },
  { id: 'perfect-fifth', label: 'Quinta justa', value: 1.5 },
  { id: 'golden', label: 'Proporção áurea', value: 1.618 },
] as const;

/**
 * clamp() fluido entre dois tamanhos em px para uma faixa de viewport.
 * Ex.: 16→24 px entre 320→1280 px de largura.
 */
export function buildFluidClamp(
  minPx: number,
  maxPx: number,
  minViewport = 320,
  maxViewport = 1280,
  rootPx = 16,
): string {
  const lo = Math.min(minPx, maxPx);
  const hi = Math.max(minPx, maxPx);
  if (maxViewport <= minViewport || lo === hi) return `${round(lo / rootPx)}rem`;
  const slope = (maxPx - minPx) / (maxViewport - minViewport);
  const interceptRem = round((minPx - slope * minViewport) / rootPx);
  const vw = round(slope * 100);
  const sign = interceptRem < 0 ? '-' : '+';
  return `clamp(${round(lo / rootPx)}rem, ${vw}vw ${sign} ${Math.abs(interceptRem)}rem, ${round(hi / rootPx)}rem)`;
}

export interface TypeScaleOptions {
  baseSize: number; // px no viewport máximo
  ratio: number;
  stepsUp: number;
  stepsDown: number;
  /** Fator (0–1) aplicado ao tamanho no viewport mínimo; 1 = sem fluidez. */
  minScaleFactor: number;
  minViewport: number;
  maxViewport: number;
  rootPx?: number;
}

export interface TypeScaleStep {
  step: number;
  name: string;
  maxPx: number;
  minPx: number;
  rem: number;
  clamp: string;
}

const STEP_NAMES: Record<number, string> = {
  [-2]: 'xs',
  [-1]: 'sm',
  0: 'base',
  1: 'lg',
  2: 'xl',
  3: '2xl',
  4: '3xl',
  5: '4xl',
  6: '5xl',
  7: '6xl',
};

export function buildTypeScale(opts: TypeScaleOptions): TypeScaleStep[] {
  const root = opts.rootPx ?? 16;
  const factor = Math.min(1, Math.max(0.3, opts.minScaleFactor));
  const steps: TypeScaleStep[] = [];
  for (let s = opts.stepsUp; s >= -opts.stepsDown; s--) {
    const maxPx = round(opts.baseSize * opts.ratio ** s, 2);
    // Passos maiores encolhem mais em telas pequenas; o texto base encolhe pouco.
    const shrink = s > 0 ? factor : Math.max(factor, 0.9);
    const minPx = round(Math.max(10, maxPx * shrink), 2);
    steps.push({
      step: s,
      name: STEP_NAMES[s] ?? `step-${s}`,
      maxPx,
      minPx,
      rem: round(maxPx / root),
      clamp: buildFluidClamp(minPx, maxPx, opts.minViewport, opts.maxViewport, root),
    });
  }
  return steps;
}

export function typeScaleToCss(steps: readonly TypeScaleStep[]): string {
  return `:root {\n${steps.map((s) => `  --text-${s.name}: ${s.clamp};`).join('\n')}\n}`;
}

/** Pares de fontes usando apenas pilhas de fontes do sistema (sem download externo). */
export const FONT_PAIRINGS = [
  {
    id: 'modern',
    label: 'Moderno',
    heading: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
    body: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  },
  {
    id: 'editorial',
    label: 'Editorial',
    heading: "Georgia, 'Times New Roman', serif",
    body: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  },
  {
    id: 'classic',
    label: 'Clássico',
    heading: "'Palatino Linotype', Palatino, 'Book Antiqua', serif",
    body: "Georgia, 'Times New Roman', serif",
  },
  {
    id: 'technical',
    label: 'Técnico',
    heading: "ui-monospace, 'Cascadia Code', Consolas, monospace",
    body: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  },
  {
    id: 'humanist',
    label: 'Humanista',
    heading: "'Trebuchet MS', 'Gill Sans', sans-serif",
    body: "Verdana, Geneva, sans-serif",
  },
] as const;

// ============================================================================
// Paletas e harmonias
// ============================================================================

export type HarmonyMode =
  | 'complementary'
  | 'analogous'
  | 'triadic'
  | 'split-complementary'
  | 'tetradic'
  | 'monochromatic';

export const HARMONY_MODES: ReadonlyArray<{ id: HarmonyMode; label: string }> = [
  { id: 'complementary', label: 'Complementar' },
  { id: 'analogous', label: 'Análoga' },
  { id: 'triadic', label: 'Triádica' },
  { id: 'split-complementary', label: 'Complementar dividida' },
  { id: 'tetradic', label: 'Tetrádica' },
  { id: 'monochromatic', label: 'Monocromática' },
];

const HARMONY_OFFSETS: Record<Exclude<HarmonyMode, 'monochromatic'>, number[]> = {
  complementary: [0, 180],
  analogous: [-30, 0, 30],
  triadic: [0, 120, 240],
  'split-complementary': [0, 150, 210],
  tetradic: [0, 90, 180, 270],
};

export function generateHarmony(baseHex: string, mode: HarmonyMode): string[] {
  const hsl = hexToHsl(baseHex);
  if (!hsl) return [];
  if (mode === 'monochromatic') {
    return [-30, -15, 0, 15, 30].map((d) =>
      hslToHex({ h: hsl.h, s: hsl.s, l: Math.min(95, Math.max(5, hsl.l + d)) }),
    );
  }
  return HARMONY_OFFSETS[mode].map((offset) => hslToHex({ ...hsl, h: (hsl.h + offset + 360) % 360 }));
}

export const SHADE_STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
const SHADE_LIGHTNESS = [97, 94, 86, 77, 66, 55, 45, 36, 27, 19, 11];

/** Escala de tons 50–950 (estilo Tailwind) mantendo matiz e ajustando luminosidade. */
export function generateShades(baseHex: string): Array<{ step: number; hex: string }> {
  const hsl = hexToHsl(baseHex);
  if (!hsl) return [];
  return SHADE_STEPS.map((step, i) => ({
    step,
    hex: hslToHex({
      h: hsl.h,
      s: Math.min(100, hsl.s * (i < 2 || i > 8 ? 0.9 : 1)),
      l: SHADE_LIGHTNESS[i],
    }),
  }));
}

export function contrastAgainst(hex: string, backgroundHex: string): WcagContrastResult | null {
  const fg = parseHexColor(hex);
  const bg = parseHexColor(backgroundHex);
  return fg && bg ? evaluateWcagContrast(fg, bg) : null;
}

/** Preto ou branco, o que tiver mais contraste sobre a cor dada. */
export function bestTextColor(backgroundHex: string): '#000000' | '#ffffff' {
  const onBlack = contrastAgainst('#000000', backgroundHex)?.ratio ?? 0;
  const onWhite = contrastAgainst('#ffffff', backgroundHex)?.ratio ?? 0;
  return onBlack >= onWhite ? '#000000' : '#ffffff';
}

export function colorsToCssVars(prefix: string, colors: ReadonlyArray<{ name: string | number; hex: string }>): string {
  return `:root {\n${colors.map((c) => `  --${prefix}-${c.name}: ${c.hex};`).join('\n')}\n}`;
}

// ============================================================================
// Fundos: ruído SVG e padrões CSS
// ============================================================================

export interface NoiseOptions {
  baseFrequency: number;
  octaves: number;
  opacity: number;
}

export function buildNoiseSvg({ baseFrequency, octaves, opacity }: NoiseOptions): string {
  return (
    `<svg xmlns="${SVG_NS}" width="300" height="300">` +
    `<filter id="n"><feTurbulence type="fractalNoise" baseFrequency="${baseFrequency}" numOctaves="${Math.round(octaves)}" stitchTiles="stitch"/>` +
    `<feColorMatrix type="saturate" values="0"/></filter>` +
    `<rect width="100%" height="100%" filter="url(#n)" opacity="${opacity}"/></svg>`
  );
}

export function svgToDataUri(svg: string): string {
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export type BackgroundPattern = 'solid' | 'mesh' | 'dots' | 'grid' | 'stripes';

export interface BackgroundOptions {
  pattern: BackgroundPattern;
  base: string;
  accent: string;
  accent2: string;
  size: number;
  noise: number; // 0 = sem ruído
}

/** Gera a declaração CSS de fundo (camadas separadas por vírgula). */
export function buildBackgroundCss(o: BackgroundOptions): string {
  const layers: string[] = [];
  if (o.noise > 0) {
    layers.push(`url("${svgToDataUri(buildNoiseSvg({ baseFrequency: 0.8, octaves: 4, opacity: o.noise }))}")`);
  }
  const s = Math.max(4, Math.round(o.size));
  switch (o.pattern) {
    case 'mesh':
      layers.push(
        `radial-gradient(at 20% 20%, ${o.accent} 0px, transparent 50%)`,
        `radial-gradient(at 80% 10%, ${o.accent2} 0px, transparent 50%)`,
        `radial-gradient(at 70% 80%, ${o.accent} 0px, transparent 50%)`,
      );
      break;
    case 'dots':
      layers.push(`radial-gradient(${o.accent} 1.5px, transparent 1.5px)`);
      break;
    case 'grid':
      layers.push(
        `linear-gradient(${o.accent} 1px, transparent 1px)`,
        `linear-gradient(90deg, ${o.accent} 1px, transparent 1px)`,
      );
      break;
    case 'stripes':
      layers.push(`repeating-linear-gradient(45deg, ${o.accent} 0 ${s / 4}px, transparent ${s / 4}px ${s / 2}px)`);
      break;
    case 'solid':
      break;
  }
  const lines = [`background-color: ${o.base};`];
  if (layers.length) lines.push(`background-image: ${layers.join(',\n    ')};`);
  if (o.pattern === 'dots' || o.pattern === 'grid') {
    const sizes = layers.map((l) => (l.startsWith('url(') ? 'auto' : `${s}px ${s}px`));
    lines.push(`background-size: ${sizes.join(', ')};`);
  }
  return lines.join('\n');
}

/** Converte uma declaração CSS multilinha em objeto de estilo React. */
export function cssDeclarationsToStyle(css: string): Record<string, string> {
  const style: Record<string, string> = {};
  const declarations = css.split(/;\s*(?:\n|$)/);
  for (const decl of declarations) {
    const idx = decl.indexOf(':');
    if (idx < 0) continue;
    const prop = decl.slice(0, idx).trim();
    const value = decl.slice(idx + 1).trim().replace(/;$/, '');
    if (!prop || !value) continue;
    const camel = prop.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
    style[camel] = value.replace(/\s*\n\s*/g, ' ');
  }
  return style;
}

// ============================================================================
// Geradores de UI: glassmorphism, border-radius, blob, botão
// ============================================================================

export interface GlassOptions {
  color: string;
  opacity: number; // 0–1
  blur: number;
  saturation: number; // %
  borderOpacity: number; // 0–1
  radius: number;
}

function hexWithAlpha(hex: string, alpha: number): string {
  const rgb = parseHexColor(hex) ?? { r: 255, g: 255, b: 255 };
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${round(Math.min(1, Math.max(0, alpha)), 2)})`;
}

export function buildGlassCss(o: GlassOptions): string {
  return [
    `background: ${hexWithAlpha(o.color, o.opacity)};`,
    `backdrop-filter: blur(${o.blur}px) saturate(${o.saturation}%);`,
    `-webkit-backdrop-filter: blur(${o.blur}px) saturate(${o.saturation}%);`,
    `border: 1px solid ${hexWithAlpha(o.color, o.borderOpacity)};`,
    `border-radius: ${o.radius}px;`,
  ].join('\n');
}

/** border-radius "fancy" com 8 valores (horizontal / vertical) em %. */
export function buildFancyRadius(values: readonly [number, number, number, number, number, number, number, number]): string {
  const clamp = (v: number) => Math.min(100, Math.max(0, Math.round(v)));
  const [a, b, c, d, e, f, g, h] = values.map(clamp);
  return `${a}% ${b}% ${c}% ${d}% / ${e}% ${f}% ${g}% ${h}%`;
}

/** PRNG determinístico (mulberry32) para formas reprodutíveis por semente. */
export function seededRandom(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/** Caminho SVG de um blob orgânico fechado (curvas quadráticas suavizadas). */
export function buildBlobPath(seed: number, points = 6, randomness = 0.3, size = 200): string {
  const rand = seededRandom(seed);
  const n = Math.max(3, Math.min(16, Math.round(points)));
  const cx = size / 2;
  const r = size * 0.4;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const angle = (i / n) * Math.PI * 2;
    const radius = r * (1 - randomness / 2 + rand() * randomness);
    pts.push([round(cx + Math.cos(angle) * radius, 1), round(cx + Math.sin(angle) * radius, 1)]);
  }
  const mid = (a: [number, number], b: [number, number]) => [round((a[0] + b[0]) / 2, 1), round((a[1] + b[1]) / 2, 1)];
  const start = mid(pts[n - 1], pts[0]);
  let d = `M${start[0]},${start[1]}`;
  for (let i = 0; i < n; i++) {
    const next = pts[(i + 1) % n];
    const m = mid(pts[i], next);
    d += ` Q${pts[i][0]},${pts[i][1]} ${m[0]},${m[1]}`;
  }
  return `${d} Z`;
}

export function buildBlobSvg(path: string, fill: string, size = 200): string {
  return `<svg xmlns="${SVG_NS}" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><path d="${path}" fill="${fill}"/></svg>`;
}

export interface ButtonOptions {
  background: string;
  radius: number;
  paddingX: number;
  paddingY: number;
  fontSize: number;
  shadow: boolean;
  variant: 'solid' | 'outline' | 'soft';
}

export function buildButtonCss(o: ButtonOptions): string {
  const text =
    o.variant === 'solid' ? bestTextColor(o.background) : o.background;
  const bg =
    o.variant === 'solid' ? o.background : o.variant === 'soft' ? hexWithAlpha(o.background, 0.15) : 'transparent';
  const lines = [
    `background: ${bg};`,
    `color: ${text};`,
    `border: 2px solid ${o.variant === 'outline' ? o.background : 'transparent'};`,
    `border-radius: ${o.radius}px;`,
    `padding: ${o.paddingY}px ${o.paddingX}px;`,
    `font-size: ${o.fontSize}px;`,
    `font-weight: 600;`,
    `cursor: pointer;`,
  ];
  if (o.shadow) lines.push(`box-shadow: 0 4px 14px ${hexWithAlpha(o.background, 0.35)};`);
  return lines.join('\n');
}

// ============================================================================
// Fontes locais
// ============================================================================

export type FontFormat = 'ttf' | 'otf' | 'woff' | 'woff2';

/** Identifica o formato da fonte pelos magic bytes. */
export function detectFontFormat(bytes: Uint8Array): FontFormat | null {
  if (bytes.length < 4) return null;
  const tag = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (tag === 'wOF2') return 'woff2';
  if (tag === 'wOFF') return 'woff';
  if (tag === 'OTTO') return 'otf';
  if (tag === 'true' || (bytes[0] === 0 && bytes[1] === 1 && bytes[2] === 0 && bytes[3] === 0)) return 'ttf';
  return null;
}

export const FONT_SAMPLE_TEXTS = [
  'A rápida raposa marrom pula sobre o cão preguiçoso.',
  'Jovem craque belga prediz falhas no xote',
  'ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789',
  'ÁÉÍÓÚ ÂÊÔ ÃÕ Ç àèìòù — “aspas” ‘simples’ … & @ # % R$ 1.234,56',
] as const;
