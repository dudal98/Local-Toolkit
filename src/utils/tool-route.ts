/**
 * Endereço próprio para cada ferramenta: `#/<id>` (ex.: `#/email-list-cleaner`).
 * Usa o hash para funcionar no GitHub Pages sem configuração de servidor.
 */
export function toolIdFromHash(hash: string, knownIds: ReadonlySet<string>): string | null {
  const id = decodeURIComponent(hash.replace(/^#\/?/, '').split(/[?#]/)[0] ?? '').trim();
  return id && knownIds.has(id) ? id : null;
}

export function hashForTool(id: string | null): string {
  return id ? `#/${encodeURIComponent(id)}` : '';
}
