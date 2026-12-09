import { useEffect, useState } from 'react';
import { PdfPagePreview } from '../../components/pdf-shared';
import { CheckboxField, DownloadButton, ErrorNote, NumberField, Panel, SelectField, TextField } from '../../components/ui';
import { downloadBlob } from '../../utils/file';
import { pdfBytesToBlob } from '../../utils/pdf';
import { markdownToPdf, type MarkdownPdfOptions } from '../../utils/pdf-edit';
import { pick } from '../../i18n';

const SAMPLE = `# Relatório Mensal

Este documento foi gerado **100% no navegador**, sem enviar nada para servidores.

## Destaques

- Receita cresceu 12% no mês
- 3 novos clientes
- [x] Migração concluída

> Dica: o texto do PDF continua selecionável e pesquisável.

| Indicador | Valor |
|-----------|-------|
| Vendas    | 120   |
| Tickets   | 34    |

\`\`\`
total = vendas * ticket_medio
\`\`\`
`;

const SAMPLE_EN = `# Monthly Report

This document was generated **100% in the browser**, without sending anything to servers.

## Highlights

- Revenue grew 12% this month
- 3 new customers
- [x] Migration complete

> Tip: the PDF text stays selectable and searchable.

| Metric | Value |
|--------|-------|
| Sales  | 120   |
| Tickets| 34    |

\`\`\`
total = sales * average_ticket
\`\`\`
`;

export default function MarkdownToPdf() {
  const [markdown, setMarkdown] = useState(() => pick(SAMPLE, SAMPLE_EN));
  const [o, setO] = useState<MarkdownPdfOptions>({ pageSize: 'a4', fontSize: 11, marginMm: 20, title: 'Relatório', pageNumbers: true });
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof MarkdownPdfOptions>(k: K, v: MarkdownPdfOptions[K]) => setO((p) => ({ ...p, [k]: v }));

  // Gera o PDF com debounce para a pré-visualização.
  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        setBytes(await markdownToPdf(markdown, o));
        setError(null);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Falha ao gerar o PDF.');
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [markdown, o]);

  const fileName = `${(o.title || 'documento').trim().replace(/[^\p{L}\p{N}-]+/gu, '-').replace(/^-|-$/g, '') || 'documento'}.pdf`;

  return (
    <div className="space-y-4">
      <Panel title="Opções">
        <div className="grid gap-3 sm:grid-cols-5">
          <TextField label="Título do documento" value={o.title ?? ''} onChange={(v) => set('title', v)} />
          <SelectField
            label="Papel"
            value={o.pageSize}
            onChange={(v) => set('pageSize', v)}
            options={[
              { id: 'a4', label: 'A4' },
              { id: 'letter', label: 'Carta' },
            ]}
          />
          <NumberField label="Fonte (pt)" value={o.fontSize} min={7} max={18} onChange={(v) => set('fontSize', Math.max(7, Math.min(18, v || 11)))} />
          <NumberField label="Margem (mm)" value={o.marginMm} min={5} max={50} onChange={(v) => set('marginMm', Math.max(5, Math.min(50, v || 20)))} />
          <div className="flex items-end pb-2">
            <CheckboxField label="Numerar páginas" checked={o.pageNumbers} onChange={(v) => set('pageNumbers', v)} />
          </div>
        </div>
      </Panel>
      <ErrorNote message={error} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Markdown">
          <textarea
            value={markdown}
            onChange={(e) => setMarkdown(e.target.value)}
            spellCheck={false}
            className="h-[60vh] w-full resize-y rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </Panel>
        <Panel title="PDF (página 1)">
          <PdfPagePreview bytes={bytes} />
          <div className="mt-4">
            <DownloadButton onClick={() => bytes && downloadBlob(pdfBytesToBlob(bytes), fileName)} disabled={!bytes}>
              Baixar PDF
            </DownloadButton>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            Usa as fontes padrão do PDF (Helvetica/Courier). Emojis e caracteres fora do Latin-1 aparecem como “?”.
          </p>
        </Panel>
      </div>
    </div>
  );
}
