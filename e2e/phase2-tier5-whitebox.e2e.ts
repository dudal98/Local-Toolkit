/**
 * Phase 2 — Tier 5: white-box adversarial hardening (M7).
 *
 * Diferente dos Tiers 1–4 (caixa-opaca), estes testes importam diretamente os módulos
 * implementados em `src/utils/*` e atacam suas fronteiras: zip-slip e zip bomb, adulteração
 * do pacote PBKDF2 + AES-256-GCM, vazamento de texto após a redação rasterizada do PDF Studio,
 * injeção de fórmulas em CSV, JWT forjado e entradas patológicas para os parsers.
 */
import JSZip from 'jszip';
import { PDFDocument, StandardFonts, degrees } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import {
  createZip,
  extractZipEntries,
  inspectZip,
  inspectZipPathSafety,
  sanitizeZipEntryPath,
} from '../src/utils/files';
import {
  ENCRYPTION_HEADER_BYTES,
  decryptBytes,
  decryptText,
  encryptBytes,
  encryptText,
  inspectEncryptedHeader,
} from '../src/utils/security';
import { replacePagesWithImages, applyVectorOverlays } from '../src/utils/pdf-edit';
import { buildInClause, formatSql, minifySql, neutralizeCsvFormula, protectCsvFormulas, serializeCsv, validateXml, formatXml } from '../src/utils/data-studio';
import { analyzeJwtClaims, createHsJwt, decodeJwt, verifyHmac, verifyHsJwt, bytesToBase64Url } from '../src/utils/dev-tools';
import { cleanText, DEFAULT_CLEAN_OPTIONS, formatSocialLineBreaks, slugify } from '../src/utils/text-tools';
import { inspectPdfWithPdfJs, makePng } from './helpers/fixtures';
import { makeZipSlipArchive } from './helpers/phase2-fixtures';

const FAST_ITERATIONS = 10_000;

describe('Phase 2 Tier 5 — White-box adversarial hardening', () => {
  describe('T5-ZIP: zip-manager (zip-slip, criação segura e zip bomb)', () => {
    it('T5-ZIP-01: classifica caminhos maliciosos e normaliza os seguros', () => {
      const unsafe = [
        '../x',
        'a/../../x',
        'a/b/../../../x',
        '..\\x',
        'dir\\..\\..\\x',
        '/etc/passwd',
        'C:\\Windows\\x',
        'C:x',
        'c:/x',
        '\\\\servidor\\share\\x',
        'a\0b.txt',
        '',
        './',
        '.',
      ];
      for (const p of unsafe) {
        expect(inspectZipPathSafety(p).unsafe, `deveria rejeitar ${JSON.stringify(p)}`).toBe(true);
      }
      expect(inspectZipPathSafety('docs/./guia.md')).toMatchObject({ unsafe: false, safePath: 'docs/guia.md' });
      expect(inspectZipPathSafety('a//b.txt')).toMatchObject({ unsafe: false, safePath: 'a/b.txt' });
      // "...." é um nome de arquivo legítimo, não travessia.
      expect(inspectZipPathSafety('..../ok.txt').unsafe).toBe(false);
    });

    it('T5-ZIP-02: extractZipEntries nunca devolve entradas com travessia', async () => {
      const { extracted, skippedUnsafe } = await extractZipEntries(await makeZipSlipArchive());
      expect(extracted.map((e) => e.safePath)).toEqual(['safe/readme.txt']);
      expect(skippedUnsafe.length).toBeGreaterThanOrEqual(4);
      for (const e of extracted) {
        expect(inspectZipPathSafety(e.safePath).unsafe).toBe(false);
      }
    });

    it('T5-ZIP-03: createZip reescreve caminhos com ".." no meio (não gera arquivos zip-slip)', async () => {
      const zip = await createZip([
        { path: 'docs/../../etc/passwd', data: 'x' },
        { path: '..\\..\\win.ini', data: 'y' },
        { path: 'C:\\temp\\a.txt', data: 'z' },
        { path: '/abs/b.txt', data: 'w' },
        { path: 'ok/c.txt', data: 'v' },
      ]);
      const info = await inspectZip(zip);
      expect(info.unsafeCount).toBe(0);
      expect(info.entries.filter((e) => !e.dir).map((e) => e.rawName).sort()).toEqual(['abs/b.txt', 'docs/etc/passwd', 'ok/c.txt', 'temp/a.txt', 'win.ini']);
      expect(sanitizeZipEntryPath('a/./b/../c')).toBe('a/b/c');
      await expect(createZip([{ path: '../..', data: 'x' }])).rejects.toThrow(/inválido/i);
    });

    it('T5-ZIP-04: zip bomb é interrompida pelo limite de bytes descompactados', async () => {
      const zip = new JSZip();
      zip.file('zeros.bin', new Uint8Array(8 * 1024 * 1024));
      const bomb = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 9 } });
      expect(bomb.byteLength).toBeLessThan(64 * 1024);
      await expect(extractZipEntries(bomb, undefined, { maxTotalBytes: 1024 * 1024 })).rejects.toThrow(/zip bomb/i);
      const ok = await extractZipEntries(bomb, undefined, { maxTotalBytes: 16 * 1024 * 1024 });
      expect(ok.extracted[0].size).toBe(8 * 1024 * 1024);
    });

    it('T5-ZIP-05: tamanho declarado falso no diretório central não burla o limite (verificação em fluxo)', async () => {
      const zip = new JSZip();
      zip.file('mentira.bin', new Uint8Array(4 * 1024 * 1024));
      const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
      // Reescreve o "uncompressed size" do cabeçalho local e do diretório central para 10 bytes.
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      for (let i = 0; i < bytes.length - 4; i++) {
        const sig = view.getUint32(i, true);
        if (sig === 0x04034b50) view.setUint32(i + 22, 10, true);
        if (sig === 0x02014b50) view.setUint32(i + 24, 10, true);
      }
      await expect(extractZipEntries(bytes, undefined, { maxTotalBytes: 1024 * 1024 })).rejects.toThrow();
    });

    it('T5-ZIP-06: limite de quantidade de entradas', async () => {
      const zip = new JSZip();
      for (let i = 0; i < 30; i++) zip.file(`f${i}.txt`, 'x');
      const bytes = await zip.generateAsync({ type: 'uint8array' });
      await expect(extractZipEntries(bytes, undefined, { maxEntries: 10 })).rejects.toThrow(/limite/);
    });
  });

  describe('T5-ENC: file-encryption (PBKDF2-SHA256 + AES-256-GCM)', () => {
    const plain = new TextEncoder().encode('Dados confidenciais: CPF 123.456.789-00 🔐');

    it('T5-ENC-01: ida e volta, salt/IV aleatórios e senha errada rejeitada', async () => {
      const a = await encryptBytes(plain, 'S3nha!', FAST_ITERATIONS);
      const b = await encryptBytes(plain, 'S3nha!', FAST_ITERATIONS);
      expect(Buffer.from(a).equals(Buffer.from(b))).toBe(false);
      expect(Buffer.from(a.subarray(10, 26)).equals(Buffer.from(b.subarray(10, 26)))).toBe(false);
      expect(new TextDecoder().decode(await decryptBytes(a, 'S3nha!'))).toContain('🔐');
      await expect(decryptBytes(a, 'S3nha?')).rejects.toThrow(/Senha incorreta|adulterado/);
    });

    it('T5-ENC-02: qualquer byte adulterado (cabeçalho, salt, IV, cifra ou tag) é detectado', async () => {
      const sealed = await encryptBytes(plain, 'S3nha!', FAST_ITERATIONS);
      const positions = [4, 5, 9, 10, 25, 26, 37, ENCRYPTION_HEADER_BYTES, ENCRYPTION_HEADER_BYTES + 5, sealed.length - 1];
      for (const pos of positions) {
        const tampered = sealed.slice();
        tampered[pos] ^= 0x01;
        await expect(decryptBytes(tampered, 'S3nha!'), `byte ${pos}`).rejects.toThrow();
      }
    });

    it('T5-ENC-03: iterações fora do intervalo são recusadas antes do PBKDF2 (sem DoS)', async () => {
      const sealed = await encryptBytes(plain, 'S3nha!', FAST_ITERATIONS);
      const huge = sealed.slice();
      new DataView(huge.buffer).setUint32(6, 0xffffffff, false);
      expect(inspectEncryptedHeader(huge).valid).toBe(false);
      const start = Date.now();
      await expect(decryptBytes(huge, 'S3nha!')).rejects.toThrow(/iterações/i);
      expect(Date.now() - start).toBeLessThan(500);
      const tiny = sealed.slice();
      new DataView(tiny.buffer).setUint32(6, 1, false);
      await expect(decryptBytes(tiny, 'S3nha!')).rejects.toThrow(/iterações/i);
    });

    it('T5-ENC-04: pacotes truncados, vazios ou de outro formato falham com mensagem clara', async () => {
      const sealed = await encryptBytes(plain, 'S3nha!', FAST_ITERATIONS);
      await expect(decryptBytes(sealed.subarray(0, 40), 'S3nha!')).rejects.toThrow(/curto/);
      await expect(decryptBytes(new Uint8Array(0), 'S3nha!')).rejects.toThrow();
      await expect(decryptBytes(new TextEncoder().encode('%PDF-1.7 ' + 'x'.repeat(80)), 'S3nha!')).rejects.toThrow(/LTKE/);
      await expect(encryptBytes(plain, '', FAST_ITERATIONS)).rejects.toThrow(/senha/i);
      await expect(encryptBytes(plain, 'x', 9_999)).rejects.toThrow(/Iterações/);
    });

    it('T5-ENC-05: texto Base64 ida e volta com Unicode e senha com acentos', async () => {
      const b64 = await encryptText('Olá, 世界! 🚀', 'pão-de-açúcar', FAST_ITERATIONS);
      expect(await decryptText(b64, 'pão-de-açúcar')).toBe('Olá, 世界! 🚀');
      await expect(decryptText(b64, 'pao-de-acucar')).rejects.toThrow();
    });
  });

  describe('T5-PDF: pdf-studio (redação rasterizada não deixa texto recuperável)', () => {
    async function makeSecretPdf(): Promise<Uint8Array> {
      const doc = await PDFDocument.create();
      const font = await doc.embedFont(StandardFonts.Helvetica);
      for (const label of ['SEGREDO-PAGINA-1', 'PUBLICO-PAGINA-2']) {
        const page = doc.addPage([400, 300]);
        page.drawText(label, { x: 40, y: 150, size: 18, font });
      }
      doc.setTitle('Contrato SEGREDO-TITULO');
      doc.setAuthor('Fulano SEGREDO-AUTOR');
      doc.setKeywords(['SEGREDO-KEYWORD']);
      return doc.save();
    }

    it('T5-PDF-01: página redigida perde todo o texto; as demais ficam intactas', async () => {
      const src = await makeSecretPdf();
      const before = await inspectPdfWithPdfJs(src);
      expect(before.pages[0].text).toContain('SEGREDO-PAGINA-1');

      const withBox = await applyVectorOverlays(src, [{ id: 'r', page: 0, kind: 'redact', x: 0.05, y: 0.4, width: 0.9, height: 0.2 }]);
      // A tarja vetorial sozinha NÃO remove o texto: é por isso que a página é rasterizada.
      expect((await inspectPdfWithPdfJs(withBox)).pages[0].text).toContain('SEGREDO-PAGINA-1');

      const raster = makePng(400, 300, { rgba: [0, 0, 0, 255] });
      const out = await replacePagesWithImages(withBox, [{ index: 0, bytes: raster, format: 'png' }]);
      const after = await inspectPdfWithPdfJs(out);
      expect(after.numPages).toBe(2);
      expect(after.pages[0].text).toBe('');
      expect(after.pages[1].text).toContain('PUBLICO-PAGINA-2');
      expect(after.pages[0].width).toBeCloseTo(400, 0);
    });

    it('T5-PDF-02: metadados sensíveis do original (título, autor, palavras-chave) não sobrevivem', async () => {
      const out = await replacePagesWithImages(await makeSecretPdf(), [{ index: 0, bytes: makePng(4, 4), format: 'png' }]);
      const reloaded = await PDFDocument.load(out);
      expect(reloaded.getTitle() ?? '').not.toContain('SEGREDO');
      expect(reloaded.getAuthor() ?? '').not.toContain('SEGREDO');
      expect(reloaded.getKeywords() ?? '').not.toContain('SEGREDO');
      expect(Buffer.from(out).toString('latin1')).not.toContain('SEGREDO-TITULO');
    });

    it('T5-PDF-03: página rotacionada mantém a orientação visível após a redação', async () => {
      const doc = await PDFDocument.create();
      const page = doc.addPage([600, 400]);
      page.setRotation(degrees(90));
      const out = await replacePagesWithImages(await doc.save(), [{ index: 0, bytes: makePng(4, 6), format: 'png' }]);
      const p = (await PDFDocument.load(out)).getPage(0);
      expect(p.getSize()).toEqual({ width: 400, height: 600 });
      expect(p.getRotation().angle % 360).toBe(0);
    });
  });

  describe('T5-DATA: injeção de fórmulas, SQL e parsers sob entradas patológicas', () => {
    it('T5-DATA-01: CSV neutraliza fórmulas mas preserva números negativos', () => {
      expect(neutralizeCsvFormula('=HYPERLINK("x","clique")')).toBe('\'=HYPERLINK("x","clique")');
      expect(neutralizeCsvFormula('+cmd|\' /C calc\'!A0')).toMatch(/^'/);
      expect(neutralizeCsvFormula('@SUM(A1)')).toBe("'@SUM(A1)");
      expect(neutralizeCsvFormula('\t=1+1')).toMatch(/^'/);
      expect(neutralizeCsvFormula('-12,50')).toBe('-12,50');
      expect(neutralizeCsvFormula('+5511999990000')).toBe('+5511999990000');
      expect(neutralizeCsvFormula('Ana')).toBe('Ana');
      const csv = serializeCsv(protectCsvFormulas([['nome', 'obs'], ['Ana', '=1+1']]));
      expect(csv).toBe("nome,obs\nAna,'=1+1");
    });

    it('T5-DATA-02: cláusula IN não permite fechar a string (injeção SQL)', () => {
      const out = buildInClause("x') OR 1=1 --", { quote: 'single', dedupe: false });
      expect(out).toBe("IN ('x'') OR 1=1 --')");
      // ";" é separador da lista: cada pedaço vira um literal próprio, sempre com aspas balanceadas.
      const split = buildInClause("x'); DROP TABLE usuarios; --", { quote: 'auto', dedupe: false });
      expect(split).toBe("IN ('x'')', 'DROP TABLE usuarios', '--')");
      for (const o of [out, split]) expect((o.match(/'/g) ?? []).length % 2).toBe(0);
    });

    it('T5-DATA-03: formatador e minificador de SQL preservam o conteúdo das strings', () => {
      const sql = "select '--não é comentário' as a, 'a  b' as b /* c */ from t";
      expect(minifySql(sql)).toBe("select '--não é comentário' as a,'a  b' as b from t");
      expect(formatSql(sql)).toContain("'--não é comentário'");
      expect(formatSql(sql)).toContain("'a  b'");
    });

    it('T5-DATA-04: XML com entidades (billion laughs) não é expandido e entradas grandes terminam rápido', () => {
      const lol = '<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;&lol;">]><lolz>&lol2;</lolz>';
      const r = validateXml(lol);
      expect(r.valid).toBe(true);
      expect(formatXml(lol)).toContain('&lol2;');
      const big = '<r>' + '<i a="1">x</i>'.repeat(20_000) + '</r>';
      const t0 = Date.now();
      expect(validateXml(big)).toMatchObject({ valid: true, elements: 20_001 });
      expect(validateXml('<r>' + '<'.repeat(50_000)).valid).toBe(false);
      expect(Date.now() - t0).toBeLessThan(2000);
    });
  });

  describe('T5-DEV: JWT/HMAC forjados', () => {
    it('T5-DEV-01: token "alg: none" não é dado como válido e gera alerta', async () => {
      const enc = (o: object) => bytesToBase64Url(new TextEncoder().encode(JSON.stringify(o)));
      const forged = `${enc({ alg: 'none', typ: 'JWT' })}.${enc({ sub: 'admin', exp: 4_000_000_000 })}.`;
      const v = await verifyHsJwt(forged, 'qualquer');
      expect(v.signatureValid).not.toBe(true);
      expect(analyzeJwtClaims(decodeJwt(forged)).warnings.some((w) => w.level === 'error')).toBe(true);
    });

    it('T5-DEV-02: payload adulterado com assinatura reaproveitada é rejeitado', async () => {
      const token = await createHsJwt({ sub: '42', role: 'user' }, 'segredo');
      const [h, , s] = token.split('.');
      const evil = bytesToBase64Url(new TextEncoder().encode(JSON.stringify({ sub: '42', role: 'admin' })));
      expect((await verifyHsJwt(`${h}.${evil}.${s}`, 'segredo')).signatureValid).toBe(false);
      // Troca de algoritmo no header também invalida.
      const hs512Header = bytesToBase64Url(new TextEncoder().encode(JSON.stringify({ alg: 'HS512', typ: 'JWT' })));
      expect((await verifyHsJwt(`${hs512Header}.${token.split('.')[1]}.${s}`, 'segredo')).signatureValid).toBe(false);
    });

    it('T5-DEV-03: verificação HMAC rejeita assinatura truncada ou de outro tamanho', async () => {
      expect(await verifyHmac('SHA-256', 'Jefe', 'what do ya want for nothing?', '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843')).toBe(true);
      expect(await verifyHmac('SHA-256', 'Jefe', 'what do ya want for nothing?', '5bdcc146bf60754e')).toBe(false);
      expect(await verifyHmac('SHA-256', 'Jefe', 'what do ya want for nothing?', '')).toBe(false);
      expect(await verifyHmac('SHA-256', 'Jefe', 'what do ya want for nothing?', '%%%não-base64%%%')).toBe(false);
    });

    it('T5-DEV-04: JWT malformado ou gigante falha sem travar', () => {
      expect(() => decodeJwt('a.b')).toThrow();
      expect(() => decodeJwt('%%%.%%%.%%%')).toThrow();
      const huge = `${'A'.repeat(200_000)}.${'B'.repeat(200_000)}.c`;
      const t0 = Date.now();
      expect(() => decodeJwt(huge)).toThrow();
      expect(Date.now() - t0).toBeLessThan(1000);
    });
  });

  describe('T5-TXT: transformações de texto com entradas hostis', () => {
    it('T5-TXT-01: slug nunca contém caracteres fora de [a-z0-9-] (homóglifos, RTL, emoji, HTML)', () => {
      for (const s of ['<script>alert(1)</script>', 'Ünïcödé — ✨ 🚀', '\u202Egnp.exe', '../../etc/passwd', 'Ｆｕｌｌｗｉｄｔｈ']) {
        expect(slugify(s)).toMatch(/^[a-z0-9-]*$/);
      }
    });

    it('T5-TXT-02: limpeza remove caracteres invisíveis e de controle de direção usados em golpes', () => {
      const out = cleanText('pa\u200Bga\u2060r\uFEFF', DEFAULT_CLEAN_OPTIONS);
      expect(out).toBe('pagar');
      // "fatura\u202Efdp.exe" \u00E9 exibido como "fatura" + "exe.pdf" invertido.
      expect(cleanText('fatura\u202Efdp.exe\u2066\u200E', DEFAULT_CLEAN_OPTIONS)).toBe('faturafdp.exe');
      expect(slugify('\uFF26\uFF55\uFF4C\uFF4C\uFF57\uFF49\uFF44\uFF54\uFF48 \uFB01')).toBe('fullwidth-fi');
      expect(cleanText('<img src=x onerror=alert(1)>texto', { ...DEFAULT_CLEAN_OPTIONS, stripHtml: true })).toBe('texto');
    });

    it('T5-TXT-03: quebra de linha social é idempotente', () => {
      const opts = { invisible: 'u2063' as const, trimTrailing: true, keepMultipleBlankLines: false };
      const once = formatSocialLineBreaks('a\n\n\nb\n\nc', opts);
      expect(formatSocialLineBreaks(once, opts)).toBe(once);
    });
  });
});
