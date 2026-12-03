import { describe, expect, it } from 'vitest';
import { PDFDocument, PDFName } from 'pdf-lib';
import {
  dimensionsToCsv,
  dimensionsToJson,
  displaySize,
  megapixels,
  orientationOf,
  printSizeCm,
  readImageHeader,
  summarizeDimensions,
} from './image-info';
import { batchCropRect, describeOps, effectiveAngle, normalizeAngle, rotatedCanvasSize, uniqueName } from './image-batch';
import {
  TRANSPARENT,
  brushPoints,
  createGrid,
  deserializeGrid,
  ellipsePoints,
  flipGrid,
  floodFill,
  gridToPixels,
  gridToSvg,
  hexToPacked,
  linePoints,
  mirrorPoints,
  paint,
  pixelsToGrid,
  rectPoints,
  resizeGrid,
  rotateGrid90,
  serializeGrid,
  shiftGrid,
  usedColors,
} from './pixel-art';
import { extractPdfImages, rawSamplesToRgba, unfilterPngPredictor } from './pdf-images';

describe('image-info', () => {
  it('lê dimensões e transparência de PNG', () => {
    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x07, 0x80, // 1920
      0x00, 0x00, 0x04, 0x38, // 1080
      8, 6, 0, 0, 0, // 8-bit RGBA
      0, 0, 0, 0,
    ]);
    const info = readImageHeader(png);
    expect(info).toEqual({ format: 'png', width: 1920, height: 1080, bitDepth: 8, hasAlpha: true });
  });

  it('lê dimensões de GIF e BMP', () => {
    const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 64, 0, 32, 0, 0x07, 0, 0]);
    expect(readImageHeader(gif)).toMatchObject({ format: 'gif', width: 64, height: 32, bitDepth: 8 });

    const bmp = new Uint8Array(42);
    bmp[0] = 0x42;
    bmp[1] = 0x4d;
    bmp[14] = 40; // BITMAPINFOHEADER
    bmp[18] = 100;
    bmp[22] = 50;
    bmp[28] = 32;
    expect(readImageHeader(bmp)).toMatchObject({ format: 'bmp', width: 100, height: 50, bitDepth: 32, hasAlpha: true });
  });

  it('aplica orientação EXIF e resume dimensões', () => {
    expect(displaySize({ width: 4000, height: 3000, orientation: 6 })).toEqual({ width: 3000, height: 4000 });
    expect(megapixels(1920, 1080)).toBe('2,1');
    expect(printSizeCm(3000, 1500, 300)).toEqual({ width: 25.4, height: 12.7 });
    expect(orientationOf(100, 100)).toBe('quadrada');

    const rows = [
      { name: 'a.png', format: 'PNG', width: 1920, height: 1080, ratio: '16:9', megapixels: '2,1', orientation: 'paisagem' as const, bytes: 1000 },
      { name: 'b.jpg', format: 'JPEG', width: 1080, height: 1920, ratio: '9:16', megapixels: '2,1', orientation: 'retrato' as const, bytes: 2000 },
    ];
    expect(dimensionsToCsv(rows)).toContain('a.png;PNG;1920;1080');
    expect(JSON.parse(dimensionsToJson(rows))).toHaveLength(2);
    expect(summarizeDimensions(rows)?.sameSize).toBe(false);
  });
});

describe('image-batch', () => {
  it('calcula ângulos e tamanhos após rotação', () => {
    expect(normalizeAngle(-90)).toBe(270);
    expect(effectiveAngle(800, 600, { angle: 90, when: 'portrait', expand: true })).toBe(0);
    expect(effectiveAngle(600, 800, { angle: 90, when: 'portrait', expand: true })).toBe(90);
    expect(rotatedCanvasSize(400, 200, 90)).toEqual({ width: 200, height: 400 });
    expect(rotatedCanvasSize(100, 100, 45, true).width).toBe(141);
    expect(rotatedCanvasSize(100, 100, 45, false)).toEqual({ width: 100, height: 100 });
  });

  it('calcula recorte por proporção, margens e tamanho fixo', () => {
    expect(batchCropRect(1600, 900, { mode: 'aspect', ratioW: 1, ratioH: 1, anchor: 'mc' })).toEqual({ x: 350, y: 0, width: 900, height: 900 });
    expect(batchCropRect(1000, 500, { mode: 'margins', top: 10, right: 10, bottom: 10, left: 10, unit: '%' })).toEqual({ x: 100, y: 50, width: 800, height: 400 });
    expect(batchCropRect(400, 300, { mode: 'size', width: 500, height: 200, anchor: 'br', unit: 'px' })).toEqual({ x: 0, y: 100, width: 400, height: 200 });
  });

  it('gera nomes únicos e descreve operações', () => {
    const used = new Set<string>();
    expect(uniqueName('foto', 'png', used)).toBe('foto.png');
    expect(uniqueName('foto', 'png', used)).toBe('foto (2).png');
    expect(describeOps({ angle: 90, when: 'all', expand: true }, true, false, { mode: 'none' })).toContain('girar 90°');
  });
});

describe('pixel-art', () => {
  it('pinta pontos, linhas, formas e espelhamento', () => {
    const red = hexToPacked('#ff0000');
    let g = createGrid(8, 8);
    g = paint(g, linePoints(0, 0, 3, 3), red);
    expect(g.cells[0]).toBe(red);
    expect(g.cells[3 * 8 + 3]).toBe(red);

    expect(brushPoints(2, 2, 2)).toHaveLength(4);
    expect(rectPoints(1, 1, 3, 3, false)).toHaveLength(8);
    expect(ellipsePoints(0, 0, 4, 4, true).length).toBeGreaterThan(8);
    expect(mirrorPoints([{ x: 1, y: 1 }], 8, 8, 'xy')).toHaveLength(4);
  });

  it('preenche com balde, transforma e exporta PNG/SVG/JSON', () => {
    const blue = hexToPacked('#0000ff');
    const green = hexToPacked('#00ff00');
    let g = createGrid(4, 4);
    g = floodFill(g, 0, 0, blue);
    expect(usedColors(g)).toEqual([blue]);

    g = paint(g, [{ x: 0, y: 0 }], green);
    const rot = rotateGrid90(g);
    expect(rot.cells[0 * 4 + 3]).toBe(green);
    expect(flipGrid(g, 'h').cells[3]).toBe(green);
    expect(shiftGrid(g, 1, 0).cells[1]).toBe(green);
    expect(resizeGrid(g, 6, 6, true).width).toBe(6);

    const px = gridToPixels(g, 2);
    expect(px.width).toBe(8);
    expect(px.data[3]).toBe(255);
    expect(gridToSvg(g, 10)).toContain('<rect');

    const restored = deserializeGrid(serializeGrid(g));
    expect(restored.cells).toEqual(g.cells);

    const imported = pixelsToGrid(px, 4, 4);
    expect(imported.cells[0]).not.toBe(TRANSPARENT);
  });
});

describe('pdf-images', () => {
  it('desfaz PNG predictor e converte amostras RGB/CMYK/Indexed para RGBA', () => {
    // 1 linha, 3 colunas RGB, filtro Sub (1): [1, 10, 20, 30, 5, 5, 5, 1, 2, 3]
    const raw = new Uint8Array([1, 10, 20, 30, 5, 5, 5, 1, 2, 3]);
    expect(Array.from(unfilterPngPredictor(raw, 3, 3, 8))).toEqual([10, 20, 30, 15, 25, 35, 16, 27, 38]);

    const rgba = rawSamplesToRgba(new Uint8Array([255, 0, 128]), { width: 1, height: 1, bpc: 8, channels: 3 });
    expect(Array.from(rgba)).toEqual([255, 0, 128, 255]);

    const indexed = rawSamplesToRgba(new Uint8Array([1]), {
      width: 1,
      height: 1,
      bpc: 8,
      channels: 1,
      palette: new Uint8Array([0, 0, 0, 10, 20, 30]),
      paletteChannels: 3,
    });
    expect(Array.from(indexed)).toEqual([10, 20, 30, 255]);
  });

  it('extrai imagens embutidas de um PDF real gerado com pdf-lib', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([200, 200]);

    // Cria um stream de imagem 2x1 RGB diretamente no PDF.
    const imgStream = doc.context.flateStream(new Uint8Array([255, 0, 0, 0, 255, 0]), {
      Type: PDFName.of('XObject'),
      Subtype: PDFName.of('Image'),
      Width: 2,
      Height: 1,
      ColorSpace: PDFName.of('DeviceRGB'),
      BitsPerComponent: 8,
    });
    const imgRef = doc.context.register(imgStream);
    page.node.setXObject(PDFName.of('Im1'), imgRef);

    const bytes = await doc.save();
    const extracted = await extractPdfImages(bytes);
    expect(extracted).toHaveLength(1);
    expect(extracted[0]).toMatchObject({ width: 2, height: 1, pages: [1], kind: 'rgba' });
    expect(Array.from(extracted[0].rgba!)).toEqual([255, 0, 0, 255, 0, 255, 0, 255]);
  });
});
