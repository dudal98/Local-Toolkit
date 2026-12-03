import { describe, expect, it } from 'vitest';
import {
  QPDF_WASM_URL,
  buildQpdfCompressArgs,
  buildQpdfDecryptArgs,
  buildQpdfEncryptArgs,
  getQpdfModuleConfig,
  loadQpdfWasm,
  runQpdfCommand,
} from './pdf-wasm';

describe('pdf-wasm utils — ambiente Node SSR-safe e configuração local QPDF', () => {
  it('importa o módulo em Node sem exigir window no escopo global', () => {
    expect(typeof window).toBe('undefined');
  });

  it('expõe URL local para qpdf.wasm sem CDN externo', () => {
    expect(typeof QPDF_WASM_URL).toBe('string');
    expect(QPDF_WASM_URL.length).toBeGreaterThan(0);
    expect(QPDF_WASM_URL).toContain('qpdf.wasm');
    expect(QPDF_WASM_URL).toMatch(/qpdf\.wasm$/);
    expect(QPDF_WASM_URL).not.toMatch(/^(?:https?:)?\/\//i);
    expect(QPDF_WASM_URL).not.toMatch(/unpkg|jsdelivr|cdnjs|googleapis/i);
  });

  it('getQpdfModuleConfig resolve arquivos .wasm para QPDF_WASM_URL e mantém outros nomes intactos', () => {
    const cfg = getQpdfModuleConfig();
    expect(cfg.locateFile('qpdf.wasm', '/assets/')).toBe(QPDF_WASM_URL);
    expect(cfg.locateFile('other.data', '/assets/')).toBe('other.data');
  });

  it('buildQpdfEncryptArgs gera argumentos AES-256 e permissões corretamente', () => {
    const args = buildQpdfEncryptArgs('/in-1.pdf', '/out-1.pdf', {
      userPassword: 'user123',
      ownerPassword: 'owner456',
      bits: 256,
      print: 'low',
      modify: 'none',
      extract: false,
    });
    expect(args).toEqual([
      '/in-1.pdf',
      '--encrypt',
      '--user-password=user123',
      '--owner-password=owner456',
      '--bits=256',
      '--print=low',
      '--modify=none',
      '--extract=n',
      '--',
      '/out-1.pdf',
    ]);

    const defaults = buildQpdfEncryptArgs('/a.pdf', '/b.pdf', { ownerPassword: 'secret' });
    expect(defaults).toEqual(['/a.pdf', '--encrypt', '--owner-password=secret', '--bits=256', '--', '/b.pdf']);
  });

  it('buildQpdfDecryptArgs gera argumentos com e sem senha', () => {
    expect(buildQpdfDecryptArgs('/in.pdf', '/out.pdf', 'pass')).toEqual([
      '--password=pass',
      '--decrypt',
      '/in.pdf',
      '/out.pdf',
    ]);
    expect(buildQpdfDecryptArgs('/in.pdf', '/out.pdf')).toEqual([
      '--decrypt',
      '/in.pdf',
      '/out.pdf',
    ]);
  });

  it('buildQpdfCompressArgs gera argumentos padrão e customizados', () => {
    expect(buildQpdfCompressArgs('/in.pdf', '/out.pdf')).toEqual([
      '/in.pdf',
      '--stream-data=compress',
      '--object-streams=generate',
      '--recompress-flate',
      '--compression-level=9',
      '/out.pdf',
    ]);

    expect(
      buildQpdfCompressArgs('/in.pdf', '/out.pdf', {
        objectStreams: 'preserve',
        recompressFlate: false,
      }),
    ).toEqual(['/in.pdf', '--stream-data=compress', '--object-streams=preserve', '/out.pdf']);
  });

  it('loadQpdfWasm e runQpdfCommand falham com erro claro em Node sem window', async () => {
    await expect(loadQpdfWasm()).rejects.toThrow(/WebAssembly/i);
    await expect(
      runQpdfCommand(new Uint8Array([1, 2, 3]), (i, o) => ['--decrypt', i, o]),
    ).rejects.toThrow(/WebAssembly/i);
  });
});
