import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ChevronLeft, ChevronRight, Highlighter, ImagePlus, Pencil, Square, Trash2, Type, Undo2 } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { PdfFileInfo, usePdfFile } from '../../components/pdf-shared';
import { ActionButton, CheckboxField, ColorField, DownloadButton, ErrorNote, NumberField, Panel, TextField } from '../../components/ui';
import { canvasToPngBytes, loadImageToCanvas } from '../../utils/canvas';
import { downloadBlob, stripExtension } from '../../utils/file';
import { formatPdfError, pdfBytesToBlob } from '../../utils/pdf';
import { applyAnnotationsToPdf, type PdfAnnotation } from '../../utils/pdf-annotator';
import { openPdf, renderPdfPage } from '../../utils/pdf-render';

type Tool = 'text' | 'highlight' | 'draw' | 'rect' | 'image';

const TOOLS: ReadonlyArray<{ id: Tool; label: string; icon: typeof Type }> = [
  { id: 'text', label: 'Escrever texto', icon: Type },
  { id: 'highlight', label: 'Marca-texto', icon: Highlighter },
  { id: 'draw', label: 'Desenhar', icon: Pencil },
  { id: 'rect', label: 'Retângulo / Tarja', icon: Square },
  { id: 'image', label: 'Inserir imagem', icon: ImagePlus },
];

export default function PdfEditor() {
  const { pdf, error: pdfError, load } = usePdfFile();
  const [pageNum, setPageNum] = useState(1);
  const [tool, setTool] = useState<Tool>('text');
  const [textValue, setTextValue] = useState('Aprovado');
  const [fontSize, setFontSize] = useState(16);
  const [bold, setBold] = useState(false);
  const [color, setColor] = useState('#0f172a');
  const [highlightColor, setHighlightColor] = useState('#fde047');
  const [lineWidth, setLineWidth] = useState(3);
  const [filledRect, setFilledRect] = useState(true);
  const [stampImage, setStampImage] = useState<{ bytes: Uint8Array; img: HTMLImageElement; aspect: number } | null>(null);

  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([]);
  const [baseCanvas, setBaseCanvas] = useState<HTMLCanvasElement | null>(null);
  const [draftAnn, setDraftAnn] = useState<PdfAnnotation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const overlayRef = useRef<HTMLCanvasElement>(null);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const nextId = useRef(1);
  const imgCache = useRef<Map<number, HTMLImageElement>>(new Map());

  // Renderiza a página atual do PDF como fundo.
  useEffect(() => {
    if (!pdf) {
      setBaseCanvas(null);
      setAnnotations([]);
      setPageNum(1);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const doc = await openPdf(pdf.bytes);
        try {
          const safePage = Math.max(1, Math.min(pageNum, doc.numPages));
          const rendered = await renderPdfPage(doc, safePage, 1.5, { maxSide: 1400 });
          if (!cancelled) {
            setBaseCanvas(rendered);
            setError(null);
          }
        } finally {
          await doc.destroy();
        }
      } catch (e) {
        if (!cancelled) setError(formatPdfError(e, 'Não foi possível renderizar esta página.'));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pdf, pageNum]);

  // Redesenha a página + anotações no canvas visível.
  useEffect(() => {
    const canvas = overlayRef.current;
    if (!canvas || !baseCanvas) return;
    canvas.width = baseCanvas.width;
    canvas.height = baseCanvas.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(baseCanvas, 0, 0);

    const list = [...annotations.filter((a) => a.page === pageNum), ...(draftAnn ? [draftAnn] : [])];
    const scale = baseCanvas.width / 595; // aproximação para prévia fiel ao A4 (595 pt)

    for (const ann of list) {
      if (ann.kind === 'text') {
        const pxSize = ann.fontSize * scale;
        ctx.font = `${ann.bold ? '700' : '400'} ${pxSize}px Helvetica, Arial, sans-serif`;
        ctx.fillStyle = ann.color;
        ctx.textBaseline = 'top';
        const lines = ann.text.split(/\r?\n/);
        lines.forEach((line, idx) => {
          ctx.fillText(line, ann.x * canvas.width, ann.y * canvas.height + idx * pxSize * 1.2);
        });
      } else if (ann.kind === 'highlight') {
        ctx.save();
        ctx.globalAlpha = ann.opacity;
        ctx.fillStyle = ann.color;
        ctx.fillRect(ann.x * canvas.width, ann.y * canvas.height, ann.w * canvas.width, ann.h * canvas.height);
        ctx.restore();
      } else if (ann.kind === 'rect') {
        ctx.strokeStyle = ann.color;
        ctx.fillStyle = ann.color;
        ctx.lineWidth = ann.lineWidth * scale;
        if (ann.filled) ctx.fillRect(ann.x * canvas.width, ann.y * canvas.height, ann.w * canvas.width, ann.h * canvas.height);
        else ctx.strokeRect(ann.x * canvas.width, ann.y * canvas.height, ann.w * canvas.width, ann.h * canvas.height);
      } else if (ann.kind === 'draw' && ann.points.length >= 2) {
        ctx.strokeStyle = ann.color;
        ctx.lineWidth = ann.lineWidth * scale;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ann.points.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x * canvas.width, p.y * canvas.height);
          else ctx.lineTo(p.x * canvas.width, p.y * canvas.height);
        });
        ctx.stroke();
      } else if (ann.kind === 'image') {
        const img = imgCache.current.get(ann.id);
        if (img) ctx.drawImage(img, ann.x * canvas.width, ann.y * canvas.height, ann.w * canvas.width, ann.h * canvas.height);
      }
    }
  }, [baseCanvas, annotations, draftAnn, pageNum]);

  const toNorm = (e: PointerEvent<HTMLCanvasElement>): { x: number; y: number } => {
    const box = overlayRef.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)),
      y: Math.max(0, Math.min(1, (e.clientY - box.top) / box.height)),
    };
  };

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!baseCanvas) return;
    overlayRef.current?.setPointerCapture(e.pointerId);
    const pt = toNorm(e);

    if (tool === 'text') {
      if (!textValue.trim()) return;
      setAnnotations((p) => [
        ...p,
        { id: nextId.current++, page: pageNum, kind: 'text', x: pt.x, y: pt.y, text: textValue, fontSize, color, bold },
      ]);
      return;
    }

    if (tool === 'image') {
      if (!stampImage) {
        setError('Escolha primeiro uma imagem para inserir no PDF.');
        return;
      }
      const w = 0.22;
      const h = (w * (baseCanvas.width / baseCanvas.height)) / stampImage.aspect;
      const id = nextId.current++;
      imgCache.current.set(id, stampImage.img);
      setAnnotations((p) => [
        ...p,
        { id, page: pageNum, kind: 'image', x: Math.max(0, pt.x - w / 2), y: Math.max(0, pt.y - h / 2), w, h, pngBytes: stampImage.bytes },
      ]);
      return;
    }

    dragStart.current = pt;
    if (tool === 'draw') {
      setDraftAnn({ id: nextId.current++, page: pageNum, kind: 'draw', points: [pt], color, lineWidth });
    } else if (tool === 'highlight') {
      setDraftAnn({ id: nextId.current++, page: pageNum, kind: 'highlight', x: pt.x, y: pt.y, w: 0, h: 0, color: highlightColor, opacity: 0.4 });
    } else if (tool === 'rect') {
      setDraftAnn({ id: nextId.current++, page: pageNum, kind: 'rect', x: pt.x, y: pt.y, w: 0, h: 0, color, filled: filledRect, lineWidth });
    }
  };

  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!dragStart.current || !draftAnn) return;
    const pt = toNorm(e);
    if (draftAnn.kind === 'draw') {
      setDraftAnn({ ...draftAnn, points: [...draftAnn.points, pt] });
    } else if (draftAnn.kind === 'highlight' || draftAnn.kind === 'rect') {
      const x = Math.min(dragStart.current.x, pt.x);
      const y = Math.min(dragStart.current.y, pt.y);
      const w = Math.abs(pt.x - dragStart.current.x);
      const h = Math.abs(pt.y - dragStart.current.y);
      setDraftAnn({ ...draftAnn, x, y, w, h });
    }
  };

  const onPointerUp = () => {
    if (!dragStart.current || !draftAnn) return;
    dragStart.current = null;
    if (draftAnn.kind === 'draw' && draftAnn.points.length >= 2) {
      setAnnotations((p) => [...p, draftAnn]);
    } else if ((draftAnn.kind === 'highlight' || draftAnn.kind === 'rect') && draftAnn.w > 0.005 && draftAnn.h > 0.005) {
      setAnnotations((p) => [...p, draftAnn]);
    }
    setDraftAnn(null);
  };

  const handleStampFile = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    try {
      const loaded = await loadImageToCanvas(f);
      const bytes = await canvasToPngBytes(loaded.canvas);
      const img = new Image();
      img.src = URL.createObjectURL(new Blob([bytes.slice()], { type: 'image/png' }));
      await new Promise<void>((res) => {
        img.onload = () => res();
      });
      setStampImage({ bytes, img, aspect: loaded.width / loaded.height });
    } catch {
      setError('Não foi possível abrir a imagem.');
    }
  };

  const savePdf = async () => {
    if (!pdf) return;
    setBusy(true);
    setError(null);
    try {
      const outBytes = await applyAnnotationsToPdf(pdf.bytes, annotations);
      downloadBlob(pdfBytesToBlob(outBytes), `${stripExtension(pdf.file.name)}-editado.pdf`);
    } catch (e) {
      setError(formatPdfError(e, 'Falha ao salvar o PDF editado.'));
    } finally {
      setBusy(false);
    }
  };

  const pageAnnCount = annotations.filter((a) => a.page === pageNum).length;

  return (
    <div className="space-y-4">
      <DropZone accept="application/pdf,.pdf" multiple={false} label="Arraste um arquivo PDF para escrever, marcar ou desenhar" onFiles={load} />
      <ErrorNote message={pdfError ?? error} />

      {pdf && (
        <>
          <Panel title="Documento e ferramentas">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <PdfFileInfo pdf={pdf} />
                <div className="flex items-center gap-2">
                  <ActionButton variant="secondary" onClick={() => setPageNum((p) => Math.max(1, p - 1))} disabled={pageNum <= 1} icon={<ChevronLeft className="h-4 w-4" />}>
                    Anterior
                  </ActionButton>
                  <span className="text-sm tabular-nums">
                    Página {pageNum} de {Math.max(1, pdf.pageCount)}
                  </span>
                  <ActionButton variant="secondary" onClick={() => setPageNum((p) => Math.min(pdf.pageCount || 1, p + 1))} disabled={pageNum >= pdf.pageCount} icon={<ChevronRight className="h-4 w-4" />}>
                    Próxima
                  </ActionButton>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {TOOLS.map((t) => {
                  const Icon = t.icon;
                  const active = tool === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTool(t.id)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                        active ? 'border-ink bg-ink text-white dark:border-lime dark:bg-lime dark:text-ink' : 'border-slate-300 bg-white text-slate-800 hover:bg-lime dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {tool === 'text' && (
                <div className="grid gap-3 sm:grid-cols-4">
                  <div className="sm:col-span-2">
                    <TextField label="Texto (clique na página para posicionar)" value={textValue} onChange={setTextValue} multiline rows={2} />
                  </div>
                  <NumberField label="Tamanho (pt)" value={fontSize} min={6} max={96} onChange={(v) => setFontSize(Math.max(6, Math.min(96, v)))} />
                  <div className="space-y-2">
                    <ColorField label="Cor" value={color} onChange={setColor} />
                    <CheckboxField label="Negrito" checked={bold} onChange={setBold} />
                  </div>
                </div>
              )}

              {tool === 'highlight' && (
                <div className="w-56">
                  <ColorField label="Cor do marca-texto (arraste na página)" value={highlightColor} onChange={setHighlightColor} />
                </div>
              )}

              {(tool === 'draw' || tool === 'rect') && (
                <div className="flex flex-wrap items-end gap-4">
                  <div className="w-48">
                    <ColorField label="Cor" value={color} onChange={setColor} />
                  </div>
                  <div className="w-32">
                    <NumberField label="Espessura" value={lineWidth} min={1} max={24} onChange={(v) => setLineWidth(Math.max(1, Math.min(24, v)))} />
                  </div>
                  {tool === 'rect' && (
                    <div className="pb-2">
                      <CheckboxField label="Preenchido (tarja)" checked={filledRect} onChange={setFilledRect} />
                    </div>
                  )}
                </div>
              )}

              {tool === 'image' && (
                <DropZone accept="image/*" multiple={false} label={stampImage ? 'Imagem carregada — clique na página para inserir' : 'Arraste uma imagem PNG/JPG para inserir no PDF'} onFiles={handleStampFile} />
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
                <div className="flex flex-wrap gap-2">
                  <ActionButton variant="secondary" onClick={() => setAnnotations((p) => p.slice(0, -1))} disabled={annotations.length === 0} icon={<Undo2 className="h-4 w-4" />}>
                    Desfazer última ({annotations.length})
                  </ActionButton>
                  <ActionButton
                    variant="secondary"
                    onClick={() => setAnnotations((p) => p.filter((a) => a.page !== pageNum))}
                    disabled={pageAnnCount === 0}
                    icon={<Trash2 className="h-4 w-4" />}
                  >
                    Limpar página ({pageAnnCount})
                  </ActionButton>
                </div>
                <DownloadButton onClick={savePdf} disabled={busy}>
                  {busy ? 'Salvando PDF…' : 'Baixar PDF editado'}
                </DownloadButton>
              </div>
            </div>
          </Panel>

          <Panel title={`Página ${pageNum} — ${tool === 'text' || tool === 'image' ? 'clique para inserir' : 'clique e arraste sobre a página'}`}>
            <div className="flex justify-center overflow-auto rounded-lg bg-slate-100 p-2 dark:bg-slate-950">
              <canvas
                ref={overlayRef}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                className="max-h-[75vh] max-w-full cursor-crosshair touch-none rounded shadow"
              />
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
