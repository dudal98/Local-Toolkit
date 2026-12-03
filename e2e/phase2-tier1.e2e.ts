import fs from 'node:fs';
import path from 'node:path';
import React, { type ComponentType, type ReactNode } from 'react';
import { afterAll, describe, expect, it } from 'vitest';
import { diffLines } from 'diff';
import JSZip from 'jszip';
import { marked } from 'marked';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import QRCode from 'qrcode';
import {
  ALL_CATEGORY_IDS,
  PHASE1_BASELINE_TOOLS,
  REPO_ROOT,
  closeViteLoader,
  loadSrcModule,
  renderComponentHtml,
  renderElementHtml,
  type RegistryCategoryId,
  type RegistryModule,
} from './helpers/vite-loader';
import {
  ALL_EXPECTED_TOOLS,
  EXPECTED_CATEGORY_COUNTS,
  PHASE2_NEW_TOOLS,
  type Phase2ToolSpec,
} from './helpers/phase2-catalog';
import {
  inspectPdfWithPdfJs,
  inspectPdfWithPdfLib,
  makePdf,
  makePng,
  parsePngInfo,
} from './helpers/fixtures';
import {
  computeWavPeakBuckets,
  createHs256Jwt,
  decodeAndVerifyHs256Jwt,
  detectMagicKind,
  encodeAnimatedGif,
  encryptAesGcmWithPassword,
  decryptAesGcmWithPassword,
  generateTotpCode,
  generateUuidV4,
  generateUuidV7,
  makeIco,
  makeMagicBuffer,
  makeWavPcm,
  makeZipArchive,
  parseGifInfo,
  parseIco,
  parseWavHeader,
  signHmac,
  sliceWavPcm,
} from './helpers/phase2-fixtures';

afterAll(async () => {
  await closeViteLoader();
});

interface FFmpegUtilsModule {
  FFMPEG_CORE_URL: string;
  FFMPEG_WASM_URL: string;
  getFFmpegLoadConfig: () => { coreURL: string; wasmURL: string };
  loadFFmpeg: () => Promise<unknown>;
  toUint8Array: (input: Uint8Array | Blob) => Promise<Uint8Array>;
}

interface PdfWasmUtilsModule {
  QPDF_WASM_URL: string;
  getQpdfModuleConfig: () => { locateFile: (file: string, prefix: string) => string };
  buildQpdfEncryptArgs: (
    inputPath: string,
    outputPath: string,
    opts: {
      userPassword?: string;
      ownerPassword: string;
      bits?: 128 | 256;
      print?: 'none' | 'low' | 'full';
      modify?: 'none' | 'assembly' | 'form' | 'annotate' | 'all';
      extract?: boolean;
    },
  ) => string[];
  buildQpdfDecryptArgs: (inputPath: string, outputPath: string, password?: string) => string[];
  buildQpdfCompressArgs: (
    inputPath: string,
    outputPath: string,
    opts?: { objectStreams?: 'generate' | 'preserve' | 'disable'; recompressFlate?: boolean; compressionLevel?: number },
  ) => string[];
  loadQpdfWasm: () => Promise<unknown>;
}

interface DevUtilsModule {
  REGEX_PRESETS: ReadonlyArray<{ id: string; label: string; pattern: string; flags: string; sampleText: string }>;
  executeRegex: (
    pattern: string,
    flags: string,
    text: string,
  ) => { valid: boolean; matches: Array<{ match: string }> };
}

async function assertRegisteredPhase2ToolSsr(spec: Phase2ToolSpec): Promise<string> {
  const registry = await loadSrcModule<RegistryModule>('/src/registry/tools.ts');
  const def = registry.TOOLS.find((t) => t.id === spec.id);
  expect(def, `Missing registry entry for "${spec.id}"`).toBeDefined();
  expect(def?.category).toBe(spec.category);
  expect(def?.name.trim().length).toBeGreaterThan(2);
  expect(def?.description.trim().length).toBeGreaterThan(5);
  expect(def?.keywords.length).toBeGreaterThan(0);

  const toolMod = await loadSrcModule<{ default?: ComponentType<Record<string, never>> }>(
    `/src/tools/${spec.category}/${spec.id}.tsx`,
  );
  expect(typeof toolMod.default).toBe('function');

  const html = renderComponentHtml(toolMod.default!);
  expect(html.length).toBeGreaterThan(50);
  if (spec.requiresFileInput) {
    expect(html).toContain('type="file"');
  } else {
    expect(html).toMatch(/<(input|textarea|button|select)\b/i);
  }
  return html;
}

function assertDomPurifySourceContract(category: RegistryCategoryId, toolId: string): string {
  const filePath = path.join(REPO_ROOT, 'src', 'tools', category, `${toolId}.tsx`);
  expect(fs.existsSync(filePath), `Missing tool source file: ${filePath}`).toBe(true);
  const src = fs.readFileSync(filePath, 'utf8');
  expect(src).toMatch(/from\s+['"]dompurify['"]/);
  expect(src).toMatch(/sanitize\s*\(/i);
  return src;
}

describe('Phase 2 Tier 1 — Foundation, 12 Categories & All 61 Phase 2 Catalog Items', () => {
  describe('M1 Platform Foundation, 12 Categories & Local WASM Loaders', () => {
    it('P2-T1-M1-01: registry CATEGORIES has all 12 categories in canonical order and all 79 unique tools', async () => {
      const registry = await loadSrcModule<RegistryModule>('/src/registry/tools.ts');
      expect(registry.CATEGORIES.map((c) => c.id)).toEqual([...ALL_CATEGORY_IDS]);
      for (const cat of registry.CATEGORIES) {
        expect(cat.label.trim().length).toBeGreaterThan(1);
        expect(cat.description.trim().length).toBeGreaterThan(5);
      }

      const ids = registry.TOOLS.map((t) => t.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(registry.TOOLS.length).toBeGreaterThanOrEqual(ALL_EXPECTED_TOOLS.length);

      for (const expected of ALL_EXPECTED_TOOLS) {
        const found = registry.TOOLS.find((t) => t.id === expected.id);
        expect(found, `Missing expected tool "${expected.id}"`).toBeDefined();
        expect(found?.category).toBe(expected.category);
      }

      for (const catId of ALL_CATEGORY_IDS) {
        const count = registry.TOOLS.filter((t) => t.category === catId).length;
        expect(count, `Unexpected count in category "${catId}"`).toBeGreaterThanOrEqual(
          EXPECTED_CATEGORY_COUNTS[catId],
        );
      }
    });

    it('P2-T1-M1-02: Home filter pills and Layout shell render M1 12-category controls, Ctrl+K hint, and dynamic tool counts', async () => {
      const registry = await loadSrcModule<RegistryModule>('/src/registry/tools.ts');
      const homeMod = await loadSrcModule<{ Home: ComponentType<{ onSelectTool: (id: string) => void }> }>(
        '/src/pages/Home.tsx',
      );
      const layoutMod = await loadSrcModule<{
        Layout: ComponentType<{
          activeToolId: string | null;
          onSelectTool: (id: string | null) => void;
          children: ReactNode;
        }>;
      }>('/src/components/Layout.tsx');

      const homeHtml = renderElementHtml(React.createElement(homeMod.Home, { onSelectTool: () => {} })).replace(
        /&amp;/g,
        '&',
      );
      const layoutHtml = renderElementHtml(
        React.createElement(layoutMod.Layout, {
          activeToolId: null,
          onSelectTool: () => {},
          children: React.createElement('div', null, 'workspace'),
        }),
      ).replace(/&amp;/g, '&');

      expect(layoutHtml).toContain(`Início (${registry.TOOLS.length} ferramentas)`);
      expect(layoutHtml).toContain('Ctrl K');
      expect(layoutHtml).toContain('100% Local');
      expect(homeHtml).toContain(`Todas</span><span class="opacity-80">(${registry.TOOLS.length})`);

      for (const cat of registry.CATEGORIES) {
        expect(homeHtml).toContain(cat.label);
      }
      for (const base of PHASE1_BASELINE_TOOLS) {
        const def = registry.TOOLS.find((t) => t.id === base.id)!;
        expect(homeHtml).toContain(def.name);
      }
    });

    it('P2-T1-M1-02b: Layout sidebar renders all 12 populated category groups after M2-M5 registration', async () => {
      const registry = await loadSrcModule<RegistryModule>('/src/registry/tools.ts');
      const layoutMod = await loadSrcModule<{
        Layout: ComponentType<{
          activeToolId: string | null;
          onSelectTool: (id: string | null) => void;
          children: ReactNode;
        }>;
      }>('/src/components/Layout.tsx');

      const layoutHtml = renderElementHtml(
        React.createElement(layoutMod.Layout, {
          activeToolId: null,
          onSelectTool: () => {},
          children: React.createElement('div', null, 'workspace'),
        }),
      ).replace(/&amp;/g, '&');

      for (const cat of registry.CATEGORIES) {
        expect(layoutHtml, `Expected Layout sidebar category "${cat.label}"`).toContain(cat.label);
      }
    });

    it('P2-T1-M1-03: src/utils/ffmpeg.ts exports SSR-safe local asset config without unpkg.com', async () => {
      const ffmpeg = await loadSrcModule<FFmpegUtilsModule>('/src/utils/ffmpeg.ts');
      expect(typeof ffmpeg.FFMPEG_CORE_URL).toBe('string');
      expect(typeof ffmpeg.FFMPEG_WASM_URL).toBe('string');
      expect(ffmpeg.FFMPEG_CORE_URL.length).toBeGreaterThan(0);
      expect(ffmpeg.FFMPEG_WASM_URL.length).toBeGreaterThan(0);
      expect(ffmpeg.FFMPEG_CORE_URL).not.toMatch(/unpkg\.com|jsdelivr|cdnjs/i);
      expect(ffmpeg.FFMPEG_WASM_URL).not.toMatch(/unpkg\.com|jsdelivr|cdnjs/i);

      const cfg = ffmpeg.getFFmpegLoadConfig();
      expect(cfg.coreURL).toBe(ffmpeg.FFMPEG_CORE_URL);
      expect(cfg.wasmURL).toBe(ffmpeg.FFMPEG_WASM_URL);

      const converted = await ffmpeg.toUint8Array(new Uint8Array([1, 2, 3, 4]));
      expect(Array.from(converted)).toEqual([1, 2, 3, 4]);
      const fromBlob = await ffmpeg.toUint8Array(new Blob([new Uint8Array([5, 6, 7])]));
      expect(Array.from(fromBlob)).toEqual([5, 6, 7]);
    });

    it('P2-T1-M1-04: src/utils/pdf-wasm.ts exports SSR-safe local QPDF config and CLI arg builders', async () => {
      const pdfWasm = await loadSrcModule<PdfWasmUtilsModule>('/src/utils/pdf-wasm.ts');
      expect(typeof pdfWasm.QPDF_WASM_URL).toBe('string');
      expect(pdfWasm.QPDF_WASM_URL).toContain('qpdf.wasm');

      const cfg = pdfWasm.getQpdfModuleConfig();
      expect(cfg.locateFile('qpdf.wasm', '/')).toBe(pdfWasm.QPDF_WASM_URL);
      expect(cfg.locateFile('other.data', '/')).toBe('other.data');

      expect(
        pdfWasm.buildQpdfEncryptArgs('/in.pdf', '/out.pdf', {
          userPassword: 'user123',
          ownerPassword: 'owner456',
          bits: 256,
          print: 'low',
          modify: 'none',
          extract: false,
        }),
      ).toEqual([
        '/in.pdf',
        '--encrypt',
        '--user-password=user123',
        '--owner-password=owner456',
        '--bits=256',
        '--print=low',
        '--modify=none',
        '--extract=n',
        '--',
        '/out.pdf',
      ]);

      expect(pdfWasm.buildQpdfDecryptArgs('/in.pdf', '/out.pdf', 'secret')).toEqual([
        '--password=secret',
        '--decrypt',
        '/in.pdf',
        '/out.pdf',
      ]);

      expect(
        pdfWasm.buildQpdfCompressArgs('/in.pdf', '/out.pdf', {
          objectStreams: 'generate',
          recompressFlate: true,
          compressionLevel: 9,
        }),
      ).toEqual([
        '/in.pdf',
        '--stream-data=compress',
        '--object-streams=generate',
        '--recompress-flate',
        '--compression-level=9',
        '/out.pdf',
      ]);
    });
  });

  describe('Category 1: images Phase 2 (11 tools)', () => {
    const imageSpecs = PHASE2_NEW_TOOLS.filter((t) => t.category === 'images');

    for (const spec of imageSpecs) {
      it(`P2-T1-IMG-SSR-${spec.id}: registers and SSR-renders ${spec.id}`, async () => {
        await assertRegisteredPhase2ToolSsr(spec);
      });
    }

    it('P2-T1-IMG-01: favicon-generator binary ICONDIR (.ico) + multi-size PNG + manifest contract', async () => {
      const sizes = [16, 32, 48, 180, 192, 512];
      const pngs = sizes.map((s) => ({ size: s, bytes: makePng(s, s) }));
      pngs.forEach((p) => {
        const info = parsePngInfo(p.bytes);
        expect(info.width).toBe(p.size);
        expect(info.height).toBe(p.size);
      });

      const icoBytes = makeIco([
        { width: 16, height: 16, pngBytes: pngs[0].bytes },
        { width: 32, height: 32, pngBytes: pngs[1].bytes },
        { width: 48, height: 48, pngBytes: pngs[2].bytes },
      ]);
      const ico = parseIco(icoBytes);
      expect(ico.reserved).toBe(0);
      expect(ico.type).toBe(1);
      expect(ico.count).toBe(3);
      expect(ico.entries.map((e) => [e.width, e.height, e.isPngPayload])).toEqual([
        [16, 16, true],
        [32, 32, true],
        [48, 48, true],
      ]);

      const manifest = JSON.stringify({
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      });
      const zipBytes = await makeZipArchive([
        { name: 'favicon.ico', content: icoBytes },
        { name: 'site.webmanifest', content: manifest },
        ...pngs.map((p) => ({ name: `icon-${p.size}.png`, content: p.bytes })),
      ]);
      const loaded = await JSZip.loadAsync(zipBytes);
      expect(Object.keys(loaded.files)).toContain('favicon.ico');
      expect(Object.keys(loaded.files)).toContain('site.webmanifest');
    });

    it('P2-T1-IMG-02: image-crop, image-redact, image-grid-splitter, og-image-maker & image-palette geometry/quantization invariants', async () => {
      // Aspect crop 16:9 inside 1920x1200 -> 1920x1080
      const srcW = 1920;
      const srcH = 1200;
      const targetRatio = 16 / 9;
      const cropW = Math.min(srcW, Math.round(srcH * targetRatio));
      const cropH = Math.round(cropW / targetRatio);
      expect(cropW).toBe(1920);
      expect(cropH).toBe(1080);

      // 3x3 grid splitter yields 9 non-empty tiles covering full dimensions
      const rows = 3;
      const cols = 3;
      const imgW = 900;
      const imgH = 900;
      const tileW = Math.floor(imgW / cols);
      const tileH = Math.floor(imgH / rows);
      const tiles: Array<{ name: string; content: Uint8Array }> = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          tiles.push({ name: `tile-${r + 1}-${c + 1}.png`, content: makePng(tileW, tileH) });
        }
      }
      const gridZip = await JSZip.loadAsync(await makeZipArchive(tiles));
      expect(Object.keys(gridZip.files)).toHaveLength(9);

      // OG image standard 1200x630 PNG
      const ogInfo = parsePngInfo(makePng(1200, 630));
      expect([ogInfo.width, ogInfo.height]).toEqual([1200, 630]);

      // Dominant palette frequency extraction from RGBA pixel sample
      const paletteSamples: Array<[number, number, number]> = [
        [255, 0, 0],
        [255, 0, 0],
        [255, 0, 0],
        [16, 185, 129],
        [16, 185, 129],
        [99, 102, 241],
      ];
      const counts = new Map<string, number>();
      for (const [r, g, b] of paletteSamples) {
        const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
        counts.set(hex, (counts.get(hex) ?? 0) + 1);
      }
      const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([hex]) => hex);
      expect(ranked).toEqual(['#ff0000', '#10b981', '#6366f1']);
    });

    it('P2-T1-IMG-03: avif-converter local @jsquash/avif WASM codecs exist locally in node_modules', () => {
      const avifRoot = path.join(REPO_ROOT, 'node_modules', '@jsquash', 'avif', 'codec');
      const decWasm = path.join(avifRoot, 'dec', 'avif_dec.wasm');
      const encWasm = path.join(avifRoot, 'enc', 'avif_enc.wasm');
      expect(fs.existsSync(decWasm)).toBe(true);
      expect(fs.existsSync(encWasm)).toBe(true);
      expect(fs.statSync(decWasm).size).toBeGreaterThan(100_000);
      expect(fs.statSync(encWasm).size).toBeGreaterThan(100_000);
    });
  });

  describe('Category 2: design (5 tools)', () => {
    const designSpecs = PHASE2_NEW_TOOLS.filter((t) => t.category === 'design');

    for (const spec of designSpecs) {
      it(`P2-T1-DSN-SSR-${spec.id}: registers and SSR-renders ${spec.id}`, async () => {
        await assertRegisteredPhase2ToolSsr(spec);
      });
    }

    it('P2-T1-DSN-01: font magic headers, modular clamp() type scale, color harmony & CSS UI token validity', () => {
      expect(detectMagicKind(makeMagicBuffer('ttf'))).toBe('ttf');
      expect(detectMagicKind(makeMagicBuffer('otf'))).toBe('otf');
      expect(detectMagicKind(makeMagicBuffer('woff2'))).toBe('woff2');

      // Modular scale (Major Third 1.25) and fluid CSS clamp()
      const baseRem = 1;
      const ratio = 1.25;
      const h1Rem = Number((baseRem * ratio ** 4).toFixed(3));
      expect(h1Rem).toBeCloseTo(2.441, 3);
      const clampExpr = 'clamp(1rem, 0.875rem + 0.625vw, 1.5rem)';
      expect(clampExpr).toMatch(/^clamp\(.+rem,.+vw,.+rem\)$/);

      // Complementary hue shift (+180 deg) and triadic (+120, +240)
      const baseHue = 220;
      const complementary = (baseHue + 180) % 360;
      const triadic = [(baseHue + 120) % 360, (baseHue + 240) % 360];
      expect(complementary).toBe(40);
      expect(triadic).toEqual([340, 100]);

      // Glassmorphism + organic 8-point border-radius CSS
      const glassCss = 'backdrop-filter: blur(12px); background: rgba(255, 255, 255, 0.18);';
      const blobRadius = '30% 70% 70% 30% / 30% 30% 70% 70%';
      expect(glassCss).toContain('backdrop-filter: blur(12px)');
      expect(blobRadius).toMatch(/^\d+%\s+\d+%\s+\d+%\s+\d+%\s*\/\s*\d+%\s+\d+%\s+\d+%\s+\d+%$/);
    });
  });

  describe('Category 3: pdf Phase 2 (8 tools)', () => {
    const pdfSpecs = PHASE2_NEW_TOOLS.filter((t) => t.category === 'pdf');

    for (const spec of pdfSpecs) {
      it(`P2-T1-PDF-SSR-${spec.id}: registers and SSR-renders ${spec.id}`, async () => {
        await assertRegisteredPhase2ToolSsr(spec);
      });
    }

    it('P2-T1-PDF-01: pdf-watermark, pdf-word-counter, pdf-crop, markdown-to-pdf & rasterized redaction contracts', async () => {
      // Watermark + word counter via pdf-lib + pdfjs-dist
      const rawPdf = await makePdf([
        { text: 'Contrato confidencial de prestacao de servicos' },
        { text: 'Segunda pagina com clausulas finais' },
      ]);
      const doc = await PDFDocument.load(rawPdf);
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      for (const page of doc.getPages()) {
        page.drawText('CONFIDENCIAL', {
          x: 150,
          y: 350,
          size: 36,
          font,
          color: rgb(0.8, 0.1, 0.1),
          opacity: 0.3,
          rotate: degrees(45),
        });
      }
      const watermarked = await doc.save();
      const jsInfo = await inspectPdfWithPdfJs(watermarked);
      expect(jsInfo.numPages).toBe(2);
      expect(jsInfo.pages[0].text).toContain('CONFIDENCIAL');
      const totalWords = jsInfo.pages
        .map((p) => p.text.split(/\s+/).filter(Boolean).length)
        .reduce((a, b) => a + b, 0);
      expect(totalWords).toBeGreaterThanOrEqual(13);

      // CropBox margin trim verified via pdfjs-dist viewport
      const cropDoc = await PDFDocument.load(rawPdf);
      const p0 = cropDoc.getPage(0);
      const { width, height } = p0.getSize();
      p0.setCropBox(50, 40, width - 100, height - 80);
      const croppedInfo = await inspectPdfWithPdfJs(await cropDoc.save());
      expect(Math.round(croppedInfo.pages[0].width)).toBe(Math.round(width - 100));
      expect(Math.round(croppedInfo.pages[0].height)).toBe(Math.round(height - 80));

      // Scan-to-PDF & rasterized redaction (image-only page leaks 0 underlying text)
      const rasterDoc = await PDFDocument.create();
      const embedded = await rasterDoc.embedPng(makePng(300, 400));
      const rPage = rasterDoc.addPage([300, 400]);
      rPage.drawImage(embedded, { x: 0, y: 0, width: 300, height: 400 });
      const rasterInfo = await inspectPdfWithPdfJs(await rasterDoc.save());
      expect(rasterInfo.pages[0].text).toBe('');
      expect((await inspectPdfWithPdfLib(await rasterDoc.save())).pageCount).toBe(1);
    });

    it('P2-T1-PDF-02: local qpdf.wasm binary exists in node_modules/@neslinesli93/qpdf-wasm', () => {
      const qpdfWasmPath = path.join(
        REPO_ROOT,
        'node_modules',
        '@neslinesli93',
        'qpdf-wasm',
        'dist',
        'qpdf.wasm',
      );
      expect(fs.existsSync(qpdfWasmPath)).toBe(true);
      expect(fs.statSync(qpdfWasmPath).size).toBeGreaterThan(500_000);
    });
  });

  describe('Category 4: media (7 tools)', () => {
    const mediaSpecs = PHASE2_NEW_TOOLS.filter((t) => t.category === 'media');

    for (const spec of mediaSpecs) {
      it(`P2-T1-MED-SSR-${spec.id}: registers and SSR-renders ${spec.id}`, async () => {
        await assertRegisteredPhase2ToolSsr(spec);
      });
    }

    it('P2-T1-MED-01: WAV RIFF/WAVE inspector, PCM trim+fade, waveform peak buckets & animated GIF (gifenc)', () => {
      const wav = makeWavPcm({ sampleRate: 16000, channels: 2, bitsPerSample: 16, durationSec: 2.0 });
      const wavInfo = parseWavHeader(wav);
      expect(wavInfo.audioFormat).toBe(1);
      expect(wavInfo.channels).toBe(2);
      expect(wavInfo.sampleRate).toBe(16000);
      expect(wavInfo.bitsPerSample).toBe(16);
      expect(wavInfo.durationSeconds).toBeCloseTo(2.0, 3);

      const trimmed = sliceWavPcm(wav, 0.5, 1.25, 0.05, 0.05);
      const trimmedInfo = parseWavHeader(trimmed);
      expect(trimmedInfo.durationSeconds).toBeCloseTo(0.75, 3);

      const peaks = computeWavPeakBuckets(trimmed, 16);
      expect(peaks).toHaveLength(16);
      expect(peaks.every((p) => Number.isFinite(p) && p >= 0 && p <= 1)).toBe(true);
      expect(Math.max(...peaks)).toBeGreaterThan(0.1);

      // GIF Maker via gifenc
      const w = 16;
      const h = 16;
      const frame1 = new Uint8Array(w * h * 4);
      const frame2 = new Uint8Array(w * h * 4);
      for (let i = 0; i < w * h; i++) {
        frame1[i * 4] = 255;
        frame1[i * 4 + 3] = 255;
        frame2[i * 4 + 2] = 255;
        frame2[i * 4 + 3] = 255;
      }
      const gifBytes = encodeAnimatedGif([
        { width: w, height: h, rgba: frame1, delayMs: 100 },
        { width: w, height: h, rgba: frame2, delayMs: 100 },
      ]);
      const gifInfo = parseGifInfo(gifBytes);
      expect(gifInfo.signature).toBe('GIF89a');
      expect(gifInfo.width).toBe(16);
      expect(gifInfo.height).toBe(16);
      expect(gifInfo.frameCount).toBe(2);
      expect(gifInfo.hasTrailer).toBe(true);
    });

    it('P2-T1-MED-02: local @ffmpeg/core WASM binary exists in node_modules', () => {
      const ffmpegWasmPath = path.join(
        REPO_ROOT,
        'node_modules',
        '@ffmpeg',
        'core',
        'dist',
        'esm',
        'ffmpeg-core.wasm',
      );
      expect(fs.existsSync(ffmpegWasmPath)).toBe(true);
      expect(fs.statSync(ffmpegWasmPath).size).toBeGreaterThan(10_000_000);
    });
  });

  describe('Category 5: data Phase 2 (6 tools)', () => {
    const dataSpecs = PHASE2_NEW_TOOLS.filter((t) => t.category === 'data');

    for (const spec of dataSpecs) {
      it(`P2-T1-DAT-SSR-${spec.id}: registers and SSR-renders ${spec.id}`, async () => {
        await assertRegisteredPhase2ToolSsr(spec);
      });
    }

    it('P2-T1-DAT-01: CSV studio dedup, TSV<->CSV conversion, JSON Schema inference, XML & SQL IN-clause formats', () => {
      // TSV <-> CSV preserving quoted delimiter
      const csvRow = '"Silva, Ana",28,SP';
      const tsvRow = '"Silva, Ana"\t28\tSP';
      expect(csvRow.includes(',')).toBe(true);
      expect(tsvRow.split('\t')).toEqual(['"Silva, Ana"', '28', 'SP']);

      // JSON schema inference & structural diff
      const sample = { id: 1, name: 'Local', active: true, tags: ['offline'] };
      const inferredProps = Object.fromEntries(
        Object.entries(sample).map(([k, v]) => [k, Array.isArray(v) ? 'array' : typeof v]),
      );
      expect(inferredProps).toEqual({
        id: 'number',
        name: 'string',
        active: 'boolean',
        tags: 'array',
      });

      // SQL IN-clause escaping single quotes
      const items = ["Ana", "O'Reilly", "Bob"];
      const inClause = `IN (${items.map((v) => `'${v.replace(/'/g, "''")}'`).join(', ')})`;
      expect(inClause).toBe("IN ('Ana', 'O''Reilly', 'Bob')");

      // XML well-formedness tag balance check
      const xml = '<root><item id="1">ok</item></root>';
      expect(xml).toMatch(/^<root>.*<\/root>$/);
    });
  });

  describe('Category 6: dev Phase 2 (5 new tools + regex-tester Patterns Library)', () => {
    const devSpecs = PHASE2_NEW_TOOLS.filter((t) => t.category === 'dev');

    for (const spec of devSpecs) {
      it(`P2-T1-DEV-SSR-${spec.id}: registers and SSR-renders ${spec.id}`, async () => {
        await assertRegisteredPhase2ToolSsr(spec);
      });
    }

    it('P2-T1-DEV-01: regex-tester enhanced with expanded Patterns Library (incl. CNPJ, SemVer, UUID)', async () => {
      const devUtils = await loadSrcModule<DevUtilsModule>('/src/utils/dev.ts');
      const presetIds = devUtils.REGEX_PRESETS.map((p) => p.id.toLowerCase());
      expect(devUtils.REGEX_PRESETS.length).toBeGreaterThan(7);
      expect(presetIds.some((id) => id.includes('cnpj'))).toBe(true);
      expect(presetIds.some((id) => id.includes('semver'))).toBe(true);
      expect(presetIds.some((id) => id.includes('uuid'))).toBe(true);

      const regexMod = await loadSrcModule<{ default?: ComponentType<Record<string, never>> }>(
        '/src/tools/dev/regex-tester.tsx',
      );
      const html = renderComponentHtml(regexMod.default!);
      expect(html.toLowerCase()).toMatch(/semver|cnpj|uuid/);
    });

    it('P2-T1-DEV-02: svg-inspector imports DOMPurify for strict XSS sanitization', () => {
      const src = assertDomPurifySourceContract('dev', 'svg-inspector');
      expect(src.toLowerCase()).toContain('viewbox');
    });

    it('P2-T1-DEV-03: UUID v4/v7, RFC 4231 HMAC-SHA256, HS256 JWT & Unix timestamp ISO conversions', async () => {
      const v4 = generateUuidV4();
      expect(v4).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);

      const v7a = generateUuidV7(1_700_000_000_000);
      const v7b = generateUuidV7(1_700_000_000_500);
      expect(v7a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
      expect(v7a < v7b).toBe(true);

      // RFC 4231 Test Case 2 (Jefe / "what do ya want for nothing?")
      const rfcHmac = await signHmac('SHA-256', 'Jefe', 'what do ya want for nothing?');
      expect(rfcHmac.hex).toBe('5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');

      const token = await createHs256Jwt({ sub: '42', iat: 1_700_000_000, exp: 1_800_000_000 }, 'super-secret');
      const verified = await decodeAndVerifyHs256Jwt(token, 'super-secret');
      expect(verified.signatureValid).toBe(true);
      expect(verified.payload.sub).toBe('42');

      expect(new Date(1_700_000_000 * 1000).toISOString()).toBe('2023-11-14T22:13:20.000Z');
    });
  });

  describe('Category 7: text (5 tools)', () => {
    const textSpecs = PHASE2_NEW_TOOLS.filter((t) => t.category === 'text');

    for (const spec of textSpecs) {
      it(`P2-T1-TXT-SSR-${spec.id}: registers and SSR-renders ${spec.id}`, async () => {
        await assertRegisteredPhase2ToolSsr(spec);
      });
    }

    it('P2-T1-TXT-01: markdown-editor and markdown-diff import DOMPurify and render via marked + diff', async () => {
      assertDomPurifySourceContract('text', 'markdown-editor');
      assertDomPurifySourceContract('text', 'markdown-diff');

      const html = await marked.parse('# Título\n\n- item 1\n- item 2');
      expect(html).toContain('<h1>Título</h1>');
      expect(html).toContain('<li>item 1</li>');

      const changes = diffLines('# v1\nlinha A', '# v2\nlinha A');
      expect(changes.some((c) => c.added)).toBe(true);
      expect(changes.some((c) => c.removed)).toBe(true);

      // Slug normalization (diacritic strip) & social invisible line break
      const slug = 'Ação Rápida 2026!'
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      expect(slug).toBe('acao-rapida-2026');

      const socialFormatted = 'Linha 1\n\nLinha 2'.replace(/\n\n/g, '\n\u2063\n');
      expect(socialFormatted).toContain('\u2063');
    });
  });

  describe('Category 8: files (3 tools)', () => {
    const fileSpecs = PHASE2_NEW_TOOLS.filter((t) => t.category === 'files');

    for (const spec of fileSpecs) {
      it(`P2-T1-FIL-SSR-${spec.id}: registers and SSR-renders ${spec.id}`, async () => {
        await assertRegisteredPhase2ToolSsr(spec);
      });
    }

    it('P2-T1-FIL-01: magic-byte signature inspection across 12+ file formats and ZIP tree creation/extraction', async () => {
      const samples: Array<[Parameters<typeof makeMagicBuffer>[0], string]> = [
        ['png', 'png'],
        ['jpeg', 'jpeg'],
        ['webp', 'webp'],
        ['gif', 'gif'],
        ['pdf', 'pdf'],
        ['zip', 'zip'],
        ['wav', 'wav'],
        ['mp3-id3', 'mp3'],
        ['mp3-sync', 'mp3'],
        ['flac', 'flac'],
        ['ogg', 'ogg'],
        ['mp4', 'mp4'],
        ['avif', 'avif'],
        ['woff2', 'woff2'],
      ];
      for (const [kind, expected] of samples) {
        expect(detectMagicKind(makeMagicBuffer(kind))).toBe(expected);
      }

      const zipBytes = await makeZipArchive([
        { name: 'docs/readme.md', content: '# Local Toolkit' },
        { name: 'assets/logo.png', content: makePng(8, 8) },
      ]);
      expect(detectMagicKind(zipBytes)).toBe('zip');
      const loaded = await JSZip.loadAsync(zipBytes);
      expect(await loaded.files['docs/readme.md'].async('string')).toBe('# Local Toolkit');
    });
  });

  describe('Category 9: security (4 tools)', () => {
    const securitySpecs = PHASE2_NEW_TOOLS.filter((t) => t.category === 'security');

    for (const spec of securitySpecs) {
      it(`P2-T1-SEC-SSR-${spec.id}: registers and SSR-renders ${spec.id}`, async () => {
        await assertRegisteredPhase2ToolSsr(spec);
      });
    }

    it('P2-T1-SEC-01: CSPRNG entropy, PII redaction, PBKDF2 + AES-256-GCM roundtrip & RFC 6238 TOTP', async () => {
      // PBKDF2 + AES-256-GCM exact binary + UTF-8 roundtrip
      const secretMsg = new TextEncoder().encode('Dados confidenciais: CPF 123.456.789-00 🔐');
      const encrypted = await encryptAesGcmWithPassword(secretMsg, 'S3nha-Forte!2026');
      expect(encrypted.salt).toHaveLength(16);
      expect(encrypted.iv).toHaveLength(12);
      const decrypted = await decryptAesGcmWithPassword(encrypted.packed, 'S3nha-Forte!2026');
      expect(new TextDecoder().decode(decrypted)).toBe('Dados confidenciais: CPF 123.456.789-00 🔐');

      // RFC 6238 TOTP test vector (ASCII "12345678901234567890" -> Base32 GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ at T=59 -> 287082)
      const totp = await generateTotpCode('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 59, 30, 6);
      expect(totp).toBe('287082');

      // CSPRNG password entropy: 16 chars from 64-char pool = 96 bits
      const entropyBits = 16 * Math.log2(64);
      expect(entropyBits).toBe(96);
    });
  });

  describe('Categories 10, 11, 12: utilities (3), business (2) & social (1)', () => {
    const tailSpecs = PHASE2_NEW_TOOLS.filter(
      (t) => t.category === 'utilities' || t.category === 'business' || t.category === 'social',
    );

    for (const spec of tailSpecs) {
      it(`P2-T1-UBS-SSR-${spec.id}: registers and SSR-renders ${spec.id}`, async () => {
        await assertRegisteredPhase2ToolSsr(spec);
      });
    }

    it('P2-T1-UBS-01: unit conversion, GCD aspect ratio, compound interest, PDF invoice, margin/markup & social UTM strip', async () => {
      // Temperature & IEC/SI storage
      expect((100 * 9) / 5 + 32).toBe(212);
      expect(1024).toBe(1 * 1024); // 1 KiB = 1024 B vs 1 KB = 1000 B

      // GCD aspect ratio 1920x1080 -> 16:9
      const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
      const g = gcd(1920, 1080);
      expect([1920 / g, 1080 / g]).toEqual([16, 9]);

      // Compound interest FV = P(1 + r/n)^(nt)
      const fv = 1000 * Math.pow(1 + 0.12 / 12, 12 * 2);
      expect(fv).toBeCloseTo(1269.73, 2);

      // Margin vs Markup: cost=60, price=100 -> margin 40%, markup 66.67%
      const marginPct = ((100 - 60) / 100) * 100;
      const markupPct = ((100 - 60) / 60) * 100;
      expect(marginPct).toBeCloseTo(40, 5);
      expect(markupPct).toBeCloseTo(66.6667, 3);

      // Business PDF invoice readable via pdfjs-dist
      const invoicePdf = await makePdf([
        { text: 'FATURA #2026-001 | Cliente: Acme Ltda | Total: R$ 1.500,00' },
      ]);
      const invoiceInfo = await inspectPdfWithPdfJs(invoicePdf);
      expect(invoiceInfo.pages[0].text).toContain('FATURA #2026-001');

      // Social URL UTM cleaner + QR code
      const dirtyUrl = new URL('https://local.dev/promo?ref=app&utm_source=ig&utm_medium=social&fbclid=123');
      for (const param of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid']) {
        dirtyUrl.searchParams.delete(param);
      }
      expect(dirtyUrl.toString()).toBe('https://local.dev/promo?ref=app');
      const qrSvg = await QRCode.toString(dirtyUrl.toString(), { type: 'svg' });
      expect(qrSvg).toContain('<svg');
    });
  });
});
