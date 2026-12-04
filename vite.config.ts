import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { GIT_LOG_FORMAT, makeVersion, parseGitLog, type BuildInfo } from './src/utils/build-info';

/** Versão e novidades tiradas do git no momento do build (cada commit sobe a versão). */
function readBuildInfo(): BuildInfo {
  const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
  try {
    const git = (args: string) => execSync(`git ${args}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    const count = Number(git('rev-list --count HEAD').trim());
    const changelog = parseGitLog(git(`log -n 40 --format=${GIT_LOG_FORMAT}`));
    return { version: makeVersion(pkg.version, count), commit: changelog[0]?.hash ?? '', date: changelog[0]?.date ?? '', changelog };
  } catch {
    return { version: `v${pkg.version}`, commit: '', date: '', changelog: [] };
  }
}

function ffmpegLocalOnlyPlugin(): Plugin {
  return {
    name: 'ffmpeg-local-only',
    enforce: 'pre',
    transform(code, id) {
      const normalized = id.replace(/\\/g, '/');
      if (normalized.endsWith('/@ffmpeg/ffmpeg/dist/esm/const.js')) {
        return {
          code: code.replace(/export const CORE_URL\s*=[^;]+;/, 'export const CORE_URL = "";'),
          map: null,
        };
      }
      return null;
    },
  };
}

/**
 * Modo offline: no build gera o manifest do app e um service worker que guarda no
 * cache do próprio navegador todos os arquivos do site (exceto os motores WASM e
 * arquivos muito grandes, que entram no cache na primeira vez em que são usados).
 * Nada é enviado para servidor: o service worker só serve arquivos do próprio site.
 */
const PRECACHE_MAX_BYTES = 4 * 1024 * 1024;
const PUBLIC_FILES = ['icon.svg', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'manifest.webmanifest'];

function offlinePlugin(): Plugin {
  let base = '/';
  return {
    name: 'local-toolkit-offline',
    apply: 'build',
    configResolved(config) {
      base = config.base;
    },
    generateBundle(_options, bundle) {
      const manifest = {
        name: 'Local Toolkit',
        short_name: 'Toolkit',
        description: 'Ferramentas que trabalham no seu navegador, não na nuvem.',
        lang: 'pt-BR',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#FFFEF0',
        theme_color: '#B9FF66',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      };
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: JSON.stringify(manifest, null, 2) });

      const files = Object.values(bundle)
        .filter((f) => (f.type === 'chunk' ? f.code.length : typeof f.source === 'string' ? f.source.length : f.source.byteLength) <= PRECACHE_MAX_BYTES)
        .map((f) => f.fileName)
        // Os motores WASM (AVIF, qpdf, FFmpeg, OCR, IA) são pesados: entram no cache na primeira vez em que são usados.
        .filter((name) => !name.endsWith('.map') && !name.endsWith('.wasm') && !name.startsWith('ocr/') && !name.startsWith('ai/'));
      const precache = [...new Set(['', 'index.html', ...files, ...PUBLIC_FILES])];
      const version = createHash('sha256').update(precache.join('|')).digest('hex').slice(0, 12);

      const sw = `/* Service worker do Local Toolkit (gerado no build). */
const CACHE = 'local-toolkit-${version}';
const BASE = ${JSON.stringify(base)};
const PRECACHE = ${JSON.stringify(precache)}.map((p) => BASE + p);

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('local-toolkit-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;
  // Modelos de IA: a própria biblioteca guarda no cache do navegador (evita cópia dupla).
  if (url.pathname.startsWith(BASE + 'ai/')) return;

  // Página: tenta a versão nova e, sem internet, usa a guardada.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(BASE + 'index.html', copy));
          return res;
        })
        .catch(() => caches.match(BASE + 'index.html', { ignoreVary: true })),
    );
    return;
  }

  // Arquivos com hash no nome não mudam: usa o cache e guarda o que ainda não estiver lá.
  event.respondWith(
    caches.match(req, { ignoreVary: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((cache) => cache.put(req, copy));
      }
      return res;
    })),
  );
});
`;
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: sw });
    },
  };
}

/**
 * OCR (Tesseract) 100% local: o worker, o motor WASM e os idiomas (por/eng) saem
 * do node_modules e são servidos pelo próprio site em `ocr/`. Os endereços de CDN
 * que a biblioteca usa como padrão são apagados, então nada é baixado de fora.
 */
const OCR_FILES: Record<string, string> = {
  'worker.min.js': 'node_modules/tesseract.js/dist/worker.min.js',
  'tesseract-core-relaxedsimd-lstm.wasm.js': 'node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js',
  'tesseract-core-simd-lstm.wasm.js': 'node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'tesseract-core-lstm.wasm.js': 'node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js',
  'por.traineddata.gz': 'node_modules/@tesseract.js-data/por/4.0.0_best_int/por.traineddata.gz',
  'eng.traineddata.gz': 'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
};
const stripCdn = (code: string) => code.replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/[^`'"]*/g, '');
const readOcrFile = (name: string): Buffer | string => {
  const buf = readFileSync(new URL(`./${OCR_FILES[name]}`, import.meta.url));
  return name.endsWith('.js') ? stripCdn(buf.toString('utf8')) : buf;
};

function tesseractLocalPlugin(): Plugin {
  return {
    name: 'tesseract-local-only',
    enforce: 'pre',
    transform(code, id) {
      if (/[\/]tesseract\.js[\/]/.test(id) && code.includes('cdn.jsdelivr.net')) return { code: stripCdn(code), map: null };
      return null;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const match = /\/ocr\/([^/?#]+)$/.exec((req.url ?? '').split('?')[0]);
        if (!match || !OCR_FILES[match[1]]) return next();
        res.setHeader('Content-Type', match[1].endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
        res.end(readOcrFile(match[1]));
      });
    },
    generateBundle() {
      for (const name of Object.keys(OCR_FILES)) {
        this.emitFile({ type: 'asset', fileName: `ocr/${name}`, source: readOcrFile(name) });
      }
    },
  };
}

/**
 * IA local (remover fundo, transcrição): os modelos ficam no próprio site em `ai/`
 * (o motor ONNX entra em assets/ pelo próprio build). No build os modelos são baixados uma vez para node_modules/.cache e
 * copiados para o dist; no navegador nada é buscado fora do site.
 */
const WHISPER_FILES = [
  'config.json',
  'generation_config.json',
  'preprocessor_config.json',
  'tokenizer.json',
  'tokenizer_config.json',
  'onnx/encoder_model_quantized.onnx',
  'onnx/decoder_model_merged_quantized.onnx',
];
const OPUS_FILES = ['config.json', 'generation_config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_merged_quantized.onnx'];
const AI_MODELS: Record<string, string[]> = {
  'Xenova/modnet': ['config.json', 'preprocessor_config.json', 'onnx/model.onnx'],
  'onnx-community/whisper-tiny': WHISPER_FILES,
  'onnx-community/whisper-base': WHISPER_FILES,
  // Opus-MT (CC-BY 4.0, Helsinki-NLP): tradução inglês ⇄ línguas latinas.
  'Xenova/opus-mt-en-ROMANCE': OPUS_FILES,
  'Xenova/opus-mt-ROMANCE-en': OPUS_FILES,
  // Swin2SR (Apache-2.0): ampliar imagem 2× (rápido) e 4× (fotos).
  'Xenova/swin2SR-lightweight-x2-64': ['config.json', 'preprocessor_config.json', 'onnx/model.onnx'],
  'Xenova/swin2SR-realworld-sr-x4-64-bsrgan-psnr': ['config.json', 'preprocessor_config.json', 'onnx/model_quantized.onnx'],
};
/** Modelos que não estão no Hugging Face: caminho em ai/models → endereço de origem (usado só no build). */
const AI_EXTRA: Record<string, string> = {
  // UltraFace (licença MIT), do repositório oficial de modelos ONNX.
  'ultraface/version-RFB-640.onnx': 'https://github.com/onnx/models/raw/main/validated/vision/body_analysis/ultraface/models/version-RFB-640.onnx',
};
const AI_CACHE = fileURLToPath(new URL('./node_modules/.cache/local-toolkit-ai/', import.meta.url));

/** Cada arquivo de modelo: caminho relativo em ai/models e endereço de origem. */
function aiSources(): Array<{ rel: string; url: string }> {
  const list: Array<{ rel: string; url: string }> = [];
  for (const [repo, files] of Object.entries(AI_MODELS)) for (const f of files) list.push({ rel: `${repo}/${f}`, url: `https://huggingface.co/${repo}/resolve/main/${f}` });
  for (const [rel, url] of Object.entries(AI_EXTRA)) list.push({ rel, url });
  return list;
}

/** Todos os arquivos servidos em `ai/` → caminho no disco. */
function aiFileMap(): Map<string, string> {
  return new Map(aiSources().map(({ rel }) => [`ai/models/${rel}`, join(AI_CACHE, rel)]));
}

let aiDownload: Promise<void> | null = null;
function ensureAiModels(): Promise<void> {
  aiDownload ??= (async () => {
    for (const { rel, url } of aiSources()) {
      const dest = join(AI_CACHE, rel);
      if (existsSync(dest)) continue;
      console.log(`[ia-local] baixando ${rel}…`);
      const res = await fetch(url);
      if (!res.ok) throw new Error(`[ia-local] falha ao baixar ${rel}: HTTP ${res.status}`);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(`${dest}.part`, Buffer.from(await res.arrayBuffer()));
      renameSync(`${dest}.part`, dest);
    }
  })().catch((e) => {
    aiDownload = null;
    throw e;
  });
  return aiDownload;
}

function localAiPlugin(): Plugin {
  const files = aiFileMap();
  return {
    name: 'local-ai',
    enforce: 'pre',
    transform(code, id) {
      if (/[\/]@huggingface[\/]transformers[\/]/.test(id) && code.includes('cdn.jsdelivr.net')) return { code: stripCdn(code), map: null };
      return null;
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = decodeURIComponent((req.url ?? '').split('?')[0]).replace(/^.*?\/(ai\/)/, '$1');
        const file = files.get(path);
        if (!file) return next();
        ensureAiModels()
          .then(() => {
            res.setHeader('Content-Type', path.endsWith('.json') ? 'application/json' : 'application/octet-stream');
            res.end(readFileSync(file));
          })
          .catch((e) => {
            res.statusCode = 502;
            res.end(String(e));
          });
      });
    },
    async generateBundle() {
      await ensureAiModels();
      for (const [name, file] of files) this.emitFile({ type: 'asset', fileName: name, source: readFileSync(file) });
    },
  };
}

export default defineConfig({
  // Localmente o site fica na raiz ("/"). No GitHub Pages, o workflow define
  // PAGES_BASE=/Local-Toolkit/, porque o site é servido nesse subcaminho.
  base: process.env.PAGES_BASE || '/',
  plugins: [react(), ffmpegLocalOnlyPlugin(), tesseractLocalPlugin(), localAiPlugin(), offlinePlugin()],
  define: {
    __BUILD_INFO__: JSON.stringify(readBuildInfo()),
  },
  optimizeDeps: {
    exclude: ['pdfjs-dist', '@ffmpeg/ffmpeg', '@ffmpeg/core', '@jsquash/avif'],
  },
  worker: {
    format: 'es',
    plugins: () => [ffmpegLocalOnlyPlugin()],
  },
  assetsInclude: ['**/*.wasm'],
});
