import { describe, expect, it } from 'vitest';
import {
  bestTextColor,
  buildBackgroundCss,
  buildBlobPath,
  buildButtonCss,
  buildFancyRadius,
  buildFluidClamp,
  buildGlassCss,
  buildTypeScale,
  cssDeclarationsToStyle,
  detectFontFormat,
  generateHarmony,
  generateShades,
  typeScaleToCss,
} from './design';

describe('design: fluid type scale', () => {
  it('builds a clamp() between 16px and 24px over 320–1280px', () => {
    expect(buildFluidClamp(16, 24, 320, 1280)).toBe('clamp(1rem, 0.833vw + 0.833rem, 1.5rem)');
  });

  it('collapses to a static rem when min equals max', () => {
    expect(buildFluidClamp(20, 20)).toBe('1.25rem');
  });

  it('generates a Major Third scale with named steps', () => {
    const steps = buildTypeScale({
      baseSize: 16,
      ratio: 1.25,
      stepsUp: 3,
      stepsDown: 1,
      minScaleFactor: 0.8,
      minViewport: 320,
      maxViewport: 1280,
    });
    expect(steps.map((s) => s.name)).toEqual(['2xl', 'xl', 'lg', 'base', 'sm']);
    expect(steps.find((s) => s.name === 'xl')?.maxPx).toBe(25);
    expect(steps.find((s) => s.name === 'base')?.rem).toBe(1);
    for (const s of steps) {
      expect(s.minPx).toBeLessThanOrEqual(s.maxPx);
      expect(s.clamp).toMatch(/^(clamp\(|[\d.]+rem$)/);
    }
    expect(typeScaleToCss(steps)).toContain('--text-base:');
  });
});

describe('design: palettes', () => {
  it('produces harmony colors with the right count', () => {
    expect(generateHarmony('#ff0000', 'complementary')).toEqual(['#ff0000', '#00ffff']);
    expect(generateHarmony('#6366f1', 'triadic')).toHaveLength(3);
    expect(generateHarmony('#6366f1', 'tetradic')).toHaveLength(4);
    expect(generateHarmony('not-a-color', 'analogous')).toEqual([]);
  });

  it('generates 11 shades from light to dark', () => {
    const shades = generateShades('#6366f1');
    expect(shades.map((s) => s.step)).toEqual([50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]);
    expect(shades[0].hex).not.toBe(shades[10].hex);
  });

  it('picks the text color with better contrast', () => {
    expect(bestTextColor('#ffffff')).toBe('#000000');
    expect(bestTextColor('#111827')).toBe('#ffffff');
  });
});

describe('design: CSS generators', () => {
  it('builds background layers per pattern', () => {
    const base = { base: '#0f172a', accent: '#6366f1', accent2: '#10b981', size: 24, noise: 0 };
    expect(buildBackgroundCss({ ...base, pattern: 'solid' })).toBe('background-color: #0f172a;');
    const dots = buildBackgroundCss({ ...base, pattern: 'dots' });
    expect(dots).toContain('radial-gradient(#6366f1 1.5px');
    expect(dots).toContain('background-size: 24px 24px;');
    const noisy = buildBackgroundCss({ ...base, pattern: 'grid', noise: 0.2 });
    expect(noisy).toContain('url("data:image/svg+xml,');
    expect(noisy).toContain('background-size: auto, 24px 24px, 24px 24px;');
  });

  it('converts CSS declarations into a React style object', () => {
    const style = cssDeclarationsToStyle(
      buildGlassCss({ color: '#ffffff', opacity: 0.2, blur: 12, saturation: 180, borderOpacity: 0.3, radius: 16 }),
    );
    expect(style.background).toBe('rgba(255, 255, 255, 0.2)');
    expect(style.backdropFilter).toBe('blur(12px) saturate(180%)');
    expect(style.borderRadius).toBe('16px');
  });

  it('clamps fancy border-radius values', () => {
    expect(buildFancyRadius([30, 70, 70, 30, 120, -5, 60, 40])).toBe('30% 70% 70% 30% / 100% 0% 60% 40%');
  });

  it('builds deterministic closed blob paths', () => {
    const a = buildBlobPath(42, 6, 0.3);
    expect(a).toBe(buildBlobPath(42, 6, 0.3));
    expect(a).not.toBe(buildBlobPath(43, 6, 0.3));
    expect(a.startsWith('M')).toBe(true);
    expect(a.endsWith('Z')).toBe(true);
    expect(a.match(/Q/g)).toHaveLength(6);
  });

  it('builds button variants with readable text', () => {
    const opts = { background: '#111827', radius: 8, paddingX: 20, paddingY: 10, fontSize: 16, shadow: true };
    expect(buildButtonCss({ ...opts, variant: 'solid' })).toContain('color: #ffffff;');
    expect(buildButtonCss({ ...opts, variant: 'outline' })).toContain('background: transparent;');
    expect(buildButtonCss({ ...opts, variant: 'solid' })).toContain('box-shadow:');
  });
});

describe('design: font magic bytes', () => {
  it('detects ttf, otf, woff and woff2', () => {
    expect(detectFontFormat(new Uint8Array([0, 1, 0, 0, 9]))).toBe('ttf');
    expect(detectFontFormat(new TextEncoder().encode('OTTO'))).toBe('otf');
    expect(detectFontFormat(new TextEncoder().encode('wOFF'))).toBe('woff');
    expect(detectFontFormat(new TextEncoder().encode('wOF2'))).toBe('woff2');
    expect(detectFontFormat(new Uint8Array([1, 2]))).toBeNull();
  });
});
