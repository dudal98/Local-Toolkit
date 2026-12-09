import JSZip from 'jszip';
import { tx } from '../i18n';

/** Formata bytes em unidade legível (B, KB, MB, GB). */
export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, idx);
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

/** Dispara download local de um Blob sem requisições externas. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  // Nomes fixos (ex.: imagens-comprimidas.zip) saem no idioma escolhido.
  anchor.download = tx(filename);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Empacota múltiplos arquivos em um único .zip em memória e baixa. */
export async function downloadAsZip(
  items: Array<{ name: string; data: Blob | Uint8Array | string }>,
  zipFilename: string,
): Promise<void> {
  const zip = new JSZip();
  for (const item of items) {
    zip.file(item.name, item.data);
  }
  const content = await zip.generateAsync({ type: 'blob' });
  downloadBlob(content, zipFilename);
}

/** Retorna o nome base do arquivo sem a extensão. */
export function stripExtension(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  return lastDot > 0 ? filename.slice(0, lastDot) : filename;
}
