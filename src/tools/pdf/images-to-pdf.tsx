import { useEffect, useRef, useState } from 'react';
import { PDFDocument, type PDFImage } from 'pdf-lib';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  FilePlus2,
  Trash2,
  X,
} from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { downloadBlob, formatBytes } from '../../utils/file';
import {
  PDF_MARGIN_PRESETS,
  computeImagePlacement,
  formatPdfError,
  pdfBytesToBlob,
  reorderList,
  resolvePdfPageDimensions,
  transcodeImageToPngBytes,
  type PdfMarginPreset,
  type PdfPageOrientation,
  type PdfPageSizePreset,
} from '../../utils/pdf';

interface ImageEntry {
  id: string;
  file: File;
  previewUrl: string;
  error?: string;
}

const SIZE_OPTIONS: Array<{ value: PdfPageSizePreset; label: string }> = [
  { value: 'a4', label: 'A4' },
  { value: 'letter', label: 'Carta' },
  { value: 'fit', label: 'Ajustar à imagem' },
];

const ORIENTATION_OPTIONS: Array<{ value: PdfPageOrientation; label: string }> = [
  { value: 'auto', label: 'Automática' },
  { value: 'portrait', label: 'Retrato' },
  { value: 'landscape', label: 'Paisagem' },
];

const MARGIN_OPTIONS: Array<{ value: PdfMarginPreset; label: string }> = [
  { value: 'none', label: 'Sem margem' },
  { value: 'small', label: 'Pequena (20 pt)' },
  { value: 'medium', label: 'Média (40 pt)' },
];

function isPngFile(file: File): boolean {
  const mime = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  return mime === 'image/png' || name.endsWith('.png');
}

function isJpegFile(file: File): boolean {
  const mime = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  return (
    mime === 'image/jpeg' ||
    mime === 'image/jpg' ||
    name.endsWith('.jpg') ||
    name.endsWith('.jpeg')
  );
}

async function embedImageFile(pdfDoc: PDFDocument, file: File): Promise<PDFImage> {
  const rawBytes = new Uint8Array(await file.arrayBuffer());

  if (isPngFile(file)) {
    try {
      return await pdfDoc.embedPng(rawBytes);
    } catch {
      const pngBytes = await transcodeImageToPngBytes(file);
      return pdfDoc.embedPng(pngBytes);
    }
  }

  if (isJpegFile(file)) {
    try {
      return await pdfDoc.embedJpg(rawBytes);
    } catch {
      const pngBytes = await transcodeImageToPngBytes(file);
      return pdfDoc.embedPng(pngBytes);
    }
  }

  const pngBytes = await transcodeImageToPngBytes(file);
  return pdfDoc.embedPng(pngBytes);
}

export default function ImagesToPdf() {
  const [items, setItems] = useState<ImageEntry[]>([]);
  const [pageSize, setPageSize] = useState<PdfPageSizePreset>('a4');
  const [orientation, setOrientation] = useState<PdfPageOrientation>('auto');
  const [marginPreset, setMarginPreset] = useState<PdfMarginPreset>('small');
  const [generating, setGenerating] = useState<boolean>(false);
  const [progress, setProgress] = useState<{ current: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const urlsRef = useRef<Set<string>>(new Set());
  const idCounterRef = useRef<number>(0);

  const trackUrl = (url: string): string => {
    urlsRef.current.add(url);
    return url;
  };

  const revokeUrl = (url: string): void => {
    if (urlsRef.current.has(url)) {
      URL.revokeObjectURL(url);
      urlsRef.current.delete(url);
    }
  };

  useEffect(() => {
    return () => {
      for (const url of urlsRef.current) {
        URL.revokeObjectURL(url);
      }
      urlsRef.current.clear();
    };
  }, []);

  const handleFiles = (files: File[]) => {
    setError(null);
    const newEntries: ImageEntry[] = files.map((file) => {
      idCounterRef.current += 1;
      return {
        id: `img2pdf-${idCounterRef.current}`,
        file,
        previewUrl: trackUrl(URL.createObjectURL(file)),
      };
    });
    setItems((prev) => [...prev, ...newEntries]);
  };

  const handleMove = (fromIndex: number, toIndex: number) => {
    setItems((prev) => reorderList(prev, fromIndex, toIndex));
  };

  const handleRemove = (id: string) => {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        revokeUrl(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
    setError(null);
  };

  const handleClear = () => {
    setItems((prev) => {
      for (const item of prev) {
        revokeUrl(item.previewUrl);
      }
      return [];
    });
    setProgress(null);
    setError(null);
  };

  const handleGenerate = async () => {
    if (items.length === 0 || generating) return;

    setGenerating(true);
    setError(null);
    setProgress({ current: 0, total: items.length });
    setItems((prev) => prev.map((item) => ({ ...item, error: undefined })));

    const marginPt = PDF_MARGIN_PRESETS[marginPreset];

    try {
      const pdfDoc = await PDFDocument.create();

      for (let i = 0; i < items.length; i += 1) {
        const entry = items[i];
        try {
          const embedded = await embedImageFile(pdfDoc, entry.file);
          const { width: pageW, height: pageH } = resolvePdfPageDimensions(
            embedded.width,
            embedded.height,
            pageSize,
            orientation,
            marginPt,
          );
          const page = pdfDoc.addPage([pageW, pageH]);
          const placement = computeImagePlacement(
            embedded.width,
            embedded.height,
            pageW,
            pageH,
            marginPt,
          );
          page.drawImage(embedded, placement);
          setProgress({ current: i + 1, total: items.length });
        } catch (itemErr) {
          const msg = formatPdfError(
            itemErr,
            `Não foi possível processar a imagem "${entry.file.name}".`,
          );
          setItems((prev) =>
            prev.map((it) => (it.id === entry.id ? { ...it, error: msg } : it)),
          );
          throw new Error(msg);
        }
      }

      const bytes = await pdfDoc.save();
      downloadBlob(pdfBytesToBlob(bytes), 'imagens-convertidas.pdf');
    } catch (err) {
      setError(formatPdfError(err, 'Erro ao gerar o PDF a partir das imagens.'));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <DropZone
        accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/svg+xml,.png,.jpg,.jpeg,.webp,.gif,.bmp,.svg"
        multiple
        label="Arraste imagens (PNG, JPEG, WebP, GIF, BMP ou SVG) ou clique para selecionar"
        hint="Cada imagem será adicionada como uma página na ordem abaixo"
        onFiles={handleFiles}
      />

      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid gap-5 md:grid-cols-3">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-100">
              Tamanho da página
            </label>
            <div className="flex flex-wrap gap-2">
              {SIZE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setPageSize(opt.value)}
                  className={
                    pageSize === opt.value
                      ? 'rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white'
                      : 'rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-100">
              Orientação
            </label>
            <div className="flex flex-wrap gap-2">
              {ORIENTATION_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={pageSize === 'fit'}
                  onClick={() => setOrientation(opt.value)}
                  className={
                    orientation === opt.value && pageSize !== 'fit'
                      ? 'rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50'
                      : 'rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {pageSize === 'fit' && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Orientação definida automaticamente pelas dimensões da imagem.
              </p>
            )}
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-100">
              Margem
            </label>
            <div className="flex flex-wrap gap-2">
              {MARGIN_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setMarginPreset(opt.value)}
                  className={
                    marginPreset === opt.value
                      ? 'rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white'
                      : 'rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {items.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {items.length} {items.length === 1 ? 'imagem selecionada' : 'imagens selecionadas'}
              {progress && generating
                ? ` • Processando ${progress.current} de ${progress.total}...`
                : ''}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleClear}
                disabled={generating}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Trash2 className="h-4 w-4" />
                Limpar
              </button>
              <button
                type="button"
                onClick={() => void handleGenerate()}
                disabled={generating || items.length === 0}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FilePlus2 className="h-4 w-4" />
                {generating ? 'Gerando PDF...' : 'Gerar e baixar PDF'}
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {items.length > 0 && (
        <div className="space-y-3">
          {items.map((item, index) => (
            <div
              key={item.id}
              className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex min-w-0 items-center gap-3">
                <img
                  src={item.previewUrl}
                  alt={item.file.name}
                  className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 bg-slate-100 object-cover dark:border-slate-700 dark:bg-slate-800"
                />
                <div className="min-w-0 space-y-1">
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                    {index + 1}. {item.file.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {formatBytes(item.file.size)}
                  </p>
                  {item.error && (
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
                  disabled={index === 0 || generating}
                  aria-label={`Mover ${item.file.name} para cima`}
                  className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-1.5 text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMove(index, index + 1)}
                  disabled={index === items.length - 1 || generating}
                  aria-label={`Mover ${item.file.name} para baixo`}
                  className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-1.5 text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <ArrowDown className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleRemove(item.id)}
                  disabled={generating}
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
