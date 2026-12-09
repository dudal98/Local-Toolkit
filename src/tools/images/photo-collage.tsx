import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { ArrowLeft, ArrowRight, Trash2 } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, ChipGroup, ColorField, DownloadButton, ErrorNote, Panel, RangeField } from '../../components/ui';
import { canvasToBlob, get2d, loadImageToCanvas, pointerToCanvas, roundRectPath, type LoadedImage } from '../../utils/canvas';
import {
  DEFAULT_VIEW,
  FORMATS,
  LAYOUTS,
  cellAt,
  computeCells,
  coverSource,
  defaultLayoutFor,
  layoutCount,
  panDelta,
  type CellView,
  type CollageLayout,
  type PxRect,
} from '../../utils/collage';
import { downloadBlob } from '../../utils/file';

interface Options {
  layout: CollageLayout;
  width: number;
  height: number;
  gap: number;
  padding: number;
  radius: number;
  bg: string;
}

function drawCollage(canvas: HTMLCanvasElement, images: readonly LoadedImage[], views: readonly CellView[], o: Options, selected: number | null): PxRect[] {
  canvas.width = o.width;
  canvas.height = o.height;
  const ctx = get2d(canvas);
  ctx.fillStyle = o.bg;
  ctx.fillRect(0, 0, o.width, o.height);
  const cells = computeCells(o.layout, o.width, o.height, o.gap, o.padding);
  const preview = selected !== null;
  cells.forEach((box, i) => {
    const img = images[i];
    ctx.save();
    roundRectPath(ctx, box.x, box.y, box.width, box.height, o.radius);
    ctx.clip();
    if (img) {
      const src = coverSource(img.width, img.height, box, views[i] ?? DEFAULT_VIEW);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img.canvas, src.x, src.y, src.width, src.height, box.x, box.y, box.width, box.height);
    } else if (preview) {
      ctx.fillStyle = 'rgba(148,163,184,0.35)';
      ctx.fillRect(box.x, box.y, box.width, box.height);
      ctx.fillStyle = 'rgba(15,15,15,0.55)';
      ctx.font = `600 ${Math.round(Math.min(box.width, box.height) / 7)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`Foto ${i + 1}`, box.x + box.width / 2, box.y + box.height / 2);
    }
    ctx.restore();
  });
  if (preview && selected >= 0 && cells[selected]) {
    const b = cells[selected];
    const w = Math.max(6, Math.round(Math.max(o.width, o.height) / 110));
    ctx.save();
    ctx.lineWidth = w;
    ctx.strokeStyle = '#0f0f0f';
    roundRectPath(ctx, b.x + w / 2, b.y + w / 2, b.width - w, b.height - w, o.radius);
    ctx.stroke();
    ctx.strokeStyle = '#d4ff3f';
    ctx.lineWidth = w / 2;
    ctx.stroke();
    ctx.restore();
  }
  return cells;
}

/** Miniatura do modelo feita com CSS grid-template-areas. */
function LayoutThumb({ layout }: { layout: CollageLayout }) {
  const letters = [...new Set(layout.areas.join(''))];
  return (
    <span
      className="grid h-9 w-9 gap-[2px]"
      style={{ gridTemplateAreas: layout.areas.map((r) => `"${[...r].join(' ')}"`).join(' '), gridAutoColumns: '1fr', gridAutoRows: '1fr' }}
    >
      {letters.map((ch) => (
        <span key={ch} className="rounded-[2px] bg-current opacity-70" style={{ gridArea: ch }} />
      ))}
    </span>
  );
}

export default function PhotoCollage() {
  const [images, setImages] = useState<LoadedImage[]>([]);
  const [views, setViews] = useState<CellView[]>([]);
  const [layout, setLayout] = useState<CollageLayout>(LAYOUTS[8]);
  const [format, setFormat] = useState('square');
  const [gap, setGap] = useState(16);
  const [padding, setPadding] = useState(16);
  const [radius, setRadius] = useState(0);
  const [bg, setBg] = useState('#ffffff');
  const [selected, setSelected] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cellsRef = useRef<PxRect[]>([]);
  const dragRef = useRef<{ cell: number; x: number; y: number } | null>(null);

  const fmt = FORMATS.find((f) => f.id === format) ?? FORMATS[0];
  const scale = Math.max(fmt.width, fmt.height) / 1080;
  const options: Options = useMemo(
    () => ({ layout, width: fmt.width, height: fmt.height, gap: gap * scale, padding: padding * scale, radius: radius * scale, bg }),
    [layout, fmt, gap, padding, radius, bg, scale],
  );

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    try {
      cellsRef.current = drawCollage(c, images, views, options, selected);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível montar a colagem.');
    }
  }, [images, views, options, selected]);

  const add = async (files: File[]) => {
    setError(null);
    const loaded: LoadedImage[] = [];
    for (const f of files) {
      try {
        loaded.push(await loadImageToCanvas(f));
      } catch {
        setError(`Não foi possível abrir ${f.name}.`);
      }
    }
    if (!loaded.length) return;
    const total = images.length + loaded.length;
    setImages((prev) => [...prev, ...loaded]);
    setViews((prev) => [...prev, ...loaded.map(() => DEFAULT_VIEW)]);
    if (layoutCount(layout) < total) setLayout(defaultLayoutFor(total));
  };

  const count = layoutCount(layout);
  const layouts = showAll ? LAYOUTS : LAYOUTS.filter((l) => layoutCount(l) === Math.max(1, Math.min(images.length, 16)) || l.id === layout.id);
  const visibleLayouts = layouts.length > 1 ? layouts : LAYOUTS;

  const swap = (a: number, b: number) => {
    if (b < 0 || b >= Math.max(count, images.length)) return;
    const move = <T,>(list: T[]) => {
      const next = [...list];
      [next[a], next[b]] = [next[b], next[a]];
      return next;
    };
    setImages((l) => move(l).filter(Boolean));
    setViews((l) => move(l).map((v) => v ?? DEFAULT_VIEW));
    setSelected(b);
  };

  const removeSelected = () => {
    setImages((l) => l.filter((_, i) => i !== selected));
    setViews((l) => l.filter((_, i) => i !== selected));
  };

  const setView = (i: number, patch: Partial<CellView>) => setViews((l) => l.map((v, k) => (k === i ? { ...v, ...patch } : v)));

  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const p = pointerToCanvas(c, e.clientX, e.clientY);
    const i = cellAt(cellsRef.current, p.x, p.y);
    if (i < 0) return;
    setSelected(i);
    if (images[i]) {
      c.setPointerCapture(e.pointerId);
      dragRef.current = { cell: i, x: p.x, y: p.y };
    }
  };

  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    const c = canvasRef.current;
    if (!d || !c) return;
    const p = pointerToCanvas(c, e.clientX, e.clientY);
    const img = images[d.cell];
    const box = cellsRef.current[d.cell];
    if (!img || !box) return;
    setViews((l) => l.map((v, k) => (k === d.cell ? panDelta(img.width, img.height, box, v, p.x - d.x, p.y - d.y) : v)));
    dragRef.current = { ...d, x: p.x, y: p.y };
  };

  const download = async (mime: 'image/png' | 'image/jpeg') => {
    const out = document.createElement('canvas');
    drawCollage(out, images, views, options, null);
    downloadBlob(await canvasToBlob(out, mime, 0.92), mime === 'image/png' ? 'colagem.png' : 'colagem.jpg');
  };

  const sel = images[selected] ? selected : -1;

  return (
    <div className="space-y-4">
      <DropZone accept="image/*" label="Arraste as fotos da colagem" hint="JPG, PNG, WebP, HEIC convertido… até 16 fotos por modelo" onFiles={add} />
      <ErrorNote message={error} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Panel title="Colagem">
          <div className="flex justify-center rounded border border-ink bg-slate-100 p-3 dark:bg-slate-950">
            <canvas
              ref={canvasRef}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={() => (dragRef.current = null)}
              onPointerCancel={() => (dragRef.current = null)}
              className="max-h-[70vh] max-w-full cursor-grab touch-none shadow-[4px_4px_0_#0f0f0f] active:cursor-grabbing"
              style={{ aspectRatio: `${fmt.width} / ${fmt.height}` }}
              aria-label="Prévia da colagem. Clique numa foto para selecionar e arraste para ajustar o enquadramento."
            />
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Clique numa foto para selecionar. Arraste para mudar o enquadramento.</p>
          {sel >= 0 && (
            <div className="mt-3 space-y-3 rounded border border-ink p-3">
              <span className="nb-label block text-xs">Foto {sel + 1} selecionada</span>
              <RangeField label="Zoom" value={Math.round((views[sel]?.zoom ?? 1) * 100)} onChange={(z) => setView(sel, { zoom: z / 100 })} min={100} max={400} unit="%" />
              <div className="flex flex-wrap gap-2">
                <ActionButton variant="secondary" icon={<ArrowLeft className="h-4 w-4" />} onClick={() => swap(sel, sel - 1)} disabled={sel === 0}>
                  Trocar com a anterior
                </ActionButton>
                <ActionButton variant="secondary" icon={<ArrowRight className="h-4 w-4" />} onClick={() => swap(sel, sel + 1)} disabled={sel >= images.length - 1}>
                  Trocar com a próxima
                </ActionButton>
                <ActionButton variant="secondary" onClick={() => setView(sel, DEFAULT_VIEW)}>
                  Centralizar
                </ActionButton>
                <ActionButton variant="secondary" icon={<Trash2 className="h-4 w-4" />} onClick={removeSelected}>
                  Remover
                </ActionButton>
              </div>
            </div>
          )}
        </Panel>

        <div className="space-y-4">
          <Panel title="Modelo">
            <div className="flex flex-wrap gap-2">
              {visibleLayouts.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setLayout(l)}
                  aria-pressed={l.id === layout.id}
                  aria-label={`Modelo com ${layoutCount(l)} fotos`}
                  title={`${layoutCount(l)} fotos`}
                  className={`nb-btn rounded p-1.5 ${l.id === layout.id ? 'nb-on bg-lime text-ink' : 'bg-white text-ink dark:bg-slate-800 dark:text-slate-200'}`}
                >
                  <LayoutThumb layout={l} />
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-2 text-xs font-semibold underline">
              {showAll ? 'Mostrar só os que cabem as fotos' : 'Ver todos os modelos'}
            </button>
            {images.length > count && <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">Este modelo mostra {count} das {images.length} fotos.</p>}
          </Panel>

          <Panel title="Formato e estilo">
            <div className="space-y-3">
              <ChipGroup value={format} onChange={setFormat} options={FORMATS.map((f) => ({ id: f.id, label: f.label }))} />
              <RangeField label="Espaço entre fotos" value={gap} onChange={setGap} min={0} max={60} unit=" px" />
              <RangeField label="Margem" value={padding} onChange={setPadding} min={0} max={80} unit=" px" />
              <RangeField label="Cantos arredondados" value={radius} onChange={setRadius} min={0} max={80} unit=" px" />
              <ColorField label="Cor de fundo" value={bg} onChange={setBg} />
            </div>
          </Panel>

          <Panel title="Baixar">
            <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
              {fmt.width}×{fmt.height} px. Tudo é montado no seu navegador.
            </p>
            <div className="flex flex-wrap gap-2">
              <DownloadButton onClick={() => download('image/jpeg')} disabled={!images.length}>
                JPG
              </DownloadButton>
              <DownloadButton onClick={() => download('image/png')} disabled={!images.length}>
                PNG
              </DownloadButton>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
