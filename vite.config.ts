import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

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
  optimizeDeps: {
    exclude: ['pdfjs-dist', '@ffmpeg/ffmpeg', '@ffmpeg/core', '@jsquash/avif'],
  },
  worker: {
    format: 'es',
    plugins: () => [ffmpegLocalOnlyPlugin()],
  },
  assetsInclude: ['**/*.wasm'],
});
