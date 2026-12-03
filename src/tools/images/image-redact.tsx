import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Undo2, Trash2 } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, ChipGroup, DownloadButton, ErrorNote, Panel, RangeField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d, loadImageToCanvas, pointerToCanvas, type LoadedImage } from '../../utils/canvas';
import { downloadBlob, stripExtension } from '../../utils/file';
import { fillRegion, intersectRect, pixelateRegion, rectFromPoints, type Rect } from '../../utils/image-edit';

type RedactMode = 'pixelate' | 'blur' | 'solid';

interface Region extends Rect {
  mode: RedactMode;
  strength: number;
}

const MODES: ReadonlyArray<{ id: RedactMode; label: string }> = [
  { id: 'pixelate', label: 'Pixelizar' },
  { id: 'blur', label: 'Desfocar' },
  { id: 'solid', label: 'Tarja preta' },
];

/** Aplica as regiões ao canvas alterando os pixels (nada fica recuperável em camadas). */
function renderRedacted(image: LoadedImage, regions: readonly Region[]): HTMLCanvasElement {
  const out = createCanvas(image.width, image.height);
  const ctx = get2d(out);
  ctx.drawImage(image.canvas, 0, 0);
  for (const region of regions) {
    const r = intersectRect(region, image.width, image.height);
    if (r.width < 1 || r.height < 1) continue;
    if (region.mode === 'blur') {
      // Desfoque forte + pixelização leve por baixo para não deixar bordas legíveis.
      const tmp = createCanvas(r.width, r.height);
      const tctx = get2d(tmp);
      tctx.filter = `blur(${region.strength}px)`;
      const pad = region.strength * 2;
      tctx.drawImage(out, r.x - pad, r.y - pad, r.width + pad * 2, r.height + pad * 2, -pad, -pad, r.width + pad * 2, r.height + pad * 2);
      ctx.drawImage(tmp, r.x, r.y);
      continue;
    }
    const data = ctx.getImageData(r.x, r.y, r.width, r.height);
    const local = { x: 0, y: 0, width: r.width, height: r.height };
    if (region.mode === 'pixelate') pixelateRegion(data, local, region.strength);
    else fillRegion(data, local);
    ctx.putImageData(data, r.x, r.y);
  }
  return out;
}

export default function ImageRedact() {
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [regions, setRegions] = useState<Region[]>([]);
  const [draft, setDraft] = useState<Rect | null>(null);
  const [mode, setMode] = useState<RedactMode>('pixelate');
  const [strength, setStrength] = useState(16);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);

  const handleFiles = async (files: File[]) => {
    setError(null);
    try {
      setImage(await loadImageToCanvas(files[0]));
      setRegions([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível abrir a imagem.');
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;
    const rendered = renderRedacted(image, regions);
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = get2d(canvas);
    ctx.drawImage(rendered, 0, 0);
    if (draft) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = Math.max(2, image.width / 400);
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(draft.x, draft.y, draft.width, draft.height);
    }
  }, [image, regions, draft]);

  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return;
    canvasRef.current.setPointerCapture(e.pointerId);
    start.current = pointerToCanvas(canvasRef.current, e.clientX, e.clientY);
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!start.current || !canvasRef.current) return;
    const p = pointerToCanvas(canvasRef.current, e.clientX, e.clientY);
    setDraft(rectFromPoints(start.current.x, start.current.y, p.x, p.y));
  };
  const onUp = () => {
    if (draft && draft.width > 3 && draft.height > 3) {
      setRegions((prev) => [...prev, { ...draft, mode, strength: mode === 'solid' ? 0 : strength }]);
    }
    start.current = null;
    setDraft(null);
  };

  const download = async () => {
    if (!image) return;
    try {
      const blob = await canvasToBlob(renderRedacted(image, regions), 'image/png');
      downloadBlob(blob, `${stripExtension(image.name)}-redigida.png`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao exportar.');
    }
  };

  return (
    <div className="space-y-4">
      <DropZone accept="image/*" multiple={false} label="Arraste uma imagem para ocultar dados sensíveis" onFiles={handleFiles} />
      <ErrorNote message={error} />
      <Panel title="Modo de ocultação">
        <div className="grid gap-4 sm:grid-cols-2">
          <ChipGroup value={mode} onChange={setMode} options={MODES} />
          {mode !== 'solid' && (
            <RangeField
              label={mode === 'blur' ? 'Intensidade do desfoque' : 'Tamanho do bloco'}
              value={strength}
              onChange={setStrength}
              min={4}
              max={64}
              unit="px"
            />
          )}
        </div>
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          A exportação reescreve os pixels e gera um PNG novo, sem metadados. Para documentos, prefira a tarja preta: o
          desfoque e a pixelização podem ser parcialmente revertidos em textos pequenos.
        </p>
      </Panel>

      {image && (
        <Panel title={`Arraste sobre as áreas a ocultar (${regions.length} região(ões))`}>
          <canvas
            ref={canvasRef}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            className="mx-auto block max-h-[60vh] max-w-full cursor-crosshair touch-none rounded"
          />
          <div className="mt-4 flex flex-wrap gap-2">
            <ActionButton variant="secondary" icon={<Undo2 className="h-4 w-4" />} disabled={!regions.length} onClick={() => setRegions((r) => r.slice(0, -1))}>
              Desfazer
            </ActionButton>
            <ActionButton variant="secondary" icon={<Trash2 className="h-4 w-4" />} disabled={!regions.length} onClick={() => setRegions([])}>
              Limpar
            </ActionButton>
            <DownloadButton onClick={download} disabled={!regions.length}>
              Baixar PNG redigido
            </DownloadButton>
          </div>
        </Panel>
      )}
    </div>
  );
}
