/** Busca tolerante: ignora acentos, maiúsculas e espaços extras ("audio" encontra "Áudio"). */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export interface Searchable {
  name: string;
  description: string;
  keywords: string[];
}

/** Todas as palavras da busca precisam aparecer no nome, na descrição ou nas palavras-chave. */
export function matchesSearch(item: Searchable, query: string): boolean {
  const q = normalizeSearch(query);
  if (!q) return true;
  const haystack = normalizeSearch([item.name, item.description, ...item.keywords].join(' '));
  return q.split(' ').every((word) => haystack.includes(word));
}
