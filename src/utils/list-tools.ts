/** Ferramentas de lista: separar, ordenar, únicos/repetidos, contar, comparar e somar. */

export type Separator = 'auto' | 'newline' | 'comma' | 'semicolon' | 'tab' | 'space' | 'custom';

export const SEPARATORS: ReadonlyArray<{ id: Separator; label: string }> = [
  { id: 'auto', label: 'Detectar' },
  { id: 'newline', label: 'Uma por linha' },
  { id: 'comma', label: 'Vírgula' },
  { id: 'semicolon', label: 'Ponto e vírgula' },
  { id: 'tab', label: 'Tab' },
  { id: 'space', label: 'Espaço' },
  { id: 'custom', label: 'Outro' },
];

const SEP_CHAR: Record<Exclude<Separator, 'auto' | 'custom'>, string> = {
  newline: '\n',
  comma: ',',
  semicolon: ';',
  tab: '\t',
  space: ' ',
};

/** Escolhe o separador mais provável: linhas, depois tab, ponto e vírgula, vírgula, espaço. */
export function detectSeparator(text: string): Exclude<Separator, 'auto' | 'custom'> {
  const t = text.trim();
  if (t.includes('\n')) return 'newline';
  if (t.includes('\t')) return 'tab';
  if (t.includes(';')) return 'semicolon';
  if (t.includes(',')) return 'comma';
  return 'space';
}

export function splitList(text: string, sep: Separator, custom = '', opts: { trim?: boolean; dropEmpty?: boolean } = {}): string[] {
  const { trim = true, dropEmpty = true } = opts;
  const normalized = text.replace(/\r\n?/g, '\n');
  const resolved = sep === 'auto' ? detectSeparator(normalized) : sep;
  let parts: string[];
  if (resolved === 'custom') parts = custom ? normalized.split(custom) : [normalized];
  else if (resolved === 'space') parts = normalized.split(/\s+/);
  else parts = normalized.split(SEP_CHAR[resolved]);
  if (trim) parts = parts.map((p) => p.trim());
  return dropEmpty ? parts.filter((p) => p !== '') : parts;
}

export type OutputSeparator = 'newline' | 'comma-space' | 'comma' | 'semicolon' | 'space' | 'tab' | 'custom';

export const OUTPUT_SEPARATORS: ReadonlyArray<{ id: OutputSeparator; label: string }> = [
  { id: 'newline', label: 'Uma por linha' },
  { id: 'comma-space', label: 'Vírgula e espaço' },
  { id: 'comma', label: 'Vírgula' },
  { id: 'semicolon', label: 'Ponto e vírgula' },
  { id: 'space', label: 'Espaço' },
  { id: 'tab', label: 'Tab' },
  { id: 'custom', label: 'Outro' },
];

export function joinList(items: readonly string[], sep: OutputSeparator, custom = ''): string {
  const map: Record<OutputSeparator, string> = { newline: '\n', 'comma-space': ', ', comma: ',', semicolon: ';', space: ' ', tab: '\t', custom };
  return items.join(map[sep]);
}

const keyOf = (item: string, caseInsensitive: boolean) =>
  caseInsensitive ? item.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR') : item;

export type SortMode = 'az' | 'za' | 'num-asc' | 'num-desc' | 'length' | 'shuffle' | 'reverse';

export function sortList(items: readonly string[], mode: SortMode, caseInsensitive = true, rng: () => number = Math.random): string[] {
  const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: caseInsensitive ? 'base' : 'variant' });
  const list = [...items];
  switch (mode) {
    case 'az':
      return list.sort(collator.compare);
    case 'za':
      return list.sort((a, b) => collator.compare(b, a));
    case 'num-asc':
    case 'num-desc': {
      const dir = mode === 'num-asc' ? 1 : -1;
      return list.sort((a, b) => {
        const na = parseNumber(a);
        const nb = parseNumber(b);
        if (na === null && nb === null) return collator.compare(a, b);
        if (na === null) return 1;
        if (nb === null) return -1;
        return (na - nb) * dir;
      });
    }
    case 'length':
      return list.sort((a, b) => a.length - b.length || collator.compare(a, b));
    case 'reverse':
      return list.reverse();
    case 'shuffle':
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
      return list;
  }
}

/** Ocorrências de cada item, na ordem em que aparecem pela primeira vez. */
export function countItems(items: readonly string[], caseInsensitive = true): Array<{ item: string; count: number }> {
  const map = new Map<string, { item: string; count: number }>();
  for (const item of items) {
    const k = keyOf(item, caseInsensitive);
    const entry = map.get(k);
    if (entry) entry.count++;
    else map.set(k, { item, count: 1 });
  }
  return [...map.values()];
}

export type FilterMode = 'unique' | 'duplicates' | 'singles';

/** unique = sem repetições; duplicates = só quem repete (uma vez cada); singles = quem aparece uma vez só. */
export function filterList(items: readonly string[], mode: FilterMode, caseInsensitive = true): string[] {
  const counts = countItems(items, caseInsensitive);
  if (mode === 'unique') return counts.map((c) => c.item);
  return counts.filter((c) => (mode === 'duplicates' ? c.count > 1 : c.count === 1)).map((c) => c.item);
}

export function compareLists(a: readonly string[], b: readonly string[], caseInsensitive = true) {
  const keysA = new Set(a.map((x) => keyOf(x, caseInsensitive)));
  const keysB = new Set(b.map((x) => keyOf(x, caseInsensitive)));
  const uniq = (list: readonly string[]) => filterList(list, 'unique', caseInsensitive);
  return {
    both: uniq(a.filter((x) => keysB.has(keyOf(x, caseInsensitive)))),
    onlyA: uniq(a.filter((x) => !keysB.has(keyOf(x, caseInsensitive)))),
    onlyB: uniq(b.filter((x) => !keysA.has(keyOf(x, caseInsensitive)))),
    union: uniq([...a, ...b]),
  };
}

/**
 * Lê números escritos à brasileira ou à americana: "1.234,56", "1,234.56",
 * "R$ 10,50", "-3", "12%". Retorna null se não houver número.
 */
export function parseNumber(raw: string): number | null {
  let s = raw.trim().replace(/[R$€£¥%\s]/g, '').replace(/^\((.*)\)$/, '-$1').replace(/[−–]/g, '-');
  if (!/\d/.test(s) || !/^[-+]?[\d.,]+$/.test(s)) return null;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > -1 && lastDot > -1) {
    // O separador que aparece por último é o decimal.
    s = lastComma > lastDot ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (lastComma > -1) {
    // Só vírgula: uma vírgula é decimal ("1,5"); várias são milhar ("1,234,567").
    s = (s.match(/,/g) ?? []).length > 1 ? s.replace(/,/g, '') : s.replace(',', '.');
  } else if ((s.match(/\./g) ?? []).length > 1 || /^[-+]?[1-9]\d{0,2}\.\d{3}$/.test(s)) {
    // Vários pontos, ou "1.234" (padrão brasileiro): ponto de milhar.
    s = s.replace(/\./g, '');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export interface NumberStats {
  count: number;
  ignored: number;
  sum: number;
  mean: number;
  median: number;
  min: number;
  max: number;
}

export function numberStats(items: readonly string[]): NumberStats | null {
  const nums: number[] = [];
  let ignored = 0;
  for (const item of items) {
    const n = parseNumber(item);
    if (n === null) ignored++;
    else nums.push(n);
  }
  if (!nums.length) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  // Arredonda o ruído de ponto flutuante (0,1 + 0,2 = 0,30000000000000004).
  const sum = Math.round(nums.reduce((a, b) => a + b, 0) * 1e9) / 1e9;
  return {
    count: nums.length,
    ignored,
    sum,
    mean: sum / nums.length,
    median: sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2,
    min: sorted[0],
    max: sorted[sorted.length - 1],
  };
}
