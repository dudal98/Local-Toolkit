import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, RotateCw, Trash2 } from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import { DropZone } from '../../components/DropZone';
import { ChipGroup, DownloadButton, ErrorNote, Panel, RangeField, SelectField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d, loadImageToCanvas } from '../../utils/canvas';
import { downloadBlob } from '../../utils/file';
import { computeImagePlacement, pdfBytesToBlob, resolvePdfPageDimensions, type PdfPageSizePreset } from '../../utils/pdf';
import { applyScanFilter, type ScanFilter } from '../../utils/pdf-edit';
import { rotatedSize } from '../../utils/image-edit';

interface ScanPage {
  id: string;
  name: string;
  source: HTMLCanvasElement;
  rotation: number;
}

const FILTERS: ReadonlyArray<{ id: ScanFilter; label: string }> = [
  { id: 'enhance', label: 'Realçar' },
  { id: 'grayscale', label: 'Cinza' },
  { id: 'bw', label: 'Preto & branco' },
  { id: 'color', label: 'Original' },
];

/** Gira, reduz para no máximo maxSide px e aplica o filtro de documento. */
function processPage(page: ScanPage, filter: ScanFilter, threshold: number, maxSide: number): HTMLCanvasElement {
  const rot = rotatedSize(page.source.width, page.source.height, page.rotation);
  const scale = Math.min(1, maxSide / Math.max(rot.width, rot.height));
  const out = createCanvas(rot.width * scale, rot.height * scale);
  const ctx = get2d(out);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((page.rotation * Math.PI) / 180);
  ctx.scale(scale, scale);
  ctx.drawImage(page.source, -page.source.width / 2, -page.source.height / 2);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const data = ctx.getImageData(0, 0, out.width, out.height);
  applyScanFilter(data, filter, threshold);
  ctx.putImageData(data, 0, 0);
  return out;
}

function Thumb({ page, filter, threshold }: { page: ScanPage; filter: ScanFilter; threshold: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const p = processPage(page, filter, threshold, 320);
    c.width = p.width;
    c.height = p.height;
    get2d(c).drawImage(p, 0, 0);
  }, [page, filter, threshold]);
  return <canvas ref={ref} className="mx-auto block h-40 w-auto max-w-full rounded border border-slate-200 bg-white dark:border-slate-700" />;
}

export default function ScanToPdf() {
  const [pages, setPages] = useState<ScanPage[]>([]);
  const [filter, setFilter] = useState<ScanFilter>('enhance');
  const [threshold, setThreshold] = useState(150);
  const [pageSize, setPageSize] = useState<PdfPageSizePreset>('a4');
  const [quality, setQuality] = useState(80);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const addFiles = async (files: File[]) => {
    setError(null);
    for (const file of files) {
      try {
        const loaded = await loadImageToCanvas(file);
        setPages((prev) => [...prev, { id: `${file.name}-${Math.random().toString(36).slice(2)}`, name: file.name, source: loaded.canvas, rotation: 0 }]);
      } catch (e) {
        setError(e instanceof Error ? e.message : `Não foi possível abrir ${file.name}.`);
      }
    }
  };

  const move = (i: number, d: number) =>
    setPages((prev) => {
      const next = [...prev];
      const j = i + d;
      if (j < 0 || j >= next.length) return prev;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const build = async () => {
    setBusy(true);
    setError(null);
    try {
      const doc = await PDFDocument.create();
      for (const page of pages) {
        const canvas = processPage(page, filter, threshold, 2400);
        const jpg = new Uint8Array(await (await canvasToBlob(canvas, 'image/jpeg', quality / 100)).arrayBuffer());
        const image = await doc.embedJpg(jpg);
        const margin = pageSize === 'fit' ? 0 : 18;
        // Em "fit", usa 150 dpi para converter px → pt.
        const imgW = pageSize === 'fit' ? (canvas.width * 72) / 150 : canvas.width;
        const imgH = pageSize === 'fit' ? (canvas.height * 72) / 150 : canvas.height;
        const dims = resolvePdfPageDimensions(imgW, imgH, pageSize, 'auto', 0);
        const pdfPage = doc.addPage([dims.width, dims.height]);
        const place = computeImagePlacement(imgW, imgH, dims.width, dims.height, margin);
        pdfPage.drawImage(image, place);
      }
      downloadBlob(pdfBytesToBlob(await doc.save()), 'digitalizacao.pdf');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao gerar o PDF.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <DropZone accept="image/*" label="Arraste fotos de documentos (ou tire fotos pelo celular)" onFiles={addFiles} />
      <ErrorNote message={error} />

      <Panel title="Tratamento">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-3 sm:col-span-2">
            <ChipGroup value={filter} onChange={setFilter} options={FILTERS} />
            {filter === 'bw' && <RangeField label="Limiar" value={threshold} onChange={setThreshold} min={60} max={230} />}
            <RangeField label="Qualidade JPEG" value={quality} onChange={setQuality} min={30} max={95} unit="%" />
          </div>
          <SelectField
            label="Página"
            value={pageSize}
            onChange={setPageSize}
            options={[
              { id: 'a4', label: 'A4' },
              { id: 'letter', label: 'Carta' },
              { id: 'fit', label: 'Tamanho da imagem' },
            ]}
          />
        </div>
      </Panel>

      {pages.length > 0 && (
        <Panel title={`${pages.length} página(s)`}>
          <ul className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {pages.map((p, i) => (
              <li key={p.id} className="rounded-lg border border-slate-200 p-2 dark:border-slate-800">
                <Thumb page={p} filter={filter} threshold={threshold} />
                <p className="mt-1 truncate text-xs text-slate-500">
                  {i + 1}. {p.name}
                </p>
                <div className="mt-1 flex justify-center gap-1">
                  {[
                    { label: 'Subir', icon: <ArrowUp className="h-3.5 w-3.5" />, run: () => move(i, -1) },
                    { label: 'Descer', icon: <ArrowDown className="h-3.5 w-3.5" />, run: () => move(i, 1) },
                    { label: 'Girar', icon: <RotateCw className="h-3.5 w-3.5" />, run: () => setPages((prev) => prev.map((x) => (x.id === p.id ? { ...x, rotation: (x.rotation + 90) % 360 } : x))) },
                    { label: 'Remover', icon: <Trash2 className="h-3.5 w-3.5" />, run: () => setPages((prev) => prev.filter((x) => x.id !== p.id)) },
                  ].map((b) => (
                    <button key={b.label} type="button" aria-label={b.label} title={b.label} onClick={b.run} className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                      {b.icon}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-4">
            <DownloadButton onClick={build} disabled={busy}>
              {busy ? 'Gerando PDF…' : 'Gerar PDF'}
            </DownloadButton>
          </div>
        </Panel>
      )}
    </div>
  );
}
