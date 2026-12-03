import { useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, ChipGroup, CopyButton, DownloadButton, ErrorNote, Panel } from '../../components/ui';
import { downloadTextFile } from '../../components/ui';
import { formatBytes, stripExtension } from '../../utils/file';
import { formatPdfError } from '../../utils/pdf';
import { openPdf } from '../../utils/pdf-render';
import { textItemsToHtml, type TextItemLite } from '../../utils/pdf-tools';

type View = 'preview' | 'html' | 'markdown';

async function extractItems(bytes: Uint8Array, onProgress: (n: number, t: number) => void): Promise<TextItemLite[][]> {
  const doc = await openPdf(bytes);
  try {
    const pages: TextItemLite[][] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      const styles = content.styles as Record<string, { fontFamily?: string }>;
      const items: TextItemLite[] = [];
      for (const it of content.items) {
        if (!('str' in it)) continue;
        const t = it.transform as number[];
        const height = it.height || Math.hypot(t[2], t[3]);
        const font = `${it.fontName} ${styles[it.fontName]?.fontFamily ?? ''}`;
        items.push({ str: it.str, height, y: t[5], hasEOL: it.hasEOL, bold: /bold|black|heavy/i.test(font) });
      }
      pages.push(items);
      page.cleanup();
      onProgress(i, doc.numPages);
    }
    return pages;
  } finally {
    await doc.destroy();
  }
}

export default function PdfToHtml() {
  const [file, setFile] = useState<File | null>(null);
  const [out, setOut] = useState<ReturnType<typeof textItemsToHtml> | null>(null);
  const [view, setView] = useState<View>('preview');
  const [progress, setProgress] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = async (files: File[]) => {
    const f = files.find((x) => /\.pdf$/i.test(x.name) || x.type === 'application/pdf');
    if (!f) return setError('Selecione um arquivo PDF.');
    setFile(f);
    setOut(null);
    setError(null);
    try {
      const pages = await extractItems(new Uint8Array(await f.arrayBuffer()), (n, t) => setProgress(`Lendo página ${n} de ${t}…`));
      if (!pages.some((p) => p.some((i) => i.str.trim()))) throw new Error('Este PDF não tem texto selecionável (é escaneado). Use o OCR antes.');
      setOut(textItemsToHtml(pages, stripExtension(f.name)));
    } catch (e) {
      setError(formatPdfError(e, 'Não foi possível converter o PDF.'));
    } finally {
      setProgress('');
    }
  };

  const base = file ? stripExtension(file.name) : 'documento';

  return (
    <div className="space-y-4">
      <DropZone accept="application/pdf,.pdf" multiple={false} label="Arraste um PDF para converter em HTML ou Markdown" hint={file ? `${file.name} · ${formatBytes(file.size)}` : 'Títulos e parágrafos são reconstruídos pelo tamanho da fonte'} onFiles={load} />
      <ErrorNote message={error} />
      {progress && <p className="text-sm text-slate-500">{progress}</p>}
      {out && (
        <Panel title="Resultado">
          <div className="flex flex-wrap items-center gap-2">
            <ChipGroup value={view} onChange={setView} options={[{ id: 'preview', label: 'Prévia' }, { id: 'html', label: 'Código HTML' }, { id: 'markdown', label: 'Markdown' }]} />
            <span className="flex-1" />
            <CopyButton text={view === 'markdown' ? out.markdown : out.html} />
            <DownloadButton onClick={() => downloadTextFile(out.html, `${base}.html`, 'text/html')}>Baixar .html</DownloadButton>
            <ActionButton variant="secondary" onClick={() => downloadTextFile(out.markdown, `${base}.md`, 'text/markdown')}>
              Baixar .md
            </ActionButton>
          </div>
          <div className="mt-3 max-h-[65vh] overflow-auto rounded border border-slate-200 p-4 dark:border-slate-700">
            {view === 'preview' ? (
              <article className="nb-prose prose prose-sm max-w-none dark:prose-invert [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:font-semibold [&_p]:my-2" dangerouslySetInnerHTML={{ __html: out.body }} />
            ) : (
              <pre className="whitespace-pre-wrap break-words font-mono text-xs">{view === 'html' ? out.html : out.markdown}</pre>
            )}
          </div>
          <p className="mt-2 text-xs text-slate-500">Converte o texto; imagens, tabelas complexas e colunas podem precisar de ajuste manual.</p>
        </Panel>
      )}
    </div>
  );
}
