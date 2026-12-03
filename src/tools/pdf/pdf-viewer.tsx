import { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ChevronLeft, ChevronRight, Maximize, Minus, Plus, Search } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, ErrorNote, Panel, TextField } from '../../components/ui';
import { formatBytes } from '../../utils/file';
import { formatPdfError } from '../../utils/pdf';
import { extractPdfPagesText, isPasswordError, openPdf, renderPdfPage } from '../../utils/pdf-render';

export default function PdfViewer() {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [needsPassword, setNeedsPassword] = useState(false);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [texts, setTexts] = useState<string[] | null>(null);
  const [query, setQuery] = useState('');
  const [presenting, setPresenting] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const bytesRef = useRef<Uint8Array | null>(null);

  const open = async (bytes: Uint8Array, pw?: string) => {
    try {
      const d = await openPdf(bytes, pw);
      setDoc((old) => {
        void old?.destroy();
        return d;
      });
      setPage(1);
      setNeedsPassword(false);
      setError(null);
      setTexts(null);
    } catch (e) {
      if (isPasswordError(e)) {
        setNeedsPassword(true);
        setError(pw ? 'Senha incorreta.' : null);
      } else setError(formatPdfError(e, 'Não foi possível abrir o PDF.'));
    }
  };

  const load = async (files: File[]) => {
    const f = files.find((x) => /\.pdf$/i.test(x.name) || x.type === 'application/pdf');
    if (!f) return setError('Selecione um arquivo PDF.');
    setFile(f);
    setThumbs([]);
    const bytes = new Uint8Array(await f.arrayBuffer());
    bytesRef.current = bytes;
    await open(bytes);
  };

  // Página principal.
  useEffect(() => {
    if (!doc || !holder.current) return;
    let cancelled = false;
    (async () => {
      try {
        const width = presenting ? window.innerWidth : holder.current?.clientWidth ?? 800;
        const height = presenting ? window.innerHeight : Infinity;
        const p = await doc.getPage(page);
        const base = p.getViewport({ scale: 1 });
        const fit = Math.min(width / base.width, height / base.height);
        const scale = (presenting ? fit : fit * zoom) * (window.devicePixelRatio || 1);
        const canvas = await renderPdfPage(doc, page, scale, { maxSide: 8000 });
        if (cancelled) return;
        const dpr = window.devicePixelRatio || 1;
        canvas.style.width = `${canvas.width / dpr}px`;
        canvas.style.height = `${canvas.height / dpr}px`;
        canvas.className = presenting ? 'block' : 'mx-auto block shadow';
        const target = presenting ? stage.current : holder.current;
        target?.replaceChildren(canvas);
      } catch (e) {
        if (!cancelled) setError(formatPdfError(e, 'Falha ao desenhar a página.'));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [doc, page, zoom, presenting]);

  // Miniaturas (até 300).
  useEffect(() => {
    if (!doc) return;
    let cancelled = false;
    (async () => {
      const out: string[] = [];
      for (let i = 1; i <= Math.min(doc.numPages, 300); i++) {
        if (cancelled) return;
        const c = await renderPdfPage(doc, i, 0.25, { maxSide: 220 });
        out.push(c.toDataURL('image/jpeg', 0.7));
        if (i % 8 === 0 || i === Math.min(doc.numPages, 300)) setThumbs([...out]);
      }
    })().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [doc]);

  const total = doc?.numPages ?? 0;
  const go = useCallback((n: number) => setPage((p) => Math.min(total, Math.max(1, typeof n === 'number' ? n : p))), [total]);

  // Teclado: setas, PageUp/Down, espaço, Home/End, Esc.
  useEffect(() => {
    if (!doc) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) {
        e.preventDefault();
        setPage((p) => Math.min(total, p + 1));
      } else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) {
        e.preventDefault();
        setPage((p) => Math.max(1, p - 1));
      } else if (e.key === 'Home') setPage(1);
      else if (e.key === 'End') setPage(total);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doc, total]);

  useEffect(() => {
    const onFs = () => setPresenting(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const present = async () => {
    try {
      await stage.current?.parentElement?.requestFullscreen();
    } catch {
      setPresenting(true);
    }
  };

  const search = async () => {
    if (!doc || !query.trim()) return;
    const t = texts ?? (await extractPdfPagesText(doc));
    if (!texts) setTexts(t);
  };
  const q = query.trim().toLowerCase();
  const hits = texts && q ? texts.map((t, i) => ({ page: i + 1, count: t.toLowerCase().split(q).length - 1, text: t })).filter((h) => h.count > 0) : [];

  return (
    <div className="space-y-4">
      <DropZone accept="application/pdf,.pdf" multiple={false} label={file ? `${file.name} · clique para trocar` : 'Arraste um PDF para ler'} hint={file ? `${formatBytes(file.size)} · ${total} página(s)` : 'Use as setas do teclado para virar as páginas'} onFiles={load} />
      {needsPassword && (
        <Panel title="PDF protegido">
          <div className="flex items-end gap-2">
            <div className="w-64">
              <TextField label="Senha" value={password} onChange={setPassword} />
            </div>
            <ActionButton onClick={() => bytesRef.current && open(bytesRef.current, password)}>Abrir</ActionButton>
          </div>
        </Panel>
      )}
      <ErrorNote message={error} />
      {doc && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <ActionButton variant="secondary" icon={<ChevronLeft className="h-4 w-4" />} onClick={() => go(page - 1)} disabled={page <= 1}>
              Anterior
            </ActionButton>
            <span className="text-sm tabular-nums">
              <input type="number" min={1} max={total} value={page} onChange={(e) => go(Number(e.target.value) || 1)} className="w-16 rounded border border-slate-300 px-2 py-1 text-center dark:border-slate-600 dark:bg-slate-800" aria-label="Página" /> de {total}
            </span>
            <ActionButton variant="secondary" icon={<ChevronRight className="h-4 w-4" />} onClick={() => go(page + 1)} disabled={page >= total}>
              Próxima
            </ActionButton>
            <span className="mx-2 h-6 w-px bg-slate-300 dark:bg-slate-600" />
            <button type="button" aria-label="Diminuir zoom" onClick={() => setZoom((z) => Math.max(0.25, z - 0.25))} className="rounded border border-slate-300 p-1.5 dark:border-slate-600">
              <Minus className="h-4 w-4" />
            </button>
            <span className="w-14 text-center text-sm tabular-nums">{Math.round(zoom * 100)}%</span>
            <button type="button" aria-label="Aumentar zoom" onClick={() => setZoom((z) => Math.min(4, z + 0.25))} className="rounded border border-slate-300 p-1.5 dark:border-slate-600">
              <Plus className="h-4 w-4" />
            </button>
            <ActionButton icon={<Maximize className="h-4 w-4" />} onClick={present}>
              Modo apresentação
            </ActionButton>
          </div>
          <div className="grid gap-4 lg:grid-cols-[160px_1fr]">
            <div className="hidden max-h-[75vh] space-y-2 overflow-auto lg:block">
              {thumbs.map((t, i) => (
                <button key={i} type="button" onClick={() => setPage(i + 1)} className={`block w-full rounded border p-1 ${page === i + 1 ? 'border-ink dark:border-lime' : 'border-transparent'}`}>
                  <img src={t} alt={`Página ${i + 1}`} className="mx-auto max-h-40" />
                  <span className="text-[10px] text-slate-500">{i + 1}</span>
                </button>
              ))}
            </div>
            <div className="max-h-[75vh] overflow-auto rounded-lg bg-slate-100 p-3 dark:bg-slate-950">
              <div ref={holder} />
            </div>
          </div>
          <Panel title="Buscar no texto">
            <div className="flex items-end gap-2">
              <div className="w-72">
                <TextField label="Palavra ou trecho" value={query} onChange={setQuery} />
              </div>
              <ActionButton icon={<Search className="h-4 w-4" />} onClick={search} disabled={!query.trim()}>
                Buscar
              </ActionButton>
            </div>
            {texts && q && (
              <div className="mt-3 text-sm">
                {hits.length === 0 ? (
                  <p className="text-slate-500">Nada encontrado (PDFs escaneados não têm texto).</p>
                ) : (
                  <ul className="space-y-1">
                    {hits.map((h) => {
                      const at = h.text.toLowerCase().indexOf(q);
                      return (
                        <li key={h.page}>
                          <button type="button" onClick={() => setPage(h.page)} className="text-left hover:underline">
                            <strong>Página {h.page}</strong> ({h.count}×): …{h.text.slice(Math.max(0, at - 40), at + q.length + 40)}…
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </Panel>
        </>
      )}
      {/* Palco da apresentação em tela cheia. */}
      <div className={presenting ? 'fixed inset-0 z-50 flex items-center justify-center bg-black' : 'hidden'} onClick={(e) => (e.clientX > window.innerWidth / 3 ? go(page + 1) : go(page - 1))}>
        <div ref={stage} />
        {presenting && (
          <span className="absolute bottom-3 right-4 text-sm text-white/60">
            {page} / {total} · Esc para sair
          </span>
        )}
      </div>
    </div>
  );
}
