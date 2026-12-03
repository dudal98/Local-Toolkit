import { useMemo, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  AlertCircle,
  Archive,
  FileText,
  Scissors,
  Trash2,
} from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import {
  downloadAsZip,
  downloadBlob,
  formatBytes,
  stripExtension,
} from '../../utils/file';
import {
  formatPageFilename,
  formatPdfError,
  parsePageRanges,
  pdfBytesToBlob,
} from '../../utils/pdf';

type SplitMode = 'extract' | 'split-all';

export default function PdfSplit() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number>(0);
  const [mode, setMode] = useState<SplitMode>('extract');
  const [rangeExpr, setRangeExpr] = useState<string>('');
  const [processing, setProcessing] = useState<boolean>(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadVersionRef = useRef<number>(0);

  const handleFiles = async (files: File[]) => {
    const selected = files[0];
    if (!selected) return;

    const currentVersion = ++loadVersionRef.current;
    setError(null);
    setProgress(null);

    try {
      const buffer = await selected.arrayBuffer();
      const doc = await PDFDocument.load(buffer);
      const count = doc.getPageCount();
      if (loadVersionRef.current !== currentVersion) return;

      if (count < 1) {
        setFile(null);
        setPageCount(0);
        setError('O PDF selecionado não possui páginas.');
        return;
      }

      setFile(selected);
      setPageCount(count);
      setRangeExpr(count === 1 ? '1' : `1-${count}`);
    } catch (err) {
      if (loadVersionRef.current !== currentVersion) return;
      setFile(null);
      setPageCount(0);
      setError(formatPdfError(err, 'Não foi possível ler o arquivo PDF.'));
    }
  };

  const rangeValidation = useMemo(() => {
    if (!file || pageCount < 1) return null;
    return parsePageRanges(rangeExpr, pageCount);
  }, [file, pageCount, rangeExpr]);

  const handleClear = () => {
    loadVersionRef.current += 1;
    setFile(null);
    setPageCount(0);
    setRangeExpr('');
    setProgress(null);
    setError(null);
    setProcessing(false);
  };

  const handleExecute = async () => {
    if (!file || processing || pageCount < 1) return;

    if (mode === 'extract') {
      const validation = parsePageRanges(rangeExpr, pageCount);
      if (!validation.valid) {
        setError(validation.error ?? 'Informe um intervalo de páginas válido.');
        return;
      }

      setProcessing(true);
      setError(null);
      setProgress(null);

      try {
        const buffer = await file.arrayBuffer();
        const srcDoc = await PDFDocument.load(buffer);
        const outDoc = await PDFDocument.create();
        const copiedPages = await outDoc.copyPages(srcDoc, validation.indices);
        for (const page of copiedPages) {
          outDoc.addPage(page);
        }
        const bytes = await outDoc.save();
        const base = stripExtension(file.name) || 'documento';
        downloadBlob(pdfBytesToBlob(bytes), `${base}-extraido.pdf`);
      } catch (err) {
        setError(formatPdfError(err, 'Erro ao extrair páginas do PDF.'));
      } finally {
        setProcessing(false);
      }
      return;
    }

    setProcessing(true);
    setError(null);
    setProgress({ current: 0, total: pageCount });

    try {
      const buffer = await file.arrayBuffer();
      const srcDoc = await PDFDocument.load(buffer);
      const total = srcDoc.getPageCount();
      const base = stripExtension(file.name) || 'documento';
      const zipItems: Array<{ name: string; data: Uint8Array }> = [];

      for (let i = 0; i < total; i += 1) {
        const singleDoc = await PDFDocument.create();
        const [copied] = await singleDoc.copyPages(srcDoc, [i]);
        singleDoc.addPage(copied);
        const bytes = await singleDoc.save();
        zipItems.push({
          name: formatPageFilename(base, i + 1, total, 'pdf'),
          data: bytes,
        });
        setProgress({ current: i + 1, total });
      }

      await downloadAsZip(zipItems, `${base}-paginas.zip`);
    } catch (err) {
      setError(formatPdfError(err, 'Erro ao dividir todas as páginas em ZIP.'));
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <DropZone
        accept="application/pdf,.pdf"
        multiple={false}
        label="Arraste um arquivo PDF aqui ou clique para selecionar"
        hint="Extraia páginas específicas ou separe cada página em um arquivo dentro de um .zip"
        onFiles={(files) => {
          void handleFiles(files);
        }}
      />

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {file && pageCount > 0 && (
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                <FileText className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                  {file.name}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {formatBytes(file.size)} • {pageCount}{' '}
                  {pageCount === 1 ? 'página' : 'páginas'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClear}
              disabled={processing}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Trash2 className="h-4 w-4" />
              Limpar
            </button>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-100">
              Modo de operação
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setMode('extract');
                  setError(null);
                }}
                className={
                  mode === 'extract'
                    ? 'rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white'
                    : 'rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }
              >
                Extrair intervalo para um PDF
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('split-all');
                  setError(null);
                }}
                className={
                  mode === 'split-all'
                    ? 'rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white'
                    : 'rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }
              >
                Dividir todas as páginas em ZIP
              </button>
            </div>
          </div>

          {mode === 'extract' ? (
            <div className="space-y-2">
              <label
                htmlFor="pdf-split-range"
                className="block text-sm font-medium text-slate-800 dark:text-slate-100"
              >
                Páginas ou intervalos (1 a {pageCount})
              </label>
              <input
                id="pdf-split-range"
                type="text"
                value={rangeExpr}
                onChange={(e) => {
                  setRangeExpr(e.target.value);
                  setError(null);
                }}
                placeholder="Ex: 1-3, 5, 8-10"
                className="w-full max-w-md rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              {rangeValidation && rangeValidation.valid && (
                <p className="text-xs text-emerald-700 dark:text-emerald-400">
                  {rangeValidation.pages.length}{' '}
                  {rangeValidation.pages.length === 1
                    ? 'página selecionada'
                    : 'páginas selecionadas'}
                  : {rangeValidation.pages.slice(0, 12).join(', ')}
                  {rangeValidation.pages.length > 12 ? '...' : ''}
                </p>
              )}
              {rangeValidation && !rangeValidation.valid && rangeValidation.error && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  {rangeValidation.error}
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Cada uma das {pageCount} páginas será salva como um PDF individual dentro de um único
              arquivo <span className="font-mono">.zip</span>.
            </p>
          )}

          {progress && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span>Separando páginas...</span>
                <span className="tabular-nums">
                  Página {progress.current} de {progress.total}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full bg-indigo-600 transition-all"
                  style={{
                    width: `${Math.round((progress.current / progress.total) * 100)}%`,
                  }}
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => void handleExecute()}
              disabled={
                processing ||
                (mode === 'extract' && !(rangeValidation?.valid ?? false))
              }
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {mode === 'extract' ? (
                <Scissors className="h-4 w-4" />
              ) : (
                <Archive className="h-4 w-4" />
              )}
              {processing
                ? 'Processando...'
                : mode === 'extract'
                  ? 'Extrair páginas (.pdf)'
                  : 'Dividir tudo e baixar (.zip)'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
