import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { downloadBlob, formatBytes, stripExtension } from '../../utils/file';
import {
  extractStructuredError,
  formatJson,
  formatYaml,
  jsonToYaml,
  minifyJson,
  validateJson,
  validateYaml,
  yamlToJson,
} from '../../utils/data';

type FormatterMode = 'json-format' | 'json-minify' | 'json-to-yaml' | 'yaml-to-json' | 'yaml-format';

const MODE_LABELS: Array<{ id: FormatterMode; label: string }> = [
  { id: 'json-format', label: 'Formatar JSON' },
  { id: 'json-minify', label: 'Minificar JSON' },
  { id: 'json-to-yaml', label: 'JSON → YAML' },
  { id: 'yaml-to-json', label: 'YAML → JSON' },
  { id: 'yaml-format', label: 'Formatar YAML' },
];

const SAMPLE_JSON = JSON.stringify(
  {
    projeto: 'Local Toolkit',
    versao: 1,
    privacidade: {
      offline: true,
      telemetria: null,
    },
    ferramentas: ['JSON', 'YAML', 'CSV', 'Base64', 'Web Crypto'],
  },
  null,
  2,
);

const SAMPLE_YAML = `projeto: Local Toolkit
versao: 1
privacidade:
  offline: true
  telemetria: null
ferramentas:
  - JSON
  - YAML
  - CSV
`;

interface ProcessedState {
  idle: boolean;
  valid: boolean;
  output: string;
  error?: string;
  line?: number;
  column?: number;
  sourceFormat: 'json' | 'yaml';
  targetExtension: 'json' | 'yaml';
}

export default function JsonYamlFormatter() {
  const [mode, setMode] = useState<FormatterMode>('json-format');
  const [input, setInput] = useState<string>('');
  const [indent, setIndent] = useState<2 | 4>(2);
  const [sortKeys, setSortKeys] = useState<boolean>(false);
  const [allowMultiDoc, setAllowMultiDoc] = useState<boolean>(false);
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

  const isYamlSource = mode === 'yaml-to-json' || mode === 'yaml-format';
  const targetExtension: 'json' | 'yaml' =
    mode === 'json-to-yaml' || mode === 'yaml-format' ? 'yaml' : 'json';

  const result = useMemo<ProcessedState>(() => {
    const sourceFormat = isYamlSource ? 'yaml' : 'json';
    if (input.trim() === '') {
      return {
        idle: true,
        valid: false,
        output: '',
        sourceFormat,
        targetExtension,
      };
    }

    const validation = isYamlSource
      ? validateYaml(input, allowMultiDoc)
      : validateJson(input);

    if (!validation.valid) {
      return {
        idle: false,
        valid: false,
        output: '',
        error: validation.error,
        line: validation.line,
        column: validation.column,
        sourceFormat,
        targetExtension,
      };
    }

    try {
      let output = '';
      switch (mode) {
        case 'json-format':
          output = formatJson(input, indent, sortKeys);
          break;
        case 'json-minify':
          output = minifyJson(input, sortKeys);
          break;
        case 'json-to-yaml':
          output = jsonToYaml(input, indent, sortKeys);
          break;
        case 'yaml-to-json':
          output = yamlToJson(input, { indent, sortKeys, allowMultiDoc });
          break;
        case 'yaml-format':
          output = formatYaml(input, { indent, sortKeys, allowMultiDoc });
          break;
      }
      return {
        idle: false,
        valid: true,
        output,
        sourceFormat,
        targetExtension,
      };
    } catch (err: unknown) {
      const details = extractStructuredError(err, input);
      return {
        idle: false,
        valid: false,
        output: '',
        error: details.message,
        line: details.line,
        column: details.column,
        sourceFormat,
        targetExtension,
      };
    }
  }, [allowMultiDoc, indent, input, isYamlSource, mode, sortKeys, targetExtension]);

  const inputStats = useMemo(() => {
    const lines = input.length === 0 ? 0 : input.split(/\r\n|\r|\n/).length;
    const bytes = new TextEncoder().encode(input).byteLength;
    return { lines, bytes };
  }, [input]);

  const handleFiles = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setFileError(null);
    try {
      const content = await file.text();
      setInput(content);
      setLoadedFileName(file.name);
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.yaml') || lower.endsWith('.yml')) {
        if (!isYamlSource) {
          setMode('yaml-to-json');
        }
      } else if (lower.endsWith('.json')) {
        if (isYamlSource) {
          setMode('json-format');
        }
      }
    } catch (err: unknown) {
      setFileError(err instanceof Error ? err.message : 'Não foi possível ler o arquivo selecionado.');
    }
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
    const mime =
      result.targetExtension === 'yaml'
        ? 'application/yaml;charset=utf-8'
        : 'application/json;charset=utf-8';
    downloadBlob(new Blob([result.output], { type: mime }), `${baseName}.${result.targetExtension}`);
  };

  const handleLoadSample = () => {
    setFileError(null);
    setLoadedFileName(null);
    setInput(isYamlSource ? SAMPLE_YAML : SAMPLE_JSON);
  };

  const handleClear = () => {
    setInput('');
    setLoadedFileName(null);
    setFileError(null);
  };

  return (
    <div className="space-y-4">
      {/* Barra de modos e opções */}
      <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Modo de formatação e conversão"
              className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
            >
              {MODE_LABELS.map((item) => {
                const active = mode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setMode(item.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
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
            {mode !== 'json-minify' && (
              <div className="flex items-center gap-2">
                <label htmlFor="json-yaml-indent" className="font-medium text-slate-600 dark:text-slate-300">
                  Indentação:
                </label>
                <select
                  id="json-yaml-indent"
                  value={indent}
                  onChange={(e) => setIndent(Number(e.target.value) === 4 ? 4 : 2)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value={2}>2 espaços</option>
                  <option value={4}>4 espaços</option>
                </select>
              </div>
            )}

            <label className="inline-flex cursor-pointer items-center gap-2 text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={sortKeys}
                onChange={(e) => setSortKeys(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Ordenar chaves (A–Z)
            </label>

            {isYamlSource && (
              <label className="inline-flex cursor-pointer items-center gap-2 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={allowMultiDoc}
                  onChange={(e) => setAllowMultiDoc(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Permitir múltiplos documentos (---)
              </label>
            )}

            <div className="ml-auto flex items-center gap-2" aria-live="polite">
              {!result.idle && result.valid && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {result.sourceFormat === 'json' ? 'JSON válido' : 'YAML válido'}
                </span>
              )}
              {!result.idle && !result.valid && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Erro de sintaxe
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Upload local */}
      <DropZone
        accept=".json,.yaml,.yml,.txt"
        multiple={false}
        label="Arraste um arquivo .json ou .yaml aqui ou clique para carregar"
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

      {!result.idle && !result.valid && result.error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">
              {result.line !== undefined && result.column !== undefined
                ? `Linha ${result.line}, Coluna ${result.column}: `
                : ''}
              {result.error}
            </p>
          </div>
        </div>
      )}

      {/* Editores Entrada / Saída */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
          <div className="mb-2 flex items-center justify-between gap-2">
            <label
              htmlFor="json-yaml-input"
              className="flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-slate-100"
            >
              <FileCode className="h-4 w-4 text-indigo-500" />
              Entrada ({isYamlSource ? 'YAML' : 'JSON'})
              {loadedFileName ? (
                <span className="truncate font-normal text-xs text-slate-500 dark:text-slate-400">
                  · {loadedFileName}
                </span>
              ) : null}
            </label>
            <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {inputStats.lines} linhas · {formatBytes(inputStats.bytes)}
            </span>
          </div>
          <textarea
            id="json-yaml-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            spellCheck={false}
            rows={16}
            placeholder={
              isYamlSource
                ? 'Cole aqui seu código YAML...'
                : 'Cole aqui seu código JSON (ex: {"chave": "valor"})...'
            }
            className="w-full flex-1 resize-y rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:text-sm"
          />
        </div>

        <div className="flex flex-col rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
          <div className="mb-2 flex items-center justify-between gap-2">
            <label
              htmlFor="json-yaml-output"
              className="text-sm font-semibold text-slate-800 dark:text-slate-100"
            >
              Saída ({targetExtension.toUpperCase()})
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                disabled={!result.valid || !result.output}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copiado!' : 'Copiar'}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                disabled={!result.valid || !result.output}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                Baixar .{targetExtension}
              </button>
            </div>
          </div>
          <textarea
            id="json-yaml-output"
            value={result.output}
            readOnly
            spellCheck={false}
            rows={16}
            placeholder="O resultado formatado ou convertido aparecerá aqui..."
            className="w-full flex-1 resize-y rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:text-sm"
          />
        </div>
      </div>
    </div>
  );
}
