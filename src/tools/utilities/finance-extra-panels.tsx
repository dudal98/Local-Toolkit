import { useMemo, useState } from 'react';
import { ChipGroup, ErrorNote, NumberField, Panel, TextField } from '../../components/ui';
import { StatCard, StatGrid, brl, num, orDash } from '../../components/calc-ui';
import {
  annualToMonthlyRate,
  applyDiscounts,
  cagr,
  inflationImpact,
  loanSchedule,
  parseWeightedPairs,
  percentile,
  percentileRank,
  realRate,
  savingsGoal,
  simpleInterest,
  taxCalc,
  weightedAverage,
  type LoanSystem,
} from '../../utils/finance-extra';
import { parseNumberSeries } from '../../utils/utilities';

const pct = (v: number) => `${num(v)}%`;

export function SimpleInterestPanel() {
  const [principal, setPrincipal] = useState(10000);
  const [rate, setRate] = useState(2);
  const [periods, setPeriods] = useState(12);
  const r = useMemo(() => simpleInterest(principal, rate, periods), [principal, rate, periods]);
  const compound = principal * (1 + rate / 100) ** periods;
  return (
    <Panel title="Juros simples">
      <div className="grid gap-3 sm:grid-cols-3">
        <NumberField label="Capital (R$)" value={principal} onChange={setPrincipal} min={0} step={0.01} />
        <NumberField label="Taxa por período (%)" value={rate} onChange={setRate} step={0.01} />
        <NumberField label="Número de períodos" value={periods} onChange={setPeriods} min={0} />
      </div>
      {r.valid ? (
        <StatGrid>
          <StatCard highlight label="Montante" value={brl(r.total)} />
          <StatCard label="Juros" value={brl(r.interest)} />
          <StatCard label="Com juros compostos seria" value={brl(compound)} hint={`diferença de ${brl(compound - r.total)}`} />
        </StatGrid>
      ) : (
        <ErrorNote message={r.error} />
      )}
    </Panel>
  );
}

export function CagrPanel() {
  const [initial, setInitial] = useState(10000);
  const [final, setFinal] = useState(18000);
  const [years, setYears] = useState(5);
  const r = useMemo(() => cagr(initial, final, years), [initial, final, years]);
  return (
    <Panel title="CAGR (crescimento anual composto)">
      <div className="grid gap-3 sm:grid-cols-3">
        <NumberField label="Valor inicial" value={initial} onChange={setInitial} min={0} step={0.01} />
        <NumberField label="Valor final" value={final} onChange={setFinal} min={0} step={0.01} />
        <NumberField label="Anos" value={years} onChange={setYears} min={0} step={0.1} />
      </div>
      {r.valid ? (
        <StatGrid>
          <StatCard highlight label="CAGR" value={pct(r.percent)} hint="ao ano" />
          <StatCard label="Crescimento total" value={pct((final / initial - 1) * 100)} />
          <StatCard label="Equivalente mensal" value={pct(annualToMonthlyRate(r.percent))} />
        </StatGrid>
      ) : (
        <ErrorNote message={r.error} />
      )}
    </Panel>
  );
}

export function LoanPanel() {
  const [principal, setPrincipal] = useState(200000);
  const [rate, setRate] = useState(1);
  const [rateKind, setRateKind] = useState<'monthly' | 'annual'>('monthly');
  const [months, setMonths] = useState(120);
  const [system, setSystem] = useState<LoanSystem>('price');
  const monthly = rateKind === 'monthly' ? rate : annualToMonthlyRate(rate);
  const r = useMemo(() => loanSchedule({ principal, monthlyRatePercent: monthly, months, system }), [principal, monthly, months, system]);
  const other = useMemo(() => loanSchedule({ principal, monthlyRatePercent: monthly, months, system: system === 'price' ? 'sac' : 'price' }), [principal, monthly, months, system]);
  return (
    <div className="space-y-4">
      <Panel title="Financiamento (Price ou SAC)">
        <div className="mb-3">
          <ChipGroup
            value={system}
            onChange={setSystem}
            options={[
              { id: 'price', label: 'Price (parcelas iguais)' },
              { id: 'sac', label: 'SAC (parcelas decrescentes)' },
            ]}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          <NumberField label="Valor financiado (R$)" value={principal} onChange={setPrincipal} min={0} step={0.01} />
          <NumberField label={rateKind === 'monthly' ? 'Juros ao mês (%)' : 'Juros ao ano (%)'} value={rate} onChange={setRate} min={0} step={0.01} />
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Taxa informada</span>
            <select
              value={rateKind}
              onChange={(e) => setRateKind(e.target.value as 'monthly' | 'annual')}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="monthly">ao mês</option>
              <option value="annual">ao ano (convertida)</option>
            </select>
          </label>
          <NumberField label="Prazo (meses)" value={months} onChange={setMonths} min={1} max={600} />
        </div>
        {r.valid ? (
          <StatGrid cols={4}>
            <StatCard highlight label={system === 'price' ? 'Parcela' : 'Primeira parcela'} value={brl(r.firstPayment)} hint={system === 'sac' ? `última: ${brl(r.lastPayment)}` : undefined} />
            <StatCard label="Total pago" value={brl(r.totalPaid)} />
            <StatCard label="Total de juros" value={brl(r.totalInterest)} />
            <StatCard
              label={`Pelo ${system === 'price' ? 'SAC' : 'Price'}, os juros seriam`}
              value={other.valid ? brl(other.totalInterest) : '—'}
              hint={rateKind === 'annual' ? `taxa mensal usada: ${num(monthly, 4)}%` : undefined}
            />
          </StatGrid>
        ) : (
          <ErrorNote message={r.error} />
        )}
      </Panel>
      {r.valid && (
        <Panel title="Tabela de amortização">
          <div className="max-h-80 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-white dark:bg-slate-900">
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                  <th className="py-2 pr-3">Mês</th>
                  <th className="py-2 pr-3 text-right">Parcela</th>
                  <th className="py-2 pr-3 text-right">Juros</th>
                  <th className="py-2 pr-3 text-right">Amortização</th>
                  <th className="py-2 text-right">Saldo devedor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {r.rows.map((row) => (
                  <tr key={row.month}>
                    <td className="py-1.5 pr-3 tabular-nums">{row.month}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{brl(row.payment)}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{brl(row.interest)}</td>
                    <td className="py-1.5 pr-3 text-right tabular-nums">{brl(row.amortization)}</td>
                    <td className="py-1.5 text-right font-semibold tabular-nums">{brl(row.balance)}</td>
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

export function InflationPanel() {
  const [amount, setAmount] = useState(1000);
  const [inflation, setInflation] = useState(4.5);
  const [years, setYears] = useState(10);
  const [nominal, setNominal] = useState(11);
  const r = useMemo(() => inflationImpact(amount, inflation, years), [amount, inflation, years]);
  return (
    <Panel title="Inflação e poder de compra">
      <div className="grid gap-3 sm:grid-cols-4">
        <NumberField label="Valor hoje (R$)" value={amount} onChange={setAmount} min={0} step={0.01} />
        <NumberField label="Inflação anual (%)" value={inflation} onChange={setInflation} step={0.01} />
        <NumberField label="Anos" value={years} onChange={setYears} min={0} step={0.5} />
        <NumberField label="Rendimento anual de um investimento (%)" value={nominal} onChange={setNominal} step={0.01} />
      </div>
      {r.valid ? (
        <StatGrid cols={4}>
          <StatCard highlight label={`O mesmo custo em ${num(years, 1)} anos`} value={brl(r.futureCost)} />
          <StatCard label="Poder de compra no futuro" value={brl(r.purchasingPower)} hint="o que esse valor compraria em dinheiro de hoje" />
          <StatCard label="Perda de poder de compra" value={pct(r.lossPercent)} />
          <StatCard label="Rendimento real" value={pct(realRate(nominal, inflation))} hint="já descontada a inflação" />
        </StatGrid>
      ) : (
        <ErrorNote message={r.error} />
      )}
    </Panel>
  );
}

export function SavingsGoalPanel() {
  const [goal, setGoal] = useState(50000);
  const [initial, setInitial] = useState(5000);
  const [rate, setRate] = useState(10);
  const [months, setMonths] = useState(36);
  const r = useMemo(() => savingsGoal({ goal, initial, annualRatePercent: rate, months }), [goal, initial, rate, months]);
  return (
    <Panel title="Meta de poupança">
      <div className="grid gap-3 sm:grid-cols-4">
        <NumberField label="Meta (R$)" value={goal} onChange={setGoal} min={0} step={0.01} />
        <NumberField label="Já guardado (R$)" value={initial} onChange={setInitial} min={0} step={0.01} />
        <NumberField label="Rendimento anual (%)" value={rate} onChange={setRate} step={0.01} />
        <NumberField label="Prazo (meses)" value={months} onChange={setMonths} min={1} />
      </div>
      {r.valid ? (
        <StatGrid>
          <StatCard highlight label="Guardar por mês" value={brl(r.monthlyDeposit)} />
          <StatCard label="Total que você deposita" value={brl(r.totalDeposited)} />
          <StatCard label="Rendimento no período" value={brl(r.interestEarned)} />
        </StatGrid>
      ) : (
        <ErrorNote message={r.error} />
      )}
      {r.valid && r.monthlyDeposit === 0 && <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400">O valor já guardado alcança a meta só com o rendimento.</p>}
    </Panel>
  );
}

export function DiscountTaxPanel() {
  const [price, setPrice] = useState(250);
  const [discounts, setDiscounts] = useState('10, 5');
  const [amount, setAmount] = useState(1000);
  const [taxRate, setTaxRate] = useState(18);
  const [method, setMethod] = useState<'outside' | 'inside'>('outside');
  const [direction, setDirection] = useState<'add' | 'remove'>('add');
  const list = useMemo(() => parseNumberSeries(discounts), [discounts]);
  const d = useMemo(() => applyDiscounts(price, list), [price, list]);
  const t = useMemo(() => taxCalc(amount, taxRate, method, direction), [amount, taxRate, method, direction]);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Desconto">
        <div className="grid gap-3 sm:grid-cols-2">
          <NumberField label="Preço (R$)" value={price} onChange={setPrice} min={0} step={0.01} />
          <TextField label="Descontos em % (um ou vários, em sequência)" value={discounts} onChange={setDiscounts} placeholder="10, 5" />
        </div>
        {d.valid ? (
          <StatGrid>
            <StatCard highlight label="Preço final" value={brl(d.finalPrice)} />
            <StatCard label="Economia" value={brl(d.saved)} />
            <StatCard label="Desconto efetivo" value={pct(d.effectivePercent)} />
          </StatGrid>
        ) : (
          <ErrorNote message={d.error} />
        )}
      </Panel>
      <Panel title="Impostos">
        <div className="mb-3 flex flex-wrap gap-2">
          <ChipGroup
            value={direction}
            onChange={setDirection}
            options={[
              { id: 'add', label: 'Somar imposto' },
              { id: 'remove', label: 'Tirar imposto' },
            ]}
          />
          <ChipGroup
            value={method}
            onChange={setMethod}
            options={[
              { id: 'outside', label: 'Por fora' },
              { id: 'inside', label: 'Por dentro' },
            ]}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <NumberField label={direction === 'add' ? 'Valor sem imposto (R$)' : 'Valor com imposto (R$)'} value={amount} onChange={setAmount} min={0} step={0.01} />
          <NumberField label="Alíquota (%)" value={taxRate} onChange={setTaxRate} min={0} step={0.01} />
        </div>
        {t.valid ? (
          <StatGrid>
            <StatCard label="Sem imposto" value={brl(t.net)} />
            <StatCard label="Imposto" value={brl(t.tax)} hint={t.gross > 0 ? `${num((t.tax / t.gross) * 100)}% do preço final` : undefined} />
            <StatCard highlight label="Com imposto" value={brl(t.gross)} />
          </StatGrid>
        ) : (
          <ErrorNote message={t.error} />
        )}
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          Por fora: a alíquota incide sobre o valor sem imposto. Por dentro (como o ICMS): o imposto faz parte do preço, então a alíquota incide sobre o valor final.
        </p>
      </Panel>
    </div>
  );
}

export function WeightedPercentilePanel() {
  const [pairs, setPairs] = useState('8 2\n7,5 3\n9 5');
  const [series, setSeries] = useState('12, 15, 18, 18, 22, 25, 30, 42');
  const [p, setP] = useState(90);
  const [x, setX] = useState(22);
  const parsedPairs = useMemo(() => parseWeightedPairs(pairs), [pairs]);
  const w = useMemo(() => weightedAverage(parsedPairs), [parsedPairs]);
  const values = useMemo(() => parseNumberSeries(series), [series]);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Média ponderada">
        <TextField label="Um par por linha: valor e peso (ex: 8 2)" value={pairs} onChange={setPairs} multiline rows={5} />
        {w.valid ? (
          <StatGrid cols={2}>
            <StatCard highlight label="Média ponderada" value={num(w.value, 4)} />
            <StatCard label="Soma dos pesos" value={num(w.totalWeight, 4)} hint={`${parsedPairs.length} par(es) lido(s)`} />
          </StatGrid>
        ) : (
          <ErrorNote message={w.error} />
        )}
      </Panel>
      <Panel title="Percentil">
        <TextField label="Série de números" value={series} onChange={setSeries} multiline rows={2} />
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <NumberField label="Percentil desejado (0 a 100)" value={p} onChange={setP} min={0} max={100} />
          <NumberField label="Posição de um valor na série" value={x} onChange={setX} step={0.01} />
        </div>
        <StatGrid cols={2}>
          <StatCard highlight label={`Percentil ${num(p)}`} value={orDash(percentile(values, p), (v) => num(v, 4))} hint="interpolação linear, como o PERCENTIL do Excel" />
          <StatCard label={`Valor ${num(x)} está no percentil`} value={orDash(percentileRank(values, x), (v) => num(v, 1))} />
        </StatGrid>
      </Panel>
    </div>
  );
}
