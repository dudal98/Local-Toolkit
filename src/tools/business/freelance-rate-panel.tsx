import { useState } from 'react';
import { CheckboxField, ErrorNote, NumberField, Panel } from '../../components/ui';
import { StatCard, StatGrid, brl, num } from '../../components/calc-ui';
import { freelanceRate, type FreelanceInput } from '../../utils/everyday-math';

/** Valor da hora de freelancer a partir da renda desejada, custos, impostos e tempo cobrável. */
export default function FreelanceRatePanel() {
  const [i, setI] = useState<FreelanceInput>({
    desiredMonthly: 6000,
    monthlyCosts: 800,
    taxPercent: 6,
    marginPercent: 10,
    hoursPerDay: 8,
    daysPerWeek: 5,
    vacationWeeks: 4,
    holidays: 10,
    billablePercent: 70,
    includeBenefits: true,
  });
  const [projectHours, setProjectHours] = useState(40);
  const set = <K extends keyof FreelanceInput>(k: K) => (v: FreelanceInput[K]) => setI((p) => ({ ...p, [k]: v }));
  let r: ReturnType<typeof freelanceRate> | null = null;
  let error: string | null = null;
  try {
    r = freelanceRate(i);
  } catch (e) {
    error = e instanceof Error ? e.message : 'Valores inválidos.';
  }
  return (
    <Panel title="Valor da hora (freelancer)">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <NumberField label="Renda líquida desejada/mês (R$)" value={i.desiredMonthly} min={0} step={100} onChange={set('desiredMonthly')} />
        <NumberField label="Custos do trabalho/mês (R$)" value={i.monthlyCosts} min={0} step={10} onChange={set('monthlyCosts')} />
        <NumberField label="Impostos sobre o faturamento (%)" value={i.taxPercent} min={0} max={99} step={0.5} onChange={set('taxPercent')} />
        <NumberField label="Margem de segurança (%)" value={i.marginPercent} min={0} step={1} onChange={set('marginPercent')} />
        <NumberField label="Horas por dia" value={i.hoursPerDay} min={1} max={24} step={0.5} onChange={set('hoursPerDay')} />
        <NumberField label="Dias por semana" value={i.daysPerWeek} min={1} max={7} onChange={set('daysPerWeek')} />
        <NumberField label="Semanas de férias por ano" value={i.vacationWeeks} min={0} max={52} onChange={set('vacationWeeks')} />
        <NumberField label="Feriados e dias parados/ano" value={i.holidays} min={0} onChange={set('holidays')} />
        <NumberField label="Tempo cobrável (%)" value={i.billablePercent} min={1} max={100} onChange={set('billablePercent')} />
        <NumberField label="Horas de um projeto (orçamento)" value={projectHours} min={0} onChange={setProjectHours} />
      </div>
      <div className="mt-3">
        <CheckboxField label="Reservar o equivalente a 13º salário e 1/3 de férias" checked={i.includeBenefits} onChange={set('includeBenefits')} />
      </div>
      <ErrorNote message={error} />
      {r && (
        <>
          <StatGrid cols={4}>
            <StatCard label="Valor da hora" value={brl(r.hourly)} highlight />
            <StatCard label="Diária (horas cobráveis)" value={brl(r.daily)} />
            <StatCard label="Faturamento mensal necessário" value={brl(r.monthlyRevenue)} hint={`${brl(r.annualRevenue)} por ano`} />
            <StatCard label={`Projeto de ${num(projectHours, 1)} h`} value={brl(r.hourly * projectHours)} />
          </StatGrid>
          <p className="mt-3 text-sm text-slate-700 dark:text-slate-300">
            {r.workDaysYear} dias de trabalho por ano, dos quais {num(r.billableHoursYear, 0)} horas cobráveis (cerca de {num(r.billableHoursMonth, 0)} por mês).
          </p>
          <p className="mt-1 text-xs text-slate-500">
            O tempo cobrável desconta prospecção, reuniões, administração e estudo, que ninguém paga diretamente. Imposto de referência: MEI fica perto de 0% sobre o faturamento (paga só o DAS fixo; some ao custo mensal); no Simples Nacional, serviços costumam começar em 6%.
          </p>
        </>
      )}
    </Panel>
  );
}
