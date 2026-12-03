import { useMemo, useState } from 'react';
import { ChipGroup, CopyButton, ErrorNote, Panel, TextField } from '../../components/ui';
import { ValueRows } from '../../components/calc-ui';
import { bumpSemver, compareSemver, formatSemver, maxSatisfying, parseRange, parseSemver, satisfies, sortVersions, type BumpKind } from '../../utils/semver';

type View = 'inspect' | 'compare' | 'range';

const BUMPS: ReadonlyArray<{ kind: BumpKind; label: string }> = [
  { kind: 'patch', label: 'patch (correção)' },
  { kind: 'minor', label: 'minor (recurso compatível)' },
  { kind: 'major', label: 'major (quebra compatibilidade)' },
  { kind: 'prepatch', label: 'prepatch' },
  { kind: 'preminor', label: 'preminor' },
  { kind: 'premajor', label: 'premajor' },
  { kind: 'prerelease', label: 'prerelease' },
];

function InspectView() {
  const [input, setInput] = useState('1.4.2-beta.3+build.77');
  const [preid, setPreid] = useState('beta');
  const v = parseSemver(input);
  return (
    <>
      <Panel title="Versão">
        <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
          <TextField label="Versão semântica (MAJOR.MINOR.PATCH[-pré][+build])" value={input} onChange={setInput} />
          <TextField label="Identificador de pré-versão" value={preid} onChange={setPreid} placeholder="alpha, beta, rc" />
        </div>
      </Panel>
      {!v ? (
        <ErrorNote message={input.trim() ? 'Não é uma versão semântica válida (ex.: 1.2.3, 2.0.0-rc.1). Zeros à esquerda não são permitidos.' : null} />
      ) : (
        <>
          <Panel title="Partes">
            <ValueRows
              rows={[
                ['Major', String(v.major)],
                ['Minor', String(v.minor)],
                ['Patch', String(v.patch)],
                ['Pré-versão', v.prerelease.join('.')],
                ['Build (ignorado ao comparar)', v.build.join('.')],
                ['Estável?', v.prerelease.length ? 'Não (pré-versão)' : v.major === 0 ? 'Não (0.x: tudo pode mudar)' : 'Sim'],
              ]}
            />
          </Panel>
          <Panel title="Próxima versão">
            <div className="grid gap-2 sm:grid-cols-2">
              {BUMPS.map((b) => {
                const next = formatSemver(bumpSemver(v, b.kind, preid.trim()));
                return (
                  <div key={b.kind} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800">
                    <span className="w-48 shrink-0 text-xs text-slate-500">{b.label}</span>
                    <code className="flex-1 font-mono text-sm">{next}</code>
                    <CopyButton text={next} />
                  </div>
                );
              })}
            </div>
          </Panel>
        </>
      )}
    </>
  );
}

function CompareView() {
  const [a, setA] = useState('1.10.0');
  const [b, setB] = useState('1.9.12');
  const [list, setList] = useState('2.0.0\n1.10.0\n1.2.0-rc.1\n1.2.0\n1.2.0-beta.11\n1.2.0-beta.2\n0.9.0');
  const va = parseSemver(a);
  const vb = parseSemver(b);
  const sorted = useMemo(() => sortVersions(list.split('\n')), [list]);
  const cmp = va && vb ? compareSemver(va, vb) : null;
  return (
    <>
      <Panel title="Comparar duas versões">
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Versão A" value={a} onChange={setA} />
          <TextField label="Versão B" value={b} onChange={setB} />
        </div>
        <p className="mt-3 text-sm font-medium text-slate-900 dark:text-slate-100">
          {cmp === null ? 'Informe duas versões válidas.' : cmp === 0 ? `${a.trim()} = ${b.trim()} (mesma precedência)` : cmp > 0 ? `${a.trim()} é mais nova que ${b.trim()}` : `${a.trim()} é mais antiga que ${b.trim()}`}
        </p>
      </Panel>
      <Panel title="Ordenar lista">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Versões (uma por linha)" value={list} onChange={setList} multiline rows={8} />
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Da mais antiga para a mais nova</span>
              <CopyButton text={sorted.sorted.join('\n')} />
            </div>
            <pre className="min-h-[9rem] rounded-lg bg-slate-100 p-3 font-mono text-xs dark:bg-slate-800">{sorted.sorted.join('\n')}</pre>
            {sorted.invalid.length > 0 && <p className="mt-2 text-xs text-amber-600">Ignoradas (inválidas): {sorted.invalid.join(', ')}</p>}
          </div>
        </div>
      </Panel>
    </>
  );
}

function RangeView() {
  const [range, setRange] = useState('^1.2.3 || ~2.4');
  const [versions, setVersions] = useState('1.2.2\n1.2.3\n1.9.0\n2.0.0\n2.4.7\n2.5.0\n1.5.0-beta.1');
  const parsed = useMemo(() => {
    try {
      return { r: parseRange(range), error: null };
    } catch (e) {
      return { r: null, error: e instanceof Error ? e.message : 'Faixa inválida.' };
    }
  }, [range]);
  const lines = versions
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  const best = parsed.r ? maxSatisfying(lines, range) : null;
  return (
    <Panel title="Testar faixa (estilo npm)">
      <TextField label="Faixa: ^, ~, >=, <, 1.x, 1.2.3 - 2.0.0, ||" value={range} onChange={setRange} />
      <ErrorNote message={parsed.error} />
      {parsed.r && (
        <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
          Equivale a: <code className="font-mono">{parsed.r.normalized}</code>
        </p>
      )}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <TextField label="Versões para testar (uma por linha)" value={versions} onChange={setVersions} multiline rows={8} />
        <ul className="space-y-1 text-sm">
          {parsed.r &&
            lines.map((line, i) => {
              let status: 'ok' | 'no' | 'bad';
              try {
                status = satisfies(line, range) ? 'ok' : 'no';
              } catch {
                status = 'bad';
              }
              return (
                <li key={i} className="flex items-center gap-2">
                  <code className="w-32 font-mono text-xs">{line}</code>
                  <span className={`text-xs ${status === 'ok' ? 'font-semibold text-emerald-600' : status === 'no' ? 'text-slate-500' : 'text-rose-600'}`}>
                    {status === 'ok' ? 'satisfaz' : status === 'no' ? 'fora da faixa' : 'versão inválida'}
                    {line === best && ' · maior compatível'}
                  </span>
                </li>
              );
            })}
        </ul>
      </div>
      <p className="mt-3 text-xs text-slate-500">Pré-versões (1.5.0-beta.1) só entram se a faixa citar uma pré-versão da mesma major.minor.patch, como no npm.</p>
    </Panel>
  );
}

export default function SemverTool() {
  const [view, setView] = useState<View>('inspect');
  return (
    <div className="space-y-4">
      <ChipGroup
        value={view}
        onChange={setView}
        options={[
          { id: 'inspect', label: 'Analisar e incrementar' },
          { id: 'compare', label: 'Comparar e ordenar' },
          { id: 'range', label: 'Testar faixas' },
        ]}
      />
      {view === 'inspect' && <InspectView />}
      {view === 'compare' && <CompareView />}
      {view === 'range' && <RangeView />}
    </div>
  );
}
