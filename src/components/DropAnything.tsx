import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { ArrowRight, ClipboardPaste, Plus, ShieldCheck, X } from 'lucide-react';
import { TOOLS } from '../registry/tools';
import { formatBytes } from '../utils/file';
import { classifyFileForRouting, recommendToolsForFile } from '../utils/files';
import { classifyText, setPendingFiles } from '../utils/drop-router';

const KINDS = ['Imagem', 'PDF', 'CSV', 'JSON', 'ZIP', 'Texto', 'Áudio', 'Vídeo', 'SVG', 'Fonte'];

interface Result {
  title: string;
  detail: string;
  files: File[];
  toolIds: string[];
}

const META = TOOLS.map((t) => ({ id: t.id, name: t.name, description: t.description, category: t.category, keywords: t.keywords }));

/** Lê só o começo do arquivo para reconhecer o tipo pelos bytes. */
async function headBytes(file: File): Promise<Uint8Array> {
  return new Uint8Array(await file.slice(0, 64 * 1024).arrayBuffer());
}

/** Cartão da página inicial: solte, escolha ou cole qualquer coisa e vá direto para a ferramenta certa. */
export function DropAnything({ onSelectTool }: { onSelectTool: (id: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const handleFiles = async (files: File[]) => {
    if (!files.length) return;
    setNote(null);
    const first = files[0];
    const cls = classifyFileForRouting(await headBytes(first), first.name, first.type);
    const recs = recommendToolsForFile({ ...cls, byteLength: first.size }, META).slice(0, 6);
    setResult({
      title: files.length > 1 ? `${files.length} arquivos` : first.name,
      detail: `${cls.signature.label} · ${formatBytes(files.reduce((a, f) => a + f.size, 0))}`,
      files,
      toolIds: recs.map((r) => r.tool.id),
    });
  };

  const handleText = (text: string) => {
    const guess = classifyText(text);
    const file = new File([text], guess.fileName, { type: guess.mime });
    setNote(null);
    setResult({ title: guess.label, detail: `${text.length.toLocaleString('pt-BR')} caractere(s) colado(s)`, files: [file], toolIds: guess.toolIds });
  };

  // Ctrl+V em qualquer ponto da página inicial (menos dentro de campos de texto).
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.closest('input, textarea, [contenteditable="true"]') !== null)) return;
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length) {
        e.preventDefault();
        void handleFiles(files);
        return;
      }
      const text = e.clipboardData?.getData('text/plain') ?? '';
      if (text.trim()) {
        e.preventDefault();
        handleText(text);
      }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Botão "Colar": usa a API da área de transferência quando o navegador permite.
  const pasteFromButton = async () => {
    const clip = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
    try {
      if (clip && 'read' in clip) {
        const items = await clip.read();
        for (const item of items) {
          const img = item.types.find((t) => t.startsWith('image/'));
          if (img) {
            const blob = await item.getType(img);
            await handleFiles([new File([blob], `colado.${img.split('/')[1] || 'png'}`, { type: img })]);
            return;
          }
        }
      }
      const text = clip ? await clip.readText() : '';
      if (text.trim()) handleText(text);
      else setNote('A área de transferência está vazia.');
    } catch {
      setNote('O navegador não liberou a leitura da área de transferência. Use Ctrl+V nesta página.');
    }
  };

  const onDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    setDragging(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length) void handleFiles(files);
    else {
      const text = e.dataTransfer.getData('text/plain');
      if (text.trim()) handleText(text);
    }
  };

  const tools = useMemo(() => (result ? result.toolIds.map((id) => TOOLS.find((t) => t.id === id)).filter((t): t is (typeof TOOLS)[number] => !!t) : []), [result]);

  const open = (id: string) => {
    if (result) setPendingFiles(result.files);
    onSelectTool(id);
  };

  return (
    <section
      aria-label="Solte qualquer coisa"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={onDrop}
      className={`relative overflow-hidden rounded-[2rem] border-2 border-ink p-6 shadow-[0_6px_0_0_#191A23] transition-colors sm:p-8 dark:border-lime dark:shadow-[0_6px_0_0_#B9FF66] ${
        dragging ? 'bg-lime-soft dark:bg-slate-800' : 'bg-lime dark:bg-slate-900'
      }`}
      style={{ backgroundImage: 'repeating-linear-gradient(135deg, rgba(25,26,35,0.06) 0 2px, transparent 2px 14px)' }}
    >
      <span className="absolute right-5 top-5 hidden rounded-md border-2 border-ink bg-white px-2 py-0.5 font-mono text-[11px] font-bold uppercase tracking-wider text-ink sm:inline-block dark:border-lime dark:bg-slate-900 dark:text-lime">
        Drop universal
      </span>
      <button
        type="button"
        onClick={() => input.current?.click()}
        aria-label="Escolher arquivo"
        className="mb-5 flex h-16 w-16 -rotate-3 items-center justify-center rounded-2xl border-2 border-ink bg-white text-ink shadow-[4px_4px_0_0_#191A23] transition-transform hover:rotate-0 dark:border-lime dark:bg-slate-950 dark:text-lime dark:shadow-[4px_4px_0_0_#B9FF66]"
      >
        <Plus className="h-8 w-8" />
      </button>
      <h2 className="text-4xl font-bold uppercase leading-none tracking-tight text-ink sm:text-5xl dark:text-white">{dragging ? 'Pode soltar' : 'Solte qualquer coisa'}</h2>
      <p className="mt-2 text-lg font-medium text-ink dark:text-slate-200">A gente descobre o que é e abre a ferramenta certa.</p>
      <div className="mt-4 flex flex-wrap gap-1.5">
        {KINDS.map((k) => (
          <span key={k} className="rounded-md border-2 border-ink bg-white px-2 py-0.5 font-mono text-[11px] font-bold uppercase text-ink dark:border-slate-600 dark:bg-slate-950 dark:text-slate-200">
            {k}
          </span>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => input.current?.click()} className="rounded-xl bg-ink px-6 py-3 text-base font-bold text-white transition-colors hover:bg-ink-soft dark:bg-lime dark:text-ink">
          Escolher arquivo
        </button>
        <button
          type="button"
          onClick={() => void pasteFromButton()}
          className="inline-flex items-center gap-2 rounded-xl border-2 border-ink bg-white px-5 py-2.5 text-base font-bold text-ink shadow-[3px_3px_0_0_#191A23] transition-transform hover:-translate-y-0.5 dark:border-slate-500 dark:bg-slate-950 dark:text-slate-100 dark:shadow-none"
        >
          <ClipboardPaste className="h-5 w-5" /> Colar
          <kbd className="rounded border border-ink px-1.5 font-mono text-xs dark:border-slate-500">Ctrl</kbd>
          <kbd className="rounded border border-ink px-1.5 font-mono text-xs dark:border-slate-500">V</kbd>
        </button>
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold uppercase tracking-wider text-ink dark:text-slate-300">
          <ShieldCheck className="h-4 w-4" /> Nada sai deste aparelho
        </span>
      </div>
      <input
        ref={input}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          void handleFiles(files);
        }}
      />
      {note && <p className="mt-3 text-sm font-medium text-ink dark:text-amber-300">{note}</p>}

      {result && (
        <div className="relative mt-6 rounded-2xl border-2 border-ink bg-white p-4 text-ink dark:border-slate-50 dark:bg-slate-950 dark:text-slate-100 shadow-hard-sm dark:shadow-hard-light-sm">
          <button type="button" aria-label="Limpar" onClick={() => setResult(null)} className="absolute right-3 top-3 rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="h-4 w-4" />
          </button>
          <p className="pr-8 font-bold">{result.title}</p>
          <p className="text-sm text-slate-600 dark:text-slate-400">{result.detail}</p>
          {tools.length ? (
            <>
              <p className="mt-3 text-xs font-bold uppercase tracking-wider text-slate-500">Abrir com</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {tools.map((t, i) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => open(t.id)}
                    className={`group flex items-start justify-between gap-2 rounded-xl border-2 p-3 text-left transition-colors ${
                      i === 0 ? 'border-ink bg-lime text-ink' : 'border-slate-200 hover:border-ink hover:bg-lime-soft dark:border-slate-700 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-bold">{t.name}</span>
                      <span className={`line-clamp-2 text-xs ${i === 0 ? 'text-ink/80' : 'text-slate-500 dark:text-slate-400'}`}>{t.description}</span>
                    </span>
                    <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
                  </button>
                ))}
              </div>
              <p className="mt-3 text-xs text-slate-500">A ferramenta abre com o conteúdo já carregado quando aceita esse tipo; se não, é só colar ou escolher de novo lá dentro.</p>
            </>
          ) : (
            <p className="mt-3 text-sm">Nenhuma ferramenta específica para esse tipo. Experimente o Inspetor de Tipo de Arquivo.</p>
          )}
        </div>
      )}
    </section>
  );
}
