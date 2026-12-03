import { useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { StatCard, StatGrid } from '../../components/calc-ui';
import { ActionButton, CheckboxField, ErrorNote, Panel, downloadTextFile } from '../../components/ui';
import { formatBytes } from '../../utils/file';
import { formatPdfError } from '../../utils/pdf';
import { extractPdfPagesText, openPdf } from '../../utils/pdf-render';
import { comparePdfTexts, type PageDiff } from '../../utils/pdf-tools';

type Result = ReturnType<typeof comparePdfTexts>;

async function readTexts(file: File): Promise<string[]> {
  const doc = await openPdf(new Uint8Array(await file.arrayBuffer()));
  try {
    return await extractPdfPagesText(doc);
  } finally {
    await doc.destroy();
  }
}

function diffToText(r: Result, a: string, b: string): string {
  const lines = [`Comparação: ${a} → ${b}`, `Páginas alteradas: ${r.changedPages} · palavras adicionadas: ${r.addedWords} · removidas: ${r.removedWords}`, ''];
  for (const p of r.pages.filter((x) => x.changed)) {
    lines.push(`--- Página ${p.page} (+${p.added} / -${p.removed})`);
    lines.push(p.parts.map((x) => (x.added ? `[+${x.value}]` : x.removed ? `[-${x.value}]` : x.value)).join(''));
    lines.push('');
  }
  return lines.join('\n');
}

function PageView({ p }: { p: PageDiff }) {
  return (
    <div className="rounded border border-slate-200 p-3 dark:border-slate-700">
      <p className="mb-2 text-sm font-medium">
        Página {p.page} <span className="text-emerald-700 dark:text-emerald-400">+{p.added}</span> <span className="text-red-700 dark:text-red-400">−{p.removed}</span>
      </p>
      <p className="whitespace-pre-wrap text-sm leading-relaxed">
        {p.parts.map((x, i) =>
          x.added ? (
            <ins key={i} className="bg-emerald-100 text-emerald-900 no-underline dark:bg-emerald-900/50 dark:text-emerald-100">
              {x.value}
            </ins>
          ) : x.removed ? (
            <del key={i} className="bg-red-100 text-red-900 dark:bg-red-900/50 dark:text-red-100">
              {x.value}
            </del>
          ) : (
            <span key={i}>{x.value}</span>
          ),
        )}
      </p>
    </div>
  );
}

export default function PdfCompare() {
  const [a, setA] = useState<File | null>(null);
  const [b, setB] = useState<File | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [onlyChanged, setOnlyChanged] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const pick = (set: (f: File) => void) => (files: File[]) => {
    const f = files.find((x) => /\.pdf$/i.test(x.name) || x.type === 'application/pdf');
    if (!f) return setError('Selecione um arquivo PDF.');
    setError(null);
    setResult(null);
    set(f);
  };

  const run = async () => {
    if (!a || !b) return;
    setBusy(true);
    setError(null);
    try {
      const [ta, tb] = await Promise.all([readTexts(a), readTexts(b)]);
      if (!ta.some(Boolean) && !tb.some(Boolean)) throw new Error('Nenhum dos PDFs tem texto selecionável (são escaneados?). Use o OCR antes.');
      setResult(comparePdfTexts(ta, tb));
    } catch (e) {
      setError(formatPdfError(e, 'Falha ao comparar os PDFs.'));
    } finally {
      setBusy(false);
    }
  };

  const shown = result ? result.pages.filter((p) => !onlyChanged || p.changed) : [];

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <DropZone accept="application/pdf,.pdf" multiple={false} label={a ? `Original: ${a.name}` : 'PDF original (versão antiga)'} hint={a ? formatBytes(a.size) : undefined} onFiles={pick(setA)} />
        <DropZone accept="application/pdf,.pdf" multiple={false} label={b ? `Novo: ${b.name}` : 'PDF novo (versão revisada)'} hint={b ? formatBytes(b.size) : undefined} onFiles={pick(setB)} />
      </div>
      <ErrorNote message={error} />
      <div className="flex flex-wrap items-center gap-3">
        <ActionButton onClick={run} disabled={!a || !b || busy}>
          {busy ? 'Comparando…' : 'Comparar textos'}
        </ActionButton>
        {result && <CheckboxField label="Mostrar só páginas alteradas" checked={onlyChanged} onChange={setOnlyChanged} />}
        {result && a && b && (
          <button type="button" className="text-sm underline" onClick={() => downloadTextFile(diffToText(result, a.name, b.name), 'comparacao-pdf.txt')}>
            Baixar relatório (.txt)
          </button>
        )}
      </div>
      {result && (
        <>
          <StatGrid cols={3}>
            <StatCard label="Páginas alteradas" value={`${result.changedPages} de ${result.pages.length}`} highlight />
            <StatCard label="Palavras adicionadas" value={result.addedWords} />
            <StatCard label="Palavras removidas" value={result.removedWords} />
          </StatGrid>
          <Panel title="Diferenças por página">
            {shown.length === 0 ? <p className="text-sm text-slate-500">Os textos são idênticos.</p> : <div className="space-y-3">{shown.map((p) => <PageView key={p.page} p={p} />)}</div>}
            <p className="mt-3 text-xs text-slate-500">Compara só o texto: mudanças de imagem, cor ou layout não aparecem.</p>
          </Panel>
        </>
      )}
    </div>
  );
}
