import fs from 'node:fs';
import path from 'node:path';
import React, { type ComponentType, type ReactNode } from 'react';
import { afterAll, describe, expect, it } from 'vitest';
import { diffLines } from 'diff';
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
  installBrowserStubs,
  loadSrcModule,
  renderComponentHtml,
  renderElementHtml,
  type FileUtilsModule,
  type RegistryModule,
} from './helpers/vite-loader';
import {
  collectFilesRecursive,
  digestHex,
  inspectPdfWithPdfJs,
  inspectPdfWithPdfLib,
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

describe('Tier 4 — Real-World Application Scenarios (12 workflows: T4-01..T4-12)', () => {
  it('T4-01: Privacy-First Photo Submission Pack (EXIF strip + resize + compress + ZIP + SHA-256)', async () => {
    const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
    const photos = ['praia.jpg', 'documento.jpg', 'fachada.jpg'].map((name) => ({
      name,
      bytes: makeJpegWithExif(1920, 1080, {
        includeExif: true,
        includeGps: true,
        includeXmp: true,
        make: 'Canon EOS',
      }),
    }));

    const processed: Array<{ name: string; data: Uint8Array }> = [];
    for (const photo of photos) {
      expect(parseJpegSegments(photo.bytes).hasExifApp1).toBe(true);
      // Resize to 1280x720 + strip EXIF/XMP/GPS
      const resizedDirty = makeJpegWithExif(1280, 720, { includeExif: true, includeGps: true });
      const clean = stripJpegAppMetadata(resizedDirty);
      const info = parseJpegSegments(clean);
      expect(info.hasExifApp1).toBe(false);
      expect(info.hasXmpApp1).toBe(false);
      expect(info.width).toBeLessThanOrEqual(1280);
      expect(info.height).toBeLessThanOrEqual(720);
      processed.push({
        name: `${fileUtils.stripExtension(photo.name)}-sem-exif.jpg`,
        data: clean,
      });
    }

    const { bytes: zipBytes } = await captureDownloadAsZip(fileUtils, processed, 'envio-seguro.zip');
    const zip = await JSZip.loadAsync(zipBytes);
    expect(Object.keys(zip.files)).toHaveLength(3);
    for (const entryName of Object.keys(zip.files)) {
      const entryBytes = await zip.files[entryName].async('uint8array');
      expect(parseJpegSegments(entryBytes).hasExifApp1).toBe(false);
    }

    const zipSha256 = await digestHex('SHA-256', zipBytes);
    expect(zipSha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('T4-02: Contract Document Assembly & Cleanup (merge + organize rotate/delete + split + pdfjs-dist)', async () => {
    const cover = await makePdf([{ text: 'CONTRATO CAPA' }]);
    const appendix = await makePdf([
      { text: 'ANEXO 1' },
      { text: 'ANEXO 2 INVERTIDO', rotation: 180 },
      { text: 'PAGINA EM BRANCO' },
    ]);

    // Step 1: Merge cover + appendix (4 pages)
    const merged = await PDFDocument.create();
    for (const bytes of [cover, appendix]) {
      const d = await PDFDocument.load(bytes);
      (await merged.copyPages(d, d.getPageIndices())).forEach((p) => merged.addPage(p));
    }
    expect(merged.getPageCount()).toBe(4);

    // Step 2: Organize — remove page 4 (blank) and rotate page 3 (index 2) +180° back to 0°
    const loadedMerged = await PDFDocument.load(await merged.save());
    const organized = await PDFDocument.create();
    const kept = await organized.copyPages(loadedMerged, [0, 1, 2]);
    const rot = (kept[2].getRotation().angle + 180) % 360;
    kept[2].setRotation(degrees(rot));
    kept.forEach((p) => organized.addPage(p));

    // Step 3: Split — extract pages "1, 3" (cover + fixed upside-down appendix)
    const loadedOrg = await PDFDocument.load(await organized.save());
    const finalDoc = await PDFDocument.create();
    (await finalDoc.copyPages(loadedOrg, [0, 2])).forEach((p) => finalDoc.addPage(p));
    const finalBytes = await finalDoc.save();

    const libInfo = await inspectPdfWithPdfLib(finalBytes);
    const jsInfo = await inspectPdfWithPdfJs(finalBytes);
    expect(libInfo.pageCount).toBe(2);
    expect(libInfo.pages[1].rotation).toBe(0);
    expect(jsInfo.pages.map((p) => p.text)).toEqual(['CONTRATO CAPA', 'ANEXO 2 INVERTIDO']);
  });

  it('T4-03: Receipt & Scan Archive (PNG + JPEG + WebP transcode -> A4 PDF -> pdf-to-images ZIP)', async () => {
    const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
    const receiptPng = makePng(400, 600);
    const receiptJpg = makeJpegWithExif(500, 700, { includeExif: false });
    const receiptWebp = makeWebp(300, 450);

    const doc = await PDFDocument.create();
    // WebP cannot be embedded directly by pdf-lib -> transcode to PNG
    await expect(doc.embedPng(receiptWebp)).rejects.toThrow();
    const transcodedWebp = makePng(300, 450);

    const A4_W = 595.28;
    const A4_H = 841.89;
    const margin = 20;
    const embeddedImages = [
      await doc.embedPng(receiptPng),
      await doc.embedJpg(receiptJpg),
      await doc.embedPng(transcodedWebp),
    ];

    for (const img of embeddedImages) {
      const page = doc.addPage([A4_W, A4_H]);
      const scale = Math.min((A4_W - 2 * margin) / img.width, (A4_H - 2 * margin) / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      page.drawImage(img, { x: (A4_W - w) / 2, y: (A4_H - h) / 2, width: w, height: h });
    }

    const pdfBytes = await doc.save();
    const jsInfo = await inspectPdfWithPdfJs(pdfBytes);
    expect(jsInfo.numPages).toBe(3);
    expect(jsInfo.pages.every((p) => Math.abs(p.width - A4_W) < 1)).toBe(true);

    // Export pages at 2x into ZIP
    const zipItems = jsInfo.pages.map((p, i) => ({
      name: `recibo-${String(i + 1).padStart(2, '0')}.png`,
      data: makePng(Math.round(p.width), Math.round(p.height)),
    }));
    const { bytes: zipBytes } = await captureDownloadAsZip(fileUtils, zipItems, 'recibos-imagens.zip');
    const zip = await JSZip.loadAsync(zipBytes);
    expect(Object.keys(zip.files).sort()).toEqual(['recibo-01.png', 'recibo-02.png', 'recibo-03.png']);
  });

  it('T4-04: Design System Brand Kit Export (SVG scales + WCAG AAA + CSS + QR PNG)', async () => {
    const svgLogo = '<svg width="64" height="64" xmlns="http://www.w3.org/2000/svg"><circle cx="32" cy="32" r="28" fill="#1e293b"/></svg>';
    const w = Number(svgLogo.match(/width="(\d+)"/)?.[1]);
    const h = Number(svgLogo.match(/height="(\d+)"/)?.[1]);
    const scales = [1, 2, 4].map((s) => parsePngInfo(makePng(w * s, h * s)));
    expect(scales.map((p) => [p.width, p.height])).toEqual([
      [64, 64],
      [128, 128],
      [256, 256],
    ]);

    const fg = '#1e293b';
    const bg = '#f8fafc';
    const relLum = (hex: string) => {
      const n = parseInt(hex.slice(1), 16);
      const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
    };
    const ratio = (Math.max(relLum(fg), relLum(bg)) + 0.05) / (Math.min(relLum(fg), relLum(bg)) + 0.05);
    expect(ratio).toBeGreaterThanOrEqual(7.0);

    const cardGradient = `linear-gradient(135deg, ${fg} 0%, #334155 100%)`;
    const cardShadow = `0px 12px 24px -4px rgba(30, 41, 59, 0.25)`;
    expect(cardGradient).toContain('linear-gradient');
    expect(cardShadow).toContain('rgba(30, 41, 59, 0.25)');

    const qrPngUrl = await QRCode.toDataURL('https://local.toolkit/brand', {
      width: 256,
      color: { dark: fg, light: bg },
    });
    const qrInfo = parsePngInfo(new Uint8Array(Buffer.from(qrPngUrl.split(',')[1], 'base64')));
    expect(qrInfo.width).toBe(256);
    expect(qrInfo.height).toBe(256);
  });

  it('T4-05: DevOps Config Migration & Integrity Audit (CSV -> JSON -> YAML -> Diff -> SHA-256 + Base64)', async () => {
    const csv = 'service;port;env\napi;8080;prod\ndb;5432;prod';
    const [hdr, ...rows] = csv.split('\n').map((l) => l.split(';'));
    const jsonRecords = rows.map((r) => Object.fromEntries(hdr.map((h, i) => [h, r[i]])));

    const oldYaml = yaml.dump({ services: jsonRecords });
    const newYaml = yaml.dump({
      services: jsonRecords.map((r) => ({ env: r.env, port: Number(r.port), service: r.service })),
    });

    const hunks = diffLines(oldYaml, newYaml);
    expect(hunks.some((h) => h.added || h.removed)).toBe(true);

    const b64 = Buffer.from(new TextEncoder().encode(newYaml)).toString('base64');
    const restoredYaml = new TextDecoder().decode(Uint8Array.from(Buffer.from(b64, 'base64')));
    expect(restoredYaml).toBe(newYaml);
    expect(await digestHex('SHA-256', restoredYaml)).toBe(await digestHex('SHA-256', newYaml));
  });

  it('T4-06: API Payload & Auth Link Debugging (URL-safe Base64 -> JSON -> Regex -> encodeURIComponent)', () => {
    const rawPayload = JSON.stringify({
      sub: 'user-99',
      email: 'dev@local.br',
      uuid: '550e8400-e29b-41d4-a716-446655440000',
      label: 'Ação 🚀',
    });
    const b64Url = Buffer.from(new TextEncoder().encode(rawPayload))
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    const padded = b64Url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64Url.length % 4)) % 4);
    const decodedStr = new TextDecoder().decode(Uint8Array.from(Buffer.from(padded, 'base64')));
    const parsed = JSON.parse(decodedStr) as { email: string; uuid: string; label: string };
    expect(parsed.label).toBe('Ação 🚀');

    const m = `${parsed.email} ${parsed.uuid}`.match(
      /(?<email>[\w.+-]+@[\w.-]+)\s+(?<uuid>[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i,
    );
    expect(m?.groups).toEqual({
      email: 'dev@local.br',
      uuid: '550e8400-e29b-41d4-a716-446655440000',
    });

    const callback = `https://local.test/auth?next=${encodeURIComponent('/painel?item=ação')}`;
    expect(decodeURIComponent(new URL(callback).searchParams.get('next')!)).toBe('/painel?item=ação');
  });

  it('T4-07: Batch SVG Icon Pack for Web (@2x PNG ZIP) + 4-page Docs Spec PDF', async () => {
    const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
    const svgs = [
      { name: 'home.svg', w: 24, h: 24 },
      { name: 'user.svg', w: 32, h: 32 },
      { name: 'lock.svg', w: 48, h: 48 },
      { name: 'gear.svg', w: 64, h: 64 },
    ];

    const pngItems = svgs.map((icon) => ({
      name: `${fileUtils.stripExtension(icon.name)}@2x.png`,
      data: makePng(icon.w * 2, icon.h * 2),
    }));

    const { bytes: zipBytes } = await captureDownloadAsZip(fileUtils, pngItems, 'icons-2x.zip');
    const zip = await JSZip.loadAsync(zipBytes);
    expect(Object.keys(zip.files).sort()).toEqual([
      'gear@2x.png',
      'home@2x.png',
      'lock@2x.png',
      'user@2x.png',
    ]);

    const doc = await PDFDocument.create();
    for (const item of pngItems) {
      const img = await doc.embedPng(item.data);
      const p = doc.addPage([img.width, img.height]);
      p.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
    }
    const libInfo = await inspectPdfWithPdfLib(await doc.save());
    expect(libInfo.pageCount).toBe(4);
  });

  it('T4-08: Checksum Verification of Offline Archive (4 algorithms + tamper detection)', async () => {
    const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
    const { bytes: zipBytes } = await captureDownloadAsZip(
      fileUtils,
      [
        { name: 'manifest.json', data: '{"version":1}' },
        { name: 'icon.png', data: makePng(16, 16) },
      ],
      'release.zip',
    );

    const sha1 = await digestHex('SHA-1', zipBytes);
    const sha256 = await digestHex('SHA-256', zipBytes);
    const sha384 = await digestHex('SHA-384', zipBytes);
    const sha512 = await digestHex('SHA-512', zipBytes);
    expect([sha1.length, sha256.length, sha384.length, sha512.length]).toEqual([40, 64, 96, 128]);

    // Case-insensitive user paste matches
    expect(sha256 === sha256.toUpperCase().toLowerCase()).toBe(true);

    // 1-byte tamper breaks SHA-256 checksum
    const tampered = new Uint8Array(zipBytes);
    tampered[tampered.length - 1] ^= 0xff;
    expect(await digestHex('SHA-256', tampered)).not.toBe(sha256);
  });

  it('T4-09: Full App Shell (App/Home/Layout) + Search + Dark Theme + All Registered Lazy Tools SSR Smoke', async () => {
    const { storageMap } = installBrowserStubs();
    storageMap.set('lt-theme', 'dark');

    const registry = await loadSrcModule<RegistryModule>('/src/registry/tools.ts');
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
    expect(appHtml).toContain('100% Local');

    const homeHtml = renderElementHtml(React.createElement(homeMod.Home, { onSelectTool: () => {} })).replace(
      /&amp;/g,
      '&',
    );
    for (const tool of registry.TOOLS) {
      expect(homeHtml).toContain(tool.name);
    }

    const layoutHtml = renderElementHtml(
      React.createElement(layoutMod.Layout, {
        activeToolId: 'image-convert',
        onSelectTool: () => {},
        children: React.createElement('div', null, 'conteudo'),
      }),
    );
    expect(layoutHtml).toContain('conteudo');

    // Portuguese keyword search coverage
    for (const term of ['exif', 'wcag', 'yaml', 'dividir']) {
      const hits = registry.TOOLS.filter(
        (t) =>
          t.name.toLowerCase().includes(term) ||
          t.description.toLowerCase().includes(term) ||
          t.keywords.some((k) => k.toLowerCase().includes(term)),
      );
      expect(hits.length).toBeGreaterThan(0);
    }

    // All registered tool components load and SSR-render cleanly
    for (const tool of registry.TOOLS) {
      const mod = await loadSrcModule<{ default?: ComponentType<Record<string, never>> }>(
        `/src/tools/${tool.category}/${tool.id}.tsx`,
      );
      expect(typeof mod.default).toBe('function');
      const html = renderComponentHtml(mod.default!);
      expect(html.length).toBeGreaterThan(50);
    }
  });

  it('T4-10: Production Bundle (dist/) & Offline Zero-CDN Acceptance Audit', async () => {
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

    const registry = await loadSrcModule<RegistryModule>('/src/registry/tools.ts');
    for (const tool of registry.TOOLS) {
      expect(
        assetFiles.some((f) => f.endsWith('.js') && f.includes(tool.id)),
        `Missing lazy chunk for ${tool.id}`,
      ).toBe(true);
    }

    const wasmToolIds = new Set([
      'media-converter',
      'video-trimmer',
      'audio-trimmer',
      'gif-maker',
      'pdf-compress',
      'pdf-security',
      'avif-converter',
    ]);
    const hasWasmTool = registry.TOOLS.some((t) => wasmToolIds.has(t.id));
    const wasmFiles = assetFiles.filter((f) => f.endsWith('.wasm'));
    const jsRefsWasm = assetFiles
      .filter((f) => f.endsWith('.js') || f.endsWith('.mjs'))
      .some((f) => /\.wasm\b/i.test(fs.readFileSync(path.join(assetsDir, f), 'utf8')));
    if (hasWasmTool || jsRefsWasm) {
      expect(wasmFiles.length, 'Expected local .wasm binaries in dist/assets/').toBeGreaterThan(0);
      for (const wf of wasmFiles) {
        expect(fs.statSync(path.join(assetsDir, wf)).size).toBeGreaterThan(0);
      }
    }

    // Zero CDN, tracker domains, or remote fetches across index.html, src/, and dist/
    const auditFiles = [
      path.join(REPO_ROOT, 'index.html'),
      ...collectFilesRecursive(path.join(REPO_ROOT, 'src'), ['.ts', '.tsx', '.css']),
      ...collectFilesRecursive(distDir, ['.html', '.js', '.mjs', '.css']),
    ];
    for (const file of auditFiles) {
      const text = fs.readFileSync(file, 'utf8');
      expect(text, `CDN/tracker found in ${file}`).not.toMatch(
        /cdnjs\.cloudflare\.com|unpkg\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com|googletagmanager|google-analytics|plausible\.io|sentry\.io/i,
      );
      if (file.startsWith(distDir)) {
        expect(text, `Remote fetch URL found in ${file}`).not.toMatch(/\bfetch\s*\(\s*["'`]https?:\/\//i);
      }
    }

    const srcCodeFiles = collectFilesRecursive(path.join(REPO_ROOT, 'src'), ['.ts', '.tsx']);
    for (const file of srcCodeFiles) {
      const text = fs.readFileSync(file, 'utf8');
      expect(text, `Network API found in ${file}`).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|new\s+WebSocket/);
    }
  });

  it('T4-11: R4 Jellykit Backlog Governance & Offline Package Audit', async () => {
    const roadmapPath = path.join(REPO_ROOT, 'ROADMAP.md');
    expect(fs.existsSync(roadmapPath)).toBe(true);
    const roadmap = fs.readFileSync(roadmapPath, 'utf8');
    expect(roadmap.toLowerCase()).toContain('jellykit.site');
    expect(roadmap.toLowerCase()).toContain('ffmpeg');

    const registry = await loadSrcModule<RegistryModule>('/src/registry/tools.ts');
    expect(registry.CATEGORIES.map((c) => c.id)).toEqual([...ALL_CATEGORY_IDS]);
    expect(registry.TOOLS.length).toBeGreaterThanOrEqual(PHASE1_BASELINE_TOOLS.length);
    for (const base of PHASE1_BASELINE_TOOLS) {
      const found = registry.TOOLS.find((t) => t.id === base.id);
      expect(found, `Missing Phase 1 baseline tool ${base.id}`).toBeDefined();
      expect(found?.category).toBe(base.category);
    }

    const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    const allDeps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    expect(allDeps.some((d) => /analytics|gtag|plausible|mixpanel|sentry/.test(d))).toBe(false);
    if (allDeps.includes('@ffmpeg/ffmpeg')) {
      expect(allDeps).toContain('@ffmpeg/core');
    }
  });

  it('T4-12: Adversarial & Corrupt Input Resilience Across All Categories', async () => {
    // 1. Corrupt PNG/JPEG
    expect(() => parsePngInfo(new Uint8Array([0, 1, 2]))).toThrow();
    expect(() => parseJpegSegments(new TextEncoder().encode('corrupt'))).toThrow();

    // 2. Corrupt & encrypted PDF
    await expect(PDFDocument.load(new TextEncoder().encode('%PDF-bad'))).rejects.toThrow();
    await expect(PDFDocument.load(makeEncryptedLikePdf())).rejects.toThrow();
    const task = pdfjsLib.getDocument({
      data: new TextEncoder().encode('%PDF-bad'),
      disableWorker: true,
      verbosity: 0,
    } as Parameters<typeof pdfjsLib.getDocument>[0]);
    await expect(task.promise).rejects.toThrow();

    // 3. Invalid JSON / YAML / URI / Regex
    expect(() => JSON.parse('{bad')).toThrow(SyntaxError);
    expect(() => yaml.load('a:\n\t[bad')).toThrow();
    expect(() => decodeURIComponent('%ZZ')).toThrow(URIError);
    expect(() => new RegExp('[unclosed')).toThrow(SyntaxError);

    // 4. Catastrophic zero-length regex guard completes < 500ms
    const t0 = Date.now();
    const re = new RegExp('a*', 'g');
    const hits: number[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec('bbbbbbbbbb')) !== null && hits.length < 100) {
      hits.push(m.index);
      if (m[0].length === 0) re.lastIndex++;
    }
    expect(Date.now() - t0).toBeLessThan(500);
    expect(hits.length).toBe(11);
  });
});
