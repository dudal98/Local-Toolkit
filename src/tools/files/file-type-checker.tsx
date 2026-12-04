import { useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, FileSearch, ShieldAlert } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { formatBytes } from '../../utils/file';
import {
  buildHexDump,
  checkExtensionMismatch,
  detectFileType,
  type ExtensionMismatchResult,
  type FileSignatureResult,
  type HexDumpRow,
} from '../../utils/files';
import { locale } from '../../i18n';

interface InspectedFileState {
  name: string;
  size: number;
  declaredMime: string;
  signature: FileSignatureResult;
  mismatch: ExtensionMismatchResult;
  hexRows: HexDumpRow[];
}

export default function FileTypeChecker() {
  const [result, setResult] = useState<InspectedFileState | null>(null);
  const [hexLimit, setHexLimit] = useState(256);
  const [rawBytes, setRawBytes] = useState<Uint8Array | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFiles = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setError(null);
    try {
      const slice = file.slice(0, 65536);
      const buf = await slice.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const signature = detectFileType(bytes, file.name, file.type);
      const mismatch = checkExtensionMismatch(signature, file.name, file.type);
      setRawBytes(bytes);
      setResult({
        name: file.name,
        size: file.size,
        declaredMime: file.type || '(não declarado pelo navegador)',
        signature,
        mismatch,
        hexRows: buildHexDump(bytes, hexLimit),
      });
    } catch {
      setError('Não foi possível ler os bytes do arquivo selecionado.');
    }
  };

  const updateHexLimit = (nextLimit: number) => {
    setHexLimit(nextLimit);
    if (result && rawBytes) {
      setResult({
        ...result,
        hexRows: buildHexDump(rawBytes, nextLimit),
      });
    }
  };

  return (
    <div className="space-y-4">
      <DropZone
        multiple={false}
        label="Arraste qualquer arquivo para inspecionar os Magic Bytes reais"
        hint="Analisa assinatura binária (PNG, PDF, ZIP/OOXML, MP4, WASM, ELF, PE, etc.) sem sair do navegador"
        onFiles={handleFiles}
      />

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="space-y-4">
          {/* Alerta de compatibilidade */}
          <div
            role="status"
            className={`flex items-start gap-2.5 rounded-xl border p-4 text-xs ${
              result.mismatch.severity === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                : result.mismatch.severity === 'danger'
                  ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200'
                  : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200'
            }`}
          >
            {result.mismatch.severity === 'ok' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : result.mismatch.severity === 'danger' ? (
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <div>
              <p className="font-semibold">
                {result.mismatch.status === 'match'
                  ? 'Extensão e assinatura consistentes'
                  : result.mismatch.status === 'mismatch'
                    ? 'Incompatibilidade entre extensão/MIME e conteúdo real'
                    : 'Verificação inconclusiva'}
              </p>
              <p className="mt-0.5">{result.mismatch.message}</p>
            </div>
          </div>

          {/* Metadados */}
          <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800 dark:bg-slate-900">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Arquivo</p>
              <p className="mt-0.5 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                {result.name}
              </p>
              <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {formatBytes(result.size)} ({result.size.toLocaleString(locale())} bytes)
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Tipo Real (Magic Bytes)</p>
              <p className="mt-0.5 text-sm font-semibold text-indigo-600 dark:text-indigo-400">
                {result.signature.label}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Confiança: {result.signature.confidence}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">MIME Detectado</p>
              <code className="mt-0.5 block break-all font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                {result.signature.mime}
              </code>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                Declarado: {result.declaredMime}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Extensões Esperadas</p>
              <p className="mt-0.5 font-mono text-xs text-slate-800 dark:text-slate-200">
                {result.signature.extensions.length > 0
                  ? result.signature.extensions.map((e) => `.${e}`).join(', ')
                  : '—'}
              </p>
              {result.signature.details && (
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {result.signature.details}
                </p>
              )}
            </div>
          </div>

          {/* Hex Dump */}
          <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileSearch className="h-4 w-4 text-indigo-500" />
                <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                  Cabeçalho Hexadecimal
                </h2>
              </div>
              <select
                aria-label="Bytes exibidos no hex dump"
                value={hexLimit}
                onChange={(e) => updateHexLimit(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value={128}>Primeiros 128 bytes</option>
                <option value={256}>Primeiros 256 bytes</option>
                <option value={512}>Primeiros 512 bytes</option>
                <option value={1024}>Primeiros 1024 bytes</option>
              </select>
            </div>

            {result.hexRows.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Nenhum byte para exibir (arquivo de 0 bytes).
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <pre className="font-mono text-[11px] leading-5 text-slate-800 dark:text-slate-200">
                  {result.hexRows
                    .map((r) => `${r.offset}  ${r.hexBytes.join(' ')}  |${r.ascii}|`)
                    .join('\n')}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
