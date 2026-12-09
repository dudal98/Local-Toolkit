/**
 * IA no próprio navegador (transformers.js + ONNX Runtime). Os modelos (em `ai/`) e o
 * motor WASM (em assets/) são servidos pelo próprio site e ficam no cache do navegador depois
 * do primeiro uso. Nada é enviado: a "IA" roda no computador de quem usa.
 */
import type * as Transformers from '@huggingface/transformers';
import ortMjsUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import ortWasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';

import { bigFileUrl } from './big-files';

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
      t.env.remoteHost = bigFileUrl(`${base}ai/models/`);
      t.env.remotePathTemplate = '{model}/';
      const onnx = t.env.backends.onnx as { wasm?: { wasmPaths?: unknown; numThreads?: number } };
      if (onnx.wasm) {
        onnx.wasm.wasmPaths = {
          mjs: absolute(ortMjsUrl),
          wasm: bigFileUrl(ortWasmUrl),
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

type OrtModule = typeof import('onnxruntime-web/webgpu');
let ortPromise: Promise<OrtModule> | null = null;

/** ONNX Runtime direto (para modelos que não passam pela transformers.js), apontado para o motor do próprio site. */
export function loadOrt(): Promise<OrtModule> {
  ortPromise ??= import('onnxruntime-web/webgpu')
    .then((ort) => {
      ort.env.wasm.wasmPaths = { mjs: absolute(ortMjsUrl), wasm: bigFileUrl(ortWasmUrl) };
      ort.env.wasm.numThreads = globalThis.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
      return ort;
    })
    .catch((e) => {
      ortPromise = null;
      throw e;
    });
  return ortPromise;
}

/** Endereço de um arquivo de modelo hospedado no próprio site. */
export const modelUrl = (path: string) => bigFileUrl(`${import.meta.env.BASE_URL}ai/models/${path}`);
