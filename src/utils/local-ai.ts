/**
 * IA no próprio navegador (transformers.js + ONNX Runtime). Os modelos (em `ai/`) e o
 * motor WASM (em assets/) são servidos pelo próprio site e ficam no cache do navegador depois
 * do primeiro uso. Nada é enviado: a "IA" roda no computador de quem usa.
 */
import type * as Transformers from '@huggingface/transformers';
import ortMjsUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import ortWasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';

type TransformersModule = typeof Transformers;

let modulePromise: Promise<TransformersModule> | null = null;

const absolute = (path: string) => new URL(path, window.location.href).href;

/** Carrega a biblioteca e aponta tudo para os arquivos do próprio site. */
export function loadTransformers(): Promise<TransformersModule> {
  modulePromise ??= import('@huggingface/transformers')
    .then((t) => {
      const base = import.meta.env.BASE_URL;
      // O "servidor remoto" da biblioteca passa a ser o próprio site (pasta ai/models).
      // Assim nada é buscado em huggingface.co ou em qualquer outro endereço.
      t.env.allowLocalModels = false;
      t.env.allowRemoteModels = true;
      t.env.remoteHost = absolute(`${base}ai/models/`);
      t.env.remotePathTemplate = '{model}/';
      const onnx = t.env.backends.onnx as { wasm?: { wasmPaths?: unknown; numThreads?: number } };
      if (onnx.wasm) {
        onnx.wasm.wasmPaths = {
          mjs: absolute(ortMjsUrl),
          wasm: absolute(ortWasmUrl),
        };
        // Sem isolamento de origem (GitHub Pages) não há SharedArrayBuffer: uma thread só.
        onnx.wasm.numThreads = globalThis.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
      }
      return t;
    })
    .catch((e) => {
      modulePromise = null;
      throw e;
    });
  return modulePromise;
}

/** WebGPU acelera muito quando existe; senão usa WebAssembly (mais lento, funciona em todo lugar). */
export async function pickDevice(): Promise<'webgpu' | 'wasm'> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
  if (!gpu) return 'wasm';
  try {
    return (await gpu.requestAdapter()) ? 'webgpu' : 'wasm';
  } catch {
    return 'wasm';
  }
}

export interface DownloadProgress {
  /** 0–1 somando todos os arquivos conhecidos até agora. */
  ratio: number;
  loadedBytes: number;
  totalBytes: number;
}

/** Junta os eventos de progresso por arquivo da transformers.js num número só. */
export function progressTracker(onProgress: (p: DownloadProgress) => void) {
  const files = new Map<string, { loaded: number; total: number }>();
  return (event: { status: string; file?: string; loaded?: number; total?: number }) => {
    if (!event.file) return;
    if (event.status === 'progress' && event.total) files.set(event.file, { loaded: event.loaded ?? 0, total: event.total });
    else if (event.status === 'done') {
      const f = files.get(event.file);
      if (f) files.set(event.file, { loaded: f.total, total: f.total });
    } else return;
    let loaded = 0;
    let total = 0;
    for (const f of files.values()) {
      loaded += f.loaded;
      total += f.total;
    }
    onProgress({ ratio: total ? loaded / total : 0, loadedBytes: loaded, totalBytes: total });
  };
}
