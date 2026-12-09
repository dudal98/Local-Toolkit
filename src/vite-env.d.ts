/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Só no build da Cloudflare: endereço do bucket R2 com os arquivos grandes. */
  readonly VITE_BIG_FILES_URL?: string;
}
