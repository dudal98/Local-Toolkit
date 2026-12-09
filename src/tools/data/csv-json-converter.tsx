import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  Code2,
  Copy,
  Download,
  Sparkles,
  Table2,
  Trash2,
} from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { downloadBlob, formatBytes, stripExtension } from '../../utils/file';
import {
  csvToJson,
  detectCsvDelimiter,
  jsonToCsv,
  parseCsv,
  type CsvDelimiter,
} from '../../utils/data';
import { pick } from '../../i18n';

type Direction = 'csv-to-json' | 'json-to-csv';
type DelimiterChoice = 'auto' | CsvDelimiter;
type ViewMode = 'code' | 'table';

const MAX_PREVIEW_ROWS = 200;

const SAMPLE_CSV = `nome,cargo,cidade,observacao
"Silva, Ana",Engenheira,São Paulo,"Usa ""Local Toolkit"""
Bruno Costa,Designer,Curitiba,"Linha 1
Linha 2"
Carla Dias,Analista,Recife,Ativa`;

const SAMPLE_JSON = JSON.stringify(
  [
    { nome: 'Ana Silva', cargo: 'Engenheira', cidade: 'São Paulo', ativo: true },
    { nome: 'Bruno Costa', cargo: 'Designer', cidade: 'Curitiba', ativo: false },
    { nome: 'Carla Dias', cargo: 'Analista', cidade: 'Recife', ativo: true },
  ],
  null,
  2,
);

const SAMPLE_CSV_EN = `name,role,city,notes
"Silva, Ana",Engineer,New York,"Uses ""Local Toolkit"""
Bruno Costa,Designer,Chicago,"Line 1
Line 2"
Carla Dias,Analyst,Boston,Active`;

const SAMPLE_JSON_EN = JSON.stringify(
  [
    { name: 'Ana Silva', role: 'Engineer', city: 'New York', active: true },
    { name: 'Bruno Costa', role: 'Designer', city: 'Chicago', active: false },
    { name: 'Carla Dias', role: 'Analyst', city: 'Boston', active: true },
  ],
  null,
  2,
);

interface ConversionResult {
  idle: boolean;
  ok: boolean;
  output: string;
  headers: string[];
  tableRows: string[][];
  error?: string;
  detectedDelimiter?: CsvDelimiter;
}

function formatDelimiterLabel(delim: CsvDelimiter): string {
  if (delim === ',') return 'Vírgula (,)';
  if (delim === ';') return 'Ponto e vírgula (;)';
  return 'Tabulação (TAB)';
}

export default function CsvJsonConverter() {
  const [direction, setDirection] = useState<Direction>('csv-to-json');
  const [delimiter, setDelimiter] = useState<DelimiterChoice>('auto');
  const [hasHeader, setHasHeader] = useState<boolean>(true);
  const [indent, setIndent] = useState<2 | 4>(2);
  const [viewMode, setViewMode] = useState<ViewMode>('code');
  const [input, setInput] = useState<string>('');
  const [loadedFileName, setLoadedFileName] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const result = useMemo<ConversionResult>(() => {
    if (input.trim() === '') {
      return {
        idle: true,
        ok: false,
        output: '',
        headers: [],
        tableRows: [],
      };
    }

    try {
      if (direction === 'csv-to-json') {
        const resolvedDelim = delimiter === 'auto' ? detectCsvDelimiter(input) : delimiter;
        const converted = csvToJson(input, {
          delimiter: resolvedDelim,
          hasHeader,
          indent,
        });
        const tableRows = converted.records.map((rec) =>
          converted.headers.map((header) => (Object.hasOwn(rec, header) ? rec[header] : '')),
        );
        return {
          idle: false,
          ok: true,
          output: converted.json,
          headers: converted.headers,
          tableRows,
          detectedDelimiter: resolvedDelim,
        };
      }

      const resolvedDelim: CsvDelimiter = delimiter === 'auto' ? ',' : delimiter;
      const csvOutput = jsonToCsv(input, {
        delimiter: resolvedDelim,
        includeHeader: hasHeader,
      });
      const parsed = csvOutput ? parseCsv(csvOutput, { delimiter: resolvedDelim }) : [];
      const headers =
        parsed.length === 0
          ? []
          : hasHeader
            ? parsed[0]
            : Array.from({ length: parsed[0].length }, (_, idx) => `col_${idx + 1}`);
      const tableRows = parsed.length === 0 ? [] : hasHeader ? parsed.slice(1) : parsed;

      return {
        idle: false,
        ok: true,
        output: csvOutput,
        headers,
        tableRows,
        detectedDelimiter: resolvedDelim,
      };
    } catch (err: unknown) {
      return {
        idle: false,
        ok: false,
        output: '',
        headers: [],
        tableRows: [],
        error: err instanceof Error ? err.message : 'Erro ao converter dados.',
      };
    }
  }, [delimiter, direction, hasHeader, indent, input]);

  const inputBytes = useMemo(() => new TextEncoder().encode(input).byteLength, [input]);

  const handleFiles = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setFileError(null);
    try {
      const content = await file.text();
      setInput(content);
      setLoadedFileName(file.name);
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.json')) {
        setDirection('json-to-csv');
      } else if (lower.endsWith('.tsv')) {
        setDirection('csv-to-json');
        setDelimiter('\t');
      } else if (lower.endsWith('.csv')) {
        setDirection('csv-to-json');
        setDelimiter('auto');
      }
    } catch (err: unknown) {
      setFileError(err instanceof Error ? err.message : 'Não foi possível ler o arquivo selecionado.');
    }
  };

  const handleSwap = () => {
    if (!result.ok || !result.output) return;
    const nextDir: Direction = direction === 'csv-to-json' ? 'json-to-csv' : 'csv-to-json';
    setInput(result.output);
    setDirection(nextDir);
  };

  const handleCopy = async () => {
    if (!result.output) return;
    try {
      await navigator.clipboard.writeText(result.output);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setFileError('Não foi possível copiar para a área de transferência.');
    }
  };

  const handleDownload = () => {
    if (!result.output) return;
    const baseName = stripExtension(loadedFileName ?? 'dados');
    const ext = direction === 'csv-to-json' ? 'json' : 'csv';
    const mime =
      ext === 'json' ? 'application/json;charset=utf-8' : 'text/csv;charset=utf-8';
    downloadBlob(new Blob([result.output], { type: mime }), `${baseName}.${ext}`);
  };

  const handleLoadSample = () => {
    setFileError(null);
    setLoadedFileName(null);
    setInput(direction === 'csv-to-json' ? pick(SAMPLE_CSV, SAMPLE_CSV_EN) : pick(SAMPLE_JSON, SAMPLE_JSON_EN));
  };

  const handleClear = () => {
    setInput('');
    setLoadedFileName(null);
    setFileError(null);
  };

  const previewRows = result.tableRows.slice(0, MAX_PREVIEW_ROWS);

  return (
    <div className="space-y-4">
      {/* Barra de controles */}
      <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="Direção da conversão"
                className="inline-flex flex-wrap gap-2"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={direction === 'csv-to-json'}
                  onClick={() => setDirection('csv-to-json')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    direction === 'csv-to-json'
                      ? 'nb-btn nb-on bg-lime text-ink'
                      : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
                  }`}
                >
                  CSV → JSON
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={direction === 'json-to-csv'}
                  onClick={() => setDirection('json-to-csv')}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    direction === 'json-to-csv'
                      ? 'nb-btn nb-on bg-lime text-ink'
                      : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
                  }`}
                >
                  JSON → CSV
                </button>
              </div>

              <button
                type="button"
                onClick={handleSwap}
                disabled={!result.ok || !result.output}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                Inverter
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleLoadSample}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                Carregar exemplo
              </button>
              <button
                type="button"
                onClick={handleClear}
                disabled={input.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Limpar
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
            <div className="flex items-center gap-2">
              <label htmlFor="csv-delimiter" className="font-medium text-slate-600 dark:text-slate-300">
                Delimitador:
              </label>
              <select
                id="csv-delimiter"
                value={delimiter}
                onChange={(e) => setDelimiter(e.target.value as DelimiterChoice)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="auto">Automático</option>
                <option value=",">Vírgula (,)</option>
                <option value=";">Ponto e vírgula (;)</option>
                <option value={'\t'}>Tabulação (TAB)</option>
              </select>
              {direction === 'csv-to-json' && delimiter === 'auto' && result.detectedDelimiter && (
                <span className="text-slate-500 dark:text-slate-400">
                  Detectado: {formatDelimiterLabel(result.detectedDelimiter)}
                </span>
              )}
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={hasHeader}
                onChange={(e) => setHasHeader(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              {direction === 'csv-to-json' ? 'Primeira linha é cabeçalho' : 'Incluir linha de cabeçalho'}
            </label>

            {direction === 'csv-to-json' && (
              <div className="flex items-center gap-2">
                <label htmlFor="csv-json-indent" className="font-medium text-slate-600 dark:text-slate-300">
                  Indentação JSON:
                </label>
                <select
                  id="csv-json-indent"
                  value={indent}
                  onChange={(e) => setIndent(Number(e.target.value) === 4 ? 4 : 2)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value={2}>2 espaços</option>
                  <option value={4}>4 espaços</option>
                </select>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Upload */}
      <DropZone
        accept=".csv,.tsv,.json,.txt"
        multiple={false}
        label="Arraste um arquivo CSV, TSV ou JSON aqui ou clique para selecionar"
        onFiles={handleFiles}
      />

      {fileError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{fileError}</span>
        </div>
      )}

      {!result.idle && !result.ok && result.error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{result.error}</span>
        </div>
      )}

      {/* Entrada e Saída */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
          <div className="mb-2 flex items-center justify-between gap-2">
            <label
              htmlFor="csv-json-input"
              className="text-sm font-semibold text-slate-800 dark:text-slate-100"
            >
              Entrada ({direction === 'csv-to-json' ? 'CSV' : 'JSON'})
              {loadedFileName ? (
                <span className="ml-1.5 font-normal text-xs text-slate-500 dark:text-slate-400">
                  · {loadedFileName}
                </span>
              ) : null}
            </label>
            <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {formatBytes(inputBytes)}
            </span>
          </div>
          <textarea
            id="csv-json-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            spellCheck={false}
            rows={15}
            placeholder={
              direction === 'csv-to-json'
                ? 'Cole seu conteúdo CSV aqui (ex: nome,idade\nAna,30)...'
                : 'Cole um array JSON de objetos (ex: [{"nome": "Ana", "idade": 30}])...'
            }
            className="w-full flex-1 resize-y rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:text-sm"
          />
        </div>

        <div className="flex flex-col rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Saída ({direction === 'csv-to-json' ? 'JSON' : 'CSV'})
              </span>
              {result.ok && (
                <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {result.tableRows.length} linhas · {result.headers.length} colunas
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div
                role="group"
                aria-label="Modo de visualização"
                className="inline-flex flex-wrap gap-2"
              >
                <button
                  type="button"
                  aria-pressed={viewMode === 'code'}
                  onClick={() => setViewMode('code')}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                    viewMode === 'code'
                      ? 'nb-btn nb-on bg-lime text-ink'
                      : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  Código
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === 'table'}
                  onClick={() => setViewMode('table')}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                    viewMode === 'table'
                      ? 'nb-btn nb-on bg-lime text-ink'
                      : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" />
                  Tabela
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopy}
                disabled={!result.ok || !result.output}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copiado!' : 'Copiar'}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                disabled={!result.ok || !result.output}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                Baixar .{direction === 'csv-to-json' ? 'json' : 'csv'}
              </button>
            </div>
          </div>

          {viewMode === 'code' ? (
            <textarea
              aria-label="Resultado da conversão"
              value={result.output}
              readOnly
              spellCheck={false}
              rows={15}
              placeholder="O resultado da conversão aparecerá aqui..."
              className="w-full flex-1 resize-y rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:text-sm"
            />
          ) : (
            <div className="flex flex-1 flex-col overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
              {result.ok && result.headers.length > 0 ? (
                <>
                  <div className="max-h-96 flex-1 overflow-auto">
                    <table className="min-w-full border-collapse text-left text-xs">
                      <thead className="sticky top-0 bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                        <tr>
                          {result.headers.map((header, idx) => (
                            <th
                              key={`${header}-${idx}`}
                              className="border-b border-slate-200 px-3 py-2 font-semibold dark:border-slate-700"
                            >
                              {header}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-950">
                        {previewRows.length === 0 ? (
                          <tr>
                            <td
                              colSpan={result.headers.length}
                              className="px-3 py-6 text-center text-slate-500 dark:text-slate-400"
                            >
                              Nenhuma linha de dados encontrada.
                            </td>
                          </tr>
                        ) : (
                          previewRows.map((row, rowIdx) => (
                            <tr key={rowIdx} className="hover:bg-slate-50 dark:hover:bg-slate-900/60">
                              {result.headers.map((_, colIdx) => (
                                <td
                                  key={colIdx}
                                  className="whitespace-pre-wrap px-3 py-2 font-mono text-slate-800 dark:text-slate-200"
                                >
                                  {row[colIdx] ?? ''}
                                </td>
                              ))}
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                  {result.tableRows.length > MAX_PREVIEW_ROWS && (
                    <div className="border-t border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
                      Mostrando {MAX_PREVIEW_ROWS} de {result.tableRows.length} linhas na prévia.
                    </div>
                  )}
                </>
              ) : (
                <div className="flex flex-1 items-center justify-center p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Insira dados válidos para visualizar a prévia em tabela.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
