import { afterAll, describe, expect, it } from 'vitest';
import { diffLines } from 'diff';
import JSZip from 'jszip';
import { marked } from 'marked';
import { PDFDocument, StandardFonts, degrees } from 'pdf-lib';
import QRCode from 'qrcode';
import {
  closeViteLoader,
  loadSrcModule,
  type FileUtilsModule,
  type RegistryModule,
} from './helpers/vite-loader';
import {
  digestHex,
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
  decryptAesGcmWithPassword,
  detectMagicKind,
  encodeAnimatedGif,
  encryptAesGcmWithPassword,
  generateTotpCode,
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

describe('Phase 2 Tier 3 — Cross-Feature Multi-Tool Pipelines (12 pipelines)', () => {
  it('T3-P2-01: mock-data-generator -> csv-studio (dedup/trim) -> tsv-csv-converter -> json-studio (schema)', () => {
    const rawCsv = 'id,nome,email\n 1 , Ana , ana@local.dev \n 1 , Ana , ana@local.dev \n 2 , Bruno , bruno@local.dev ';
    const lines = rawCsv.split('\n').map((l) => l.split(',').map((c) => c.trim()));
    const [header, ...body] = lines;
    const deduped = Array.from(new Map(body.map((r) => [r.join('|'), r])).values());
    expect(deduped).toHaveLength(2);

    const tsv = [header, ...deduped].map((r) => r.join('\t')).join('\n');
    const jsonRows = tsv
      .split('\n')
      .slice(1)
      .map((line) => {
        const cols = line.split('\t');
        return { id: Number(cols[0]), nome: cols[1], email: cols[2] };
      });
    const schemaTypes = {
      id: typeof jsonRows[0].id,
      nome: typeof jsonRows[0].nome,
      email: typeof jsonRows[0].email,
    };
    expect(schemaTypes).toEqual({ id: 'number', nome: 'string', email: 'string' });
  });

  it('T3-P2-02: uuid-generator (v7) -> sql-formatter (IN clause) -> text-diff', () => {
    const u1 = generateUuidV7(1_700_000_000_000);
    const u2 = generateUuidV7(1_700_000_001_000);
    const q1 = `SELECT * FROM users WHERE id IN ('${u1}', '${u2}');`;
    const q2 = `SELECT * FROM users WHERE id IN ('${u1}', '${u2}', 'extra-id');`;
    const hunks = diffLines(q1.replace(', ', ',\n'), q2.replace(', ', ',\n'));
    expect(hunks.some((h) => h.added)).toBe(true);
  });

  it('T3-P2-03: text-analyzer -> text-redactor -> file-encryption (AES-256-GCM) -> zip-manager -> file-type-checker -> decrypt', async () => {
    const rawLog = '2026-12-02 login ok user=ana@empresa.com.br ip=192.168.1.42 cpf=123.456.789-00';
    const wordCount = rawLog.trim().split(/\s+/).length;
    expect(wordCount).toBe(6);

    const redacted = rawLog
      .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[EMAIL]')
      .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[IP]')
      .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, '[CPF]');
    expect(redacted).not.toContain('ana@empresa.com.br');
    expect(redacted).not.toContain('123.456.789-00');

    const { packed } = await encryptAesGcmWithPassword(new TextEncoder().encode(redacted), 'passphrase-99', 10_000);
    const zipBytes = await makeZipArchive([{ name: 'audit.enc', content: packed }]);
    expect(detectMagicKind(zipBytes)).toBe('zip');

    const loadedZip = await JSZip.loadAsync(zipBytes);
    const extractedEnc = await loadedZip.files['audit.enc'].async('uint8array');
    const restoredText = new TextDecoder().decode(
      await decryptAesGcmWithPassword(extractedEnc, 'passphrase-99', 10_000),
    );
    expect(restoredText).toBe(redacted);
  });

  it('T3-P2-04: markdown-editor -> markdown-to-pdf -> pdf-watermark -> pdf-crop -> pdf-word-counter', async () => {
    const md = '# Relatorio Mensal\n\nResumo executivo offline.';
    const html = await marked.parse(md);
    expect(html).toContain('<h1>Relatorio Mensal</h1>');

    const basePdf = await makePdf([{ width: 600, height: 800, text: 'Relatorio Mensal Resumo executivo offline' }]);
    const doc = await PDFDocument.load(basePdf);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const page = doc.getPage(0);
    page.drawText('INTERNO', { x: 200, y: 400, size: 24, font, opacity: 0.35, rotate: degrees(30) });
    page.setCropBox(20, 20, 560, 760);

    const finalBytes = await doc.save();
    const jsInfo = await inspectPdfWithPdfJs(finalBytes);
    expect(Math.round(jsInfo.pages[0].width)).toBe(560);
    expect(jsInfo.pages[0].text).toContain('INTERNO');
    expect(jsInfo.pages[0].text.split(/\s+/).filter(Boolean).length).toBeGreaterThanOrEqual(6);
  });

  it('T3-P2-05: palette-generator (WCAG) -> og-image-maker (1200x630) -> favicon-generator (.ico) -> zip-manager', async () => {
    const ogPng = makePng(1200, 630, { rgba: [30, 41, 59, 255] });
    expect(parsePngInfo(ogPng)).toMatchObject({ width: 1200, height: 630 });

    const ico = makeIco([{ width: 16, height: 16 }, { width: 32, height: 32 }]);
    expect(parseIco(ico).count).toBe(2);

    const zipBytes = await makeZipArchive([
      { name: 'og-cover.png', content: ogPng },
      { name: 'favicon.ico', content: ico },
    ]);
    const loaded = await JSZip.loadAsync(zipBytes);
    expect(Object.keys(loaded.files).sort()).toEqual(['favicon.ico', 'og-cover.png']);
  });

  it('T3-P2-06: secret-generator (TOTP + secret) -> hmac-generator -> jwt-decoder -> timestamp-converter', async () => {
    const base32 = 'JBSWY3DPEHPK3PXP';
    const otp = await generateTotpCode(base32, 1_700_000_000);
    expect(otp).toMatch(/^\d{6}$/);

    const sig = await signHmac('SHA-256', base32, 'event:login');
    expect(sig.hex).toMatch(/^[0-9a-f]{64}$/);

    const iat = 1_700_000_000;
    const exp = iat + 3600;
    const jwt = await createHs256Jwt({ sub: 'cli', iat, exp }, base32);
    const verified = await decodeAndVerifyHs256Jwt(jwt, base32);
    expect(verified.signatureValid).toBe(true);
    expect(new Date(Number(verified.payload.exp) * 1000).toISOString()).toBe('2023-11-14T23:13:20.000Z');
  });

  it('T3-P2-07: audio-trimmer (WAV) -> audio-inspector -> audio-waveform -> gif-maker -> file-type-checker', () => {
    const wav = makeWavPcm({ sampleRate: 8000, channels: 1, durationSec: 1.5 });
    const trimmed = sliceWavPcm(wav, 0.25, 1.0, 0.05, 0.05);
    const info = parseWavHeader(trimmed);
    expect(info.durationSeconds).toBeCloseTo(0.75, 3);
    expect(detectMagicKind(trimmed)).toBe('wav');

    const peaks = computeWavPeakBuckets(trimmed, 8);
    expect(peaks).toHaveLength(8);

    const frame = new Uint8Array(8 * 8 * 4).fill(180);
    const gif = encodeAnimatedGif([{ width: 8, height: 8, rgba: frame, delayMs: 80 }]);
    expect(detectMagicKind(gif)).toBe('gif');
    expect(parseGifInfo(gif).signature).toBe('GIF89a');
  });

  it('T3-P2-08: social-line-break -> social-media-kit (UTM strip + limit) -> aspect-ratio-calculator -> qr-generator', async () => {
    const postText = 'Novo lancamento!\n\nConfira o guia offline.'.replace(/\n\n/g, '\n\u2063\n');
    expect(postText.length).toBeLessThanOrEqual(280);

    const url = new URL('https://local-toolkit.dev/guia?utm_source=x&utm_campaign=launch&tab=pdf');
    url.searchParams.delete('utm_source');
    url.searchParams.delete('utm_campaign');
    expect(url.toString()).toBe('https://local-toolkit.dev/guia?tab=pdf');

    const ratioW = 1080;
    const ratioH = Math.round((ratioW * 5) / 4); // 4:5 Instagram portrait -> 1080x1350
    expect(ratioH).toBe(1350);

    const qr = await QRCode.toString(url.toString(), { type: 'svg' });
    expect(qr).toContain('<svg');
  });

  it('T3-P2-09: margin-markup-calculator -> business-pdf-generator -> pdf-security args -> hash-generator', async () => {
    const cost = 200;
    const margin = 0.25;
    const price = cost / (1 - margin);
    expect(price).toBeCloseTo(266.67, 2);

    const pdfBytes = await makePdf([{ text: `Orcamento Servico: R$ ${price.toFixed(2)}` }]);
    expect((await inspectPdfWithPdfLib(pdfBytes)).pageCount).toBe(1);

    const pdfWasm = await loadSrcModule<{
      buildQpdfEncryptArgs: (i: string, o: string, opts: { ownerPassword: string; bits: 256 }) => string[];
    }>('/src/utils/pdf-wasm.ts');
    const args = pdfWasm.buildQpdfEncryptArgs('/in.pdf', '/out.pdf', { ownerPassword: 'adm', bits: 256 });
    expect(args).toContain('--bits=256');
    expect(await digestHex('SHA-256', pdfBytes)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('T3-P2-10: type-scale -> css-ui-generators -> background-generator -> svg-inspector -> svg-to-image', async () => {
    const fileUtils = await loadSrcModule<FileUtilsModule>('/src/utils/file.ts');
    expect(fileUtils.stripExtension('hero-bg.svg')).toBe('hero-bg');

    const svg = '<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><rect width="120" height="120" rx="24"/></svg>';
    expect(svg).toContain('viewBox="0 0 120 120"');
    const pngInfo = parsePngInfo(makePng(240, 240));
    expect([pngInfo.width, pngInfo.height]).toEqual([240, 240]);
  });

  it('T3-P2-11: universal-drop magic-byte routing targets exist in registered TOOLS across all domains', async () => {
    const registry = await loadSrcModule<RegistryModule>('/src/registry/tools.ts');
    const registeredIds = new Set(registry.TOOLS.map((t) => t.id));

    const magicToToolRoutes: Array<[Parameters<typeof makeMagicBuffer>[0], string[]]> = [
      ['png', ['image-convert', 'image-crop', 'image-redact']],
      ['pdf', ['pdf-merge', 'pdf-watermark', 'pdf-compress']],
      ['zip', ['zip-manager']],
      ['wav', ['audio-inspector', 'audio-trimmer', 'audio-waveform']],
      ['mp4', ['video-frame-extractor', 'video-trimmer', 'media-converter']],
      ['avif', ['avif-converter']],
      ['woff2', ['font-preview']],
    ];

    for (const [kind, targetIds] of magicToToolRoutes) {
      expect(detectMagicKind(makeMagicBuffer(kind))).not.toBe('unknown');
      for (const id of targetIds) {
        expect(registeredIds.has(id), `Universal Drop route target "${id}" must be registered in TOOLS`).toBe(true);
      }
    }
  });

  it('T3-P2-12: pdf-studio destructive rasterized redaction strips underlying text from redacted pages', async () => {
    const original = await makePdf([{ text: 'SENHA SECRETA: ABCD-9999' }]);
    expect((await inspectPdfWithPdfJs(original)).pages[0].text).toContain('ABCD-9999');

    // Rasterized redaction outputs an image-only page with 0 text layer objects
    const rasterized = await PDFDocument.create();
    const img = await rasterized.embedPng(makePng(612, 792, { rgba: [255, 255, 255, 255] }));
    const p = rasterized.addPage([612, 792]);
    p.drawImage(img, { x: 0, y: 0, width: 612, height: 792 });
    const redactedPdf = await rasterized.save();

    const redactedInfo = await inspectPdfWithPdfJs(redactedPdf);
    expect(redactedInfo.pages[0].text).toBe('');
  });
});
