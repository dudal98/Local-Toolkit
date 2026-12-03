import { useMemo, useState } from 'react';
import {
  calculateCommission,
  calculateMarginMarkupFromCostPrice,
  calculatePriceFromMargin,
  calculatePriceFromMarkup,
  calculateRevenueProjection,
  convertSalary,
  type CommissionTier,
  type SalaryPeriod,
} from '../../utils/business';
import { calculateBreakEven } from '../../utils/utilities';
import MarketingMetricsPanel from './marketing-metrics-panel';
import FreelanceRatePanel from './freelance-rate-panel';

type BizCalcTab = 'margin' | 'breakeven' | 'revenue' | 'commission' | 'salary' | 'freelance' | 'marketing';

const BRL = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 2 });

export default function MarginMarkupCalculator() {
  const [tab, setTab] = useState<BizCalcTab>('margin');

  // Margin/Markup
  const [mmMode, setMmMode] = useState<'cost-price' | 'target-margin' | 'target-markup'>('cost-price');
  const [cost, setCost] = useState(100);
  const [price, setPrice] = useState(160);
  const [targetMargin, setTargetMargin] = useState(35);
  const [targetMarkup, setTargetMarkup] = useState(60);

  // Break-even
  const [fixedCosts, setFixedCosts] = useState(12000);
  const [unitPrice, setUnitPrice] = useState(150);
  const [unitVarCost, setUnitVarCost] = useState(70);

  // Revenue Projection
  const [initRev, setInitRev] = useState(10000);
  const [growthPct, setGrowthPct] = useState(8);
  const [months, setMonths] = useState(12);

  // Commission
  const [salesAmount, setSalesAmount] = useState(25000);
  const [commMode, setCommMode] = useState<'flat' | 'tiered'>('tiered');
  const [flatRate, setFlatRate] = useState(6);
  const [tiers] = useState<CommissionTier[]>([
    { upTo: 10_000, ratePercent: 4 },
    { upTo: 25_000, ratePercent: 7 },
    { upTo: null, ratePercent: 10 },
  ]);

  // Salary
  const [salaryAmount, setSalaryAmount] = useState(8000);
  const [salaryPeriod, setSalaryPeriod] = useState<SalaryPeriod>('monthly');
  const [hoursPerWeek, setHoursPerWeek] = useState(40);
  const [daysPerWeek, setDaysPerWeek] = useState(5);
  const [weeksPerYear, setWeeksPerYear] = useState(52);

  const mmRes = useMemo(() => {
    if (mmMode === 'cost-price') return calculateMarginMarkupFromCostPrice(cost, price);
    if (mmMode === 'target-margin') return calculatePriceFromMargin(cost, targetMargin);
    return calculatePriceFromMarkup(cost, targetMarkup);
  }, [cost, mmMode, price, targetMargin, targetMarkup]);

  const beRes = useMemo(
    () => calculateBreakEven(fixedCosts, unitPrice, unitVarCost),
    [fixedCosts, unitPrice, unitVarCost],
  );

  const revRes = useMemo(
    () =>
      calculateRevenueProjection({
        initialMonthlyRevenue: initRev,
        monthlyGrowthPercent: growthPct,
        months,
      }),
    [growthPct, initRev, months],
  );

  const commRes = useMemo(
    () =>
      calculateCommission({
        salesAmount,
        mode: commMode,
        flatRatePercent: flatRate,
        tiers,
      }),
    [commMode, flatRate, salesAmount, tiers],
  );

  const salRes = useMemo(
    () =>
      convertSalary({
        amount: salaryAmount,
        period: salaryPeriod,
        hoursPerWeek,
        daysPerWeek,
        weeksPerYear,
      }),
    [daysPerWeek, hoursPerWeek, salaryAmount, salaryPeriod, weeksPerYear],
  );

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
        <div
          role="tablist"
          aria-label="Calculadoras de Negócios"
          className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
        >
          {[
            { id: 'margin', label: 'Margem & Markup' },
            { id: 'breakeven', label: 'Ponto de Equilíbrio' },
            { id: 'revenue', label: 'Projeção de Receita' },
            { id: 'commission', label: 'Comissão (Fixa/Escalonada)' },
            { id: 'salary', label: 'Conversor de Salário' },
            { id: 'freelance', label: 'Valor da Hora (Freela)' },
            { id: 'marketing', label: 'Marketing (ROAS, CTR, CPC)' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id as BizCalcTab)}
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

      {tab === 'margin' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex flex-wrap gap-2">
            {[
              { id: 'cost-price', label: 'Custo + Preço -> Margem/Markup' },
              { id: 'target-margin', label: 'Custo + Margem desejada -> Preço' },
              { id: 'target-markup', label: 'Custo + Markup desejado -> Preço' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={mmMode === m.id}
                onClick={() => setMmMode(m.id as typeof mmMode)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  mmMode === m.id
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="mm-cost" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Custo do Produto/Serviço (R$)
              </label>
              <input
                id="mm-cost"
                type="number"
                step="0.01"
                value={cost}
                onChange={(e) => setCost(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            {mmMode === 'cost-price' && (
              <div>
                <label htmlFor="mm-price" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Preço de Venda (R$)
                </label>
                <input
                  id="mm-price"
                  type="number"
                  step="0.01"
                  value={price}
                  onChange={(e) => setPrice(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            )}
            {mmMode === 'target-margin' && (
              <div>
                <label htmlFor="mm-margin" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Margem de Lucro Desejada (%)
                </label>
                <input
                  id="mm-margin"
                  type="number"
                  step="0.1"
                  value={targetMargin}
                  onChange={(e) => setTargetMargin(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            )}
            {mmMode === 'target-markup' && (
              <div>
                <label htmlFor="mm-markup" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Markup Desejado (%)
                </label>
                <input
                  id="mm-markup"
                  type="number"
                  step="0.1"
                  value={targetMarkup}
                  onChange={(e) => setTargetMarkup(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            )}
          </div>

          {mmRes.valid ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                <p className="text-xs text-slate-600 dark:text-slate-300">Preço de Venda</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
                  {BRL(mmRes.price)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <p className="text-xs text-slate-500">Lucro Bruto</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums">{BRL(mmRes.profit)}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <p className="text-xs text-slate-500">Margem (% sobre venda)</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums">{mmRes.marginPercent}%</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <p className="text-xs text-slate-500">Markup (% sobre custo)</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums">{mmRes.markupPercent}%</p>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-xs text-rose-600">{mmRes.error}</p>
          )}
        </div>
      )}

      {tab === 'breakeven' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="bbe-f" className="mb-1 block text-xs font-medium">Custos Fixos Mensais (R$)</label>
              <input id="bbe-f" type="number" value={fixedCosts} onChange={(e) => setFixedCosts(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label htmlFor="bbe-p" className="mb-1 block text-xs font-medium">Preço Unitário (R$)</label>
              <input id="bbe-p" type="number" value={unitPrice} onChange={(e) => setUnitPrice(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label htmlFor="bbe-v" className="mb-1 block text-xs font-medium">Custo Variável (R$)</label>
              <input id="bbe-v" type="number" value={unitVarCost} onChange={(e) => setUnitVarCost(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800" />
            </div>
          </div>
          {beRes.valid ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                <p className="text-xs text-slate-600 dark:text-slate-300">Unidades Mínimas</p>
                <p className="text-xl font-bold tabular-nums text-indigo-700 dark:text-indigo-300">{beRes.breakEvenUnits} un.</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <p className="text-xs text-slate-500">Faturamento de Equilíbrio</p>
                <p className="text-xl font-bold tabular-nums">{BRL(beRes.breakEvenRevenue)}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <p className="text-xs text-slate-500">Margem Contribuição</p>
                <p className="text-xl font-bold tabular-nums">{BRL(beRes.contributionMargin)}</p>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-xs text-rose-600">{beRes.error}</p>
          )}
        </div>
      )}

      {tab === 'revenue' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="rev-init" className="mb-1 block text-xs font-medium">Receita Inicial Mensal (R$)</label>
              <input id="rev-init" type="number" value={initRev} onChange={(e) => setInitRev(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label htmlFor="rev-g" className="mb-1 block text-xs font-medium">Crescimento Mensal (%)</label>
              <input id="rev-g" type="number" step="0.5" value={growthPct} onChange={(e) => setGrowthPct(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label htmlFor="rev-m" className="mb-1 block text-xs font-medium">Horizonte (meses)</label>
              <input id="rev-m" type="number" min={1} max={120} value={months} onChange={(e) => setMonths(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800" />
            </div>
          </div>

          {revRes.valid ? (
            <div className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                  <p className="text-xs text-slate-600 dark:text-slate-300">Receita Acumulada</p>
                  <p className="text-xl font-bold tabular-nums text-indigo-700 dark:text-indigo-300">{BRL(revRes.totalRevenue)}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                  <p className="text-xs text-slate-500">Receita no Último Mês</p>
                  <p className="text-xl font-bold tabular-nums">{BRL(revRes.finalMonthlyRevenue)}</p>
                </div>
              </div>
              <div className="max-h-56 overflow-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                      <th className="py-1.5">Mês</th>
                      <th className="py-1.5 text-right">Receita do Mês</th>
                      <th className="py-1.5 text-right">Acumulado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {revRes.rows.map((r) => (
                      <tr key={r.month}>
                        <td className="py-1.5 tabular-nums">Mês {r.month}</td>
                        <td className="py-1.5 text-right tabular-nums">{BRL(r.revenue)}</td>
                        <td className="py-1.5 text-right font-semibold tabular-nums">{BRL(r.cumulativeRevenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-xs text-rose-600">{revRes.error}</p>
          )}
        </div>
      )}

      {tab === 'commission' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="com-sales" className="mb-1 block text-xs font-medium">Total de Vendas (R$)</label>
              <input id="com-sales" type="number" value={salesAmount} onChange={(e) => setSalesAmount(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label htmlFor="com-mode" className="mb-1 block text-xs font-medium">Modelo</label>
              <select id="com-mode" value={commMode} onChange={(e) => setCommMode(e.target.value as 'flat' | 'tiered')} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                <option value="tiered">Escalonada (4% / 7% / 10%)</option>
                <option value="flat">Taxa Fixa (%)</option>
              </select>
            </div>
            {commMode === 'flat' && (
              <div>
                <label htmlFor="com-flat" className="mb-1 block text-xs font-medium">Taxa Fixa (%)</label>
                <input id="com-flat" type="number" step="0.1" value={flatRate} onChange={(e) => setFlatRate(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800" />
              </div>
            )}
          </div>
          {commRes.valid && (
            <div className="mt-4 space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                  <p className="text-xs text-slate-600 dark:text-slate-300">Comissão Total</p>
                  <p className="text-xl font-bold tabular-nums text-indigo-700 dark:text-indigo-300">{BRL(commRes.commission)}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                  <p className="text-xs text-slate-500">Taxa Efetiva</p>
                  <p className="text-xl font-bold tabular-nums">{commRes.effectiveRatePercent}%</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                  <p className="text-xs text-slate-500">Líquido após Comissão</p>
                  <p className="text-xl font-bold tabular-nums">{BRL(commRes.netAfterCommission)}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'salary' && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="grid gap-3 sm:grid-cols-5">
            <div>
              <label htmlFor="sal-amt" className="mb-1 block text-xs font-medium">Valor (R$)</label>
              <input id="sal-amt" type="number" value={salaryAmount} onChange={(e) => setSalaryAmount(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label htmlFor="sal-per" className="mb-1 block text-xs font-medium">Base</label>
              <select id="sal-per" value={salaryPeriod} onChange={(e) => setSalaryPeriod(e.target.value as SalaryPeriod)} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800">
                <option value="hourly">Por Hora</option>
                <option value="daily">Por Dia</option>
                <option value="weekly">Semanal</option>
                <option value="monthly">Mensal</option>
                <option value="annual">Anual</option>
              </select>
            </div>
            <div>
              <label htmlFor="sal-h" className="mb-1 block text-xs font-medium">Horas/sem.</label>
              <input id="sal-h" type="number" min={1} value={hoursPerWeek} onChange={(e) => setHoursPerWeek(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label htmlFor="sal-d" className="mb-1 block text-xs font-medium">Dias/sem.</label>
              <input id="sal-d" type="number" min={1} value={daysPerWeek} onChange={(e) => setDaysPerWeek(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800" />
            </div>
            <div>
              <label htmlFor="sal-w" className="mb-1 block text-xs font-medium">Semanas/ano</label>
              <input id="sal-w" type="number" min={1} value={weeksPerYear} onChange={(e) => setWeeksPerYear(Number(e.target.value))} className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-800" />
            </div>
          </div>

          {salRes.valid ? (
            <div className="mt-4 grid gap-3 sm:grid-cols-5">
              {[
                ['Por Hora', salRes.hourly],
                ['Por Dia', salRes.daily],
                ['Semanal', salRes.weekly],
                ['Mensal', salRes.monthly],
                ['Anual', salRes.annual],
              ].map(([label, val]) => (
                <div key={String(label)} className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                  <p className="text-xs text-slate-500">{label}</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">{BRL(Number(val))}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-xs text-rose-600">{salRes.error}</p>
          )}
        </div>
      )}

      {tab === 'freelance' && <FreelanceRatePanel />}
      {tab === 'marketing' && <MarketingMetricsPanel />}
    </div>
  );
}
