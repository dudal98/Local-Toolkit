import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  Download,
  RefreshCw,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { downloadAsZip, downloadBlob, formatBytes } from '../../utils/file';
import {
  decodeImageSource,
  getTargetExtension,
  renderImageToBlob,
  resolveBatchFilename,
  type ImageOutputMime,
} from '../../utils/image';

interface ConvertItem {
  id: string;
  file: File;
  previewUrl: string;
  width?: number;
  height?: number;
  outputBlob?: Blob;
  outputName?: string;
  outputMime?: ImageOutputMime;
  status: 'processing' | 'done' | 'error';
  error?: string;
}

const FORMAT_OPTIONS: Array<{ value: ImageOutputMime; label: string }> = [
  { value: 'image/webp', label: 'WebP' },
  { value: 'image/png', label: 'PNG' },
  { value: 'image/jpeg', label: 'JPEG' },
];

export default function ImageConvert() {
  const [format, setFormat] = useState<ImageOutputMime>('image/webp');
  const [quality, setQuality] = useState<number>(90);
  const [matteColor, setMatteColor] = useState<string>('#ffffff');
  const [items, setItems] = useState<ConvertItem[]>([]);
  const [processing, setProcessing] = useState<boolean>(false);

  const itemsRef = useRef<ConvertItem[]>([]);
  const urlsRef = useRef<Set<string>>(new Set());
  const runIdRef = useRef<number>(0);
  const idCounterRef = useRef<number>(0);

  itemsRef.current = items;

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
      runIdRef.current += 1;
      for (const url of urlsRef.current) {
        URL.revokeObjectURL(url);
      }
      urlsRef.current.clear();
    };
  }, []);

  const processIds = async (
    targetIds: Set<string>,
    targetFormat: ImageOutputMime,
    targetQuality: number,
    targetMatte: string,
    seedNames: Set<string>,
  ): Promise<void> => {
    const currentRunId = ++runIdRef.current;
    setProcessing(true);

    const usedNames = new Set<string>(seedNames);
    const targetExt = getTargetExtension(targetFormat);
    const snapshot = itemsRef.current.filter((item) => targetIds.has(item.id));

    for (const item of snapshot) {
      if (runIdRef.current !== currentRunId) return;

      let decoded: Awaited<ReturnType<typeof decodeImageSource>> | null = null;
      try {
        decoded = await decodeImageSource(item.file);
        if (runIdRef.current !== currentRunId) return;

        const blob = await renderImageToBlob(decoded.source, {
          width: decoded.width,
          height: decoded.height,
          mime: targetFormat,
          quality: targetQuality / 100,
          backgroundColor: targetFormat === 'image/jpeg' ? targetMatte : undefined,
        });
        if (runIdRef.current !== currentRunId) return;

        const outputName = resolveBatchFilename(item.file.name, targetExt, usedNames);
        const width = decoded.width;
        const height = decoded.height;

        setItems((prev) =>
          prev.map((entry) =>
            entry.id === item.id
              ? {
                  ...entry,
                  width,
                  height,
                  outputBlob: blob,
                  outputName,
                  outputMime: targetFormat,
                  status: 'done',
                  error: undefined,
                }
              : entry,
          ),
        );
      } catch (err) {
        if (runIdRef.current !== currentRunId) return;
        const message =
          err instanceof Error ? err.message : 'Erro desconhecido ao converter a imagem.';
        setItems((prev) =>
          prev.map((entry) =>
            entry.id === item.id
              ? {
                  ...entry,
                  outputBlob: undefined,
                  outputName: undefined,
                  outputMime: undefined,
                  status: 'error',
                  error: message,
                }
              : entry,
          ),
        );
      } finally {
        decoded?.release();
      }
    }

    if (runIdRef.current === currentRunId) {
      setProcessing(false);
    }
  };

  const handleFiles = (files: File[]) => {
    const newItems: ConvertItem[] = files.map((file) => {
      idCounterRef.current += 1;
      return {
        id: `conv-${idCounterRef.current}`,
        file,
        previewUrl: trackUrl(URL.createObjectURL(file)),
        status: 'processing',
      };
    });

    const existingDoneNames = new Set<string>();
    const pendingIds = new Set<string>();

    for (const existing of itemsRef.current) {
      if (existing.status === 'done' && existing.outputName) {
        existingDoneNames.add(existing.outputName);
      } else if (existing.status === 'processing') {
        pendingIds.add(existing.id);
      }
    }
    for (const item of newItems) {
      pendingIds.add(item.id);
    }

    const updated = [...itemsRef.current, ...newItems];
    itemsRef.current = updated;
    setItems(updated);

    void processIds(pendingIds, format, quality, matteColor, existingDoneNames);
  };

  const handleReconvertAll = () => {
    if (itemsRef.current.length === 0) return;
    const allIds = new Set(itemsRef.current.map((item) => item.id));
    const resetItems = itemsRef.current.map((item) => ({
      ...item,
      outputBlob: undefined,
      outputName: undefined,
      outputMime: undefined,
      error: undefined,
      status: 'processing' as const,
    }));
    itemsRef.current = resetItems;
    setItems(resetItems);
    void processIds(allIds, format, quality, matteColor, new Set<string>());
  };

  const handleRemove = (id: string) => {
    const target = itemsRef.current.find((item) => item.id === id);
    if (target) {
      revokeUrl(target.previewUrl);
    }
    const remaining = itemsRef.current.filter((item) => item.id !== id);
    itemsRef.current = remaining;
    setItems(remaining);
    if (remaining.length === 0) {
      runIdRef.current += 1;
      setProcessing(false);
    }
  };

  const handleClear = () => {
    runIdRef.current += 1;
    for (const item of itemsRef.current) {
      revokeUrl(item.previewUrl);
    }
    itemsRef.current = [];
    setItems([]);
    setProcessing(false);
  };

  const doneItems = items.filter(
    (item): item is ConvertItem & { outputBlob: Blob; outputName: string } =>
      item.status === 'done' && item.outputBlob !== undefined && item.outputName !== undefined,
  );

  const handleDownloadZip = async () => {
    if (doneItems.length < 2) return;
    const usedNames = new Set<string>();
    const zipEntries = doneItems.map((item) => {
      const ext = getTargetExtension(item.outputMime ?? format);
      return {
        name: resolveBatchFilename(item.outputName, ext, usedNames),
        data: item.outputBlob,
      };
    });
    await downloadAsZip(zipEntries, 'imagens-convertidas.zip');
  };

  return (
    <div className="space-y-6">
      <DropZone
        accept="image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg"
        multiple
        label="Arraste imagens (PNG, JPEG, WebP ou SVG) ou clique para selecionar"
        onFiles={handleFiles}
      />

      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-100">
              Formato de saída
            </label>
            <div className="flex flex-wrap gap-2">
              {FORMAT_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setFormat(option.value)}
                  className={
                    format === option.value
                      ? 'rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white'
                      : 'rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="convert-quality"
                className="flex items-center gap-1.5 text-sm font-medium text-slate-800 dark:text-slate-100"
              >
                <Sliders className="h-4 w-4 text-indigo-500" />
                Qualidade
              </label>
              <span className="text-xs font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                {format === 'image/png' ? '100%' : `${quality}%`}
              </span>
            </div>
            <input
              id="convert-quality"
              type="range"
              min={10}
              max={100}
              step={1}
              value={quality}
              disabled={format === 'image/png'}
              onChange={(e) => setQuality(Number(e.target.value))}
              className="w-full cursor-pointer accent-indigo-600 disabled:cursor-not-allowed disabled:opacity-50"
            />
            {format === 'image/png' && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                PNG é sem perdas (qualidade ignorada)
              </p>
            )}
          </div>

          {format === 'image/jpeg' && (
            <div className="space-y-2">
              <label
                htmlFor="convert-matte"
                className="block text-sm font-medium text-slate-800 dark:text-slate-100"
              >
                Cor de fundo (transparência → JPEG)
              </label>
              <div className="flex items-center gap-3">
                <input
                  id="convert-matte"
                  type="color"
                  value={matteColor}
                  onChange={(e) => setMatteColor(e.target.value)}
                  className="h-9 w-12 cursor-pointer rounded-lg border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800"
                />
                <span className="font-mono text-xs uppercase text-slate-600 dark:text-slate-300">
                  {matteColor}
                </span>
              </div>
            </div>
          )}
        </div>

        {items.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {doneItems.length} de {items.length} arquivo(s) convertido(s)
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleReconvertAll}
                disabled={processing}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <RefreshCw className={`h-4 w-4 ${processing ? 'animate-spin' : ''}`} />
                Reconverter todas
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadZip()}
                disabled={processing || doneItems.length < 2}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Archive className="h-4 w-4" />
                Baixar tudo (.zip)
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Trash2 className="h-4 w-4" />
                Limpar
              </button>
            </div>
          </div>
        )}
      </div>

      {items.length > 0 && (
        <div className="space-y-3">
          {items.map((item) => (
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
                    {item.outputName ?? item.file.name}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    <span>Original: {formatBytes(item.file.size)}</span>
                    {item.outputBlob && (
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        Convertido: {formatBytes(item.outputBlob.size)}
                      </span>
                    )}
                    {item.width !== undefined && item.height !== undefined && (
                      <span>
                        {item.width} × {item.height} px
                      </span>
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

              <div className="flex shrink-0 items-center gap-2">
                {item.status === 'processing' && (
                  <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                    Processando...
                  </span>
                )}
                {item.status === 'done' && item.outputBlob && item.outputName && (
                  <button
                    type="button"
                    onClick={() => downloadBlob(item.outputBlob!, item.outputName!)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Baixar
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleRemove(item.id)}
                  aria-label={`Remover ${item.file.name}`}
                  className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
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
