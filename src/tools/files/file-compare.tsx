import { useMemo, useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { ErrorNote, Panel } from '../../components/ui';
import { DropZone } from '../../components/DropZone';
import { ValueRows } from '../../components/calc-ui';
import { formatBytes } from '../../utils/file';
import { compareBytes, hexWindow, toHex, type ByteCompareResult } from '../../utils/file-tools';
import { locale } from '../../i18n';

const MAX_BYTES = 512 * 1024 * 1024;

interface Loaded {
  file: File;
  bytes: Uint8Array;
  sha256: string;
}

const hex2 = (b: number | null) => (b === null ? '  ' : b.toString(16).padStart(2, '0'));
const ascii = (b: number | null) => (b === null ? ' ' : b >= 32 && b < 127 ? String.fromCharCode(b) : '.');

function Slot({ label, value, onFile }: { label: string; value: Loaded | null; onFile: (f: File) => void }) {
  return (
    <div>
      <DropZone multiple={false} label={value ? value.file.name : label} hint={value ? `${formatBytes(value.file.size)} · clique para trocar` : 'Qualquer tipo de arquivo'} onFiles={(f) => f[0] && onFile(f[0])} />
    </div>
  );
}

export default function FileCompare() {
  const [a, setA] = useState<Loaded | null>(null);
  const [b, setB] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offset, setOffset] = useState<number | null>(null);

  const load = async (file: File, set: (l: Loaded) => void) => {
    setError(null);
    if (file.size > MAX_BYTES) {
      setError('Use arquivos de até 512 MB para comparar byte a byte.');
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const sha256 = toHex(await crypto.subtle.digest('SHA-256', bytes));
    set({ file, bytes, sha256 });
    setOffset(null);
  };

  const result: ByteCompareResult | null = useMemo(() => (a && b ? compareBytes(a.bytes, b.bytes) : null), [a, b]);
  const shown = offset ?? result?.firstDiff ?? 0;
  const rows = a && b && result && !result.identical ? hexWindow(a.bytes, b.bytes, shown, 10) : [];
  const common = a && b ? Math.min(a.bytes.length, b.bytes.length) : 0;
  const similarity = result && common ? ((common - result.differentBytes) / Math.max(result.sizeA, result.sizeB)) * 100 : 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Slot label="Arquivo A" value={a} onFile={(f) => load(f, setA)} />
        <Slot label="Arquivo B" value={b} onFile={(f) => load(f, setB)} />
      </div>
      <ErrorNote message={error} />
      {a && b && result && (
        <>
          <Panel>
            <div className={`flex items-center gap-2 text-lg font-bold ${result.identical ? 'text-emerald-600' : 'text-rose-600'}`}>
              {result.identical ? <CheckCircle2 className="h-6 w-6" /> : <XCircle className="h-6 w-6" />}
              {result.identical ? 'Os arquivos são idênticos, byte a byte.' : 'Os arquivos são diferentes.'}
            </div>
            <div className="mt-4">
              <ValueRows
                rows={[
                  ['Tamanho A', `${formatBytes(result.sizeA)} (${result.sizeA.toLocaleString(locale())} bytes)`],
                  ['Tamanho B', `${formatBytes(result.sizeB)} (${result.sizeB.toLocaleString(locale())} bytes)`],
                  ['SHA-256 A', a.sha256],
                  ['SHA-256 B', b.sha256],
                  ...(!result.identical
                    ? ([
                        ['Primeira diferença', `byte ${result.firstDiff?.toLocaleString(locale())} (0x${(result.firstDiff ?? 0).toString(16)})`],
                        ['Bytes diferentes na parte comum', `${result.differentBytes.toLocaleString(locale())} de ${common.toLocaleString(locale())}`],
                        ['Semelhança aproximada', `${Math.max(0, similarity).toFixed(1).replace('.', ',')}%`],
                      ] as Array<[string, string]>)
                    : []),
                ]}
              />
            </div>
            {!result.identical && result.sizeA !== result.sizeB && result.differentBytes === 0 && (
              <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">O menor arquivo é o começo exato do maior: a diferença está só no final.</p>
            )}
          </Panel>
          {!result.identical && (
            <Panel title="Onde diferem">
              {result.ranges.length > 0 && (
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {result.ranges.slice(0, 60).map((r) => (
                    <button
                      key={r.start}
                      type="button"
                      onClick={() => setOffset(r.start)}
                      className={`rounded border px-2 py-0.5 font-mono text-[11px] ${shown >= r.start && shown <= r.end ? 'nb-btn nb-on bg-lime text-ink' : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'}`}
                    >
                      0x{r.start.toString(16)}
                      {r.end > r.start ? `–0x${r.end.toString(16)}` : ''}
                    </button>
                  ))}
                  {(result.ranges.length > 60 || result.rangesTruncated) && <span className="text-xs text-slate-500">e mais trechos…</span>}
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="font-mono text-[11px] leading-5">
                  <thead className="text-slate-500">
                    <tr>
                      <th className="pr-3 text-left">offset</th>
                      <th className="pr-4 text-left">A</th>
                      <th className="text-left">B</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.offset}>
                        <td className="pr-3 text-slate-500">{row.offset.toString(16).padStart(8, '0')}</td>
                        {[row.a, row.b].map((side, s) => (
                          <td key={s} className="whitespace-pre pr-4">
                            {side.map((v, k) => {
                              const other = (s === 0 ? row.b : row.a)[k];
                              return (
                                <span key={k} className={v !== other ? 'rounded bg-rose-200 text-rose-900 dark:bg-rose-900 dark:text-rose-100' : ''}>
                                  {hex2(v)}
                                  {k < 15 ? ' ' : ''}
                                </span>
                              );
                            })}
                            <span className="ml-2 text-slate-500">{side.map(ascii).join('')}</span>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs text-slate-500">Para comparar o texto linha a linha, use a ferramenta Comparar Textos.</p>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
