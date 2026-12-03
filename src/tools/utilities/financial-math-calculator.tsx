import { useMemo, useState } from 'react';
import {
  calculateBreakEven,
  calculateCompoundInterest,
  calculateDescriptiveStats,
  calculateRuleOf72,
  parseNumberSeries,
  percentDelta,
  percentOf,
  whatPercentOf,
} from '../../utils/utilities';
import { CagrPanel, DiscountTaxPanel, InflationPanel, LoanPanel, SavingsGoalPanel, SimpleInterestPanel, WeightedPercentilePanel } from './finance-extra-panels';

type FinTab = 'compound' | 'simple' | 'loan' | 'inflation' | 'savings' | 'cagr' | 'rule72' | 'percentage' | 'discount' | 'stats' | 'weighted' | 'breakeven';

const BRL = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 2 });

export default function FinancialMathCalculator() {
  const [tab, setTab] = useState<FinTab>('compound');

  // Compound
  const [principal, setPrincipal] = useState(5000);
  const [monthlyContrib, setMonthlyContrib] = useState(500);
  const [annualRate, setAnnualRate] = useState(10.5);
  const [years, setYears] = useState(10);
  const [compounding, setCompounding] = useState<'monthly' | 'annual'>('monthly');

  // Rule of 72
  const [r72Rate, setR72Rate] = useState(10);

  // Percentage
  const [pctVal, setPctVal] = useState(15);
  const [pctTotal, setPctTotal] = useState(200);
  const [partVal, setPartVal] = useState(45);
  const [wholeVal, setWholeVal] = useState(180);
  const [deltaFrom, setDeltaFrom] = useState(120);
  const [deltaTo, setDeltaTo] = useState(150);

  // Stats
  const [seriesRaw, setSeriesRaw] = useState('12, 15, 18, 18, 22, 25, 30, 42');

  // Break-even
  const [fixedCosts, setFixedCosts] = useState(8000);
  const [unitPrice, setUnitPrice] = useState(120);
  const [unitVarCost, setUnitVarCost] = useState(55);

  const compoundRes = useMemo(
    () =>
      calculateCompoundInterest({
        principal,
        monthlyContribution: monthlyContrib,
        annualRatePercent: annualRate,
        years,
        compounding,
      }),
    [annualRate, compounding, monthlyContrib, principal, years],
  );

  const r72Res = useMemo(() => calculateRuleOf72(r72Rate), [r72Rate]);
  const pctOfVal = useMemo(() => percentOf(pctVal, pctTotal), [pctTotal, pctVal]);
  const whatPctRes = useMemo(() => whatPercentOf(partVal, wholeVal), [partVal, wholeVal]);
  const deltaRes = useMemo(() => percentDelta(deltaFrom, deltaTo), [deltaFrom, deltaTo]);

  const statsRes = useMemo(() => {
    const nums = parseNumberSeries(seriesRaw);
    return calculateDescriptiveStats(nums);
  }, [seriesRaw]);

  const breakEvenRes = useMemo(
    () => calculateBreakEven(fixedCosts, unitPrice, unitVarCost),
    [fixedCosts, unitPrice, unitVarCost],
  );

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
        <div
          role="tablist"
          aria-label="Tipo de calculadora financeira ou matemática"
          className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
        >
          {[
            { id: 'compound', label: 'Juros Compostos' },
            { id: 'simple', label: 'Juros Simples' },
            { id: 'loan', label: 'Financiamento (Price/SAC)' },
            { id: 'inflation', label: 'Inflação' },
            { id: 'savings', label: 'Meta de Poupança' },
            { id: 'cagr', label: 'CAGR' },
            { id: 'rule72', label: 'Regra dos 72' },
            { id: 'percentage', label: 'Porcentagem & Delta' },
            { id: 'discount', label: 'Desconto & Impostos' },
            { id: 'stats', label: 'Estatística Descritiva' },
            { id: 'weighted', label: 'Média Ponderada & Percentil' },
            { id: 'breakeven', label: 'Ponto de Equilíbrio' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id as FinTab)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === t.id
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'compound' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label htmlFor="ci-p" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Aporte Inicial
                </label>
                <input
                  id="ci-p"
                  type="number"
                  min={0}
                  value={principal}
                  onChange={(e) => setPrincipal(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label htmlFor="ci-m" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Aporte Mensal
                </label>
                <input
                  id="ci-m"
                  type="number"
                  min={0}
                  value={monthlyContrib}
                  onChange={(e) => setMonthlyContrib(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label htmlFor="ci-r" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Taxa Anual (%)
                </label>
                <input
                  id="ci-r"
                  type="number"
                  min={0}
                  step="0.1"
                  value={annualRate}
                  onChange={(e) => setAnnualRate(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label htmlFor="ci-y" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Prazo (anos)
                </label>
                <input
                  id="ci-y"
                  type="number"
                  min={1}
                  max={100}
                  value={years}
                  onChange={(e) => setYears(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div>
                <label htmlFor="ci-c" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Capitalização
                </label>
                <select
                  id="ci-c"
                  value={compounding}
                  onChange={(e) => setCompounding(e.target.value as 'monthly' | 'annual')}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="monthly">Mensal</option>
                  <option value="annual">Anual</option>
                </select>
              </div>
            </div>

            {compoundRes.valid ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                  <p className="text-xs text-slate-600 dark:text-slate-300">Montante Final</p>
                  <p className="mt-0.5 text-xl font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
                    {BRL(compoundRes.finalBalance)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                  <p className="text-xs text-slate-500">Total Investido</p>
                  <p className="mt-0.5 text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {BRL(compoundRes.totalInvested)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                  <p className="text-xs text-slate-500">Total em Juros</p>
                  <p className="mt-0.5 text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {BRL(compoundRes.totalInterest)}
                  </p>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-xs text-rose-600">{compoundRes.error}</p>
            )}
          </div>

          {compoundRes.valid && compoundRes.schedule.length > 0 && (
            <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
              <h2 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
                Evolução Anual
              </h2>
              <div className="max-h-72 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                      <th className="py-2 pr-3">Ano</th>
                      <th className="py-2 pr-3 text-right">Investido</th>
                      <th className="py-2 pr-3 text-right">Juros</th>
                      <th className="py-2 text-right">Saldo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {compoundRes.schedule.map((row) => (
                      <tr key={row.year}>
                        <td className="py-1.5 pr-3 tabular-nums">{row.year}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums">{BRL(row.totalInvested)}</td>
                        <td className="py-1.5 pr-3 text-right tabular-nums text-emerald-600 dark:text-emerald-400">
                          {BRL(row.interestEarned)}
                        </td>
                        <td className="py-1.5 text-right font-semibold tabular-nums">{BRL(row.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'rule72' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
            Regra dos 72 (Tempo para Dobrar o Capital)
          </h2>
          <div className="max-w-xs">
            <label htmlFor="r72-rate" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Taxa de Retorno Anual (%)
            </label>
            <input
              id="r72-rate"
              type="number"
              step="0.1"
              value={r72Rate}
              onChange={(e) => setR72Rate(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          {r72Res.valid ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                <p className="text-xs text-slate-600 dark:text-slate-300">Estimativa Regra dos 72</p>
                <p className="mt-0.5 text-2xl font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
                  {r72Res.yearsRule72} anos
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <p className="text-xs text-slate-500">Cálculo Exato (ln 2 / ln(1+r))</p>
                <p className="mt-0.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
                  {r72Res.exactYears} anos
                </p>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-xs text-rose-600">{r72Res.error}</p>
          )}
        </div>
      )}

      {tab === 'percentage' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
            <h2 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
              Quanto é X% de Y?
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                aria-label="Percentual"
                value={pctVal}
                onChange={(e) => setPctVal(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                type="number"
                aria-label="Valor base"
                value={pctTotal}
                onChange={(e) => setPctTotal(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <p className="mt-3 text-lg font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
              {pctOfVal.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}
            </p>
          </div>

          <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
            <h2 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
              X representa quantos % de Y?
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                aria-label="Parte"
                value={partVal}
                onChange={(e) => setPartVal(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                type="number"
                aria-label="Total"
                value={wholeVal}
                onChange={(e) => setWholeVal(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <p className="mt-3 text-lg font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
              {whatPctRes.valid
                ? `${whatPctRes.value.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}%`
                : whatPctRes.error}
            </p>
          </div>

          <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
            <h2 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
              Variação Percentual (Delta)
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                aria-label="Valor inicial"
                value={deltaFrom}
                onChange={(e) => setDeltaFrom(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                type="number"
                aria-label="Valor final"
                value={deltaTo}
                onChange={(e) => setDeltaTo(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <p className="mt-3 text-lg font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
              {deltaRes.valid
                ? `${deltaRes.percent >= 0 ? '+' : ''}${deltaRes.percent.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}% (${deltaRes.delta >= 0 ? '+' : ''}${deltaRes.delta})`
                : deltaRes.error}
            </p>
          </div>
        </div>
      )}

      {tab === 'stats' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <label htmlFor="stats-input" className="mb-1.5 block text-sm font-semibold text-slate-800 dark:text-slate-100">
            Série Numérica (separada por vírgula, espaço ou linha)
          </label>
          <textarea
            id="stats-input"
            rows={3}
            value={seriesRaw}
            onChange={(e) => setSeriesRaw(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
          />
          {statsRes.valid ? (
            <div className="mt-4 grid gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
              {[
                ['Contagem', String(statsRes.count)],
                ['Soma', statsRes.sum.toLocaleString('pt-BR', { maximumFractionDigits: 4 })],
                ['Média', statsRes.mean.toLocaleString('pt-BR', { maximumFractionDigits: 4 })],
                ['Mediana', statsRes.median.toLocaleString('pt-BR', { maximumFractionDigits: 4 })],
                ['Moda', statsRes.mode.length > 0 ? statsRes.mode.join(', ') : 'Amodal'],
                ['Mínimo', String(statsRes.min)],
                ['Máximo', String(statsRes.max)],
                ['Amplitude', String(statsRes.range)],
                ['Q1 / Q3 / IQR', `${statsRes.q1} / ${statsRes.q3} / ${statsRes.iqr}`],
                ['Desvio Padrão (Amostral)', statsRes.stdDevSample.toFixed(4)],
              ].map(([k, v]) => (
                <div
                  key={k}
                  className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-950"
                >
                  <p className="text-slate-500 dark:text-slate-400">{k}</p>
                  <p className="mt-0.5 font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                    {v}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-xs text-rose-600">{statsRes.error}</p>
          )}
        </div>
      )}

      {tab === 'breakeven' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="be-fixed" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Custos Fixos (R$)
              </label>
              <input
                id="be-fixed"
                type="number"
                value={fixedCosts}
                onChange={(e) => setFixedCosts(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label htmlFor="be-price" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Preço Unitário (R$)
              </label>
              <input
                id="be-price"
                type="number"
                value={unitPrice}
                onChange={(e) => setUnitPrice(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div>
              <label htmlFor="be-var" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Custo Variável Unitário (R$)
              </label>
              <input
                id="be-var"
                type="number"
                value={unitVarCost}
                onChange={(e) => setUnitVarCost(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
          </div>

          {breakEvenRes.valid ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                <p className="text-xs text-slate-600 dark:text-slate-300">Unidades p/ Equilíbrio</p>
                <p className="mt-0.5 text-xl font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
                  {breakEvenRes.breakEvenUnits} un.
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <p className="text-xs text-slate-500">Receita de Equilíbrio</p>
                <p className="mt-0.5 text-xl font-bold tabular-nums">{BRL(breakEvenRes.breakEvenRevenue)}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <p className="text-xs text-slate-500">Margem de Contribuição</p>
                <p className="mt-0.5 text-xl font-bold tabular-nums">
                  {BRL(breakEvenRes.contributionMargin)} ({breakEvenRes.contributionMarginRatioPercent}%)
                </p>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-xs text-rose-600">{breakEvenRes.error}</p>
          )}
        </div>
      )}

      {tab === 'simple' && <SimpleInterestPanel />}
      {tab === 'loan' && <LoanPanel />}
      {tab === 'inflation' && <InflationPanel />}
      {tab === 'savings' && <SavingsGoalPanel />}
      {tab === 'cagr' && <CagrPanel />}
      {tab === 'discount' && <DiscountTaxPanel />}
      {tab === 'weighted' && <WeightedPercentilePanel />}
    </div>
  );
}
