import { useMemo, useState } from 'react';
import { CheckboxField, ChipGroup, CodeBlock, ColorField, CopyButton, DataTable, DownloadButton, ErrorNote, Panel, SelectField, TextField, TextFileButton, downloadTextFile } from '../../components/ui';
import { detectCsvDelimiter, parseCsv } from '../../utils/data';
import { analyzeColumns, cleanCsv, protectCsvFormulas, serializeCsv } from '../../utils/data-studio';
import {
  CSV_FORMATS,
  DEFAULT_SQL_INSERT,
  FILTER_OPS,
  buildChartSvg,
  chartSeries,
  csvToSqlInserts,
  filterRows,
  formatTable,
  mergeColumns,
  splitColumn,
  validateCsv,
  type Aggregate,
  type ChartKind,
  type CsvFormat,
  type FilterOp,
  type SqlInsertOptions,
  type Table,
} from '../../utils/data-extra';
import { locale, pick } from '../../i18n';

function svgDataUri(svg: string): string {
  const bytes = new TextEncoder().encode(svg);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return `data:image/svg+xml;base64,${btoa(bin)}`;
}

type View = 'preview' | 'analysis' | 'clean' | 'transform' | 'validate' | 'format' | 'sql' | 'chart';
type TransformOp = 'split' | 'merge' | 'filter';
type Delim = 'auto' | ',' | ';' | '\t' | '|';

const SAMPLE = `nome,idade,cidade,email
Ana Silva,28,São Paulo,ana@exemplo.com.br
Bruno Costa,35,Curitiba,bruno@exemplo.com.br
  Ana Silva ,28,São Paulo,ana@exemplo.com.br
Carla Lima,,Recife,carla@exemplo.com.br
,,,
Diego Rocha,42,Porto Alegre,diego@exemplo.com.br`;

const SAMPLE_EN = `name,age,city,email
Ana Silva,28,New York,ana@example.com
Bruno Costa,35,Chicago,bruno@example.com
  Ana Silva ,28,New York,ana@example.com
Carla Lima,,Boston,carla@example.com
,,,
Diego Rocha,42,Seattle,diego@example.com`;

const DELIMS: ReadonlyArray<{ id: Delim; label: string }> = [
  { id: 'auto', label: 'Detectar' },
  { id: ',', label: 'Vírgula (,)' },
  { id: ';', label: 'Ponto e vírgula (;)' },
  { id: '\t', label: 'Tabulação' },
  { id: '|', label: 'Barra vertical (|)' },
];

export default function CsvStudio() {
  const [text, setText] = useState(() => pick(SAMPLE, SAMPLE_EN));
  const [fileName, setFileName] = useState(() => pick('dados.csv', 'data.csv'));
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
  const [op, setOp] = useState<TransformOp>('split');
  const [opCol, setOpCol] = useState('0');
  const [splitSep, setSplitSep] = useState(' ');
  const [maxParts, setMaxParts] = useState('0');
  const [mergeCols, setMergeCols] = useState<number[]>([]);
  const [mergeSep, setMergeSep] = useState(' ');
  const [mergeName, setMergeName] = useState('');
  const [keepOriginals, setKeepOriginals] = useState(false);
  const [filterOp, setFilterOp] = useState<FilterOp>('contains');
  const [filterValue, setFilterValue] = useState('');
  const [fmt, setFmt] = useState<CsvFormat>('markdown');
  const [sql, setSql] = useState<SqlInsertOptions>(DEFAULT_SQL_INSERT);
  const [emptyNull, setEmptyNull] = useState(true);
  const [chartKind, setChartKind] = useState<ChartKind>('bar');
  const [labelCol, setLabelCol] = useState('0');
  const [valueCol, setValueCol] = useState('1');
  const [agg, setAgg] = useState<Aggregate>('sum');
  const [chartTitle, setChartTitle] = useState('');
  const [chartColor, setChartColor] = useState('#191A23');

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
  const table: Table = useMemo(() => ({ headers: parsed.headers, rows: parsed.rows }), [parsed]);
  const colOptions = useMemo(() => parsed.headers.map((h, i) => ({ id: String(i), label: h })), [parsed.headers]);

  const transformed = useMemo(() => {
    if (view !== 'transform') return { table, error: null as string | null };
    if (op === 'split') return { table: splitColumn(table, Number(opCol), splitSep.replace(/\\t/g, '\t'), Number(maxParts) || 0), error: null };
    if (op === 'merge') return { table: mergeColumns(table, mergeCols, mergeSep, mergeName, keepOriginals), error: null };
    return filterRows(table, Number(opCol), filterOp, filterValue);
  }, [view, table, op, opCol, splitSep, maxParts, mergeCols, mergeSep, mergeName, keepOriginals, filterOp, filterValue]);
  const transformedCsv = useMemo(() => {
    const rows = [transformed.table.headers, ...transformed.table.rows];
    return serializeCsv(protect ? protectCsvFormulas(rows) : rows, outDelim);
  }, [transformed, protect, outDelim]);

  const validation = useMemo(() => (view === 'validate' ? validateCsv(text, parsed.delimiter) : null), [view, text, parsed.delimiter]);
  const formatted = useMemo(() => (view === 'format' ? formatTable(table, fmt, outDelim) : ''), [view, table, fmt, outDelim]);
  const sqlOut = useMemo(() => (view === 'sql' ? csvToSqlInserts(table.headers, table.rows, sql, emptyNull) : ''), [view, table, sql, emptyNull]);
  const chart = useMemo(() => {
    if (view !== 'chart') return null;
    const points = chartSeries(table, Number(labelCol), Number(valueCol), agg);
    const svg = buildChartSvg(points, chartKind, chartTitle, chartColor);
    return { points, svg };
  }, [view, table, labelCol, valueCol, agg, chartKind, chartTitle, chartColor]);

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
          { id: 'transform', label: 'Dividir, juntar e filtrar' },
          { id: 'validate', label: 'Validar' },
          { id: 'format', label: 'Formatar / Markdown' },
          { id: 'sql', label: 'CSV → SQL' },
          { id: 'chart', label: 'Gráfico' },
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
                    <td className="px-2 py-1">{s.mean !== undefined ? `${s.min} / ${s.max} / ${s.mean.toLocaleString(locale(), { maximumFractionDigits: 2 })}` : '—'}</td>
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
              <span className="nb-label mb-1 block">Colunas a manter</span>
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
      {view === 'transform' && (
        <>
          <Panel title="Operação">
            <ChipGroup
              value={op}
              onChange={setOp}
              options={[
                { id: 'split', label: 'Dividir coluna' },
                { id: 'merge', label: 'Juntar colunas' },
                { id: 'filter', label: 'Filtrar linhas' },
              ]}
            />
            <div className="mt-3 grid gap-3 sm:grid-cols-3 sm:items-end">
              {op !== 'merge' && <SelectField label="Coluna" value={opCol} onChange={setOpCol} options={colOptions} />}
              {op === 'split' && (
                <>
                  <TextField label="Separador (use \t para tabulação)" value={splitSep} onChange={setSplitSep} />
                  <SelectField
                    label="Máximo de partes"
                    value={maxParts}
                    onChange={setMaxParts}
                    options={[{ id: '0', label: 'Sem limite' }, ...[2, 3, 4, 5].map((n) => ({ id: String(n), label: String(n) }))]}
                  />
                </>
              )}
              {op === 'merge' && (
                <>
                  <TextField label="Separador" value={mergeSep} onChange={setMergeSep} />
                  <TextField label="Nome da nova coluna" value={mergeName} onChange={setMergeName} placeholder="ex.: nome_completo" />
                  <CheckboxField label="Manter colunas originais" checked={keepOriginals} onChange={setKeepOriginals} />
                </>
              )}
              {op === 'filter' && (
                <>
                  <SelectField label="Condição" value={filterOp} onChange={setFilterOp} options={FILTER_OPS} />
                  {filterOp !== 'empty' && filterOp !== 'notEmpty' && <TextField label="Valor" value={filterValue} onChange={setFilterValue} />}
                </>
              )}
            </div>
            {op === 'merge' && (
              <div className="mt-3">
                <span className="nb-label mb-1 block">Colunas a juntar (na ordem do arquivo)</span>
                <div className="flex flex-wrap gap-3">
                  {parsed.headers.map((h, i) => (
                    <CheckboxField key={i} label={h} checked={mergeCols.includes(i)} onChange={(on) => setMergeCols((prev) => (on ? [...prev, i] : prev.filter((x) => x !== i)))} />
                  ))}
                </div>
              </div>
            )}
          </Panel>
          <ErrorNote message={transformed.error} />
          <Panel title={`Resultado · ${transformed.table.rows.length} linha(s)`}>
            <DataTable headers={transformed.table.headers} rows={transformed.table.rows} />
            <div className="mt-3 flex flex-wrap gap-2">
              <DownloadButton onClick={() => downloadTextFile('\uFEFF' + transformedCsv, fileName.replace(/\.\w+$/, '') + '-transformado.csv', 'text/csv')}>Baixar CSV</DownloadButton>
              <CopyButton text={transformedCsv} label="Copiar CSV" />
            </div>
          </Panel>
        </>
      )}

      {view === 'validate' && validation && (
        <Panel title={validation.valid ? 'CSV válido' : 'CSV com erros'}>
          <p className={`text-sm font-medium ${validation.valid ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}`}>
            {validation.valid ? '✓ Estrutura válida.' : '✗ Há erros de estrutura.'} {validation.rows} linha(s) de dados · {validation.columns} coluna(s) · {validation.issues.length} aviso(s)/erro(s).
          </p>
          {validation.issues.length > 0 && (
            <ul className="mt-3 max-h-80 space-y-1 overflow-auto text-sm">
              {validation.issues.slice(0, 300).map((i, k) => (
                <li key={k} className={i.severity === 'erro' ? 'text-red-700 dark:text-red-400' : 'text-amber-700 dark:text-amber-400'}>
                  <span className="font-mono">Linha {i.line}</span> · {i.severity}: {i.message}
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {view === 'format' && (
        <>
          <Panel title="Formato de saída">
            <div className="grid gap-3 sm:grid-cols-2">
              <SelectField label="Formato" value={fmt} onChange={setFmt} options={CSV_FORMATS} />
              {(fmt === 'minimal' || fmt === 'quoteAll') && (
                <SelectField label="Delimitador de saída" value={outDelim} onChange={setOutDelim} options={DELIMS.filter((d): d is { id: Exclude<Delim, 'auto'>; label: string } => d.id !== 'auto')} />
              )}
            </div>
          </Panel>
          <CodeBlock code={formatted} label={CSV_FORMATS.find((f) => f.id === fmt)?.label} />
          <DownloadButton onClick={() => downloadTextFile(formatted, fileName.replace(/\.\w+$/, '') + (fmt === 'markdown' ? '.md' : fmt === 'aligned' ? '.txt' : '.csv'), fmt === 'markdown' ? 'text/markdown' : 'text/plain')}>
            Baixar
          </DownloadButton>
        </>
      )}

      {view === 'sql' && (
        <>
          <Panel title="Opções">
            <div className="grid gap-3 sm:grid-cols-4 sm:items-end">
              <TextField label="Tabela" value={sql.table} onChange={(v) => setSql({ ...sql, table: v })} />
              <CheckboxField label="Um único INSERT com várias linhas" checked={sql.multiRow} onChange={(v) => setSql({ ...sql, multiRow: v })} />
              <CheckboxField label="Incluir CREATE TABLE" checked={sql.createTable} onChange={(v) => setSql({ ...sql, createTable: v })} />
              <CheckboxField label="Células vazias viram NULL" checked={emptyNull} onChange={setEmptyNull} />
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Colunas só com números saem sem aspas (aceita 1.234,56). Valores com zero à esquerda, como CEP, continuam texto.</p>
          </Panel>
          {sqlOut && (
            <>
              <CodeBlock code={sqlOut} label="SQL" />
              <DownloadButton onClick={() => downloadTextFile(sqlOut, (sql.table || 'tabela') + '.sql', 'application/sql')}>Baixar .sql</DownloadButton>
            </>
          )}
        </>
      )}

      {view === 'chart' && chart && (
        <>
          <Panel title="Gráfico">
            <div className="grid gap-3 sm:grid-cols-3">
              <SelectField
                label="Tipo"
                value={chartKind}
                onChange={setChartKind}
                options={[
                  { id: 'bar', label: 'Barras' },
                  { id: 'line', label: 'Linha' },
                ]}
              />
              <SelectField label="Rótulos (eixo X)" value={labelCol} onChange={setLabelCol} options={colOptions} />
              <SelectField label="Valores (eixo Y)" value={valueCol} onChange={setValueCol} options={colOptions} />
              <SelectField
                label="Agrupar rótulos iguais"
                value={agg}
                onChange={setAgg}
                options={[
                  { id: 'sum', label: 'Somar' },
                  { id: 'avg', label: 'Média' },
                  { id: 'count', label: 'Contar linhas' },
                  { id: 'none', label: 'Não agrupar' },
                ]}
              />
              <TextField label="Título" value={chartTitle} onChange={setChartTitle} />
              <ColorField label="Cor" value={chartColor} onChange={setChartColor} />
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Mostra até 30 grupos. Valores que não são números são ignorados.</p>
          </Panel>
          {chart.points.length === 0 ? (
            <ErrorNote message="A coluna de valores não tem números." />
          ) : (
            <Panel title={`${chart.points.length} ponto(s)`}>
              <img src={svgDataUri(chart.svg)} alt="Gráfico gerado a partir do CSV" className="w-full rounded-lg border border-slate-200 dark:border-slate-700" />
              <div className="mt-3">
                <DownloadButton onClick={() => downloadTextFile(chart.svg, 'grafico.svg', 'image/svg+xml')}>Baixar SVG</DownloadButton>
              </div>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
