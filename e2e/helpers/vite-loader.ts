import path from 'node:path';
import { fileURLToPath } from 'node:url';
import React, { type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer, type ViteDevServer } from 'vite';

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

export type RegistryCategoryId =
  | 'images'
  | 'pdf'
  | 'media'
  | 'data'
  | 'dev'
  | 'text'
  | 'design'
  | 'security'
  | 'files'
  | 'utilities'
  | 'business'
  | 'social';

export const ALL_CATEGORY_IDS: readonly RegistryCategoryId[] = [
  'images',
  'pdf',
  'media',
  'data',
  'dev',
  'text',
  'design',
  'security',
  'files',
  'utilities',
  'business',
  'social',
] as const;

export const PHASE1_BASELINE_TOOLS: ReadonlyArray<{ id: string; category: RegistryCategoryId }> = [
  { id: 'image-convert', category: 'images' },
  { id: 'image-compress', category: 'images' },
  { id: 'image-resize', category: 'images' },
  { id: 'image-strip-exif', category: 'images' },
  { id: 'svg-to-image', category: 'images' },
  { id: 'pdf-merge', category: 'pdf' },
  { id: 'pdf-split', category: 'pdf' },
  { id: 'images-to-pdf', category: 'pdf' },
  { id: 'pdf-to-images', category: 'pdf' },
  { id: 'pdf-organize', category: 'pdf' },
  { id: 'json-yaml-formatter', category: 'data' },
  { id: 'csv-json-converter', category: 'data' },
  { id: 'base64-url-tool', category: 'data' },
  { id: 'hash-generator', category: 'data' },
  { id: 'text-diff', category: 'data' },
  { id: 'qr-generator', category: 'dev' },
  { id: 'color-converter', category: 'dev' },
  { id: 'css-generators', category: 'dev' },
  { id: 'regex-tester', category: 'dev' },
];

export interface RegistryCategory {
  id: RegistryCategoryId;
  label: string;
  description: string;
}

export interface RegistryTool {
  id: string;
  name: string;
  description: string;
  category: RegistryCategoryId;
  keywords: string[];
  component: unknown;
}

export interface RegistryModule {
  CATEGORIES: RegistryCategory[];
  TOOLS: RegistryTool[];
}

export interface FileUtilsModule {
  formatBytes: (bytes: number) => string;
  downloadBlob: (blob: Blob, filename: string) => void;
  downloadAsZip: (
    items: Array<{ name: string; data: Blob | Uint8Array | string }>,
    zipFilename: string,
  ) => Promise<void>;
  stripExtension: (filename: string) => string;
}

let serverPromise: Promise<ViteDevServer> | null = null;
let serverInstance: ViteDevServer | null = null;

function getViteServer(): Promise<ViteDevServer> {
  if (!serverPromise) {
    serverPromise = createServer({
      root: REPO_ROOT,
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'custom',
      optimizeDeps: {
        noDiscovery: true,
      },
    }).then((server) => {
      serverInstance = server;
      return server;
    });
  }
  return serverPromise;
}

export async function loadSrcModule<T = Record<string, unknown>>(repoRelativePath: string): Promise<T> {
  const normalized = repoRelativePath.startsWith('/') ? repoRelativePath : `/${repoRelativePath}`;
  const server = await getViteServer();
  return (await server.ssrLoadModule(normalized)) as T;
}

export async function closeViteLoader(): Promise<void> {
  const active = serverInstance ?? (serverPromise ? await serverPromise.catch(() => null) : null);
  serverInstance = null;
  serverPromise = null;
  if (active) {
    await active.close();
  }
}

export function installBrowserStubs(): { storageMap: Map<string, string> } {
  const g = globalThis as Record<string, unknown>;
  const existing = g.__ltStorageMap as Map<string, string> | undefined;
  if (existing && typeof g.localStorage !== 'undefined') {
    return { storageMap: existing };
  }

  const storageMap = new Map<string, string>();
  g.__ltStorageMap = storageMap;

  if (typeof g.localStorage === 'undefined') {
    const stub: Storage = {
      get length() {
        return storageMap.size;
      },
      clear() {
        storageMap.clear();
      },
      getItem(key: string) {
        return storageMap.has(key) ? storageMap.get(key)! : null;
      },
      key(index: number) {
        return Array.from(storageMap.keys())[index] ?? null;
      },
      removeItem(key: string) {
        storageMap.delete(key);
      },
      setItem(key: string, value: string) {
        storageMap.set(key, String(value));
      },
    };
    g.localStorage = stub;
  }

  return { storageMap };
}

export function renderComponentHtml(Component: ComponentType<Record<string, never>>): string {
  installBrowserStubs();
  return renderToStaticMarkup(React.createElement(Component));
}

export function renderElementHtml(element: React.ReactElement): string {
  installBrowserStubs();
  return renderToStaticMarkup(element);
}

/**
 * Executes `fileUtils.downloadAsZip(...)` against an isolated in-memory DOM/URL stub
 * and returns the exact Blob bytes and downloaded filename.
 */
export async function captureDownloadAsZip(
  fileUtils: FileUtilsModule,
  items: Array<{ name: string; data: Blob | Uint8Array | string }>,
  zipFilename: string,
): Promise<{ filename: string; bytes: Uint8Array }> {
  const g = globalThis as Record<string, unknown>;
  const prevDocument = g.document;
  const origCreateObjectURL = URL.createObjectURL;
  const origRevokeObjectURL = URL.revokeObjectURL;

  let capturedBlob: Blob | null = null;
  let capturedFilename = '';

  const fakeAnchor = {
    href: '',
    download: '',
    click() {
      capturedFilename = this.download;
    },
    remove() {
      // no-op
    },
  };

  g.document = {
    createElement(tag: string) {
      if (tag !== 'a') throw new Error(`Unexpected tag requested: ${tag}`);
      return fakeAnchor;
    },
    body: {
      appendChild() {
        // no-op
      },
    },
  };

  URL.createObjectURL = (obj: Blob | MediaSource) => {
    capturedBlob = obj as Blob;
    return 'blob:local-toolkit-e2e';
  };
  URL.revokeObjectURL = () => {
    // no-op
  };

  try {
    await fileUtils.downloadAsZip(items, zipFilename);
    if (!capturedBlob) {
      throw new Error('downloadAsZip did not invoke URL.createObjectURL with a Blob');
    }
    const buf = await (capturedBlob as Blob).arrayBuffer();
    return {
      filename: capturedFilename,
      bytes: new Uint8Array(buf),
    };
  } finally {
    if (prevDocument === undefined) {
      delete g.document;
    } else {
      g.document = prevDocument;
    }
    URL.createObjectURL = origCreateObjectURL;
    URL.revokeObjectURL = origRevokeObjectURL;
  }
}
