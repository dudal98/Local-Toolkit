import { useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  FilePlus2,
  FileText,
  Trash2,
  X,
} from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { downloadBlob, formatBytes } from '../../utils/file';
import { formatPdfError, pdfBytesToBlob, reorderList } from '../../utils/pdf';
import { interleaveOrder } from '../../utils/pdf-pages';

type MergeMode = 'append' | 'interleave';

interface MergeItem {
  id: string;
  file: File;
  status: 'loading' | 'ready' | 'error';
  pageCount?: number;
  error?: string;
}

function ensurePdfExtension(name: string): string {
  const trimmed = name.trim() || 'documento-unificado';
  return trimmed.toLowerCase().endsWith('.pdf') ? trimmed : `${trimmed}.pdf`;
}

export default function PdfMerge() {
  const [items, setItems] = useState<MergeItem[]>([]);
  const [outputName, setOutputName] = useState<string>('documento-unificado.pdf');
  const [merging, setMerging] = useState<boolean>(false);
  const [mode, setMode] = useState<MergeMode>('append');
  const [reversed, setReversed] = useState<Record<string, boolean>>({});
  const [mergeError, setMergeError] = useState<string | null>(null);

  const idCounterRef = useRef<number>(0);
  const clearVersionRef = useRef<number>(0);

  const handleFiles = async (files: File[]) => {
    setMergeError(null);
    const currentClearVersion = clearVersionRef.current;

    const entries: MergeItem[] = files.map((file) => {
      idCounterRef.current += 1;
      return {
        id: `merge-${idCounterRef.current}`,
        file,
        status: 'loading',
      };
    });

    setItems((prev) => [...prev, ...entries]);

    await Promise.all(
      entries.map(async (entry) => {
        try {
          const buffer = await entry.file.arrayBuffer();
          const doc = await PDFDocument.load(buffer);
          const pageCount = doc.getPageCount();
          if (clearVersionRef.current !== currentClearVersion) return;

          setItems((prev) =>
            prev.map((item) =>
              item.id === entry.id
                ? { ...item, status: 'ready', pageCount, error: undefined }
                : item,
            ),
          );
        } catch (err) {
          if (clearVersionRef.current !== currentClearVersion) return;
          const message = formatPdfError(err, 'Não foi possível ler este arquivo PDF.');
          setItems((prev) =>
            prev.map((item) =>
              item.id === entry.id
                ? { ...item, status: 'error', error: message }
                : item,
            ),
          );
        }
      }),
    );
  };

  const handleMove = (fromIndex: number, toIndex: number) => {
    setItems((prev) => reorderList(prev, fromIndex, toIndex));
  };

  const handleRemove = (id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
    setMergeError(null);
  };

  const handleClear = () => {
    clearVersionRef.current += 1;
    setItems([]);
    setMergeError(null);
  };

  const validItems = items.filter((item) => item.status === 'ready');
  const loadingCount = items.filter((item) => item.status === 'loading').length;
  const totalPages = validItems.reduce((acc, item) => acc + (item.pageCount ?? 0), 0);

  const handleMerge = async () => {
    if (validItems.length < 2 || merging || loadingCount > 0) return;

    setMerging(true);
    setMergeError(null);
    try {
      const merged = await PDFDocument.create();

      const copiedByDoc = [];
      for (const item of validItems) {
        const buffer = await item.file.arrayBuffer();
        const srcDoc = await PDFDocument.load(buffer);
        copiedByDoc.push(await merged.copyPages(srcDoc, srcDoc.getPageIndices()));
      }
      if (mode === 'interleave') {
        const order = interleaveOrder(
          copiedByDoc.map((pages) => pages.length),
          validItems.map((item) => reversed[item.id] ?? false),
        );
        for (const ref of order) merged.addPage(copiedByDoc[ref.doc][ref.page]);
      } else {
        for (const pages of copiedByDoc) for (const page of pages) merged.addPage(page);
      }

      const bytes = await merged.save();
      downloadBlob(pdfBytesToBlob(bytes), ensurePdfExtension(outputName));
    } catch (err) {
      setMergeError(formatPdfError(err, 'Erro ao combinar os arquivos PDF.'));
    } finally {
      setMerging(false);
    }
  };

  return (
    <div className="space-y-6">
      <DropZone
        accept="application/pdf,.pdf"
        multiple
        label="Arraste arquivos PDF aqui ou clique para selecionar"
        hint="Adicione dois ou mais PDFs para combiná-los localmente em um único documento"
        onFiles={(files) => {
          void handleFiles(files);
        }}
      />

      {items.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex-1 space-y-1.5">
              <label
                htmlFor="pdf-merge-filename"
                className="block text-sm font-medium text-slate-800 dark:text-slate-100"
              >
                Nome do arquivo de saída
              </label>
              <input
                id="pdf-merge-filename"
                type="text"
                value={outputName}
                onChange={(e) => setOutputName(e.target.value)}
                placeholder="documento-unificado.pdf"
                className="w-full max-w-sm rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleClear}
                disabled={merging}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Trash2 className="h-4 w-4" />
                Limpar
              </button>
              <button
                type="button"
                onClick={() => void handleMerge()}
                disabled={merging || loadingCount > 0 || validItems.length < 2}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FilePlus2 className="h-4 w-4" />
                {merging ? 'Unindo PDFs...' : 'Juntar e baixar PDF'}
              </button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium text-slate-800 dark:text-slate-100">Modo:</span>
            {([
              ['append', 'Um arquivo depois do outro'],
              ['interleave', 'Intercalar páginas (1ª de cada, 2ª de cada...)'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={mode === id}
                onClick={() => setMode(id)}
                className={
                  mode === id
                    ? 'rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white'
                    : 'rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }
              >
                {label}
              </button>
            ))}
          </div>
          {mode === 'interleave' && (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Útil para digitalizações frente e verso: junte o PDF das frentes com o dos versos. Se os versos saíram de trás para frente, marque &quot;Ler de trás para frente&quot; nesse arquivo.
            </p>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span>
              {validItems.length} PDF(s) válido(s) • {totalPages} página(s) no total
            </span>
            {validItems.length < 2 && (
              <span>Adicione pelo menos 2 PDFs válidos para unir.</span>
            )}
          </div>

          {mergeError && (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{mergeError}</span>
            </div>
          )}
        </div>
      )}

      {items.length > 0 && (
        <div className="space-y-3">
          {items.map((item, index) => (
            <div
              key={item.id}
              className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-xs font-semibold text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                  <FileText className="h-5 w-5" />
                </div>
                <div className="min-w-0 space-y-1">
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                    {index + 1}. {item.file.name}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span>{formatBytes(item.file.size)}</span>
                    {item.status === 'loading' && (
                      <span className="text-indigo-600 dark:text-indigo-400">
                        Lendo páginas...
                      </span>
                    )}
                    {item.status === 'ready' && item.pageCount !== undefined && (
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        {item.pageCount} {item.pageCount === 1 ? 'página' : 'páginas'}
                      </span>
                    )}
                    {mode === 'interleave' && item.status === 'ready' && (
                      <label className="inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={reversed[item.id] ?? false}
                          onChange={(e) => setReversed((prev) => ({ ...prev, [item.id]: e.target.checked }))}
                        />
                        Ler de trás para frente
                      </label>
                    )}
                  </div>
                  {item.status === 'error' && item.error && (
                    <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>{item.error}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleMove(index, index - 1)}
                  disabled={index === 0 || merging}
                  aria-label={`Mover ${item.file.name} para cima`}
                  className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-1.5 text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMove(index, index + 1)}
                  disabled={index === items.length - 1 || merging}
                  aria-label={`Mover ${item.file.name} para baixo`}
                  className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-1.5 text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleRemove(item.id)}
                  disabled={merging}
                  aria-label={`Remover ${item.file.name}`}
                  className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
