import { useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { ActionButton, CheckboxField, ChipGroup, ErrorNote, NumberField, Panel, SelectField, TextField } from '../../components/ui';
import { StatCard, StatGrid, num } from '../../components/calc-ui';
import {
  compoundRuleOfThree,
  formatQuadratic,
  parseRatio,
  ratiosEqual,
  ruleOfThree,
  scaleRatio,
  simplifyRatio,
  solveQuadratic,
  splitByRatio,
  type Magnitude,
} from '../../utils/everyday-math';

type View = 'ratio' | 'rule' | 'compound' | 'quadratic';

function attempt<T>(fn: () => T): { value: T | null; error: string | null } {
  try {
    return { value: fn(), error: null };
  } catch (e) {
    return { value: null, error: e instanceof Error ? e.message : 'Valores inválidos.' };
  }
}

const n = (v: number) => num(v, 6);
const join = (r: readonly number[]) => r.map(n).join(' : ');

function RatioView() {
  const [text, setText] = useState('1920:1080');
  const [part, setPart] = useState('0');
  const [value, setValue] = useState(1280);
  const [total, setTotal] = useState(1000);
  const [other, setOther] = useState('4:3');
  const r = attempt(() => {
    const ratio = parseRatio(text);
    return { ratio, simple: simplifyRatio(ratio) };
  });
  const scaled = r.value ? attempt(() => scaleRatio(r.value!.ratio, Number(part), value)) : null;
  const split = r.value ? attempt(() => splitByRatio(total, r.value!.simple)) : null;
  const cmp = r.value ? attempt(() => ratiosEqual(r.value!.ratio, parseRatio(other))) : null;
  const simple = r.value?.simple;
  return (
    <Panel title="Razão">
      <div className="max-w-sm">
        <TextField label="Razão (ex.: 16:9, 1920:1080 ou 2:3:5)" value={text} onChange={setText} />
      </div>
      <ErrorNote message={r.error} />
      {r.value && simple && (
        <>
          <StatGrid cols={3}>
            <StatCard label="Forma simplificada" value={join(simple)} highlight />
            <StatCard label="Como fração" value={simple.length === 2 ? `${simple[0]}/${simple[1]} = ${n(simple[0] / simple[1])}` : '—'} />
            <StatCard label="Em porcentagem do total" value={simple.map((s) => `${num((s / simple.reduce((a, b) => a + b, 0)) * 100, 2)}%`).join(' · ')} />
          </StatGrid>
          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <div>
              <h3 className="mb-2 text-sm font-semibold">Escalar mantendo a proporção</h3>
              <div className="grid grid-cols-2 gap-3">
                <SelectField label="Parte conhecida" value={part} onChange={setPart} options={r.value.ratio.map((v, i) => ({ id: String(i), label: `${i + 1}ª (${n(v)})` }))} />
                <NumberField label="Novo valor" value={value} onChange={setValue} />
              </div>
              {scaled?.value && <p className="mt-2 font-mono text-lg font-bold">{join(scaled.value)}</p>}
              <ErrorNote message={scaled?.error ?? null} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold">Dividir um total nessa proporção</h3>
              <NumberField label="Total" value={total} onChange={setTotal} />
              {split?.value && <p className="mt-2 font-mono text-lg font-bold">{split.value.map(n).join(' + ')}</p>}
              <ErrorNote message={split?.error ?? null} />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold">Comparar com outra razão</h3>
              <TextField label="Outra razão" value={other} onChange={setOther} />
              {cmp?.value !== undefined && cmp?.value !== null && (
                <p className="mt-2 text-sm font-semibold">{cmp.value ? '✓ São proporcionais (mesma razão).' : '✗ Não são proporcionais.'}</p>
              )}
              <ErrorNote message={cmp?.error ?? null} />
            </div>
          </div>
        </>
      )}
    </Panel>
  );
}

function RuleView() {
  const [a, setA] = useState(3);
  const [b, setB] = useState(15);
  const [c, setC] = useState(5);
  const [inverse, setInverse] = useState(false);
  const r = attempt(() => ruleOfThree(a, b, c, inverse));
  return (
    <Panel title="Regra de três simples">
      <div className="grid max-w-xl grid-cols-[1fr_auto_1fr] items-end gap-3">
        <NumberField label="Se A" value={a} onChange={setA} />
        <span className="pb-2 text-slate-500">→</span>
        <NumberField label="corresponde a B" value={b} onChange={setB} />
        <NumberField label="então C" value={c} onChange={setC} />
        <span className="pb-2 text-slate-500">→</span>
        <div>
          <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">corresponde a X</span>
          <div className="rounded-lg border border-ink bg-lime px-3 py-2 font-mono font-bold text-ink">{r.value !== null ? n(r.value) : '—'}</div>
        </div>
      </div>
      <div className="mt-3">
        <ChipGroup
          value={inverse ? 'inv' : 'dir'}
          onChange={(v) => setInverse(v === 'inv')}
          options={[
            { id: 'dir', label: 'Diretamente proporcional (mais → mais)' },
            { id: 'inv', label: 'Inversamente proporcional (mais → menos)' },
          ]}
        />
      </div>
      <ErrorNote message={r.error} />
      {r.value !== null && (
        <p className="mt-3 font-mono text-sm text-slate-700 dark:text-slate-300">
          {inverse ? `X = (A × B) ÷ C = (${n(a)} × ${n(b)}) ÷ ${n(c)} = ${n(r.value)}` : `X = (B × C) ÷ A = (${n(b)} × ${n(c)}) ÷ ${n(a)} = ${n(r.value)}`}
        </p>
      )}
      <p className="mt-2 text-xs text-slate-500">Exemplos: 3 kg custam R$ 15, quanto custam 5 kg? (direta). 4 pessoas fazem em 6 dias, quantos dias levam 8 pessoas? (inversa).</p>
    </Panel>
  );
}

let magId = 0;
type MagRow = Magnitude & { id: number };
const mag = (name: string, from: number, to: number, inverse: boolean): MagRow => ({ id: ++magId, name, from, to, inverse });

function CompoundView() {
  const [target, setTarget] = useState('peças');
  const [known, setKnown] = useState(400);
  const [rows, setRows] = useState<MagRow[]>(() => [mag('máquinas', 5, 8, false), mag('horas', 8, 6, false)]);
  const r = attempt(() => compoundRuleOfThree(known, rows));
  const update = (id: number, patch: Partial<MagRow>) => setRows((rs) => rs.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  return (
    <Panel title="Regra de três composta">
      <div className="grid max-w-xl gap-3 sm:grid-cols-2">
        <TextField label="Grandeza procurada" value={target} onChange={setTarget} />
        <NumberField label="Valor na situação conhecida" value={known} onChange={setKnown} />
      </div>
      <h3 className="mb-2 mt-5 text-sm font-semibold">Outras grandezas</h3>
      <div className="space-y-2">
        {rows.map((m) => (
          <div key={m.id} className="grid items-end gap-2 sm:grid-cols-[1fr_8rem_8rem_14rem_auto]">
            <TextField label="Nome" value={m.name} onChange={(v) => update(m.id, { name: v })} />
            <NumberField label="Antes" value={m.from} onChange={(v) => update(m.id, { from: v })} />
            <NumberField label="Depois" value={m.to} onChange={(v) => update(m.id, { to: v })} />
            <SelectField label={`Em relação a ${target || 'X'}`} value={m.inverse ? 'inv' : 'dir'} onChange={(v) => update(m.id, { inverse: v === 'inv' })} options={[{ id: 'dir', label: 'Direta' }, { id: 'inv', label: 'Inversa' }]} />
            <button type="button" aria-label={`Remover ${m.name}`} onClick={() => setRows((rs) => rs.filter((x) => x.id !== m.id))} className="mb-1 rounded p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      <div className="mt-3">
        <ActionButton variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setRows((rs) => [...rs, mag(`grandeza ${rs.length + 1}`, 1, 1, false)])}>
          Adicionar grandeza
        </ActionButton>
      </div>
      <ErrorNote message={r.error} />
      {r.value && (
        <>
          <StatGrid cols={2}>
            <StatCard label={`Resultado (${target || 'X'})`} value={n(r.value.result)} highlight />
            <StatCard label="Cálculo" value={<span className="text-sm">{n(known)} × {r.value.factors.map((f) => n(f.factor)).join(' × ')}</span>} />
          </StatGrid>
          <p className="mt-2 text-xs text-slate-500">
            Direta: quando ela aumenta, {target || 'X'} aumenta (multiplica por depois ÷ antes). Inversa: quando ela aumenta, {target || 'X'} diminui (multiplica por antes ÷ depois).
          </p>
        </>
      )}
    </Panel>
  );
}

function QuadraticView() {
  const [a, setA] = useState(1);
  const [b, setB] = useState(-5);
  const [c, setC] = useState(6);
  const [steps, setSteps] = useState(true);
  const r = attempt(() => solveQuadratic(a, b, c));
  const q = r.value;
  const plot = useMemo(() => {
    if (!q || !q.vertex) return null;
    const span = Math.max(4, ...q.roots.map((x) => Math.abs(x - q.vertex!.x) * 1.6));
    const xs = Array.from({ length: 81 }, (_, i) => q.vertex!.x - span + (i * 2 * span) / 80);
    const ys = xs.map((x) => a * x * x + b * x + c);
    const yMin = Math.min(0, ...ys);
    const yMax = Math.max(0, ...ys);
    const W = 320;
    const H = 200;
    const sx = (x: number) => ((x - xs[0]) / (xs[80] - xs[0])) * W;
    const sy = (y: number) => H - ((y - yMin) / (yMax - yMin || 1)) * H;
    return { d: xs.map((x, i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(ys[i]).toFixed(1)}`).join(''), axisY: sy(0), axisX: xs[0] <= 0 && xs[80] >= 0 ? sx(0) : null, roots: q.roots.map((x) => sx(x)), W, H };
  }, [q, a, b, c]);
  return (
    <Panel title="Equação do 2º grau">
      <div className="grid max-w-md grid-cols-3 gap-3">
        <NumberField label="a" value={a} onChange={setA} step={0.1} />
        <NumberField label="b" value={b} onChange={setB} step={0.1} />
        <NumberField label="c" value={c} onChange={setC} step={0.1} />
      </div>
      <p className="mt-3 font-mono text-lg">{formatQuadratic(a, b, c, n)}</p>
      <ErrorNote message={r.error} />
      {q && (
        <div className="mt-2 grid gap-6 lg:grid-cols-[1fr_auto]">
          <div>
            <StatGrid cols={3}>
              <StatCard
                label="Raízes"
                highlight
                value={
                  q.kind === 'two'
                    ? `x₁ = ${n(q.roots[0])} · x₂ = ${n(q.roots[1])}`
                    : q.kind === 'one' || q.kind === 'linear'
                      ? `x = ${n(q.roots[0])}`
                      : q.kind === 'complex'
                        ? `${n(q.complex!.re)} ± ${n(q.complex!.im)}i`
                        : q.kind === 'all'
                          ? 'Qualquer x'
                          : 'Sem solução'
                }
                hint={q.kind === 'complex' ? 'Sem raízes reais (Δ < 0)' : q.kind === 'linear' ? 'a = 0: equação do 1º grau' : undefined}
              />
              {q.vertex && <StatCard label="Δ (delta)" value={n(q.delta)} />}
              {q.vertex && <StatCard label="Vértice" value={`(${n(q.vertex.x)}, ${n(q.vertex.y)})`} hint={q.opensUp ? 'Ponto mínimo (concavidade para cima)' : 'Ponto máximo (concavidade para baixo)'} />}
            </StatGrid>
            {q.vertex && (
              <>
                <p className="mt-3 text-sm text-slate-700 dark:text-slate-300">
                  Soma das raízes: −b/a = {n(q.sum!)} · Produto: c/a = {n(q.product!)}
                  {q.kind === 'two' && ` · Forma fatorada: ${a === 1 ? '' : a === -1 ? '−' : n(a)}(x ${q.roots[0] < 0 ? '+' : '−'} ${n(Math.abs(q.roots[0]))})(x ${q.roots[1] < 0 ? '+' : '−'} ${n(Math.abs(q.roots[1]))})`}
                </p>
                <div className="mt-3">
                  <CheckboxField label="Mostrar passo a passo (Bhaskara)" checked={steps} onChange={setSteps} />
                </div>
                {steps && (
                  <ol className="mt-2 list-decimal space-y-1 pl-5 font-mono text-sm text-slate-700 dark:text-slate-300">
                    <li>
                      Δ = b² − 4ac = ({n(b)})² − 4·({n(a)})·({n(c)}) = {n(q.delta)}
                    </li>
                    {q.kind === 'complex' ? (
                      <li>Δ &lt; 0: não há raízes reais. x = (−b ± i√|Δ|) / 2a</li>
                    ) : (
                      <li>
                        x = (−b ± √Δ) / 2a = ({n(-b)} ± {n(Math.sqrt(q.delta))}) / {n(2 * a)}
                      </li>
                    )}
                    <li>
                      Vértice: xᵥ = −b/2a = {n(q.vertex.x)}, yᵥ = −Δ/4a = {n(q.vertex.y)}
                    </li>
                  </ol>
                )}
              </>
            )}
          </div>
          {plot && (
            <svg viewBox={`-4 -4 ${plot.W + 8} ${plot.H + 8}`} className="h-52 w-80 rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950" role="img" aria-label="Gráfico da parábola">
              <line x1={0} x2={plot.W} y1={plot.axisY} y2={plot.axisY} stroke="currentColor" className="text-slate-300 dark:text-slate-600" />
              {plot.axisX !== null && <line y1={0} y2={plot.H} x1={plot.axisX} x2={plot.axisX} stroke="currentColor" className="text-slate-300 dark:text-slate-600" />}
              <path d={plot.d} fill="none" stroke="#6366f1" strokeWidth={2} />
              {plot.roots.map((x, i) => (
                <circle key={i} cx={x} cy={plot.axisY} r={4} fill="#f59e0b" />
              ))}
            </svg>
          )}
        </div>
      )}
    </Panel>
  );
}

export default function ProportionTools() {
  const [view, setView] = useState<View>('rule');
  return (
    <div className="space-y-4">
      <ChipGroup
        value={view}
        onChange={setView}
        options={[
          { id: 'rule', label: 'Regra de três' },
          { id: 'compound', label: 'Regra de três composta' },
          { id: 'ratio', label: 'Razões' },
          { id: 'quadratic', label: 'Equação do 2º grau' },
        ]}
      />
      {view === 'ratio' && <RatioView />}
      {view === 'rule' && <RuleView />}
      {view === 'compound' && <CompoundView />}
      {view === 'quadratic' && <QuadraticView />}
    </div>
  );
}
