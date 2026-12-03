import { describe, expect, it } from 'vitest';
import {
  anchorPosition,
  asciiToText,
  buildPlaceholderSvg,
  buildSpriteCss,
  buildSpriteJson,
  colorDistance,
  computeGridLayout,
  diffImages,
  extractInk,
  fitInto,
  iconText,
  imageToAscii,
  keyOutColor,
  opaqueBounds,
  parseSizeList,
  simulateVision,
  spriteClassName,
  tilePositions,
} from './image-tools';
import { formatDms, formatExposure, parseTiff, readExif, TYPE_SIZES } from './exif';
import { decodeGif, effectiveDelay } from './gif';
import type { PixelBuffer } from './image-edit';

const px = (w: number, h: number, rgba: number[]): PixelBuffer => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set(rgba, i * 4);
  return { data, width: w, height: h };
};

type Entry = { id: number; type: number; values: number[] | string };

/** Monta um bloco TIFF little-endian mínimo com IFD0 e, opcionalmente, GPS. */
function buildTiff(entries: Entry[], gps?: Entry[]): Uint8Array {
  const buf = new Uint8Array(4096);
  const v = new DataView(buf.buffer);
  buf.set([0x49, 0x49, 42, 0], 0);
  v.setUint32(4, 8, true);
  let heap = 1024;
  const writeIfd = (at: number, list: Entry[]) => {
    const all = [...list].sort((a, b) => a.id - b.id);
    v.setUint16(at, all.length, true);
    all.forEach((e, i) => {
      const o = at + 2 + i * 12;
      v.setUint16(o, e.id, true);
      v.setUint16(o + 2, e.type, true);
      const isStr = typeof e.values === 'string';
      const count = isStr ? (e.values as string).length + 1 : (e.values as number[]).length;
      v.setUint32(o + 4, count, true);
      const size = TYPE_SIZES[e.type] * count;
      const target = size <= 4 ? o + 8 : heap;
      if (size > 4) {
        v.setUint32(o + 8, heap, true);
        heap += size + (size % 2);
      }
      if (isStr) [...(e.values as string)].forEach((c, k) => (buf[target + k] = c.charCodeAt(0)));
      else
        (e.values as number[]).forEach((n, k) => {
          if (e.type === 3) v.setUint16(target + k * 2, n, true);
          else if (e.type === 4) v.setUint32(target + k * 4, n, true);
          else if (e.type === 5) {
            v.setUint32(target + k * 8, Math.round(n * 10000), true);
            v.setUint32(target + k * 8 + 4, 10000, true);
          }
        });
    });
    v.setUint32(at + 2 + all.length * 12, 0, true);
  };
  writeIfd(8, gps ? [...entries, { id: 0x8825, type: 4, values: [512] }] : entries);
  if (gps) writeIfd(512, gps);
  return buf.slice(0, heap);
}

/** GIF mínimo: cada pixel vai precedido de um código "clear", então o LZW nunca cresce. */
function buildGif(w: number, h: number, palette: number[][], frames: Array<{ pixels: number[]; delay: number; transparent?: number; disposal?: number }>): Uint8Array {
  const out: number[] = [...'GIF89a'].map((c) => c.charCodeAt(0));
  out.push(w & 255, w >> 8, h & 255, h >> 8, 0x81, 0, 0); // tabela global de 4 cores
  for (let i = 0; i < 4; i++) out.push(...(palette[i] ?? [0, 0, 0]));
  out.push(0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0);
  for (const f of frames) {
    const packed = ((f.disposal ?? 0) << 2) | (f.transparent !== undefined ? 1 : 0);
    out.push(0x21, 0xf9, 4, packed, (f.delay / 10) & 255, 0, f.transparent ?? 0, 0);
    out.push(0x2c, 0, 0, 0, 0, w & 255, w >> 8, h & 255, h >> 8, 0);
    const codes: number[] = [];
    for (const p of f.pixels) codes.push(4, p);
    codes.push(5);
    const bytes: number[] = [];
    let acc = 0;
    let bits = 0;
    for (const c of codes) {
      acc |= c << bits;
      bits += 3;
      while (bits >= 8) {
        bytes.push(acc & 255);
        acc >>= 8;
        bits -= 8;
      }
    }
    if (bits) bytes.push(acc & 255);
    out.push(2, bytes.length, ...bytes, 0);
  }
  out.push(0x3b);
  return new Uint8Array(out);
}

describe('folha de contatos e sprites', () => {
  it('calcula a grade e encaixa imagens', () => {
    const g = computeGridLayout(5, { columns: 3, cellWidth: 100, cellHeight: 80, gap: 10, padding: 20, labelHeight: 16 });
    expect(g).toMatchObject({ width: 360, height: 20 * 2 + 2 * 96 + 10, rows: 2 });
    expect(g.cells[4]).toEqual({ x: 130, y: 126, width: 100, height: 80 });
    expect(fitInto(200, 100, { x: 0, y: 0, width: 100, height: 100 }, 'contain')).toEqual({ dx: 0, dy: 25, dw: 100, dh: 50 });
    expect(fitInto(200, 100, { x: 0, y: 0, width: 100, height: 100 }, 'cover').dw).toBe(200);
  });
  it('gera CSS e JSON de sprite com nomes únicos', () => {
    expect(spriteClassName('Ícone Casa.png')).toBe('icone-casa');
    expect(spriteClassName('1.png')).toBe('s-1');
    const cells = [{ x: 0, y: 0, width: 32, height: 32 }, { x: 32, y: 0, width: 32, height: 32 }];
    const css = buildSpriteCss(['a.png', 'a.png'], cells, 'sprite.png', 64, 32);
    expect(css).toContain('.sprite-a { width: 32px; height: 32px; background-position: -0px -0px; }');
    expect(css).toContain('.sprite-a-2 {');
    expect(JSON.parse(buildSpriteJson(['a.png', 'a.png'], cells, 64, 32)).frames['a.png (2)'].frame.x).toBe(32);
  });
});

describe('pixels', () => {
  it('compara imagens', () => {
    const a = px(4, 4, [10, 10, 10, 255]);
    const b = px(4, 4, [10, 10, 10, 255]);
    b.data.set([200, 10, 10, 255], (1 * 4 + 2) * 4);
    const r = diffImages(a, b);
    expect(r.changedPixels).toBe(1);
    expect(r.percent).toBe(6.25);
    expect(r.bounds).toEqual({ x: 2, y: 1, width: 1, height: 1 });
    expect(() => diffImages(a, px(2, 2, [0, 0, 0, 255]))).toThrow();
  });
  it('converte em ASCII', () => {
    const img = px(8, 4, [255, 255, 255, 255]);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) img.data.set([0, 0, 0, 255], (y * 8 + x) * 4);
    const text = asciiToText(imageToAscii(img, 8, '@. ', false, 1));
    expect(text.split('\n')[0]).toBe('@@@@');
    expect(asciiToText(imageToAscii(img, 8, '@. ', true, 1)).split('\n')[0]).toBe('    @@@@');
  });
  it('simula daltonismo preservando cinzas', () => {
    const grey = simulateVision(px(1, 1, [128, 128, 128, 255]), 'deuteranopia');
    expect(Math.abs(grey.data[0] - 128)).toBeLessThanOrEqual(1);
    const red = simulateVision(px(1, 1, [255, 0, 0, 255]), 'protanopia');
    expect(red.data[0]).toBeLessThan(150);
    const ach = simulateVision(px(1, 1, [255, 0, 0, 255]), 'achromatopsia');
    expect(ach.data[0]).toBe(ach.data[1]);
    expect(ach.data[1]).toBe(ach.data[2]);
  });
  it('remove fundo por cor e extrai tinta', () => {
    expect(colorDistance(0, 255, 0, 0, 255, 0)).toBe(0);
    const img = px(2, 1, [0, 255, 0, 255]);
    img.data.set([200, 50, 50, 255], 4);
    const keyed = keyOutColor(img, { color: [0, 255, 0], tolerance: 40, softness: 0, despill: true });
    expect(keyed.data[3]).toBe(0);
    expect(keyed.data[7]).toBe(255);
    const sig = px(2, 1, [250, 250, 250, 255]);
    sig.data.set([20, 20, 30, 255], 4);
    const ink = extractInk(sig, { threshold: 200, softness: 30, inkColor: [0, 0, 255] });
    expect(ink.data[3]).toBe(0);
    expect([...ink.data.slice(4)]).toEqual([0, 0, 255, 255]);
    expect(opaqueBounds(ink)).toEqual({ x: 1, y: 0, width: 1, height: 1 });
    expect(opaqueBounds(px(2, 2, [0, 0, 0, 0]))).toBeNull();
  });
});

describe('marca d’água, placeholder e ícones', () => {
  it('posiciona e ladrilha', () => {
    expect(anchorPosition('br', 1000, 500, 100, 50, 20)).toEqual({ x: 880, y: 430 });
    expect(anchorPosition('mc', 1000, 500, 100, 50, 20)).toEqual({ x: 450, y: 225 });
    expect(tilePositions(100, 100, 50, 50).length).toBeGreaterThan(9);
  });
  it('gera placeholder e lê listas de tamanhos', () => {
    const svg = buildPlaceholderSvg({ width: 300, height: 150, background: '#ccc', foreground: '#333', text: '', fontSize: 0 });
    expect(svg).toContain('300 × 150');
    expect(svg).toContain('width="300"');
    expect(buildPlaceholderSvg({ width: 10, height: 10, background: '#000', foreground: '#fff', text: '<b>{w}</b>', fontSize: 5 })).toContain('&lt;b&gt;10&lt;/b&gt;');
    expect(parseSizeList('1200x630, 1080×1080\n 99999x1')).toEqual([{ width: 1200, height: 630 }, { width: 1080, height: 1080 }]);
    expect(iconText('Ana Paula')).toBe('An');
    expect(iconText('👨‍👩‍👧 família', 1)).toBe('👨‍👩‍👧');
  });
});

describe('EXIF', () => {
  it('lê IFD0, EXIF e GPS de um TIFF', () => {
    const tiff = buildTiff(
      [
        { id: 0x010f, type: 2, values: 'Canon' },
        { id: 0x0110, type: 2, values: 'Canon EOS R6' },
        { id: 0x0112, type: 3, values: [6] },
        { id: 0x0132, type: 2, values: '2026:12:03 14:05:09' },
      ],
      [
        { id: 0x0001, type: 2, values: 'S' },
        { id: 0x0002, type: 5, values: [23, 33, 1.5] },
        { id: 0x0003, type: 2, values: 'W' },
        { id: 0x0004, type: 5, values: [46, 38, 2] },
      ],
    );
    const tags = parseTiff(tiff);
    expect(tags.find((t) => t.name === 'Model')?.value).toBe('Canon EOS R6');
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, ((tiff.length + 8) >> 8) & 255, (tiff.length + 8) & 255, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff, 0xff, 0xd9]);
    const r = readExif(jpeg);
    expect(r.format).toBe('jpeg');
    expect(r.gps?.latitude).toBeCloseTo(-23.550417, 5);
    expect(r.gps?.longitude).toBeCloseTo(-46.633889, 5);
    expect(r.summary.find(([k]) => k === 'Câmera ou celular')?.[1]).toBe('Canon EOS R6');
    expect(r.summary.find(([k]) => k === 'Data da foto')?.[1]).toBe('03/12/2026 14:05:09');
    expect(r.summary.find(([k]) => k === 'Orientação')?.[1]).toBe('Girada 90° (horário)');
    expect(r.privacy).toContain('Coordenadas GPS de onde a foto foi tirada');
  });
  it('lê texto de PNG e formata valores', () => {
    const chunk = (type: string, data: number[]) => {
      const len = data.length;
      return [(len >> 24) & 255, (len >> 16) & 255, (len >> 8) & 255, len & 255, ...[...type].map((c) => c.charCodeAt(0)), ...data, 0, 0, 0, 0];
    };
    const text = [...'Software'].map((c) => c.charCodeAt(0)).concat([0], [...'GIMP'].map((c) => c.charCodeAt(0)));
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, ...chunk('tEXt', text), ...chunk('IEND', [])]);
    const r = readExif(png);
    expect(r.format).toBe('png');
    expect(r.tags[0]).toMatchObject({ ifd: 'PNG', name: 'Software', value: 'GIMP' });
    expect(formatExposure(0.004)).toBe('1/250 s');
    expect(formatExposure(2)).toBe('2 s');
    expect(formatDms(-23.550417, 'N', 'S')).toBe('23° 33′ 1,50″ S');
    expect(readExif(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])).format).toBe('desconhecido');
  });
});

describe('GIF', () => {
  it('decodifica quadros com transparência e descarte', () => {
    const palette = [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]];
    const gif = buildGif(2, 2, palette, [
      { pixels: [0, 1, 2, 3], delay: 100 },
      { pixels: [3, 3, 3, 0], delay: 50, transparent: 3 },
    ]);
    const info = decodeGif(gif);
    expect(info).toMatchObject({ width: 2, height: 2, loopCount: 0, totalDuration: 150 });
    expect(info.frames).toHaveLength(2);
    expect([...info.frames[0].rgba.slice(0, 8)]).toEqual([255, 0, 0, 255, 0, 255, 0, 255]);
    // No 2º quadro o índice 3 é transparente: os 3 primeiros pixels continuam os do quadro 1.
    expect([...info.frames[1].rgba.slice(4, 8)]).toEqual([0, 255, 0, 255]);
    expect([...info.frames[1].rgba.slice(12, 16)]).toEqual([255, 0, 0, 255]);
    expect(effectiveDelay(0)).toBe(100);
    expect(() => decodeGif(new Uint8Array(20))).toThrow();
  });
});
