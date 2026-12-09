/**
 * Arquivos grandes (modelos de IA e motores WASM acima de 25 MB).
 *
 * No GitHub Pages eles ficam no próprio site. Na Cloudflare, que não aceita
 * arquivos acima de 25 MB, o build recebe VITE_BIG_FILES_URL (um bucket R2 público)
 * e esses arquivos passam a vir de lá, no mesmo caminho relativo.
 */
const BIG_FILES_URL: string = import.meta.env.VITE_BIG_FILES_URL ?? '';

/** Endereço absoluto de um arquivo grande, a partir do caminho que o build gerou. */
export function bigFileUrl(url: string): string {
  const here = typeof globalThis.location !== 'undefined' && globalThis.location?.href ? globalThis.location.href : undefined;
  const absolute = here ? new URL(url, here).href : url;
  if (!BIG_FILES_URL || !here) return absolute;
  const siteRoot = new URL(import.meta.env.BASE_URL, here).href;
  if (!absolute.startsWith(siteRoot)) return absolute;
  return BIG_FILES_URL.replace(/\/?$/, '/') + absolute.slice(siteRoot.length);
}
