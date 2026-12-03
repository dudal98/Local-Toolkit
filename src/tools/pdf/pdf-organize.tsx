import { useEffect, useRef, useState } from 'react';
import { PDFDocument, degrees } from 'pdf-lib';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  Copy,
  Eraser,
  Download,
  FileText,
  RotateCcw,
  RotateCw,
  Trash2,
  Undo2,
} from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { downloadBlob, formatBytes, stripExtension } from '../../utils/file';
import {
  type OrganizePageState,
  buildExportPlan,
  computeThumbnailScale,
  createOrganizePages,
  formatPdfError,
  loadPdfJs,
  moveOrganizePage,
  pdfBytesToBlob,
  resetOrganizePages,
  rotateAllOrganizePages,
  rotateOrganizePage,
  toggleDeleteOrganizePage,
} from '../../utils/pdf';
import { duplicateOrganizePage, isBlankPage, keepParity, markSourcesDeleted, organizePageKey, reverseOrganizePages } from '../../utils/pdf-pages';

export default function PdfOrganize() {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<OrganizePageState[]>([]);
  const [thumbs, setThumbs] = useState<Record<number, string>>({});
  const [blank, setBlank] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadVersionRef = useRef(0);
  const thumbsRef = useRef<Record<number, string>>({});

  const revokeThumbs = () => {
    Object.values(thumbsRef.current).forEach((url) => URL.revokeObjectURL(url));
    thumbsRef.current = {};
  };

  useEffect(() => () => revokeThumbs(), []);

  const handleFiles = async (files: File[]) => {
    const selected = files[0];
    if (!selected) return;
    const version = ++loadVersionRef.current;
    revokeThumbs();
    setThumbs({});
    setBlank([]);
    setError(null);
    setLoading(true);
    try {
      const buffer = await selected.arrayBuffer();
      const libDoc = await PDFDocument.load(buffer);
      const rotations = libDoc.getPages().map((p) => p.getRotation().angle);
      if (loadVersionRef.current !== version) return;
      if (rotations.length < 1) {
        setFile(null);
        setPages([]);
        setError('O PDF selecionado não possui páginas.');
        return;
      }
      setFile(selected);
      setPages(createOrganizePages(rotations));

      // Miniaturas via pdfjs-dist (worker local)
      const pdfjs = await loadPdfJs();
      const doc = await pdfjs.getDocument({ data: new Uint8Array(buffer.slice(0)) }).promise;
      try {
        for (let i = 1; i <= doc.numPages; i += 1) {
          if (loadVersionRef.current !== version) return;
          const page = await doc.getPage(i);
          // Renderiza sem a rotação original; a rotação é aplicada via CSS.
          const base = page.getViewport({ scale: 1, rotation: 0 });
          const viewport = page.getViewport({
            scale: computeThumbnailScale(base.width, base.height),
            rotation: 0,
          });
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport }).promise;
          const pageIndex = i - 1;
          if (canvas.width > 0 && canvas.height > 0 && isBlankPage(ctx.getImageData(0, 0, canvas.width, canvas.height).data)) {
            if (loadVersionRef.current === version) setBlank((prev) => [...prev, pageIndex]);
          }
          const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
          canvas.width = 0;
          canvas.height = 0;
          page.cleanup();
          if (!blob || loadVersionRef.current !== version) continue;
          const url = URL.createObjectURL(blob);
          thumbsRef.current[i - 1] = url;
          setThumbs((prev) => ({ ...prev, [i - 1]: url }));
        }
      } finally {
        await doc.destroy();
      }
    } catch (err) {
      if (loadVersionRef.current !== version) return;
      setFile(null);
      setPages([]);
      setError(formatPdfError(err, 'Não foi possível ler o arquivo PDF.'));
    } finally {
      if (loadVersionRef.current === version) setLoading(false);
    }
  };

  const handleClear = () => {
    loadVersionRef.current += 1;
    revokeThumbs();
    setThumbs({});
    setBlank([]);
    setFile(null);
    setPages([]);
    setError(null);
    setLoading(false);
    setProcessing(false);
  };

  const plan = buildExportPlan(pages);

  const handleExport = async () => {
    if (!file || processing) return;
    if (!plan.valid) {
      setError(plan.error ?? 'Selecione pelo menos uma página.');
      return;
    }
    setProcessing(true);
    setError(null);
    try {
      const src = await PDFDocument.load(await file.arrayBuffer());
      const out = await PDFDocument.create();
      const copied = await out.copyPages(
        src,
        plan.operations.map((op) => op.sourceIndex),
      );
      copied.forEach((page, idx) => {
        page.setRotation(degrees(plan.operations[idx].rotation));
        out.addPage(page);
      });
      const bytes = await out.save();
      const base = stripExtension(file.name) || 'documento';
      downloadBlob(pdfBytesToBlob(bytes), `${base}-organizado.pdf`);
    } catch (err) {
      setError(formatPdfError(err, 'Erro ao exportar o PDF organizado.'));
    } finally {
      setProcessing(false);
    }
  };

  const iconBtn =
    'inline-flex items-center justify-center rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800';
  const secondaryBtn =
    'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700';

  const activeCount = pages.filter((p) => !p.deleted).length;
  const blankActive = pages.filter((p) => !p.deleted && blank.includes(p.sourceIndex)).length;

  return (
    <div className="space-y-6">
      <DropZone
        accept="application/pdf,.pdf"
        multiple={false}
        label="Arraste um arquivo PDF aqui ou clique para selecionar"
        hint="Rotacione, remova, duplique, inverta e reordene páginas; detecta páginas em branco"
        onFiles={(files) => {
          void handleFiles(files);
        }}
      />

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {file && pages.length > 0 && (
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                <FileText className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{file.name}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {formatBytes(file.size)} • {activeCount} de {pages.length} páginas mantidas
                  {loading ? ' • gerando miniaturas...' : ''}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={secondaryBtn} disabled={processing} onClick={() => setPages((p) => rotateAllOrganizePages(p, -90))}>
                <RotateCcw className="h-4 w-4" /> Todas
              </button>
              <button type="button" className={secondaryBtn} disabled={processing} onClick={() => setPages((p) => rotateAllOrganizePages(p, 90))}>
                <RotateCw className="h-4 w-4" /> Todas
              </button>
              <button type="button" className={secondaryBtn} disabled={processing} onClick={() => setPages((p) => reverseOrganizePages(p))}>
                <ArrowUpDown className="h-4 w-4" /> Inverter ordem
              </button>
              <button type="button" className={secondaryBtn} disabled={processing} onClick={() => setPages((p) => keepParity(p, 'odd'))}>
                Só ímpares
              </button>
              <button type="button" className={secondaryBtn} disabled={processing} onClick={() => setPages((p) => keepParity(p, 'even'))}>
                Só pares
              </button>
              <button type="button" className={secondaryBtn} disabled={processing || blankActive === 0} title={loading ? 'Ainda analisando as páginas' : undefined} onClick={() => setPages((p) => markSourcesDeleted(p, blank))}>
                <Eraser className="h-4 w-4" /> Remover em branco ({blankActive})
              </button>
              <button type="button" className={secondaryBtn} disabled={processing} onClick={() => setPages((p) => resetOrganizePages(p))}>
                <Undo2 className="h-4 w-4" /> Restaurar
              </button>
              <button type="button" className={secondaryBtn} disabled={processing} onClick={handleClear}>
                <Trash2 className="h-4 w-4" /> Limpar
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {pages.map((page, idx) => {
              const thumb = thumbs[page.sourceIndex];
              return (
                <div
                  key={organizePageKey(page)}
                  className={`flex flex-col gap-2 rounded-lg border p-2 ${
                    page.deleted
                      ? 'border-rose-300 bg-rose-50/60 opacity-60 dark:border-rose-900 dark:bg-rose-950/30'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="flex h-40 items-center justify-center overflow-hidden rounded bg-slate-100 dark:bg-slate-800">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={`Página ${page.originalPageNumber}`}
                        className="max-h-36 max-w-[9rem] shadow transition-transform"
                        style={{ transform: `rotate(${page.rotation}deg)` }}
                      />
                    ) : (
                      <FileText className="h-8 w-8 text-slate-400" />
                    )}
                  </div>
                  <p className="text-center text-xs text-slate-600 dark:text-slate-300">
                    Página {page.originalPageNumber}
                    {page.copy ? ` (cópia ${page.copy})` : ''} • {page.rotation}°
                    {blank.includes(page.sourceIndex) ? ' • em branco' : ''}
                  </p>
                  <div className="flex flex-wrap justify-center gap-1">
                    <button type="button" className={iconBtn} aria-label="Mover para a esquerda" disabled={idx === 0 || processing} onClick={() => setPages((p) => moveOrganizePage(p, idx, idx - 1))}>
                      <ArrowLeft className="h-4 w-4" />
                    </button>
                    <button type="button" className={iconBtn} aria-label="Rotacionar à esquerda" disabled={processing} onClick={() => setPages((p) => rotateOrganizePage(p, idx, -90))}>
                      <RotateCcw className="h-4 w-4" />
                    </button>
                    <button type="button" className={iconBtn} aria-label="Rotacionar à direita" disabled={processing} onClick={() => setPages((p) => rotateOrganizePage(p, idx, 90))}>
                      <RotateCw className="h-4 w-4" />
                    </button>
                    <button type="button" className={iconBtn} aria-label="Duplicar página" disabled={processing} onClick={() => setPages((p) => duplicateOrganizePage(p, idx))}>
                      <Copy className="h-4 w-4" />
                    </button>
                    <button type="button" className={iconBtn} aria-label={page.deleted ? 'Restaurar página' : 'Remover página'} disabled={processing} onClick={() => setPages((p) => toggleDeleteOrganizePage(p, idx))}>
                      {page.deleted ? <Undo2 className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
                    </button>
                    <button type="button" className={iconBtn} aria-label="Mover para a direita" disabled={idx === pages.length - 1 || processing} onClick={() => setPages((p) => moveOrganizePage(p, idx, idx + 1))}>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {!plan.valid && plan.error && <p className="text-xs text-rose-600 dark:text-rose-400">{plan.error}</p>}

          <button
            type="button"
            onClick={() => void handleExport()}
            disabled={processing || !plan.valid}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {processing ? 'Processando...' : 'Exportar PDF organizado'}
          </button>
        </div>
      )}
    </div>
  );
}
