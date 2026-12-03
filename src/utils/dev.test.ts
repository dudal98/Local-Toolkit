import { describe, it, expect } from 'vitest';
import {
  DEFAULT_QR_OPTIONS,
  MAX_REGEX_MATCHES,
  QR_BOUNDS,
  REGEX_PRESETS,
  buildBoxShadowCss,
  buildGradientCss,
  buildHighlightSegments,
  clampByte,
  compileRegex,
  evaluateRegex,
  evaluateWcagContrast,
  executeRegex,
  formatHsl,
  formatRgb,
  generateQrSvg,
  getContrastRatio,
  getRelativeLuminance,
  hexToHsl,
  hexToRgba,
  hslToHex,
  hslToRgb,
  normalizeRegexFlags,
  parseHexColor,
  parseHslInput,
  parseRgbInput,
  rgbToHex,
  rgbToHsl,
  validateQrInput,
  validateQrOptions,
} from './dev';

describe('QR Code helpers', () => {
  it('validates empty and whitespace-only text as invalid', () => {
    expect(validateQrInput('')).toMatchObject({ valid: false });
    expect(validateQrInput('   \n\t  ')).toMatchObject({ valid: false });
  });

  it('normalizes 3-digit hex colors to lowercase 6-digit #rrggbb', () => {
    const result = validateQrOptions('Local Toolkit', {
      darkColor: 'abc',
      lightColor: '#FFF',
      width: 256,
      margin: 2,
      errorCorrectionLevel: 'Q',
    });

    expect(result.valid).toBe(true);
    expect(result.error).toBeNull();
    expect(result.normalized).toEqual({
      errorCorrectionLevel: 'Q',
      width: 256,
      margin: 2,
      darkColor: '#aabbcc',
      lightColor: '#ffffff',
    });
  });

  it('rejects out-of-range width, margin, invalid hex, and invalid ECL', () => {
    expect(validateQrOptions('ok', { width: QR_BOUNDS.minWidth - 1 }).valid).toBe(false);
    expect(validateQrOptions('ok', { width: QR_BOUNDS.maxWidth + 1 }).valid).toBe(false);
    expect(validateQrOptions('ok', { width: Number.NaN }).valid).toBe(false);
    expect(validateQrOptions('ok', { margin: -1 }).valid).toBe(false);
    expect(validateQrOptions('ok', { margin: QR_BOUNDS.maxMargin + 1 }).valid).toBe(false);
    expect(validateQrOptions('ok', { darkColor: '#zzzzzz' }).valid).toBe(false);
    expect(validateQrOptions('ok', { lightColor: '#12345' }).valid).toBe(false);
    expect(
      validateQrOptions('ok', {
        errorCorrectionLevel: 'X' as unknown as typeof DEFAULT_QR_OPTIONS.errorCorrectionLevel,
      }).valid,
    ).toBe(false);
  });

  it('generates valid SVG markup offline in Node across ECL levels and margin 0', async () => {
    const svg = await generateQrSvg('Local Toolkit Offline UTF-8 áéíóú', {
      errorCorrectionLevel: 'H',
      width: 320,
      margin: 0,
      darkColor: '#1e293b',
      lightColor: '#f8fafc',
    });

    expect(svg).toContain('<svg');
    expect(svg).toContain('</svg>');
    expect(svg).toContain('width="320"');
    expect(svg).toContain('height="320"');
    expect(svg).toContain('#1e293b');
    expect(svg).toContain('#f8fafc');
  });

  it('rejects empty text and oversized payloads with pt-BR messages', async () => {
    await expect(generateQrSvg('')).rejects.toThrow(/Digite um texto/);
    const huge = 'A'.repeat(5000);
    await expect(generateQrSvg(huge, { errorCorrectionLevel: 'H' })).rejects.toThrow(
      /capacidade máxima/i,
    );
  });
});

describe('Color conversions & parsers', () => {
  it('clampByte clamps and rounds finite numbers and falls back to 0 on NaN', () => {
    expect(clampByte(-10)).toBe(0);
    expect(clampByte(300)).toBe(255);
    expect(clampByte(127.6)).toBe(128);
    expect(clampByte(Number.NaN)).toBe(0);
  });

  it('parses 3-digit and 6-digit hex colors with or without #', () => {
    expect(parseHexColor('#fff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(parseHexColor('abc')).toEqual({ r: 170, g: 187, b: 204 });
    expect(parseHexColor('  #6366F1  ')).toEqual({ r: 99, g: 102, b: 241 });
    expect(parseHexColor('000000')).toEqual({ r: 0, g: 0, b: 0 });
    expect(parseHexColor('')).toBeNull();
    expect(parseHexColor('#12')).toBeNull();
    expect(parseHexColor('#12345')).toBeNull();
    expect(parseHexColor('#gggggg')).toBeNull();
    expect(parseHexColor('#12345678')).toBeNull();
  });

  it('formats rgbToHex as lowercase #rrggbb with clamping', () => {
    expect(rgbToHex({ r: 99, g: 102, b: 241 })).toBe('#6366f1');
    expect(rgbToHex({ r: -5, g: 300, b: 15 })).toBe('#00ff0f');
  });

  it('round-trips canonical colors between RGB, HEX, and HSL accurately', () => {
    const canonical = [
      '#000000',
      '#ffffff',
      '#ff0000',
      '#00ff00',
      '#0000ff',
      '#ffff00',
      '#00ffff',
      '#ff00ff',
      '#808080',
    ];

    for (const hex of canonical) {
      const hsl = hexToHsl(hex);
      expect(hsl).not.toBeNull();
      expect(hslToHex(hsl!)).toBe(hex);
    }

    expect(rgbToHsl({ r: 255, g: 0, b: 0 })).toEqual({ h: 0, s: 100, l: 50 });
    expect(hslToRgb({ h: -60, s: 100, l: 50 })).toEqual({ r: 255, g: 0, b: 255 });
    expect(hslToRgb({ h: 360, s: 100, l: 50 })).toEqual({ r: 255, g: 0, b: 0 });
    expect(hslToRgb({ h: 120, s: 150, l: -20 })).toEqual({ r: 0, g: 0, b: 0 });
  });

  it('parses and formats RGB and HSL strings', () => {
    expect(parseRgbInput('255, 128, 0')).toEqual({ r: 255, g: 128, b: 0 });
    expect(parseRgbInput('rgb(99, 102, 241)')).toEqual({ r: 99, g: 102, b: 241 });
    expect(parseRgbInput('256, 0, 0')).toBeNull();
    expect(parseRgbInput('-1, 0, 0')).toBeNull();
    expect(parseRgbInput('rgb(10, 20)')).toBeNull();

    expect(parseHslInput('210, 50%, 40%')).toEqual({ h: 210, s: 50, l: 40 });
    expect(parseHslInput('hsl(360, 100%, 50%)')).toEqual({ h: 0, s: 100, l: 50 });
    expect(parseHslInput('hsl(120, 101%, 50%)')).toBeNull();
    expect(parseHslInput('hsl(120, 50%, -1%)')).toBeNull();

    expect(formatRgb({ r: 99, g: 102, b: 241 })).toBe('rgb(99, 102, 241)');
    expect(formatHsl({ h: 360, s: 84, l: 67 })).toBe('hsl(0, 84%, 67%)');
  });

  it('rejects unbalanced parentheses and normalizes -0 in parseRgbInput and parseHslInput', () => {
    expect(parseRgbInput('rgb(10, 20, 30')).toBeNull();
    expect(parseRgbInput('10, 20, 30)')).toBeNull();
    expect(parseRgbInput('(10, 20, 30)')).toBeNull();

    expect(parseHslInput('hsl(120, 50%, 50%')).toBeNull();
    expect(parseHslInput('120, 50%, 50%)')).toBeNull();
    expect(parseHslInput('(120, 50%, 50%)')).toBeNull();

    const negZeroRgb = parseRgbInput('-0, -0, -0');
    expect(negZeroRgb).toEqual({ r: 0, g: 0, b: 0 });
    expect(Object.is(negZeroRgb?.r, -0)).toBe(false);
    expect(Object.is(negZeroRgb?.g, -0)).toBe(false);
    expect(Object.is(negZeroRgb?.b, -0)).toBe(false);

    const negZeroHsl = parseHslInput('-0, -0%, -0%');
    expect(negZeroHsl).toEqual({ h: 0, s: 0, l: 0 });
    expect(Object.is(negZeroHsl?.h, -0)).toBe(false);
    expect(Object.is(negZeroHsl?.s, -0)).toBe(false);
    expect(Object.is(negZeroHsl?.l, -0)).toBe(false);

    const negZeroHslPartial = parseHslInput('hsl(120, -0%, -0%)');
    expect(negZeroHslPartial).toEqual({ h: 120, s: 0, l: 0 });
    expect(Object.is(negZeroHslPartial?.s, -0)).toBe(false);
    expect(Object.is(negZeroHslPartial?.l, -0)).toBe(false);
  });
});

describe('WCAG 2.1 Luminance & Contrast', () => {
  it('computes relative luminance using WCAG 2.1 threshold 0.04045', () => {
    expect(getRelativeLuminance({ r: 0, g: 0, b: 0 })).toBe(0);
    expect(getRelativeLuminance({ r: 255, g: 255, b: 255 })).toBe(1);

    // 10 / 255 = 0.0392156... <= 0.04045 -> linear branch
    const linearExpected = 10 / 255 / 12.92;
    expect(getRelativeLuminance({ r: 10, g: 10, b: 10 })).toBeCloseTo(linearExpected, 10);

    // 11 / 255 = 0.043137... > 0.04045 -> gamma branch
    const gammaExpected = Math.pow((11 / 255 + 0.055) / 1.055, 2.4);
    expect(getRelativeLuminance({ r: 11, g: 11, b: 11 })).toBeCloseTo(gammaExpected, 10);
  });

  it('evaluates contrast ratio symmetrically and classifies AA/AAA thresholds', () => {
    const black = { r: 0, g: 0, b: 0 };
    const white = { r: 255, g: 255, b: 255 };

    expect(getContrastRatio(black, white)).toBeCloseTo(21, 5);
    expect(getContrastRatio(black, white)).toBe(getContrastRatio(white, black));

    const maxContrast = evaluateWcagContrast(black, white);
    expect(maxContrast.ratioFormatted).toBe('21.00:1');
    expect(maxContrast.aaNormal).toBe(true);
    expect(maxContrast.aaLarge).toBe(true);
    expect(maxContrast.aaaNormal).toBe(true);
    expect(maxContrast.aaaLarge).toBe(true);

    const sameColor = evaluateWcagContrast({ r: 99, g: 102, b: 241 }, { r: 99, g: 102, b: 241 });
    expect(sameColor.ratio).toBe(1);
    expect(sameColor.aaNormal).toBe(false);
    expect(sameColor.aaLarge).toBe(false);
    expect(sameColor.aaaNormal).toBe(false);
    expect(sameColor.aaaLarge).toBe(false);

    // #767676 on #ffffff is ~4.54:1 (passes AA Normal & AAA Large, fails AAA Normal)
    const aaBoundary = evaluateWcagContrast(parseHexColor('#767676')!, white);
    expect(aaBoundary.ratio).toBeGreaterThanOrEqual(4.5);
    expect(aaBoundary.ratio).toBeLessThan(7.0);
    expect(aaBoundary.aaNormal).toBe(true);
    expect(aaBoundary.aaaNormal).toBe(false);
    expect(aaBoundary.aaaLarge).toBe(true);

    // #949494 on #ffffff is ~3.03:1 (passes AA Large only)
    const aaLargeBoundary = evaluateWcagContrast(parseHexColor('#949494')!, white);
    expect(aaLargeBoundary.ratio).toBeGreaterThanOrEqual(3.0);
    expect(aaLargeBoundary.ratio).toBeLessThan(4.5);
    expect(aaLargeBoundary.aaLarge).toBe(true);
    expect(aaLargeBoundary.aaNormal).toBe(false);
  });
});

describe('CSS Gradient & Box-Shadow builders', () => {
  it('builds linear and radial gradients without mutating input stops', () => {
    const stops = [
      { color: '#ec4899', position: 120 },
      { color: '#6366f1', position: -10 },
    ];
    const snapshot = stops.map((s) => ({ ...s }));

    const linear = buildGradientCss({
      type: 'linear',
      angle: -45,
      stops,
    });

    expect(linear).toBe('linear-gradient(315deg, #6366f1 0%, #ec4899 100%)');
    expect(stops).toEqual(snapshot);

    const radial = buildGradientCss({
      type: 'radial',
      angle: 90,
      radialShape: 'ellipse',
      radialPosition: 'top left',
      stops: [
        { color: '#fff', position: 10 },
        { color: '#000', position: 90 },
      ],
    });
    expect(radial).toBe('radial-gradient(ellipse at top left, #ffffff 10%, #000000 90%)');
  });

  it('handles 0-stop and 1-stop gradient fallbacks', () => {
    expect(buildGradientCss({ type: 'linear', angle: 90, stops: [] })).toBe(
      'linear-gradient(90deg, #6366f1 0%, #ec4899 100%)',
    );
    expect(
      buildGradientCss({
        type: 'linear',
        angle: 180,
        stops: [{ color: '#10b981', position: 50 }],
      }),
    ).toBe('linear-gradient(180deg, #10b981 0%, #10b981 100%)');
  });

  it('converts hex + opacity to rgba and builds multi-layer box-shadow CSS', () => {
    expect(hexToRgba('#6366f1', 0.256)).toBe('rgba(99, 102, 241, 0.26)');
    expect(hexToRgba('#fff', 5)).toBe('rgba(255, 255, 255, 1)');
    expect(hexToRgba('invalid', -1)).toBe('rgba(0, 0, 0, 0)');

    expect(buildBoxShadowCss([])).toBe('none');

    const shadow = buildBoxShadowCss([
      {
        offsetX: 0,
        offsetY: 10,
        blur: -5,
        spread: -3,
        color: '#0f172a',
        opacity: 0.2,
        inset: false,
      },
      {
        offsetX: 2,
        offsetY: 4,
        blur: 8,
        spread: 0,
        color: '#6366f1',
        opacity: 0.35,
        inset: true,
      },
    ]);

    expect(shadow).toBe(
      '0px 10px 0px -3px rgba(15, 23, 42, 0.2), inset 2px 4px 8px 0px rgba(99, 102, 241, 0.35)',
    );
  });
});

describe('RegExp helpers & zero-length match safety', () => {
  it('normalizes flags in canonical order and compiles valid patterns', () => {
    expect(normalizeRegexFlags('ugigx')).toBe('giu');
    const ok = compileRegex('\\d+', 'gi');
    expect(ok.regex).toBeInstanceOf(RegExp);
    expect(ok.error).toBeNull();

    const bad = compileRegex('([unclosed', 'g');
    expect(bad.regex).toBeNull();
    expect(bad.error).toBeTruthy();
  });

  it('handles empty pattern and invalid syntax cleanly', () => {
    const empty = executeRegex('', 'g', 'abc');
    expect(empty.valid).toBe(true);
    expect(empty.matches).toEqual([]);
    expect(empty.segments).toEqual([{ text: 'abc', isMatch: false }]);

    const invalid = evaluateRegex('(', 'g', 'abc');
    expect(invalid.valid).toBe(false);
    expect(invalid.error).toBeTruthy();
    expect(invalid.matches).toEqual([]);
    expect(invalid.segments.map((s) => s.text).join('')).toBe('abc');
  });

  it('supports non-global single match, numbered captures, and named groups', () => {
    const single = executeRegex('(\\w+)-(?<num>\\d+)', '', 'foo-12 bar-34');
    expect(single.valid).toBe(true);
    expect(single.matches).toHaveLength(1);
    expect(single.matches[0]).toEqual({
      index: 0,
      end: 6,
      match: 'foo-12',
      captures: ['foo', '12'],
      groups: { num: '12' },
    });
    expect(single.segments.map((s) => s.text).join('')).toBe('foo-12 bar-34');
  });

  it('guards against infinite loops on zero-length matches and astral Unicode characters', () => {
    const star = executeRegex('a*', 'g', 'aba');
    expect(star.valid).toBe(true);
    expect(star.matches.map((m) => [m.index, m.match])).toEqual([
      [0, 'a'],
      [1, ''],
      [2, 'a'],
      [3, ''],
    ]);
    expect(star.segments.map((s) => s.text).join('')).toBe('aba');

    const anchors = executeRegex('^', 'gm', 'a\nb');
    expect(anchors.matches.map((m) => m.index)).toEqual([0, 2]);
    expect(anchors.segments.map((s) => s.text).join('')).toBe('a\nb');

    const emptyGroup = executeRegex('(?:)', 'g', 'abc');
    expect(emptyGroup.matches).toHaveLength(4);
    expect(emptyGroup.segments.map((s) => s.text).join('')).toBe('abc');

    const astral = executeRegex('(?:)', 'gu', '😀a');
    expect(astral.valid).toBe(true);
    expect(astral.matches.map((m) => m.index)).toEqual([0, 2, 3]);
    expect(astral.segments.map((s) => s.text).join('')).toBe('😀a');
  });

  it('enforces maxMatches cap and sets truncated flag', () => {
    const res = executeRegex('a', 'g', 'a'.repeat(250), 100);
    expect(res.valid).toBe(true);
    expect(res.matches).toHaveLength(100);
    expect(res.truncated).toBe(true);
    expect(res.maxMatches).toBe(100);
    expect(res.segments.map((s) => s.text).join('')).toBe('a'.repeat(250));
    expect(MAX_REGEX_MATCHES).toBe(1000);
  });

  it('builds lossless highlight segments and includes working pt-BR presets', () => {
    const segments = buildHighlightSegments('hello world', [
      { index: 6, end: 11, match: 'world', captures: [], groups: {} },
    ]);
    expect(segments).toEqual([
      { text: 'hello ', isMatch: false },
      { text: 'world', isMatch: true, matchIndex: 0 },
    ]);

    expect(REGEX_PRESETS.length).toBeGreaterThanOrEqual(5);
    for (const preset of REGEX_PRESETS) {
      const res = executeRegex(preset.pattern, preset.flags, preset.sampleText);
      expect(res.valid).toBe(true);
      expect(res.matches.length).toBeGreaterThan(0);
    }
  });
});
