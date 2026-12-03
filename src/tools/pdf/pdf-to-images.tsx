import { useMemo, useRef, useState } from 'react';
import { AlertCircle, Archive, FileText, Trash2 } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { downloadAsZip, formatBytes, stripExtension } from '../../utils/file';
import {
  MAX_CANVAS_DIMENSION,
  formatPageFilename,
  formatPdfError,
  loadPdfJs,
  parsePageRanges,
} from '../../utils/pdf';

type OutputFormat = 'png' | 'jpeg' | 'webp';
const FORMAT_INFO: Record<OutputFormat, { label: string; mime: string; ext: string; lossy: boolean }> = {
  png: { label: 'PNG', mime: 'image/png', ext: 'png', lossy: false },
  jpeg: { label: 'JPEG', mime: 'image/jpeg', ext: 'jpg', lossy: true },
  webp: { label: 'WebP', mime: 'image/webp', ext: 'webp', lossy: true },
};
const SCALES = [1, 1.5, 2, 3] as const;

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Falha ao gerar a imagem da página.'))),
      type,
      quality,
    );
  });
}

export default function PdfToImages() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [format, setFormat] = useState<OutputFormat>('png');
  const [scale, setScale] = useState<number>(2);
  const [quality, setQuality] = useState(0.9);
  const [rangeExpr, setRangeExpr] = useState('');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const loadVersionRef = useRef(0);

  const handleFiles = async (files: File[]) => {
    const selected = files[0];
    if (!selected) return;
    const version = ++loadVersionRef.current;
    setError(null);
    setProgress(null);
    try {
      const pdfjs = await loadPdfJs();
      const data = new Uint8Array(await selected.arrayBuffer());
      const doc = await pdfjs.getDocument({ data }).promise;
      const count = doc.numPages;
      await doc.destroy();
      if (loadVersionRef.current !== version) return;
      setFile(selected);
      setPageCount(count);
      setRangeExpr(count === 1 ? '1' : `1-${count}`);
    } catch (err) {
      if (loadVersionRef.current !== version) return;
      setFile(null);
      setPageCount(0);
      setError(formatPdfError(err, 'Não foi possível ler o arquivo PDF.'));
    }
  };

  const rangeValidation = useMemo(
    () => (file && pageCount > 0 ? parsePageRanges(rangeExpr, pageCount) : null),
    [file, pageCount, rangeExpr],
  );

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
    if (!file || processing || !rangeValidation?.valid) return;
    const pages = rangeValidation.pages;
    setProcessing(true);
    setError(null);
    setProgress({ current: 0, total: pages.length });
    try {
      const pdfjs = await loadPdfJs();
      const data = new Uint8Array(await file.arrayBuffer());
      const doc = await pdfjs.getDocument({ data }).promise;
      const base = stripExtension(file.name) || 'documento';
      const { mime, ext, lossy } = FORMAT_INFO[format];
      const items: Array<{ name: string; data: Blob }> = [];
      try {
        for (let i = 0; i < pages.length; i += 1) {
          const pageNum = pages[i];
          const page = await doc.getPage(pageNum);
          let viewport = page.getViewport({ scale });
          const longest = Math.max(viewport.width, viewport.height);
          if (longest > MAX_CANVAS_DIMENSION) {
            viewport = page.getViewport({ scale: (scale * MAX_CANVAS_DIMENSION) / longest });
          }
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('Canvas 2D indisponível neste navegador.');
          if (lossy) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }
          await page.render({ canvasContext: ctx, viewport }).promise;
          const blob = await canvasToBlob(canvas, mime, lossy ? quality : undefined);
          // Navegadores sem codificador WebP devolvem PNG em silêncio.
          if (blob.type !== mime) throw new Error(`Este navegador não consegue gerar ${FORMAT_INFO[format].label}. Escolha PNG ou JPEG.`);
          canvas.width = 0;
          canvas.height = 0;
          page.cleanup();
          items.push({ name: formatPageFilename(base, pageNum, pageCount, ext), data: blob });
          setProgress({ current: i + 1, total: pages.length });
        }
      } finally {
        await doc.destroy();
      }
      await downloadAsZip(items, `${base}-imagens.zip`);
    } catch (err) {
      setError(formatPdfError(err, 'Erro ao converter páginas do PDF em imagens.'));
    } finally {
      setProcessing(false);
    }
  };

  const btn = (active: boolean) =>
    active
      ? 'rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white'
      : 'rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700';

  return (
    <div className="space-y-6">
      <DropZone
        accept="application/pdf,.pdf"
        multiple={false}
        label="Arraste um arquivo PDF aqui ou clique para selecionar"
        hint="Cada página será renderizada localmente em PNG, JPEG ou WebP e baixada em um .zip"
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
                <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{file.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {formatBytes(file.size)} • {pageCount} {pageCount === 1 ? 'página' : 'páginas'}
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

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <span className="block text-sm font-medium text-slate-800 dark:text-slate-100">Formato</span>
              <div className="flex gap-2">
                {(Object.keys(FORMAT_INFO) as OutputFormat[]).map((id) => (
                  <button key={id} type="button" className={btn(format === id)} onClick={() => setFormat(id)}>
                    {FORMAT_INFO[id].label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <span className="block text-sm font-medium text-slate-800 dark:text-slate-100">Escala</span>
              <div className="flex gap-2">
                {SCALES.map((s) => (
                  <button key={s} type="button" className={btn(scale === s)} onClick={() => setScale(s)}>
                    {s}x
                  </button>
                ))}
              </div>
            </div>
          </div>

          {FORMAT_INFO[format].lossy && (
            <div className="space-y-2">
              <label htmlFor="pdf-img-quality" className="block text-sm font-medium text-slate-800 dark:text-slate-100">
                Qualidade {FORMAT_INFO[format].label}: {Math.round(quality * 100)}%
              </label>
              <input
                id="pdf-img-quality"
                type="range"
                min={0.4}
                max={1}
                step={0.05}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="w-full max-w-md"
              />
            </div>
          )}

          <div className="space-y-2">
            <label htmlFor="pdf-img-range" className="block text-sm font-medium text-slate-800 dark:text-slate-100">
              Páginas (1 a {pageCount})
            </label>
            <input
              id="pdf-img-range"
              type="text"
              value={rangeExpr}
              onChange={(e) => {
                setRangeExpr(e.target.value);
                setError(null);
              }}
              placeholder="Ex: 1-3, 5"
              className="w-full max-w-md rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            {rangeValidation && !rangeValidation.valid && rangeValidation.error && (
              <p className="text-xs text-rose-600 dark:text-rose-400">{rangeValidation.error}</p>
            )}
          </div>

          {progress && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span>Renderizando páginas...</span>
                <span className="tabular-nums">
                  {progress.current} de {progress.total}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <div
                  className="h-full bg-indigo-600 transition-all"
                  style={{ width: `${Math.round((progress.current / Math.max(1, progress.total)) * 100)}%` }}
                />
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleExecute()}
            disabled={processing || !(rangeValidation?.valid ?? false)}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Archive className="h-4 w-4" />
            {processing ? 'Processando...' : 'Converter e baixar (.zip)'}
          </button>
        </div>
      )}
    </div>
  );
}
