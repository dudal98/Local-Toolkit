import { useEffect, useMemo, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { CanvasView } from '../../components/CanvasView';
import { CheckboxField, ChipGroup, ErrorNote, Panel } from '../../components/ui';
import { get2d, loadImageToCanvas, pixelsToCanvas, type LoadedImage } from '../../utils/canvas';
import { clippingOverlay, computeHistogram, type HistogramData } from '../../utils/image-histogram';

type ChannelMode = 'all' | 'luma' | 'r' | 'g' | 'b';

function HistogramSvg({ data, mode }: { data: HistogramData; mode: ChannelMode }) {
  const W = 512;
  const H = 180;

  const pathFor = (bins: Uint32Array, maxVal: number) => {
    const pts: string[] = [`M 0 ${H}`];
    for (let i = 0; i < 256; i++) {
      const x = i * 2;
      const y = H - Math.round((bins[i] / maxVal) * (H - 10));
      pts.push(`L ${x} ${y}`);
    }
    pts.push(`L ${W} ${H} Z`);
    return pts.join(' ');
  };

  let maxVal = 1;
  const check = (bins: Uint32Array) => {
    // Ignora os extremos 0 e 255 no cálculo da escala se forem muito maiores que o resto, ou usa max geral suavizado.
    for (let i = 1; i < 255; i++) if (bins[i] > maxVal) maxVal = bins[i];
    maxVal = Math.max(maxVal, bins[0], bins[255]);
  };
  if (mode === 'all') {
    check(data.r);
    check(data.g);
    check(data.b);
  } else {
    check(data[mode]);
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-48 w-full rounded-lg border border-slate-200 bg-slate-950 dark:border-slate-800">
      {(mode === 'all' || mode === 'r') && <path d={pathFor(data.r, maxVal)} fill="rgba(239, 68, 68, 0.45)" stroke="#ef4444" strokeWidth="1" />}
      {(mode === 'all' || mode === 'g') && <path d={pathFor(data.g, maxVal)} fill="rgba(34, 197, 94, 0.45)" stroke="#22c55e" strokeWidth="1" />}
      {(mode === 'all' || mode === 'b') && <path d={pathFor(data.b, maxVal)} fill="rgba(59, 130, 246, 0.45)" stroke="#3b82f6" strokeWidth="1" />}
      {mode === 'luma' && <path d={pathFor(data.luma, maxVal)} fill="rgba(226, 232, 240, 0.6)" stroke="#f8fafc" strokeWidth="1.5" />}
    </svg>
  );
}

export default function ImageHistogram() {
  const [img, setImg] = useState<LoadedImage | null>(null);
  const [hist, setHist] = useState<HistogramData | null>(null);
  const [mode, setMode] = useState<ChannelMode>('all');
  const [showClip, setShowClip] = useState(false);
  const [clipCanvas, setClipCanvas] = useState<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFiles = async (files: File[]) => {
    setError(null);
    try {
      const loaded = await loadImageToCanvas(files[0]);
      setImg(loaded);
      const px = get2d(loaded.canvas).getImageData(0, 0, loaded.width, loaded.height);
      setHist(computeHistogram(px));
    } catch {
      setError('Não foi possível abrir a imagem.');
    }
  };

  useEffect(() => {
    if (!img || !showClip) {
      setClipCanvas(null);
      return;
    }
    const px = get2d(img.canvas).getImageData(0, 0, img.width, img.height);
    const over = clippingOverlay(px);
    setClipCanvas(pixelsToCanvas(over.data, over.width, over.height));
  }, [img, showClip]);

  const meanHex = useMemo(
    () => (hist ? `#${hist.meanRgb.map((v) => v.toString(16).padStart(2, '0')).join('')}` : '#000000'),
    [hist],
  );

  return (
    <div className="space-y-4">
      <DropZone accept="image/*" multiple={false} label="Arraste uma imagem para analisar o histograma RGB e exposição" onFiles={handleFiles} />
      <ErrorNote message={error} />

      {img && hist && (
        <>
          <Panel title="Histograma">
            <div className="space-y-3">
              <ChipGroup
                value={mode}
                onChange={setMode}
                options={[
                  { id: 'all', label: 'RGB combinado' },
                  { id: 'luma', label: 'Luminância' },
                  { id: 'r', label: 'Vermelho (R)' },
                  { id: 'g', label: 'Verde (G)' },
                  { id: 'b', label: 'Azul (B)' },
                ]}
              />
              <HistogramSvg data={hist} mode={mode} />
              <div className="grid gap-3 text-sm sm:grid-cols-4">
                <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                  <span className="block text-xs text-slate-500">Brilho médio</span>
                  <span className="font-medium tabular-nums">{hist.meanLuma} / 255</span>
                </div>
                <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                  <span className="block text-xs text-slate-500">Sombras no limite (≤2)</span>
                  <span className="font-medium tabular-nums text-blue-600 dark:text-blue-400">{hist.shadowClipPct}%</span>
                </div>
                <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                  <span className="block text-xs text-slate-500">Altas luzes estouradas (≥253)</span>
                  <span className="font-medium tabular-nums text-red-600 dark:text-red-400">{hist.highlightClipPct}%</span>
                </div>
                <div className="flex items-center gap-2 rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                  <span className="h-6 w-6 shrink-0 rounded border border-slate-300" style={{ backgroundColor: meanHex }} />
                  <div>
                    <span className="block text-xs text-slate-500">Cor média</span>
                    <span className="font-mono text-xs">{meanHex}</span>
                  </div>
                </div>
              </div>
            </div>
          </Panel>

          <Panel title={`Imagem (${img.width}×${img.height})`}>
            <div className="mb-3">
              <CheckboxField label="Destacar áreas estouradas (vermelho = branco estourado, azul = preto no limite)" checked={showClip} onChange={setShowClip} />
            </div>
            <CanvasView canvas={showClip && clipCanvas ? clipCanvas : img.canvas} label="Prévia da exposição" />
          </Panel>
        </>
      )}
    </div>
  );
}
