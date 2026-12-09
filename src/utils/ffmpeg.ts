import ffmpegCoreUrl from '@ffmpeg/core?url';
import ffmpegWasmUrl from '@ffmpeg/core/wasm?url';
import { bigFileUrl } from './big-files';
import type { FFmpeg, FFMessageLoadConfig, LogEventCallback, ProgressEventCallback } from '@ffmpeg/ffmpeg';

export const FFMPEG_CORE_URL: string = ffmpegCoreUrl;
export const FFMPEG_WASM_URL: string = ffmpegWasmUrl;

export interface FFmpegLocalConfig {
  coreURL: string;
  wasmURL: string;
}

function resolveSameOriginUrl(assetUrl: string): string {
  if (typeof globalThis.location !== 'undefined' && globalThis.location?.href) {
    return new URL(assetUrl, globalThis.location.href).href;
  }
  return assetUrl;
}

/** Pure, Node-testable config builder for local single-threaded @ffmpeg/core assets. */
export function getFFmpegLoadConfig(): FFmpegLocalConfig {
  return {
    coreURL: resolveSameOriginUrl(FFMPEG_CORE_URL),
    wasmURL: bigFileUrl(FFMPEG_WASM_URL),
  };
}

let ffmpegPromise: Promise<FFmpeg> | null = null;

/**
 * Carrega e inicializa uma instância singleton de FFmpeg WASM single-thread
 * apenas sob demanda no navegador (SSR-safe).
 */
export async function loadFFmpeg(options?: {
  onLog?: LogEventCallback;
  onProgress?: ProgressEventCallback;
}): Promise<FFmpeg> {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    throw new Error('FFmpeg WASM requer um ambiente de navegador com suporte a Web Workers.');
  }

  if (!ffmpegPromise) {
    ffmpegPromise = (async () => {
      const { FFmpeg: FFmpegClass } = await import('@ffmpeg/ffmpeg');
      const instance = new FFmpegClass();
      const loadConfig: FFMessageLoadConfig = getFFmpegLoadConfig();
      await instance.load(loadConfig);
      return instance;
    })().catch((err) => {
      ffmpegPromise = null;
      throw err;
    });
  }

  const ffmpeg = await ffmpegPromise;
  if (options?.onLog) ffmpeg.on('log', options.onLog);
  if (options?.onProgress) ffmpeg.on('progress', options.onProgress);
  return ffmpeg;
}

/** Encerra o worker de FFmpeg e limpa o cache para liberar memória WASM. */
export async function terminateFFmpeg(): Promise<void> {
  if (!ffmpegPromise) return;
  const pending = ffmpegPromise;
  ffmpegPromise = null;
  try {
    const instance = await pending;
    instance.terminate();
  } catch {
    // Ignore errors from a failed prior load
  }
}

/** Converte File/Blob/Uint8Array para Uint8Array localmente via ArrayBuffer. */
export async function toUint8Array(input: File | Blob | Uint8Array): Promise<Uint8Array> {
  if (input instanceof Uint8Array) return input;
  return new Uint8Array(await input.arrayBuffer());
}
