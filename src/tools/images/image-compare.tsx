import { useEffect, useMemo, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { CanvasView } from '../../components/CanvasView';
import { ChipGroup, DownloadButton, ErrorNote, Panel, RangeField } from '../../components/ui';
import { StatCard, StatGrid } from '../../components/calc-ui';
import { canvasToBlob, createCanvas, get2d, loadImageToCanvas, pixelsToCanvas, type LoadedImage } from '../../utils/canvas';
import { downloadBlob } from '../../utils/file';
import { diffImages } from '../../utils/image-tools';
import { locale } from '../../i18n';

type View = 'slider' | 'diff' | 'side' | 'blink';

/** Redimensiona B para o tamanho de A, para as comparações pixel a pixel. */
function matchSize(img: LoadedImage, w: number, h: number): HTMLCanvasElement {
  if (img.width === w && img.height === h) return img.canvas;
  const c = createCanvas(w, h);
  const ctx = get2d(c);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img.canvas, 0, 0, w, h);
  return c;
}

export default function ImageCompare() {
  const [a, setA] = useState<LoadedImage | null>(null);
  const [b, setB] = useState<LoadedImage | null>(null);
  const [view, setView] = useState<View>('slider');
  const [pos, setPos] = useState(50);
  const [threshold, setThreshold] = useState(16);
  const [showB, setShowB] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [urls, setUrls] = useState<{ a: string; b: string } | null>(null);

  const load = async (f: File | undefined, set: (i: LoadedImage) => void) => {
    if (!f) return;
    try {
      set(await loadImageToCanvas(f));
      setError(null);
    } catch {
      setError(`Não foi possível abrir ${f.name}.`);
    }
  };

  const bMatched = useMemo(() => (a && b ? matchSize(b, a.width, a.height) : null), [a, b]);

  useEffect(() => {
    if (!a || !bMatched) {
      setUrls(null);
      return;
    }
    setUrls({ a: a.canvas.toDataURL('image/png'), b: bMatched.toDataURL('image/png') });
  }, [a, bMatched]);

  const diff = useMemo(() => {
    if (!a || !bMatched) return null;
    const da = get2d(a.canvas).getImageData(0, 0, a.width, a.height);
    const db = get2d(bMatched).getImageData(0, 0, a.width, a.height);
    const r = diffImages(da, db, threshold);
    const c = pixelsToCanvas(r.diff.data, a.width, a.height);
    const ctx = get2d(c);
    if (r.bounds) {
      ctx.strokeStyle = '#ff0050';
      ctx.lineWidth = Math.max(2, Math.round(a.width / 400));
      ctx.strokeRect(r.bounds.x - 4, r.bounds.y - 4, r.bounds.width + 8, r.bounds.height + 8);
    }
    return { ...r, canvas: c };
  }, [a, bMatched, threshold]);

  useEffect(() => {
    if (view !== 'blink') return;
    const t = window.setInterval(() => setShowB((v) => !v), 700);
    return () => window.clearInterval(t);
  }, [view]);

  const resized = a && b && (a.width !== b.width || a.height !== b.height);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <DropZone accept="image/*" multiple={false} label={a ? `A: ${a.name}` : 'Imagem A (antes)'} hint={a ? `${a.width} × ${a.height} px · clique para trocar` : 'Arraste ou clique'} onFiles={(f) => load(f[0], setA)} />
        <DropZone accept="image/*" multiple={false} label={b ? `B: ${b.name}` : 'Imagem B (depois)'} hint={b ? `${b.width} × ${b.height} px · clique para trocar` : 'Arraste ou clique'} onFiles={(f) => load(f[0], setB)} />
      </div>
      <ErrorNote message={error} />
      {resized && <p className="text-sm text-amber-700 dark:text-amber-400">As imagens têm tamanhos diferentes: B foi redimensionada para {a!.width} × {a!.height} px para comparar.</p>}
      {a && b && urls && diff && (
        <>
          <ChipGroup
            value={view}
            onChange={setView}
            options={[
              { id: 'slider', label: 'Deslizante' },
              { id: 'diff', label: 'Diferença' },
              { id: 'side', label: 'Lado a lado' },
              { id: 'blink', label: 'Piscar' },
            ]}
          />
          <Panel>
            {view === 'slider' && (
              <>
                <div className="relative mx-auto w-fit max-w-full select-none overflow-hidden rounded-lg">
                  <img src={urls.b} alt="Imagem B" className="block max-h-[520px] max-w-full" draggable={false} />
                  <img src={urls.a} alt="Imagem A" className="absolute inset-0 block h-full w-full" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} draggable={false} />
                  <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.4)]" style={{ left: `${pos}%` }} />
                  <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-xs text-white">A</span>
                  <span className="absolute right-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-xs text-white">B</span>
                </div>
                <div className="mx-auto mt-3 max-w-md">
                  <RangeField label="Posição da divisória" value={pos} min={0} max={100} unit="%" onChange={setPos} />
                </div>
              </>
            )}
            {view === 'diff' && (
              <>
                <CanvasView canvas={diff.canvas} checker={false} label="Mapa de diferenças" />
                <div className="mx-auto mt-3 max-w-md">
                  <RangeField label="Sensibilidade (ignora variações até)" value={threshold} min={0} max={128} onChange={setThreshold} />
                </div>
                <div className="mt-3">
                  <DownloadButton onClick={async () => downloadBlob(await canvasToBlob(diff.canvas), 'diferencas.png')}>Baixar mapa de diferenças</DownloadButton>
                </div>
              </>
            )}
            {view === 'side' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <figure>
                  <img src={urls.a} alt="Imagem A" className="mx-auto max-h-[480px] max-w-full rounded" />
                  <figcaption className="mt-1 text-center text-xs text-slate-500">A · {a.name}</figcaption>
                </figure>
                <figure>
                  <img src={urls.b} alt="Imagem B" className="mx-auto max-h-[480px] max-w-full rounded" />
                  <figcaption className="mt-1 text-center text-xs text-slate-500">B · {b.name}</figcaption>
                </figure>
              </div>
            )}
            {view === 'blink' && (
              <div className="relative mx-auto w-fit max-w-full">
                <img src={showB ? urls.b : urls.a} alt={showB ? 'Imagem B' : 'Imagem A'} className="block max-h-[520px] max-w-full rounded" />
                <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-xs text-white">{showB ? 'B' : 'A'}</span>
              </div>
            )}
          </Panel>
          <StatGrid>
            <StatCard label="Pixels diferentes" value={diff.changedPixels.toLocaleString(locale())} hint={`de ${diff.totalPixels.toLocaleString(locale())}`} />
            <StatCard label="Área alterada" value={`${diff.percent.toFixed(2).replace('.', ',')}%`} highlight />
            <StatCard label="Região com mudanças" value={diff.bounds ? `${diff.bounds.width} × ${diff.bounds.height} px` : 'Nenhuma'} hint={diff.bounds ? `a partir de (${diff.bounds.x}, ${diff.bounds.y})` : undefined} />
          </StatGrid>
        </>
      )}
    </div>
  );
}
