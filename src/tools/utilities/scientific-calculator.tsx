import { useState, type KeyboardEvent } from 'react';
import { ChipGroup, CopyButton, ErrorNote, Panel, SelectField, TextField } from '../../components/ui';
import { decimalToFraction, evaluateExpression, formatCalcNumber, formatFraction, formatMixed, fractionOp, parseFraction, type AngleMode, type FractionOp } from '../../utils/math-tools';

type View = 'calc' | 'fraction';

const KEYS: ReadonlyArray<ReadonlyArray<[string, string]>> = [
  [['sin', 'sin('], ['cos', 'cos('], ['tan', 'tan('], ['π', 'pi'], ['e', 'e'], ['(', '('], [')', ')']],
  [['√', 'sqrt('], ['xʸ', '^'], ['x²', '^2'], ['ln', 'ln('], ['log', 'log('], ['n!', '!'], ['%', '%']],
  [['7', '7'], ['8', '8'], ['9', '9'], ['÷', '/'], ['mod', ' mod '], ['ans', 'ans'], [';', ';']],
  [['4', '4'], ['5', '5'], ['6', '6'], ['×', '*'], ['asin', 'asin('], ['acos', 'acos('], ['atan', 'atan(']],
  [['1', '1'], ['2', '2'], ['3', '3'], ['−', '-'], ['abs', 'abs('], ['∛', 'cbrt('], ['nCr', 'ncr(']],
  [['0', '0'], [',', ','], ['×10ˣ', '*10^'], ['+', '+'], ['⌫', 'BACK'], ['C', 'CLEAR'], ['=', 'EQ']],
];

interface HistoryItem {
  expr: string;
  result: string;
}

function CalcView() {
  const [expr, setExpr] = useState('');
  const [mode, setMode] = useState<AngleMode>('deg');
  const [ans, setAns] = useState(0);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  let preview = '';
  try {
    if (expr.trim()) preview = formatCalcNumber(evaluateExpression(expr, mode, ans));
  } catch {
    preview = '';
  }

  const equals = () => {
    if (!expr.trim()) return;
    try {
      const v = evaluateExpression(expr, mode, ans);
      const result = formatCalcNumber(v);
      setHistory((h) => [{ expr, result }, ...h].slice(0, 30));
      setAns(v);
      setExpr(result === '∞' || result === 'indefinido' ? '' : result);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Expressão inválida.');
    }
  };
  const press = (v: string) => {
    setError(null);
    if (v === 'EQ') return equals();
    if (v === 'CLEAR') return setExpr('');
    if (v === 'BACK') return setExpr((x) => x.slice(0, -1));
    setExpr((x) => x + v);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      equals();
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
      <Panel>
        <div onKeyDown={onKey}>
          <TextField label="Expressão (Enter calcula)" value={expr} onChange={(v) => { setExpr(v); setError(null); }} placeholder="ex.: 2^10 + sqrt(144) × sin(30)" />
        </div>
        <div className="mt-2 flex min-h-[2.5rem] items-center justify-between gap-2">
          <span className="font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">{preview ? `= ${preview}` : ''}</span>
          {preview && <CopyButton text={preview} />}
        </div>
        <ErrorNote message={error} />
        <div className="mt-2 flex items-center gap-3">
          <ChipGroup value={mode} onChange={setMode} options={[{ id: 'deg', label: 'Graus' }, { id: 'rad', label: 'Radianos' }]} />
        </div>
        <div className="mt-4 grid grid-cols-7 gap-1.5">
          {KEYS.flat().map(([label, value]) => (
            <button
              key={label + value}
              type="button"
              onClick={() => press(value)}
              className={`rounded-lg border px-1 py-2 text-sm font-medium transition-colors ${
                value === 'EQ'
                  ? 'border-ink bg-ink text-white hover:bg-ink-soft dark:border-lime dark:bg-lime dark:text-ink'
                  : /^\d$/.test(value) || value === ','
                    ? 'border-slate-300 bg-white text-slate-900 hover:bg-lime hover:text-ink dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-lime hover:text-ink dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Vírgula ou ponto como decimal; use “;” para separar argumentos: root(27; 3), max(1; 5), ncr(60; 6), logb(8; 2). Aceita multiplicação implícita (2pi, 3(1+2)) e % (200 × 15%).
        </p>
      </Panel>
      <Panel title="Histórico">
        {history.length === 0 ? (
          <p className="text-sm text-slate-500">Os cálculos aparecem aqui. Clique para reutilizar.</p>
        ) : (
          <ul className="space-y-1.5">
            {history.map((h, i) => (
              <li key={i}>
                <button type="button" onClick={() => setExpr(h.expr)} className="w-full rounded-lg px-2 py-1 text-right hover:bg-slate-100 dark:hover:bg-slate-800">
                  <span className="block truncate font-mono text-xs text-slate-500">{h.expr}</span>
                  <span className="block font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">= {h.result}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

const OPS: ReadonlyArray<{ id: FractionOp; label: string }> = [
  { id: '+', label: '+ somar' },
  { id: '-', label: '− subtrair' },
  { id: '×', label: '× multiplicar' },
  { id: '÷', label: '÷ dividir' },
];

function FractionView() {
  const [a, setA] = useState('3/4');
  const [b, setB] = useState('1 2/3');
  const [op, setOp] = useState<FractionOp>('+');
  const [dec, setDec] = useState('0,625');
  let result: { text: string; mixed: string; decimal: string } | null = null;
  let error: string | null = null;
  try {
    const r = fractionOp(parseFraction(a), parseFraction(b), op);
    result = { text: formatFraction(r), mixed: formatMixed(r), decimal: formatCalcNumber(r.num / r.den) };
  } catch (e) {
    error = e instanceof Error ? e.message : 'Fração inválida.';
  }
  let fromDec: string | null = null;
  try {
    const f = decimalToFraction(Number(dec.replace(',', '.')));
    fromDec = Number.isFinite(Number(dec.replace(',', '.'))) && dec.trim() ? `${formatFraction(f)}${f.den !== 1 && Math.abs(f.num) > f.den ? ` = ${formatMixed(f)}` : ''}` : null;
  } catch {
    fromDec = null;
  }
  return (
    <>
      <Panel title="Operar frações">
        <div className="grid gap-3 sm:grid-cols-[1fr_180px_1fr]">
          <TextField label="Primeira (3/4, 1 1/2 ou 0,75)" value={a} onChange={setA} />
          <SelectField label="Operação" value={op} onChange={setOp} options={OPS} />
          <TextField label="Segunda" value={b} onChange={setB} />
        </div>
        <ErrorNote message={error} />
        {result && (
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              ['Fração simplificada', result.text],
              ['Número misto', result.mixed],
              ['Decimal', result.decimal],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <p className="text-xs text-slate-500">{label}</p>
                <p className="mt-0.5 font-mono text-xl font-bold text-slate-900 dark:text-slate-100">{value}</p>
              </div>
            ))}
          </div>
        )}
      </Panel>
      <Panel title="Decimal → fração">
        <div className="max-w-xs">
          <TextField label="Número decimal" value={dec} onChange={setDec} />
        </div>
        <p className="mt-3 font-mono text-xl font-bold text-slate-900 dark:text-slate-100">{fromDec ?? '—'}</p>
        <p className="mt-1 text-xs text-slate-500">Dízimas são aproximadas pela menor fração equivalente (0,3333… → 1/3).</p>
      </Panel>
    </>
  );
}

export default function ScientificCalculator() {
  const [view, setView] = useState<View>('calc');
  return (
    <div className="space-y-4">
      <ChipGroup value={view} onChange={setView} options={[{ id: 'calc', label: 'Calculadora científica' }, { id: 'fraction', label: 'Frações' }]} />
      {view === 'calc' ? <CalcView /> : <FractionView />}
    </div>
  );
}
