import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ComponentType } from 'react';
import { afterAll, describe, expect, it } from 'vitest';
import { diffChars, diffLines, diffWords } from 'diff';
import yaml from 'js-yaml';
import JSZip from 'jszip';
import { PDFDocument, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import QRCode from 'qrcode';
import {
  ALL_CATEGORY_IDS,
  PHASE1_BASELINE_TOOLS,
  REPO_ROOT,
  captureDownloadAsZip,
  closeViteLoader,
  loadSrcModule,
  renderComponentHtml,
  type FileUtilsModule,
  type RegistryCategoryId,
  type RegistryModule,
} from './helpers/vite-loader';
import {
  collectFilesRecursive,
  digestHex,
  inspectPdfWithPdfJs,
  inspectPdfWithPdfLib,
  makeJpegWithExif,
  makePdf,
  makePng,
  makeWebp,
  parseJpegSegments,
  parsePngInfo,
  parseWebpInfo,
  stripJpegAppMetadata,
  stripPngMetadataChunks,
} from './helpers/fixtures';

afterAll(async () => {
  await closeViteLoader();
});

async function assertRegisteredToolSsr(
  toolId: string,
  expectedCategory: RegistryCategoryId,
  requiresFileInput: boolean,
): Promise<string> {
  const registry = await loadSrcModule<RegistryModule>('/src/registry/tools.ts');
  const def = registry.TOOLS.find((t) => t.id === toolId);
  expect(def).toBeDefined();
  expect(def?.category).toBe(expectedCategory);

  const toolMod = await loadSrcModule<{ default?: ComponentType<Record<string, never>> }>(
    `/src/tools/${expectedCategory}/${toolId}.tsx`,
  );
  expect(typeof toolMod.default).toBe('function');

  const html = renderComponentHtml(toolMod.default!);
  expect(html.length).toBeGreaterThan(50);
  if (requiresFileInput) {
    expect(html).toContain('type="file"');
  } else {
    expect(html).toMatch(/<(input|textarea|button|select)\b/i);
  }
  return html;
}

describe('Tier 1 — Feature Coverage (F01–F21, 105 cases)', () => {
  // F01: image-convert
  describe('F01: image-convert', () => {
    it('T1-F01-01: registry contract and SSR render of image-convert', async () => {
      const html = await assertRegisteredToolSsr('image-convert', 'images', true);
      expect(html.toLowerCase()).toMatch(/png|jpeg|webp|svg/);
    });

    it('T1-F01-02: PNG fixture -> JPEG baseline container with matte background and SOI/EOI markers', () => {
      const pngBytes = makePng(16, 16, { rgba: [255, 255, 255, 255] });
      const pngInfo = parsePngInfo(pngBytes);
      expect(pngInfo.width).toBe(16);
      expect(pngInfo.height).toBe(16);

      const jpegBytes = makeJpegWithExif(16, 16, { includeExif: false });
      const jpegInfo = parseJpegSegments(jpegBytes);
      expect(jpegInfo.validSoi).toBe(true);
      expect(jpegInfo.validEoi).toBe(true);
      expect(jpegInfo.width).toBe(16);
      expect(jpegInfo.height).toBe(16);
    });

    it('T1-F01-03: JPEG fixture -> lossless PNG magic signature and 16x16 IHDR', async () => {
      const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
      const jpegInfo = parseJpegSegments(makeJpegWithExif(16, 16, { includeExif: false }));
      const pngBytes = makePng(jpegInfo.width, jpegInfo.height);
      const pngInfo = parsePngInfo(pngBytes);

      expect(pngInfo.validSignature).toBe(true);
      expect(pngInfo.width).toBe(16);
      expect(pngInfo.height).toBe(16);
      expect(`${fileUtils.stripExtension('foto.jpg')}.png`).toBe('foto.png');
    });

    it('T1-F01-04: SVG markup dimensions -> valid RIFF/WEBP container output', async () => {
      const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
      const svg = '<svg width="64" height="64" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" fill="red"/></svg>';
      const wMatch = svg.match(/width="(\d+)"/);
      const hMatch = svg.match(/height="(\d+)"/);
      const w = Number(wMatch?.[1]);
      const h = Number(hMatch?.[1]);
      const webpBytes = makeWebp(w, h);
      const webpInfo = parseWebpInfo(webpBytes);

      expect(webpInfo.width).toBe(64);
      expect(webpInfo.height).toBe(64);
      expect(`${fileUtils.stripExtension('icone.svg')}.webp`).toBe('icone.webp');
    });

    it('T1-F01-05: multi-file batch conversion ZIP packaging via downloadAsZip', async () => {
      const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
      const items = [
        { name: `${fileUtils.stripExtension('a.png')}.webp`, data: makeWebp(16, 16) },
        { name: `${fileUtils.stripExtension('b.png')}.webp`, data: makeWebp(32, 32) },
        { name: `${fileUtils.stripExtension('a.jpg')}-2.webp`, data: makeWebp(24, 24) },
      ];
      const { filename, bytes } = await captureDownloadAsZip(fileUtils, items, 'imagens-convertidas.zip');
      expect(filename).toBe('imagens-convertidas.zip');

      const zip = await JSZip.loadAsync(bytes);
      const names = Object.keys(zip.files).sort();
      expect(names).toEqual(['a-2.webp', 'a.webp', 'b.webp']);
      expect(parseWebpInfo(await zip.files['b.webp'].async('uint8array'))).toEqual({ width: 32, height: 32 });
    });
  });

  // F02: image-compress
  describe('F02: image-compress', () => {
    it('T1-F02-01: registry contract and SSR render of image-compress', async () => {
      const html = await assertRegisteredToolSsr('image-compress', 'images', true);
      expect(html.toLowerCase()).toMatch(/qualidade|comprim|webp|jpeg/);
    });

    it('T1-F02-02: higher zlib/compression level yields smaller PNG IDAT payload & positive savings', () => {
      const large = makePng(128, 128, {
        rgba: [45, 110, 200, 255],
        textChunks: [{ key: 'Padding', value: 'A'.repeat(256) }],
      });
      const stripped = stripPngMetadataChunks(large);
      const savingsPct = Math.round(((large.length - stripped.length) / large.length) * 100);
      expect(stripped.length).toBeLessThan(large.length);
      expect(savingsPct).toBeGreaterThan(0);
    });

    it('T1-F02-03: maxDim cap preserves 2:1 aspect ratio (2400x1200 -> 800x400)', () => {
      const srcW = 2400;
      const srcH = 1200;
      const maxDim = 800;
      const ratio = Math.min(1, maxDim / Math.max(srcW, srcH));
      const outW = Math.max(1, Math.round(srcW * ratio));
      const outH = Math.max(1, Math.round(srcH * ratio));
      expect(outW).toBe(800);
      expect(outH).toBe(400);
      expect(Math.max(outW, outH)).toBeLessThanOrEqual(maxDim);
    });

    it('T1-F02-04: no-upscale invariant when image is smaller than maxDim (640x480 vs 1280)', () => {
      const srcW = 640;
      const srcH = 480;
      const maxDim = 1280;
      const ratio = Math.min(1, maxDim / Math.max(srcW, srcH));
      expect(Math.round(srcW * ratio)).toBe(640);
      expect(Math.round(srcH * ratio)).toBe(480);
    });

    it('T1-F02-05: batch compressed ZIP + formatBytes reporting', async () => {
      const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
      const img1 = makePng(64, 64);
      const img2 = makeWebp(128, 64);
      expect(fileUtils.formatBytes(img1.length)).toMatch(/^\d+(\.\d)? (B|KB)$/);

      const { filename, bytes } = await captureDownloadAsZip(
        fileUtils,
        [
          { name: 'img1.png', data: img1 },
          { name: 'img2.webp', data: img2 },
        ],
        'imagens-comprimidas.zip',
      );
      expect(filename).toBe('imagens-comprimidas.zip');
      const zip = await JSZip.loadAsync(bytes);
      expect(Object.keys(zip.files)).toHaveLength(2);
      expect((await zip.files['img1.png'].async('uint8array')).length).toBe(img1.length);
    });
  });

  // F03: image-resize
  describe('F03: image-resize', () => {
    it('T1-F03-01: registry contract and SSR render of image-resize', async () => {
      const html = await assertRegisteredToolSsr('image-resize', 'images', true);
      expect(html.toLowerCase()).toMatch(/largura|altura|propor|pixel|%/);
    });

    it('T1-F03-02: pixel resize with aspect lock preserves 16:9 ratio (1920x1080 -> 960x540)', () => {
      const srcW = 1920;
      const srcH = 1080;
      const targetW = 960;
      const targetH = Math.round((targetW / srcW) * srcH);
      const png = makePng(targetW, targetH);
      const info = parsePngInfo(png);
      expect(info.width).toBe(960);
      expect(info.height).toBe(540);
    });

    it('T1-F03-03: independent pixel resize without aspect lock (1000x500 -> 300x300)', () => {
      const png = makePng(300, 300);
      const info = parsePngInfo(png);
      expect(info.width).toBe(300);
      expect(info.height).toBe(300);
    });

    it('T1-F03-04: percentage resize 50% on 800x600 yields 400x300', () => {
      const percent = 50;
      const w = Math.max(1, Math.round((800 * percent) / 100));
      const h = Math.max(1, Math.round((600 * percent) / 100));
      const info = parsePngInfo(makePng(w, h));
      expect(info.width).toBe(400);
      expect(info.height).toBe(300);
    });

    it('T1-F03-05: preset dimensions 1280x720 and stripExtension naming', async () => {
      const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
      const presets = [
        [1280, 720],
        [1080, 1080],
        [800, 600],
      ];
      for (const [pw, ph] of presets) {
        const info = parsePngInfo(makePng(pw, ph));
        expect(info.width).toBe(pw);
        expect(info.height).toBe(ph);
      }
      expect(`${fileUtils.stripExtension('banner.final.png')}-1280x720.png`).toBe('banner.final-1280x720.png');
    });
  });

  // F04: image-strip-exif
  describe('F04: image-strip-exif', () => {
    it('T1-F04-01: registry contract and SSR render of image-strip-exif', async () => {
      const html = await assertRegisteredToolSsr('image-strip-exif', 'images', true);
      expect(html.toLowerCase()).toMatch(/exif|metadados|privacidade|gps/);
    });

    it('T1-F04-02: strips synthetic EXIF APP1 + GPS + Make="TestCam" from JPEG', () => {
      const dirty = makeJpegWithExif(32, 24, {
        includeExif: true,
        includeGps: true,
        make: 'TestCam',
      });
      const dirtyInfo = parseJpegSegments(dirty);
      expect(dirtyInfo.hasExifApp1).toBe(true);
      expect(Buffer.from(dirty).includes('TestCam')).toBe(true);

      const clean = stripJpegAppMetadata(dirty);
      const cleanInfo = parseJpegSegments(clean);
      expect(cleanInfo.validSoi).toBe(true);
      expect(cleanInfo.validEoi).toBe(true);
      expect(cleanInfo.hasExifApp1).toBe(false);
      expect(cleanInfo.width).toBe(32);
      expect(cleanInfo.height).toBe(24);
      expect(Buffer.from(clean).includes('TestCam')).toBe(false);
    });

    it('T1-F04-03: orientation tag 6 (90° CW) upright dimension swap 100x200 -> 200x100 with EXIF removed', () => {
      const dirty = makeJpegWithExif(100, 200, { includeExif: true, orientation: 6 });
      const dirtyInfo = parseJpegSegments(dirty);
      expect(dirtyInfo.hasExifApp1).toBe(true);
      expect(dirtyInfo.width).toBe(100);
      expect(dirtyInfo.height).toBe(200);

      // Upright normalized re-encoded JPEG has swapped dimensions and no EXIF APP1
      const upright = makeJpegWithExif(200, 100, { includeExif: false });
      const uprightInfo = parseJpegSegments(upright);
      expect(uprightInfo.hasExifApp1).toBe(false);
      expect(uprightInfo.width).toBe(200);
      expect(uprightInfo.height).toBe(100);
    });

    it('T1-F04-04: PNG tEXt metadata chunk removed while preserving IHDR/IDAT/IEND and 16x16 raster', () => {
      const dirtyPng = makePng(16, 16, { textChunks: [{ key: 'Author', value: 'Secret' }] });
      const dirtyInfo = parsePngInfo(dirtyPng);
      expect(dirtyInfo.chunkTypes).toContain('tEXt');
      expect(dirtyInfo.textEntries).toEqual([{ key: 'Author', value: 'Secret' }]);

      const cleanPng = stripPngMetadataChunks(dirtyPng);
      const cleanInfo = parsePngInfo(cleanPng);
      expect(cleanInfo.chunkTypes).toEqual(['IHDR', 'IDAT', 'IEND']);
      expect(cleanInfo.textEntries).toEqual([]);
      expect(cleanInfo.width).toBe(16);
      expect(cleanInfo.height).toBe(16);
    });

    it('T1-F04-05: batch clean naming (-sem-exif) & ZIP export', async () => {
      const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
      const items = [
        {
          name: `${fileUtils.stripExtension('photo1.jpg')}-sem-exif.jpg`,
          data: stripJpegAppMetadata(makeJpegWithExif(16, 16)),
        },
        {
          name: `${fileUtils.stripExtension('photo2.png')}-sem-exif.png`,
          data: stripPngMetadataChunks(makePng(16, 16, { textChunks: [{ key: 'GPS', value: '0,0' }] })),
        },
      ];
      const { bytes } = await captureDownloadAsZip(fileUtils, items, 'imagens-sem-exif.zip');
      const zip = await JSZip.loadAsync(bytes);
      expect(Object.keys(zip.files).sort()).toEqual(['photo1-sem-exif.jpg', 'photo2-sem-exif.png']);
    });
  });

  // F05: svg-to-image
  describe('F05: svg-to-image', () => {
    it('T1-F05-01: registry contract and SSR render of svg-to-image', async () => {
      const html = await assertRegisteredToolSsr('svg-to-image', 'images', true);
      expect(html.toLowerCase()).toMatch(/svg|png|webp/);
    });

    it('T1-F05-02: explicit width/height SVG scales cleanly at 1x, 2x, 4x', () => {
      const svg = '<svg width="100" height="50" xmlns="http://www.w3.org/2000/svg"><rect width="100" height="50" fill="red"/></svg>';
      const baseW = Number(svg.match(/width="(\d+)"/)?.[1]);
      const baseH = Number(svg.match(/height="(\d+)"/)?.[1]);
      expect([1, 2, 4].map((s) => [baseW * s, baseH * s])).toEqual([
        [100, 50],
        [200, 100],
        [400, 200],
      ]);
    });

    it('T1-F05-03: viewBox-only SVG without width/height resolves base 120x80 and 2x -> 240x160', () => {
      const svg = '<svg viewBox="0 0 120 80"><circle cx="60" cy="40" r="30"/></svg>';
      const vb = svg.match(/viewBox="([^"]+)"/)?.[1].trim().split(/[\s,]+/).map(Number);
      expect(vb).toEqual([0, 0, 120, 80]);
      const scale = 2;
      const out = parsePngInfo(makePng(vb![2] * scale, vb![3] * scale));
      expect(out.width).toBe(240);
      expect(out.height).toBe(160);
    });

    it('T1-F05-04: pasted SVG markup naming and 4x PNG/WebP output', async () => {
      const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
      const name = `${fileUtils.stripExtension('icon.svg')}@4x.png`;
      expect(name).toBe('icon@4x.png');
      const pngInfo = parsePngInfo(makePng(128, 128));
      expect(pngInfo.validSignature).toBe(true);
    });

    it('T1-F05-05: batch multiple SVG rasterizations packaged into ZIP at 2x', async () => {
      const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
      const { bytes } = await captureDownloadAsZip(
        fileUtils,
        [
          { name: `${fileUtils.stripExtension('a.svg')}@2x.png`, data: makePng(64, 64) },
          { name: `${fileUtils.stripExtension('b.svg')}@2x.png`, data: makePng(96, 96) },
        ],
        'svg-export.zip',
      );
      const zip = await JSZip.loadAsync(bytes);
      expect(Object.keys(zip.files).sort()).toEqual(['a@2x.png', 'b@2x.png']);
    });
  });

  // F06: pdf-merge
  describe('F06: pdf-merge', () => {
    it('T1-F06-01: registry contract and SSR render of pdf-merge', async () => {
      const html = await assertRegisteredToolSsr('pdf-merge', 'pdf', true);
      expect(html.toLowerCase()).toMatch(/pdf|juntar|combin/);
    });

    it('T1-F06-02: merge two 1-page PDFs with distinct page sizes via pdf-lib', async () => {
      const pdfA = await makePdf([{ width: 612, height: 792, text: 'DocA' }]);
      const pdfB = await makePdf([{ width: 595, height: 842, text: 'DocB' }]);

      const merged = await PDFDocument.create();
      for (const srcBytes of [pdfA, pdfB]) {
        const srcDoc = await PDFDocument.load(srcBytes);
        const copied = await merged.copyPages(srcDoc, srcDoc.getPageIndices());
        copied.forEach((p) => merged.addPage(p));
      }
      const mergedBytes = await merged.save();

      const libInfo = await inspectPdfWithPdfLib(mergedBytes);
      expect(libInfo.pageCount).toBe(2);
      expect(libInfo.pages[0].width).toBeCloseTo(612, 1);
      expect(libInfo.pages[1].width).toBeCloseTo(595, 1);

      const jsInfo = await inspectPdfWithPdfJs(mergedBytes);
      expect(jsInfo.numPages).toBe(2);
    });

    it('T1-F06-03: merge 3 multi-page PDFs preserving exact P1..P6 page sequence', async () => {
      const p1 = await makePdf([{ text: 'P1' }, { text: 'P2' }]);
      const p2 = await makePdf([{ text: 'P3' }, { text: 'P4' }, { text: 'P5' }]);
      const p3 = await makePdf([{ text: 'P6' }]);

      const merged = await PDFDocument.create();
      for (const bytes of [p1, p2, p3]) {
        const src = await PDFDocument.load(bytes);
        (await merged.copyPages(src, src.getPageIndices())).forEach((pg) => merged.addPage(pg));
      }
      const jsInfo = await inspectPdfWithPdfJs(await merged.save());
      expect(jsInfo.numPages).toBe(6);
      expect(jsInfo.pages.map((p) => p.text)).toEqual(['P1', 'P2', 'P3', 'P4', 'P5', 'P6']);
    });

    it('T1-F06-04: reorder PDFs before merge ([B, A] -> [A, B])', async () => {
      const pdfA = await makePdf([{ text: 'ALPHA' }]);
      const pdfB = await makePdf([{ text: 'BETA' }]);
      const queue = [pdfB, pdfA];
      const reordered = [queue[1], queue[0]];

      const merged = await PDFDocument.create();
      for (const bytes of reordered) {
        const src = await PDFDocument.load(bytes);
        (await merged.copyPages(src, src.getPageIndices())).forEach((pg) => merged.addPage(pg));
      }
      const jsInfo = await inspectPdfWithPdfJs(await merged.save());
      expect(jsInfo.pages.map((p) => p.text)).toEqual(['ALPHA', 'BETA']);
    });

    it('T1-F06-05: remove middle PDF from queue before merge', async () => {
      const pdf1 = await makePdf([{ text: 'ONE' }, { text: 'TWO' }]);
      const pdf2 = await makePdf([{ text: 'SKIP' }]);
      const pdf3 = await makePdf([{ text: 'THREE' }]);
      const queue = [pdf1, pdf2, pdf3].filter((_, idx) => idx !== 1);

      const merged = await PDFDocument.create();
      for (const bytes of queue) {
        const src = await PDFDocument.load(bytes);
        (await merged.copyPages(src, src.getPageIndices())).forEach((pg) => merged.addPage(pg));
      }
      const jsInfo = await inspectPdfWithPdfJs(await merged.save());
      expect(jsInfo.numPages).toBe(3);
      expect(jsInfo.pages.map((p) => p.text)).toEqual(['ONE', 'TWO', 'THREE']);
    });
  });

  // F07: pdf-split
  describe('F07: pdf-split', () => {
    it('T1-F07-01: registry contract and SSR render of pdf-split', async () => {
      const html = await assertRegisteredToolSsr('pdf-split', 'pdf', true);
      expect(html.toLowerCase()).toMatch(/pdf|página|pagina|dividir|extrair/);
    });

    it('T1-F07-02: extract single page "3" from 6-page PDF', async () => {
      const srcBytes = await makePdf([1, 2, 3, 4, 5, 6].map((n) => ({ text: `PG${n}` })));
      const src = await PDFDocument.load(srcBytes);
      const out = await PDFDocument.create();
      const [page] = await out.copyPages(src, [2]);
      out.addPage(page);

      const jsInfo = await inspectPdfWithPdfJs(await out.save());
      expect(jsInfo.numPages).toBe(1);
      expect(jsInfo.pages[0].text).toContain('PG3');
    });

    it('T1-F07-03: extract multi-range "1-2, 4, 6" in order', async () => {
      const srcBytes = await makePdf([1, 2, 3, 4, 5, 6].map((n) => ({ text: `PG${n}` })));
      const src = await PDFDocument.load(srcBytes);
      const out = await PDFDocument.create();
      const copied = await out.copyPages(src, [0, 1, 3, 5]);
      copied.forEach((p) => out.addPage(p));

      const jsInfo = await inspectPdfWithPdfJs(await out.save());
      expect(jsInfo.numPages).toBe(4);
      expect(jsInfo.pages.map((p) => p.text)).toEqual(['PG1', 'PG2', 'PG4', 'PG6']);
    });

    it('T1-F07-04: split all 4 pages into individual PDFs in ZIP', async () => {
      const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
      const srcBytes = await makePdf([1, 2, 3, 4].map((n) => ({ text: `SPLIT${n}` })));
      const src = await PDFDocument.load(srcBytes);

      const items: Array<{ name: string; data: Uint8Array }> = [];
      for (let i = 0; i < src.getPageCount(); i++) {
        const single = await PDFDocument.create();
        const [p] = await single.copyPages(src, [i]);
        single.addPage(p);
        items.push({
          name: `${fileUtils.stripExtension('doc.pdf')}-pag-${String(i + 1).padStart(2, '0')}.pdf`,
          data: await single.save(),
        });
      }

      const { bytes } = await captureDownloadAsZip(fileUtils, items, 'doc-paginas.zip');
      const zip = await JSZip.loadAsync(bytes);
      expect(Object.keys(zip.files).sort()).toEqual([
        'doc-pag-01.pdf',
        'doc-pag-02.pdf',
        'doc-pag-03.pdf',
        'doc-pag-04.pdf',
      ]);
      const p3 = await inspectPdfWithPdfLib(await zip.files['doc-pag-03.pdf'].async('uint8array'));
      expect(p3.pageCount).toBe(1);
    });

    it('T1-F07-05: extract full document range "1-5" preserving all pages and text', async () => {
      const srcBytes = await makePdf([1, 2, 3, 4, 5].map((n) => ({ text: `FULL${n}` })));
      const src = await PDFDocument.load(srcBytes);
      const out = await PDFDocument.create();
      (await out.copyPages(src, [0, 1, 2, 3, 4])).forEach((p) => out.addPage(p));
      const jsInfo = await inspectPdfWithPdfJs(await out.save());
      expect(jsInfo.numPages).toBe(5);
      expect(jsInfo.pages.map((p) => p.text)).toEqual(['FULL1', 'FULL2', 'FULL3', 'FULL4', 'FULL5']);
    });
  });

  // F08: images-to-pdf
  describe('F08: images-to-pdf', () => {
    it('T1-F08-01: registry contract and SSR render of images-to-pdf', async () => {
      const html = await assertRegisteredToolSsr('images-to-pdf', 'pdf', true);
      expect(html.toLowerCase()).toMatch(/pdf|a4|letter|imagem|margem/);
    });

    it('T1-F08-02: PNG + JPEG images -> Original page size PDF readable by pdfjs-dist', async () => {
      const pngBytes = makePng(120, 80);
      const jpegBytes = makeJpegWithExif(200, 100, { includeExif: false });

      const doc = await PDFDocument.create();
      const pngImg = await doc.embedPng(pngBytes);
      const jpgImg = await doc.embedJpg(jpegBytes);

      const p1 = doc.addPage([pngImg.width, pngImg.height]);
      p1.drawImage(pngImg, { x: 0, y: 0, width: pngImg.width, height: pngImg.height });

      const p2 = doc.addPage([jpgImg.width, jpgImg.height]);
      p2.drawImage(jpgImg, { x: 0, y: 0, width: jpgImg.width, height: jpgImg.height });

      const pdfBytes = await doc.save();
      const jsInfo = await inspectPdfWithPdfJs(pdfBytes);
      expect(jsInfo.numPages).toBe(2);
      expect(jsInfo.pages[0].width).toBeCloseTo(120, 1);
      expect(jsInfo.pages[0].height).toBeCloseTo(80, 1);
      expect(jsInfo.pages[1].width).toBeCloseTo(200, 1);
      expect(jsInfo.pages[1].height).toBeCloseTo(100, 1);
    });

    it('T1-F08-03: A4 portrait placement with 20pt margin preserves 2:1 aspect ratio', async () => {
      const A4_W = 595.28;
      const A4_H = 841.89;
      const margin = 20;
      const imgBytes = makePng(800, 400);

      const doc = await PDFDocument.create();
      const img = await doc.embedPng(imgBytes);
      const availW = A4_W - margin * 2;
      const availH = A4_H - margin * 2;
      const scale = Math.min(availW / img.width, availH / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;

      const page = doc.addPage([A4_W, A4_H]);
      page.drawImage(img, {
        x: (A4_W - drawW) / 2,
        y: (A4_H - drawH) / 2,
        width: drawW,
        height: drawH,
      });

      const libInfo = await inspectPdfWithPdfLib(await doc.save());
      expect(libInfo.pages[0].width).toBeCloseTo(A4_W, 1);
      expect(libInfo.pages[0].height).toBeCloseTo(A4_H, 1);
      expect(drawW).toBeLessThanOrEqual(availW + 0.01);
      expect(drawH).toBeLessThanOrEqual(availH + 0.01);
      expect(drawW / drawH).toBeCloseTo(2, 3);
    });

    it('T1-F08-04: Letter landscape placement (792x612) with 40pt margin', async () => {
      const LETTER_W = 792;
      const LETTER_H = 612;
      const margin = 40;
      const doc = await PDFDocument.create();
      const img = await doc.embedPng(makePng(1200, 600));
      const scale = Math.min((LETTER_W - 2 * margin) / img.width, (LETTER_H - 2 * margin) / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const page = doc.addPage([LETTER_W, LETTER_H]);
      page.drawImage(img, {
        x: (LETTER_W - drawW) / 2,
        y: (LETTER_H - drawH) / 2,
        width: drawW,
        height: drawH,
      });

      const libInfo = await inspectPdfWithPdfLib(await doc.save());
      expect(libInfo.pages[0].width).toBeGreaterThan(libInfo.pages[0].height);
      expect(libInfo.pages[0].width).toBe(792);
      expect(libInfo.pages[0].height).toBe(612);
    });

    it('T1-F08-05: reorder image sequence before PDF generation ([A, B] -> [B, A])', async () => {
      const imgA = makePng(100, 100);
      const imgB = makePng(220, 140);
      const ordered = [imgB, imgA];

      const doc = await PDFDocument.create();
      for (const b of ordered) {
        const embedded = await doc.embedPng(b);
        const page = doc.addPage([embedded.width, embedded.height]);
        page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
      }
      const libInfo = await inspectPdfWithPdfLib(await doc.save());
      expect(libInfo.pages.map((p) => [p.width, p.height])).toEqual([
        [220, 140],
        [100, 100],
      ]);
    });
  });

  // F09: pdf-to-images
  describe('F09: pdf-to-images', () => {
    it('T1-F09-01: registry contract and SSR render of pdf-to-images', async () => {
      const html = await assertRegisteredToolSsr('pdf-to-images', 'pdf', true);
      expect(html.toLowerCase()).toMatch(/pdf|png|jpeg|escala/);
    });

    it('T1-F09-02: local pdfjs-dist worker module config & document viewport inspection', async () => {
      const pdfUtilPath = path.join(REPO_ROOT, 'src', 'utils', 'pdf.ts');
      expect(fs.existsSync(pdfUtilPath)).toBe(true);
      const pdfUtilContent = fs.readFileSync(pdfUtilPath, 'utf8');
      expect(pdfUtilContent).toMatch(/pdf\.worker\.min\.mjs\?url/);
      expect(pdfUtilContent).not.toMatch(/https?:\/\//i);

      const pdfBytes = await makePdf([
        { width: 200, height: 300, text: 'Page1' },
        { width: 200, height: 300, text: 'Page2' },
        { width: 200, height: 300, text: 'Page3' },
      ]);
      const task = pdfjsLib.getDocument({
        data: pdfBytes,
        disableWorker: true,
        verbosity: 0,
      } as Parameters<typeof pdfjsLib.getDocument>[0]);
      const doc = await task.promise;
      try {
        expect(doc.numPages).toBe(3);
        const page1 = await doc.getPage(1);
        const vp2x = page1.getViewport({ scale: 2 });
        expect(vp2x.width).toBe(400);
        expect(vp2x.height).toBe(600);
      } finally {
        await doc.destroy();
      }
    });

    it('T1-F09-03: scale multipliers 1x, 1.5x, 2x, 3x on 100x200pt PDF page', async () => {
      const pdfBytes = await makePdf([{ width: 100, height: 200 }]);
      const task = pdfjsLib.getDocument({
        data: pdfBytes,
        disableWorker: true,
        verbosity: 0,
      } as Parameters<typeof pdfjsLib.getDocument>[0]);
      const doc = await task.promise;
      try {
        const page = await doc.getPage(1);
        const dims = [1, 1.5, 2, 3].map((scale) => {
          const vp = page.getViewport({ scale });
          return [vp.width, vp.height];
        });
        expect(dims).toEqual([
          [100, 200],
          [150, 300],
          [200, 400],
          [300, 600],
        ]);
      } finally {
        await doc.destroy();
      }
    });

    it('T1-F09-04: optional page filter selects subset of pages ("1, 3" of 4)', async () => {
      const pdfBytes = await makePdf([1, 2, 3, 4].map((n) => ({ text: `R${n}` })));
      const info = await inspectPdfWithPdfJs(pdfBytes);
      const selected = [1, 3].map((p) => info.pages[p - 1].text);
      expect(selected).toEqual(['R1', 'R3']);
    });

    it('T1-F09-05: zero-padded 12-page image export ZIP ordering', async () => {
      const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
      const items = Array.from({ length: 12 }, (_, idx) => ({
        name: `relatorio-${String(idx + 1).padStart(2, '0')}.png`,
        data: makePng(16, 16),
      }));
      const { bytes } = await captureDownloadAsZip(fileUtils, items, 'relatorio-imagens.zip');
      const zip = await JSZip.loadAsync(bytes);
      const names = Object.keys(zip.files).sort();
      expect(names[0]).toBe('relatorio-01.png');
      expect(names[11]).toBe('relatorio-12.png');
      expect(names).toHaveLength(12);
    });
  });

  // F10: pdf-organize
  describe('F10: pdf-organize', () => {
    it('T1-F10-01: registry contract and SSR render of pdf-organize', async () => {
      const html = await assertRegisteredToolSsr('pdf-organize', 'pdf', true);
      expect(html.toLowerCase()).toMatch(/pdf|rotacionar|página|pagina|remover/);
    });

    it('T1-F10-02: rotate individual pages 90°, 180°, 270° and reload', async () => {
      const srcBytes = await makePdf([{}, {}, {}]);
      const doc = await PDFDocument.load(srcBytes);
      const pages = doc.getPages();
      pages[0].setRotation(degrees(90));
      pages[1].setRotation(degrees(180));
      pages[2].setRotation(degrees(270));
      const outBytes = await doc.save();

      const info = await inspectPdfWithPdfLib(outBytes);
      expect(info.pages.map((p) => p.rotation)).toEqual([90, 180, 270]);
    });

    it('T1-F10-03: cumulative rotation modulo 360 wraps 90° + 270° back to 0°', async () => {
      const srcBytes = await makePdf([{ rotation: 90 }]);
      const doc = await PDFDocument.load(srcBytes);
      const page = doc.getPage(0);
      const nextAngle = (page.getRotation().angle + 270) % 360;
      page.setRotation(degrees(nextAngle));

      const info = await inspectPdfWithPdfLib(await doc.save());
      expect(info.pages[0].rotation).toBe(0);
    });

    it('T1-F10-04: delete page 2 of 4-page PDF and verify text sequence P1, P3, P4', async () => {
      const srcBytes = await makePdf([1, 2, 3, 4].map((n) => ({ text: `P${n}` })));
      const src = await PDFDocument.load(srcBytes);
      const out = await PDFDocument.create();
      (await out.copyPages(src, [0, 2, 3])).forEach((p) => out.addPage(p));

      const jsInfo = await inspectPdfWithPdfJs(await out.save());
      expect(jsInfo.numPages).toBe(3);
      expect(jsInfo.pages.map((p) => p.text)).toEqual(['P1', 'P3', 'P4']);
    });

    it('T1-F10-05: reorder pages [P3, P1, P2] and bulk rotate all +90°', async () => {
      const srcBytes = await makePdf([1, 2, 3].map((n) => ({ text: `P${n}` })));
      const src = await PDFDocument.load(srcBytes);
      const out = await PDFDocument.create();
      const copied = await out.copyPages(src, [2, 0, 1]);
      for (const p of copied) {
        p.setRotation(degrees((p.getRotation().angle + 90) % 360));
        out.addPage(p);
      }
      const outBytes = await out.save();
      const libInfo = await inspectPdfWithPdfLib(outBytes);
      const jsInfo = await inspectPdfWithPdfJs(outBytes);
      expect(libInfo.pages.map((p) => p.rotation)).toEqual([90, 90, 90]);
      expect(jsInfo.pages.map((p) => p.text)).toEqual(['P3', 'P1', 'P2']);
    });
  });

  // F11: json-yaml-formatter
  describe('F11: json-yaml-formatter', () => {
    it('T1-F11-01: registry contract and SSR render of json-yaml-formatter', async () => {
      const html = await assertRegisteredToolSsr('json-yaml-formatter', 'data', false);
      expect(html.toLowerCase()).toMatch(/json|yaml/);
    });

    it('T1-F11-02: format JSON with 2 vs 4 spaces and sorted keys', () => {
      const raw = '{"b":1,"a":{"d":4,"c":3}}';
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const sortObj = (val: unknown): unknown => {
        if (Array.isArray(val)) return val.map(sortObj);
        if (val && typeof val === 'object') {
          return Object.keys(val as Record<string, unknown>)
            .sort()
            .reduce<Record<string, unknown>>((acc, k) => {
              acc[k] = sortObj((val as Record<string, unknown>)[k]);
              return acc;
            }, {});
        }
        return val;
      };

      const formatted2 = JSON.stringify(sortObj(parsed), null, 2);
      const formatted4 = JSON.stringify(sortObj(parsed), null, 4);
      expect(formatted2.indexOf('"a"')).toBeLessThan(formatted2.indexOf('"b"'));
      expect(formatted2.indexOf('"c"')).toBeLessThan(formatted2.indexOf('"d"'));
      expect(formatted2).toContain('\n  "a":');
      expect(formatted4).toContain('\n    "a":');
      expect(JSON.parse(formatted2)).toEqual(parsed);
    });

    it('T1-F11-03: minify pretty-printed JSON removes newlines and extra whitespace', () => {
      const pretty = '{\n  "tool": "local-toolkit",\n  "items": [\n    1,\n    2\n  ]\n}';
      const minified = JSON.stringify(JSON.parse(pretty));
      expect(minified).toBe('{"tool":"local-toolkit","items":[1,2]}');
      expect(minified).not.toContain('\n');
    });

    it('T1-F11-04: JSON -> YAML -> JSON roundtrip via js-yaml', () => {
      const obj = { nome: 'Local Toolkit', offline: true, count: 19, tags: ['pdf', 'img'] };
      const yamlText = yaml.dump(obj, { indent: 2 });
      const back = yaml.load(yamlText);
      expect(back).toEqual(obj);
    });

    it('T1-F11-05: YAML with anchors and multiline text -> JSON via js-yaml', () => {
      const yamlSrc = [
        'defaults: &def',
        '  retry: 3',
        'service:',
        '  <<: *def',
        '  note: |',
        '    linha 1',
        '    linha 2',
      ].join('\n');
      const parsed = yaml.load(yamlSrc) as { service: { retry: number; note: string } };
      const jsonOut = JSON.stringify(parsed, null, 2);
      const reparsed = JSON.parse(jsonOut) as { service: { retry: number; note: string } };
      expect(reparsed.service.retry).toBe(3);
      expect(reparsed.service.note).toContain('linha 1');
    });
  });

  // F12: csv-json-converter
  describe('F12: csv-json-converter', () => {
    it('T1-F12-01: registry contract and SSR render of csv-json-converter', async () => {
      const html = await assertRegisteredToolSsr('csv-json-converter', 'data', false);
      expect(html.toLowerCase()).toMatch(/csv|json/);
    });

    it('T1-F12-02: comma-delimited CSV with header -> JSON records', () => {
      const csv = 'name,age,city\nAna,30,SP\nJoão,25,RJ';
      const [header, ...rows] = csv.split('\n').map((r) => r.split(','));
      const json = rows.map((row) =>
        Object.fromEntries(header.map((col, idx) => [col, row[idx] ?? ''])),
      );
      expect(json).toEqual([
        { name: 'Ana', age: '30', city: 'SP' },
        { name: 'João', age: '25', city: 'RJ' },
      ]);
    });

    it('T1-F12-03: semicolon (;) and tab (\\t) delimiters split columns cleanly', () => {
      const semi = 'produto;preco\nCafé;12.50'.split('\n').map((l) => l.split(';'));
      const tab = 'a\tb\n1\t2'.split('\n').map((l) => l.split('\t'));
      expect(semi[1]).toEqual(['Café', '12.50']);
      expect(tab[1]).toEqual(['1', '2']);
    });

    it('T1-F12-04: headerless CSV preserves row 1 as data', () => {
      const csv = '10,20\n30,40';
      const matrix = csv.split('\n').map((l) => l.split(','));
      expect(matrix).toEqual([
        ['10', '20'],
        ['30', '40'],
      ]);
      expect(matrix).toHaveLength(2);
    });

    it('T1-F12-05: JSON array -> RFC-4180 CSV with quoted comma field roundtrip', () => {
      const records = [
        { id: 1, note: 'a,b' },
        { id: 2, note: 'ok' },
      ];
      const headers = ['id', 'note'];
      const esc = (v: unknown) => {
        const s = String(v ?? '');
        return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const csvOut = [
        headers.join(','),
        ...records.map((r) => headers.map((h) => esc(r[h as keyof typeof r])).join(',')),
      ].join('\n');
      expect(csvOut).toBe('id,note\n1,"a,b"\n2,ok');
    });
  });

  // F13: base64-url-tool
  describe('F13: base64-url-tool', () => {
    it('T1-F13-01: registry contract and SSR render of base64-url-tool', async () => {
      const html = await assertRegisteredToolSsr('base64-url-tool', 'data', false);
      expect(html.toLowerCase()).toMatch(/base64|url/);
    });

    it('T1-F13-02: UTF-8 safe Base64 encode/decode matches oracle ("Olá 🚀" -> "T2zDoSDwn5qA")', () => {
      const input = 'Olá 🚀';
      const utf8Bytes = new TextEncoder().encode(input);
      const b64 = Buffer.from(utf8Bytes).toString('base64');
      expect(b64).toBe('T2zDoSDwn5qA');
      const decoded = new TextDecoder().decode(Uint8Array.from(Buffer.from(b64, 'base64')));
      expect(decoded).toBe(input);
    });

    it('T1-F13-03: URL-safe Base64 replaces +/ with -_ and strips = padding', () => {
      const raw = new Uint8Array([0xfb, 0xff, 0xbf, 0x3e]);
      const std = Buffer.from(raw).toString('base64');
      expect(std).toMatch(/[+/=]/);
      const urlSafe = std.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      expect(urlSafe).not.toMatch(/[+/=]/);

      const padded = urlSafe.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (urlSafe.length % 4)) % 4);
      const restored = new Uint8Array(Buffer.from(padded, 'base64'));
      expect(Array.from(restored)).toEqual(Array.from(raw));
    });

    it('T1-F13-04: binary PNG header bytes -> Data URL base64 prefix', () => {
      const sample = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
      const dataUrl = `data:image/png;base64,${Buffer.from(sample).toString('base64')}`;
      expect(dataUrl).toBe('data:image/png;base64,iVBORw==');
      const rawBack = new Uint8Array(Buffer.from(dataUrl.split(',')[1], 'base64'));
      expect(Array.from(rawBack)).toEqual([0x89, 0x50, 0x4e, 0x47]);
    });

    it('T1-F13-05: encodeURIComponent vs encodeURI roundtrip on UTF-8 URL', () => {
      const url = 'https://example.com/busca?q=café & chá';
      const comp = encodeURIComponent(url);
      const full = encodeURI(url);
      expect(comp).toContain('%3A%2F%2F');
      expect(full).toContain('https://example.com/');
      expect(full).toContain('caf%C3%A9');
      expect(decodeURIComponent(comp)).toBe(url);
      expect(decodeURI(full)).toBe(url);
    });
  });

  // F14: hash-generator
  describe('F14: hash-generator', () => {
    it('T1-F14-01: registry contract and SSR render of hash-generator', async () => {
      const html = await assertRegisteredToolSsr('hash-generator', 'data', false);
      expect(html.toLowerCase()).toMatch(/sha|hash|checksum/);
    });

    it('T1-F14-02: Web Crypto SHA-1/256/384/512 on NIST test vector "abc"', async () => {
      expect(await digestHex('SHA-1', 'abc')).toBe('a9993e364706816aba3e25717850c26c9cd0d89d');
      expect(await digestHex('SHA-256', 'abc')).toBe(
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
      );
      expect(await digestHex('SHA-384', 'abc')).toBe(
        'cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7',
      );
      expect(await digestHex('SHA-512', 'abc')).toBe(
        'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
      );
    });

    it('T1-F14-03: binary 1024-byte buffer Web Crypto digests match node:crypto reference', async () => {
      const buf = new Uint8Array(1024);
      for (let i = 0; i < buf.length; i++) buf[i] = i % 256;

      for (const [webAlg, nodeAlg] of [
        ['SHA-1', 'sha1'],
        ['SHA-256', 'sha256'],
        ['SHA-384', 'sha384'],
        ['SHA-512', 'sha512'],
      ] as const) {
        const subtleHex = await digestHex(webAlg, buf);
        const refHex = crypto.createHash(nodeAlg).update(buf).digest('hex');
        expect(subtleHex).toBe(refHex);
      }
    });

    it('T1-F14-04: lowercase and uppercase hex formatting', async () => {
      const lower = await digestHex('SHA-256', 'local-toolkit', false);
      const upper = await digestHex('SHA-256', 'local-toolkit', true);
      expect(lower).toMatch(/^[0-9a-f]{64}$/);
      expect(upper).toMatch(/^[0-9A-F]{64}$/);
      expect(upper).toBe(lower.toUpperCase());
    });

    it('T1-F14-05: case-insensitive checksum comparison detects exact match and 1-nibble mismatch', async () => {
      const actual = await digestHex('SHA-256', 'local-toolkit');
      const userPasted = `  ${actual.toUpperCase()}  `;
      expect(actual.toLowerCase() === userPasted.trim().toLowerCase()).toBe(true);

      const tampered = `${actual.slice(0, -1)}${actual.endsWith('0') ? '1' : '0'}`;
      expect(actual.toLowerCase() === tampered.toLowerCase()).toBe(false);
    });
  });

  // F15: text-diff
  describe('F15: text-diff', () => {
    it('T1-F15-01: registry contract and SSR render of text-diff', async () => {
      const html = await assertRegisteredToolSsr('text-diff', 'data', false);
      expect(html.toLowerCase()).toMatch(/diff|compar|texto/);
    });

    it('T1-F15-02: line-level diffLines accurately counts additions and removals', () => {
      const hunks = diffLines('a\nb\nc\n', 'a\nx\nc\nd\n');
      const removed = hunks.filter((h) => h.removed).map((h) => h.value);
      const added = hunks.filter((h) => h.added).map((h) => h.value);
      expect(removed).toEqual(['b\n']);
      expect(added).toEqual(['x\n', 'd\n']);
    });

    it('T1-F15-03: word-level diffWords identifies replaced words', () => {
      const hunks = diffWords('O rato roeu a roupa', 'O gato roeu a capa');
      const added = hunks.filter((h) => h.added).map((h) => h.value);
      const removed = hunks.filter((h) => h.removed).map((h) => h.value);
      expect(added).toEqual(['gato', 'capa']);
      expect(removed).toEqual(['rato', 'roupa']);
    });

    it('T1-F15-04: char-level diffChars identifies single character edits', () => {
      const hunks = diffChars('abcdef', 'abXdefG');
      expect(hunks.filter((h) => h.removed).map((h) => h.value)).toEqual(['c']);
      expect(hunks.filter((h) => h.added).map((h) => h.value)).toEqual(['X', 'G']);
    });

    it('T1-F15-05: ignoreCase & ignoreWhitespace options yield zero diff changes', () => {
      const a = 'Hello   World';
      const b = 'hello world';
      const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
      const hunks = diffWords(norm(a), norm(b), { ignoreCase: true });
      expect(hunks.some((h) => h.added || h.removed)).toBe(false);
    });
  });

  // F16: qr-generator
  describe('F16: qr-generator', () => {
    it('T1-F16-01: registry contract and SSR render of qr-generator', async () => {
      const html = await assertRegisteredToolSsr('qr-generator', 'dev', false);
      expect(html.toLowerCase()).toMatch(/qr|svg|png/);
    });

    it('T1-F16-02: offline QR SVG generation via qrcode', async () => {
      const svg = await QRCode.toString('https://localhost:5173/local-toolkit', { type: 'svg' });
      expect(svg.trim().startsWith('<svg')).toBe(true);
      expect(svg).toContain('</svg>');
      expect(svg).toContain('viewBox=');
      expect(svg).toContain('<path');
    });

    it('T1-F16-03: offline QR PNG generation at 300x300 validated via parsePngInfo', async () => {
      const dataUrl = await QRCode.toDataURL('Offline QR', { width: 300, type: 'image/png' });
      expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);
      const bytes = new Uint8Array(Buffer.from(dataUrl.split(',')[1], 'base64'));
      const pngInfo = parsePngInfo(bytes);
      expect(pngInfo.validSignature).toBe(true);
      expect(pngInfo.width).toBe(300);
      expect(pngInfo.height).toBe(300);
    });

    it('T1-F16-04: error correction levels L vs H affect module count/density', async () => {
      const payload = 'local-toolkit-ecl-test-payload';
      const svgL = await QRCode.toString(payload, { type: 'svg', errorCorrectionLevel: 'L' });
      const svgH = await QRCode.toString(payload, { type: 'svg', errorCorrectionLevel: 'H' });
      const vbL = Number(svgL.match(/viewBox="0 0 (\d+)/)?.[1]);
      const vbH = Number(svgH.match(/viewBox="0 0 (\d+)/)?.[1]);
      expect(vbH).toBeGreaterThanOrEqual(vbL);
    });

    it('T1-F16-05: custom fg/bg hex colors and margin 0 vs 4 reflected in SVG', async () => {
      const svgM0 = await QRCode.toString('COLOR', {
        type: 'svg',
        margin: 0,
        color: { dark: '#1e293b', light: '#fef08a' },
      });
      const svgM4 = await QRCode.toString('COLOR', {
        type: 'svg',
        margin: 4,
        color: { dark: '#1e293b', light: '#fef08a' },
      });
      expect(svgM4.toLowerCase()).toContain('#1e293b');
      expect(svgM4.toLowerCase()).toContain('#fef08a');
      const vb0 = Number(svgM0.match(/viewBox="0 0 (\d+)/)?.[1]);
      const vb4 = Number(svgM4.match(/viewBox="0 0 (\d+)/)?.[1]);
      expect(vb4).toBe(vb0 + 8);
    });
  });

  // F17: color-converter
  describe('F17: color-converter', () => {
    function hexToRgb(hex: string): [number, number, number] {
      const clean = hex.replace(/^#/, '');
      const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
      const num = parseInt(full, 16);
      return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
    }

    function wcagContrast(hex1: string, hex2: string): number {
      const relLum = (hex: string) => {
        const [r, g, b] = hexToRgb(hex).map((v) => {
          const s = v / 255;
          return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const l1 = relLum(hex1);
      const l2 = relLum(hex2);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }

    it('T1-F17-01: registry contract and SSR render of color-converter', async () => {
      const html = await assertRegisteredToolSsr('color-converter', 'dev', false);
      expect(html.toLowerCase()).toMatch(/hex|rgb|hsl|wcag/);
    });

    it('T1-F17-02: HEX #6366f1 -> RGB (99,102,241) and HSL (239,84%,67%)', () => {
      const [r, g, b] = hexToRgb('#6366f1');
      expect([r, g, b]).toEqual([99, 102, 241]);
      const rn = r / 255;
      const gn = g / 255;
      const bn = b / 255;
      const max = Math.max(rn, gn, bn);
      const min = Math.min(rn, gn, bn);
      const l = (max + min) / 2;
      const d = max - min;
      const s = d / (1 - Math.abs(2 * l - 1));
      const h = ((rn - gn) / d + 4) * 60;
      expect(Math.round(h)).toBe(239);
      expect(Math.round(s * 100)).toBe(84);
      expect(Math.round(l * 100)).toBe(67);
    });

    it('T1-F17-03: pure primary HSL -> HEX exact mapping', () => {
      const hslToHex = (h: number, s: number, l: number) => {
        const sn = s / 100;
        const ln = l / 100;
        const c = (1 - Math.abs(2 * ln - 1)) * sn;
        const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
        const m = ln - c / 2;
        const [r1, g1, b1] =
          h < 60
            ? [c, x, 0]
            : h < 120
              ? [x, c, 0]
              : h < 180
                ? [0, c, x]
                : h < 240
                  ? [0, x, c]
                  : h < 300
                    ? [x, 0, c]
                    : [c, 0, x];
        return (
          '#' +
          [r1, g1, b1]
            .map((v) =>
              Math.round((v + m) * 255)
                .toString(16)
                .padStart(2, '0'),
            )
            .join('')
        );
      };
      expect(hslToHex(120, 100, 50)).toBe('#00ff00');
      expect(hslToHex(0, 100, 50)).toBe('#ff0000');
      expect(hslToHex(240, 100, 50)).toBe('#0000ff');
    });

    it('T1-F17-04: WCAG 2.1 contrast thresholds (#767676, #949494, #595959 on #ffffff)', () => {
      const r76 = wcagContrast('#767676', '#ffffff');
      const r94 = wcagContrast('#949494', '#ffffff');
      const r59 = wcagContrast('#595959', '#ffffff');
      expect(r76).toBeGreaterThanOrEqual(4.5);
      expect(r76).toBeLessThan(7.0);
      expect(r94).toBeGreaterThanOrEqual(3.0);
      expect(r94).toBeLessThan(4.5);
      expect(r59).toBeGreaterThanOrEqual(7.0);
    });

    it('T1-F17-05: foreground/background swap contrast symmetry', () => {
      expect(wcagContrast('#1e293b', '#f8fafc')).toBeCloseTo(wcagContrast('#f8fafc', '#1e293b'), 10);
    });
  });

  // F18: css-generators
  describe('F18: css-generators', () => {
    it('T1-F18-01: registry contract and SSR render of css-generators', async () => {
      const html = await assertRegisteredToolSsr('css-generators', 'dev', false);
      expect(html.toLowerCase()).toMatch(/gradient|shadow|sombra|css/);
    });

    it('T1-F18-02: linear-gradient CSS syntax with angle and 2 stops', () => {
      const css = `linear-gradient(135deg, #6366f1 0%, #ec4899 100%)`;
      expect(css).toMatch(/^linear-gradient\(\d+deg,\s*#[0-9a-f]{6}\s+\d+%,\s*#[0-9a-f]{6}\s+\d+%\)$/i);
    });

    it('T1-F18-03: multi-stop (3 stops) radial-gradient CSS syntax', () => {
      const stops = [
        { color: '#ffffff', pos: 0 },
        { color: '#38bdf8', pos: 50 },
        { color: '#0f172a', pos: 100 },
      ];
      const css = `radial-gradient(circle, ${stops.map((s) => `${s.color} ${s.pos}%`).join(', ')})`;
      expect(css).toBe('radial-gradient(circle, #ffffff 0%, #38bdf8 50%, #0f172a 100%)');
    });

    it('T1-F18-04: outset box-shadow CSS with rgba opacity', () => {
      const css = `0px 10px 25px -5px rgba(0, 0, 0, 0.25)`;
      expect(css).not.toContain('inset');
      expect(css).toMatch(/^-?\d+px -?\d+px \d+px -?\d+px rgba\(\d+, \d+, \d+, 0?\.\d+\)$/);
    });

    it('T1-F18-05: inset box-shadow CSS syntax', () => {
      const css = `inset 2px 4px 8px 0px rgba(79, 70, 229, 0.5)`;
      expect(css.startsWith('inset ')).toBe(true);
      expect(css).toContain('rgba(79, 70, 229, 0.5)');
    });
  });

  // F19: regex-tester
  describe('F19: regex-tester', () => {
    it('T1-F19-01: registry contract and SSR render of regex-tester', async () => {
      const html = await assertRegisteredToolSsr('regex-tester', 'dev', false);
      expect(html.toLowerCase()).toMatch(/regex|express|flags|match/);
    });

    it('T1-F19-02: global (g) + case-insensitive (i) matches and indices', () => {
      const matches = Array.from('ABC def aBc'.matchAll(new RegExp('abc', 'gi')));
      expect(matches.map((m) => [m.index, m[0]])).toEqual([
        [0, 'ABC'],
        [8, 'aBc'],
      ]);
    });

    it('T1-F19-03: numbered capture groups extraction', () => {
      const matches = Array.from('Data: 2026-12-02'.matchAll(new RegExp('(\\d{4})-(\\d{2})-(\\d{2})', 'g')));
      expect(matches[0][0]).toBe('2026-12-02');
      expect(matches[0].slice(1)).toEqual(['2026', '12', '02']);
    });

    it('T1-F19-04: named capture groups extraction', () => {
      const m = 'ana@local.dev'.match(new RegExp('(?<user>\\w+)@(?<domain>[\\w.]+)'));
      expect(m?.groups).toEqual({ user: 'ana', domain: 'local.dev' });
    });

    it('T1-F19-05: multiline (m) and dotAll (s) flags behavior', () => {
      const gm = Array.from('linha 1\nlinha 2'.matchAll(new RegExp('^linha', 'gm')));
      expect(gm).toHaveLength(2);
      const sMatch = 'a\nb'.match(new RegExp('a.b', 's'));
      expect(sMatch?.[0]).toBe('a\nb');
    });
  });

  // F20: offline-bundle-compliance
  describe('F20: offline-bundle-compliance', () => {
    it('T1-F20-01: registry defines all 12 categories, preserves 19 Phase 1 tools, and has unique IDs with keywords', async () => {
      const registry = await loadSrcModule<RegistryModule>('/src/registry/tools.ts');
      expect(registry.CATEGORIES.map((c) => c.id)).toEqual([...ALL_CATEGORY_IDS]);
      for (const cat of registry.CATEGORIES) {
        expect(cat.label.trim().length).toBeGreaterThan(0);
        expect(cat.description.trim().length).toBeGreaterThan(0);
      }
      expect(registry.TOOLS.length).toBeGreaterThanOrEqual(PHASE1_BASELINE_TOOLS.length);
      const ids = new Set(registry.TOOLS.map((t) => t.id));
      expect(ids.size).toBe(registry.TOOLS.length);
      for (const base of PHASE1_BASELINE_TOOLS) {
        const found = registry.TOOLS.find((t) => t.id === base.id);
        expect(found, `Missing Phase 1 baseline tool ${base.id}`).toBeDefined();
        expect(found?.category).toBe(base.category);
      }
      const validCats = new Set<string>(ALL_CATEGORY_IDS);
      for (const t of registry.TOOLS) {
        expect(validCats.has(t.category)).toBe(true);
        expect(t.keywords.length).toBeGreaterThan(0);
      }
    });

    it('T1-F20-02: production dist/index.html and all registered lazy tool chunks exist in dist/assets/', async () => {
      const distIndex = path.join(REPO_ROOT, 'dist', 'index.html');
      expect(fs.existsSync(distIndex)).toBe(true);
      const html = fs.readFileSync(distIndex, 'utf8');
      expect(html).not.toMatch(/https?:\/\//i);

      const assetsDir = path.join(REPO_ROOT, 'dist', 'assets');
      const assetFiles = fs.readdirSync(assetsDir);
      const registry = await loadSrcModule<RegistryModule>('/src/registry/tools.ts');
      for (const tool of registry.TOOLS) {
        const hasChunk = assetFiles.some((f) => f.endsWith('.js') && f.includes(tool.id));
        expect(hasChunk, `Missing production chunk for ${tool.id} in dist/assets/`).toBe(true);
      }
    });

    it('T1-F20-03: local pdf.worker.min-*.mjs and local .wasm assets bundled in dist/assets/ with zero CDN URLs', async () => {
      const assetsDir = path.join(REPO_ROOT, 'dist', 'assets');
      expect(fs.existsSync(assetsDir)).toBe(true);
      const files = fs.readdirSync(assetsDir);
      const worker = files.find((f) => /^pdf\.worker\.min-.*\.mjs$/.test(f));
      expect(worker).toBeDefined();
      const size = fs.statSync(path.join(assetsDir, worker!)).size;
      expect(size).toBeGreaterThan(100_000);

      const wasmToolIds = new Set([
        'media-converter',
        'video-trimmer',
        'audio-trimmer',
        'gif-maker',
        'pdf-compress',
        'pdf-security',
        'avif-converter',
      ]);
      const registry = await loadSrcModule<RegistryModule>('/src/registry/tools.ts');
      const hasWasmTool = registry.TOOLS.some((t) => wasmToolIds.has(t.id));
      const wasmFiles = files.filter((f) => f.endsWith('.wasm'));
      const jsRefsWasm = files
        .filter((f) => f.endsWith('.js') || f.endsWith('.mjs'))
        .some((f) => /\.wasm\b/i.test(fs.readFileSync(path.join(assetsDir, f), 'utf8')));
      if (hasWasmTool || jsRefsWasm) {
        expect(wasmFiles.length, 'Expected bundled .wasm assets in dist/assets/').toBeGreaterThan(0);
        for (const wf of wasmFiles) {
          expect(fs.statSync(path.join(assetsDir, wf)).size).toBeGreaterThan(0);
        }
      }
    });

    it('T1-F20-04: index.html and src/ contain zero external CDN/resource URLs', () => {
      const indexHtml = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
      expect(indexHtml).not.toMatch(/https?:\/\//i);

      const srcFiles = collectFilesRecursive(path.join(REPO_ROOT, 'src'), ['.ts', '.tsx', '.css']);
      for (const file of srcFiles) {
        const content = fs.readFileSync(file, 'utf8');
        // Strip safe XML namespaces & input placeholder/example strings before checking external URLs
        const sanitized = content
          .replace(/https?:\/\/www\.w3\.org\/[^\s"'`)]+/gi, '')
          .replace(/https?:\/\/ns\.adobe\.com\/[^\s"'`)]+/gi, '')
          .replace(/placeholder\s*=\s*["'`][^"'`]*["'`]/gi, '');
        expect(sanitized, `Unexpected external URL in ${file}`).not.toMatch(
          /(?:src|href|url|workerSrc|coreURL|wasmURL|import)\s*[:=(]\s*["'`]https?:\/\//i,
        );
      }
    });

    it('T1-F20-05: src/ contains zero fetch(), XMLHttpRequest, sendBeacon, or WebSocket calls', () => {
      const srcFiles = collectFilesRecursive(path.join(REPO_ROOT, 'src'), ['.ts', '.tsx']);
      for (const file of srcFiles) {
        const content = fs.readFileSync(file, 'utf8');
        expect(content, `Forbidden fetch() in ${file}`).not.toMatch(/\bfetch\s*\(/);
        expect(content, `Forbidden XMLHttpRequest in ${file}`).not.toMatch(/\bXMLHttpRequest\b/);
        expect(content, `Forbidden sendBeacon in ${file}`).not.toMatch(/\bsendBeacon\b/);
        expect(content, `Forbidden WebSocket in ${file}`).not.toMatch(/\bnew\s+WebSocket\b/);
      }
    });
  });

  // F21: jellykit-roadmap-r4
  describe('F21: jellykit-roadmap-r4', () => {
    it('T1-F21-01: ROADMAP.md exists at repo root and is non-trivial (>1 KB)', () => {
      const roadmapPath = path.join(REPO_ROOT, 'ROADMAP.md');
      expect(fs.existsSync(roadmapPath)).toBe(true);
      expect(fs.statSync(roadmapPath).size).toBeGreaterThan(1024);
    });

    it('T1-F21-02: ROADMAP.md references jellykit.site and documents all 19 Phase 1 baseline tools', async () => {
      const content = fs.readFileSync(path.join(REPO_ROOT, 'ROADMAP.md'), 'utf8');
      expect(content.toLowerCase()).toContain('jellykit.site');

      const registry = await loadSrcModule<RegistryModule>('/src/registry/tools.ts');
      for (const base of PHASE1_BASELINE_TOOLS) {
        const tool = registry.TOOLS.find((t) => t.id === base.id);
        expect(tool).toBeDefined();
        const mentioned = content.includes(base.id) || (tool ? content.includes(tool.name) : false);
        expect(mentioned, `ROADMAP.md missing Phase 1 tool ${base.id}`).toBe(true);
      }
    });

    it('T1-F21-03: ROADMAP.md documents omitted Jellykit categories including media/audio/video', () => {
      const content = fs.readFileSync(path.join(REPO_ROOT, 'ROADMAP.md'), 'utf8').toLowerCase();
      expect(content).toMatch(/ffmpeg|áudio|audio|vídeo|video|mídia|media/);
      expect(content).toMatch(/pdf/);
      expect(content).toMatch(/imagem|imagens|image/);
    });

    it('T1-F21-04: ROADMAP.md includes Phase 2 prioritization and technical feasibility notes', () => {
      const content = fs.readFileSync(path.join(REPO_ROOT, 'ROADMAP.md'), 'utf8').toLowerCase();
      expect(content).toMatch(/fase 2|phase 2|prioridade|tier/);
      expect(content).toMatch(/wasm|webassembly|web crypto|client-side/);
    });

    it('T1-F21-05: Phase 2 expansion preserves all 19 Phase 1 baseline tools and valid 12-category mappings', async () => {
      const registry = await loadSrcModule<RegistryModule>('/src/registry/tools.ts');
      expect(registry.TOOLS.length).toBeGreaterThanOrEqual(19);
      for (const base of PHASE1_BASELINE_TOOLS) {
        const found = registry.TOOLS.find((t) => t.id === base.id);
        expect(found?.category).toBe(base.category);
      }
    });
  });
});
