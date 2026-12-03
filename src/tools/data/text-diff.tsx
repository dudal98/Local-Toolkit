import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Change } from 'diff';
import { downloadBlob } from '../../utils/file';
import { computeTextDiff, formatUnifiedPatch, type DiffMode } from '../../utils/data';

type ViewLayout = 'split' | 'unified';

interface LinePair {
  leftLineNo: number | null;
  rightLineNo: number | null;
  leftText: string | null;
  rightText: string | null;
  leftType: 'unchanged' | 'removed' | 'empty';
  rightType: 'unchanged' | 'added' | 'empty';
}

interface UnifiedLine {
  prefix: ' ' | '+' | '-';
  type: 'unchanged' | 'added' | 'removed';
  text: string;
}

const SAMPLE_LEFT = `nome: Local Toolkit
versao: 1.0.0
modo: offline
recursos:
  - imagens
  - pdf
  - dados`;

const SAMPLE_RIGHT = `nome: Local Toolkit
versao: 1.1.0
modo: offline
tema: escuro
recursos:
  - imagens
  - pdf
  - dados
  - dev`;

function splitChangeLines(value: string): string[] {
  const lines = value.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
}

function buildSplitLinePairs(changes: readonly Change[]): LinePair[] {
  const pairs: LinePair[] = [];
  let leftNo = 1;
  let rightNo = 1;
  let i = 0;

  while (i < changes.length) {
    const current = changes[i];
    if (!current.added && !current.removed) {
      const lines = splitChangeLines(current.value);
      for (const line of lines) {
        pairs.push({
          leftLineNo: leftNo++,
          rightLineNo: rightNo++,
          leftText: line,
          rightText: line,
          leftType: 'unchanged',
          rightType: 'unchanged',
        });
      }
      i++;
      continue;
    }

    const removedLines: string[] = [];
    const addedLines: string[] = [];

    while (i < changes.length && (changes[i].removed || changes[i].added)) {
      const block = changes[i];
      if (block.removed) {
        removedLines.push(...splitChangeLines(block.value));
      } else if (block.added) {
        addedLines.push(...splitChangeLines(block.value));
      }
      i++;
    }

    const maxLen = Math.max(removedLines.length, addedLines.length);
    for (let k = 0; k < maxLen; k++) {
      const hasLeft = k < removedLines.length;
      const hasRight = k < addedLines.length;
      pairs.push({
        leftLineNo: hasLeft ? leftNo++ : null,
        rightLineNo: hasRight ? rightNo++ : null,
        leftText: hasLeft ? removedLines[k] : null,
        rightText: hasRight ? addedLines[k] : null,
        leftType: hasLeft ? 'removed' : 'empty',
        rightType: hasRight ? 'added' : 'empty',
      });
    }
  }

  return pairs;
}

function buildUnifiedLines(changes: readonly Change[]): UnifiedLine[] {
  const lines: UnifiedLine[] = [];
  for (const change of changes) {
    const parts = splitChangeLines(change.value);
    const type: UnifiedLine['type'] = change.added
      ? 'added'
      : change.removed
        ? 'removed'
        : 'unchanged';
    const prefix: UnifiedLine['prefix'] = change.added ? '+' : change.removed ? '-' : ' ';
    for (const part of parts) {
      lines.push({ prefix, type, text: part });
    }
  }
  return lines;
}

export default function TextDiff() {
  const [leftText, setLeftText] = useState<string>('');
  const [rightText, setRightText] = useState<string>('');
  const [leftLabel, setLeftLabel] = useState<string>('Original (A)');
  const [rightLabel, setRightLabel] = useState<string>('Modificado (B)');
  const [mode, setMode] = useState<DiffMode>('lines');
  const [viewLayout, setViewLayout] = useState<ViewLayout>('split');
  const [ignoreCase, setIgnoreCase] = useState<boolean>(false);
  const [ignoreWhitespace, setIgnoreWhitespace] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [fileError, setFileError] = useState<string | null>(null);

  const leftFileInputRef = useRef<HTMLInputElement>(null);
  const rightFileInputRef = useRef<HTMLInputElement>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const diffResult = useMemo(
    () =>
      computeTextDiff(leftText, rightText, mode, {
        ignoreCase,
        ignoreWhitespace,
      }),
    [ignoreCase, ignoreWhitespace, leftText, mode, rightText],
  );

  const unifiedPatch = useMemo(
    () => formatUnifiedPatch(leftText, rightText, leftLabel, rightLabel),
    [leftLabel, leftText, rightLabel, rightText],
  );

  const splitPairs = useMemo(
    () => (mode === 'lines' ? buildSplitLinePairs(diffResult.changes) : []),
    [diffResult.changes, mode],
  );

  const unifiedLines = useMemo(
    () => (mode === 'lines' ? buildUnifiedLines(diffResult.changes) : []),
    [diffResult.changes, mode],
  );

  const hasContent = leftText.length > 0 || rightText.length > 0;
  const areIdentical =
    hasContent &&
    !diffResult.truncated &&
    diffResult.summary.additions === 0 &&
    diffResult.summary.removals === 0;

  const handleLoadFile = async (
    e: ChangeEvent<HTMLInputElement>,
    side: 'left' | 'right',
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFileError(null);
    try {
      const text = await file.text();
      if (side === 'left') {
        setLeftText(text);
        setLeftLabel(file.name);
      } else {
        setRightText(text);
        setRightLabel(file.name);
      }
    } catch (err: unknown) {
      setFileError(err instanceof Error ? err.message : 'Não foi possível ler o arquivo.');
    }
  };

  const handleSwap = () => {
    setLeftText(rightText);
    setRightText(leftText);
    setLeftLabel(rightLabel);
    setRightLabel(leftLabel);
  };

  const handleLoadSample = () => {
    setFileError(null);
    setLeftText(SAMPLE_LEFT);
    setRightText(SAMPLE_RIGHT);
    setLeftLabel('Original (A)');
    setRightLabel('Modificado (B)');
  };

  const handleClear = () => {
    setFileError(null);
    setLeftText('');
    setRightText('');
    setLeftLabel('Original (A)');
    setRightLabel('Modificado (B)');
  };

  const handleCopyDiff = async () => {
    if (!hasContent) return;
    try {
      await navigator.clipboard.writeText(unifiedPatch);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setFileError('Não foi possível copiar o diff para a área de transferência.');
    }
  };

  const handleDownloadPatch = () => {
    if (!hasContent) return;
    downloadBlob(
      new Blob([unifiedPatch], { type: 'text/x-diff;charset=utf-8' }),
      'comparacao.patch',
    );
  };

  return (
    <div className="space-y-4">
      {/* Barra de opções */}
      <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="Granularidade da comparação"
                className="inline-flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
              >
                {[
                  { id: 'lines' as const, label: 'Linhas' },
                  { id: 'words' as const, label: 'Palavras' },
                  { id: 'chars' as const, label: 'Caracteres' },
                ].map((item) => {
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

              <div
                role="group"
                aria-label="Layout de visualização"
                className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
              >
                <button
                  type="button"
                  aria-pressed={viewLayout === 'split'}
                  onClick={() => setViewLayout('split')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    viewLayout === 'split'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  Lado a lado
                </button>
                <button
                  type="button"
                  aria-pressed={viewLayout === 'unified'}
                  onClick={() => setViewLayout('unified')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    viewLayout === 'unified'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  Unificado
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSwap}
                disabled={!hasContent}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                Inverter A ↔ B
              </button>
              <button
                type="button"
                onClick={handleLoadSample}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Sparkles className="h-3.5 w-3.5 text-indigo-500" />
                Carregar exemplo
              </button>
              <button
                type="button"
                onClick={handleClear}
                disabled={!hasContent}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Limpar
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex cursor-pointer items-center gap-2 text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={ignoreCase}
                  onChange={(e) => setIgnoreCase(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                Ignorar maiúsculas/minúsculas
              </label>

              {mode !== 'chars' && (
                <label className="inline-flex cursor-pointer items-center gap-2 text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={ignoreWhitespace}
                    onChange={(e) => setIgnoreWhitespace(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  Ignorar espaços em branco
                </label>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyDiff}
                disabled={!hasContent}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copiado!' : 'Copiar diff'}
              </button>
              <button
                type="button"
                onClick={handleDownloadPatch}
                disabled={!hasContent}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                Baixar .patch
              </button>
            </div>
          </div>
        </div>
      </div>

      {fileError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{fileError}</span>
        </div>
      )}

      {/* Caixas de entrada A e B */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
          <div className="mb-2 flex items-center justify-between gap-2">
            <label
              htmlFor="diff-left-input"
              className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100"
            >
              {leftLabel}
            </label>
            <button
              type="button"
              onClick={() => leftFileInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Upload className="h-3.5 w-3.5" />
              Carregar arquivo
            </button>
            <input
              ref={leftFileInputRef}
              type="file"
              accept=".txt,.md,.json,.csv,.yaml,.yml,.ts,.tsx,.js,.css,.html,.xml,.log"
              className="hidden"
              onChange={(e) => handleLoadFile(e, 'left')}
            />
          </div>
          <textarea
            id="diff-left-input"
            value={leftText}
            onChange={(e) => setLeftText(e.target.value)}
            spellCheck={false}
            rows={10}
            placeholder="Cole aqui o texto original..."
            className="w-full flex-1 resize-y rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:text-sm"
          />
        </div>

        <div className="flex flex-col rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
          <div className="mb-2 flex items-center justify-between gap-2">
            <label
              htmlFor="diff-right-input"
              className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100"
            >
              {rightLabel}
            </label>
            <button
              type="button"
              onClick={() => rightFileInputRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Upload className="h-3.5 w-3.5" />
              Carregar arquivo
            </button>
            <input
              ref={rightFileInputRef}
              type="file"
              accept=".txt,.md,.json,.csv,.yaml,.yml,.ts,.tsx,.js,.css,.html,.xml,.log"
              className="hidden"
              onChange={(e) => handleLoadFile(e, 'right')}
            />
          </div>
          <textarea
            id="diff-right-input"
            value={rightText}
            onChange={(e) => setRightText(e.target.value)}
            spellCheck={false}
            rows={10}
            placeholder="Cole aqui o texto modificado..."
            className="w-full flex-1 resize-y rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:text-sm"
          />
        </div>
      </div>

      {/* Resumo e visualização do diff */}
      <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            Resultado da Comparação
          </h2>

          <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums" aria-live="polite">
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
              +{diffResult.summary.additions} adições
            </span>
            <span className="rounded-full bg-red-50 px-2.5 py-0.5 font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
              -{diffResult.summary.removals} remoções
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {diffResult.summary.unchanged} inalterados
            </span>
            {areIdentical && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Os textos são idênticos
              </span>
            )}
          </div>
        </div>

        {!hasContent ? (
          <div className="rounded-lg border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            Digite ou carregue dois textos acima para visualizar as diferenças.
          </div>
        ) : diffResult.truncated ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>A comparação excedeu o limite máximo de edições configurado.</span>
          </div>
        ) : viewLayout === 'unified' ? (
          mode === 'lines' ? (
            <div className="max-h-[32rem] overflow-auto rounded-lg border border-slate-200 bg-slate-50 font-mono text-xs dark:border-slate-800 dark:bg-slate-950 sm:text-sm">
              {unifiedLines.map((line, idx) => (
                <div
                  key={idx}
                  className={`flex gap-2 px-3 py-0.5 whitespace-pre-wrap break-all ${
                    line.type === 'added'
                      ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                      : line.type === 'removed'
                        ? 'bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-200'
                        : 'text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <span className="w-4 shrink-0 select-none font-bold opacity-70">
                    {line.prefix}
                  </span>
                  <span className="flex-1">{line.text || ' '}</span>
                </div>
              ))}
            </div>
          ) : (
            <pre className="max-h-[32rem] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 sm:text-sm">
              {diffResult.changes.map((change, idx) => {
                if (change.added) {
                  return (
                    <ins
                      key={idx}
                      className="rounded bg-emerald-200/70 px-0.5 text-emerald-950 no-underline dark:bg-emerald-900/70 dark:text-emerald-100"
                    >
                      {change.value}
                    </ins>
                  );
                }
                if (change.removed) {
                  return (
                    <del
                      key={idx}
                      className="rounded bg-red-200/70 px-0.5 text-red-950 line-through dark:bg-red-900/70 dark:text-red-100"
                    >
                      {change.value}
                    </del>
                  );
                }
                return <span key={idx}>{change.value}</span>;
              })}
            </pre>
          )
        ) : mode === 'lines' ? (
          <div className="max-h-[32rem] overflow-auto rounded-lg border border-slate-200 bg-slate-50 font-mono text-xs dark:border-slate-800 dark:bg-slate-950 sm:text-sm">
            {splitPairs.map((pair, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 border-b border-slate-100 last:border-b-0 dark:border-slate-900 md:grid-cols-2"
              >
                <div
                  className={`flex gap-2 border-b border-slate-100 px-3 py-0.5 whitespace-pre-wrap break-all dark:border-slate-900 md:border-b-0 md:border-r ${
                    pair.leftType === 'removed'
                      ? 'bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-200'
                      : pair.leftType === 'empty'
                        ? 'bg-slate-100/70 text-slate-400 dark:bg-slate-900/60'
                        : 'text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <span className="w-8 shrink-0 select-none text-right tabular-nums opacity-50">
                    {pair.leftLineNo ?? ''}
                  </span>
                  <span className="flex-1">{pair.leftText ?? ''}</span>
                </div>
                <div
                  className={`flex gap-2 px-3 py-0.5 whitespace-pre-wrap break-all ${
                    pair.rightType === 'added'
                      ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200'
                      : pair.rightType === 'empty'
                        ? 'bg-slate-100/70 text-slate-400 dark:bg-slate-900/60'
                        : 'text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <span className="w-8 shrink-0 select-none text-right tabular-nums opacity-50">
                    {pair.rightLineNo ?? ''}
                  </span>
                  <span className="flex-1">{pair.rightText ?? ''}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            <pre className="max-h-[32rem] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 sm:text-sm">
              {diffResult.changes
                .filter((c) => !c.added)
                .map((change, idx) =>
                  change.removed ? (
                    <del
                      key={idx}
                      className="rounded bg-red-200/70 px-0.5 text-red-950 line-through dark:bg-red-900/70 dark:text-red-100"
                    >
                      {change.value}
                    </del>
                  ) : (
                    <span key={idx}>{change.value}</span>
                  ),
                )}
            </pre>
            <pre className="max-h-[32rem] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 sm:text-sm">
              {diffResult.changes
                .filter((c) => !c.removed)
                .map((change, idx) =>
                  change.added ? (
                    <ins
                      key={idx}
                      className="rounded bg-emerald-200/70 px-0.5 text-emerald-950 no-underline dark:bg-emerald-900/70 dark:text-emerald-100"
                    >
                      {change.value}
                    </ins>
                  ) : (
                    <span key={idx}>{change.value}</span>
                  ),
                )}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
