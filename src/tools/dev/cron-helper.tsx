import { useMemo, useState } from 'react';
import { CopyButton, ErrorNote, Panel, TextField, NumberField } from '../../components/ui';
import { CRON_MACROS, CRON_PRESETS, describeCron, nextCronRuns, parseCron } from '../../utils/unix';
import { locale } from '../../i18n';

const FIELD_LABELS = ['Minuto (0–59)', 'Hora (0–23)', 'Dia do mês (1–31)', 'Mês (1–12 ou JAN–DEC)', 'Dia da semana (0–6, SUN–SAT)'];

const RUN_FORMAT: Intl.DateTimeFormatOptions = { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' };

function compact(values: number[]): string {
  if (values.length > 12) return `${values.slice(0, 12).join(', ')}… (${values.length} valores)`;
  return values.join(', ');
}

export default function CronHelper() {
  const [expr, setExpr] = useState('*/30 9-17 * * 1-5');
  const [count, setCount] = useState(8);

  const result = useMemo(() => {
    try {
      const schedule = parseCron(expr);
      return { schedule, description: describeCron(expr), runs: nextCronRuns(expr, new Date(), Math.max(1, Math.min(50, count))), error: null };
    } catch (e) {
      return { schedule: null, description: '', runs: [], error: e instanceof Error ? e.message : 'Expressão inválida.' };
    }
  }, [expr, count]);

  const fields = expr.trim().startsWith('@') ? (CRON_MACROS[expr.trim().toLowerCase()] ?? '').split(' ') : expr.trim().split(/\s+/);
  const setField = (i: number, v: string) => {
    const next = [...Array(5)].map((_, j) => (j === i ? v.replace(/\s+/g, '') || '*' : fields[j] || '*'));
    setExpr(next.join(' '));
  };

  return (
    <div className="space-y-4">
      <Panel title="Expressão">
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <TextField label="Cron de 5 campos (ou @daily, @hourly, @weekly…)" value={expr} onChange={setExpr} />
          </div>
          <CopyButton text={expr} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {CRON_PRESETS.map((p) => (
            <button
              key={p.expr}
              type="button"
              onClick={() => setExpr(p.expr)}
              aria-pressed={expr.trim() === p.expr}
              className={`rounded-lg px-2.5 py-1 text-xs ${expr.trim() === p.expr ? 'nb-btn nb-on bg-lime text-ink' : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-5">
          {FIELD_LABELS.map((label, i) => (
            <TextField key={label} label={label} value={fields[i] ?? ''} onChange={(v) => setField(i, v)} />
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Sintaxe: <code>*</code> qualquer, <code>*/15</code> a cada 15, <code>1-5</code> intervalo, <code>1,15</code> lista. Se dia do mês e dia da semana forem preenchidos, basta um dos dois bater (regra do cron).
        </p>
      </Panel>

      <ErrorNote message={result.error} />

      {result.schedule && (
        <>
          <Panel title="Significado">
            <p className="text-base font-medium text-slate-900 dark:text-slate-100">{result.description}</p>
            <div className="mt-3 grid gap-1 text-xs sm:grid-cols-5">
              {FIELD_LABELS.map((label, i) => {
                const values = [result.schedule.minutes, result.schedule.hours, result.schedule.days, result.schedule.months, result.schedule.weekdays][i];
                return (
                  <div key={label} className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800">
                    <p className="font-medium text-slate-500">{label.split(' (')[0]}</p>
                    <p className="font-mono text-slate-800 dark:text-slate-200">{compact(values)}</p>
                  </div>
                );
              })}
            </div>
          </Panel>
          <Panel title="Próximas execuções (horário deste computador)">
            <div className="mb-3 w-40">
              <NumberField label="Quantidade" value={count} min={1} max={50} onChange={setCount} />
            </div>
            {result.runs.length ? (
              <ol className="list-decimal space-y-0.5 pl-6 font-mono text-xs text-slate-800 dark:text-slate-200">
                {result.runs.map((d) => (
                  <li key={d.getTime()}>{d.toLocaleString(locale(), RUN_FORMAT)}</li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-slate-500">Nenhuma execução nos próximos 5 anos (ex.: 31 de fevereiro).</p>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
