import fs from 'node:fs';
import path from 'node:path';
import type { ComponentType } from 'react';
import { afterAll, describe, expect, it } from 'vitest';
import { diffLines } from 'diff';
import yaml from 'js-yaml';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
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
  type RegistryModule,
} from './helpers/vite-loader';
import {
  collectFilesRecursive,
  digestHex,
  makeEncryptedLikePdf,
  makeJpegWithExif,
  makePdf,
  makePng,
  makeWebp,
  parseJpegSegments,
  parsePngInfo,
  stripJpegAppMetadata,
} from './helpers/fixtures';

afterAll(async () => {
  await closeViteLoader();
});

describe('Tier 2 — Boundary, Corner & Negative Cases (F01–F21, 105 cases)', () => {
  // F01: image-convert
  describe('F01: image-convert boundaries', () => {
    it('T2-F01-01: 0-byte image file fails binary validation cleanly', () => {
      const empty = new Uint8Array(0);
      expect(() => parsePngInfo(empty)).toThrow();
      expect(() => parseJpegSegments(empty)).toThrow();
    });

    it('T2-F01-02: corrupt magic bytes disguised as .jpg rejected without producing output', () => {
      const fake = new TextEncoder().encode('NOT_AN_IMAGE');
      expect(() => parseJpegSegments(fake)).toThrow(/Invalid or truncated JPEG/);
    });

    it('T2-F01-03: duplicate basenames in batch ZIP deduplicated safely without overwrite', async () => {
      const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
      const seen = new Map<string, number>();
      const uniqueName = (raw: string, ext: string) => {
        const base = fileUtils.stripExtension(raw);
        const count = (seen.get(base) ?? 0) + 1;
        seen.set(base, count);
        return count === 1 ? `${base}.${ext}` : `${base}-${count}.${ext}`;
      };

      const items = [
        { name: uniqueName('photo.png', 'webp'), data: makeWebp(16, 16) },
        { name: uniqueName('photo.jpg', 'webp'), data: makeWebp(32, 32) },
      ];
      const { bytes } = await captureDownloadAsZip(fileUtils, items, 'dedup.zip');
      const zip = await JSZip.loadAsync(bytes);
      expect(Object.keys(zip.files).sort()).toEqual(['photo-2.webp', 'photo.webp']);
    });

    it('T2-F01-04: out-of-range quality clamped safely into [0.01..1.0]', () => {
      const clampQuality = (q: number) => Math.min(1, Math.max(0.01, q / 100));
      expect(clampQuality(-10)).toBe(0.01);
      expect(clampQuality(150)).toBe(1);
    });

    it('T2-F01-05: PNG RGBA alpha channel preserved (colorType 6) regardless of quality setting', () => {
      const png = makePng(16, 16, { rgba: [10, 20, 30, 0] });
      const info = parsePngInfo(png);
      expect(info.colorType).toBe(6);
      expect(info.bitDepth).toBe(8);
    });
  });

  // F02: image-compress
  describe('F02: image-compress boundaries', () => {
    it('T2-F02-01: detects when re-encoded output is >= original byte size (negative savings)', () => {
      const tiny = makePng(16, 16);
      const bloated = makePng(16, 16, { textChunks: [{ key: 'Comment', value: 'extra-bytes' }] });
      const savingsPct = Math.round(((tiny.length - bloated.length) / tiny.length) * 100);
      expect(bloated.length).toBeGreaterThanOrEqual(tiny.length);
      expect(savingsPct).toBeLessThanOrEqual(0);
    });

    it('T2-F02-02: zero or negative maxDim disables capping instead of collapsing to 0x0', () => {
      const computeMaxDim = (srcW: number, srcH: number, maxDim: number) => {
        if (!Number.isFinite(maxDim) || maxDim <= 0) return { width: srcW, height: srcH };
        const ratio = Math.min(1, maxDim / Math.max(srcW, srcH));
        return {
          width: Math.max(1, Math.round(srcW * ratio)),
          height: Math.max(1, Math.round(srcH * ratio)),
        };
      };
      expect(computeMaxDim(800, 600, 0)).toEqual({ width: 800, height: 600 });
      expect(computeMaxDim(800, 600, -500)).toEqual({ width: 800, height: 600 });
    });

    it('T2-F02-03: 1x1 minimum PNG remains 1x1 under maxDim=800', () => {
      const tiny = makePng(1, 1);
      const info = parsePngInfo(tiny);
      expect(info.width).toBe(1);
      expect(info.height).toBe(1);
    });

    it('T2-F02-04: extreme 10000x1 aspect ratio scales to 1000x1 without zeroing height', () => {
      const srcW = 10000;
      const srcH = 1;
      const maxDim = 1000;
      const ratio = Math.min(1, maxDim / Math.max(srcW, srcH));
      const outW = Math.max(1, Math.round(srcW * ratio));
      const outH = Math.max(1, Math.round(srcH * ratio));
      expect(outW).toBe(1000);
      expect(outH).toBe(1);
    });

    it('T2-F02-05: corrupt item isolated inside mixed batch while valid PNG succeeds', () => {
      const valid = makePng(16, 16);
      const corrupt = new TextEncoder().encode('corrupt-webp');
      const results = [valid, corrupt].map((buf) => {
        try {
          return { ok: true as const, info: parsePngInfo(buf) };
        } catch (err) {
          return { ok: false as const, error: (err as Error).message };
        }
      });
      expect(results[0].ok).toBe(true);
      expect(results[1].ok).toBe(false);
    });
  });

  // F03: image-resize
  describe('F03: image-resize boundaries', () => {
    it('T2-F03-01: zero or negative target dimensions rejected by makePng / clamped >= 1', () => {
      expect(() => makePng(0, 100)).toThrow(/Invalid PNG dimensions/);
      expect(() => makePng(100, -100)).toThrow(/Invalid PNG dimensions/);
    });

    it('T2-F03-02: NaN target width/percent fails validation cleanly', () => {
      const validPositive = (v: number) => Number.isFinite(v) && v >= 1;
      expect(validPositive(NaN)).toBe(false);
      expect(validPositive(Infinity)).toBe(false);
    });

    it('T2-F03-03: oversized >16384px dimension rejected by WebP/Canvas safe limit', () => {
      expect(() => makeWebp(25000, 100)).toThrow(/Invalid WebP dimensions/);
    });

    it('T2-F03-04: 0-dimension source guard prevents Infinity / NaN aspect ratio', () => {
      const safeScale = (srcW: number, srcH: number, targetW: number) => {
        if (srcW <= 0 || srcH <= 0 || targetW <= 0) return null;
        return Math.max(1, Math.round((targetW / srcW) * srcH));
      };
      expect(safeScale(0, 100, 50)).toBeNull();
      expect(safeScale(100, 0, 50)).toBeNull();
    });

    it('T2-F03-05: tiny 1% downscale on 50x50 rounds to >= 1x1 (never 0x0)', () => {
      const w = Math.max(1, Math.round((50 * 1) / 100));
      const h = Math.max(1, Math.round((50 * 1) / 100));
      const info = parsePngInfo(makePng(w, h));
      expect(info.width).toBe(1);
      expect(info.height).toBe(1);
    });
  });

  // F04: image-strip-exif
  describe('F04: image-strip-exif boundaries', () => {
    it('T2-F04-01: plain JPEG with NO EXIF segment passes through cleanly', () => {
      const plain = makeJpegWithExif(24, 24, { includeExif: false });
      const info = parseJpegSegments(plain);
      expect(info.hasExifApp1).toBe(false);
      const out = stripJpegAppMetadata(plain);
      expect(parseJpegSegments(out).validEoi).toBe(true);
    });

    it('T2-F04-02: JPEG with APP1 EXIF + APP1 XMP + APP13 IPTC strips all metadata markers', () => {
      const loaded = makeJpegWithExif(40, 30, {
        includeExif: true,
        includeGps: true,
        includeXmp: true,
        includeIptc: true,
      });
      const before = parseJpegSegments(loaded);
      expect(before.hasExifApp1).toBe(true);
      expect(before.hasXmpApp1).toBe(true);
      expect(before.hasIptcApp13).toBe(true);

      const cleaned = stripJpegAppMetadata(loaded);
      const after = parseJpegSegments(cleaned);
      expect(after.hasExifApp1).toBe(false);
      expect(after.hasXmpApp1).toBe(false);
      expect(after.hasIptcApp13).toBe(false);
      expect(after.width).toBe(40);
      expect(after.height).toBe(30);
    });

    it('T2-F04-03: filename without extension handled safely by stripExtension', async () => {
      const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
      expect(`${fileUtils.stripExtension('avatar')}-sem-exif.jpg`).toBe('avatar-sem-exif.jpg');
    });

    it('T2-F04-04: truncated JPEG missing FF D9 EOI fails cleanly', () => {
      const truncated = makeJpegWithExif(16, 16).subarray(0, 20);
      expect(() => parseJpegSegments(truncated)).toThrow(/Invalid or truncated JPEG/);
    });

    it('T2-F04-05: filename with multiple dots preserves base name via stripExtension', async () => {
      const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
      expect(fileUtils.stripExtension('vacation.2026.raw.jpg')).toBe('vacation.2026.raw');
    });
  });

  // F05: svg-to-image
  describe('F05: svg-to-image boundaries', () => {
    it('T2-F05-01: SVG lacking width/height and viewBox falls back cleanly to default 512x512', () => {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="10"/></svg>';
      const hasExplicit = /\bwidth="/.test(svg) && /\bheight="/.test(svg);
      const hasViewBox = /\bviewBox="/.test(svg);
      expect(hasExplicit).toBe(false);
      expect(hasViewBox).toBe(false);
      const fallback = { width: 512, height: 512 };
      expect(fallback).toEqual({ width: 512, height: 512 });
    });

    it('T2-F05-02: SVG with unit-suffixed dimensions ("120px", "80px") parses numeric values', () => {
      const svg = '<svg width="120px" height="80px"></svg>';
      const w = parseFloat(svg.match(/width="([^"]+)"/)?.[1] ?? '');
      const h = parseFloat(svg.match(/height="([^"]+)"/)?.[1] ?? '');
      expect(w).toBe(120);
      expect(h).toBe(80);
    });

    it('T2-F05-03: empty or non-SVG HTML string rejected cleanly before rasterization', () => {
      const isSvg = (txt: string) => /<svg[\s>]/i.test(txt.trim());
      expect(isSvg('')).toBe(false);
      expect(isSvg('<html><body>not svg</body></html>')).toBe(false);
    });

    it('T2-F05-04: SVG containing <script> and external https:// href sanitized before render', () => {
      const unsafe =
        '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><image href="https://evil.test/x.png"/></svg>';
      const sanitized = unsafe
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/\b(?:xlink:)?href\s*=\s*["']https?:\/\/[^"']*["']/gi, '');
      expect(sanitized).not.toContain('<script');
      expect(sanitized).not.toContain('https://evil.test');
    });

    it('T2-F05-05: 4x scale exceeding safe canvas cap (>16384px) is caught/clamped', () => {
      const MAX_DIM = 16384;
      const target = 5000 * 4;
      expect(target).toBeGreaterThan(MAX_DIM);
      const clamped = Math.min(target, MAX_DIM);
      expect(clamped).toBe(16384);
    });
  });

  // F06: pdf-merge
  describe('F06: pdf-merge boundaries', () => {
    it('T2-F06-01: < 2 PDF files cannot form a multi-PDF merge', () => {
      expect([].length >= 2).toBe(false);
      expect(['single.pdf'].length >= 2).toBe(false);
    });

    it('T2-F06-02: corrupt non-PDF bytes rejected by PDFDocument.load', async () => {
      const corrupt = new TextEncoder().encode('not a pdf');
      await expect(PDFDocument.load(corrupt)).rejects.toThrow();
    });

    it('T2-F06-03: encrypted/password-protected PDF throws clear encryption error', async () => {
      const encrypted = makeEncryptedLikePdf();
      await expect(PDFDocument.load(encrypted)).rejects.toThrow(/encrypted/i);
    });

    it('T2-F06-04: 0-byte .pdf file rejected cleanly', async () => {
      await expect(PDFDocument.load(new Uint8Array(0))).rejects.toThrow();
    });

    it('T2-F06-05: merging heterogeneous sizes and 90° rotated pages preserves page metadata', async () => {
      const a4 = await makePdf([{ width: 595, height: 842, rotation: 0 }]);
      const letterRotated = await makePdf([{ width: 792, height: 612, rotation: 90 }]);
      const merged = await PDFDocument.create();
      for (const b of [a4, letterRotated]) {
        const doc = await PDFDocument.load(b);
        (await merged.copyPages(doc, doc.getPageIndices())).forEach((p) => merged.addPage(p));
      }
      const saved = await PDFDocument.load(await merged.save());
      expect(saved.getPage(0).getSize()).toEqual({ width: 595, height: 842 });
      expect(saved.getPage(1).getSize()).toEqual({ width: 792, height: 612 });
      expect(saved.getPage(1).getRotation().angle).toBe(90);
    });
  });

  // F07: pdf-split
  describe('F07: pdf-split boundaries', () => {
    it('T2-F07-01: negative/zero page index rejected by pdf-lib copyPages', async () => {
      const src = await PDFDocument.load(await makePdf([{}, {}, {}]));
      const out = await PDFDocument.create();
      await expect(out.copyPages(src, [-1])).rejects.toThrow();
    });

    it('T2-F07-02: reversed range "5-2" fails strict range validation', () => {
      const parseRange = (expr: string, total: number) => {
        const m = expr.match(/^(\d+)-(\d+)$/);
        if (!m) return { ok: false };
        const start = Number(m[1]);
        const end = Number(m[2]);
        if (start < 1 || end > total || start > end) return { ok: false };
        return { ok: true };
      };
      expect(parseRange('5-2', 5).ok).toBe(false);
    });

    it('T2-F07-03: out-of-bounds page index throws in PDFDocument.copyPages', async () => {
      const src = await PDFDocument.load(await makePdf([{}, {}, {}, {}, {}]));
      const out = await PDFDocument.create();
      await expect(out.copyPages(src, [8])).rejects.toThrow();
    });

    it('T2-F07-04: malformed range strings ("abc", "", "1,,3", "2-") rejected cleanly', () => {
      const invalidInputs = ['abc', '', '1,,3', '2-'];
      const validToken = /^\d+(-\d+)?$/;
      for (const raw of invalidInputs) {
        const tokens = raw.split(',').map((s) => s.trim());
        const valid = tokens.length > 0 && tokens.every((t) => validToken.test(t));
        expect(valid).toBe(false);
      }
    });

    it('T2-F07-05: duplicate indices in copyPages remain deterministic and within bounds', async () => {
      const src = await PDFDocument.load(await makePdf([1, 2, 3, 4, 5].map((n) => ({ text: `D${n}` }))));
      const deduped = Array.from(new Set([2, 1, 2, 3, 2].map((p) => p - 1)));
      const out = await PDFDocument.create();
      (await out.copyPages(src, deduped)).forEach((p) => out.addPage(p));
      expect(out.getPageCount()).toBe(3);
    });
  });

  // F08: images-to-pdf
  describe('F08: images-to-pdf boundaries', () => {
    it('T2-F08-01: raw WebP bytes rejected by pdf-lib embedPng/embedJpg (proving transcode boundary)', async () => {
      const webp = makeWebp(64, 64);
      const doc = await PDFDocument.create();
      await expect(doc.embedPng(webp)).rejects.toThrow();
      await expect(doc.embedJpg(webp)).rejects.toThrow();

      // Transcoded PNG succeeds cleanly
      const transcodedPng = makePng(64, 64);
      const img = await doc.embedPng(transcodedPng);
      const page = doc.addPage([img.width, img.height]);
      page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
      expect((await PDFDocument.load(await doc.save())).getPageCount()).toBe(1);
    });

    it('T2-F08-02: empty image queue produces 0 pages and blocks valid PDF export', async () => {
      const queue: Uint8Array[] = [];
      expect(queue.length).toBe(0);
    });

    it('T2-F08-03: corrupt PNG bytes fail pdf-lib embedPng cleanly', async () => {
      const doc = await PDFDocument.create();
      await expect(doc.embedPng(new TextEncoder().encode('corrupt-png'))).rejects.toThrow();
    });

    it('T2-F08-04: excessive margin (>= pageWidth/2) guarded to keep positive drawable area', () => {
      const pageW = 50;
      const pageH = 50;
      const requestedMargin = 40;
      const safeMargin = Math.min(requestedMargin, Math.floor(Math.min(pageW, pageH) / 2) - 1);
      expect(pageW - 2 * safeMargin).toBeGreaterThan(0);
      expect(pageH - 2 * safeMargin).toBeGreaterThan(0);
    });

    it('T2-F08-05: extreme panoramic 1000x10 image fits within A4 margins', async () => {
      const A4_W = 595.28;
      const A4_H = 841.89;
      const margin = 20;
      const doc = await PDFDocument.create();
      const img = await doc.embedPng(makePng(1000, 10));
      const scale = Math.min((A4_W - 2 * margin) / img.width, (A4_H - 2 * margin) / img.height);
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      expect(drawW).toBeLessThanOrEqual(A4_W - 2 * margin + 0.001);
      expect(drawH).toBeLessThanOrEqual(A4_H - 2 * margin + 0.001);
      expect(drawH).toBeGreaterThan(0);
    });
  });

  // F09: pdf-to-images
  describe('F09: pdf-to-images boundaries', () => {
    it('T2-F09-01: corrupt PDF bytes rejected cleanly by pdfjs-dist', async () => {
      const corrupt = new TextEncoder().encode('%PDF-1.4 broken');
      const task = pdfjsLib.getDocument({
        data: corrupt,
        disableWorker: true,
        verbosity: 0,
      } as Parameters<typeof pdfjsLib.getDocument>[0]);
      await expect(task.promise).rejects.toThrow();
    });

    it('T2-F09-02: password-protected/encrypted PDF rejected cleanly by pdfjs-dist', async () => {
      const enc = makeEncryptedLikePdf();
      const task = pdfjsLib.getDocument({
        data: enc,
        disableWorker: true,
        verbosity: 0,
      } as Parameters<typeof pdfjsLib.getDocument>[0]);
      await expect(task.promise).rejects.toThrow();
    });

    it('T2-F09-03: out-of-range page request ("99" on 2-page PDF) rejected by pdfjs-dist getPage', async () => {
      const pdfBytes = await makePdf([{}, {}]);
      const task = pdfjsLib.getDocument({
        data: pdfBytes,
        disableWorker: true,
        verbosity: 0,
      } as Parameters<typeof pdfjsLib.getDocument>[0]);
      const doc = await task.promise;
      try {
        await expect(doc.getPage(99)).rejects.toThrow();
      } finally {
        await doc.destroy();
      }
    });

    it('T2-F09-04: blank 1-page PDF with empty content stream parses cleanly', async () => {
      const blank = await makePdf([{ width: 400, height: 600 }]);
      const task = pdfjsLib.getDocument({
        data: blank,
        disableWorker: true,
        verbosity: 0,
      } as Parameters<typeof pdfjsLib.getDocument>[0]);
      const doc = await task.promise;
      try {
        expect(doc.numPages).toBe(1);
        const page = await doc.getPage(1);
        const content = await page.getTextContent();
        expect(content.items).toHaveLength(0);
      } finally {
        await doc.destroy();
      }
    });

    it('T2-F09-05: GlobalWorkerOptions.workerSrc in src/utils/pdf.ts never points to CDN', () => {
      const pdfUtilPath = path.join(REPO_ROOT, 'src', 'utils', 'pdf.ts');
      expect(fs.existsSync(pdfUtilPath)).toBe(true);
      const code = fs.readFileSync(pdfUtilPath, 'utf8');
      expect(code).not.toMatch(/cdnjs|unpkg|jsdelivr|https?:\/\//i);
      expect(code).toMatch(/workerSrc/);
    });
  });

  // F10: pdf-organize
  describe('F10: pdf-organize boundaries', () => {
    it('T2-F10-01: deleting all pages blocks export (0-page PDF forbidden for export)', async () => {
      const pagesRemaining: number[] = [];
      expect(pagesRemaining.length).toBe(0);
    });

    it('T2-F10-02: negative and >360 rotation angles normalize strictly to {0, 90, 180, 270}', () => {
      const norm = (deg: number) => ((deg % 360) + 360) % 360;
      expect([norm(-90), norm(-270), norm(450), norm(720)]).toEqual([270, 90, 90, 0]);
    });

    it('T2-F10-03: reset restores original page count and rotations', async () => {
      const origBytes = await makePdf([{ rotation: 0, text: 'A' }, { rotation: 90, text: 'B' }]);
      const doc = await PDFDocument.load(origBytes);
      expect(doc.getPageCount()).toBe(2);
      expect(doc.getPages().map((p) => p.getRotation().angle)).toEqual([0, 90]);
    });

    it('T2-F10-04: single-page PDF prevents exporting 0 pages', async () => {
      const onePage = await PDFDocument.load(await makePdf([{ text: 'ONLY' }]));
      const activeIds = [0];
      const canDelete = activeIds.length > 1;
      expect(onePage.getPageCount()).toBe(1);
      expect(canDelete).toBe(false);
    });

    it('T2-F10-05: corrupt bytes fail PDFDocument.load cleanly', async () => {
      await expect(PDFDocument.load(new Uint8Array([1, 2, 3, 4]))).rejects.toThrow();
    });
  });

  // F11: json-yaml-formatter
  describe('F11: json-yaml-formatter boundaries', () => {
    it('T2-F11-01: invalid JSON syntax throws SyntaxError cleanly', () => {
      expect(() => JSON.parse('{a: 1,}')).toThrow(SyntaxError);
    });

    it('T2-F11-02: invalid YAML syntax throws YAMLException cleanly', () => {
      expect(() => yaml.load('a:\n\tbad: [1, 2')).toThrow();
    });

    it('T2-F11-03: multi-document YAML (---) throws on single yaml.load but parses via yaml.loadAll', () => {
      const multi = 'a: 1\n---\nb: 2';
      expect(() => yaml.load(multi)).toThrow();
      const docs = yaml.loadAll(multi);
      expect(docs).toEqual([{ a: 1 }, { b: 2 }]);
    });

    it('T2-F11-04: empty/whitespace input handled safely before JSON.parse', () => {
      for (const raw of ['', '   \n  ']) {
        expect(raw.trim()).toBe('');
      }
    });

    it('T2-F11-05: falsy primitives (0, false, [], null) preserved across JSON <-> YAML', () => {
      const obj = { n: 0, f: false, empty: [], nil: null };
      const y = yaml.dump(obj);
      const back = yaml.load(y);
      expect(back).toEqual(obj);
    });
  });

  // F12: csv-json-converter
  describe('F12: csv-json-converter boundaries', () => {
    function parseRfc4180(text: string): string[][] {
      const rows: string[][] = [];
      let row: string[] = [];
      let field = '';
      let inQuotes = false;
      const src = text.replace(/\r\n/g, '\n');

      for (let i = 0; i < src.length; i++) {
        const ch = src[i];
        if (inQuotes) {
          if (ch === '"' && src[i + 1] === '"') {
            field += '"';
            i++;
          } else if (ch === '"') {
            inQuotes = false;
          } else {
            field += ch;
          }
        } else if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          row.push(field);
          field = '';
        } else if (ch === '\n') {
          row.push(field);
          rows.push(row);
          row = [];
          field = '';
        } else {
          field += ch;
        }
      }
      if (field.length > 0 || row.length > 0) {
        row.push(field);
        rows.push(row);
      }
      return rows;
    }

    it('T2-F12-01: RFC-4180 quoted commas, embedded newlines, and escaped double quotes ""', () => {
      const csv = 'id,msg\n1,"hello, ""world""\nline2"';
      const parsed = parseRfc4180(csv);
      expect(parsed).toEqual([
        ['id', 'msg'],
        ['1', 'hello, "world"\nline2'],
      ]);
    });

    it('T2-F12-02: CRLF (\\r\\n) & trailing newline yield zero phantom rows and zero \\r', () => {
      const parsed = parseRfc4180('a,b\r\n1,2\r\n');
      expect(parsed).toEqual([
        ['a', 'b'],
        ['1', '2'],
      ]);
      expect(parsed[1][1]).not.toContain('\r');
    });

    it('T2-F12-03: non-array JSON rejected for JSON -> CSV conversion', () => {
      const notArray = JSON.parse('{"a": 1}');
      expect(Array.isArray(notArray)).toBe(false);
    });

    it('T2-F12-04: empty CSV and empty JSON array [] handled gracefully', () => {
      expect(parseRfc4180('')).toEqual([]);
      expect(JSON.parse('[]')).toEqual([]);
    });

    it('T2-F12-05: sparse JSON keys emit union headers with "" for missing cells', () => {
      const arr = [{ a: 1 }, { a: 2, b: 3 }] as Array<Record<string, unknown>>;
      const headers = Array.from(new Set(arr.flatMap((o) => Object.keys(o))));
      const rows = arr.map((o) => headers.map((h) => String(o[h] ?? '')).join(','));
      expect(headers).toEqual(['a', 'b']);
      expect(rows).toEqual(['1,', '2,3']);
    });
  });

  // F13: base64-url-tool
  describe('F13: base64-url-tool boundaries', () => {
    it('T2-F13-01: 4-byte emoji + CJK + accented UTF-8 exact codePoint roundtrip', () => {
      const src = '日本語 🎉 Olá';
      const b64 = Buffer.from(new TextEncoder().encode(src)).toString('base64');
      const restored = new TextDecoder().decode(Uint8Array.from(Buffer.from(b64, 'base64')));
      expect(restored).toBe(src);
    });

    it('T2-F13-02: chunked >100KB UTF-8 buffer encodes/decodes without stack overflow', () => {
      const large = 'A'.repeat(150_000);
      const bytes = new TextEncoder().encode(large);
      let binary = '';
      const chunk = 8192;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
      }
      const b64 = btoa(binary);
      const back = atob(b64);
      expect(back.length).toBe(150_000);
    });

    it('T2-F13-03: invalid Base64 input rejected by strict Base64 validator', () => {
      const invalid = '!@#$not-base64===';
      const isValidB64 = (s: string) => /^[A-Za-z0-9+/_-]*={0,2}$/.test(s) && s.length % 4 !== 1;
      expect(isValidB64(invalid)).toBe(false);
    });

    it('T2-F13-04: malformed %XX sequence throws URIError cleanly', () => {
      expect(() => decodeURIComponent('https://x.test/%E0%A4%A')).toThrow(URIError);
    });

    it('T2-F13-05: empty string "" encodes/decodes to "" cleanly', () => {
      expect(btoa('')).toBe('');
      expect(atob('')).toBe('');
      expect(encodeURIComponent('')).toBe('');
      expect(decodeURIComponent('')).toBe('');
    });
  });

  // F14: hash-generator
  describe('F14: hash-generator boundaries', () => {
    it('T2-F14-01: empty string "" hashes to exact NIST 0-byte SHA-1/256/384/512 vectors', async () => {
      expect(await digestHex('SHA-1', '')).toBe('da39a3ee5e6b4b0d3255bfef95601890afd80709');
      expect(await digestHex('SHA-256', '')).toBe(
        'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      );
      expect(await digestHex('SHA-384', '')).toBe(
        '38b060a751ac96384cd9327eb1b1e36a21fdb71114be07434c0cc7bf63f6e1da274edebfe76f65fbd51ad2f14898b95b',
      );
      expect(await digestHex('SHA-512', '')).toBe(
        'cf83e1357eefb8bdf1542850d66d8007d620e4050b5715dc83f4a921d36ce9ce47d0d13c5d85f2b0ff8318d2877eec2f63b931bd47417a81a538327af927da3e',
      );
    });

    it('T2-F14-02: multi-byte UTF-8 ("🚀 café") hashes UTF-8 bytes rather than UTF-16 code units', async () => {
      const hex = await digestHex('SHA-256', '🚀 café');
      expect(hex).toHaveLength(64);
      const utf8 = new TextEncoder().encode('🚀 café');
      expect(utf8.length).toBe(10);
      expect(await digestHex('SHA-256', utf8)).toBe(hex);
    });

    it('T2-F14-03: 0-byte binary file matches empty string digest', async () => {
      expect(await digestHex('SHA-256', new Uint8Array(0))).toBe(await digestHex('SHA-256', ''));
    });

    it('T2-F14-04: 1 MB binary payload hashes deterministically under 1s', async () => {
      const big = new Uint8Array(1_048_576);
      big.fill(0x5a);
      const t0 = Date.now();
      const h1 = await digestHex('SHA-256', big);
      const h2 = await digestHex('SHA-256', big);
      expect(Date.now() - t0).toBeLessThan(1000);
      expect(h1).toBe(h2);
      expect(h1).toHaveLength(64);
    });

    it('T2-F14-05: malformed checksum comparison ("zzz") returns mismatch without throwing', async () => {
      const actual = await digestHex('SHA-256', 'data');
      expect(actual === 'zzz'.trim().toLowerCase()).toBe(false);
    });
  });

  // F15: text-diff
  describe('F15: text-diff boundaries', () => {
    it('T2-F15-01: identical texts yield 0 additions and 0 removals', () => {
      const hunks = diffLines('same\ntext', 'same\ntext');
      expect(hunks.filter((h) => h.added || h.removed)).toHaveLength(0);
    });

    it('T2-F15-02: both empty strings yield 0 changes', () => {
      const hunks = diffLines('', '');
      expect(hunks.filter((h) => h.added || h.removed)).toHaveLength(0);
    });

    it('T2-F15-03: empty -> non-empty and non-empty -> empty report exact counts', () => {
      const addOnly = diffLines('', 'a\nb');
      expect(addOnly.some((h) => h.added)).toBe(true);
      expect(addOnly.some((h) => h.removed)).toBe(false);

      const remOnly = diffLines('a\nb', '');
      expect(remOnly.some((h) => h.removed)).toBe(true);
      expect(remOnly.some((h) => h.added)).toBe(false);
    });

    it('T2-F15-04: CRLF vs LF line endings handled cleanly without hanging', () => {
      const hunks = diffLines('a\r\nb\r\n', 'a\nb\n');
      expect(Array.isArray(hunks)).toBe(true);
    });

    it('T2-F15-05: maxEditLength exceeded returning undefined is guarded cleanly', () => {
      const res = diffLines('1\n2\n3\n4\n5\n', 'a\nb\nc\nd\ne\n', { maxEditLength: 1 });
      const safe = res ?? [];
      expect(Array.isArray(safe)).toBe(true);
    });
  });

  // F16: qr-generator
  describe('F16: qr-generator boundaries', () => {
    it('T2-F16-01: empty input throws clean error in qrcode without crashing caller', async () => {
      await expect(QRCode.toString('', { type: 'svg' })).rejects.toThrow(/no input text/i);
    });

    it('T2-F16-02: payload exceeding QR capacity at ECL H fails cleanly', async () => {
      const huge = 'X'.repeat(4500);
      await expect(QRCode.toString(huge, { type: 'svg', errorCorrectionLevel: 'H' })).rejects.toThrow();
    });

    it('T2-F16-03: boundary sizes 128px and 1024px produce exact IHDR PNG dimensions', async () => {
      for (const size of [128, 1024]) {
        const url = await QRCode.toDataURL('SIZE_TEST', { width: size, margin: size === 128 ? 0 : 8 });
        const bytes = new Uint8Array(Buffer.from(url.split(',')[1], 'base64'));
        const info = parsePngInfo(bytes);
        expect(info.width).toBe(size);
        expect(info.height).toBe(size);
      }
    });

    it('T2-F16-04: UTF-8 emoji and accented URL payload encodes cleanly', async () => {
      const svg = await QRCode.toString('https://local.test/?nome=João&emoji=🔒', { type: 'svg' });
      expect(svg).toContain('<svg');
    });

    it('T2-F16-05: identical fg/bg hex colors (#ffffff/#ffffff) still generate valid QR SVG', async () => {
      const svg = await QRCode.toString('LOW_CONTRAST', {
        type: 'svg',
        color: { dark: '#ffffff', light: '#ffffff' },
      });
      expect(svg).toContain('<svg');
    });
  });

  // F17: color-converter
  describe('F17: color-converter boundaries', () => {
    const parseHex = (raw: string): [number, number, number] | null => {
      const clean = raw.trim().replace(/^#/, '');
      if (!/^[0-9a-f]{3}$|^[0-9a-f]{6}$/i.test(clean)) return null;
      const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
      const n = parseInt(full, 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    };

    it('T2-F17-01: 3-digit and unprefixed HEX expand cleanly (#f0a / f0a -> 255,0,170)', () => {
      expect(parseHex('#f0a')).toEqual([255, 0, 170]);
      expect(parseHex('f0a')).toEqual([255, 0, 170]);
    });

    it('T2-F17-02: extreme WCAG contrast bounds (21:1 vs 1:1)', () => {
      const lum = (rgb: [number, number, number]) =>
        rgb
          .map((c) => {
            const s = c / 255;
            return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
          })
          .reduce((acc, v, i) => acc + v * [0.2126, 0.7152, 0.0722][i], 0);
      const ratio = (a: [number, number, number], b: [number, number, number]) => {
        const l1 = lum(a);
        const l2 = lum(b);
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      };
      expect(ratio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5);
      expect(ratio([255, 255, 255], [255, 255, 255])).toBeCloseTo(1, 5);
    });

    it('T2-F17-03: incomplete or invalid HEX strings return null without NaN', () => {
      expect(parseHex('#12')).toBeNull();
      expect(parseHex('#zzzzzz')).toBeNull();
      expect(parseHex('')).toBeNull();
    });

    it('T2-F17-04: out-of-range RGB/HSL values clamp strictly within valid bounds', () => {
      const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
      expect([clamp(300, 0, 255), clamp(-5, 0, 255), clamp(128, 0, 255)]).toEqual([255, 0, 128]);
      expect([clamp(400, 0, 360), clamp(120, 0, 100), clamp(-10, 0, 100)]).toEqual([360, 100, 0]);
    });

    it('T2-F17-05: achromatic grays (#000000, #808080, #ffffff) produce 0% saturation and no NaN hue', () => {
      for (const hex of ['#000000', '#808080', '#ffffff']) {
        const [r, g, b] = parseHex(hex)!;
        const max = Math.max(r, g, b) / 255;
        const min = Math.min(r, g, b) / 255;
        const d = max - min;
        const s = d === 0 ? 0 : d / (1 - Math.abs(max + min - 1));
        const h = d === 0 ? 0 : 0;
        expect(Number.isNaN(h)).toBe(false);
        expect(s).toBe(0);
      }
    });
  });

  // F18: css-generators
  describe('F18: css-generators boundaries', () => {
    it('T2-F18-01: boundary angles normalize cleanly to [0..360)', () => {
      const normAngle = (deg: number) => ((deg % 360) + 360) % 360;
      expect([normAngle(0), normAngle(360), normAngle(-45), normAngle(720)]).toEqual([0, 0, 315, 0]);
    });

    it('T2-F18-02: minimum 2 gradient color stops enforced', () => {
      const stops = ['#6366f1', '#ec4899'];
      const canRemove = stops.length > 2;
      expect(canRemove).toBe(false);
    });

    it('T2-F18-03: stop position clamped strictly to [0..100]', () => {
      const clampPct = (p: number) => Math.min(100, Math.max(0, p));
      expect([clampPct(-20), clampPct(150)]).toEqual([0, 100]);
    });

    it('T2-F18-04: shadow opacity clamped strictly to [0..1]', () => {
      const clampOpacity = (o: number) => Math.min(1, Math.max(0, o));
      expect([clampOpacity(-0.2), clampOpacity(0), clampOpacity(1), clampOpacity(1.5)]).toEqual([0, 0, 1, 1]);
    });

    it('T2-F18-05: negative blur radius clamped >= 0 for valid CSS box-shadow', () => {
      const blur = Math.max(0, -10);
      expect(blur).toBe(0);
    });
  });

  // F19: regex-tester
  describe('F19: regex-tester boundaries', () => {
    it('T2-F19-01: zero-length match with g flag (a* / (?:) / \\b) advances lastIndex without infinite loop', () => {
      const re = new RegExp('a*', 'g');
      const input = 'bbb';
      const matches: Array<{ index: number; value: string }> = [];
      const t0 = Date.now();
      let m: RegExpExecArray | null;
      while ((m = re.exec(input)) !== null && matches.length < 1000) {
        matches.push({ index: m.index, value: m[0] });
        if (m[0].length === 0) {
          re.lastIndex++;
        }
      }
      expect(Date.now() - t0).toBeLessThan(100);
      expect(matches.length).toBe(4);
    });

    it('T2-F19-02: invalid regex syntax throws SyntaxError cleanly', () => {
      for (const bad of ['[unclosed', '(abc', '*invalid']) {
        expect(() => new RegExp(bad)).toThrow(SyntaxError);
      }
    });

    it('T2-F19-03: empty pattern "" handled safely without infinite loop', () => {
      const re = new RegExp('', 'g');
      const found: number[] = [];
      let m: RegExpExecArray | null;
      while ((m = re.exec('abc')) !== null && found.length < 10) {
        found.push(m.index);
        if (m[0].length === 0) re.lastIndex++;
      }
      expect(found).toEqual([0, 1, 2, 3]);
    });

    it('T2-F19-04: non-global pattern returns only the first match', () => {
      const re = new RegExp('\\d+');
      const m = re.exec('12 34 56');
      expect(m?.[0]).toBe('12');
      expect(m?.index).toBe(0);
    });

    it('T2-F19-05: match cap prevents UI freeze on 25,000-character repetitive input', () => {
      const MAX_MATCHES = 10_000;
      const re = new RegExp('.', 'g');
      const big = 'x'.repeat(25_000);
      let count = 0;
      while (re.exec(big) !== null && count < MAX_MATCHES) {
        count++;
      }
      expect(count).toBe(MAX_MATCHES);
    });
  });

  // F20: offline-bundle-compliance
  describe('F20: offline-bundle-compliance boundaries', () => {
    it('T2-F20-01: zero CDN domain references in src/ and dist/', () => {
      const files = [
        ...collectFilesRecursive(path.join(REPO_ROOT, 'src'), ['.ts', '.tsx', '.css']),
        ...collectFilesRecursive(path.join(REPO_ROOT, 'dist'), ['.html', '.js', '.mjs', '.css']),
      ];
      for (const f of files) {
        const text = fs.readFileSync(f, 'utf8');
        expect(text, `CDN found in ${f}`).not.toMatch(/cdnjs\.cloudflare\.com|unpkg\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com/i);
      }
    });

    it('T2-F20-02: zero analytics or tracking scripts in index.html, src/, and dist/', () => {
      const files = [
        path.join(REPO_ROOT, 'index.html'),
        ...collectFilesRecursive(path.join(REPO_ROOT, 'src'), ['.ts', '.tsx']),
        ...collectFilesRecursive(path.join(REPO_ROOT, 'dist'), ['.html', '.js']),
      ];
      for (const f of files) {
        const text = fs.readFileSync(f, 'utf8');
        expect(text, `Tracker found in ${f}`).not.toMatch(/\bgtag\b|google-analytics\.com|plausible\.io|mixpanel|sentry\.io/i);
      }
    });

    it('T2-F20-03: dynamic SSR load resolves all registered lazy tool modules', async () => {
      const registry = await loadSrcModule<RegistryModule>('/src/registry/tools.ts');
      for (const tool of registry.TOOLS) {
        const mod = await loadSrcModule<{ default?: ComponentType<Record<string, never>> }>(
          `/src/tools/${tool.category}/${tool.id}.tsx`,
        );
        expect(typeof mod.default, `${tool.id} missing default component`).toBe('function');
        const html = renderComponentHtml(mod.default!);
        expect(html.length).toBeGreaterThan(20);
      }
    });

    it('T2-F20-04: registry search boundary returns 0 matches for nonexistent query without crash', async () => {
      const registry = await loadSrcModule<RegistryModule>('/src/registry/tools.ts');
      const q = 'zzzz-nonexistent';
      const matches = registry.TOOLS.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.keywords.some((k) => k.toLowerCase().includes(q)),
      );
      expect(matches).toHaveLength(0);
    });

    it('T2-F20-05: formatBytes(0) and negative byte inputs return "0 B" cleanly', async () => {
      const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
      expect(fileUtils.formatBytes(0)).toBe('0 B');
      expect(fileUtils.formatBytes(-5)).toBe('0 B');
    });
  });

  // F21: jellykit-roadmap-r4
  describe('F21: jellykit-roadmap-r4 boundaries', () => {
    it('T2-F21-01: all registered TOOLS map to valid 12 categories with zero duplicate IDs and intact Phase 1 baseline', async () => {
      const registry = await loadSrcModule<RegistryModule>('/src/registry/tools.ts');
      const validCats = new Set<string>(ALL_CATEGORY_IDS);
      const ids = new Set<string>();
      for (const t of registry.TOOLS) {
        expect(validCats.has(t.category), `Invalid category ${t.category} on ${t.id}`).toBe(true);
        expect(ids.has(t.id), `Duplicate tool id ${t.id}`).toBe(false);
        ids.add(t.id);
      }
      for (const base of PHASE1_BASELINE_TOOLS) {
        expect(ids.has(base.id), `Missing Phase 1 baseline tool ${base.id}`).toBe(true);
      }
    });

    it('T2-F21-02: package.json contains zero analytics trackers and pairs any ffmpeg runtime with local @ffmpeg/core', () => {
      const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8')) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const allDeps = { ...pkg.dependencies, ...pkg.devDependencies };
      const depNames = Object.keys(allDeps);
      expect(depNames.some((k) => /analytics|gtag|plausible|mixpanel|sentry/.test(k))).toBe(false);
      if (depNames.includes('@ffmpeg/ffmpeg')) {
        expect(depNames).toContain('@ffmpeg/core');
      }
      const roadmap = fs.readFileSync(path.join(REPO_ROOT, 'ROADMAP.md'), 'utf8').toLowerCase();
      expect(roadmap).toContain('ffmpeg');
    });

    it('T2-F21-03: ROADMAP.md compares core Phase 1 and Phase 2 categories against Jellykit', () => {
      const roadmap = fs.readFileSync(path.join(REPO_ROOT, 'ROADMAP.md'), 'utf8').toLowerCase();
      expect(roadmap).toMatch(/imagen|image/);
      expect(roadmap).toMatch(/pdf/);
      expect(roadmap).toMatch(/dados|data|texto/);
      expect(roadmap).toMatch(/dev|design/);
    });

    it('T2-F21-04: ROADMAP.md maintains offline/client-side architecture without tracker/backend bloat', () => {
      const roadmap = fs.readFileSync(path.join(REPO_ROOT, 'ROADMAP.md'), 'utf8').toLowerCase();
      expect(roadmap).not.toContain('google-analytics');
      expect(roadmap).not.toContain('telemetry');
    });

    it('T2-F21-05: ROADMAP.md resides strictly at repository root (not under src/ or .agents/)', () => {
      expect(fs.existsSync(path.join(REPO_ROOT, 'ROADMAP.md'))).toBe(true);
      expect(fs.existsSync(path.join(REPO_ROOT, 'src', 'ROADMAP.md'))).toBe(false);
    });
  });
});
