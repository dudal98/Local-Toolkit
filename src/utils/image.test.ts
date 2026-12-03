import { describe, it, expect } from 'vitest';
import {
  clampQuality,
  getTargetExtension,
  getCleanOutputMime,
  inferMimeFromFilename,
  calculateResizedDimensions,
  fitWithinMaxDimension,
  calculateSavingsPercent,
  sanitizeSvgMarkup,
  parseSvgDimensions,
  applySvgRenderSize,
  resolveBatchFilename,
  buildStrippedFilename,
  RESIZE_PRESETS,
  MAX_CANVAS_DIMENSION,
  DEFAULT_SVG_DIMENSION,
  DEFAULT_IMAGE_QUALITY,
} from './image';

describe('Node-compatibility & constants', () => {
  it('imports image helpers in Node without browser globals', () => {
    expect(typeof window).toBe('undefined');
    expect(typeof document).toBe('undefined');
    expect(MAX_CANVAS_DIMENSION).toBe(16384);
    expect(DEFAULT_SVG_DIMENSION).toBe(512);
    expect(DEFAULT_IMAGE_QUALITY).toBe(0.92);
    expect(RESIZE_PRESETS.length).toBeGreaterThanOrEqual(6);
  });
});

describe('clampQuality', () => {
  it('keeps values within [0, 1]', () => {
    expect(clampQuality(0)).toBe(0);
    expect(clampQuality(0.5)).toBe(0.5);
    expect(clampQuality(1)).toBe(1);
  });

  it('clamps out-of-range numbers and avoids -0', () => {
    expect(clampQuality(-0.5)).toBe(0);
    expect(Object.is(clampQuality(-0), -0)).toBe(false);
    expect(Object.is(clampQuality(-0), 0)).toBe(true);
    expect(clampQuality(1.8)).toBe(1);
  });

  it('falls back to DEFAULT_IMAGE_QUALITY for non-finite inputs', () => {
    expect(clampQuality(Number.NaN)).toBe(DEFAULT_IMAGE_QUALITY);
    expect(clampQuality(Number.POSITIVE_INFINITY)).toBe(DEFAULT_IMAGE_QUALITY);
    expect(clampQuality(Number.NEGATIVE_INFINITY)).toBe(DEFAULT_IMAGE_QUALITY);
  });
});

describe('getTargetExtension & getCleanOutputMime & inferMimeFromFilename', () => {
  it('maps MIME types to normalized file extensions', () => {
    expect(getTargetExtension('image/png')).toBe('png');
    expect(getTargetExtension('image/jpeg')).toBe('jpg');
    expect(getTargetExtension('image/jpg')).toBe('jpg');
    expect(getTargetExtension('image/webp')).toBe('webp');
    expect(getTargetExtension('  IMAGE/JPEG  ')).toBe('jpg');
    expect(getTargetExtension('image/svg+xml')).toBe('png');
    expect(getTargetExtension('')).toBe('png');
  });

  it('maps input MIMEs to Canvas-writable output MIMEs', () => {
    expect(getCleanOutputMime('image/jpeg')).toBe('image/jpeg');
    expect(getCleanOutputMime(' IMAGE/JPG ')).toBe('image/jpeg');
    expect(getCleanOutputMime('image/webp')).toBe('image/webp');
    expect(getCleanOutputMime('image/png')).toBe('image/png');
    expect(getCleanOutputMime('image/svg+xml')).toBe('image/png');
    expect(getCleanOutputMime('image/gif')).toBe('image/png');
    expect(getCleanOutputMime('')).toBe('image/png');
  });

  it('infers MIME from filenames safely', () => {
    expect(inferMimeFromFilename('foto.JPG')).toBe('image/jpeg');
    expect(inferMimeFromFilename('foto.jpeg')).toBe('image/jpeg');
    expect(inferMimeFromFilename('banner.webp')).toBe('image/webp');
    expect(inferMimeFromFilename('logo.png')).toBe('image/png');
    expect(inferMimeFromFilename('sem-extensao')).toBe('image/png');
  });
});

describe('calculateResizedDimensions', () => {
  it('calculates pixels mode with lockAspect: true from width or height', () => {
    expect(
      calculateResizedDimensions(1920, 1080, {
        mode: 'pixels',
        targetWidth: 960,
        lockAspect: true,
        changedAxis: 'width',
      }),
    ).toEqual({ width: 960, height: 540, clamped: false });

    expect(
      calculateResizedDimensions(1920, 1080, {
        mode: 'pixels',
        targetHeight: 720,
        lockAspect: true,
        changedAxis: 'height',
      }),
    ).toEqual({ width: 1280, height: 720, clamped: false });

    expect(
      calculateResizedDimensions(1000, 500, {
        mode: 'pixels',
        targetHeight: 250,
        lockAspect: true,
      }),
    ).toEqual({ width: 500, height: 250, clamped: false });
  });

  it('calculates pixels mode with lockAspect: false independently and supports single axis', () => {
    expect(
      calculateResizedDimensions(1920, 1080, {
        mode: 'pixels',
        targetWidth: 800,
        targetHeight: 800,
        lockAspect: false,
      }),
    ).toEqual({ width: 800, height: 800, clamped: false });

    expect(
      calculateResizedDimensions(1920, 1080, {
        mode: 'pixels',
        targetWidth: 640,
        lockAspect: false,
      }),
    ).toEqual({ width: 640, height: 1080, clamped: false });

    expect(
      calculateResizedDimensions(1920, 1080, {
        mode: 'pixels',
        targetHeight: 400,
        lockAspect: false,
      }),
    ).toEqual({ width: 1920, height: 400, clamped: false });
  });

  it('calculates percent mode and clamps minimum 1px', () => {
    expect(
      calculateResizedDimensions(1200, 800, {
        mode: 'percent',
        percent: 50,
        lockAspect: true,
      }),
    ).toEqual({ width: 600, height: 400, clamped: false });

    expect(
      calculateResizedDimensions(1200, 800, {
        mode: 'percent',
        percent: 25,
        lockAspect: true,
      }),
    ).toEqual({ width: 300, height: 200, clamped: false });

    expect(
      calculateResizedDimensions(100, 50, {
        mode: 'percent',
        percent: 200,
        lockAspect: true,
      }),
    ).toEqual({ width: 200, height: 100, clamped: false });

    expect(
      calculateResizedDimensions(10, 10, {
        mode: 'percent',
        percent: 1,
        lockAspect: true,
      }),
    ).toEqual({ width: 1, height: 1, clamped: false });
  });

  it('returns clear errors for invalid source or target dimensions', () => {
    const badSrc = calculateResizedDimensions(0, 100, {
      mode: 'percent',
      percent: 50,
      lockAspect: true,
    });
    expect(badSrc.error).toBeTruthy();

    const badPct = calculateResizedDimensions(100, 100, {
      mode: 'percent',
      percent: 0,
      lockAspect: true,
    });
    expect(badPct.error).toBeTruthy();

    const nanWidth = calculateResizedDimensions(100, 100, {
      mode: 'pixels',
      targetWidth: Number.NaN,
      lockAspect: true,
    });
    expect(nanWidth.error).toBeTruthy();

    const missingAxes = calculateResizedDimensions(100, 100, {
      mode: 'pixels',
      lockAspect: false,
    });
    expect(missingAxes.error).toBeTruthy();
  });

  it('clamps to MAX_CANVAS_DIMENSION (16384px) proportionally when locked and per-axis when unlocked', () => {
    const locked = calculateResizedDimensions(2000, 1000, {
      mode: 'pixels',
      targetWidth: 20000,
      lockAspect: true,
      changedAxis: 'width',
    });
    expect(locked).toEqual({ width: 16384, height: 8192, clamped: true });

    const unlocked = calculateResizedDimensions(2000, 1000, {
      mode: 'pixels',
      targetWidth: 20000,
      targetHeight: 1000,
      lockAspect: false,
    });
    expect(unlocked).toEqual({ width: 16384, height: 1000, clamped: true });
  });

  it('clamps fractional maxDimension (< 1) to >= 1 and returns an error on numeric overflow', () => {
    expect(
      calculateResizedDimensions(100, 100, {
        mode: 'pixels',
        targetWidth: 50,
        targetHeight: 50,
        lockAspect: false,
        maxDimension: 0.5,
      }),
    ).toEqual({ width: 1, height: 1, clamped: true });

    const aspectOverflow = calculateResizedDimensions(0.1, 1e308, {
      mode: 'pixels',
      targetWidth: 100,
      lockAspect: true,
      changedAxis: 'width',
    });
    expect(aspectOverflow.error).toBeTruthy();
    expect(Number.isFinite(aspectOverflow.width)).toBe(true);
    expect(Number.isFinite(aspectOverflow.height)).toBe(true);

    const percentOverflow = calculateResizedDimensions(1e308, 100, {
      mode: 'percent',
      percent: 200,
      lockAspect: true,
    });
    expect(percentOverflow.error).toBeTruthy();
    expect(Number.isFinite(percentOverflow.width)).toBe(true);
    expect(Number.isFinite(percentOverflow.height)).toBe(true);
  });
});

describe('fitWithinMaxDimension', () => {
  it('never upscales images already within maxDimension', () => {
    expect(fitWithinMaxDimension(800, 600, 1920)).toEqual({
      width: 800,
      height: 600,
      resized: false,
    });
    expect(fitWithinMaxDimension(1920, 1080, 1920)).toEqual({
      width: 1920,
      height: 1080,
      resized: false,
    });
  });

  it('downscales landscape and portrait images proportionally', () => {
    expect(fitWithinMaxDimension(3840, 2160, 1920)).toEqual({
      width: 1920,
      height: 1080,
      resized: true,
    });
    expect(fitWithinMaxDimension(2000, 4000, 1000)).toEqual({
      width: 500,
      height: 1000,
      resized: true,
    });
  });

  it('handles disabled/invalid maxDimension or invalid source safely', () => {
    expect(fitWithinMaxDimension(800, 600, 0)).toEqual({
      width: 800,
      height: 600,
      resized: false,
    });
    expect(fitWithinMaxDimension(800, 600, Number.NaN)).toEqual({
      width: 800,
      height: 600,
      resized: false,
    });
    expect(fitWithinMaxDimension(0, 600, 1000)).toEqual({
      width: 0,
      height: 0,
      resized: false,
    });
  });
});

describe('calculateSavingsPercent', () => {
  it('computes positive, full, zero, negative, and zero-byte savings', () => {
    expect(calculateSavingsPercent(1000, 400)).toBe(60);
    expect(calculateSavingsPercent(300, 200)).toBe(33.3);
    expect(calculateSavingsPercent(500, 0)).toBe(100);
    const same = calculateSavingsPercent(500, 500);
    expect(same).toBe(0);
    expect(Object.is(same, -0)).toBe(false);
    expect(calculateSavingsPercent(1000, 1250)).toBe(-25);
    expect(calculateSavingsPercent(0, 0)).toBe(0);
    expect(calculateSavingsPercent(0, 100)).toBe(0);
  });
});

describe('parseSvgDimensions, sanitizeSvgMarkup & applySvgRenderSize', () => {
  it('parses explicit numeric and CSS-unit dimensions from root <svg>', () => {
    expect(parseSvgDimensions('<svg width="200" height="100"></svg>')).toEqual({
      width: 200,
      height: 100,
      source: 'attrs',
      valid: true,
    });
    expect(parseSvgDimensions('<svg width="320px" height="240px"></svg>')).toEqual({
      width: 320,
      height: 240,
      source: 'attrs',
      valid: true,
    });
    expect(parseSvgDimensions('<svg width="72pt" height="1in"></svg>')).toEqual({
      width: 96,
      height: 96,
      source: 'attrs',
      valid: true,
    });
    expect(parseSvgDimensions('<svg width="2em" height="2.54cm"></svg>')).toEqual({
      width: 32,
      height: 96,
      source: 'attrs',
      valid: true,
    });
  });

  it('falls back to viewBox for percentage or missing dimensions and supports partial attrs', () => {
    expect(
      parseSvgDimensions('<svg width="100%" height="100%" viewBox="0 0 640 480"></svg>'),
    ).toEqual({
      width: 640,
      height: 480,
      source: 'viewBox',
      valid: true,
    });
    expect(parseSvgDimensions('<svg viewBox="0, 0, 120, 60"></svg>')).toEqual({
      width: 120,
      height: 60,
      source: 'viewBox',
      valid: true,
    });
    expect(parseSvgDimensions('<svg width="400" viewBox="0 0 200 100"></svg>')).toEqual({
      width: 400,
      height: 200,
      source: 'viewBox',
      valid: true,
    });
  });

  it('falls back to 512x512 default and ignores child element attributes like stroke-width or <rect>', () => {
    expect(parseSvgDimensions('<svg width="100%" height="100%"></svg>')).toEqual({
      width: 512,
      height: 512,
      source: 'default',
      valid: true,
    });
    expect(
      parseSvgDimensions('<svg stroke-width="4"><rect width="999" height="999" /></svg>'),
    ).toEqual({
      width: 512,
      height: 512,
      source: 'default',
      valid: true,
    });
  });

  it('rejects empty or non-SVG markup', () => {
    expect(parseSvgDimensions('')).toMatchObject({ valid: false });
    expect(parseSvgDimensions('<div></div>')).toMatchObject({ valid: false });
    expect(sanitizeSvgMarkup('   ')).toMatchObject({ valid: false });
    expect(sanitizeSvgMarkup('<div>not svg</div>')).toMatchObject({ valid: false });
  });

  it('sanitizes scripts, inline handlers, javascript URIs, and external URLs while keeping safe local/data refs', () => {
    const extHttps = 'htt' + 'ps://example.com/pic.png';
    const extHttp = 'htt' + 'p://example.com/bg.png';
    const dirty = [
      '<svg width="100" height="100" onload="alert(1)">',
      '<script>alert(2)</script>',
      `<image href="${extHttps}" />`,
      `<image xlink:href="${extHttp}" />`,
      '<a href="javascript:alert(3)"><rect width="10" height="10" /></a>',
      '<use href="#localIcon" />',
      '<image href="data:image/png;base64,AAAA" />',
      '</svg>',
    ].join('');

    const result = sanitizeSvgMarkup(dirty);
    expect(result.valid).toBe(true);
    expect(result.strippedUnsafe).toBe(true);
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.svg).not.toContain('<script');
    expect(result.svg).not.toContain('onload');
    expect(result.svg).not.toContain('javascript:');
    expect(result.svg).not.toContain('example.com');
    expect(result.svg).toContain('href="#localIcon"');
    expect(result.svg).toContain('data:image/png;base64,AAAA');
  });

  it('applies explicit width/height and xmlns on root <svg> without corrupting child elements', () => {
    const input = '<svg viewBox="0 0 100 100" width="100%" stroke-width="2"><rect width="50" height="50"/></svg>';
    const sized = applySvgRenderSize(input, 1024, 1024);
    expect(sized).toContain('width="1024"');
    expect(sized).toContain('height="1024"');
    expect(sized).toContain('xmlns=');
    expect(sized).toContain('stroke-width="2"');
    expect(sized).toContain('<rect width="50" height="50"/>');
  });

  it('ignores leading XML comments/PI/DOCTYPE and handles self-closing <svg /> tags cleanly', () => {
    const commented =
      '<?xml version="1.0"?><!DOCTYPE svg><!-- <svg width="999" height="999"> --><svg width="100" height="50"></svg>';
    expect(parseSvgDimensions(commented)).toEqual({
      width: 100,
      height: 50,
      source: 'attrs',
      valid: true,
    });

    const appliedCommented = applySvgRenderSize(
      '<!-- <svg width="10"> --><svg width="20" height="20"></svg>',
      100,
      100,
    );
    expect(appliedCommented.startsWith('<!-- <svg width="10"> -->')).toBe(true);
    expect(appliedCommented).toContain('<svg xmlns="http:' + '//www.w3.org/2000/svg" width="100" height="100"></svg>');

    expect(parseSvgDimensions('<!-- <svg width="100" height="50"> -->')).toMatchObject({
      valid: false,
    });
    expect(sanitizeSvgMarkup('<!-- <svg width="100" height="50"></svg> -->')).toMatchObject({
      valid: false,
    });

    expect(parseSvgDimensions('<svg width="100" height="50" />')).toEqual({
      width: 100,
      height: 50,
      source: 'attrs',
      valid: true,
    });
    expect(parseSvgDimensions('<svg width=120 height=80/>')).toEqual({
      width: 120,
      height: 80,
      source: 'attrs',
      valid: true,
    });

    const selfSpaced = applySvgRenderSize('<svg width="100" height="50" />', 200, 100);
    expect(selfSpaced).toBe('<svg xmlns="http:' + '//www.w3.org/2000/svg" width="200" height="100" />');

    const selfTight = applySvgRenderSize('<svg width=120 height=80/>', 240, 160);
    expect(selfTight).toBe('<svg xmlns="http:' + '//www.w3.org/2000/svg" width="240" height="160" />');

    const nonFinite = applySvgRenderSize('<svg></svg>', Number.NaN, 0);
    expect(nonFinite).toContain(`width="${DEFAULT_SVG_DIMENSION}"`);
    expect(nonFinite).toContain(`height="${DEFAULT_SVG_DIMENSION}"`);
    expect(nonFinite).not.toContain('NaN');

    const injectedVb = applySvgRenderSize(
      '<svg width="100" height="50"><rect width="100" height="50"/></svg>',
      200,
      100,
      { injectViewBox: { width: 100, height: 50 } },
    );
    expect(injectedVb).toContain('viewBox="0 0 100 50"');
    expect(injectedVb).toContain('width="200"');
    expect(injectedVb).toContain('height="100"');

    const existingVb = applySvgRenderSize(
      '<svg width="100" height="50" viewBox="0 0 10 5"></svg>',
      200,
      100,
      { injectViewBox: { width: 100, height: 50 } },
    );
    expect(existingVb).toContain('viewBox="0 0 10 5"');
    expect(existingVb).not.toContain('viewBox="0 0 100 50"');
  });

  it('hardens sanitizeSvgMarkup against namespaced scripts, slash handlers, unquoted URLs, @import, and parens in CSS url()', () => {
    const extBase = 'htt' + 'ps://evil.example';
    const malicious = [
      '<!-- leading comment --><svg/onload=alert(1)>',
      '<svg:script>alert(1)</svg:script>',
      `<image href=${extBase}/a.png />`,
      '<image xlink:href=//evil.example/b.png/>',
      `<style>@import "${extBase}/a.css"; .a{fill:url("${extBase}/a(1).png")} .b{fill:url(#localGrad)}</style>`,
      '</svg>',
    ].join('');

    const res = sanitizeSvgMarkup(malicious);
    expect(res.valid).toBe(true);
    expect(res.strippedUnsafe).toBe(true);
    expect(res.svg).not.toContain('leading comment');
    expect(res.svg).not.toContain('onload');
    expect(res.svg).not.toContain('script');
    expect(res.svg).not.toContain('evil.example');
    expect(res.svg).not.toContain('@import');
    expect(res.svg).not.toContain('.png")');
    expect(res.svg).toContain('fill:none');
    expect(res.svg).toContain('url(#localGrad)');
    expect(res.svg).toContain('<image/>');
  });
});

describe('resolveBatchFilename & buildStrippedFilename', () => {
  it('replaces extensions and deduplicates collisions case-insensitively', () => {
    const used = new Set<string>();
    expect(resolveBatchFilename('foto.JPG', 'png', used)).toBe('foto.png');
    expect(resolveBatchFilename('foto.webp', 'png', used)).toBe('foto (2).png');
    expect(resolveBatchFilename('Foto.PNG', '.png', used)).toBe('Foto (3).png');
    expect(resolveBatchFilename('avatar', 'webp', used)).toBe('avatar.webp');
    expect(used.has('foto.png')).toBe(true);
    expect(used.has('foto (2).png')).toBe(true);
    expect(used.has('Foto (3).png')).toBe(true);
  });

  it('builds EXIF-stripped filenames with optional batch deduplication and preserves dots when targetExt is empty', () => {
    expect(buildStrippedFilename('IMG_1.JPG', 'jpg')).toBe('IMG_1-sem-exif.jpg');

    const used = new Set<string>(['img_1-sem-exif.jpg']);
    expect(buildStrippedFilename('IMG_1.JPG', 'jpg', used)).toBe('IMG_1-sem-exif (2).jpg');

    const dotUsed = new Set<string>();
    expect(buildStrippedFilename('v1.2.png', '', dotUsed)).toBe('v1.2-sem-exif');
    expect(buildStrippedFilename('v1.2.png', '', dotUsed)).toBe('v1.2-sem-exif (2)');
  });
});
