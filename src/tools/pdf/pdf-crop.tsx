import { useEffect, useRef, useState } from 'react';
import { Wand2 } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { PdfFileInfo, usePdfFile } from '../../components/pdf-shared';
import { ActionButton, DownloadButton, ErrorNote, NumberField, Panel, TextField } from '../../components/ui';
import { downloadBlob, stripExtension } from '../../utils/file';
import { formatPdfError, parsePageRanges, pdfBytesToBlob } from '../../utils/pdf';
import { MM_TO_PT, cropPdfMargins, type CropMargins } from '../../utils/pdf-edit';
import { openPdf, renderPdfPage } from '../../utils/pdf-render';

const ZERO: CropMargins = { top: 0, right: 0, bottom: 0, left: 0 };

/** Encontra a caixa de conteúdo não-branco (pixels) e devolve margens em fração da página. */
function detectContentMargins(canvas: HTMLCanvasElement): CropMargins {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const { width, height } = canvas;
  const d = ctx.getImageData(0, 0, width, height).data;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      if (d[o] < 235 || d[o + 1] < 235 || d[o + 2] < 235) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return ZERO;
  return { left: minX / width, right: (width - 1 - maxX) / width, top: minY / height, bottom: (height - 1 - maxY) / height };
}

export default function PdfCrop() {
  const { pdf, error, setError, load } = usePdfFile();
  const [marginsMm, setMarginsMm] = useState<CropMargins>({ top: 10, right: 10, bottom: 10, left: 10 });
  const [pageSizeMm, setPageSizeMm] = useState<{ w: number; h: number } | null>(null);
  const [pages, setPages] = useState('');
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pageCanvas = useRef<HTMLCanvasElement | null>(null);

  // Renderiza a primeira página uma vez por arquivo.
  useEffect(() => {
    if (!pdf || pdf.encrypted) return;
    let cancelled = false;
    (async () => {
      try {
        const doc = await openPdf(pdf.bytes);
        try {
          const page = await doc.getPage(1);
          const vp = page.getViewport({ scale: 1 });
          setPageSizeMm({ w: vp.width / MM_TO_PT, h: vp.height / MM_TO_PT });
          const c = await renderPdfPage(doc, 1, 1.2, { maxSide: 900 });
          if (!cancelled) {
            pageCanvas.current = c;
            draw();
          }
        } finally {
          await doc.destroy();
        }
      } catch (e) {
        if (!cancelled) setError(formatPdfError(e, 'Não foi possível pré-visualizar.'));
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdf]);

  const draw = () => {
    const src = pageCanvas.current;
    const canvas = canvasRef.current;
    if (!src || !canvas || !pageSizeMmRef.current) return;
    const size = pageSizeMmRef.current;
    canvas.width = src.width;
    canvas.height = src.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(src, 0, 0);
    const m = marginsRef.current;
    const sx = src.width / size.w;
    const sy = src.height / size.h;
    ctx.fillStyle = 'rgba(15,23,42,0.45)';
    ctx.fillRect(0, 0, src.width, m.top * sy);
    ctx.fillRect(0, src.height - m.bottom * sy, src.width, m.bottom * sy);
    ctx.fillRect(0, m.top * sy, m.left * sx, src.height - (m.top + m.bottom) * sy);
    ctx.fillRect(src.width - m.right * sx, m.top * sy, m.right * sx, src.height - (m.top + m.bottom) * sy);
    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 2;
    ctx.strokeRect(m.left * sx, m.top * sy, src.width - (m.left + m.right) * sx, src.height - (m.top + m.bottom) * sy);
  };

  const marginsRef = useRef(marginsMm);
  marginsRef.current = marginsMm;
  const pageSizeMmRef = useRef(pageSizeMm);
  pageSizeMmRef.current = pageSizeMm;
  useEffect(draw, [marginsMm, pageSizeMm]);

  const autoDetect = () => {
    if (!pageCanvas.current || !pageSizeMm) return;
    const f = detectContentMargins(pageCanvas.current);
    const pad = 3; // mm de respiro
    const round = (v: number) => Math.max(0, Math.floor(v - pad));
    setMarginsMm({ top: round(f.top * pageSizeMm.h), bottom: round(f.bottom * pageSizeMm.h), left: round(f.left * pageSizeMm.w), right: round(f.right * pageSizeMm.w) });
  };

  const setMargin = (k: keyof CropMargins, v: number) => setMarginsMm((m) => ({ ...m, [k]: Math.max(0, Number.isFinite(v) ? v : 0) }));

  const apply = async () => {
    if (!pdf) return;
    setBusy(true);
    setError(null);
    try {
      let indices: number[] | undefined;
      if (pages.trim()) {
        const parsed = parsePageRanges(pages, pdf.pageCount);
        if (!parsed.valid) throw new Error(parsed.error ?? 'Intervalo de páginas inválido.');
        indices = parsed.indices;
      }
      const pt: CropMargins = {
        top: marginsMm.top * MM_TO_PT,
        right: marginsMm.right * MM_TO_PT,
        bottom: marginsMm.bottom * MM_TO_PT,
        left: marginsMm.left * MM_TO_PT,
      };
      const out = await cropPdfMargins(pdf.bytes, pt, indices);
      downloadBlob(pdfBytesToBlob(out), `${stripExtension(pdf.file.name)}-recortado.pdf`);
    } catch (e) {
      setError(formatPdfError(e, 'Falha ao recortar o PDF.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <DropZone accept="application/pdf,.pdf" multiple={false} label="Arraste um PDF para cortar as margens" onFiles={(f) => void load(f)} />
      <ErrorNote message={error} />
      {pdf && <PdfFileInfo pdf={pdf} />}

      {pdf && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <Panel title="Página 1 — área mantida em destaque">
            <canvas ref={canvasRef} className="mx-auto block h-auto max-h-[65vh] max-w-full rounded shadow" />
          </Panel>
          <Panel title="Margens a remover (mm)">
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Superior" value={marginsMm.top} min={0} onChange={(v) => setMargin('top', v)} />
              <NumberField label="Inferior" value={marginsMm.bottom} min={0} onChange={(v) => setMargin('bottom', v)} />
              <NumberField label="Esquerda" value={marginsMm.left} min={0} onChange={(v) => setMargin('left', v)} />
              <NumberField label="Direita" value={marginsMm.right} min={0} onChange={(v) => setMargin('right', v)} />
            </div>
            <div className="mt-3">
              <TextField label="Páginas (vazio = todas; ex.: 1-3, 5)" value={pages} onChange={setPages} />
            </div>
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              O recorte ajusta a área visível (CropBox) sem reprocessar o conteúdo: texto continua selecionável e nada é perdido.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <ActionButton variant="secondary" icon={<Wand2 className="h-4 w-4" />} onClick={autoDetect} disabled={!pageSizeMm}>
                Detectar margens brancas
              </ActionButton>
              <DownloadButton onClick={apply} disabled={busy || pdf.encrypted}>
                {busy ? 'Recortando…' : 'Recortar e baixar'}
              </DownloadButton>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
