import type { OrganizePageState } from './pdf';

/** Chave estável de uma página na lista de organização (originais e cópias). */
export function organizePageKey(page: OrganizePageState): string {
  return `${page.sourceIndex}-${page.copy ?? 0}`;
}

/** Inverte a ordem das páginas, mantendo rotação e marcação de remoção. */
export function reverseOrganizePages(pages: readonly OrganizePageState[]): OrganizePageState[] {
  return [...pages].reverse();
}

/** Insere uma cópia da página logo depois dela, com a mesma rotação. */
export function duplicateOrganizePage(pages: readonly OrganizePageState[], index: number): OrganizePageState[] {
  if (!Number.isInteger(index) || index < 0 || index >= pages.length) return [...pages];
  const page = pages[index];
  const nextCopy = pages.reduce((max, p) => (p.sourceIndex === page.sourceIndex ? Math.max(max, p.copy ?? 0) : max), 0) + 1;
  const out = [...pages];
  out.splice(index + 1, 0, { ...page, copy: nextCopy, deleted: false });
  return out;
}

export type PageParity = 'odd' | 'even';

/**
 * Mantém só as páginas ímpares ou pares (pelo número original) e marca as outras
 * como removidas. Páginas já removidas continuam removidas.
 */
export function keepParity(pages: readonly OrganizePageState[], parity: PageParity): OrganizePageState[] {
  const wantOdd = parity === 'odd';
  return pages.map((p) => (p.originalPageNumber % 2 === 1) === wantOdd ? p : { ...p, deleted: true });
}

/** Marca como removidas as páginas cujo índice de origem está no conjunto. */
export function markSourcesDeleted(pages: readonly OrganizePageState[], sourceIndices: Iterable<number>): OrganizePageState[] {
  const set = new Set(sourceIndices);
  return pages.map((p) => (set.has(p.sourceIndex) ? { ...p, deleted: true } : p));
}

export interface InterleaveRef {
  /** Índice do documento na lista. */
  doc: number;
  /** Índice 0-based da página dentro do documento. */
  page: number;
}

/**
 * Intercala páginas de vários documentos: 1ª de cada, depois 2ª de cada, e assim por diante.
 * Documentos mais curtos simplesmente acabam antes. `reversed[i]` lê o documento i de trás
 * para frente (útil para digitalizações frente/verso em que o verso saiu em ordem inversa).
 */
export function interleaveOrder(counts: readonly number[], reversed: readonly boolean[] = []): InterleaveRef[] {
  const max = counts.reduce((m, c) => Math.max(m, c), 0);
  const out: InterleaveRef[] = [];
  for (let i = 0; i < max; i++) {
    counts.forEach((count, doc) => {
      if (i >= count) return;
      out.push({ doc, page: reversed[doc] ? count - 1 - i : i });
    });
  }
  return out;
}

export interface BlankOptions {
  /** Um pixel conta como "tinta" quando algum canal fica abaixo de 255 - tolerance. */
  tolerance?: number;
  /** Fração máxima de pixels com tinta para a página ainda ser considerada em branco. */
  maxInkRatio?: number;
}

/** Fração de pixels com tinta em um buffer RGBA (pixels transparentes contam como branco). */
export function inkRatio(data: Uint8ClampedArray | Uint8Array, tolerance = 24): number {
  const total = Math.floor(data.length / 4);
  if (total === 0) return 0;
  const limit = 255 - tolerance;
  let ink = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 16) continue;
    if (data[i] < limit || data[i + 1] < limit || data[i + 2] < limit) ink++;
  }
  return ink / total;
}

/** Decide se a página renderizada está em branco (quase só pixels claros). */
export function isBlankPage(data: Uint8ClampedArray | Uint8Array, opts: BlankOptions = {}): boolean {
  return inkRatio(data, opts.tolerance ?? 24) <= (opts.maxInkRatio ?? 0.002);
}
