import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { PdfFileInfo, usePdfFile } from '../../components/pdf-shared';
import { ChipGroup, ColorField, DownloadButton, ErrorNote, NumberField, Panel, TextField } from '../../components/ui';
import { canvasToPngBytes } from '../../utils/canvas';
import { downloadBlob, stripExtension } from '../../utils/file';
import { rectFromPoints } from '../../utils/image-edit';
import { formatPdfError, pdfBytesToBlob } from '../../utils/pdf';
import { applyVectorOverlays, replacePagesWithImages, type OverlayKind, type PdfOverlay, type RasterPage } from '../../utils/pdf-edit';
import { openPdf, renderPdfPage } from '../../utils/pdf-render';

const TOOLS: ReadonlyArray<{ id: OverlayKind; label: string }> = [
  { id: 'redact', label: 'Redigir (tarja definitiva)' },
  { id: 'highlight', label: 'Marca-texto' },
  { id: 'whiteout', label: 'Cobrir de branco' },
  { id: 'text', label: 'Texto' },
];

const OVERLAY_STYLE: Record<OverlayKind, string> = {
  redact: 'rgba(0,0,0,0.85)',
  highlight: 'rgba(250,204,21,0.4)',
  whiteout: 'rgba(255,255,255,0.95)',
  text: 'rgba(99,102,241,0.12)',
};

/** Resolução de rasterização das páginas redigidas (pontos → px). */
const REDACT_SCALE = 2;

export default function PdfStudio() {
  const { pdf, error, setError, load } = usePdfFile();
  const [page, setPage] = useState(1);
  const [tool, setTool] = useState<OverlayKind>('redact');
  const [overlays, setOverlays] = useState<PdfOverlay[]>([]);
  const [text, setText] = useState('Aprovado');
  const [fontSize, setFontSize] = useState(14);
  const [color, setColor] = useState('#111827');
  const [draft, setDraft] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pageImage = useRef<HTMLCanvasElement | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [renderTick, setRenderTick] = useState(0);

  const onFiles = async (files: File[]) => {
    setOverlays([]);
    setPage(1);
    await load(files);
  };

  // Renderiza a página atual.
  useEffect(() => {
    if (!pdf || pdf.encrypted) return;
    let cancelled = false;
    (async () => {
      try {
        const doc = await openPdf(pdf.bytes);
        try {
          const c = await renderPdfPage(doc, page, 1.5, { maxSide: 1400 });
          if (!cancelled) {
            pageImage.current = c;
            setRenderTick((t) => t + 1);
          }
        } finally {
          await doc.destroy();
        }
      } catch (e) {
        if (!cancelled) setError(formatPdfError(e, 'Não foi possível abrir a página.'));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pdf, page, setError]);

  // Desenha a página + overlays.
  useEffect(() => {
    const src = pageImage.current;
    const canvas = canvasRef.current;
    if (!src || !canvas) return;
    canvas.width = src.width;
    canvas.height = src.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(src, 0, 0);
    const all = [...overlays.filter((o) => o.page === page - 1), ...(draft ? [{ ...draft, kind: tool, id: 'draft', page: page - 1, text, fontSize, color }] : [])];
    for (const o of all) {
      const x = o.x * src.width;
      const y = o.y * src.height;
      const w = o.width * src.width;
      const h = o.height * src.height;
      ctx.fillStyle = OVERLAY_STYLE[o.kind];
      ctx.fillRect(x, y, w, h);
      if (o.kind === 'text' && o.text) {
        ctx.fillStyle = o.color ?? '#111827';
        ctx.font = `${(o.fontSize ?? 12) * 1.5}px Helvetica, Arial, sans-serif`;
        ctx.textBaseline = 'top';
        ctx.fillText(o.text, x + 2, y + 2, w - 4);
      }
      if (o.id === 'draft') {
        ctx.strokeStyle = '#6366f1';
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(x, y, w, h);
        ctx.setLineDash([]);
      }
    }
  }, [overlays, draft, page, renderTick, tool, text, fontSize, color]);

  const toNorm = (e: PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)),
      y: Math.max(0, Math.min(1, (e.clientY - box.top) / box.height)),
    };
  };

  const onDown = (e: PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = toNorm(e);
  };
  const onMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!start.current) return;
    const p = toNorm(e);
    setDraft(rectFromPoints(start.current.x, start.current.y, p.x, p.y));
  };
  const onUp = () => {
    if (draft && draft.width > 0.005 && draft.height > 0.005) {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setOverlays((prev) => [
        ...prev,
        { id, page: page - 1, kind: tool, ...draft, ...(tool === 'text' ? { text, fontSize, color } : {}), ...(tool === 'highlight' ? { color: '#facc15' } : {}) },
      ]);
    }
    start.current = null;
    setDraft(null);
  };

  const exportPdf = async () => {
    if (!pdf) return;
    setError(null);
    try {
      setBusy('Aplicando anotações…');
      let bytes = await applyVectorOverlays(pdf.bytes, overlays);
      const redactPages = [...new Set(overlays.filter((o) => o.kind === 'redact').map((o) => o.page))];
      if (redactPages.length) {
        const doc = await openPdf(bytes);
        const rasters: RasterPage[] = [];
        try {
          for (const idx of redactPages) {
            setBusy(`Redigindo página ${idx + 1}…`);
            const canvas = await renderPdfPage(doc, idx + 1, REDACT_SCALE);
            const ctx = canvas.getContext('2d')!;
            ctx.fillStyle = '#000000';
            for (const o of overlays.filter((x) => x.kind === 'redact' && x.page === idx)) {
              ctx.fillRect(o.x * canvas.width, o.y * canvas.height, o.width * canvas.width, o.height * canvas.height);
            }
            rasters.push({ index: idx, bytes: await canvasToPngBytes(canvas), format: 'png' });
            canvas.width = 0;
            canvas.height = 0;
          }
        } finally {
          await doc.destroy();
        }
        setBusy('Reconstruindo PDF…');
        bytes = await replacePagesWithImages(bytes, rasters);
      }
      downloadBlob(pdfBytesToBlob(bytes), `${stripExtension(pdf.file.name)}-editado.pdf`);
    } catch (e) {
      setError(formatPdfError(e, 'Falha ao exportar o PDF.'));
    } finally {
      setBusy(null);
    }
  };

  const pageOverlays = overlays.filter((o) => o.page === page - 1);
  const redactCount = new Set(overlays.filter((o) => o.kind === 'redact').map((o) => o.page)).size;

  return (
    <div className="space-y-4">
      <DropZone accept="application/pdf,.pdf" multiple={false} label="Arraste um PDF para editar ou redigir" onFiles={onFiles} />
      <ErrorNote message={error} />
      {pdf && <PdfFileInfo pdf={pdf} />}
      {pdf?.encrypted && <p className="text-sm text-amber-700">PDF protegido: remova a senha antes com "Proteger / Desbloquear PDF".</p>}

      {pdf && !pdf.encrypted && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
          <Panel>
            <div className="mb-3 flex items-center justify-between gap-2">
              <button type="button" aria-label="Página anterior" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} className="rounded-lg border border-slate-200 p-1.5 disabled:opacity-40 dark:border-slate-700">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-sm text-slate-600 dark:text-slate-300">
                Página {page} de {pdf.pageCount}
              </span>
              <button type="button" aria-label="Próxima página" onClick={() => setPage((p) => Math.min(pdf.pageCount, p + 1))} disabled={page >= pdf.pageCount} className="rounded-lg border border-slate-200 p-1.5 disabled:opacity-40 dark:border-slate-700">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <canvas
              ref={canvasRef}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              className="mx-auto block h-auto max-w-full cursor-crosshair touch-none rounded shadow"
            />
          </Panel>

          <div className="space-y-4">
            <Panel title="Ferramenta (arraste sobre a página)">
              <ChipGroup value={tool} onChange={setTool} options={TOOLS} />
              {tool === 'text' && (
                <div className="mt-3 space-y-3">
                  <TextField label="Texto" value={text} onChange={setText} />
                  <div className="grid grid-cols-2 gap-3">
                    <NumberField label="Tamanho (pt)" value={fontSize} min={6} max={72} onChange={setFontSize} />
                    <ColorField label="Cor" value={color} onChange={setColor} />
                  </div>
                </div>
              )}
              {tool === 'redact' && (
                <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                  Páginas com tarja são convertidas em imagem na exportação: o texto por baixo é removido de verdade (não dá para copiar nem pesquisar).
                </p>
              )}
              {tool === 'whiteout' && (
                <p className="mt-3 text-xs text-amber-700 dark:text-amber-400">Cobrir de branco só esconde visualmente; para dados sensíveis use "Redigir".</p>
              )}
            </Panel>

            <Panel title={`Nesta página (${pageOverlays.length})`}>
              {pageOverlays.length === 0 ? (
                <p className="text-xs text-slate-500">Nenhuma marcação.</p>
              ) : (
                <ul className="space-y-1 text-sm">
                  {pageOverlays.map((o) => (
                    <li key={o.id} className="flex items-center justify-between gap-2 rounded border border-slate-200 px-2 py-1 dark:border-slate-800">
                      <span className="truncate text-slate-700 dark:text-slate-200">
                        {TOOLS.find((t) => t.id === o.kind)?.label}
                        {o.text ? `: ${o.text}` : ''}
                      </span>
                      <button type="button" aria-label="Remover marcação" onClick={() => setOverlays((prev) => prev.filter((x) => x.id !== o.id))} className="text-slate-500 hover:text-red-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <Panel>
              <p className="mb-3 text-xs text-slate-500 dark:text-slate-400">
                {overlays.length} marcação(ões) no total{redactCount ? ` · ${redactCount} página(s) serão rasterizadas` : ''}.
              </p>
              <DownloadButton onClick={exportPdf} disabled={!!busy || overlays.length === 0}>
                {busy ?? 'Exportar PDF'}
              </DownloadButton>
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
