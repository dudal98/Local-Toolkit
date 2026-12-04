import { useMemo, useState } from 'react';
import { CheckboxField, ChipGroup, NumberField, Panel } from '../../components/ui';
import { calcNetSalary, calcThirteenth, calcVacation } from '../../utils/clt';
import { locale } from '../../i18n';

type Tab = 'salary' | 'vacation' | 'thirteenth';

const brl = (v: number) => v.toLocaleString(locale(), { style: 'currency', currency: 'BRL' });

export default function CltCalculator() {
  const [tab, setTab] = useState<Tab>('salary');
  const [gross, setGross] = useState(5000);
  const [dependents, setDependents] = useState(0);
  const [alimony, setAlimony] = useState(0);
  const [useVt, setUseVt] = useState(false);
  const [otherDiscounts, setOtherDiscounts] = useState(0);
  const [vacDays, setVacDays] = useState(30);
  const [sellOneThird, setSellOneThird] = useState(false);
  const [advance13th, setAdvance13th] = useState(false);
  const [months13, setMonths13] = useState(12);

  const salaryRes = useMemo(
    () => calcNetSalary({ gross, dependents, alimony, useVt, otherDiscounts }),
    [gross, dependents, alimony, useVt, otherDiscounts],
  );
  const vacRes = useMemo(
    () => calcVacation({ gross, days: vacDays, sellOneThird, advance13th, dependents }),
    [gross, vacDays, sellOneThird, advance13th, dependents],
  );
  const thirteenthRes = useMemo(() => calcThirteenth(gross, months13, dependents), [gross, months13, dependents]);

  return (
    <div className="space-y-4">
      <ChipGroup
        value={tab}
        onChange={setTab}
        options={[
          { id: 'salary', label: 'Salário líquido' },
          { id: 'vacation', label: 'Férias' },
          { id: 'thirteenth', label: '13º salário' },
        ]}
      />

      <Panel title="Dados">
        <div className="grid gap-3 sm:grid-cols-3">
          <NumberField label="Salário bruto (R$)" value={gross} min={0} step={100} onChange={(v) => setGross(Math.max(0, v))} />
          <NumberField label="Dependentes (IRRF)" value={dependents} min={0} max={20} onChange={(v) => setDependents(Math.max(0, v))} />
          {tab === 'salary' && (
            <>
              <NumberField label="Pensão alimentícia (R$)" value={alimony} min={0} step={50} onChange={(v) => setAlimony(Math.max(0, v))} />
              <NumberField label="Outros descontos (R$)" value={otherDiscounts} min={0} step={50} onChange={(v) => setOtherDiscounts(Math.max(0, v))} />
              <div className="flex items-end pb-2">
                <CheckboxField label="Vale-transporte (6%)" checked={useVt} onChange={setUseVt} />
              </div>
            </>
          )}
          {tab === 'vacation' && (
            <>
              <NumberField label="Dias de férias" value={vacDays} min={10} max={30} onChange={setVacDays} />
              <div className="flex flex-col justify-end gap-2 pb-1">
                <CheckboxField label="Vender 10 dias (abono)" checked={sellOneThird} onChange={setSellOneThird} />
                <CheckboxField label="Adiantar 1ª parcela do 13º" checked={advance13th} onChange={setAdvance13th} />
              </div>
            </>
          )}
          {tab === 'thirteenth' && <NumberField label="Meses trabalhados no ano (1–12)" value={months13} min={1} max={12} onChange={setMonths13} />}
        </div>
      </Panel>

      {tab === 'salary' && (
        <Panel title="Demonstrativo mensal">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-600 dark:text-slate-400">Salário bruto</dt>
              <dd className="font-medium tabular-nums">{brl(salaryRes.gross)}</dd>
            </div>
            <div className="flex justify-between text-red-600 dark:text-red-400">
              <dt>INSS (progressivo)</dt>
              <dd className="tabular-nums">- {brl(salaryRes.inss)}</dd>
            </div>
            <div className="flex justify-between text-red-600 dark:text-red-400">
              <dt>IRRF {salaryRes.irrfSimplified ? '(desconto simplificado)' : '(deduções legais)'}</dt>
              <dd className="tabular-nums">- {brl(salaryRes.irrf)}</dd>
            </div>
            {salaryRes.vt > 0 && (
              <div className="flex justify-between text-red-600 dark:text-red-400">
                <dt>Vale-transporte (6%)</dt>
                <dd className="tabular-nums">- {brl(salaryRes.vt)}</dd>
              </div>
            )}
            {salaryRes.otherDiscounts > 0 && (
              <div className="flex justify-between text-red-600 dark:text-red-400">
                <dt>Outros descontos</dt>
                <dd className="tabular-nums">- {brl(salaryRes.otherDiscounts)}</dd>
              </div>
            )}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold dark:border-slate-800">
              <dt>Salário líquido</dt>
              <dd className="tabular-nums text-emerald-700 dark:text-lime">{brl(salaryRes.net)}</dd>
            </div>
            <div className="flex justify-between text-xs text-slate-500">
              <dt>FGTS depositado pela empresa (8%)</dt>
              <dd className="tabular-nums">{brl(salaryRes.fgts)}</dd>
            </div>
          </dl>
        </Panel>
      )}

      {tab === 'vacation' && (
        <Panel title="Resumo das férias">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-600 dark:text-slate-400">Férias ({vacDays} dias) + 1/3 constitucional</dt>
              <dd className="tabular-nums">{brl(vacRes.basePay + vacRes.oneThird)}</dd>
            </div>
            {vacRes.abono > 0 && (
              <div className="flex justify-between">
                <dt className="text-slate-600 dark:text-slate-400">Abono pecuniário + 1/3 (isento)</dt>
                <dd className="tabular-nums">{brl(vacRes.abono + vacRes.abonoOneThird)}</dd>
              </div>
            )}
            {vacRes.advance13th > 0 && (
              <div className="flex justify-between">
                <dt className="text-slate-600 dark:text-slate-400">Adiantamento 1ª parcela 13º</dt>
                <dd className="tabular-nums">{brl(vacRes.advance13th)}</dd>
              </div>
            )}
            <div className="flex justify-between text-red-600 dark:text-red-400">
              <dt>INSS + IRRF</dt>
              <dd className="tabular-nums">- {brl(vacRes.inss + vacRes.irrf)}</dd>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold dark:border-slate-800">
              <dt>Líquido a receber</dt>
              <dd className="tabular-nums text-emerald-700 dark:text-lime">{brl(vacRes.net)}</dd>
            </div>
          </dl>
        </Panel>
      )}

      {tab === 'thirteenth' && (
        <Panel title={`13º salário (${months13}/12 avos)`}>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-600 dark:text-slate-400">13º bruto proporcional</dt>
              <dd className="tabular-nums">{brl(thirteenthRes.grossProportional)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-600 dark:text-slate-400">1ª parcela (até novembro, sem descontos)</dt>
              <dd className="font-medium tabular-nums">{brl(thirteenthRes.firstInstallment)}</dd>
            </div>
            <div className="flex justify-between text-red-600 dark:text-red-400">
              <dt>INSS + IRRF (descontados na 2ª parcela)</dt>
              <dd className="tabular-nums">- {brl(thirteenthRes.inss + thirteenthRes.irrf)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-600 dark:text-slate-400">2ª parcela (até 20/dez)</dt>
              <dd className="font-medium tabular-nums">{brl(thirteenthRes.secondInstallment)}</dd>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold dark:border-slate-800">
              <dt>Total líquido do 13º</dt>
              <dd className="tabular-nums text-emerald-700 dark:text-lime">{brl(thirteenthRes.totalNet)}</dd>
            </div>
          </dl>
        </Panel>
      )}
    </div>
  );
}
