import { describe, expect, it, vi } from 'vitest';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { GIFEncoder, quantize, applyPalette } from 'gifenc';
import { encode as encodeAvif, decode as decodeAvif } from '@jsquash/avif';
import {
  FFMPEG_CORE_URL,
  FFMPEG_WASM_URL,
  getFFmpegLoadConfig,
  loadFFmpeg,
  terminateFFmpeg,
  toUint8Array,
} from './ffmpeg';

describe('ffmpeg utils — ambiente Node SSR-safe e assets locais', () => {
  it('importa o módulo em Node sem exigir window ou Worker no escopo global', () => {
    expect(typeof window).toBe('undefined');
    expect(typeof Worker).toBe('undefined');
  });

  it('expõe URLs locais para @ffmpeg/core JS e WASM sem nenhum CDN externo', () => {
    expect(typeof FFMPEG_CORE_URL).toBe('string');
    expect(typeof FFMPEG_WASM_URL).toBe('string');
    expect(FFMPEG_CORE_URL.length).toBeGreaterThan(0);
    expect(FFMPEG_WASM_URL.length).toBeGreaterThan(0);
    expect(FFMPEG_CORE_URL).toContain('ffmpeg-core');
    expect(FFMPEG_WASM_URL).toContain('ffmpeg-core.wasm');
    expect(FFMPEG_CORE_URL).not.toMatch(/^(?:https?:)?\/\//i);
    expect(FFMPEG_WASM_URL).not.toMatch(/^(?:https?:)?\/\//i);
    expect(FFMPEG_CORE_URL).not.toMatch(/unpkg|jsdelivr|cdnjs|googleapis/i);
    expect(FFMPEG_WASM_URL).not.toMatch(/unpkg|jsdelivr|cdnjs|googleapis/i);
  });

  it('getFFmpegLoadConfig retorna coreURL e wasmURL locais válidos', () => {
    const cfg = getFFmpegLoadConfig();
    expect(cfg.coreURL).toBe(FFMPEG_CORE_URL);
    expect(cfg.wasmURL).toBe(FFMPEG_WASM_URL);
    expect(cfg.coreURL).not.toMatch(/unpkg|jsdelivr|cdnjs/i);
    expect(cfg.wasmURL).not.toMatch(/unpkg|jsdelivr|cdnjs/i);
  });

  it('getFFmpegLoadConfig resolve URLs relativas na mesma origem quando location.href existe', () => {
    const mockLocation = new URL('/ferramentas/media', 'http://127.0.0.1:4173');
    vi.stubGlobal('location', mockLocation);
    try {
      const cfg = getFFmpegLoadConfig();
      expect(cfg.coreURL).toBe(new URL(FFMPEG_CORE_URL, mockLocation.href).href);
      expect(cfg.wasmURL).toBe(new URL(FFMPEG_WASM_URL, mockLocation.href).href);
      expect(cfg.coreURL.startsWith('http://127.0.0.1:4173/')).toBe(true);
      expect(cfg.wasmURL.startsWith('http://127.0.0.1:4173/')).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('dependências locais (gifenc, marked, dompurify, @jsquash/avif) importam com segurança em Node SSR', () => {
    // gifenc: codifica frame 1x1 RGBA em GIF89a válido
    const rgba = new Uint8Array([255, 0, 0, 255]);
    const palette = quantize(rgba, 2);
    const index = applyPalette(rgba, palette);
    const gif = GIFEncoder();
    gif.writeFrame(index, 1, 1, { palette, delay: 100 });
    gif.finish();
    const gifBytes = gif.bytes();
    expect(String.fromCharCode(...gifBytes.slice(0, 6))).toBe('GIF89a');

    // marked: renderiza markdown síncrono
    expect(marked.parse('# Local', { async: false }).trim()).toBe('<h1>Local</h1>');

    // dompurify: importa sem erro em SSR (isSupported === false sem DOM)
    expect(typeof DOMPurify).toBe('function');
    expect(DOMPurify.isSupported).toBe(false);

    // @jsquash/avif: expõe encode/decode sob demanda sem inicializar WASM no import
    expect(typeof encodeAvif).toBe('function');
    expect(typeof decodeAvif).toBe('function');
  });

  it('loadFFmpeg falha com mensagem clara em Node (sem window/Worker) e terminateFFmpeg é seguro', async () => {
    await expect(loadFFmpeg()).rejects.toThrow(/Web Workers/i);
    await expect(terminateFFmpeg()).resolves.toBeUndefined();
  });

  it('toUint8Array converte Uint8Array e Blob sem chamadas de rede', async () => {
    const raw = new Uint8Array([1, 2, 3, 4]);
    expect(await toUint8Array(raw)).toBe(raw);

    const blob = new Blob([new Uint8Array([10, 20, 30])]);
    const converted = await toUint8Array(blob);
    expect(converted).toBeInstanceOf(Uint8Array);
    expect(Array.from(converted)).toEqual([10, 20, 30]);
  });
});
