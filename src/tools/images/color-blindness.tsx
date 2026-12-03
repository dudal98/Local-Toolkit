import { useEffect, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { CanvasView } from '../../components/CanvasView';
import { ChipGroup, DownloadButton, ErrorNote, Panel } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d, loadImageToCanvas, pixelsToCanvas, type LoadedImage } from '../../utils/canvas';
import { downloadBlob, stripExtension } from '../../utils/file';
import { simulateVision, VISION_TYPES, type VisionType } from '../../utils/image-tools';

const MAX_SIDE = 1600;

export default function ColorBlindness() {
  const [img, setImg] = useState<LoadedImage | null>(null);
  const [view, setView] = useState<'grid' | VisionType>('grid');
  const [canvases, setCanvases] = useState<Partial<Record<VisionType, HTMLCanvasElement>>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!img) return;
    // Reduz fotos grandes: a simulação roda pixel a pixel para 8 tipos.
    const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    const w = Math.round(img.width * scale);
    const h = Math.round(img.height * scale);
    const base = createCanvas(w, h);
    get2d(base).drawImage(img.canvas, 0, 0, w, h);
    const data = get2d(base).getImageData(0, 0, w, h);
    const out: Partial<Record<VisionType, HTMLCanvasElement>> = {};
    for (const v of VISION_TYPES) {
      const sim = simulateVision(data, v.id);
      out[v.id] = pixelsToCanvas(sim.data, w, h);
    }
    setCanvases(out);
  }, [img]);

  const one = view !== 'grid' ? canvases[view] : undefined;
  const info = VISION_TYPES.find((v) => v.id === view);

  return (
    <div className="space-y-4">
      <DropZone
        accept="image/*"
        multiple={false}
        label={img ? `${img.name} · clique para trocar` : 'Arraste uma imagem, print de tela ou gráfico'}
        hint="Veja como pessoas com cada tipo de daltonismo enxergam as cores"
        onFiles={async (f) => {
          if (!f[0]) return;
          try {
            setImg(await loadImageToCanvas(f[0]));
            setError(null);
          } catch {
            setError('Não foi possível abrir a imagem.');
          }
        }}
      />
      <ErrorNote message={error} />
      {img && canvases.normal && (
        <>
          <ChipGroup value={view} onChange={setView} options={[{ id: 'grid', label: 'Todos lado a lado' }, ...VISION_TYPES.map((v) => ({ id: v.id, label: v.label }))]} />
          {view === 'grid' ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {VISION_TYPES.map((v) => (
                <figure key={v.id} className="rounded-lg border border-slate-200 p-2 dark:border-slate-700">
                  <button type="button" className="block w-full" onClick={() => setView(v.id)} aria-label={`Ampliar ${v.label}`}>
                    <CanvasView canvas={canvases[v.id] ?? null} checker={false} maxHeight={220} label={v.label} />
                  </button>
                  <figcaption className="mt-1 text-xs">
                    <strong>{v.label}</strong>
                    <span className="block text-slate-500">{v.note}</span>
                  </figcaption>
                </figure>
              ))}
            </div>
          ) : (
            one &&
            info && (
              <Panel title={info.label}>
                <CanvasView canvas={one} checker={false} label={info.label} />
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{info.note}</p>
                <div className="mt-3">
                  <DownloadButton onClick={async () => downloadBlob(await canvasToBlob(one), `${stripExtension(img.name)}-${info.id}.png`)}>Baixar simulação</DownloadButton>
                </div>
              </Panel>
            )
          )}
          <p className="text-xs text-slate-500">Modelo de Machado, Oliveira e Fernandes (2009). Dica: não use só cor para passar informação; some ícones, rótulos ou padrões, principalmente com vermelho e verde.</p>
        </>
      )}
    </div>
  );
}
