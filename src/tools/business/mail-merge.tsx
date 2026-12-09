import { useMemo, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { CopyButton, DownloadButton, Panel, SelectField, TextField, downloadTextFile } from '../../components/ui';
import { parseCsvTable, renderTemplate, serializeCsvTable } from '../../utils/csv-ops';
import { pick } from '../../i18n';

const SAMPLE_CSV = `nome,email,empresa,valor
Ana Silva,ana@exemplo.com,Loja Sul,R$ 250,00
Bruno Costa,bruno@exemplo.com,Studio B,R$ 480,00`;

const SAMPLE_CSV_EN = `name,email,company,amount
Ana Silva,ana@example.com,South Shop,$250.00
Bruno Costa,bruno@example.com,Studio B,$480.00`;

export default function MailMerge() {
  const [csvText, setCsvText] = useState(() => pick(SAMPLE_CSV, SAMPLE_CSV_EN));
  const [emailCol, setEmailCol] = useState('email');
  const [subjectTpl, setSubjectTpl] = useState(() => pick('Proposta para {{empresa}}', 'Proposal for {{company}}'));
  const [bodyTpl, setBodyTpl] = useState(() => pick('Olá {{nome}},\n\nSegue o resumo do pedido para {{empresa}} no valor de {{valor}}.\n\nAbraços!', 'Hi {{name}},\n\nHere is the order summary for {{company}}, totaling {{amount}}.\n\nBest regards!'));

  const table = useMemo(() => parseCsvTable(csvText), [csvText]);
  const activeEmailCol = table.headers.includes(emailCol) ? emailCol : (table.headers.find((h) => /mail/i.test(h)) ?? table.headers[0] ?? '');

  const messages = useMemo(() => {
    const eIdx = table.headers.indexOf(activeEmailCol);
    return table.rows.map((r, i) => {
      const to = eIdx >= 0 ? (r[eIdx] ?? '').trim() : '';
      const subject = renderTemplate(subjectTpl, table.headers, r);
      const body = renderTemplate(bodyTpl, table.headers, r);
      const mailto = to ? `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` : '';
      return { index: i + 1, to, subject, body, mailto };
    });
  }, [table, activeEmailCol, subjectTpl, bodyTpl]);

  const exportCsv = () =>
    serializeCsvTable({
      headers: ['destinatario', 'assunto', 'mensagem'],
      rows: messages.map((m) => [m.to, m.subject, m.body]),
    });

  return (
    <div className="space-y-4">
      <DropZone accept=".csv,.txt" multiple={false} label="Arraste um CSV com os contatos ou edite abaixo" onFiles={async (f) => f[0] && setCsvText(await f[0].text())} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Dados (CSV)">
          <div className="space-y-3">
            <TextField label="Contatos e variáveis" value={csvText} onChange={setCsvText} multiline rows={7} />
            {table.headers.length > 0 && (
              <SelectField
                label="Coluna do e-mail (para gerar link mailto:)"
                value={activeEmailCol}
                onChange={setEmailCol}
                options={table.headers.map((h) => ({ id: h, label: h }))}
              />
            )}
          </div>
        </Panel>

        <Panel title="Modelo da mensagem">
          <div className="space-y-3">
            <TextField label="Assunto (use {{coluna}})" value={subjectTpl} onChange={setSubjectTpl} />
            <TextField label="Corpo da mensagem" value={bodyTpl} onChange={setBodyTpl} multiline rows={6} />
            <p className="text-xs text-slate-500">
              Variáveis disponíveis: {table.headers.map((h) => `{{${h}}}`).join(', ') || 'nenhuma'}
            </p>
          </div>
        </Panel>
      </div>

      {messages.length > 0 && (
        <Panel title={`Mensagens geradas (${messages.length})`}>
          <div className="mb-4 flex flex-wrap gap-2">
            <DownloadButton onClick={() => downloadTextFile(exportCsv(), 'mala-direta.csv', 'text/csv')}>Baixar CSV</DownloadButton>
            <DownloadButton onClick={() => downloadTextFile(JSON.stringify(messages, null, 2), 'mala-direta.json', 'application/json')}>Baixar JSON</DownloadButton>
          </div>

          <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
            {messages.slice(0, 100).map((m) => (
              <div key={m.index} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm dark:border-slate-800 dark:bg-slate-950">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">
                    #{m.index} · {m.to || '(sem e-mail)'} — {m.subject}
                  </span>
                  <div className="flex gap-2">
                    <CopyButton text={m.body} label="Copiar texto" />
                    {m.mailto && (
                      <a
                        href={m.mailto}
                        className="inline-flex items-center rounded-lg border border-ink bg-lime px-2.5 py-1 text-xs font-medium text-ink hover:opacity-90"
                      >
                        Abrir no e-mail
                      </a>
                    )}
                  </div>
                </div>
                <pre className="mt-2 whitespace-pre-wrap font-sans text-xs text-slate-600 dark:text-slate-300">{m.body}</pre>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
}
