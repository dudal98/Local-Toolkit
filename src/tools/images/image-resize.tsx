import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  Download,
  Lock,
  RefreshCw,
  Sliders,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { downloadAsZip, downloadBlob, formatBytes } from '../../utils/file';
import {
  calculateResizedDimensions,
  decodeImageSource,
  getCleanOutputMime,
  getTargetExtension,
  inferMimeFromFilename,
  MAX_CANVAS_DIMENSION,
  renderImageToBlob,
  RESIZE_PRESETS,
  resolveBatchFilename,
  type ImageOutputMime,
  type ResizePreset,
} from '../../utils/image';

type ResizeFormatOption = 'original' | ImageOutputMime;

interface ResizeItem {
  id: string;
  file: File;
  previewUrl: string;
  origWidth?: number;
  origHeight?: number;
  newWidth?: number;
  newHeight?: number;
  outputBlob?: Blob;
  outputName?: string;
  outputMime?: ImageOutputMime;
  status: 'processing' | 'done' | 'error';
  error?: string;
}

interface ResizeConfig {
  mode: 'pixels' | 'percent';
  targetWidth: number;
  targetHeight: number;
  percent: number;
  lockAspect: boolean;
  changedAxis: 'width' | 'height';
  format: ResizeFormatOption;
  quality: number;
}

function getSettingsValidationError(config: ResizeConfig, currentItems: ResizeItem[]): string | null {
  if (config.mode === 'percent') {
    if (!Number.isFinite(config.percent) || config.percent <= 0) {
      return 'A porcentagem deve ser maior que zero.';
    }
    for (const item of currentItems) {
      if (item.origWidth && item.origHeight) {
        const rawW = Math.round(item.origWidth * (config.percent / 100));
        const rawH = Math.round(item.origHeight * (config.percent / 100));
        if (rawW > MAX_CANVAS_DIMENSION || rawH > MAX_CANVAS_DIMENSION) {
          return `Dimensão máxima suportada pelo Canvas é ${MAX_CANVAS_DIMENSION} px`;
        }
      }
    }
    return null;
  }

  if (config.lockAspect) {
    const activeVal = config.changedAxis === 'height' ? config.targetHeight : config.targetWidth;
    if (!Number.isFinite(activeVal) || activeVal <= 0) {
      return 'Informe uma dimensão válida maior que zero.';
    }
    if (activeVal > MAX_CANVAS_DIMENSION) {
      return `Dimensão máxima suportada pelo Canvas é ${MAX_CANVAS_DIMENSION} px`;
    }
    for (const item of currentItems) {
      if (item.origWidth && item.origHeight) {
        const computed =
          config.changedAxis === 'height'
            ? Math.round((item.origWidth / item.origHeight) * activeVal)
            : Math.round((item.origHeight / item.origWidth) * activeVal);
        if (computed > MAX_CANVAS_DIMENSION) {
          return `Dimensão máxima suportada pelo Canvas é ${MAX_CANVAS_DIMENSION} px`;
        }
      }
    }
    return null;
  }

  if (
    !Number.isFinite(config.targetWidth) ||
    config.targetWidth <= 0 ||
    !Number.isFinite(config.targetHeight) ||
    config.targetHeight <= 0
  ) {
    return 'Informe largura e altura válidas maiores que zero.';
  }

  if (
    config.targetWidth > MAX_CANVAS_DIMENSION ||
    config.targetHeight > MAX_CANVAS_DIMENSION
  ) {
    return `Dimensão máxima suportada pelo Canvas é ${MAX_CANVAS_DIMENSION} px`;
  }

  return null;
}

export default function ImageResize() {
  const [mode, setMode] = useState<'pixels' | 'percent'>('pixels');
  const [targetWidth, setTargetWidth] = useState<number>(1280);
  const [targetHeight, setTargetHeight] = useState<number>(720);
  const [percent, setPercent] = useState<number>(50);
  const [lockAspect, setLockAspect] = useState<boolean>(true);
  const [changedAxis, setChangedAxis] = useState<'width' | 'height'>('width');
  const [format, setFormat] = useState<ResizeFormatOption>('original');
  const [quality, setQuality] = useState<number>(90);
  const [items, setItems] = useState<ResizeItem[]>([]);
  const [processing, setProcessing] = useState<boolean>(false);

  const itemsRef = useRef<ResizeItem[]>([]);
  const urlsRef = useRef<Set<string>>(new Set());
  const runIdRef = useRef<number>(0);
  const idCounterRef = useRef<number>(0);

  itemsRef.current = items;

  const currentConfig: ResizeConfig = {
    mode,
    targetWidth,
    targetHeight,
    percent,
    lockAspect,
    changedAxis,
    format,
    quality,
  };

  const validationError = getSettingsValidationError(currentConfig, items);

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

  const resolveOutputMime = (file: File, fmt: ResizeFormatOption): ImageOutputMime => {
    if (fmt !== 'original') return fmt;
    return getCleanOutputMime(file.type || inferMimeFromFilename(file.name));
  };

  const processIds = async (
    targetIds: Set<string>,
    config: ResizeConfig,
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

        const origW = decoded.width;
        const origH = decoded.height;

        const dims = calculateResizedDimensions(origW, origH, {
          mode: config.mode,
          targetWidth: config.targetWidth,
          targetHeight: config.targetHeight,
          percent: config.percent,
          lockAspect: config.lockAspect,
          changedAxis: config.changedAxis,
        });

        if (dims.error) {
          throw new Error(dims.error);
        }

        if (dims.clamped) {
          throw new Error(`Dimensão máxima suportada pelo Canvas é ${MAX_CANVAS_DIMENSION} px`);
        }

        const outMime = resolveOutputMime(item.file, config.format);
        const blob = await renderImageToBlob(decoded.source, {
          width: dims.width,
          height: dims.height,
          mime: outMime,
          quality: config.quality / 100,
          backgroundColor: outMime === 'image/jpeg' ? '#ffffff' : undefined,
        });
        if (runIdRef.current !== currentRunId) return;

        const ext = getTargetExtension(outMime);
        const outputName = resolveBatchFilename(item.file.name, ext, usedNames);

        setItems((prev) =>
          prev.map((entry) =>
            entry.id === item.id
              ? {
                  ...entry,
                  origWidth: origW,
                  origHeight: origH,
                  newWidth: dims.width,
                  newHeight: dims.height,
                  outputBlob: blob,
                  outputName,
                  outputMime: outMime,
                  status: 'done',
                  error: undefined,
                }
              : entry,
          ),
        );
      } catch (err) {
        if (runIdRef.current !== currentRunId) return;
        const message =
          err instanceof Error ? err.message : 'Erro desconhecido ao redimensionar a imagem.';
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
    const newItems: ResizeItem[] = files.map((file) => {
      idCounterRef.current += 1;
      return {
        id: `res-${idCounterRef.current}`,
        file,
        previewUrl: trackUrl(URL.createObjectURL(file)),
        status: validationError ? 'error' : 'processing',
        error: validationError ?? undefined,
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

    if (!validationError) {
      for (const item of newItems) {
        pendingIds.add(item.id);
      }
    }

    const updated = [...itemsRef.current, ...newItems];
    itemsRef.current = updated;
    setItems(updated);

    if (!validationError && pendingIds.size > 0) {
      void processIds(pendingIds, currentConfig, existingDoneNames);
    }
  };

  const handleApplyAndResize = () => {
    if (itemsRef.current.length === 0 || validationError) return;
    const allIds = new Set(itemsRef.current.map((item) => item.id));
    const resetItems = itemsRef.current.map((item) => ({
      ...item,
      outputBlob: undefined,
      outputName: undefined,
      error: undefined,
      status: 'processing' as const,
    }));
    itemsRef.current = resetItems;
    setItems(resetItems);
    void processIds(allIds, currentConfig, new Set<string>());
  };

  const firstKnownItem = items.find(
    (item) => item.origWidth !== undefined && item.origHeight !== undefined,
  );

  const handleWidthChange = (raw: string) => {
    const parsed = raw === '' ? Number.NaN : Number(raw);
    setTargetWidth(parsed);
    setChangedAxis('width');

    if (
      lockAspect &&
      firstKnownItem?.origWidth &&
      firstKnownItem?.origHeight &&
      Number.isFinite(parsed) &&
      parsed > 0
    ) {
      const linked = calculateResizedDimensions(
        firstKnownItem.origWidth,
        firstKnownItem.origHeight,
        {
          mode: 'pixels',
          targetWidth: parsed,
          lockAspect: true,
          changedAxis: 'width',
          maxDimension: Number.MAX_SAFE_INTEGER,
        },
      );
      if (!linked.error && linked.height > 0) {
        setTargetHeight(linked.height);
      }
    }
  };

  const handleHeightChange = (raw: string) => {
    const parsed = raw === '' ? Number.NaN : Number(raw);
    setTargetHeight(parsed);
    setChangedAxis('height');

    if (
      lockAspect &&
      firstKnownItem?.origWidth &&
      firstKnownItem?.origHeight &&
      Number.isFinite(parsed) &&
      parsed > 0
    ) {
      const linked = calculateResizedDimensions(
        firstKnownItem.origWidth,
        firstKnownItem.origHeight,
        {
          mode: 'pixels',
          targetHeight: parsed,
          lockAspect: true,
          changedAxis: 'height',
          maxDimension: Number.MAX_SAFE_INTEGER,
        },
      );
      if (!linked.error && linked.width > 0) {
        setTargetWidth(linked.width);
      }
    }
  };

  const handlePresetClick = (preset: ResizePreset) => {
    if (preset.mode === 'percent' && preset.percent !== undefined) {
      setMode('percent');
      setPercent(preset.percent);
      return;
    }
    if (preset.mode === 'pixels' && preset.width !== undefined && preset.height !== undefined) {
      setMode('pixels');
      setTargetWidth(preset.width);
      setTargetHeight(preset.height);
      setLockAspect(false);
      setChangedAxis('width');
    }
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

  const doneItems = items.filter(
    (item): item is ResizeItem & { outputBlob: Blob; outputName: string } =>
      item.status === 'done' && item.outputBlob !== undefined && item.outputName !== undefined,
  );

  const handleDownloadZip = async () => {
    if (doneItems.length < 2) return;
    const usedNames = new Set<string>();
    const zipEntries = doneItems.map((item) => {
      const ext = getTargetExtension(item.outputMime ?? 'image/png');
      return {
        name: resolveBatchFilename(item.outputName, ext, usedNames),
        data: item.outputBlob,
      };
    });
    await downloadAsZip(zipEntries, 'imagens-redimensionadas.zip');
  };

  return (
    <div className="space-y-6">
      <DropZone
        accept="image/png,image/jpeg,image/webp,image/svg+xml,.png,.jpg,.jpeg,.webp,.svg"
        multiple
        label="Arraste uma ou mais imagens para redimensionar"
        onFiles={handleFiles}
      />

      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setMode('pixels')}
                className={
                  mode === 'pixels'
                    ? 'rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white'
                    : 'rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }
              >
                Pixels (px)
              </button>
              <button
                type="button"
                onClick={() => setMode('percent')}
                className={
                  mode === 'percent'
                    ? 'rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white'
                    : 'rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }
              >
                Porcentagem (%)
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs text-slate-500 dark:text-slate-400">Presets:</span>
              {RESIZE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePresetClick(preset)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-400 hover:bg-indigo-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-indigo-500 dark:hover:bg-slate-700"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {mode === 'pixels' ? (
            <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
              <div className="space-y-1.5">
                <label
                  htmlFor="resize-width"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-100"
                >
                  Largura (px)
                </label>
                <input
                  id="resize-width"
                  type="number"
                  min={1}
                  max={MAX_CANVAS_DIMENSION}
                  value={Number.isFinite(targetWidth) ? targetWidth : ''}
                  onChange={(e) => handleWidthChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <button
                type="button"
                aria-label="Manter proporção"
                aria-pressed={lockAspect}
                onClick={() => setLockAspect((prev) => !prev)}
                title={lockAspect ? 'Proporção travada' : 'Proporção livre'}
                className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                  lockAspect
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/40 dark:text-indigo-300'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {lockAspect ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
                <span>{lockAspect ? 'Travada' : 'Livre'}</span>
              </button>

              <div className="space-y-1.5">
                <label
                  htmlFor="resize-height"
                  className="block text-sm font-medium text-slate-800 dark:text-slate-100"
                >
                  Altura (px)
                </label>
                <input
                  id="resize-height"
                  type="number"
                  min={1}
                  max={MAX_CANVAS_DIMENSION}
                  value={Number.isFinite(targetHeight) ? targetHeight : ''}
                  onChange={(e) => handleHeightChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
          ) : (
            <div className="max-w-xs space-y-1.5">
              <label
                htmlFor="resize-percent"
                className="block text-sm font-medium text-slate-800 dark:text-slate-100"
              >
                Escala (%)
              </label>
              <input
                id="resize-percent"
                type="number"
                min={1}
                max={1000}
                value={Number.isFinite(percent) ? percent : ''}
                onChange={(e) => setPercent(e.target.value === '' ? Number.NaN : Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          )}

          {validationError && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          <div className="grid gap-5 border-t border-slate-200 pt-4 md:grid-cols-2 dark:border-slate-800">
            <div className="space-y-2">
              <label
                htmlFor="resize-format"
                className="block text-sm font-medium text-slate-800 dark:text-slate-100"
              >
                Formato de saída
              </label>
              <select
                id="resize-format"
                value={format}
                onChange={(e) => setFormat(e.target.value as ResizeFormatOption)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="original">Manter original (PNG para SVG)</option>
                <option value="image/png">PNG</option>
                <option value="image/jpeg">JPEG</option>
                <option value="image/webp">WebP</option>
              </select>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="resize-quality"
                  className="flex items-center gap-1.5 text-sm font-medium text-slate-800 dark:text-slate-100"
                >
                  <Sliders className="h-4 w-4 text-indigo-500" />
                  Qualidade (JPEG / WebP)
                </label>
                <span className="text-xs font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                  {format === 'image/png' ? '100%' : `${quality}%`}
                </span>
              </div>
              <input
                id="resize-quality"
                type="range"
                min={10}
                max={100}
                step={1}
                value={quality}
                disabled={format === 'image/png'}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="w-full cursor-pointer accent-indigo-600 disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
          </div>
        </div>

        {items.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {doneItems.length} de {items.length} imagem(ns) redimensionada(s)
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleApplyAndResize}
                disabled={processing || validationError !== null}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <RefreshCw className={`h-4 w-4 ${processing ? 'animate-spin' : ''}`} />
                Aplicar e redimensionar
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
                    {item.origWidth !== undefined &&
                      item.origHeight !== undefined &&
                      item.newWidth !== undefined &&
                      item.newHeight !== undefined && (
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {item.origWidth} × {item.origHeight} → {item.newWidth} × {item.newHeight} px
                        </span>
                      )}
                    <span>
                      {formatBytes(item.file.size)}
                      {item.outputBlob ? ` → ${formatBytes(item.outputBlob.size)}` : ''}
                    </span>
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
                    Redimensionando...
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
