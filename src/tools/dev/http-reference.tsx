import { useMemo, useState } from 'react';
import { ChipGroup, CopyButton, Panel, TextField } from '../../components/ui';
import { searchHeaders, searchMime, searchStatus, STATUS_CLASSES } from '../../utils/http-reference';

type View = 'status' | 'headers' | 'mime';

const STATUS_COLOR: Record<number, string> = {
  1: 'bg-slate-200 text-slate-800',
  2: 'bg-emerald-100 text-emerald-800',
  3: 'bg-sky-100 text-sky-800',
  4: 'bg-amber-100 text-amber-800',
  5: 'bg-rose-100 text-rose-800',
};

const KIND_LABEL = { pedido: 'Pedido', resposta: 'Resposta', ambos: 'Ambos' } as const;

export default function HttpReference() {
  const [view, setView] = useState<View>('status');
  const [query, setQuery] = useState('');
  const status = useMemo(() => searchStatus(query), [query]);
  const headers = useMemo(() => searchHeaders(query), [query]);
  const mimes = useMemo(() => searchMime(query), [query]);
  const placeholder = view === 'status' ? '404, 5xx, timeout, redirect…' : view === 'headers' ? 'cache, cors, cookie…' : '.webp, json, vídeo…';

  return (
    <div className="space-y-4">
      <ChipGroup
        value={view}
        onChange={setView}
        options={[
          { id: 'status', label: 'Códigos de status' },
          { id: 'headers', label: 'Cabeçalhos' },
          { id: 'mime', label: 'Tipos MIME' },
        ]}
      />
      <Panel>
        <TextField label="Buscar" value={query} onChange={setQuery} placeholder={placeholder} />
      </Panel>

      {view === 'status' &&
        [1, 2, 3, 4, 5].map((cls) => {
          const items = status.filter((s) => Math.floor(s.code / 100) === cls);
          if (!items.length) return null;
          return (
            <Panel key={cls} title={STATUS_CLASSES[cls]}>
              <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                {items.map((s) => (
                  <li key={s.code} className="flex gap-3 py-2">
                    <span className={`h-fit rounded px-2 py-0.5 font-mono text-sm font-semibold ${STATUS_COLOR[cls]}`}>{s.code}</span>
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{s.name}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">{s.description}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          );
        })}

      {view === 'headers' && (
        <Panel title={`Cabeçalhos (${headers.length})`}>
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {headers.map((h) => (
              <li key={h.name} className="py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">{h.name}</code>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">{KIND_LABEL[h.kind]}</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">{h.description}</p>
                <div className="mt-1 flex items-center gap-2">
                  <code className="min-w-0 flex-1 break-all font-mono text-xs text-slate-500">
                    {h.name}: {h.example}
                  </code>
                  <CopyButton text={`${h.name}: ${h.example}`} />
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {view === 'mime' && (
        <Panel title={`Tipos MIME (${mimes.length})`}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="py-1 pr-4 font-medium">Extensão</th>
                  <th className="py-1 pr-4 font-medium">MIME</th>
                  <th className="py-1 font-medium">Descrição</th>
                </tr>
              </thead>
              <tbody>
                {mimes.map((m) => (
                  <tr key={m.ext} className="border-t border-slate-200 dark:border-slate-800">
                    <td className="py-1.5 pr-4 font-mono text-xs">.{m.ext}</td>
                    <td className="py-1.5 pr-4">
                      <span className="inline-flex items-center gap-2">
                        <code className="break-all font-mono text-xs">{m.mime}</code>
                        <CopyButton text={m.mime} />
                      </span>
                    </td>
                    <td className="py-1.5 text-xs text-slate-600 dark:text-slate-400">{m.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </div>
  );
}
