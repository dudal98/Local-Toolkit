import { useState } from 'react';
import { ActionButton, CheckboxField, ErrorNote, Panel, TextField } from '../../components/ui';
import { ValueRows } from '../../components/calc-ui';
import { applySymbolicMode, chmodToAssignment, chmodToOctal, chmodToSymbolic, parseChmod, type ChmodState } from '../../utils/unix';

const WHO = ['Dono (u)', 'Grupo (g)', 'Outros (o)'];
const BITS = ['Leitura (r)', 'Escrita (w)', 'Execução (x)'];
const PRESETS = ['644', '755', '600', '700', '664', '775', '777', '400'];

export default function ChmodCalculator() {
  const [state, setState] = useState<ChmodState>(() => parseChmod('755'));
  const [input, setInput] = useState('755');
  const [mode, setMode] = useState('g+w,o-rx');
  const [file, setFile] = useState('script.sh');
  const [error, setError] = useState<string | null>(null);

  const apply = (next: ChmodState) => {
    setState(next);
    setInput(chmodToOctal(next));
    setError(null);
  };
  const onInput = (v: string) => {
    setInput(v);
    try {
      setState(parseChmod(v));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Valor inválido.');
    }
  };
  const toggle = (who: number, bit: number, v: boolean) => {
    const perms = state.perms.map((p, i) => (i === who ? (p.map((b, j) => (j === bit ? v : b)) as ChmodState['perms'][number]) : p)) as ChmodState['perms'];
    apply({ ...state, perms });
  };
  const applyMode = () => {
    try {
      apply(applySymbolicMode(state, mode));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Modo inválido.');
    }
  };

  const octal = chmodToOctal(state);
  const target = file.trim() || 'arquivo';
  const quoted = /[\s'"$`\\]/.test(target) ? `'${target.replace(/'/g, `'\\''`)}'` : target;

  return (
    <div className="space-y-4">
      <Panel title="Permissões">
        <div className="grid gap-3 sm:grid-cols-[200px_1fr]">
          <TextField label="Octal ou simbólico" value={input} onChange={onInput} placeholder="755 ou rwxr-xr-x" />
          <div className="flex flex-wrap items-end gap-2">
            {PRESETS.map((p) => (
              <button key={p} type="button" onClick={() => apply(parseChmod(p))} className={`rounded-lg border px-2.5 py-1 font-mono text-xs ${octal === p ? 'border-ink bg-ink text-white dark:border-lime dark:bg-lime dark:text-ink' : 'border-slate-300 text-slate-700 hover:bg-lime hover:text-ink dark:border-slate-600 dark:text-slate-200'}`}>
                {p}
              </button>
            ))}
          </div>
        </div>
        <ErrorNote message={error} />
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500">
                <th className="py-1 pr-4 font-medium" />
                {BITS.map((b) => (
                  <th key={b} className="py-1 pr-4 font-medium">
                    {b}
                  </th>
                ))}
                <th className="py-1 font-medium">Valor</th>
              </tr>
            </thead>
            <tbody>
              {WHO.map((w, i) => (
                <tr key={w} className="border-t border-slate-200 dark:border-slate-700">
                  <td className="py-2 pr-4 text-xs font-medium text-slate-700 dark:text-slate-300">{w}</td>
                  {BITS.map((b, j) => (
                    <td key={b} className="py-2 pr-4">
                      <input type="checkbox" aria-label={`${w}: ${b}`} checked={state.perms[i][j]} onChange={(e) => toggle(i, j, e.target.checked)} className="h-4 w-4 accent-ink dark:accent-lime" />
                    </td>
                  ))}
                  <td className="py-2 font-mono">{octal.slice(-3)[i]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap gap-4">
          <CheckboxField label="setuid (roda como o dono)" checked={state.setuid} onChange={(v) => apply({ ...state, setuid: v })} />
          <CheckboxField label="setgid (herda o grupo)" checked={state.setgid} onChange={(v) => apply({ ...state, setgid: v })} />
          <CheckboxField label="sticky (só o dono apaga)" checked={state.sticky} onChange={(v) => apply({ ...state, sticky: v })} />
        </div>
      </Panel>

      <Panel title="Resultado">
        <div className="mb-3 max-w-xs">
          <TextField label="Nome do arquivo ou pasta" value={file} onChange={setFile} />
        </div>
        <ValueRows
          rows={[
            ['Octal', octal],
            ['Simbólico (ls -l)', chmodToSymbolic(state)],
            ['Atribuição', chmodToAssignment(state)],
            ['Comando', `chmod ${octal} ${quoted}`],
            ['Comando (recursivo)', `chmod -R ${octal} ${quoted}`],
          ]}
        />
      </Panel>

      <Panel title="Aplicar um modo simbólico">
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-56">
            <TextField label="Modo (u/g/o/a + - = r/w/x/s/t)" value={mode} onChange={setMode} />
          </div>
          <ActionButton variant="secondary" onClick={applyMode}>
            Aplicar
          </ActionButton>
        </div>
        <p className="mt-2 text-xs text-slate-500">Exemplos: u+x (dono pode executar), go-w (tira escrita de grupo e outros), a=r (só leitura para todos).</p>
      </Panel>
    </div>
  );
}
