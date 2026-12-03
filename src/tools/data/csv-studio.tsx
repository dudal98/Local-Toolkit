import { useMemo, useState } from 'react';
import { CheckboxField, ChipGroup, CopyButton, DataTable, DownloadButton, ErrorNote, Panel, SelectField, TextFileButton, downloadTextFile } from '../../components/ui';
import { detectCsvDelimiter, parseCsv } from '../../utils/data';
import { analyzeColumns, cleanCsv, protectCsvFormulas, serializeCsv } from '../../utils/data-studio';

type View = 'preview' | 'analysis' | 'clean';
type Delim = 'auto' | ',' | ';' | '\t' | '|';

const SAMPLE = `nome,idade,cidade,email
Ana Silva,28,São Paulo,ana@exemplo.com.br
Bruno Costa,35,Curitiba,bruno@exemplo.com.br
  Ana Silva ,28,São Paulo,ana@exemplo.com.br
Carla Lima,,Recife,carla@exemplo.com.br
,,,
Diego Rocha,42,Porto Alegre,diego@exemplo.com.br`;

const DELIMS: ReadonlyArray<{ id: Delim; label: string }> = [
  { id: 'auto', label: 'Detectar' },
  { id: ',', label: 'Vírgula (,)' },
  { id: ';', label: 'Ponto e vírgula (;)' },
  { id: '\t', label: 'Tabulação' },
  { id: '|', label: 'Barra vertical (|)' },
];

export default function CsvStudio() {
  const [text, setText] = useState(SAMPLE);
  const [fileName, setFileName] = useState('dados.csv');
  const [delim, setDelim] = useState<Delim>('auto');
  const [hasHeader, setHasHeader] = useState(true);
  const [view, setView] = useState<View>('preview');
  const [trimCells, setTrimCells] = useState(true);
  const [removeEmptyRows, setRemoveEmptyRows] = useState(true);
  const [dedupe, setDedupe] = useState(true);
  const [sortColumn, setSortColumn] = useState('-1');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [hidden, setHidden] = useState<number[]>([]);
  const [outDelim, setOutDelim] = useState<Exclude<Delim, 'auto'>>(',');
  const [protect, setProtect] = useState(true);

  const parsed = useMemo(() => {
    try {
      const d = delim === 'auto' ? detectCsvDelimiter(text) : delim;
      const rows = parseCsv(text, { delimiter: d });
      if (rows.length === 0) return { error: null, delimiter: d, headers: [] as string[], rows: [] as string[][] };
      const width = Math.max(...rows.map((r) => r.length));
      const headers = hasHeader ? Array.from({ length: width }, (_, i) => rows[0][i]?.trim() || `coluna_${i + 1}`) : Array.from({ length: width }, (_, i) => `coluna_${i + 1}`);
      return { error: null, delimiter: d, headers, rows: hasHeader ? rows.slice(1) : rows };
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'CSV inválido.', delimiter: ',', headers: [] as string[], rows: [] as string[][] };
    }
  }, [text, delim, hasHeader]);

  const stats = useMemo(() => (view === 'analysis' ? analyzeColumns(parsed.headers, parsed.rows) : []), [view, parsed]);

  const cleaned = useMemo(() => {
    const keep = parsed.headers.map((_, i) => i).filter((i) => !hidden.includes(i));
    return cleanCsv(parsed.headers, parsed.rows, {
      trimCells,
      removeEmptyRows,
      dedupe,
      sortColumn: Number(sortColumn),
      sortDirection,
      keepColumns: keep.length === parsed.headers.length ? undefined : keep,
    });
  }, [parsed, trimCells, removeEmptyRows, dedupe, sortColumn, sortDirection, hidden]);

  const output = useMemo(() => {
    const rows = [cleaned.headers, ...cleaned.rows];
    return serializeCsv(protect ? protectCsvFormulas(rows) : rows, outDelim);
  }, [cleaned, outDelim, protect]);
  const delimLabel = parsed.delimiter === '\t' ? 'tabulação' : `"${parsed.delimiter}"`;

  return (
    <div className="space-y-4">
      <Panel title="Entrada">
        <div className="mb-2 flex flex-wrap items-center gap-2">
          <TextFileButton
            accept=".csv,.tsv,.txt,text/csv"
            onText={(t, name) => {
              setText(t);
              setFileName(name);
              setHidden([]);
            }}
          />
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {parsed.rows.length} linha(s) · {parsed.headers.length} coluna(s) · delimitador {delimLabel}
          </span>
        </div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={8}
          spellCheck={false}
          aria-label="CSV de entrada"
          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />
        <div className="mt-3 grid gap-3 sm:grid-cols-[200px_auto] sm:items-end">
          <SelectField label="Delimitador" value={delim} onChange={setDelim} options={DELIMS} />
          <CheckboxField label="Primeira linha é cabeçalho" checked={hasHeader} onChange={setHasHeader} />
        </div>
      </Panel>
      <ErrorNote message={parsed.error} />

      <ChipGroup
        value={view}
        onChange={setView}
        options={[
          { id: 'preview', label: 'Visualizar' },
          { id: 'analysis', label: 'Analisar colunas' },
          { id: 'clean', label: 'Limpar e exportar' },
        ]}
      />

      {view === 'preview' && (
        <Panel title="Tabela">
          <DataTable headers={parsed.headers} rows={parsed.rows} />
        </Panel>
      )}

      {view === 'analysis' && (
        <Panel title="Colunas">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-slate-500 dark:text-slate-400">
                  <th className="px-2 py-1">Coluna</th>
                  <th className="px-2 py-1">Tipo</th>
                  <th className="px-2 py-1">Preenchidas</th>
                  <th className="px-2 py-1">Vazias</th>
                  <th className="px-2 py-1">Únicos</th>
                  <th className="px-2 py-1">Mín / Máx / Média</th>
                  <th className="px-2 py-1">Mais frequentes</th>
                </tr>
              </thead>
              <tbody>
                {stats.map((s) => (
                  <tr key={s.name} className="border-t border-slate-100 text-slate-700 dark:border-slate-800 dark:text-slate-300">
                    <td className="px-2 py-1 font-medium">{s.name}</td>
                    <td className="px-2 py-1">{s.type}</td>
                    <td className="px-2 py-1">{s.filled}</td>
                    <td className={`px-2 py-1 ${s.empty ? 'text-amber-600' : ''}`}>{s.empty}</td>
                    <td className="px-2 py-1">{s.unique}</td>
                    <td className="px-2 py-1">{s.mean !== undefined ? `${s.min} / ${s.max} / ${s.mean.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}` : '—'}</td>
                    <td className="px-2 py-1">{s.topValues.slice(0, 3).map((t) => `${t.value} (${t.count})`).join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {view === 'clean' && (
        <>
          <Panel title="Limpeza">
            <div className="grid gap-2 sm:grid-cols-3">
              <CheckboxField label="Remover espaços nas células" checked={trimCells} onChange={setTrimCells} />
              <CheckboxField label="Remover linhas vazias" checked={removeEmptyRows} onChange={setRemoveEmptyRows} />
              <CheckboxField label="Remover linhas duplicadas" checked={dedupe} onChange={setDedupe} />
              <CheckboxField label="Proteger contra fórmulas maliciosas (=, +, -, @)" checked={protect} onChange={setProtect} />
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <SelectField
                label="Ordenar por"
                value={sortColumn}
                onChange={setSortColumn}
                options={[{ id: '-1', label: 'Sem ordenação' }, ...parsed.headers.map((h, i) => ({ id: String(i), label: h }))]}
              />
              <SelectField
                label="Direção"
                value={sortDirection}
                onChange={setSortDirection}
                options={[
                  { id: 'asc', label: 'Crescente' },
                  { id: 'desc', label: 'Decrescente' },
                ]}
              />
              <SelectField label="Delimitador de saída" value={outDelim} onChange={setOutDelim} options={DELIMS.filter((d): d is { id: Exclude<Delim, 'auto'>; label: string } => d.id !== 'auto')} />
            </div>
            <div className="mt-3">
              <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Colunas a manter</span>
              <div className="flex flex-wrap gap-3">
                {parsed.headers.map((h, i) => (
                  <CheckboxField key={i} label={h} checked={!hidden.includes(i)} onChange={(on) => setHidden((prev) => (on ? prev.filter((x) => x !== i) : [...prev, i]))} />
                ))}
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              {cleaned.removedEmpty} linha(s) vazia(s) e {cleaned.removedDuplicates} duplicada(s) removida(s) · {cleaned.rows.length} linha(s) no resultado.
            </p>
          </Panel>
          <Panel title="Resultado">
            <DataTable headers={cleaned.headers} rows={cleaned.rows} />
            <div className="mt-3 flex flex-wrap gap-2">
              <DownloadButton onClick={() => downloadTextFile('\uFEFF' + output, fileName.replace(/\.\w+$/, '') + '-limpo.csv', 'text/csv')}>Baixar CSV</DownloadButton>
              <CopyButton text={output} label="Copiar CSV" />
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
