import { describe, expect, it } from 'vitest';
import {
  buildPhotoFilter,
  clampRect,
  computeAspectCrop,
  computeGridTiles,
  computeScreenshotLayout,
  DEFAULT_PHOTO_ADJUSTMENTS,
  encodeIco,
  extractPalette,
  fillRegion,
  fitFontSize,
  getInitials,
  intersectRect,
  pixelateRegion,
  rectFromPoints,
  rotatedSize,
  wrapTextLines,
  type PixelBuffer,
} from './image-edit';

function solidBuffer(width: number, height: number, rgb: [number, number, number], alpha = 255): PixelBuffer {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set([...rgb, alpha], i * 4);
  return { data, width, height };
}

describe('image-edit: crop geometry', () => {
  it('fits the largest centered 16:9 rect inside 1920x1200', () => {
    expect(computeAspectCrop(1920, 1200, 16, 9)).toEqual({ x: 0, y: 60, width: 1920, height: 1080 });
  });

  it('fits a 1:1 rect inside a portrait image', () => {
    expect(computeAspectCrop(600, 1000, 1, 1)).toEqual({ x: 0, y: 200, width: 600, height: 600 });
  });

  it('returns the full image for free ratio and empty rect for invalid input', () => {
    expect(computeAspectCrop(300, 200, 0, 0)).toEqual({ x: 0, y: 0, width: 300, height: 200 });
    expect(computeAspectCrop(0, 200, 1, 1).width).toBe(0);
  });

  it('clamps rects into bounds with at least 1px', () => {
    expect(clampRect({ x: -20, y: 90, width: 500, height: 0 }, 100, 100)).toEqual({
      x: 0,
      y: 90,
      width: 100,
      height: 1,
    });
    expect(rectFromPoints(50, 40, 10, 5)).toEqual({ x: 10, y: 5, width: 40, height: 35 });
  });
});

describe('image-edit: grid tiles', () => {
  it('splits 3x3 and lets last row/col absorb remainders', () => {
    const tiles = computeGridTiles(1000, 901, 3, 3);
    expect(tiles).toHaveLength(9);
    expect(tiles[0]).toMatchObject({ x: 0, y: 0, width: 333, height: 300, name: 'tile-1-1.png' });
    expect(tiles[8]).toMatchObject({ x: 666, y: 600, width: 334, height: 301, name: 'tile-3-3.png' });
    const area = tiles.reduce((s, t) => s + t.width * t.height, 0);
    expect(area).toBe(1000 * 901);
  });

  it('rejects grids larger than the image', () => {
    expect(computeGridTiles(2, 2, 3, 3)).toEqual([]);
  });
});

describe('image-edit: ICO encoder', () => {
  it('writes ICONDIR + entries with PNG payload offsets', () => {
    const a = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2]);
    const b = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 3]);
    const ico = encodeIco([
      { width: 16, height: 16, png: a },
      { width: 256, height: 256, png: b },
    ]);
    const view = new DataView(ico.buffer);
    expect(view.getUint16(0, true)).toBe(0);
    expect(view.getUint16(2, true)).toBe(1);
    expect(view.getUint16(4, true)).toBe(2);
    expect(ico[6]).toBe(16);
    expect(ico[6 + 16]).toBe(0); // 256 vira 0
    const firstOffset = view.getUint32(6 + 12, true);
    expect(firstOffset).toBe(6 + 32);
    expect(view.getUint32(6 + 8, true)).toBe(a.length);
    expect(Array.from(ico.slice(firstOffset, firstOffset + a.length))).toEqual(Array.from(a));
    expect(ico.length).toBe(38 + a.length + b.length);
  });

  it('rejects empty or oversized entries', () => {
    expect(() => encodeIco([])).toThrow();
    expect(() => encodeIco([{ width: 512, height: 512, png: new Uint8Array(4) }])).toThrow();
  });
});

describe('image-edit: palette', () => {
  it('ranks dominant colors by share and ignores transparent pixels', () => {
    const buf = solidBuffer(10, 10, [255, 0, 0]);
    // 30 pixels verdes, 10 transparentes
    for (let i = 0; i < 30; i++) buf.data.set([16, 185, 129, 255], i * 4);
    for (let i = 90; i < 100; i++) buf.data.set([0, 0, 255, 0], i * 4);
    const palette = extractPalette(buf, 4);
    expect(palette[0].hex).toBe('#ff0000');
    expect(palette[1].hex).toBe('#10b981');
    expect(palette.some((c) => c.hex === '#0000ff')).toBe(false);
    expect(palette.reduce((s, c) => s + c.share, 0)).toBeCloseTo(1, 5);
  });

  it('returns a single color for a solid 1x1 image', () => {
    expect(extractPalette(solidBuffer(1, 1, [1, 2, 3]), 6)).toHaveLength(1);
    expect(extractPalette(solidBuffer(2, 2, [1, 2, 3], 0), 6)).toEqual([]);
  });
});

describe('image-edit: redaction', () => {
  it('pixelates a region to block averages', () => {
    const buf = solidBuffer(4, 2, [0, 0, 0]);
    buf.data.set([200, 100, 50, 255], 0); // pixel (0,0)
    pixelateRegion(buf, { x: 0, y: 0, width: 2, height: 2 }, 2);
    expect(Array.from(buf.data.slice(0, 4))).toEqual([50, 25, 12, 255]);
    expect(Array.from(buf.data.slice(4 * 4 + 4, 4 * 4 + 8))).toEqual([50, 25, 12, 255]);
    // fora da região intacto
    expect(Array.from(buf.data.slice(8, 12))).toEqual([0, 0, 0, 255]);
  });

  it('intersects rects without shifting them', () => {
    expect(intersectRect({ x: 1, y: 1, width: 5, height: 5 }, 3, 3)).toEqual({ x: 1, y: 1, width: 2, height: 2 });
    expect(intersectRect({ x: 5, y: 5, width: 2, height: 2 }, 3, 3).width).toBe(0);
  });

  it('fills a region solid and opaque', () => {
    const buf = solidBuffer(3, 3, [255, 255, 255], 10);
    fillRegion(buf, { x: 1, y: 1, width: 5, height: 5 });
    expect(Array.from(buf.data.slice((1 * 3 + 1) * 4, (1 * 3 + 1) * 4 + 4))).toEqual([0, 0, 0, 255]);
    expect(buf.data[3]).toBe(10);
  });
});

describe('image-edit: photo, text, layout helpers', () => {
  it('builds CSS filters only for changed adjustments', () => {
    expect(buildPhotoFilter(DEFAULT_PHOTO_ADJUSTMENTS)).toBe('none');
    expect(buildPhotoFilter({ ...DEFAULT_PHOTO_ADJUSTMENTS, contrast: 120, sepia: 40 })).toBe(
      'contrast(120%) sepia(40%)',
    );
  });

  it('swaps size on quarter rotations', () => {
    expect(rotatedSize(400, 300, 90)).toEqual({ width: 300, height: 400 });
    expect(rotatedSize(400, 300, -180)).toEqual({ width: 400, height: 300 });
    expect(rotatedSize(400, 300, 270)).toEqual({ width: 300, height: 400 });
  });

  it('wraps words by measured width and keeps explicit line breaks', () => {
    const measure = (s: string) => s.length * 10;
    expect(wrapTextLines('um dois tres quatro', 80, measure)).toEqual(['um dois', 'tres', 'quatro']);
    expect(wrapTextLines('a\nb', 100, measure)).toEqual(['a', 'b']);
  });

  it('finds the largest fitting font size', () => {
    const measureAt = (s: string, size: number) => s.length * size * 0.5;
    const res = fitFontSize('ola mundo', { width: 300, height: 100 }, measureAt, 16, 120);
    expect(res.fontSize).toBeLessThanOrEqual(120);
    expect(res.lines.length * res.fontSize * 1.15).toBeLessThanOrEqual(100);
  });

  it('computes screenshot canvas with padding and window chrome', () => {
    const layout = computeScreenshotLayout(800, 600, { padding: 64, windowChrome: true });
    expect(layout.canvasWidth).toBe(928);
    expect(layout.canvasHeight).toBe(600 + 36 + 128);
    expect(layout.image).toEqual({ x: 64, y: 100, width: 800, height: 600 });
  });

  it('derives initials from names', () => {
    expect(getInitials('  ana maria souza ')).toBe('AS');
    expect(getInitials('élio')).toBe('É');
    expect(getInitials('')).toBe('');
  });
});
