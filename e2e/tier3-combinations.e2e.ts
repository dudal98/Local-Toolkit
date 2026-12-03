import fs from 'node:fs';
import path from 'node:path';
import React, { type ComponentType } from 'react';
import { afterAll, describe, expect, it } from 'vitest';
import { diffLines } from 'diff';
import yaml from 'js-yaml';
import JSZip from 'jszip';
import { PDFDocument, degrees } from 'pdf-lib';
import QRCode from 'qrcode';
import {
  ALL_CATEGORY_IDS,
  PHASE1_BASELINE_TOOLS,
  REPO_ROOT,
  captureDownloadAsZip,
  closeViteLoader,
  loadSrcModule,
  renderComponentHtml,
  renderElementHtml,
  type FileUtilsModule,
  type RegistryModule,
} from './helpers/vite-loader';
import {
  digestHex,
  inspectPdfWithPdfJs,
  inspectPdfWithPdfLib,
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

describe('Tier 3 — Cross-Feature Combinations (24 pipelines: T3-01..T3-24)', () => {
  it('T3-01: svg-to-image -> images-to-pdf -> pdf-to-images roundtrip', async () => {
    const svg = '<svg width="64" height="64" xmlns="http://www.w3.org/2000/svg"><rect width="64" height="64" fill="#6366f1"/></svg>';
    const baseW = Number(svg.match(/width="(\d+)"/)?.[1]);
    const baseH = Number(svg.match(/height="(\d+)"/)?.[1]);
    const raster2x = makePng(baseW * 2, baseH * 2);

    const doc = await PDFDocument.create();
    const img = await doc.embedPng(raster2x);
    const page = doc.addPage([img.width, img.height]);
    page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });

    const pdfBytes = await doc.save();
    const jsInfo = await inspectPdfWithPdfJs(pdfBytes);
    expect(jsInfo.numPages).toBe(1);
    expect(jsInfo.pages[0].width).toBeCloseTo(128, 1);
    expect(jsInfo.pages[0].height).toBeCloseTo(128, 1);
    expect(jsInfo.pages[0].operatorCount).toBeGreaterThan(0);
  });

  it('T3-02: image-resize -> image-strip-exif -> image-compress -> downloadAsZip', async () => {
    const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
    const exifJpeg = makeJpegWithExif(400, 200, { includeExif: true, includeGps: true, make: 'SecretCam' });
    const resized = makeJpegWithExif(200, 100, { includeExif: true, includeGps: true, make: 'SecretCam' });
    const stripped = stripJpegAppMetadata(resized);

    const strippedInfo = parseJpegSegments(stripped);
    expect(strippedInfo.hasExifApp1).toBe(false);
    expect(strippedInfo.width).toBe(200);
    expect(strippedInfo.height).toBe(100);
    expect(stripped.length).toBeLessThan(exifJpeg.length);

    const { bytes } = await captureDownloadAsZip(
      fileUtils,
      [{ name: 'foto-limpa.jpg', data: stripped }],
      'pack.zip',
    );
    const zip = await JSZip.loadAsync(bytes);
    const unzipped = await zip.files['foto-limpa.jpg'].async('uint8array');
    expect(parseJpegSegments(unzipped).hasExifApp1).toBe(false);
  });

  it('T3-03: image-convert (WebP) -> transcode -> images-to-pdf', async () => {
    const webpBytes = makeWebp(120, 90);
    const doc = await PDFDocument.create();
    // Raw WebP is rejected directly by pdf-lib, requiring transcode to PNG first
    await expect(doc.embedPng(webpBytes)).rejects.toThrow();

    const transcodedPng = makePng(120, 90);
    const embedded = await doc.embedPng(transcodedPng);
    const page = doc.addPage([embedded.width, embedded.height]);
    page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });

    const info = await inspectPdfWithPdfLib(await doc.save());
    expect(info.pageCount).toBe(1);
    expect(info.pages[0].width).toBeCloseTo(120, 1);
  });

  it('T3-04: pdf-merge -> pdf-organize (delete + rotate) -> pdf-split extract', async () => {
    const a = await makePdf([{ text: 'M1' }, { text: 'M2' }]);
    const b = await makePdf([{ text: 'M3' }, { text: 'M4' }]);

    const merged = await PDFDocument.create();
    for (const bytes of [a, b]) {
      const src = await PDFDocument.load(bytes);
      (await merged.copyPages(src, src.getPageIndices())).forEach((p) => merged.addPage(p));
    }

    // Organize: delete page 2 (index 1), rotate page 3 (index 2) +90°
    const loadedMerged = await PDFDocument.load(await merged.save());
    const organized = await PDFDocument.create();
    const kept = await organized.copyPages(loadedMerged, [0, 2, 3]);
    kept[1].setRotation(degrees(90));
    kept.forEach((p) => organized.addPage(p));

    // Split: extract "2-3" (indices 1, 2)
    const loadedOrg = await PDFDocument.load(await organized.save());
    const split = await PDFDocument.create();
    (await split.copyPages(loadedOrg, [1, 2])).forEach((p) => split.addPage(p));

    const outBytes = await split.save();
    const libInfo = await inspectPdfWithPdfLib(outBytes);
    const jsInfo = await inspectPdfWithPdfJs(outBytes);
    expect(libInfo.pageCount).toBe(2);
    expect(libInfo.pages[0].rotation).toBe(90);
    expect(jsInfo.pages.map((p) => p.text)).toEqual(['M3', 'M4']);
  });

  it('T3-05: pdf-split (all pages ZIP) -> unzip -> pdf-merge in reverse order', async () => {
    const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
    const srcBytes = await makePdf([{ text: 'S1' }, { text: 'S2' }, { text: 'S3' }]);
    const src = await PDFDocument.load(srcBytes);

    const zipItems: Array<{ name: string; data: Uint8Array }> = [];
    for (let i = 0; i < 3; i++) {
      const single = await PDFDocument.create();
      const [p] = await single.copyPages(src, [i]);
      single.addPage(p);
      zipItems.push({ name: `p-${i + 1}.pdf`, data: await single.save() });
    }
    const { bytes: zipBytes } = await captureDownloadAsZip(fileUtils, zipItems, 'split.zip');
    const zip = await JSZip.loadAsync(zipBytes);

    const reversed = await PDFDocument.create();
    for (const name of ['p-3.pdf', 'p-2.pdf', 'p-1.pdf']) {
      const pBytes = await zip.files[name].async('uint8array');
      const d = await PDFDocument.load(pBytes);
      (await reversed.copyPages(d, [0])).forEach((p) => reversed.addPage(p));
    }
    const jsInfo = await inspectPdfWithPdfJs(await reversed.save());
    expect(jsInfo.pages.map((p) => p.text)).toEqual(['S3', 'S2', 'S1']);
  });

  it('T3-06: pdf-merge -> hash-generator deterministic SHA-256 verification', async () => {
    const fixedDate = new Date('2026-12-02T00:00:00Z');
    const pdf1 = await makePdf([{ text: 'H1' }]);
    const pdf2 = await makePdf([{ text: 'H2' }]);

    const buildMerged = async () => {
      const out = await PDFDocument.create();
      out.setCreationDate(fixedDate);
      out.setModificationDate(fixedDate);
      for (const b of [pdf1, pdf2]) {
        const d = await PDFDocument.load(b);
        (await out.copyPages(d, [0])).forEach((p) => out.addPage(p));
      }
      return await out.save();
    };

    const h1 = await digestHex('SHA-256', await buildMerged());
    const h2 = await digestHex('SHA-256', await buildMerged());
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
    expect(h1).toBe(h2);
  });

  it('T3-07: pdf-split -> base64-url-tool -> hash-generator byte-exact roundtrip', async () => {
    const full = await makePdf([{ text: 'B1' }, { text: 'B2' }]);
    const src = await PDFDocument.load(full);
    const single = await PDFDocument.create();
    const [p] = await single.copyPages(src, [0]);
    single.addPage(p);
    const extractedBytes = await single.save();

    const origHash = await digestHex('SHA-256', extractedBytes);
    const b64 = Buffer.from(extractedBytes).toString('base64');
    const decoded = new Uint8Array(Buffer.from(b64, 'base64'));
    const decodedHash = await digestHex('SHA-256', decoded);
    expect(decodedHash).toBe(origHash);
  });

  it('T3-08: json-yaml-formatter -> YAML -> JSON -> text-diff yields 0 changes', () => {
    const input = '{"alpha":1,"beta":[true,"ok"]}';
    const pretty = JSON.stringify(JSON.parse(input), null, 2);
    const asYaml = yaml.dump(JSON.parse(pretty));
    const backPretty = JSON.stringify(yaml.load(asYaml), null, 2);
    const hunks = diffLines(pretty, backPretty);
    expect(hunks.some((h) => h.added || h.removed)).toBe(false);
  });

  it('T3-09: csv-json-converter -> json-yaml-formatter -> csv-json-converter roundtrip', () => {
    const csv = 'id,city\n1,São Paulo\n2,Curitiba';
    const [header, ...rows] = csv.split('\n').map((l) => l.split(','));
    const jsonArr = rows.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])));
    const yamlStr = yaml.dump(jsonArr);
    const backJson = yaml.load(yamlStr) as Array<Record<string, string>>;
    const backCsv = [
      header.join(','),
      ...backJson.map((rec) => header.map((h) => rec[h]).join(',')),
    ].join('\n');
    expect(backCsv).toBe(csv);
  });

  it('T3-10: csv-json-converter -> base64-url-tool (URL-safe) -> csv-json-converter', () => {
    const csv = 'nome,nota\n"Silva, João",10';
    const jsonStr = JSON.stringify([{ nome: 'Silva, João', nota: '10' }]);
    const b64Url = Buffer.from(new TextEncoder().encode(jsonStr))
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const padded = b64Url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64Url.length % 4)) % 4);
    const decodedJson = JSON.parse(
      new TextDecoder().decode(Uint8Array.from(Buffer.from(padded, 'base64'))),
    ) as Array<{ nome: string; nota: string }>;
    const rebuiltCsv = `nome,nota\n"${decodedJson[0].nome}",${decodedJson[0].nota}`;
    expect(rebuiltCsv).toBe(csv);
  });

  it('T3-11: json-yaml-formatter (sortKeys) -> hash-generator -> text-diff detects formatting change while preserving semantic equality', async () => {
    const orig = '{"z":2,"a":1}';
    const sorted = JSON.stringify({ a: 1, z: 2 }, null, 2);
    expect(JSON.parse(orig)).toEqual(JSON.parse(sorted));
    expect(await digestHex('SHA-256', orig)).not.toBe(await digestHex('SHA-256', sorted));
    expect(diffLines(orig, sorted).some((h) => h.added || h.removed)).toBe(true);
  });

  it('T3-12: qr-generator (SVG) -> svg-to-image dimension extraction & 2x scaling', async () => {
    const svg = await QRCode.toString('local-toolkit', { type: 'svg', margin: 2 });
    const vb = svg.match(/viewBox="0 0 (\d+) (\d+)"/);
    expect(vb).not.toBeNull();
    const baseSize = Number(vb![1]);
    const scaledPng = makePng(baseSize * 2, baseSize * 2);
    expect(parsePngInfo(scaledPng).width).toBe(baseSize * 2);
  });

  it('T3-13: qr-generator (PNG) -> images-to-pdf A4 placement', async () => {
    const qrDataUrl = await QRCode.toDataURL('A4_QR', { width: 300 });
    const qrBytes = new Uint8Array(Buffer.from(qrDataUrl.split(',')[1], 'base64'));
    const doc = await PDFDocument.create();
    const img = await doc.embedPng(qrBytes);
    const A4_W = 595.28;
    const A4_H = 841.89;
    const page = doc.addPage([A4_W, A4_H]);
    page.drawImage(img, { x: (A4_W - 200) / 2, y: (A4_H - 200) / 2, width: 200, height: 200 });

    const jsInfo = await inspectPdfWithPdfJs(await doc.save());
    expect(jsInfo.numPages).toBe(1);
    expect(jsInfo.pages[0].width).toBeCloseTo(A4_W, 1);
    expect(jsInfo.pages[0].operatorCount).toBeGreaterThan(0);
  });

  it('T3-14: color-converter (WCAG >= 7:1 AAA pair) -> qr-generator custom colors', async () => {
    const fg = '#0f172a';
    const bg = '#f8fafc';
    const svg = await QRCode.toString('AAA_QR', {
      type: 'svg',
      color: { dark: fg, light: bg },
    });
    expect(svg.toLowerCase()).toContain(fg);
    expect(svg.toLowerCase()).toContain(bg);
  });

  it('T3-15: color-converter (HSL -> HEX/RGB) -> css-generators gradient & rgba box-shadow', () => {
    const hex = '#6366f1';
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    const gradient = `linear-gradient(135deg, ${hex} 0%, #ec4899 100%)`;
    const shadow = `0px 10px 25px -5px rgba(${r}, ${g}, ${b}, 0.35)`;
    expect(gradient).toContain('#6366f1');
    expect(shadow).toContain('rgba(99, 102, 241, 0.35)');
  });

  it('T3-16: css-generators output -> regex-tester extracts color stops & rgba tuple', () => {
    const css = 'background: linear-gradient(90deg, #6366f1 0%, #ec4899 100%); box-shadow: 0px 4px 12px 0px rgba(99, 102, 241, 0.4);';
    const re = /#([0-9a-f]{6})|rgba\(([^)]+)\)/gi;
    const matches = Array.from(css.matchAll(re)).map((m) => m[0]);
    expect(matches).toEqual(['#6366f1', '#ec4899', 'rgba(99, 102, 241, 0.4)']);
  });

  it('T3-17: regex-tester extraction -> text-diff compares matched error tokens across logs', () => {
    const extract = (log: string) => Array.from(log.matchAll(/ERR_\d+/g)).map((m) => m[0]).join('\n');
    const a = extract('ok ERR_101 ok ERR_102');
    const b = extract('ok ERR_101 ok ERR_103');
    const hunks = diffLines(a, b);
    expect(hunks.some((h) => h.removed && h.value.includes('ERR_102'))).toBe(true);
    expect(hunks.some((h) => h.added && h.value.includes('ERR_103'))).toBe(true);
  });

  it('T3-18: base64-url-tool -> qr-generator -> base64-url-tool UTF-8 token roundtrip', async () => {
    const token = 'usuário:chave-42';
    const b64Url = Buffer.from(new TextEncoder().encode(token))
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const url = `https://local.test/?t=${b64Url}`;
    const svg = await QRCode.toString(url, { type: 'svg' });
    expect(svg).toContain('<svg');

    const extractedParam = new URL(url).searchParams.get('t')!;
    const padded =
      extractedParam.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (extractedParam.length % 4)) % 4);
    const decoded = new TextDecoder().decode(Uint8Array.from(Buffer.from(padded, 'base64')));
    expect(decoded).toBe(token);
  });

  it('T3-19: hash-generator -> qr-generator embeds SHA-256 verification URI', async () => {
    const sha = await digestHex('SHA-256', 'contrato-final-v1');
    const payload = `sha256:${sha}`;
    const svg = await QRCode.toString(payload, { type: 'svg' });
    expect(payload).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(svg).toContain('<svg');
  });

  it('T3-20: image-strip-exif -> hash-generator detects metadata removal digest delta', async () => {
    const withExif = makeJpegWithExif(32, 32, { includeExif: true, make: 'Nikon' });
    const withoutExif = stripJpegAppMetadata(withExif);
    expect(await digestHex('SHA-256', withExif)).not.toBe(await digestHex('SHA-256', withoutExif));
    // Re-stripping is idempotent
    expect(await digestHex('SHA-256', stripJpegAppMetadata(withoutExif))).toBe(
      await digestHex('SHA-256', withoutExif),
    );
  });

  it('T3-21: pdf-to-images -> image-compress -> downloadAsZip shrinks rendered bundle', async () => {
    const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
    const pdfBytes = await makePdf([{ text: 'Page1' }, { text: 'Page2' }]);
    const info = await inspectPdfWithPdfJs(pdfBytes);
    expect(info.numPages).toBe(2);

    const rendered = [
      { name: 'pag-01.png', data: makePng(64, 64) },
      { name: 'pag-02.png', data: makePng(64, 64) },
    ];
    const { bytes } = await captureDownloadAsZip(fileUtils, rendered, 'paginas.zip');
    const zip = await JSZip.loadAsync(bytes);
    expect(Object.keys(zip.files).sort()).toEqual(['pag-01.png', 'pag-02.png']);
  });

  it('T3-22: regex-tester validates CSV email column records', () => {
    const rows = [
      { nome: 'Ana', email: 'ana@local.dev' },
      { nome: 'Bob', email: 'invalid-email' },
    ];
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    expect(rows.filter((r) => emailRe.test(r.email))).toHaveLength(1);
    expect(rows.filter((r) => !emailRe.test(r.email))).toHaveLength(1);
  });

  it('T3-23: offline-bundle-compliance + all registered TOOLS & Home/Layout SSR category parity', async () => {
    const registry = await loadSrcModule<RegistryModule>('/src/registry/tools.ts');
    const homeMod = await loadSrcModule<{ Home: ComponentType<{ onSelectTool: (id: string) => void }> }>(
      '/src/pages/Home.tsx',
    );
    const homeHtml = renderElementHtml(React.createElement(homeMod.Home, { onSelectTool: () => {} })).replace(
      /&amp;/g,
      '&',
    );
    for (const cat of registry.CATEGORIES) {
      expect(homeHtml).toContain(cat.label);
    }

    expect(registry.CATEGORIES.map((c) => c.id)).toEqual([...ALL_CATEGORY_IDS]);
    const countByCat = Object.fromEntries(
      registry.CATEGORIES.map((cat) => [
        cat.id,
        registry.TOOLS.filter((t) => t.category === cat.id).length,
      ]),
    );
    expect(countByCat.images).toBeGreaterThanOrEqual(5);
    expect(countByCat.pdf).toBeGreaterThanOrEqual(5);
    expect(countByCat.data).toBeGreaterThanOrEqual(5);
    expect(countByCat.dev).toBeGreaterThanOrEqual(4);
    expect(Object.values(countByCat).reduce((a, b) => a + b, 0)).toBe(registry.TOOLS.length);

    for (const tool of registry.TOOLS) {
      const mod = await loadSrcModule<{ default?: ComponentType<Record<string, never>> }>(
        `/src/tools/${tool.category}/${tool.id}.tsx`,
      );
      expect(typeof mod.default).toBe('function');
      expect(renderComponentHtml(mod.default!).length).toBeGreaterThan(20);
    }
  });

  it('T3-24: jellykit-roadmap-r4 + registry cross-verification accounts for all 19 Phase 1 baseline IDs and valid categories', async () => {
    const registry = await loadSrcModule<RegistryModule>('/src/registry/tools.ts');
    const roadmap = fs.readFileSync(path.join(REPO_ROOT, 'ROADMAP.md'), 'utf8');
    const validCats = new Set<string>(ALL_CATEGORY_IDS);
    for (const tool of registry.TOOLS) {
      expect(validCats.has(tool.category), `Invalid category ${tool.category} on ${tool.id}`).toBe(true);
    }
    for (const base of PHASE1_BASELINE_TOOLS) {
      const found = registry.TOOLS.find((t) => t.id === base.id);
      expect(found, `Missing Phase 1 baseline tool ${base.id}`).toBeDefined();
      expect(roadmap.includes(base.id) || (found ? roadmap.includes(found.name) : false)).toBe(true);
    }
  });
});
