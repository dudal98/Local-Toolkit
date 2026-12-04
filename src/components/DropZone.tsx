import { useEffect, useRef, useState, type DragEvent } from 'react';
import { Upload } from 'lucide-react';
import { takePendingFiles } from '../utils/drop-router';
import { tx } from '../i18n';

interface DropZoneProps {
  accept?: string;
  multiple?: boolean;
  label?: string;
  hint?: string;
  onFiles: (files: File[]) => void;
}

/** Área de drag-and-drop e seleção de arquivos 100% em memória. */
export function DropZone({
  accept,
  multiple = true,
  label = 'Arraste arquivos aqui ou clique para selecionar',
  hint = 'Processamento 100% local no seu navegador — nada é enviado para servidores',
  onFiles,
}: DropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  // Arquivo solto em "Solte qualquer coisa" na página inicial chega já carregado.
  useEffect(() => {
    const files = takePendingFiles(accept, multiple);
    if (files) onFiles(files);
    // Só ao montar: a entrega acontece uma única vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    onFiles(Array.from(fileList));
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => inputRef.current?.click()}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
      className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
        dragging
          ? 'border-ink bg-lime/40 dark:border-lime dark:bg-lime/10'
          : 'border-ink bg-white hover:bg-lime/20 dark:border-slate-400 dark:bg-slate-900 dark:hover:border-lime'
      }`}
    >
      <span className="mb-3 flex h-12 w-12 -rotate-3 items-center justify-center rounded-xl border-2 border-ink bg-lime text-ink shadow-hard-sm dark:border-slate-100 dark:shadow-hard-light-sm">
        <Upload className="h-6 w-6" strokeWidth={2.25} />
      </span>
      <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{tx(label)}</p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{tx(hint)}</p>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
}
