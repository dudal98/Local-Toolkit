import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Lock, Unlock } from 'lucide-react';
import {
  ASPECT_RATIO_PRESETS,
  analyzeAspectRatio,
  scaleByAspectRatio,
} from '../../utils/utilities';

export default function AspectRatioCalculator() {
  const [width, setWidth] = useState(1920);
  const [height, setHeight] = useState(1080);
  const [lockRatio, setLockRatio] = useState(true);
  const [lockedRatioW, setLockedRatioW] = useState(16);
  const [lockedRatioH, setLockedRatioH] = useState(9);
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const analysis = useMemo(() => analyzeAspectRatio(width, height), [width, height]);

  const handleWidthChange = (nextW: number) => {
    setWidth(nextW);
    if (lockRatio && nextW > 0) {
      const scaled = scaleByAspectRatio(nextW, 'width', lockedRatioW, lockedRatioH);
      if (scaled.valid && scaled.height) {
        setHeight(scaled.height);
      }
    } else if (!lockRatio && nextW > 0 && height > 0) {
      const a = analyzeAspectRatio(nextW, height);
      if (a.valid) {
        setLockedRatioW(a.ratioW);
        setLockedRatioH(a.ratioH);
      }
    }
  };

  const handleHeightChange = (nextH: number) => {
    setHeight(nextH);
    if (lockRatio && nextH > 0) {
      const scaled = scaleByAspectRatio(nextH, 'height', lockedRatioW, lockedRatioH);
      if (scaled.valid && scaled.width) {
        setWidth(scaled.width);
      }
    } else if (!lockRatio && width > 0 && nextH > 0) {
      const a = analyzeAspectRatio(width, nextH);
      if (a.valid) {
        setLockedRatioW(a.ratioW);
        setLockedRatioH(a.ratioH);
      }
    }
  };

  const applyPreset = (presetW: number, presetH: number, ratioW: number, ratioH: number) => {
    setWidth(presetW);
    setHeight(presetH);
    setLockedRatioW(ratioW);
    setLockedRatioH(ratioH);
  };

  const handleCopyCss = async () => {
    if (!analysis.cssAspectRatio) return;
    try {
      await navigator.clipboard.writeText(analysis.cssAspectRatio);
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-4">
      {/* Presets */}
      <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
        <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Presets Populares
        </h2>
        <div className="flex flex-wrap gap-2">
          {ASPECT_RATIO_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.exampleWidth, p.exampleHeight, p.ratioW, p.ratioH)}
              aria-pressed={width === p.exampleWidth && height === p.exampleHeight}
              className={`rounded-lg px-3 py-1.5 text-xs ${width === p.exampleWidth && height === p.exampleHeight ? 'nb-btn nb-on bg-lime text-ink' : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'}`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Dimensões */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
          <div>
            <label htmlFor="ar-w" className="nb-label mb-1 block">
              Largura (px)
            </label>
            <input
              id="ar-w"
              type="number"
              min={1}
              value={width}
              onChange={(e) => handleWidthChange(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <button
            type="button"
            aria-pressed={lockRatio}
            onClick={() => {
              if (!lockRatio && analysis.valid) {
                setLockedRatioW(analysis.ratioW);
                setLockedRatioH(analysis.ratioH);
              }
              setLockRatio((v) => !v);
            }}
            className={`inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium ${
              lockRatio
                ? 'nb-btn nb-on bg-lime text-ink'
                : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
            }`}
          >
            {lockRatio ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
            {lockRatio ? `Travado (${lockedRatioW}:${lockedRatioH})` : 'Livre'}
          </button>

          <div>
            <label htmlFor="ar-h" className="nb-label mb-1 block">
              Altura (px)
            </label>
            <input
              id="ar-h"
              type="number"
              min={1}
              value={height}
              onChange={(e) => handleHeightChange(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Métricas */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <p className="text-xs text-slate-500 dark:text-slate-400">Proporção Simplificada</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
              {analysis.simplifiedRatio}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <p className="text-xs text-slate-500 dark:text-slate-400">Razão Decimal</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {analysis.decimalRatio}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <p className="text-xs text-slate-500 dark:text-slate-400">Megapixels</p>
            <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {analysis.megapixels} MP
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
            <p className="text-xs text-slate-500 dark:text-slate-400">Orientação</p>
            <p className="mt-0.5 text-lg font-bold capitalize text-slate-900 dark:text-slate-100">
              {analysis.orientation}
            </p>
          </div>
        </div>

        {/* Snippet CSS */}
        {analysis.valid && (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
            <code className="font-mono text-xs text-slate-800 dark:text-slate-200">
              {analysis.cssAspectRatio}
            </code>
            <button
              type="button"
              onClick={handleCopyCss}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copiado!' : 'Copiar CSS'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
