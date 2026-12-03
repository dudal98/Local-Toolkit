import { useState, type ReactNode } from 'react';
import { Dices } from 'lucide-react';
import { ActionButton, CheckboxField, ChipGroup, CopyButton, ErrorNote, NumberField, Panel, TextField } from '../../components/ui';
import { drawNumbers, flipCoins, parseList, pickItems, randomColor, rollDice, shuffle, splitTeams, type DiceRoll } from '../../utils/random-tools';

type View = 'numbers' | 'list' | 'teams' | 'dice' | 'coin' | 'color';

function useRun<T>() {
  const [result, setResult] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => T) => {
    try {
      setResult(fn());
      setError(null);
    } catch (e) {
      setResult(null);
      setError(e instanceof Error ? e.message : 'Não foi possível sortear.');
    }
  };
  return { result, error, run };
}

const Big = ({ children }: { children: ReactNode }) => <div className="mt-4 flex flex-wrap gap-2">{children}</div>;
const Ball = ({ children }: { children: ReactNode }) => (
  <span className="inline-flex min-w-[3rem] items-center justify-center rounded-full bg-ink px-3 py-2 font-mono text-lg font-bold text-lime dark:bg-lime dark:text-ink">{children}</span>
);

function NumbersView() {
  const [min, setMin] = useState(1);
  const [max, setMax] = useState(60);
  const [count, setCount] = useState(6);
  const [unique, setUnique] = useState(true);
  const [sorted, setSorted] = useState(true);
  const { result, error, run } = useRun<number[]>();
  return (
    <Panel title="Sortear números">
      <div className="grid gap-3 sm:grid-cols-3">
        <NumberField label="De" value={min} onChange={setMin} />
        <NumberField label="Até" value={max} onChange={setMax} />
        <NumberField label="Quantos" value={count} min={1} onChange={setCount} />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <CheckboxField label="Sem repetir" checked={unique} onChange={setUnique} />
        <CheckboxField label="Em ordem crescente" checked={sorted} onChange={setSorted} />
        <ActionButton icon={<Dices className="h-4 w-4" />} onClick={() => run(() => { const n = drawNumbers(min, max, count, unique); return sorted ? [...n].sort((a, b) => a - b) : n; })}>
          Sortear
        </ActionButton>
      </div>
      <ErrorNote message={error} />
      {result && (
        <>
          <Big>{result.slice(0, 200).map((n, i) => <Ball key={i}>{n}</Ball>)}</Big>
          {result.length > 200 && <p className="mt-2 text-xs text-slate-500">Mostrando 200 de {result.length}; copie para ver todos.</p>}
          <div className="mt-3">
            <CopyButton text={result.join(', ')} label="Copiar resultado" />
          </div>
        </>
      )}
    </Panel>
  );
}

function ListView() {
  const [text, setText] = useState('Ana\nBruno\nCarla\nDiego\nEduarda\nFelipe');
  const [count, setCount] = useState(1);
  const [mode, setMode] = useState<'pick' | 'shuffle'>('pick');
  const { result, error, run } = useRun<string[]>();
  const items = parseList(text);
  return (
    <Panel title="Sortear da lista">
      <TextField label={`Itens (um por linha ou separados por vírgula) · ${items.length} item(ns)`} value={text} onChange={setText} multiline rows={6} />
      <div className="mt-3 flex flex-wrap items-end gap-4">
        <ChipGroup value={mode} onChange={setMode} options={[{ id: 'pick', label: 'Sortear vencedor(es)' }, { id: 'shuffle', label: 'Embaralhar a ordem' }]} />
        {mode === 'pick' && (
          <div className="w-32">
            <NumberField label="Quantos" value={count} min={1} onChange={setCount} />
          </div>
        )}
        <ActionButton icon={<Dices className="h-4 w-4" />} onClick={() => run(() => (mode === 'pick' ? pickItems(items, count) : shuffle(items)))}>
          Sortear
        </ActionButton>
      </div>
      <ErrorNote message={error} />
      {result && (
        <>
          <ol className="mt-4 list-decimal space-y-1 pl-6 text-lg font-semibold text-slate-900 dark:text-slate-100">
            {result.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ol>
          <div className="mt-3">
            <CopyButton text={result.map((r, i) => `${i + 1}. ${r}`).join('\n')} label="Copiar resultado" />
          </div>
        </>
      )}
    </Panel>
  );
}

function TeamsView() {
  const [text, setText] = useState('Ana\nBruno\nCarla\nDiego\nEduarda\nFelipe\nGabi\nHugo\nIsa\nJoão');
  const [teams, setTeams] = useState(2);
  const { result, error, run } = useRun<string[][]>();
  const items = parseList(text);
  return (
    <Panel title="Dividir em times ou grupos">
      <TextField label={`Pessoas · ${items.length}`} value={text} onChange={setText} multiline rows={6} />
      <div className="mt-3 flex flex-wrap items-end gap-4">
        <div className="w-40">
          <NumberField label="Número de grupos" value={teams} min={2} onChange={setTeams} />
        </div>
        <ActionButton icon={<Dices className="h-4 w-4" />} onClick={() => run(() => splitTeams(items, teams))}>
          Montar grupos
        </ActionButton>
      </div>
      <ErrorNote message={error} />
      {result && (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {result.map((g, i) => (
              <div key={i} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                <p className="mb-1 text-xs font-semibold text-slate-500">
                  Grupo {i + 1} ({g.length})
                </p>
                <ul className="space-y-0.5 text-sm">
                  {g.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <div className="mt-3">
            <CopyButton text={result.map((g, i) => `Grupo ${i + 1}: ${g.join(', ')}`).join('\n')} label="Copiar grupos" />
          </div>
        </>
      )}
    </Panel>
  );
}

function DiceView() {
  const [notation, setNotation] = useState('2d6');
  const { result, error, run } = useRun<DiceRoll>();
  return (
    <Panel title="Rolar dados">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-40">
          <TextField label="Notação (NdM+K)" value={notation} onChange={setNotation} />
        </div>
        {['d6', '2d6', 'd20', '3d6', '4d6', 'd100'].map((d) => (
          <button key={d} type="button" onClick={() => { setNotation(d); run(() => rollDice(d)); }} className="rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs hover:bg-lime hover:text-ink dark:border-slate-600">
            {d}
          </button>
        ))}
        <ActionButton icon={<Dices className="h-4 w-4" />} onClick={() => run(() => rollDice(notation))}>
          Rolar
        </ActionButton>
      </div>
      <ErrorNote message={error} />
      {result && (
        <div className="mt-4">
          <Big>{result.rolls.map((r, i) => <Ball key={i}>{r}</Ball>)}</Big>
          <p className="mt-3 text-sm text-slate-700 dark:text-slate-300">
            {result.notation}: {result.rolls.join(' + ')}
            {result.modifier ? ` ${result.modifier > 0 ? '+' : '−'} ${Math.abs(result.modifier)}` : ''} = <strong className="text-xl">{result.total}</strong>
          </p>
        </div>
      )}
    </Panel>
  );
}

function CoinView() {
  const [count, setCount] = useState(1);
  const { result, run } = useRun<Array<'Cara' | 'Coroa'>>();
  const heads = result?.filter((r) => r === 'Cara').length ?? 0;
  return (
    <Panel title="Cara ou coroa">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-40">
          <NumberField label="Moedas" value={count} min={1} max={1000} onChange={setCount} />
        </div>
        <ActionButton onClick={() => run(() => flipCoins(count))}>Jogar</ActionButton>
      </div>
      {result && (
        <>
          {result.length === 1 ? (
            <p className="mt-4 text-4xl font-bold text-slate-900 dark:text-slate-100">{result[0]}</p>
          ) : (
            <p className="mt-4 text-sm text-slate-700 dark:text-slate-300">
              {heads} cara(s) e {result.length - heads} coroa(s) ({Math.round((heads / result.length) * 100)}% cara)
            </p>
          )}
        </>
      )}
    </Panel>
  );
}

function ColorView() {
  const { result, run } = useRun<string[]>();
  return (
    <Panel title="Cor aleatória">
      <ActionButton onClick={() => run(() => Array.from({ length: 6 }, randomColor))}>Gerar 6 cores</ActionButton>
      {result && (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {result.map((c) => (
            <div key={c} className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
              <div className="h-20" style={{ background: c }} />
              <div className="flex items-center justify-between px-2 py-1.5">
                <code className="font-mono text-sm">{c}</code>
                <CopyButton text={c} label="" />
              </div>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

export default function RandomPicker() {
  const [view, setView] = useState<View>('numbers');
  return (
    <div className="space-y-4">
      <ChipGroup
        value={view}
        onChange={setView}
        options={[
          { id: 'numbers', label: 'Números' },
          { id: 'list', label: 'Nomes / itens' },
          { id: 'teams', label: 'Times' },
          { id: 'dice', label: 'Dados' },
          { id: 'coin', label: 'Cara ou coroa' },
          { id: 'color', label: 'Cores' },
        ]}
      />
      {view === 'numbers' && <NumbersView />}
      {view === 'list' && <ListView />}
      {view === 'teams' && <TeamsView />}
      {view === 'dice' && <DiceView />}
      {view === 'coin' && <CoinView />}
      {view === 'color' && <ColorView />}
      <p className="text-xs text-slate-500">Os sorteios usam o gerador criptográfico do navegador (crypto.getRandomValues), sem viés.</p>
    </div>
  );
}
