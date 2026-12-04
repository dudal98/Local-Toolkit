import { useMemo, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { ErrorNote, Panel, SelectField, TextField } from '../../components/ui';
import { formatBytes } from '../../utils/file';
import { parseHar, type HarEntrySummary, type HarReport } from '../../utils/har';
import { locale } from '../../i18n';

export default function HarInspector() {
  const [report, setReport] = useState<HarReport | null>(null);
  const [filename, setFilename] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'errors' | '2xx' | '3xx' | '4xx' | '5xx'>('all');
  const [selected, setSelected] = useState<HarEntrySummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFiles = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    setSelected(null);
    try {
      const parsed = parseHar(await f.text());
      setReport(parsed);
      setFilename(f.name);
    } catch (e) {
      setReport(null);
      setError(e instanceof Error ? e.message : 'Não foi possível ler o arquivo .har.');
    }
  };

  const filtered = useMemo(() => {
    if (!report) return [];
    const q = search.trim().toLowerCase();
    return report.entries.filter((e) => {
      if (statusFilter === 'errors' && e.status < 400 && e.status !== 0) return false;
      if (statusFilter === '2xx' && (e.status < 200 || e.status >= 300)) return false;
      if (statusFilter === '3xx' && (e.status < 300 || e.status >= 400)) return false;
      if (statusFilter === '4xx' && (e.status < 400 || e.status >= 500)) return false;
      if (statusFilter === '5xx' && e.status < 500) return false;
      if (q && !e.url.toLowerCase().includes(q) && !e.method.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [report, search, statusFilter]);

  return (
    <div className="space-y-4">
      <DropZone accept=".har,application/json" multiple={false} label="Arraste um arquivo .har (exportado do DevTools)" hint="Seus cookies, tokens e payloads ficam 100% no seu navegador" onFiles={handleFiles} />
      <ErrorNote message={error} />

      {report && (
        <>
          <Panel title={`Resumo (${filename})`}>
            <div className="grid gap-3 text-sm sm:grid-cols-4">
              <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                <span className="block text-xs text-slate-500">Requisições</span>
                <span className="font-semibold tabular-nums">{report.totalRequests}</span>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                <span className="block text-xs text-slate-500">Tamanho total</span>
                <span className="font-semibold tabular-nums">{formatBytes(report.totalBytes)}</span>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                <span className="block text-xs text-slate-500">Soma dos tempos</span>
                <span className="font-semibold tabular-nums">{report.totalTimeMs.toLocaleString(locale())} ms</span>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
                <span className="block text-xs text-slate-500">Erros (4xx/5xx)</span>
                <span className={`font-semibold tabular-nums ${report.errorCount > 0 ? 'text-red-600' : 'text-emerald-600'}`}>{report.errorCount}</span>
              </div>
            </div>
          </Panel>

          <Panel title={`Requisições (${filtered.length})`}>
            <div className="mb-3 grid gap-3 sm:grid-cols-[1fr_200px]">
              <TextField label="Filtrar por URL ou método" value={search} onChange={setSearch} placeholder="Ex.: /api/ ou POST" />
              <SelectField
                label="Status"
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { id: 'all', label: 'Todos' },
                  { id: 'errors', label: 'Apenas erros (4xx/5xx)' },
                  { id: '2xx', label: '2xx (Sucesso)' },
                  { id: '3xx', label: '3xx (Redirecionamento)' },
                  { id: '4xx', label: '4xx (Erro do cliente)' },
                  { id: '5xx', label: '5xx (Erro do servidor)' },
                ]}
              />
            </div>

            <div className="max-h-80 overflow-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-lime text-ink">
                  <tr>
                    <th className="px-2 py-1.5">#</th>
                    <th className="px-2 py-1.5">Método</th>
                    <th className="px-2 py-1.5">Status</th>
                    <th className="px-2 py-1.5">Caminho</th>
                    <th className="px-2 py-1.5">Tipo</th>
                    <th className="px-2 py-1.5 text-right">Tamanho</th>
                    <th className="px-2 py-1.5 text-right">Tempo</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, 500).map((e) => (
                    <tr
                      key={e.index}
                      onClick={() => setSelected(e)}
                      className={`cursor-pointer border-t border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50 ${
                        selected?.index === e.index ? 'bg-lime/20' : ''
                      }`}
                    >
                      <td className="px-2 py-1.5 tabular-nums text-slate-400">{e.index}</td>
                      <td className="px-2 py-1.5 font-mono font-semibold">{e.method}</td>
                      <td className={`px-2 py-1.5 font-mono ${e.status >= 400 ? 'text-red-600' : e.status >= 300 ? 'text-amber-600' : 'text-emerald-600'}`}>{e.status}</td>
                      <td className="max-w-xs truncate px-2 py-1.5 font-mono" title={e.url}>
                        {e.host}
                        {e.path}
                      </td>
                      <td className="px-2 py-1.5 text-slate-500">{e.mime}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{formatBytes(e.sizeBytes)}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{e.timeMs} ms</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          {selected && (
            <Panel title={`Detalhes #${selected.index}: ${selected.method} ${selected.status}`}>
              <div className="space-y-3 text-xs">
                <p className="break-all font-mono text-slate-700 dark:text-slate-300">{selected.url}</p>
                <div className="grid gap-4 lg:grid-cols-2">
                  <div>
                    <p className="mb-1 font-semibold">Cabeçalhos da requisição ({selected.requestHeaders.length})</p>
                    <pre className="max-h-48 overflow-auto rounded-lg bg-slate-100 p-2 font-mono dark:bg-slate-950">
                      {selected.requestHeaders.map((h) => `${h.name}: ${h.value}`).join('\n') || '—'}
                    </pre>
                  </div>
                  <div>
                    <p className="mb-1 font-semibold">Cabeçalhos da resposta ({selected.headers.length})</p>
                    <pre className="max-h-48 overflow-auto rounded-lg bg-slate-100 p-2 font-mono dark:bg-slate-950">
                      {selected.headers.map((h) => `${h.name}: ${h.value}`).join('\n') || '—'}
                    </pre>
                  </div>
                </div>
                {selected.postText && (
                  <div>
                    <p className="mb-1 font-semibold">Corpo enviado (POST/PUT)</p>
                    <pre className="max-h-40 overflow-auto rounded-lg bg-slate-100 p-2 font-mono dark:bg-slate-950">{selected.postText}</pre>
                  </div>
                )}
              </div>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
