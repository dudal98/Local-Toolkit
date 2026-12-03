import { useEffect, useMemo, useState } from 'react';
import { CheckboxField, ErrorNote, NumberField, Panel, TextField } from '../../components/ui';
import { StatCard, StatGrid } from '../../components/calc-ui';
import {
  WEEKDAY_NAMES,
  addBusinessDays,
  addCalendarDays,
  addMonths,
  brazilHolidays,
  businessDaysBetween,
  dateDiff,
  formatBr,
  formatClockDuration,
  formatDuration,
  parseDuration,
  splitDuration,
  toDayNumber,
  weekdayOf,
  zoneTime,
} from '../../utils/dates';
import { COMMON_TIME_ZONES } from '../../utils/dev-tools';

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function DateInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">{label}</span>
      <input
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
      />
    </label>
  );
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('pt-BR')} ${Math.abs(n) === 1 ? one : many}`;

function describe(iso: string | null): string {
  if (!iso) return '—';
  const day = toDayNumber(iso);
  return day === null ? '—' : `${formatBr(iso)} (${WEEKDAY_NAMES[weekdayOf(day)]})`;
}

function HolidayOptions({ holidays, setHolidays, optional, setOptional }: { holidays: boolean; setHolidays: (v: boolean) => void; optional: boolean; setOptional: (v: boolean) => void }) {
  return (
    <div className="flex flex-wrap gap-4">
      <CheckboxField label="Pular feriados nacionais" checked={holidays} onChange={setHolidays} />
      {holidays && <CheckboxField label="Pular também Carnaval e Corpus Christi" checked={optional} onChange={setOptional} />}
    </div>
  );
}

export function DateDiffPanel() {
  const [start, setStart] = useState(todayIso);
  const [end, setEnd] = useState(() => addCalendarDays(todayIso(), 100) ?? todayIso());
  const d = useMemo(() => dateDiff(start, end), [start, end]);
  const biz = useMemo(() => businessDaysBetween(start, end), [start, end]);
  return (
    <Panel title="Diferença entre datas">
      <div className="grid gap-3 sm:grid-cols-2">
        <DateInput label="Data inicial" value={start} onChange={setStart} />
        <DateInput label="Data final" value={end} onChange={setEnd} />
      </div>
      {d ? (
        <StatGrid cols={4}>
          <StatCard highlight label="Dias corridos" value={d.totalDays.toLocaleString('pt-BR')} />
          <StatCard label="Em semanas" value={`${plural(d.weeks, 'semana', 'semanas')} e ${plural(d.weekRemainder, 'dia', 'dias')}`} />
          <StatCard label="No calendário" value={`${plural(d.years, 'ano', 'anos')}, ${plural(d.months, 'mês', 'meses')} e ${plural(d.days, 'dia', 'dias')}`} />
          <StatCard label="Dias úteis" value={biz ? biz.count.toLocaleString('pt-BR') : '—'} hint="sem fins de semana e feriados nacionais" />
        </StatGrid>
      ) : (
        <ErrorNote message="Escolha as duas datas." />
      )}
    </Panel>
  );
}

export function AddDaysPanel() {
  const [start, setStart] = useState(todayIso);
  const [amount, setAmount] = useState(30);
  const [unit, setUnit] = useState<'days' | 'business' | 'weeks' | 'months' | 'years'>('days');
  const [holidays, setHolidays] = useState(true);
  const [optional, setOptional] = useState(false);
  const n = Math.trunc(amount);
  const result = useMemo(() => {
    switch (unit) {
      case 'days':
        return addCalendarDays(start, n);
      case 'weeks':
        return addCalendarDays(start, n * 7);
      case 'business':
        return addBusinessDays(start, n, { holidays, includeOptional: optional });
      case 'months':
        return addMonths(start, n);
      default:
        return addMonths(start, n * 12);
    }
  }, [start, n, unit, holidays, optional]);
  return (
    <Panel title="Somar ou subtrair tempo">
      <div className="grid gap-3 sm:grid-cols-3">
        <DateInput label="A partir de" value={start} onChange={setStart} />
        <NumberField label="Quantidade (negativo para voltar)" value={amount} onChange={setAmount} />
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Unidade</span>
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value as typeof unit)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            <option value="days">Dias corridos</option>
            <option value="business">Dias úteis</option>
            <option value="weeks">Semanas</option>
            <option value="months">Meses</option>
            <option value="years">Anos</option>
          </select>
        </label>
      </div>
      {unit === 'business' && (
        <div className="mt-3">
          <HolidayOptions holidays={holidays} setHolidays={setHolidays} optional={optional} setOptional={setOptional} />
        </div>
      )}
      <StatGrid cols={2}>
        <StatCard highlight label="Resultado" value={describe(result)} />
        <StatCard label="Data de partida" value={describe(start)} />
      </StatGrid>
      {(unit === 'months' || unit === 'years') && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Quando o dia não existe no mês de destino, usa o último dia (31/01 + 1 mês = 28 ou 29/02).</p>}
    </Panel>
  );
}

export function BusinessDaysPanel() {
  const [start, setStart] = useState(todayIso);
  const [end, setEnd] = useState(() => addCalendarDays(todayIso(), 60) ?? todayIso());
  const [holidays, setHolidays] = useState(true);
  const [optional, setOptional] = useState(false);
  const [extra, setExtra] = useState('');
  const extraDates = useMemo(
    () =>
      extra
        .split(/[\s,;]+/)
        .map((t) => {
          const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t);
          return br ? `${br[3]}-${br[2]}-${br[1]}` : t;
        })
        .filter((t) => toDayNumber(t) !== null),
    [extra],
  );
  const r = useMemo(() => businessDaysBetween(start, end, { holidays, includeOptional: optional, extra: extraDates }), [start, end, holidays, optional, extraDates]);
  const year = Number((start || todayIso()).slice(0, 4));
  const yearHolidays = useMemo(() => (Number.isFinite(year) ? brazilHolidays(year, true) : []), [year]);
  return (
    <div className="space-y-4">
      <Panel title="Dias úteis entre datas">
        <div className="grid gap-3 sm:grid-cols-2">
          <DateInput label="Data inicial (não conta)" value={start} onChange={setStart} />
          <DateInput label="Data final (conta)" value={end} onChange={setEnd} />
        </div>
        <div className="mt-3 space-y-3">
          <HolidayOptions holidays={holidays} setHolidays={setHolidays} optional={optional} setOptional={setOptional} />
          <TextField label="Feriados locais extras (DD/MM/AAAA, separados por vírgula)" value={extra} onChange={setExtra} placeholder="25/01/2026, 09/07/2026" />
        </div>
        {r ? (
          <StatGrid cols={2}>
            <StatCard highlight label="Dias úteis" value={r.count.toLocaleString('pt-BR')} hint="como em prazos: exclui o dia inicial e inclui o final" />
            <StatCard label="Feriados pulados (em dias de semana)" value={r.holidaysSkipped.length} hint={r.holidaysSkipped.map(formatBr).join(', ') || undefined} />
          </StatGrid>
        ) : (
          <ErrorNote message="Escolha as duas datas." />
        )}
      </Panel>
      <Panel title={`Feriados nacionais de ${year}`}>
        <ul className="grid gap-1 text-sm sm:grid-cols-2">
          {yearHolidays.map((h) => (
            <li key={h.date} className="flex gap-2">
              <span className="w-24 shrink-0 font-mono text-xs tabular-nums text-slate-500">{formatBr(h.date)}</span>
              <span className="text-slate-800 dark:text-slate-200">
                {h.name}
                {h.optional && <span className="ml-1 text-xs text-slate-500">(ponto facultativo)</span>}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Feriados estaduais e municipais variam; adicione-os no campo de feriados locais.</p>
      </Panel>
    </div>
  );
}

const WORLD_DEFAULT = ['America/Sao_Paulo', 'America/New_York', 'Europe/London', 'Europe/Lisbon', 'Asia/Tokyo', 'Australia/Sydney'];

export function WorldClockPanel() {
  const [now, setNow] = useState<number | null>(null);
  const [zones, setZones] = useState<string[]>(WORLD_DEFAULT);
  const [pick, setPick] = useState('UTC');
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const options = useMemo(() => [...new Set(['UTC', ...COMMON_TIME_ZONES])].filter((z) => !zones.includes(z)), [zones]);
  const base = now === null ? null : zoneTime(now, zones[0] ?? 'UTC');
  return (
    <Panel title="Relógio mundial">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {now !== null &&
          zones.map((z) => {
            const t = zoneTime(now, z);
            const diff = base ? (t.offsetMinutes - base.offsetMinutes) / 60 : 0;
            return (
              <div key={z} className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">{z.replace(/_/g, ' ')}</p>
                  <button type="button" aria-label={`Remover ${z}`} onClick={() => setZones((zs) => zs.filter((x) => x !== z))} className="text-xs text-slate-400 hover:text-rose-600">
                    ✕
                  </button>
                </div>
                <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100">{t.time}</p>
                <p className="text-xs text-slate-500">
                  {t.date} · {t.offset}
                  {z !== zones[0] && diff !== 0 && ` · ${diff > 0 ? '+' : ''}${diff.toLocaleString('pt-BR')} h`}
                </p>
              </div>
            );
          })}
      </div>
      <div className="mt-4 flex flex-wrap items-end gap-2">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Adicionar fuso</span>
          <select
            value={pick}
            onChange={(e) => setPick(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          >
            {options.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => options.includes(pick) && setZones((zs) => [...zs, pick])}
          className="rounded-lg border border-ink bg-white px-3 py-2 text-xs font-medium text-ink hover:bg-lime dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
        >
          Adicionar
        </button>
      </div>
      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">A diferença em horas é comparada com o primeiro relógio da lista. Horário de verão é aplicado automaticamente.</p>
    </Panel>
  );
}

export function DurationPanel() {
  const [a, setA] = useState('2h 45min');
  const [b, setB] = useState('1:20:30');
  const [op, setOp] = useState<'add' | 'sub'>('add');
  const sa = parseDuration(a);
  const sb = parseDuration(b);
  const total = sa !== null && sb !== null ? (op === 'add' ? sa + sb : sa - sb) : null;
  const parts = total !== null ? splitDuration(total) : null;
  return (
    <Panel title="Duração">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
        <TextField label="Duração A (ex: 2h 45min, 1:30:00, 90min, 3600)" value={a} onChange={setA} />
        <select
          aria-label="Operação"
          value={op}
          onChange={(e) => setOp(e.target.value as 'add' | 'sub')}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        >
          <option value="add">+</option>
          <option value="sub">−</option>
        </select>
        <TextField label="Duração B" value={b} onChange={setB} />
      </div>
      {total !== null && parts ? (
        <StatGrid cols={4}>
          <StatCard highlight label="Resultado" value={formatDuration(total)} />
          <StatCard label="Relógio (HH:MM:SS)" value={formatClockDuration(total)} />
          <StatCard label="Total em horas" value={(total / 3600).toLocaleString('pt-BR', { maximumFractionDigits: 4 })} />
          <StatCard label="Total em minutos / segundos" value={`${(total / 60).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} / ${total.toLocaleString('pt-BR')}`} />
        </StatGrid>
      ) : (
        <ErrorNote message={`Não entendi a duração ${sa === null ? 'A' : 'B'}. Use formatos como 1h 30min, 1:30:00 ou 90min.`} />
      )}
    </Panel>
  );
}
