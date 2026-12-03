import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  Code,
  Download,
  RefreshCw,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { downloadAsZip, downloadBlob, formatBytes, stripExtension } from '../../utils/file';
import {
  DEFAULT_SVG_DIMENSION,
  getTargetExtension,
  MAX_CANVAS_DIMENSION,
  parseSvgDimensions,
  rasterizeSvg,
  resolveBatchFilename,
  sanitizeSvgMarkup,
} from '../../utils/image';

type SvgOutputFormat = 'image/png' | 'image/webp';
type SvgScale = 1 | 2 | 4;

interface SvgItem {
  id: string;
  name: string;
  svgText: string;
  baseWidth: number;
  baseHeight: number;
  dimsSource: 'attrs' | 'viewBox' | 'default';
  warnings: string[];
  outputWidth?: number;
  outputHeight?: number;
  outputUrl?: string;
  outputBlob?: Blob;
  outputName?: string;
  outputFormat?: SvgOutputFormat;
  status: 'processing' | 'done' | 'error';
  error?: string;
}

interface SvgRenderConfig {
  scale: SvgScale;
  format: SvgOutputFormat;
  quality: number;
  transparentBg: boolean;
  bgColor: string;
  fallbackWidth: number;
  fallbackHeight: number;
}

const SCALE_OPTIONS: SvgScale[] = [1, 2, 4];

export default function SvgToImage() {
  const [svgInput, setSvgInput] = useState<string>('');
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [scale, setScale] = useState<SvgScale>(2);
  const [format, setFormat] = useState<SvgOutputFormat>('image/png');
  const [quality, setQuality] = useState<number>(92);
  const [transparentBg, setTransparentBg] = useState<boolean>(true);
  const [bgColor, setBgColor] = useState<string>('#ffffff');
  const [fallbackWidthInput, setFallbackWidthInput] = useState<string>(
    String(DEFAULT_SVG_DIMENSION),
  );
  const [fallbackHeightInput, setFallbackHeightInput] = useState<string>(
    String(DEFAULT_SVG_DIMENSION),
  );
  const [items, setItems] = useState<SvgItem[]>([]);
  const [processing, setProcessing] = useState<boolean>(false);

  const itemsRef = useRef<SvgItem[]>([]);
  const urlsRef = useRef<Set<string>>(new Set());
  const runIdRef = useRef<number>(0);
  const idCounterRef = useRef<number>(0);

  itemsRef.current = items;

  const parseFallbackDimension = (raw: string): number => {
    const trimmed = raw.trim();
    if (!trimmed) return DEFAULT_SVG_DIMENSION;
    const parsed = Math.round(Number(trimmed));
    if (!Number.isFinite(parsed) || parsed < 1) return DEFAULT_SVG_DIMENSION;
    return Math.min(parsed, MAX_CANVAS_DIMENSION);
  };

  const fallbackWidth = parseFallbackDimension(fallbackWidthInput);
  const fallbackHeight = parseFallbackDimension(fallbackHeightInput);

  const trackUrl = (url: string): string => {
    urlsRef.current.add(url);
    return url;
  };

  const revokeUrl = (url: string | undefined): void => {
    if (url && urlsRef.current.has(url)) {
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

  const currentConfig: SvgRenderConfig = {
    scale,
    format,
    quality,
    transparentBg,
    bgColor,
    fallbackWidth,
    fallbackHeight,
  };

  const processIds = async (
    targetIds: Set<string>,
    config: SvgRenderConfig,
    seedNames: Set<string>,
  ): Promise<void> => {
    const currentRunId = ++runIdRef.current;
    setProcessing(true);

    const usedNames = new Set<string>(seedNames);
    const ext = getTargetExtension(config.format);
    const snapshot = itemsRef.current.filter((item) => targetIds.has(item.id));

    for (const item of snapshot) {
      if (runIdRef.current !== currentRunId) return;

      if (item.status === 'error' && !item.svgText) {
        continue;
      }

      try {
        const useFallback = item.dimsSource === 'default';
        const effectiveBaseW = useFallback
          ? Number.isFinite(config.fallbackWidth) && config.fallbackWidth > 0
            ? config.fallbackWidth
            : DEFAULT_SVG_DIMENSION
          : item.baseWidth;
        const effectiveBaseH = useFallback
          ? Number.isFinite(config.fallbackHeight) && config.fallbackHeight > 0
            ? config.fallbackHeight
            : DEFAULT_SVG_DIMENSION
          : item.baseHeight;

        const result = await rasterizeSvg(item.svgText, {
          scale: config.scale,
          mime: config.format,
          quality: config.format === 'image/webp' ? config.quality / 100 : undefined,
          backgroundColor: config.transparentBg ? 'transparent' : config.bgColor,
          baseWidth: useFallback ? effectiveBaseW : undefined,
          baseHeight: useFallback ? effectiveBaseH : undefined,
        });

        if (runIdRef.current !== currentRunId) return;

        const existingEntry = itemsRef.current.find((entry) => entry.id === item.id);
        if (!existingEntry) {
          continue;
        }

        const baseName = stripExtension(item.name) || 'svg';
        const outputName = resolveBatchFilename(`${baseName}@${config.scale}x`, ext, usedNames);
        const newOutputUrl = trackUrl(URL.createObjectURL(result.blob));
        revokeUrl(existingEntry.outputUrl);

        setItems((prev) => {
          if (!prev.some((entry) => entry.id === item.id)) {
            revokeUrl(newOutputUrl);
            return prev;
          }
          return prev.map((entry) =>
            entry.id === item.id
              ? {
                  ...entry,
                  baseWidth: effectiveBaseW,
                  baseHeight: effectiveBaseH,
                  outputWidth: result.width,
                  outputHeight: result.height,
                  outputUrl: newOutputUrl,
                  outputBlob: result.blob,
                  outputName,
                  outputFormat: config.format,
                  status: 'done',
                  error: undefined,
                }
              : entry,
          );
        });
      } catch (err) {
        if (runIdRef.current !== currentRunId) return;
        const existingEntry = itemsRef.current.find((entry) => entry.id === item.id);
        if (!existingEntry) {
          continue;
        }
        revokeUrl(existingEntry.outputUrl);
        const message =
          err instanceof Error ? err.message : 'Erro desconhecido ao rasterizar o SVG.';
        setItems((prev) =>
          prev.map((entry) =>
            entry.id === item.id
              ? {
                  ...entry,
                  outputUrl: undefined,
                  outputBlob: undefined,
                  outputName: undefined,
                  status: 'error',
                  error: message,
                }
              : entry,
          ),
        );
      }
    }

    if (runIdRef.current === currentRunId) {
      setProcessing(false);
    }
  };

  const buildSvgItem = (name: string, rawText: string): SvgItem => {
    idCounterRef.current += 1;
    const id = `svg-${idCounterRef.current}`;

    const sanitized = sanitizeSvgMarkup(rawText);
    if (!sanitized.valid) {
      return {
        id,
        name,
        svgText: '',
        baseWidth: 0,
        baseHeight: 0,
        dimsSource: 'default',
        warnings: [],
        status: 'error',
        error: sanitized.error ?? 'Arquivo SVG inválido.',
      };
    }

    const dims = parseSvgDimensions(sanitized.svg);
    if (!dims.valid) {
      return {
        id,
        name,
        svgText: '',
        baseWidth: 0,
        baseHeight: 0,
        dimsSource: 'default',
        warnings: sanitized.warnings,
        status: 'error',
        error: dims.error ?? 'Não foi possível ler as dimensões do SVG.',
      };
    }

    const baseW =
      dims.source === 'default' && Number.isFinite(fallbackWidth) && fallbackWidth > 0
        ? fallbackWidth
        : dims.width;
    const baseH =
      dims.source === 'default' && Number.isFinite(fallbackHeight) && fallbackHeight > 0
        ? fallbackHeight
        : dims.height;

    return {
      id,
      name,
      svgText: sanitized.svg,
      baseWidth: baseW,
      baseHeight: baseH,
      dimsSource: dims.source,
      warnings: sanitized.warnings,
      status: 'processing',
    };
  };

  const enqueueItems = (newItems: SvgItem[]) => {
    const existingDoneNames = new Set<string>();
    const pendingIds = new Set<string>();

    for (const existing of itemsRef.current) {
      if (existing.status === 'done' && existing.outputName) {
        existingDoneNames.add(existing.outputName);
      } else if (existing.status === 'processing' && existing.svgText) {
        pendingIds.add(existing.id);
      }
    }
    for (const item of newItems) {
      if (item.status === 'processing' && item.svgText) {
        pendingIds.add(item.id);
      }
    }

    const updated = [...itemsRef.current, ...newItems];
    itemsRef.current = updated;
    setItems(updated);

    if (pendingIds.size > 0) {
      void processIds(pendingIds, currentConfig, existingDoneNames);
    }
  };

  const handleSvgFiles = async (files: File[]) => {
    const prepared: SvgItem[] = [];
    for (const file of files) {
      try {
        const text = await file.text();
        prepared.push(buildSvgItem(file.name, text));
      } catch {
        idCounterRef.current += 1;
        prepared.push({
          id: `svg-${idCounterRef.current}`,
          name: file.name,
          svgText: '',
          baseWidth: 0,
          baseHeight: 0,
          dimsSource: 'default',
          warnings: [],
          status: 'error',
          error: 'Não foi possível ler o arquivo SVG.',
        });
      }
    }
    enqueueItems(prepared);
  };

  const handleAddPastedSvg = () => {
    const sanitized = sanitizeSvgMarkup(svgInput);
    if (!sanitized.valid) {
      setPasteError(sanitized.error ?? 'Markup SVG inválido.');
      return;
    }
    const dims = parseSvgDimensions(sanitized.svg);
    if (!dims.valid) {
      setPasteError(dims.error ?? 'Não foi possível determinar as dimensões do SVG.');
      return;
    }

    setFallbackWidthInput(String(fallbackWidth));
    setFallbackHeightInput(String(fallbackHeight));
    setPasteError(null);
    const nextIndex = itemsRef.current.length + 1;
    const item = buildSvgItem(`svg-colado-${nextIndex}.svg`, svgInput);
    enqueueItems([item]);
    setSvgInput('');
  };

  const handleRerasterizeAll = () => {
    const validItems = itemsRef.current.filter((item) => item.svgText.length > 0);
    if (validItems.length === 0) return;

    setFallbackWidthInput(String(fallbackWidth));
    setFallbackHeightInput(String(fallbackHeight));
    const targetIds = new Set(validItems.map((item) => item.id));
    const resetItems = itemsRef.current.map((item) => {
      if (!item.svgText) return item;
      revokeUrl(item.outputUrl);
      return {
        ...item,
        outputUrl: undefined,
        outputBlob: undefined,
        outputName: undefined,
        error: undefined,
        status: 'processing' as const,
      };
    });
    itemsRef.current = resetItems;
    setItems(resetItems);
    void processIds(targetIds, currentConfig, new Set<string>());
  };

  const handleRemove = (id: string) => {
    const target = itemsRef.current.find((item) => item.id === id);
    if (target) revokeUrl(target.outputUrl);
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
    for (const url of urlsRef.current) {
      URL.revokeObjectURL(url);
    }
    urlsRef.current.clear();
    itemsRef.current = [];
    setItems([]);
    setProcessing(false);
  };

  const doneItems = items.filter(
    (item): item is SvgItem & { outputBlob: Blob; outputName: string } =>
      item.status === 'done' && item.outputBlob !== undefined && item.outputName !== undefined,
  );

  const handleDownloadZip = async () => {
    if (doneItems.length < 2) return;
    const usedNames = new Set<string>();
    const zipEntries = doneItems.map((item) => {
      const ext = getTargetExtension(item.outputFormat ?? format);
      return {
        name: resolveBatchFilename(item.outputName, ext, usedNames),
        data: item.outputBlob,
      };
    });
    await downloadAsZip(zipEntries, 'svgs-rasterizados.zip');
  };

  return (
    <div className="space-y-6">
      <DropZone
        accept=".svg,image/svg+xml"
        multiple
        label="Arraste arquivos .svg aqui ou clique para selecionar"
        onFiles={(files) => void handleSvgFiles(files)}
      />

      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="svg-paste-input"
              className="flex items-center gap-1.5 text-sm font-medium text-slate-800 dark:text-slate-100"
            >
              <Code className="h-4 w-4 text-indigo-500" />
              Ou cole o código SVG diretamente
            </label>
          </div>
          <textarea
            id="svg-paste-input"
            rows={4}
            value={svgInput}
            onChange={(e) => {
              setSvgInput(e.target.value);
              if (pasteError) setPasteError(null);
            }}
            placeholder='<svg viewBox="0 0 100 100">...</svg>'
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
          {pasteError && (
            <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{pasteError}</span>
            </div>
          )}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleAddPastedSvg}
              disabled={!svgInput.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Code className="h-4 w-4" />
              Adicionar SVG colado
            </button>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-100">
              Escala
            </label>
            <div className="flex flex-wrap gap-2">
              {SCALE_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setScale(option)}
                  className={
                    scale === option
                      ? 'rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white'
                      : 'rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }
                >
                  {option}x
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-100">
              Formato de saída
            </label>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { value: 'image/png', label: 'PNG' },
                  { value: 'image/webp', label: 'WebP' },
                ] as const
              ).map((option) => (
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
            {format === 'image/webp' && (
              <div className="pt-1">
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                  <span className="flex items-center gap-1">
                    <Sliders className="h-3.5 w-3.5 text-indigo-500" />
                    Qualidade
                  </span>
                  <span className="font-semibold tabular-nums">{quality}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={1}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="w-full cursor-pointer accent-indigo-600"
                />
              </div>
            )}
          </div>

          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-800 dark:text-slate-100">
              Fundo
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setTransparentBg(true)}
                className={
                  transparentBg
                    ? 'rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white'
                    : 'rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }
              >
                Transparente
              </button>
              <button
                type="button"
                onClick={() => setTransparentBg(false)}
                className={
                  !transparentBg
                    ? 'rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white'
                    : 'rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }
              >
                Cor sólida
              </button>
            </div>
            {!transparentBg && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="color"
                  aria-label="Cor de fundo do SVG"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  className="h-8 w-11 cursor-pointer rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800"
                />
                <span className="font-mono text-xs uppercase text-slate-600 dark:text-slate-300">
                  {bgColor}
                </span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-medium text-slate-800 dark:text-slate-100">
              Tamanho padrão (sem viewBox)
            </span>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label
                  htmlFor="svg-fallback-w"
                  className="mb-1 block text-xs text-slate-500 dark:text-slate-400"
                >
                  Largura padrão
                </label>
                <input
                  id="svg-fallback-w"
                  type="number"
                  min={1}
                  max={MAX_CANVAS_DIMENSION}
                  value={fallbackWidthInput}
                  onChange={(e) => setFallbackWidthInput(e.target.value)}
                  onBlur={() =>
                    setFallbackWidthInput(String(parseFallbackDimension(fallbackWidthInput)))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="svg-fallback-h"
                  className="mb-1 block text-xs text-slate-500 dark:text-slate-400"
                >
                  Altura padrão
                </label>
                <input
                  id="svg-fallback-h"
                  type="number"
                  min={1}
                  max={MAX_CANVAS_DIMENSION}
                  value={fallbackHeightInput}
                  onChange={(e) => setFallbackHeightInput(e.target.value)}
                  onBlur={() =>
                    setFallbackHeightInput(String(parseFallbackDimension(fallbackHeightInput)))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
          </div>
        </div>

        {items.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {doneItems.length} de {items.length} SVG(s) rasterizado(s)
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRerasterizeAll}
                disabled={processing}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <RefreshCw className={`h-4 w-4 ${processing ? 'animate-spin' : ''}`} />
                Re-rasterizar todos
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
                {item.outputUrl ? (
                  <img
                    src={item.outputUrl}
                    alt={item.outputName ?? item.name}
                    className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 bg-slate-100 object-contain p-1 dark:border-slate-700 dark:bg-slate-800"
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-xs font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                    SVG
                  </div>
                )}

                <div className="min-w-0 space-y-1">
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                    {item.outputName ?? item.name}
                  </p>
                  {item.status !== 'error' && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span>
                        Base: {item.baseWidth} × {item.baseHeight} px
                      </span>
                      {item.outputWidth !== undefined && item.outputHeight !== undefined && (
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          Saída: {item.outputWidth} × {item.outputHeight} px
                        </span>
                      )}
                      {item.outputBlob && <span>{formatBytes(item.outputBlob.size)}</span>}
                    </div>
                  )}

                  {item.warnings.length > 0 && (
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>{item.warnings[0]}</span>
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
                    Rasterizando...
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
                  aria-label={`Remover ${item.name}`}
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
