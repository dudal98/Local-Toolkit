import { useMemo, useState } from 'react';
import DOMPurify from 'dompurify';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, ChipGroup, ErrorNote, Panel, TextField } from '../../components/ui';
import { parseEml, type ParsedEml } from '../../utils/eml';
import { downloadBlob, formatBytes } from '../../utils/file';

type Tab = 'body' | 'headers' | 'hops';

export default function EmlViewer() {
  const [raw, setRaw] = useState('');
  const [tab, setTab] = useState<Tab>('body');
  const [showRawText, setShowRawText] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parsed: ParsedEml | null = useMemo(() => {
    if (!raw.trim()) return null;
    try {
      return parseEml(raw);
    } catch {
      return null;
    }
  }, [raw]);

  const cleanHtml = useMemo(() => {
    if (!parsed?.htmlBody) return '';
    return DOMPurify.sanitize(parsed.htmlBody, { FORBID_TAGS: ['script', 'iframe', 'object', 'embed'] });
  }, [parsed]);

  const handleFiles = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    try {
      setRaw(await f.text());
    } catch {
      setError('Não foi possível ler o arquivo .eml.');
    }
  };

  const authBadge = (label: string, val?: string) => {
    const ok = val?.toLowerCase() === 'pass';
    return (
      <span
        className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
          !val
            ? 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
            : ok
              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
              : 'bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-300'
        }`}
      >
        {label}: {val ?? 'ausente'}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <DropZone accept=".eml,.txt,message/rfc822" multiple={false} label="Arraste um arquivo .eml ou cole o código-fonte do e-mail abaixo" hint="Inspeção 100% local — e-mails e anexos não saem do navegador" onFiles={handleFiles} />
      <ErrorNote message={error} />

      <Panel title="Fonte do e-mail (.eml)">
        <TextField label="Cabeçalhos e corpo MIME" value={raw} onChange={setRaw} multiline rows={5} placeholder="From: remetente@exemplo.com&#10;Subject: Teste&#10;..." />
      </Panel>

      {parsed && (
        <>
          <Panel title={parsed.subject}>
            <div className="space-y-3">
              {parsed.replyToMismatch && (
                <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                  <span>
                    <strong>Atenção (possível phishing):</strong> o endereço de resposta (<code>Reply-To: {parsed.replyTo}</code>) é diferente do remetente (<code>From: {parsed.from}</code>).
                  </span>
                </div>
              )}

              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <dt className="text-slate-500">De (From)</dt>
                <dd className="break-all font-medium">{parsed.from || '—'}</dd>
                <dt className="text-slate-500">Para (To)</dt>
                <dd className="break-all">{parsed.to || '—'}</dd>
                {parsed.replyTo && (
                  <>
                    <dt className="text-slate-500">Responder para</dt>
                    <dd className="break-all">{parsed.replyTo}</dd>
                  </>
                )}
                <dt className="text-slate-500">Data</dt>
                <dd>{parsed.date || '—'}</dd>
              </dl>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <ShieldCheck className="h-4 w-4 text-slate-500" />
                {authBadge('SPF', parsed.auth.spf)}
                {authBadge('DKIM', parsed.auth.dkim)}
                {authBadge('DMARC', parsed.auth.dmarc)}
              </div>
            </div>
          </Panel>

          <ChipGroup
            value={tab}
            onChange={setTab}
            options={[
              { id: 'body', label: 'Mensagem e anexos' },
              { id: 'hops', label: `Saltos Received (${parsed.receivedHops.length})` },
              { id: 'headers', label: `Cabeçalhos (${parsed.headers.length})` },
            ]}
          />

          {tab === 'body' && (
            <Panel title="Conteúdo">
              {parsed.htmlBody && parsed.textBody && (
                <div className="mb-3">
                  <ActionButton variant="secondary" onClick={() => setShowRawText((v) => !v)}>
                    {showRawText ? 'Ver HTML sanitizado' : 'Ver texto puro'}
                  </ActionButton>
                </div>
              )}
              {cleanHtml && !showRawText ? (
                <div className="nb-prose overflow-auto rounded-xl border border-slate-200 bg-white p-4 text-slate-900" dangerouslySetInnerHTML={{ __html: cleanHtml }} />
              ) : (
                <pre className="whitespace-pre-wrap break-words rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-800 dark:bg-slate-950">
                  {parsed.textBody || '(corpo vazio)'}
                </pre>
              )}

              {parsed.attachments.length > 0 && (
                <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Anexos ({parsed.attachments.length})</p>
                  <div className="flex flex-wrap gap-2">
                    {parsed.attachments.map((att, i) => (
                      <ActionButton
                        key={i}
                        variant="secondary"
                        onClick={() => downloadBlob(new Blob([att.bytes.slice()], { type: att.contentType }), att.filename)}
                      >
                        {att.filename} ({formatBytes(att.bytes.length)})
                      </ActionButton>
                    ))}
                  </div>
                </div>
              )}
            </Panel>
          )}

          {tab === 'hops' && (
            <Panel title="Caminho dos servidores (Received)">
              <ol className="space-y-2 text-xs font-mono">
                {parsed.receivedHops.length ? (
                  parsed.receivedHops.map((h, i) => (
                    <li key={i} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 break-all dark:border-slate-800 dark:bg-slate-950">
                      <span className="mr-2 font-bold text-slate-400">#{i + 1}</span>
                      {h}
                    </li>
                  ))
                ) : (
                  <li className="text-slate-500">Nenhum cabeçalho Received encontrado.</li>
                )}
              </ol>
            </Panel>
          )}

          {tab === 'headers' && (
            <Panel title="Todos os cabeçalhos">
              <div className="max-h-96 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <tbody>
                    {parsed.headers.map((h, i) => (
                      <tr key={i} className="border-t border-slate-100 dark:border-slate-800">
                        <th className="whitespace-nowrap px-3 py-1.5 align-top font-mono text-slate-500">{h.name}</th>
                        <td className="break-all px-3 py-1.5 font-mono">{h.value}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
