import { useEffect, useRef, useState, type DragEvent } from 'react';
import { FilePlus, FolderOpen, Upload } from 'lucide-react';
import { t, tx } from '../i18n';

export interface PickedFile {
  file: File;
  /** Caminho relativo com "/" (pasta/sub/arquivo.ext) ou só o nome. */
  path: string;
}

async function readEntry(entry: FileSystemEntry, out: PickedFile[]): Promise<void> {
  if (entry.isFile) {
    const file = await new Promise<File>((ok, fail) => (entry as FileSystemFileEntry).file(ok, fail));
    out.push({ file, path: entry.fullPath.replace(/^\//, '') });
    return;
  }
  if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    // readEntries devolve no máximo ~100 itens por chamada: repete até vir vazio.
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((ok, fail) => reader.readEntries(ok, fail));
      if (batch.length === 0) break;
      for (const child of batch) await readEntry(child, out);
    }
  }
}

/** Seletor de arquivos e pastas inteiras (arrastar pasta ou botão com webkitdirectory). */
export function FolderPicker({ onFiles, label = 'Arraste arquivos ou pastas aqui', allowFiles = true }: { onFiles: (files: PickedFile[]) => void; label?: string; allowFiles?: boolean }) {
  const dirRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    dirRef.current?.setAttribute('webkitdirectory', '');
    dirRef.current?.setAttribute('directory', '');
  }, []);

  const fromList = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    onFiles(Array.from(list).map((file) => ({ file, path: file.webkitRelativePath || file.name })));
  };

  const onDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const items = Array.from(e.dataTransfer.items ?? []);
    const entries = items.map((i) => i.webkitGetAsEntry?.() ?? null).filter((x): x is FileSystemEntry => x !== null);
    if (entries.length === 0) {
      fromList(e.dataTransfer.files);
      return;
    }
    setBusy(true);
    try {
      const out: PickedFile[] = [];
      for (const entry of entries) await readEntry(entry, out);
      if (out.length) onFiles(out);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      className={`flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
        dragging
          ? 'border-ink bg-lime/40 dark:border-lime dark:bg-lime/10'
          : 'border-ink bg-white hover:bg-lime/20 dark:border-slate-400 dark:bg-slate-900 dark:hover:border-lime'
      }`}
    >
      <span className="flex h-12 w-12 -rotate-3 items-center justify-center rounded-xl border-2 border-ink bg-lime text-ink shadow-hard-sm dark:border-slate-100 dark:shadow-hard-light-sm">
        <Upload className="h-6 w-6" strokeWidth={2.25} />
      </span>
      <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{busy ? t('Lendo a pasta…') : tx(label)}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" onClick={() => dirRef.current?.click()} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-lime hover:text-ink dark:border-slate-600">
          <FolderOpen className="h-4 w-4" /> {t('Escolher pasta')}
        </button>
        {allowFiles && (
          <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-lime hover:text-ink dark:border-slate-600">
            <FilePlus className="h-4 w-4" /> {t('Escolher arquivos')}
          </button>
        )}
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">{t('Os arquivos são lidos só no seu navegador; nada é enviado.')}</p>
      <input ref={dirRef} type="file" multiple className="hidden" onChange={(e) => { fromList(e.target.files); e.target.value = ''; }} />
      <input ref={fileRef} type="file" multiple className="hidden" onChange={(e) => { fromList(e.target.files); e.target.value = ''; }} />
    </div>
  );
}
