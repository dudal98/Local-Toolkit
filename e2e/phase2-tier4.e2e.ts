import fs from 'node:fs';
import path from 'node:path';
import React, { type ComponentType, type ReactNode } from 'react';
import { afterAll, describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { marked } from 'marked';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import QRCode from 'qrcode';
import {
  ALL_CATEGORY_IDS,
  REPO_ROOT,
  captureDownloadAsZip,
  closeViteLoader,
  installBrowserStubs,
  loadSrcModule,
  renderComponentHtml,
  renderElementHtml,
  type FileUtilsModule,
  type RegistryModule,
} from './helpers/vite-loader';
import {
  ALL_EXPECTED_TOOLS,
  CATEGORY_SAMPLE_SEARCH_TERMS,
  EXPECTED_CATEGORY_COUNTS,
} from './helpers/phase2-catalog';
import {
  collectFilesRecursive,
  digestHex,
  inspectPdfWithPdfJs,
  makePdf,
  makePng,
  parsePngInfo,
} from './helpers/fixtures';
import {
  createHs256Jwt,
  decodeAndVerifyHs256Jwt,
  decryptAesGcmWithPassword,
  detectMagicKind,
  encodeAnimatedGif,
  encryptAesGcmWithPassword,
  generateUuidV7,
  isSafeZipEntryPath,
  makeIco,
  makeWavPcm,
  makeZipArchive,
  parseGifInfo,
  parseIco,
  parseWavHeader,
  sliceWavPcm,
} from './helpers/phase2-fixtures';

afterAll(async () => {
  await closeViteLoader();
});

describe('Phase 2 Tier 4 — Real-World Workflows, Full 79-Tool SSR & dist/ Zero-CDN/WASM Audit', () => {
  it('T4-P2-01: Freelancer Invoice & Encrypted Offline Backup Pack (margin -> invoice PDF -> ZIP -> AES-256-GCM -> SHA-256)', async () => {
    const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
    const cost = 1200;
    const margin = 0.3;
    const total = Number((cost / (1 - margin)).toFixed(2));
    expect(total).toBeCloseTo(1714.29, 2);

    const invoicePdf = await makePdf([
      { text: `RECIBO DE SERVICO | Valor: R$ ${total.toFixed(2)} | Cliente: Studio BR` },
    ]);
    const pdfInfo = await inspectPdfWithPdfJs(invoicePdf);
    expect(pdfInfo.pages[0].text).toContain('RECIBO DE SERVICO');

    const { bytes: zipBytes } = await captureDownloadAsZip(
      fileUtils,
      [
        { name: 'fatura-2026.pdf', data: invoicePdf },
        { name: 'resumo.json', data: JSON.stringify({ total, marginPct: 30 }) },
      ],
      'backup-fiscal.zip',
    );
    expect(detectMagicKind(zipBytes)).toBe('zip');

    const { packed } = await encryptAesGcmWithPassword(zipBytes, 'ChaveMestra#2026', 10_000);
    const decryptedZip = await decryptAesGcmWithPassword(packed, 'ChaveMestra#2026', 10_000);
    expect(await digestHex('SHA-256', decryptedZip)).toBe(await digestHex('SHA-256', zipBytes));
  });

  it('T4-P2-02: Open-Source Web Release Kit (Favicon .ico + OG 1200x630 + Markdown Docs PDF + ZIP)', async () => {
    const ico = makeIco([{ width: 16, height: 16 }, { width: 32, height: 32 }, { width: 48, height: 48 }]);
    expect(parseIco(ico).count).toBe(3);

    const og = makePng(1200, 630);
    expect(parsePngInfo(og)).toMatchObject({ width: 1200, height: 630 });

    const docsHtml = await marked.parse('# Release v2.0\n\n- 100% Offline\n- Zero CDN');
    expect(docsHtml).toContain('<h1>Release v2.0</h1>');

    const docsPdf = await makePdf([{ text: 'Release v2.0 — 100% Offline Zero CDN' }]);
    const zipBytes = await makeZipArchive([
      { name: 'favicon.ico', content: ico },
      { name: 'og-preview.png', content: og },
      { name: 'RELEASE.pdf', content: docsPdf },
    ]);

    const zip = await JSZip.loadAsync(zipBytes);
    expect(Object.keys(zip.files).every((entry) => isSafeZipEntryPath(entry))).toBe(true);
    expect(Object.keys(zip.files).sort()).toEqual(['RELEASE.pdf', 'favicon.ico', 'og-preview.png']);
  });

  it('T4-P2-03: PII-Safe Support Log & CSV Triage Pipeline (redact PII -> SQL IN -> UUID -> JWT audit)', async () => {
    const rawCsv = 'user,email,cpf\n1,dev@empresa.com,123.456.789-00\n2,ops@empresa.com,987.654.321-11';
    const sanitizedCsv = rawCsv
      .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]')
      .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, '[REDACTED_CPF]');
    expect(sanitizedCsv).not.toContain('dev@empresa.com');
    expect(sanitizedCsv).not.toContain('987.654.321-11');

    const batchId = generateUuidV7();
    const sql = `INSERT INTO triage_batches (id) VALUES ('${batchId}');`;
    expect(sql).toContain(batchId);

    const auditJwt = await createHs256Jwt({ batchId, rows: 2 }, 'audit-hmac-key');
    const verified = await decodeAndVerifyHs256Jwt(auditJwt, 'audit-hmac-key');
    expect(verified.signatureValid).toBe(true);
    expect(verified.payload.batchId).toBe(batchId);
  });

  it('T4-P2-04: Media Asset Trim, Animated GIF & Magic-Byte Forensic Verification', () => {
    const wav = makeWavPcm({ sampleRate: 16000, channels: 1, durationSec: 2.0 });
    const clip = sliceWavPcm(wav, 0.2, 1.2, 0.05, 0.05);
    expect(parseWavHeader(clip).durationSeconds).toBeCloseTo(1.0, 3);
    expect(detectMagicKind(clip)).toBe('wav');

    const rgba = new Uint8Array(16 * 16 * 4);
    for (let i = 0; i < 16 * 16; i++) {
      rgba[i * 4 + 1] = 200;
      rgba[i * 4 + 3] = 255;
    }
    const gif = encodeAnimatedGif([
      { width: 16, height: 16, rgba, delayMs: 80 },
      { width: 16, height: 16, rgba, delayMs: 80 },
    ]);
    expect(detectMagicKind(gif)).toBe('gif');
    expect(parseGifInfo(gif).frameCount).toBe(2);
  });

  it('T4-P2-05: Social Campaign Copy, UTM Cleaner, Aspect Ratio & QR Code Kit', async () => {
    const rawUrl = new URL('https://local-toolkit.dev/tools?cat=media&utm_source=linkedin&fbclid=xyz');
    rawUrl.searchParams.delete('utm_source');
    rawUrl.searchParams.delete('fbclid');
    expect(rawUrl.toString()).toBe('https://local-toolkit.dev/tools?cat=media');

    const qrSvg = await QRCode.toString(rawUrl.toString(), { type: 'svg' });
    expect(qrSvg).toContain('<svg');

    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const page = doc.addPage([595.28, 841.89]);
    page.drawText(`Campanha: ${rawUrl.toString()}`, { x: 40, y: 780, size: 12, font });
    const info = await inspectPdfWithPdfJs(await doc.save());
    expect(info.pages[0].text).toContain('cat=media');
  });

  it('T4-P2-06: Full 12-Category, 79-Tool App Shell, Dynamic Counts, Search & Lazy SSR Smoke', async () => {
    const { storageMap } = installBrowserStubs();
    storageMap.set('lt-theme', 'dark');

    const registry = await loadSrcModule<RegistryModule>('/src/registry/tools.ts');
    expect(registry.CATEGORIES.map((c) => c.id)).toEqual([...ALL_CATEGORY_IDS]);
    expect(registry.TOOLS.length).toBeGreaterThanOrEqual(ALL_EXPECTED_TOOLS.length);

    for (const catId of ALL_CATEGORY_IDS) {
      const catCount = registry.TOOLS.filter((t) => t.category === catId).length;
      expect(catCount, `Category "${catId}" count mismatch`).toBeGreaterThanOrEqual(
        EXPECTED_CATEGORY_COUNTS[catId],
      );
      const term = CATEGORY_SAMPLE_SEARCH_TERMS[catId];
      const searchHits = registry.TOOLS.filter(
        (t) =>
          t.category === catId &&
          (t.name.toLowerCase().includes(term) ||
            t.description.toLowerCase().includes(term) ||
            t.keywords.some((k) => k.toLowerCase().includes(term))),
      );
      expect(searchHits.length, `Expected search hit for "${term}" in "${catId}"`).toBeGreaterThan(0);
    }

    const appMod = await loadSrcModule<{ default: ComponentType<Record<string, never>> }>('/src/App.tsx');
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

    const appHtml = renderComponentHtml(appMod.default);
    expect(appHtml).toContain('Local Toolkit');
    expect(appHtml).toContain(`${registry.TOOLS.length} ferramentas`);

    const homeHtml = renderElementHtml(React.createElement(homeMod.Home, { onSelectTool: () => {} })).replace(
      /&amp;/g,
      '&',
    );
    for (const tool of registry.TOOLS) {
      expect(homeHtml).toContain(tool.name);
    }

    const layoutHtml = renderElementHtml(
      React.createElement(layoutMod.Layout, {
        activeToolId: ALL_EXPECTED_TOOLS[0].id,
        onSelectTool: () => {},
        children: React.createElement('div', null, 'ok'),
      }),
    );
    expect(layoutHtml).toContain('ok');

    // Every one of the 79 expected tools maps 1:1 to /src/tools/<category>/<id>.tsx and SSR-renders safely
    for (const expected of ALL_EXPECTED_TOOLS) {
      const found = registry.TOOLS.find((t) => t.id === expected.id);
      expect(found, `Tool "${expected.id}" not found in registry.TOOLS`).toBeDefined();
      expect(found?.category).toBe(expected.category);

      const mod = await loadSrcModule<{ default?: ComponentType<Record<string, never>> }>(
        `/src/tools/${expected.category}/${expected.id}.tsx`,
      );
      expect(typeof mod.default, `Missing default export in /src/tools/${expected.category}/${expected.id}.tsx`).toBe(
        'function',
      );
      const html = renderComponentHtml(mod.default!);
      expect(html.length).toBeGreaterThan(50);
    }
  });

  it('T4-P2-07: Production Bundle (dist/) Zero-CDN, 79 Tool Chunks, PDF Worker & All 3 WASM Asset Families Audit', async () => {
    const distDir = path.join(REPO_ROOT, 'dist');
    const distIndexPath = path.join(distDir, 'index.html');
    const assetsDir = path.join(distDir, 'assets');

    expect(fs.existsSync(distIndexPath)).toBe(true);
    expect(fs.existsSync(assetsDir)).toBe(true);

    const distHtml = fs.readFileSync(distIndexPath, 'utf8');
    expect(distHtml).not.toMatch(/https?:\/\//i);
    expect(distHtml).toMatch(/\/?assets\/[^"']+\.js/);

    const assetFiles = fs.readdirSync(assetsDir);
    expect(assetFiles.some((f) => /^pdf\.worker\.min-.*\.mjs$/.test(f))).toBe(true);

    // Every one of the 79 tools must have a built lazy chunk in dist/assets/*.js
    for (const expected of ALL_EXPECTED_TOOLS) {
      expect(
        assetFiles.some((f) => f.endsWith('.js') && f.includes(expected.id)),
        `Missing lazy chunk in dist/assets/ for "${expected.id}"`,
      ).toBe(true);
    }

    // Local non-empty .wasm binaries required for @ffmpeg/core, @neslinesli93/qpdf-wasm, and @jsquash/avif
    const wasmFiles = assetFiles.filter((f) => f.endsWith('.wasm'));
    const checkNonEmptyWasm = (pattern: RegExp, label: string) => {
      const matches = wasmFiles.filter((f) => pattern.test(f));
      expect(matches.length, `Missing local ${label} .wasm binary in dist/assets/`).toBeGreaterThan(0);
      for (const wf of matches) {
        expect(fs.statSync(path.join(assetsDir, wf)).size, `Empty WASM file ${wf}`).toBeGreaterThan(0);
      }
    };
    checkNonEmptyWasm(/ffmpeg-core/i, '@ffmpeg/core');
    checkNonEmptyWasm(/qpdf/i, '@neslinesli93/qpdf-wasm');
    checkNonEmptyWasm(/avif_dec/i, '@jsquash/avif (decoder)');
    checkNonEmptyWasm(/avif_enc/i, '@jsquash/avif (encoder)');

    // Zero CDN/tracker domains across index.html, src/, and dist/
    const cdnTrackerRegex =
      /cdnjs\.cloudflare\.com|unpkg\.com|cdn\.jsdelivr\.net|esm\.sh|cdn\.skypack\.dev|ga\.jspm\.io|fonts\.googleapis\.com|googletagmanager|google-analytics|plausible\.io|sentry\.io/i;
    const distFetchRegex =
      /\bfetch\s*\(\s*["'`]https?:\/\/(?!(?:localhost|127\.0\.0\.1)(?:[:/"'`]|$))/i;
    const distRemoteImportRegex = /\bimport\s*\(\s*["'`]https?:\/\//i;
    const auditFiles = [
      path.join(REPO_ROOT, 'index.html'),
      ...collectFilesRecursive(path.join(REPO_ROOT, 'src'), ['.ts', '.tsx', '.css']),
      ...collectFilesRecursive(distDir, ['.html', '.js', '.mjs', '.css']),
    ];
    for (const file of auditFiles) {
      const text = fs.readFileSync(file, 'utf8');
      expect(text, `CDN/tracker domain found in ${file}`).not.toMatch(cdnTrackerRegex);
      if (file.startsWith(distDir)) {
        // Check for remote fetch("https://...") / import("https://...") without false-flagging Emscripten doc strings or exact localhost/127.0.0.1 checks
        expect(text, `Remote HTTP(S) fetch found in ${file}`).not.toMatch(distFetchRegex);
        expect(text, `Remote HTTP(S) dynamic import found in ${file}`).not.toMatch(distRemoteImportRegex);
      }
    }

    // Zero literal fetch(, XMLHttpRequest, sendBeacon, new WebSocket, or remote import() in src/**/*.{ts,tsx}
    const srcCodeFiles = collectFilesRecursive(path.join(REPO_ROOT, 'src'), ['.ts', '.tsx']);
    for (const file of srcCodeFiles) {
      const text = fs.readFileSync(file, 'utf8');
      expect(text, `Forbidden network API found in ${file}`).not.toMatch(
        /\bfetch\s*\(|XMLHttpRequest|sendBeacon|new\s+WebSocket|\bimport\s*\(\s*["'`]https?:\/\//i,
      );
    }
  });
});
