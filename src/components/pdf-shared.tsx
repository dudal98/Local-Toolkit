import { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { formatBytes } from '../utils/file';
import { formatPdfError } from '../utils/pdf';
import { hasEncryptDictionary } from '../utils/pdf-edit';
import { openPdf, renderPdfPage } from '../utils/pdf-render';

export interface LoadedPdf {
  file: File;
  bytes: Uint8Array;
  /** 0 quando o PDF está cifrado de um jeito que impede contar as páginas. */
  pageCount: number;
  encrypted: boolean;
}

/** Lê um PDF escolhido pelo usuário e informa páginas e criptografia. */
export function usePdfFile() {
  const [pdf, setPdf] = useState<LoadedPdf | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = async (files: File[]) => {
    const file = files.find((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
    setError(null);
    if (!file) {
      setError('Selecione um arquivo PDF.');
      return;
    }
    setLoading(true);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      try {
        const doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
        setPdf({ file, bytes, pageCount: doc.getPageCount(), encrypted: doc.isEncrypted });
      } catch (err) {
        // AES-256 com fluxos de objetos cifrados: o pdf-lib não abre, mas dá para desbloquear.
        if (!hasEncryptDictionary(bytes)) throw err;
        setPdf({ file, bytes, pageCount: 0, encrypted: true });
      }
    } catch (e) {
      setPdf(null);
      setError(formatPdfError(e, 'Não foi possível ler este PDF.'));
    } finally {
      setLoading(false);
    }
  };

  return { pdf, setPdf, error, setError, loading, load };
}

export function PdfFileInfo({ pdf }: { pdf: LoadedPdf }) {
  return (
    <p className="text-sm text-slate-600 dark:text-slate-300">
      <span className="font-medium text-slate-900 dark:text-slate-100">{pdf.file.name}</span> · {pdf.pageCount > 0 ? `${pdf.pageCount} página(s)` : 'páginas ocultas pela senha'} ·{' '}
      {formatBytes(pdf.file.size)}
      {pdf.encrypted && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">protegido</span>}
    </p>
  );
}

/** Renderiza uma página (1-based) dos bytes informados. Re-renderiza quando os bytes mudam. */
export function PdfPagePreview({ bytes, page = 1, maxSide = 900, className = '' }: { bytes: Uint8Array | null; page?: number; maxSide?: number; className?: string }) {
  const holder = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!bytes || !holder.current) return;
    let cancelled = false;
    (async () => {
      try {
        const doc = await openPdf(bytes);
        try {
          const canvas = await renderPdfPage(doc, Math.min(page, doc.numPages), 1.5, { maxSide });
          if (cancelled || !holder.current) return;
          canvas.className = 'mx-auto block h-auto max-h-[70vh] max-w-full rounded shadow';
          holder.current.replaceChildren(canvas);
          setError(null);
        } finally {
          await doc.destroy();
        }
      } catch (e) {
        if (!cancelled) setError(formatPdfError(e, 'Não foi possível pré-visualizar a página.'));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bytes, page, maxSide]);

  return (
    <div className={className}>
      <div ref={holder} className="min-h-24 rounded bg-slate-100 p-2 dark:bg-slate-950" />
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </div>
  );
}
