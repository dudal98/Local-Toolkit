import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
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

export default defineConfig({
  // Localmente o site fica na raiz ("/"). No GitHub Pages, o workflow define
  // PAGES_BASE=/Local-Toolkit/, porque o site é servido nesse subcaminho.
  base: process.env.PAGES_BASE || '/',
  plugins: [react(), ffmpegLocalOnlyPlugin()],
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
