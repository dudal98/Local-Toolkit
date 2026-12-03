/**
 * Operações avançadas de CSV em TypeScript puro: parser RFC 4180, Mala Direta,
 * Comparação (Diff), Cruzamento (PROCV/Join), Mesclagem, Divisão e Agrupamento (Pivot).
 */

export interface CsvTable {
  headers: string[];
  rows: string[][];
}

export function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/)[0] ?? '';
  const counts = [
    { d: ';', n: (firstLine.match(/;/g) ?? []).length },
    { d: ',', n: (firstLine.match(/,/g) ?? []).length },
    { d: '\t', n: (firstLine.match(/\t/g) ?? []).length },
  ].sort((a, b) => b.n - a.n);
  return counts[0].n > 0 ? counts[0].d : ',';
}

export function parseCsvTable(raw: string, delimiter?: string): CsvTable {
  const clean = raw.replace(/^\ufeff/, '').trim();
  if (!clean) return { headers: [], rows: [] };
  const sep = delimiter ?? detectDelimiter(clean);

  const records: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === sep) {
      row.push(cur);
      cur = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(cur);
      records.push(row);
      row = [];
      cur = '';
    } else {
      cur += ch;
    }
  }
  row.push(cur);
  records.push(row);

  const headers = (records[0] ?? []).map((h, i) => h.trim() || `col_${i + 1}`);
  const rows = records.slice(1).map((r) => headers.map((_, i) => r[i] ?? ''));
  return { headers, rows };
}

export function serializeCsvTable(table: CsvTable, sep = ','): string {
  const esc = (v: string) => (/[",;\n\r\t]/.test(v) || v.includes(sep) ? `"${v.replace(/"/g, '""')}"` : v);
  return [table.headers.map(esc).join(sep), ...table.rows.map((r) => r.map((c) => esc(c ?? '')).join(sep))].join('\r\n');
}

// ============================================================================
// Mala Direta
// ============================================================================

export function renderTemplate(tpl: string, headers: readonly string[], row: readonly string[]): string {
  return tpl.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_m, key) => {
    const idx = headers.findIndex((h) => h.toLowerCase() === String(key).trim().toLowerCase());
    return idx >= 0 ? (row[idx] ?? '') : '';
  });
}

// ============================================================================
// Diff e Cruzamento (PROCV / Join)
// ============================================================================

export interface CsvDiffResult {
  added: string[][];
  removed: string[][];
  changed: Array<{ key: string; diffs: Array<{ col: string; before: string; after: string }> }>;
  unchangedCount: number;
}

export function diffCsvTables(a: CsvTable, b: CsvTable, keyCol: string): CsvDiffResult {
  const ka = a.headers.indexOf(keyCol);
  const kb = b.headers.indexOf(keyCol);
  if (ka < 0 || kb < 0) throw new Error(`Coluna-chave "${keyCol}" precisa existir nos dois CSVs.`);

  const mapA = new Map<string, string[]>();
  for (const r of a.rows) mapA.set(r[ka] ?? '', r);

  const mapB = new Map<string, string[]>();
  for (const r of b.rows) mapB.set(r[kb] ?? '', r);

  const added: string[][] = [];
  const removed: string[][] = [];
  const changed: CsvDiffResult['changed'] = [];
  let unchangedCount = 0;

  const commonCols = a.headers.filter((h) => b.headers.includes(h));

  for (const [key, rowA] of mapA.entries()) {
    const rowB = mapB.get(key);
    if (!rowB) {
      removed.push(rowA);
      continue;
    }
    const diffs: Array<{ col: string; before: string; after: string }> = [];
    for (const col of commonCols) {
      const va = rowA[a.headers.indexOf(col)] ?? '';
      const vb = rowB[b.headers.indexOf(col)] ?? '';
      if (va !== vb) diffs.push({ col, before: va, after: vb });
    }
    if (diffs.length > 0) changed.push({ key, diffs });
    else unchangedCount++;
  }

  for (const [key, rowB] of mapB.entries()) {
    if (!mapA.has(key)) added.push(rowB);
  }

  return { added, removed, changed, unchangedCount };
}

export function joinCsvTables(left: CsvTable, right: CsvTable, leftKey: string, rightKey: string, mode: 'left' | 'inner'): CsvTable {
  const lk = left.headers.indexOf(leftKey);
  const rk = right.headers.indexOf(rightKey);
  if (lk < 0 || rk < 0) throw new Error('Selecione colunas-chave válidas.');

  const rightCols = right.headers.map((h, i) => ({ h, i })).filter((c) => c.i !== rk);
  const outHeaders = [
    ...left.headers,
    ...rightCols.map((c) => (left.headers.includes(c.h) ? `${c.h}_2` : c.h)),
  ];

  const rightMap = new Map<string, string[]>();
  for (const r of right.rows) {
    const k = r[rk] ?? '';
    if (!rightMap.has(k)) rightMap.set(k, r);
  }

  const outRows: string[][] = [];
  for (const lr of left.rows) {
    const rr = rightMap.get(lr[lk] ?? '');
    if (!rr && mode === 'inner') continue;
    const extra = rightCols.map((c) => (rr ? (rr[c.i] ?? '') : ''));
    outRows.push([...lr, ...extra]);
  }

  return { headers: outHeaders, rows: outRows };
}

// ============================================================================
// Juntar e Dividir CSVs
// ============================================================================

export function mergeCsvTables(inputs: ReadonlyArray<{ name: string; table: CsvTable }>, includeSource = false): CsvTable {
  const allHeaders: string[] = [];
  const seen = new Set<string>();
  for (const { table } of inputs) {
    for (const h of table.headers) {
      if (!seen.has(h)) {
        seen.add(h);
        allHeaders.push(h);
      }
    }
  }
  const headers = includeSource ? ['_arquivo', ...allHeaders] : allHeaders;
  const rows: string[][] = [];

  for (const { name, table } of inputs) {
    for (const r of table.rows) {
      const mapped = allHeaders.map((h) => {
        const idx = table.headers.indexOf(h);
        return idx >= 0 ? (r[idx] ?? '') : '';
      });
      rows.push(includeSource ? [name, ...mapped] : mapped);
    }
  }
  return { headers, rows };
}

export function splitCsvByRows(table: CsvTable, chunkSize: number): Array<{ label: string; table: CsvTable }> {
  const size = Math.max(1, Math.round(chunkSize));
  const out: Array<{ label: string; table: CsvTable }> = [];
  for (let i = 0; i < table.rows.length; i += size) {
    out.push({ label: `parte-${String(out.length + 1).padStart(3, '0')}`, table: { headers: table.headers, rows: table.rows.slice(i, i + size) } });
  }
  return out;
}

export function splitCsvByColumn(table: CsvTable, column: string): Array<{ label: string; table: CsvTable }> {
  const colIdx = table.headers.indexOf(column);
  if (colIdx < 0) return [];
  const groups = new Map<string, string[][]>();
  for (const r of table.rows) {
    const val = (r[colIdx] ?? '').trim() || '(vazio)';
    let arr = groups.get(val);
    if (!arr) {
      arr = [];
      groups.set(val, arr);
    }
    arr.push(r);
  }
  return [...groups.entries()].map(([val, rows]) => ({
    label: val.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 40) || 'grupo',
    table: { headers: table.headers, rows },
  }));
}

// ============================================================================
// Agrupador / Tabela Dinâmica (Pivot)
// ============================================================================

export type AggregateOp = 'count' | 'sum' | 'avg' | 'min' | 'max';

export function pivotCsvTable(table: CsvTable, groupCol: string, valueCol: string, op: AggregateOp): CsvTable {
  const gIdx = table.headers.indexOf(groupCol);
  const vIdx = table.headers.indexOf(valueCol);
  if (gIdx < 0) throw new Error('Coluna de agrupamento inválida.');

  const groups = new Map<string, { count: number; nums: number[] }>();
  for (const r of table.rows) {
    const key = (r[gIdx] ?? '').trim() || '(vazio)';
    let entry = groups.get(key);
    if (!entry) {
      entry = { count: 0, nums: [] };
      groups.set(key, entry);
    }
    entry.count++;
    if (vIdx >= 0) {
      const n = Number((r[vIdx] ?? '').replace(',', '.'));
      if (Number.isFinite(n)) entry.nums.push(n);
    }
  }

  const opLabel: Record<AggregateOp, string> = {
    count: 'Contagem',
    sum: `Soma (${valueCol})`,
    avg: `Média (${valueCol})`,
    min: `Mínimo (${valueCol})`,
    max: `Máximo (${valueCol})`,
  };

  const rows: string[][] = [];
  for (const [key, g] of groups.entries()) {
    let val = '';
    if (op === 'count') val = String(g.count);
    else if (g.nums.length === 0) val = '0';
    else if (op === 'sum') val = String(Math.round(g.nums.reduce((a, b) => a + b, 0) * 100) / 100);
    else if (op === 'avg') val = String(Math.round((g.nums.reduce((a, b) => a + b, 0) / g.nums.length) * 100) / 100);
    else if (op === 'min') val = String(Math.min(...g.nums));
    else if (op === 'max') val = String(Math.max(...g.nums));
    rows.push([key, String(g.count), val]);
  }

  return {
    headers: [groupCol, 'Registros', opLabel[op]],
    rows: op === 'count' ? rows.map(([k, c]) => [k, c]) : rows,
  };
}
