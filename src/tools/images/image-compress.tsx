import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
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
  calculateSavingsPercent,
  decodeImageSource,
  fitWithinMaxDimension,
  getCleanOutputMime,
  getTargetExtension,
  inferMimeFromFilename,
  MAX_CANVAS_DIMENSION,
  renderImageToBlob,
  resolveBatchFilename,
  type ImageOutputMime,
} from '../../utils/image';

type CompressOutputMode = 'auto' | 'image/webp' | 'image/jpeg';

interface CompressItem {
  id: string;
  file: File;
  previewUrl: string;
  origWidth?: number;
  origHeight?: number;
  newWidth?: number;
  newHeight?: number;
  resized?: boolean;
  outputBlob?: Blob;
  outputName?: string;
  outputMime?: ImageOutputMime;
  savingsPercent?: number;
  status: 'processing' | 'done' | 'error';
  error?: string;
}

const MAX_DIM_PRESETS: Array<{ label: string; value: number | null }> = [
  { label: 'Sem limite', value: null },
  { label: '1920 px', value: 1920 },
  { label: '1280 px', value: 1280 },
  { label: '800 px', value: 800 },
];

export default function ImageCompress() {
  const [outputMode, setOutputMode] = useState<CompressOutputMode>('auto');
  const [quality, setQuality] = useState<number>(80);
  const [maxDimension, setMaxDimension] = useState<number | null>(null);
  const [customMaxInput, setCustomMaxInput] = useState<string>('');
  const [items, setItems] = useState<CompressItem[]>([]);
  const [processing, setProcessing] = useState<boolean>(false);

  const itemsRef = useRef<CompressItem[]>([]);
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

  const resolveItemOutputMime = (file: File, mode: CompressOutputMode): 'image/webp' | 'image/jpeg' => {
    if (mode !== 'auto') return mode;
    const clean = getCleanOutputMime(file.type || inferMimeFromFilename(file.name));
    if (clean === 'image/jpeg' || clean === 'image/webp') return clean;
    return 'image/webp';
  };

  const processIds = async (
    targetIds: Set<string>,
    mode: CompressOutputMode,
    targetQuality: number,
    targetMaxDim: number | null,
    seedNames: Set<string>,
  ): Promise<void> => {
    const currentRunId = ++runIdRef.current;
    setProcessing(true);

    const usedNames = new Set<string>(seedNames);
    const snapshot = itemsRef.current.filter((item) => targetIds.has(item.id));

    for (const item of snapshot) {
      if (runIdRef.current !== currentRunId) return;

      let decoded: Awaited<ReturnType<typeof decodeImageSource>> | null = null;
      try {
        decoded = await decodeImageSource(item.file);
        if (runIdRef.current !== currentRunId) return;

        const targetMime = resolveItemOutputMime(item.file, mode);
        const fitted =
          targetMaxDim !== null && targetMaxDim > 0
            ? fitWithinMaxDimension(decoded.width, decoded.height, targetMaxDim)
            : { width: decoded.width, height: decoded.height, resized: false };

        const blob = await renderImageToBlob(decoded.source, {
          width: fitted.width,
          height: fitted.height,
          mime: targetMime,
          quality: targetQuality / 100,
          backgroundColor: targetMime === 'image/jpeg' ? '#ffffff' : undefined,
        });
        if (runIdRef.current !== currentRunId) return;

        const ext = getTargetExtension(targetMime);
        const outputName = resolveBatchFilename(item.file.name, ext, usedNames);
        const savingsPercent = calculateSavingsPercent(item.file.size, blob.size);

        setItems((prev) =>
          prev.map((entry) =>
            entry.id === item.id
              ? {
                  ...entry,
                  origWidth: decoded!.width,
                  origHeight: decoded!.height,
                  newWidth: fitted.width,
                  newHeight: fitted.height,
                  resized: fitted.resized,
                  outputBlob: blob,
                  outputName,
                  outputMime: targetMime,
                  savingsPercent,
                  status: 'done',
                  error: undefined,
                }
              : entry,
          ),
        );
      } catch (err) {
        if (runIdRef.current !== currentRunId) return;
        const message =
          err instanceof Error ? err.message : 'Erro desconhecido ao comprimir a imagem.';
        setItems((prev) =>
          prev.map((entry) =>
            entry.id === item.id
              ? {
                  ...entry,
                  outputBlob: undefined,
                  outputName: undefined,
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
    const newItems: CompressItem[] = files.map((file) => {
      idCounterRef.current += 1;
      return {
        id: `comp-${idCounterRef.current}`,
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

    void processIds(pendingIds, outputMode, quality, maxDimension, existingDoneNames);
  };

  const handleRecompressAll = () => {
    if (itemsRef.current.length === 0) return;
    const allIds = new Set(itemsRef.current.map((item) => item.id));
    const resetItems = itemsRef.current.map((item) => ({
      ...item,
      outputBlob: undefined,
      outputName: undefined,
      savingsPercent: undefined,
      error: undefined,
      status: 'processing' as const,
    }));
    itemsRef.current = resetItems;
    setItems(resetItems);
    void processIds(allIds, outputMode, quality, maxDimension, new Set<string>());
  };

  const handleRemove = (id: string) => {
    const target = itemsRef.current.find((item) => item.id === id);
    if (target) revokeUrl(target.previewUrl);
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

  const handlePresetMaxDim = (val: number | null) => {
    setMaxDimension(val);
    setCustomMaxInput(val === null ? '' : String(val));
  };

  const handleCustomMaxDimChange = (raw: string) => {
    setCustomMaxInput(raw);
    if (!raw.trim()) {
      setMaxDimension(null);
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 1) {
      setMaxDimension(null);
      return;
    }
    setMaxDimension(Math.min(Math.floor(parsed), MAX_CANVAS_DIMENSION));
  };

  const showCustomMaxDimHint =
    customMaxInput.trim() !== '' &&
    (!Number.isFinite(Number(customMaxInput)) || Number(customMaxInput) < 1);

  const doneItems = items.filter(
    (item): item is CompressItem & { outputBlob: Blob; outputName: string } =>
      item.status === 'done' && item.outputBlob !== undefined && item.outputName !== undefined,
  );

  const totalBefore = doneItems.reduce((acc, item) => acc + item.file.size, 0);
  const totalAfter = doneItems.reduce((acc, item) => acc + item.outputBlob.size, 0);
  const totalSavings = calculateSavingsPercent(totalBefore, totalAfter);

  const handleDownloadZip = async () => {
    if (doneItems.length < 2) return;
    const usedNames = new Set<string>();
    const zipEntries = doneItems.map((item) => {
      const ext = getTargetExtension(item.outputMime ?? 'image/webp');
      return {
        name: resolveBatchFilename(item.outputName, ext, usedNames),
        data: item.outputBlob,
      };
    });
    await downloadAsZip(zipEntries, 'imagens-comprimidas.zip');
  };

  return (
    <div className="space-y-6">
      <DropZone
        accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
        multiple
        label="Arraste imagens para comprimir ou clique para selecionar"
        onFiles={handleFiles}
      />

      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-100">
              Formato de compressão
            </label>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { value: 'auto', label: 'Automático' },
                  { value: 'image/webp', label: 'WebP' },
                  { value: 'image/jpeg', label: 'JPEG' },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setOutputMode(option.value)}
                  className={
                    outputMode === option.value
                      ? 'rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white'
                      : 'rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }
                >
                  {option.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              PNGs são convertidos para WebP para permitir compressão com qualidade ajustável
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="compress-quality"
                className="flex items-center gap-1.5 text-sm font-medium text-slate-800 dark:text-slate-100"
              >
                <Sliders className="h-4 w-4 text-indigo-500" />
                Qualidade
              </label>
              <span className="text-xs font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                {quality}%
              </span>
            </div>
            <input
              id="compress-quality"
              type="range"
              min={10}
              max={95}
              step={1}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
              className="w-full cursor-pointer accent-indigo-600"
            />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Valores entre 70% e 85% costumam equilibrar tamanho e nitidez.
            </p>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="compress-max-dim"
              className="block text-sm font-medium text-slate-800 dark:text-slate-100"
            >
              Dimensão máxima (opcional)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {MAX_DIM_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => handlePresetMaxDim(preset.value)}
                  className={
                    maxDimension === preset.value
                      ? 'rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white'
                      : 'rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <input
              id="compress-max-dim"
              type="number"
              min={1}
              max={MAX_CANVAS_DIMENSION}
              placeholder="Personalizado (px)"
              value={customMaxInput}
              onChange={(e) => handleCustomMaxDimChange(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            {showCustomMaxDimHint && (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                Informe um valor maior ou igual a 1 px (sem limite aplicado).
              </p>
            )}
          </div>
        </div>

        {items.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {doneItems.length} de {items.length} imagem(ns) processada(s)
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRecompressAll}
                disabled={processing}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <RefreshCw className={`h-4 w-4 ${processing ? 'animate-spin' : ''}`} />
                Recomprimir todas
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

      {doneItems.length >= 1 && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            totalSavings > 0
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
              : totalSavings === 0
                ? 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300'
                : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300'
          }`}
        >
          <div className="font-medium">
            Total: <span className="tabular-nums">{formatBytes(totalBefore)}</span> →{' '}
            <span className="tabular-nums">{formatBytes(totalAfter)}</span>
          </div>
          <div className="font-semibold tabular-nums">
            {totalSavings > 0
              ? `-${totalSavings}% (${formatBytes(totalBefore - totalAfter)} economizados)`
              : totalSavings === 0
                ? '0% (mesmo tamanho)'
                : `+${Math.abs(totalSavings)}% maior — tente reduzir a qualidade`}
          </div>
        </div>
      )}

      {items.length > 0 && (
        <div className="space-y-3">
          {items.map((item) => {
            const savings = item.savingsPercent ?? 0;
            const savedBytes =
              item.outputBlob !== undefined ? item.file.size - item.outputBlob.size : 0;

            return (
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
                      {item.origWidth !== undefined && item.origHeight !== undefined && (
                        <span>
                          {item.resized &&
                          item.newWidth !== undefined &&
                          item.newHeight !== undefined
                            ? `${item.origWidth}×${item.origHeight} → ${item.newWidth}×${item.newHeight} px`
                            : `${item.origWidth} × ${item.origHeight} px`}
                        </span>
                      )}
                      <span>
                        {formatBytes(item.file.size)}
                        {item.outputBlob ? ` → ${formatBytes(item.outputBlob.size)}` : ''}
                      </span>
                    </div>

                    {item.status === 'done' && item.outputBlob && (
                      <div>
                        {savings > 0 ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                            -{savings}% ({formatBytes(savedBytes)} economizados)
                          </span>
                        ) : savings === 0 ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            0% (mesmo tamanho)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            +{Math.abs(savings)}% maior — tente reduzir a qualidade
                          </span>
                        )}
                      </div>
                    )}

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
                      Comprimindo...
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
            );
          })}
        </div>
      )}
    </div>
  );
}
