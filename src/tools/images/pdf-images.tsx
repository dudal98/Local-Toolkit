import { useEffect, useMemo, useRef, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { PdfFileInfo, usePdfFile } from '../../components/pdf-shared';
import { ActionButton, CheckboxField, DownloadButton, ErrorNote, NumberField, Panel } from '../../components/ui';
import { canvasToBlob, pixelsToCanvas } from '../../utils/canvas';
import { downloadAsZip, downloadBlob, formatBytes, stripExtension } from '../../utils/file';
import { formatPdfError } from '../../utils/pdf';
import { extractPdfImages, type ExtractedPdfImage } from '../../utils/pdf-images';

interface ReadyImage {
  item: ExtractedPdfImage;
  url: string | null;
  blob: Blob | null;
  ext: string;
  filename: string;
}

function formatPages(pages: readonly number[]): string {
  if (pages.length === 0) return 'Página não identificada';
  if (pages.length === 1) return `Página ${pages[0]}`;
  if (pages.length <= 4) return `Páginas ${pages.join(', ')}`;
  return `Páginas ${pages.slice(0, 3).join(', ')}… (${pages.length})`;
}

async function prepareImage(item: ExtractedPdfImage, index: number, baseName: string): Promise<ReadyImage> {
  const num = String(index + 1).padStart(3, '0');
  const pageTag = item.pages.length ? `-p${item.pages[0]}` : '';

  if (item.kind === 'jpeg' && item.jpegBytes) {
    const blob = new Blob([item.jpegBytes.slice()], { type: 'image/jpeg' });
    return { item, url: URL.createObjectURL(blob), blob, ext: 'jpg', filename: `${baseName}${pageTag}-img${num}.jpg` };
  }

  if (item.kind === 'jp2' && item.jp2Bytes) {
    const blob = new Blob([item.jp2Bytes.slice()], { type: 'image/jp2' });
    return { item, url: null, blob, ext: 'jp2', filename: `${baseName}${pageTag}-img${num}.jp2` };
  }

  if (item.kind === 'rgba' && item.rgba) {
    const canvas = pixelsToCanvas(item.rgba, item.width, item.height);
    const blob = await canvasToBlob(canvas, 'image/png');
    canvas.width = 0;
    return { item, url: URL.createObjectURL(blob), blob, ext: 'png', filename: `${baseName}${pageTag}-img${num}.png` };
  }

  return { item, url: null, blob: null, ext: 'bin', filename: `${baseName}${pageTag}-img${num}.bin` };
}

export default function PdfImages() {
  const { pdf, error: pdfError, loading: pdfLoading, load } = usePdfFile();
  const [images, setImages] = useState<ReadyImage[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [minSide, setMinSide] = useState(0);
  const [hideMasks, setHideMasks] = useState(false);
  const urlsRef = useRef<string[]>([]);

  const revokeAll = (list: readonly string[]) => {
    for (const u of list) URL.revokeObjectURL(u);
  };

  useEffect(() => () => revokeAll(urlsRef.current), []);

  useEffect(() => {
    if (!pdf) {
      revokeAll(urlsRef.current);
      urlsRef.current = [];
      setImages([]);
      return;
    }

    let cancelled = false;
    (async () => {
      setBusy(true);
      setError(null);
      try {
        const extracted = await extractPdfImages(pdf.bytes);
        const baseName = stripExtension(pdf.file.name);
        const prepared: ReadyImage[] = [];
        for (let i = 0; i < extracted.length; i++) {
          if (cancelled) break;
          prepared.push(await prepareImage(extracted[i], i, baseName));
        }
        if (cancelled) {
          revokeAll(prepared.map((p) => p.url).filter((u): u is string => !!u));
          return;
        }
        revokeAll(urlsRef.current);
        urlsRef.current = prepared.map((p) => p.url).filter((u): u is string => !!u);
        setImages(prepared);
      } catch (e) {
        if (!cancelled) setError(formatPdfError(e, 'Não foi possível extrair as imagens deste PDF.'));
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pdf]);

  const filtered = useMemo(
    () =>
      images.filter((r) => {
        if (minSide > 0 && Math.max(r.item.width, r.item.height) < minSide) return false;
        if (hideMasks && r.item.colorSpace === 'Máscara') return false;
        return true;
      }),
    [images, minSide, hideMasks],
  );

  const downloadable = useMemo(() => filtered.filter((r) => r.blob !== null), [filtered]);

  const downloadAll = async () => {
    if (!pdf || downloadable.length === 0) return;
    if (downloadable.length === 1 && downloadable[0].blob) {
      downloadBlob(downloadable[0].blob, downloadable[0].filename);
      return;
    }
    await downloadAsZip(
      downloadable.map((r) => ({ name: r.filename, data: r.blob! })),
      `${stripExtension(pdf.file.name)}-imagens.zip`,
    );
  };

  return (
    <div className="space-y-4">
      <DropZone accept="application/pdf,.pdf" multiple={false} label="Arraste um PDF para extrair as imagens embutidas" hint="Extrai as imagens originais de dentro do PDF, sem renderizar páginas inteiras" onFiles={load} />
      <ErrorNote message={pdfError ?? error} />

      {pdf && (
        <Panel title="Documento">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <PdfFileInfo pdf={pdf} />
            {!busy && (
              <span className="rounded-full bg-lime px-2.5 py-0.5 text-xs font-medium text-ink">
                {images.length === 0 ? 'Nenhuma imagem embutida' : `${images.length} ${images.length === 1 ? 'imagem encontrada' : 'imagens encontradas'}`}
              </span>
            )}
          </div>
          {(pdfLoading || busy) && <p className="mt-2 text-sm text-slate-500">Lendo e decodificando imagens do PDF…</p>}
        </Panel>
      )}

      {images.length > 0 && (
        <>
          <Panel title="Filtros e download">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="flex flex-wrap items-end gap-4">
                <div className="w-44">
                  <NumberField label="Tamanho mínimo (px)" value={minSide} min={0} step={16} onChange={(v) => setMinSide(Math.max(0, v))} />
                </div>
                <div className="pb-2">
                  <CheckboxField label="Ocultar máscaras (1 bit)" checked={hideMasks} onChange={setHideMasks} />
                </div>
              </div>
              <DownloadButton onClick={downloadAll} disabled={downloadable.length === 0}>
                {downloadable.length === 1 ? 'Baixar 1 imagem' : `Baixar ${downloadable.length} imagens (.zip)`}
              </DownloadButton>
            </div>
          </Panel>

          <Panel title={`Imagens (${filtered.length})`}>
            {filtered.length === 0 ? (
              <p className="text-sm text-slate-500">Nenhuma imagem corresponde aos filtros atuais.</p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((r) => (
                  <div key={r.item.id} className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                    <div
                      className="flex h-44 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900"
                      style={{
                        backgroundImage:
                          'linear-gradient(45deg,#e2e8f0 25%,transparent 25%),linear-gradient(-45deg,#e2e8f0 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#e2e8f0 75%),linear-gradient(-45deg,transparent 75%,#e2e8f0 75%)',
                        backgroundSize: '12px 12px',
                        backgroundPosition: '0 0,0 6px,6px -6px,-6px 0',
                      }}
                    >
                      {r.url ? (
                        <img src={r.url} alt={r.filename} className="max-h-full max-w-full object-contain" />
                      ) : (
                        <span className="text-center text-xs text-slate-500">
                          {r.item.kind === 'jp2' ? 'JPEG 2000 (.jp2) — sem prévia no navegador' : `Formato interno (${r.item.filter})`}
                        </span>
                      )}
                    </div>
                    <div className="mt-3 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                      <p className="truncate font-medium text-slate-900 dark:text-slate-100">{r.filename}</p>
                      <p>
                        {r.item.width} × {r.item.height} px · {r.ext.toUpperCase()} · {r.blob ? formatBytes(r.blob.size) : formatBytes(r.item.rawBytes)}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400">
                        {formatPages(r.item.pages)} · {r.item.colorSpace}
                      </p>
                    </div>
                    <div className="mt-3">
                      {r.blob ? (
                        <ActionButton variant="secondary" onClick={() => downloadBlob(r.blob!, r.filename)}>
                          Baixar {r.ext.toUpperCase()}
                        </ActionButton>
                      ) : (
                        <span className="text-xs text-amber-600 dark:text-amber-400">Compressão {r.item.filter} não decodificável no navegador</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
