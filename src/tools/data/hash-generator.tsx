import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileText,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { downloadBlob, formatBytes, stripExtension } from '../../utils/file';
import {
  HASH_ALGORITHMS,
  computeAllHashes,
  findMatchingAlgorithm,
  isWebCryptoAvailable,
  type AllHashesResult,
  type HashAlgorithm,
} from '../../utils/data';

type SourceMode = 'text' | 'file';

export default function HashGenerator() {
  const [sourceMode, setSourceMode] = useState<SourceMode>('text');
  const [textInput, setTextInput] = useState<string>('');
  const [fileMeta, setFileMeta] = useState<{ name: string; size: number } | null>(null);
  const [hashes, setHashes] = useState<AllHashesResult | null>(null);
  const [computing, setComputing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [uppercase, setUppercase] = useState<boolean>(false);
  const [expectedChecksum, setExpectedChecksum] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<HashAlgorithm | 'all' | null>(null);

  const requestIdRef = useRef<number>(0);
  const copyTimerRef = useRef<number | null>(null);
  const cryptoSupported = isWebCryptoAvailable();

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (sourceMode !== 'text') return;

    if (!cryptoSupported) {
      setError('Web Crypto API (crypto.subtle) indisponível neste contexto. Utilize HTTPS ou localhost.');
      setHashes(null);
      return;
    }

    if (textInput.length === 0) {
      setHashes(null);
      setError(null);
      setComputing(false);
      return;
    }

    let cancelled = false;
    setComputing(true);
    setError(null);

    computeAllHashes(textInput)
      .then((res) => {
        if (!cancelled) {
          setHashes(res);
          setComputing(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Erro ao calcular hashes.');
          setHashes(null);
          setComputing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [cryptoSupported, sourceMode, textInput]);

  const handleFiles = async (files: File[]) => {
    const file = files[0];
    if (!file) return;

    if (!cryptoSupported) {
      setError('Web Crypto API (crypto.subtle) indisponível neste contexto. Utilize HTTPS ou localhost.');
      return;
    }

    const reqId = ++requestIdRef.current;
    setComputing(true);
    setError(null);
    setFileMeta({ name: file.name, size: file.size });

    try {
      const buffer = await file.arrayBuffer();
      const computed = await computeAllHashes(buffer);
      if (reqId === requestIdRef.current) {
        setHashes(computed);
      }
    } catch (err: unknown) {
      if (reqId === requestIdRef.current) {
        setError(err instanceof Error ? err.message : 'Não foi possível calcular o hash do arquivo.');
        setHashes(null);
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setComputing(false);
      }
    }
  };

  const formatDigest = (digest: string): string => (uppercase ? digest.toUpperCase() : digest);

  const triggerCopy = async (content: string, key: HashAlgorithm | 'all') => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedKey(key);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setError('Não foi possível copiar para a área de transferência.');
    }
  };

  const buildReportText = (): string => {
    if (!hashes) return '';
    const header =
      sourceMode === 'file' && fileMeta
        ? `Arquivo: ${fileMeta.name} (${formatBytes(fileMeta.size)})`
        : `Texto (${textInput.length} caracteres)`;
    const lines = HASH_ALGORITHMS.map((alg) => `${alg}: ${formatDigest(hashes[alg])}`);
    return `${header}\n\n${lines.join('\n')}\n`;
  };

  const handleDownloadReport = () => {
    const report = buildReportText();
    if (!report) return;
    const baseName = sourceMode === 'file' && fileMeta ? stripExtension(fileMeta.name) : 'texto';
    downloadBlob(
      new Blob([report], { type: 'text/plain;charset=utf-8' }),
      `${baseName}-hashes.txt`,
    );
  };

  const handleClear = () => {
    requestIdRef.current += 1;
    setTextInput('');
    setFileMeta(null);
    setHashes(null);
    setError(null);
    setExpectedChecksum('');
    setComputing(false);
  };

  const matchedAlgorithm = hashes ? findMatchingAlgorithm(expectedChecksum, hashes) : null;
  const hasChecksumQuery = expectedChecksum.trim().length > 0;

  return (
    <div className="space-y-4">
      {/* Controles superiores */}
      <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Origem dos dados para hash"
            className="inline-flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
          >
            <button
              type="button"
              role="tab"
              aria-selected={sourceMode === 'text'}
              onClick={() => {
                if (sourceMode !== 'text') {
                  requestIdRef.current += 1;
                  setSourceMode('text');
                  setComputing(false);
                  setHashes(null);
                  setError(null);
                }
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                sourceMode === 'text'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              Texto
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sourceMode === 'file'}
              onClick={() => {
                if (sourceMode !== 'file') {
                  requestIdRef.current += 1;
                  setSourceMode('file');
                  setFileMeta(null);
                  setHashes(null);
                  setComputing(false);
                  setError(null);
                }
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                sourceMode === 'file'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              Arquivo
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={uppercase}
                onChange={(e) => setUppercase(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Maiúsculas (HEX)
            </label>

            <button
              type="button"
              onClick={() => triggerCopy(buildReportText(), 'all')}
              disabled={!hashes}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {copiedKey === 'all' ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedKey === 'all' ? 'Copiado!' : 'Copiar todos'}
            </button>

            <button
              type="button"
              onClick={handleDownloadReport}
              disabled={!hashes}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Baixar relatório (.txt)
            </button>

            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Limpar
            </button>
          </div>
        </div>
      </div>

      {!cryptoSupported && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Web Crypto API (crypto.subtle) indisponível neste contexto. Acesse via HTTPS ou
            localhost para calcular hashes localmente.
          </span>
        </div>
      )}

      {error && cryptoSupported && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Área de entrada */}
      {sourceMode === 'text' ? (
        <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
          <div className="mb-2 flex items-center justify-between gap-2">
            <label
              htmlFor="hash-text-input"
              className="text-sm font-semibold text-slate-800 dark:text-slate-100"
            >
              Texto de entrada (UTF-8)
            </label>
            <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {formatBytes(new TextEncoder().encode(textInput).byteLength)}
            </span>
          </div>
          <textarea
            id="hash-text-input"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            spellCheck={false}
            rows={5}
            placeholder="Digite ou cole o texto para gerar SHA-1, SHA-256, SHA-384 e SHA-512 em tempo real..."
            className="w-full resize-y rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:text-sm"
          />
        </div>
      ) : (
        <div className="space-y-3">
          <DropZone
            multiple={false}
            label="Arraste qualquer arquivo para calcular os hashes localmente"
            onFiles={handleFiles}
          />
          {fileMeta && (
            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-indigo-500" />
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {fileMeta.name}
                </span>
              </div>
              <span className="tabular-nums text-slate-500 dark:text-slate-400">
                {formatBytes(fileMeta.size)}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Resultados dos 4 algoritmos */}
      <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            Hashes Calculados (Web Crypto)
          </h2>
          {computing && (
            <span className="text-xs text-indigo-600 dark:text-indigo-400">Calculando...</span>
          )}
        </div>

        <div className="space-y-3">
          {HASH_ALGORITHMS.map((algo) => {
            const value = hashes ? formatDigest(hashes[algo]) : '';
            const isCopied = copiedKey === algo;
            return (
              <div
                key={algo}
                className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <span className="inline-block rounded bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                    {algo}
                  </span>
                  <code className="block break-all font-mono text-xs text-slate-800 dark:text-slate-200">
                    {value || '—'}
                  </code>
                </div>
                <button
                  type="button"
                  aria-label={`Copiar hash ${algo}`}
                  disabled={!value}
                  onClick={() => triggerCopy(value, algo)}
                  className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 sm:self-center"
                >
                  {isCopied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {isCopied ? 'Copiado!' : 'Copiar'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Verificador de checksum */}
      <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
        <label
          htmlFor="checksum-compare"
          className="mb-1.5 block text-sm font-semibold text-slate-800 dark:text-slate-100"
        >
          Verificar Checksum Esperado
        </label>
        <input
          id="checksum-compare"
          type="text"
          value={expectedChecksum}
          onChange={(e) => setExpectedChecksum(e.target.value)}
          spellCheck={false}
          placeholder="Cole um hash SHA-1, SHA-256, SHA-384 ou SHA-512 para comparar..."
          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:text-sm"
        />

        <div className="mt-3" aria-live="polite">
          {hashes && hasChecksumQuery && matchedAlgorithm && (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              Corresponde exatamente ao algoritmo {matchedAlgorithm}
            </div>
          )}
          {hashes && hasChecksumQuery && !matchedAlgorithm && (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
              <ShieldAlert className="h-4 w-4" />
              O hash informado não corresponde a nenhum dos algoritmos calculados
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
