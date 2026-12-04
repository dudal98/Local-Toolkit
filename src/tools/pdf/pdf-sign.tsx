import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Trash2 } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { PdfFileInfo, usePdfFile } from '../../components/pdf-shared';
import { ActionButton, CheckboxField, ChipGroup, ColorField, DownloadButton, ErrorNote, Panel, RangeField, SelectField, TextField } from '../../components/ui';
import { canvasToPngBytes, createCanvas, cropCanvas, get2d, loadImageToCanvas, pixelsToCanvas, pointerToCanvas } from '../../utils/canvas';
import { downloadBlob, stripExtension } from '../../utils/file';
import { formatPdfError, pdfBytesToBlob } from '../../utils/pdf';
import { openPdf, renderPdfPage } from '../../utils/pdf-render';
import { extractInk, opaqueBounds } from '../../utils/image-tools';
import { signPdf, type SignaturePlacement } from '../../utils/pdf-tools';
import { locale } from '../../i18n';

type Source = 'draw' | 'type' | 'upload';

const FONTS = [
  { id: '"Segoe Script", "Brush Script MT", cursive', label: 'Manuscrita' },
  { id: '"Lucida Handwriting", "Segoe Print", cursive', label: 'Caligráfica' },
  { id: 'Georgia, serif', label: 'Serifada itálica' },
];

/** Recorta as bordas transparentes de um canvas. */
function trim(c: HTMLCanvasElement): HTMLCanvasElement | null {
  const data = get2d(c).getImageData(0, 0, c.width, c.height);
  const box = opaqueBounds({ data: data.data, width: c.width, height: c.height }, 8, 6);
  return box ? cropCanvas(c, box) : null;
}

function DrawPad({ color, width, onChange }: { color: string; width: number; onChange: (c: HTMLCanvasElement | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => pointerToCanvas(e.currentTarget, e.clientX, e.clientY);
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    last.current = point(e);
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!last.current) return;
    const p = point(e);
    const ctx = get2d(e.currentTarget);
    ctx.strokeStyle = color;
    ctx.lineWidth = width * (0.6 + Math.min(1, e.pressure || 0.5) * 0.8);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last.current = p;
  };
  const up = () => {
    if (!last.current || !ref.current) return;
    last.current = null;
    onChange(trim(ref.current));
  };
  const clear = () => {
    if (!ref.current) return;
    get2d(ref.current).clearRect(0, 0, ref.current.width, ref.current.height);
    onChange(null);
  };

  return (
    <div>
      <canvas ref={ref} width={900} height={300} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} className="h-40 w-full max-w-xl touch-none rounded border border-dashed border-slate-400 bg-white" aria-label="Área para desenhar a assinatura" />
      <button type="button" onClick={clear} className="mt-1 text-sm underline">
        Limpar
      </button>
    </div>
  );
}

function typedSignature(text: string, font: string, color: string): HTMLCanvasElement | null {
  if (!text.trim()) return null;
  const c = createCanvas(1400, 320);
  const ctx = get2d(c);
  ctx.font = `italic 150px ${font}`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 30, 160, 1340);
  return trim(c);
}

export default function PdfSign() {
  const { pdf, error, setError, load } = usePdfFile();
  const [source, setSource] = useState<Source>('draw');
  const [color, setColor] = useState('#1e3a8a');
  const [pen, setPen] = useState(6);
  const [typed, setTyped] = useState('');
  const [font, setFont] = useState(FONTS[0].id);
  const [drawn, setDrawn] = useState<HTMLCanvasElement | null>(null);
  const [uploaded, setUploaded] = useState<HTMLCanvasElement | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(1);
  const [aspect, setAspect] = useState(1.414);
  const [sizePct, setSizePct] = useState(28);
  const [placements, setPlacements] = useState<SignaturePlacement[]>([]);
  const [stampDate, setStampDate] = useState(false);
  const [result, setResult] = useState<Uint8Array | null>(null);
  const [busy, setBusy] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const drag = useRef<{ index: number; dx: number; dy: number } | null>(null);

  const sig = source === 'draw' ? drawn : source === 'type' ? typedSignature(typed, font, color) : uploaded;
  const sigUrl = sig?.toDataURL('image/png') ?? null;
  const sigRatio = sig ? sig.height / sig.width : 0.3;

  useEffect(() => {
    if (!pdf || pdf.encrypted) return;
    let cancelled = false;
    let opened: PDFDocumentProxy | null = null;
    openPdf(pdf.bytes)
      .then((d) => {
        opened = d;
        if (cancelled) void d.destroy();
        else {
          setDoc(d);
          setPage(1);
          setPlacements([]);
        }
      })
      .catch((e) => !cancelled && setError(formatPdfError(e, 'Não foi possível abrir o PDF.')));
    return () => {
      cancelled = true;
      void opened?.destroy();
    };
  }, [pdf, setError]);

  useEffect(() => {
    if (!doc || !holder.current) return;
    let cancelled = false;
    renderPdfPage(doc, page, 2, { maxSide: 1400 })
      .then((c) => {
        if (cancelled || !holder.current) return;
        c.className = 'block h-auto w-full select-none';
        holder.current.replaceChildren(c);
        setAspect(c.height / c.width);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [doc, page]);

  const fracFromEvent = (e: { clientX: number; clientY: number }, el: HTMLElement) => {
    const box = el.getBoundingClientRect();
    return { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height };
  };

  const place = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!sig || drag.current) return;
    const p = fracFromEvent(e, e.currentTarget);
    const fw = sizePct / 100;
    const fh = (fw * sigRatio) / aspect;
    setPlacements((list) => [...list, { pageIndex: page - 1, fx: Math.min(1 - fw, Math.max(0, p.x - fw / 2)), fy: Math.min(1 - fh, Math.max(0, p.y - fh / 2)), fw, fh }]);
    setResult(null);
  };

  const startDrag = (index: number) => (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const parent = e.currentTarget.parentElement!;
    const p = fracFromEvent(e, parent);
    drag.current = { index, dx: p.x - placements[index].fx, dy: p.y - placements[index].fy };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const moveDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const p = fracFromEvent(e, e.currentTarget.parentElement!);
    setPlacements((list) => list.map((pl, i) => (i === d.index ? { ...pl, fx: Math.min(1 - pl.fw, Math.max(0, p.x - d.dx)), fy: Math.min(1 - pl.fh, Math.max(0, p.y - d.dy)) } : pl)));
    setResult(null);
  };
  const endDrag = () => {
    // Deixa o clique que encerra o arrasto não criar outra assinatura.
    setTimeout(() => (drag.current = null), 0);
  };

  const resizeAll = (pct: number) => {
    setSizePct(pct);
    const fw = pct / 100;
    setPlacements((list) => list.map((p) => ({ ...p, fw, fh: (fw * sigRatio) / aspect })));
    setResult(null);
  };

  const allPages = () => {
    const here = placements.find((p) => p.pageIndex === page - 1);
    if (!here || !doc) return;
    const rest = placements.filter((p) => p.pageIndex !== page - 1 || p === here);
    const copies: SignaturePlacement[] = [];
    for (let i = 0; i < doc.numPages; i++) if (i !== page - 1 && !rest.some((p) => p.pageIndex === i)) copies.push({ ...here, pageIndex: i });
    setPlacements([...rest, ...copies]);
    setResult(null);
  };

  const apply = async () => {
    if (!pdf || !sig) return;
    setBusy(true);
    setError(null);
    try {
      const png = await canvasToPngBytes(sig);
      const extra = stampDate ? { text: `Assinado em ${new Date().toLocaleDateString(locale())}`, fontSize: 8 } : undefined;
      setResult(await signPdf(pdf.bytes, png, placements, extra));
    } catch (e) {
      setError(formatPdfError(e, 'Falha ao assinar.'));
    } finally {
      setBusy(false);
    }
  };

  const onPage = placements.map((p, i) => ({ p, i })).filter(({ p }) => p.pageIndex === page - 1);
  const total = doc?.numPages ?? pdf?.pageCount ?? 0;

  return (
    <div className="space-y-4">
      <DropZone accept="application/pdf,.pdf" multiple={false} label="Arraste o PDF que vai receber a assinatura" onFiles={(f) => { setResult(null); setDoc(null); void load(f); }} />
      <ErrorNote message={error} />
      {pdf && <PdfFileInfo pdf={pdf} />}
      {pdf?.encrypted && <p className="text-sm text-amber-700">PDF protegido: remova a senha antes.</p>}
      <Panel title="1. Sua assinatura">
        <ChipGroup value={source} onChange={setSource} options={[{ id: 'draw', label: 'Desenhar' }, { id: 'type', label: 'Digitar' }, { id: 'upload', label: 'Enviar imagem' }]} />
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {source !== 'upload' && <ColorField label="Cor da tinta" value={color} onChange={setColor} />}
          {source === 'draw' && <RangeField label="Espessura" value={pen} min={2} max={16} onChange={setPen} />}
          {source === 'type' && (
            <>
              <TextField label="Nome" value={typed} onChange={setTyped} placeholder="Maria Silva" />
              <SelectField label="Estilo" value={font} onChange={setFont} options={FONTS} />
            </>
          )}
        </div>
        <div className="mt-3">
          {source === 'draw' && <DrawPad color={color} width={pen} onChange={setDrawn} />}
          {source === 'upload' && (
            <DropZone
              accept="image/*"
              multiple={false}
              label="Foto ou scan da assinatura em papel branco"
              hint="O fundo branco é removido automaticamente"
              onFiles={async (f) => {
                if (!f[0]) return;
                const img = await loadImageToCanvas(f[0]);
                const px = get2d(img.canvas).getImageData(0, 0, img.width, img.height);
                const ink = extractInk({ data: px.data, width: img.width, height: img.height }, { threshold: 200, softness: 40, inkColor: null });
                setUploaded(trim(pixelsToCanvas(ink.data, ink.width, ink.height)));
              }}
            />
          )}
        </div>
        {sigUrl && (
          <div className="mt-3 inline-block rounded border border-slate-200 bg-white p-2">
            <img src={sigUrl} alt="Assinatura" className="h-16" />
          </div>
        )}
      </Panel>
      {doc && (
        <Panel title="2. Clique na página para posicionar (arraste para ajustar)">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <ActionButton variant="secondary" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
              Anterior
            </ActionButton>
            <span className="text-sm">
              Página {page} de {total}
            </span>
            <ActionButton variant="secondary" onClick={() => setPage((p) => Math.min(total, p + 1))} disabled={page >= total}>
              Próxima
            </ActionButton>
            <div className="w-56">
              <RangeField label="Largura da assinatura" value={sizePct} min={8} max={70} unit="%" onChange={resizeAll} />
            </div>
            {onPage.length > 0 && total > 1 && (
              <ActionButton variant="secondary" onClick={allPages}>
                Repetir em todas as páginas
              </ActionButton>
            )}
          </div>
          {!sig && <p className="mb-2 text-sm text-amber-700">Crie a assinatura no passo 1 primeiro.</p>}
          <div className="relative mx-auto max-w-2xl cursor-crosshair shadow" onClick={place}>
            <div ref={holder} />
            {sigUrl &&
              onPage.map(({ p, i }) => (
                <div
                  key={i}
                  onPointerDown={startDrag(i)}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onClick={(e) => e.stopPropagation()}
                  className="group absolute cursor-move touch-none outline-dashed outline-1 outline-blue-500"
                  style={{ left: `${p.fx * 100}%`, top: `${p.fy * 100}%`, width: `${p.fw * 100}%`, height: `${p.fh * 100}%` }}
                >
                  <img src={sigUrl} alt="" draggable={false} className="pointer-events-none h-full w-full" />
                  <button
                    type="button"
                    aria-label="Remover assinatura"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      setPlacements((list) => list.filter((_, j) => j !== i));
                      setResult(null);
                    }}
                    className="absolute -right-3 -top-3 rounded-full bg-red-600 p-1 text-white"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
          </div>
          <p className="mt-2 text-sm text-slate-500">{placements.length} assinatura(s) posicionada(s) em {new Set(placements.map((p) => p.pageIndex)).size} página(s).</p>
        </Panel>
      )}
      {doc && (
        <Panel title="3. Gerar PDF assinado">
          <CheckboxField label="Escrever “Assinado em (data)” abaixo da assinatura" checked={stampDate} onChange={(v) => { setStampDate(v); setResult(null); }} />
          <div className="mt-3 flex flex-wrap gap-2">
            <ActionButton onClick={apply} disabled={!sig || placements.length === 0 || busy}>
              {busy ? 'Assinando…' : 'Aplicar assinatura'}
            </ActionButton>
            {result && pdf && <DownloadButton onClick={() => downloadBlob(pdfBytesToBlob(result), `${stripExtension(pdf.file.name)}-assinado.pdf`)}>Baixar PDF assinado</DownloadButton>}
          </div>
          <p className="mt-2 text-xs text-slate-500">Assinatura visual (imagem), não certificado digital ICP-Brasil. Tudo fica no seu navegador.</p>
        </Panel>
      )}
    </div>
  );
}
