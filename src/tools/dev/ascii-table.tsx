import { useMemo, useState } from 'react';
import { CheckboxField, CopyButton, Panel, TextField } from '../../components/ui';
import { asciiTable, filterAscii } from '../../utils/ascii';

export default function AsciiTable() {
  const [query, setQuery] = useState('');
  const [latin1, setLatin1] = useState(false);
  const rows = useMemo(() => filterAscii(asciiTable(latin1), query), [latin1, query]);

  return (
    <div className="space-y-4">
      <Panel>
        <div className="flex flex-wrap items-end gap-4">
          <div className="min-w-[16rem] flex-1">
            <TextField label="Buscar por caractere, número, hex (0x41), nome (LF, ESC) ou descrição" value={query} onChange={setQuery} />
          </div>
          <CheckboxField label="Incluir 128–255 (Latin-1)" checked={latin1} onChange={setLatin1} />
        </div>
      </Panel>
      <Panel title={`${rows.length} caractere(s)`}>
        <div className="max-h-[36rem] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white dark:bg-slate-900">
              <tr className="text-left text-xs text-slate-500">
                {['Dec', 'Hex', 'Oct', 'Binário', 'Caractere', 'HTML', 'Descrição'].map((h) => (
                  <th key={h} className="py-1.5 pr-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="font-mono text-xs">
              {rows.map((r) => (
                <tr key={r.dec} className="border-t border-slate-200 dark:border-slate-800">
                  <td className="py-1 pr-3 tabular-nums">{r.dec}</td>
                  <td className="py-1 pr-3">{r.hex}</td>
                  <td className="py-1 pr-3">{r.oct}</td>
                  <td className="py-1 pr-3">{r.bin}</td>
                  <td className="py-1 pr-3">
                    {r.char && r.char.trim() ? (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-5 text-center text-base text-slate-900 dark:text-slate-100">{r.char}</span>
                        <CopyButton text={r.char} label="" />
                      </span>
                    ) : (
                      <span className="rounded bg-slate-100 px-1 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {r.name}
                        {r.caret && ` ${r.caret}`}
                      </span>
                    )}
                  </td>
                  <td className="py-1 pr-3">{r.html}</td>
                  <td className="py-1 font-sans text-slate-600 dark:text-slate-400">{r.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
