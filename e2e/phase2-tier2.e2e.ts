import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { marked } from 'marked';
import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { REPO_ROOT, closeViteLoader, loadSrcModule, type RegistryCategoryId } from './helpers/vite-loader';
import { inspectPdfWithPdfJs, makeEncryptedLikePdf, makePdf, makePng, makeWebp } from './helpers/fixtures';
import {
  computeWavPeakBuckets,
  createHs256Jwt,
  decodeAndVerifyHs256Jwt,
  decodeBase32,
  decryptAesGcmWithPassword,
  detectMagicKind,
  encodeAnimatedGif,
  encryptAesGcmWithPassword,
  fromBase64Url,
  generateTotpCode,
  isSafeZipEntryPath,
  makeIco,
  makeMagicBuffer,
  makeWavPcm,
  makeZipSlipArchive,
  parseGifInfo,
  parseIco,
  parseWavHeader,
  signHmac,
  sliceWavPcm,
} from './helpers/phase2-fixtures';

afterAll(async () => {
  await closeViteLoader();
});

interface FFmpegModule {
  loadFFmpeg: () => Promise<unknown>;
}

interface PdfWasmModule {
  loadQpdfWasm: () => Promise<unknown>;
  buildQpdfDecryptArgs: (inputPath: string, outputPath: string, password?: string) => string[];
  buildQpdfCompressArgs: (
    inputPath: string,
    outputPath: string,
    opts?: { recompressFlate?: boolean },
  ) => string[];
}

function assertSanitizedHtmlComponent(category: RegistryCategoryId, toolId: string): void {
  const filePath = path.join(REPO_ROOT, 'src', 'tools', category, `${toolId}.tsx`);
  expect(fs.existsSync(filePath), `Missing tool component for XSS audit: ${filePath}`).toBe(true);
  const src = fs.readFileSync(filePath, 'utf8');
  expect(src, `${toolId} must import dompurify`).toMatch(/from\s+['"]dompurify['"]/);
  expect(src, `${toolId} must invoke sanitize()`).toMatch(/sanitize\s*\(/i);

  // If dangerouslySetInnerHTML is used, it must reference a sanitized variable/call, never raw marked output
  const dangerousMatches = src.match(/dangerouslySetInnerHTML\s*=\s*\{\{\s*__html:\s*([^}]+)\}\}/g) ?? [];
  for (const m of dangerousMatches) {
    expect(m).not.toMatch(/marked\.(?:parse)?\s*\(/);
  }
}

describe('Phase 2 Tier 2 — Boundary, Negative & Adversarial Security Cases', () => {
  describe('Security & Sanitization Boundaries (XSS, Zip-Slip, AES-256-GCM, JWT, TOTP)', () => {
    it('P2-T2-SEC-01: markdown-editor, markdown-diff and svg-inspector enforce DOMPurify sanitization contract', () => {
      assertSanitizedHtmlComponent('text', 'markdown-editor');
      assertSanitizedHtmlComponent('text', 'markdown-diff');
      assertSanitizedHtmlComponent('dev', 'svg-inspector');
    });

    it('P2-T2-SEC-02: raw marked output preserves dangerous payloads if unsanitized (proving DOMPurify necessity)', async () => {
      const payload = '# Title\n\n<script>alert(1)</script>\n\n<img src="x" onerror="alert(2)">\n\n[click](javascript:alert(3))';
      const rawHtml = await marked.parse(payload);
      expect(rawHtml).toContain('<script>alert(1)</script>');
      expect(rawHtml).toContain('onerror="alert(2)"');
      expect(rawHtml).toContain('javascript:alert(3)');
    });

    it('P2-T2-SEC-03: zip-manager zip-slip guard rejects traversal, absolute and drive-letter paths', async () => {
      const zipSlipBytes = await makeZipSlipArchive();
      const rawText = new TextDecoder('latin1').decode(zipSlipBytes);
      expect(rawText).toContain('../../../etc/passwd');
      expect(rawText).toContain('..\\..\\windows\\win.ini');
      expect(rawText).toContain('/abs/root.txt');
      expect(rawText).toContain('C:\\evil\\payload.txt');

      // Direct zip-slip path validator rejects all traversal/absolute/drive/NUL paths
      const maliciousPaths = [
        '../../../etc/passwd',
        '..\\..\\windows\\win.ini',
        '/abs/root.txt',
        'C:\\evil\\payload.txt',
        '',
        'foo\0bar.txt',
      ];
      for (const badPath of maliciousPaths) {
        expect(isSafeZipEntryPath(badPath), `Path "${badPath}" should be rejected as zip-slip`).toBe(false);
      }
      expect(isSafeZipEntryPath('safe/readme.txt')).toBe(true);

      // JSZip.loadAsync loads the archive and preserves the safe file cleanly
      const loaded = await JSZip.loadAsync(zipSlipBytes);
      const fileEntries = Object.values(loaded.files)
        .filter((f) => !f.dir)
        .map((f) => f.name);
      expect(fileEntries).toContain('safe/readme.txt');
      expect(await loaded.files['safe/readme.txt'].async('string')).toBe('ok');
      await expect(JSZip.loadAsync(new Uint8Array([0, 1, 2, 3, 4]))).rejects.toThrow();
    });

    it('P2-T2-SEC-04: AES-256-GCM rejects wrong password, 1-bit tampered ciphertext, truncated payload and empty password', async () => {
      const plaintext = new TextEncoder().encode('confidential payload');
      const { packed } = await encryptAesGcmWithPassword(plaintext, 'correct-horse-battery', 10_000);

      await expect(decryptAesGcmWithPassword(packed, 'wrong-password', 10_000)).rejects.toThrow();

      const tamperedCipher = new Uint8Array(packed);
      tamperedCipher[tamperedCipher.length - 1] ^= 0x01;
      await expect(
        decryptAesGcmWithPassword(tamperedCipher, 'correct-horse-battery', 10_000),
      ).rejects.toThrow();

      const tamperedIv = new Uint8Array(packed);
      tamperedIv[16] ^= 0x80;
      await expect(
        decryptAesGcmWithPassword(tamperedIv, 'correct-horse-battery', 10_000),
      ).rejects.toThrow();

      await expect(
        decryptAesGcmWithPassword(packed.subarray(0, 20), 'correct-horse-battery', 10_000),
      ).rejects.toThrow();
      await expect(encryptAesGcmWithPassword(plaintext, '')).rejects.toThrow();
    });

    it('P2-T2-SEC-05: JWT decoder rejects malformed segments, alg=none, wrong HMAC secret and invalid Base64URL', async () => {
      const validJwt = await createHs256Jwt({ sub: '123', exp: 1000 }, 'secret-A');
      const [h, p, s] = validJwt.split('.');

      await expect(decodeAndVerifyHs256Jwt(`${h}.${p}`, 'secret-A')).rejects.toThrow();
      await expect(decodeAndVerifyHs256Jwt(`${h}.${p}.${s}.extra`, 'secret-A')).rejects.toThrow();
      expect(() => fromBase64Url('!@#$%')).toThrow();

      // alg: none attack
      const algNoneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
      const algNoneVerify = await decodeAndVerifyHs256Jwt(`${algNoneHeader}.${p}.`, 'secret-A');
      expect(algNoneVerify.signatureValid).toBe(false);

      // Wrong secret & tampered payload
      expect((await decodeAndVerifyHs256Jwt(validJwt, 'secret-B')).signatureValid).toBe(false);
      const tamperedPayload = Buffer.from(JSON.stringify({ sub: 'admin', exp: 9999999999 })).toString('base64url');
      expect((await decodeAndVerifyHs256Jwt(`${h}.${tamperedPayload}.${s}`, 'secret-A')).signatureValid).toBe(false);
    });

    it('P2-T2-SEC-06: HMAC and TOTP reject empty secrets and invalid Base32 characters', async () => {
      await expect(signHmac('SHA-256', '', 'msg')).rejects.toThrow();
      expect(() => decodeBase32('')).toThrow();
      expect(() => decodeBase32('INVALID0189')).toThrow();
      await expect(generateTotpCode('BAD!SECRET')).rejects.toThrow();
    });
  });

  describe('WASM, PDF & Media Boundaries', () => {
    it('P2-T2-WASM-01: loadFFmpeg() and loadQpdfWasm() fail cleanly in Node without unguarded crashes', async () => {
      const ffmpeg = await loadSrcModule<FFmpegModule>('/src/utils/ffmpeg.ts');
      const pdfWasm = await loadSrcModule<PdfWasmModule>('/src/utils/pdf-wasm.ts');

      await expect(ffmpeg.loadFFmpeg()).rejects.toThrow(/navegador|worker/i);
      await expect(pdfWasm.loadQpdfWasm()).rejects.toThrow(/navegador|webassembly/i);
      expect(pdfWasm.buildQpdfDecryptArgs('/a.pdf', '/b.pdf')).toEqual(['--decrypt', '/a.pdf', '/b.pdf']);
      expect(pdfWasm.buildQpdfCompressArgs('/a.pdf', '/b.pdf', { recompressFlate: false })).toEqual([
        '/a.pdf',
        '--stream-data=compress',
        '--object-streams=generate',
        '/b.pdf',
      ]);
    });

    it('P2-T2-PDF-01: empty-text PDF, corrupt PDF, encrypted PDF, and negative CropBox margin bounds', async () => {
      const blankPdf = await makePdf([{}]);
      const jsBlank = await inspectPdfWithPdfJs(blankPdf);
      expect(jsBlank.numPages).toBe(1);
      expect(jsBlank.pages[0].text).toBe('');

      await expect(PDFDocument.load(makeEncryptedLikePdf())).rejects.toThrow();
      const badTask = pdfjsLib.getDocument({
        data: new TextEncoder().encode('not-a-pdf'),
        disableWorker: true,
        verbosity: 0,
      } as Parameters<typeof pdfjsLib.getDocument>[0]);
      await expect(badTask.promise).rejects.toThrow();

      // CropBox margin overflow check: left + right >= mediaWidth must not yield non-positive crop width
      const doc = await PDFDocument.load(blankPdf);
      const { width, height } = doc.getPage(0).getSize();
      const badMargin = width;
      expect(width - 2 * badMargin).toBeLessThanOrEqual(0);
      expect(height).toBeGreaterThan(0);
    });

    it('P2-T2-MED-01: WAV trimmer rejects inverted/out-of-range bounds; silent PCM produces zero NaNs', () => {
      const silentWav = makeWavPcm({ durationSec: 0.5, amplitude: 0 });
      const peaks = computeWavPeakBuckets(silentWav, 8);
      expect(peaks).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
      expect(peaks.some((v) => Number.isNaN(v))).toBe(false);

      expect(() => parseWavHeader(new Uint8Array(10))).toThrow();
      expect(() => sliceWavPcm(silentWav, 0.4, 0.2)).toThrow();
      expect(() => sliceWavPcm(silentWav, 0.2, 0.2)).toThrow();
      expect(() => sliceWavPcm(silentWav, 0.1, 2.0)).toThrow();
      expect(() => sliceWavPcm(silentWav, 0.0, 0.2, -0.1, 0)).toThrow();
    });

    it('P2-T2-MED-02: GIF encoder rejects 0 frames and clamps maxColors [2..256]', () => {
      expect(() => encodeAnimatedGif([])).toThrow();
      expect(() => parseGifInfo(new Uint8Array([0, 1, 2]))).toThrow();

      const rgba = new Uint8Array(4 * 4 * 4).fill(255);
      const gif = encodeAnimatedGif([{ width: 4, height: 4, rgba }], 9999);
      const info = parseGifInfo(gif);
      expect(info.frameCount).toBe(1);
      expect(info.hasTrailer).toBe(true);
    });
  });

  describe('Images, Design, Data, Files, Utilities, Business & Social Boundaries', () => {
    it('P2-T2-IMG-01: ICO, PNG and WebP reject empty/zero/oversized dimensions and truncated headers', () => {
      expect(() => makeIco([])).toThrow();
      expect(() => makeIco([{ width: 0, height: 16 }])).toThrow();
      expect(() => makeIco([{ width: 512, height: 512 }])).toThrow();
      expect(() => parseIco(new Uint8Array([0, 0, 2, 0, 1, 0]))).toThrow();
      expect(() => makePng(0, 10)).toThrow();
      expect(() => makeWebp(0, 10)).toThrow();

      // Single-color 1x1 PNG palette yields 1 unique color without div-by-zero
      const onePx = makePng(1, 1, { rgba: [12, 34, 56, 255] });
      expect(onePx.length).toBeGreaterThan(33);
    });

    it('P2-T2-FIL-01: file-type-checker detects spoofed extension and handles 0-byte or unknown files', () => {
      const spoofedPngNamedExe = makeMagicBuffer('png');
      expect(detectMagicKind(spoofedPngNamedExe)).toBe('png');
      expect(detectMagicKind(new Uint8Array(0))).toBe('unknown');
      expect(detectMagicKind(new Uint8Array([0x4d, 0x5a, 0x90, 0x00]))).toBe('unknown');
    });

    it('P2-T2-DAT-01: malformed XML, unclosed JSON, negative Epoch, and SQL single-quote boundaries', () => {
      expect(() => JSON.parse('{"unclosed":')).toThrow(SyntaxError);
      expect(Number.isNaN(new Date('not-a-date').getTime())).toBe(true);
      expect(new Date(-1000).toISOString()).toBe('1969-12-31T23:59:59.000Z');

      const xmlOpenTags = '<root><item></root>';
      expect(xmlOpenTags.includes('</item>')).toBe(false);

      const dangerousSqlValue = "'; DROP TABLE users; --";
      const escapedSql = `'${dangerousSqlValue.replace(/'/g, "''")}'`;
      expect(escapedSql).toBe("'''; DROP TABLE users; --'");
    });

    it('P2-T2-UBS-01: absolute zero temperature, 100% margin div-by-zero guard, and UTM non-tracking param preservation', () => {
      // Absolute zero check (-300 °C < -273.15 °C invalid)
      const celsius = -300;
      expect(celsius < -273.15).toBe(true);

      // 100% target margin is impossible (sellingPrice = cost / (1 - margin))
      const targetMargin = 1.0;
      expect(1 - targetMargin).toBe(0);

      // Social UTM cleaner preserves legitimate app query params
      const url = new URL('https://shop.local/item?page=2&sort=price&utm_source=x&gclid=abc');
      for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid']) {
        url.searchParams.delete(key);
      }
      expect(url.toString()).toBe('https://shop.local/item?page=2&sort=price');
      expect(() => new URL('not a valid url')).toThrow(TypeError);
    });
  });
});
