import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import {
  buildHexDump,
  checkExtensionMismatch,
  classifyFileForRouting,
  createZip,
  detectFileType,
  extractZipEntries,
  inspectZip,
  inspectZipPathSafety,
  recommendToolsForFile,
  type ToolMetadata,
} from './files';

describe('files utils - magic bytes & extension mismatch', () => {
  it('handles 0-byte files safely', () => {
    const res = detectFileType(new Uint8Array(0), 'vazio.png', 'image/png');
    expect(res.isEmpty).toBe(true);
    expect(res.id).toBe('empty');
    const mismatch = checkExtensionMismatch(res, 'vazio.png', 'image/png');
    expect(mismatch.status).toBe('unknown');
  });

  it('detects PNG, JPEG, PDF, WASM, ELF, PE, and UTF-8 SVG/JSON', () => {
    expect(detectFileType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])).id).toBe('png');
    expect(detectFileType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])).id).toBe('jpeg');
    expect(detectFileType(new TextEncoder().encode('%PDF-1.7\n')).id).toBe('pdf');
    expect(detectFileType(new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00])).id).toBe('wasm');
    expect(detectFileType(new Uint8Array([0x7f, 0x45, 0x4c, 0x46])).id).toBe('elf');
    expect(detectFileType(new Uint8Array([0x4d, 0x5a, 0x90, 0x00])).id).toBe('pe');
    expect(detectFileType(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), 'icon.svg').id).toBe('svg');
    expect(detectFileType(new TextEncoder().encode('{"ok":true}'), 'data.json').id).toBe('json');
  });

  it('handles OOXML/ZIP extensions without false positives and flags PE spoofing', () => {
    const zipBytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]);
    const zipSig = detectFileType(zipBytes, 'relatorio.docx');
    const mismatch = checkExtensionMismatch(zipSig, 'relatorio.docx');
    expect(mismatch.status).toBe('match');

    const peBytes = new Uint8Array([0x4d, 0x5a, 0x90, 0x00]);
    const peSig = detectFileType(peBytes, 'fatura.pdf', 'application/pdf');
    const spoof = checkExtensionMismatch(peSig, 'fatura.pdf', 'application/pdf');
    expect(spoof.status).toBe('mismatch');
    expect(spoof.severity).toBe('danger');
  });

  it('builds readable hex dump rows', () => {
    const rows = buildHexDump(new TextEncoder().encode('Hello\nWorld!'));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.offset).toBe('00000000');
    expect(rows[0]!.ascii).toContain('Hello.World!');
  });
});

describe('files utils - ZIP manager & zip-slip defense', () => {
  it('flags path traversal, backslashes, drive letters, leading slashes, and null bytes', () => {
    expect(inspectZipPathSafety('docs/readme.txt')).toEqual({
      rawPath: 'docs/readme.txt',
      safePath: 'docs/readme.txt',
      unsafe: false,
    });
    expect(inspectZipPathSafety('../evil.txt').unsafe).toBe(true);
    expect(inspectZipPathSafety('a\\b\\c.txt').unsafe).toBe(true);
    expect(inspectZipPathSafety('C:/Windows/win.ini').unsafe).toBe(true);
    expect(inspectZipPathSafety('/etc/passwd').unsafe).toBe(true);
    expect(inspectZipPathSafety('bad\0file.txt').unsafe).toBe(true);
  });

  it('creates, inspects, and extracts ZIP archives while skipping synthetic root and zip-slip entries', async () => {
    const created = await createZip([
      { path: 'pasta/ola.txt', data: 'Olá ZIP!' },
      { path: 'dados.json', data: '{"a":1}' },
    ]);
    const inspection = await inspectZip(created);
    expect(inspection.totalFiles).toBe(2);
    expect(inspection.unsafeCount).toBe(0);
    expect(inspection.entries.some((e) => e.rawName === '/')).toBe(false);

    const extracted = await extractZipEntries(created);
    expect(extracted.skippedUnsafe).toHaveLength(0);
    expect(extracted.extracted.map((e) => e.safePath)).toEqual(['pasta/ola.txt', 'dados.json']);

    // Forge malicious archive with ../evil.txt
    const evilZip = new JSZip();
    evilZip.file('../evil.txt', 'pwn');
    evilZip.file('safe.txt', 'ok');
    const evilBytes = await evilZip.generateAsync({ type: 'uint8array' });

    const evilInspect = await inspectZip(evilBytes);
    expect(evilInspect.unsafeCount).toBe(1);

    const evilExtract = await extractZipEntries(evilBytes);
    expect(evilExtract.skippedUnsafe).toContain('../evil.txt');
    expect(evilExtract.extracted.map((e) => e.safePath)).toEqual(['safe.txt']);
  });
});

describe('files utils - Universal Drop classification & decoupled ranking', () => {
  const sampleTools: ToolMetadata[] = [
    {
      id: 'image-convert',
      name: 'Conversor de Imagens',
      description: 'PNG/WebP',
      category: 'images',
      keywords: ['png', 'webp', 'converter'],
    },
    {
      id: 'file-type-checker',
      name: 'Inspetor de Tipo de Arquivo',
      description: 'Magic bytes',
      category: 'files',
      keywords: ['magic', 'mime'],
    },
    {
      id: 'universal-drop',
      name: 'Drop Universal',
      description: 'Self',
      category: 'files',
      keywords: ['drop'],
    },
  ];

  it('ranks matching tools and excludes universal-drop itself', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const cls = classifyFileForRouting(png, 'foto.png', 'image/png');
    const recs = recommendToolsForFile(cls, sampleTools);

    expect(recs.some((r) => r.tool.id === 'universal-drop')).toBe(false);
    expect(recs[0]?.tool.id).toBe('image-convert');
  });
});
