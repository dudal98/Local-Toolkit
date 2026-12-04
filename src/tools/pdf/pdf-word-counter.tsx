import { useMemo, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { PdfFileInfo, usePdfFile } from '../../components/pdf-shared';
import { CodeBlock, DownloadButton, ErrorNote, Panel } from '../../components/ui';
import { downloadBlob, stripExtension } from '../../utils/file';
import { formatPdfError } from '../../utils/pdf';
import { computeTextStats, formatMinutes } from '../../utils/pdf-edit';
import { extractPdfPagesText, openPdf } from '../../utils/pdf-render';
import { locale } from '../../i18n';

export default function PdfWordCounter() {
  const { pdf, error, setError, load } = usePdfFile();
  const [pagesText, setPagesText] = useState<string[] | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const handleFiles = async (files: File[]) => {
    setPagesText(null);
    await load(files);
  };

  const analyze = async () => {
    if (!pdf) return;
    setError(null);
    setProgress({ done: 0, total: pdf.pageCount });
    try {
      const doc = await openPdf(pdf.bytes);
      try {
        setPagesText(await extractPdfPagesText(doc, (done, total) => setProgress({ done, total })));
      } finally {
        await doc.destroy();
      }
    } catch (e) {
      setError(formatPdfError(e, 'Não foi possível extrair o texto.'));
    } finally {
      setProgress(null);
    }
  };

  const fullText = useMemo(() => (pagesText ?? []).join('\n\n'), [pagesText]);
  const stats = useMemo(() => (pagesText ? computeTextStats(fullText) : null), [pagesText, fullText]);
  const perPage = useMemo(() => (pagesText ?? []).map((t) => computeTextStats(t, 0).words), [pagesText]);
  const maxWords = Math.max(1, ...perPage);

  const cards = stats
    ? [
        ['Palavras', stats.words.toLocaleString(locale())],
        ['Caracteres', stats.characters.toLocaleString(locale())],
        ['Sem espaços', stats.charactersNoSpaces.toLocaleString(locale())],
        ['Frases', stats.sentences.toLocaleString(locale())],
        ['Parágrafos', stats.paragraphs.toLocaleString(locale())],
        ['Leitura', formatMinutes(stats.readingMinutes)],
        ['Fala', formatMinutes(stats.speakingMinutes)],
        ['Média/página', Math.round(stats.words / Math.max(1, perPage.length)).toLocaleString(locale())],
      ]
    : [];

  return (
    <div className="space-y-4">
      <DropZone accept="application/pdf,.pdf" multiple={false} label="Arraste um PDF para contar palavras" onFiles={handleFiles} />
      <ErrorNote message={error} />
      {pdf && (
        <Panel>
          <PdfFileInfo pdf={pdf} />
          <button
            type="button"
            onClick={analyze}
            disabled={!!progress}
            className="mt-3 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {progress ? `Lendo página ${progress.done}/${progress.total}…` : 'Analisar texto'}
          </button>
        </Panel>
      )}

      {stats && (
        <>
          {stats.words === 0 && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
              Nenhum texto encontrado. O PDF provavelmente é digitalizado (somente imagens).
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-4">
            {cards.map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-ink bg-white p-3 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
                <p className="text-xs text-slate-500">{label}</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">{value}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Palavras por página">
              <ul className="max-h-72 space-y-1 overflow-y-auto pr-1">
                {perPage.map((w, i) => (
                  <li key={i} className="flex items-center gap-2 text-xs">
                    <span className="w-10 shrink-0 text-slate-500">p. {i + 1}</span>
                    <span className="h-3 rounded bg-indigo-500" style={{ width: `${(w / maxWords) * 100}%`, minWidth: w ? 2 : 0 }} />
                    <span className="tabular-nums text-slate-700 dark:text-slate-300">{w}</span>
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title="Palavras mais frequentes">
              <ol className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                {stats.topWords.map((w) => (
                  <li key={w.word} className="flex justify-between border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-800 dark:text-slate-200">{w.word}</span>
                    <span className="tabular-nums text-slate-500">{w.count}</span>
                  </li>
                ))}
              </ol>
            </Panel>
          </div>

          {fullText && (
            <>
              <CodeBlock label="Texto extraído" code={fullText.slice(0, 20000) + (fullText.length > 20000 ? '\n…' : '')} />
              <DownloadButton onClick={() => downloadBlob(new Blob([fullText], { type: 'text/plain;charset=utf-8' }), `${stripExtension(pdf!.file.name)}.txt`)}>
                Baixar texto (.txt)
              </DownloadButton>
            </>
          )}
        </>
      )}
    </div>
  );
}
