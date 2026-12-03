import { useMemo, useState } from 'react';
import { ChipGroup, CopyButton, DataTable, ErrorNote, Panel, TextField } from '../../components/ui';
import { StatCard, StatGrid, num } from '../../components/calc-ui';
import { CodeArea } from '../../components/sandbox';
import { exitTime, formatClockTime, formatDuration, minutesToDecimal, parseClockTime, parseDuration, sumDurations, timesheet } from '../../utils/everyday-math';

type View = 'sheet' | 'sum' | 'exit' | 'convert';

function attempt<T>(fn: () => T): { value: T | null; error: string | null } {
  try {
    return { value: fn(), error: null };
  } catch (e) {
    return { value: null, error: e instanceof Error ? e.message : 'Valores inválidos.' };
  }
}

const signed = (m: number) => (m > 0 ? `+${formatDuration(m)}` : formatDuration(m));
const balanceClass = (m: number) => (m > 0 ? 'text-emerald-700 dark:text-emerald-400' : m < 0 ? 'text-red-600 dark:text-red-400' : '');

const SHEET_SAMPLE = `seg: 08:00 12:00 13:00 17:30
ter: 08:10 12:00 13:00 18:20
qua: 07:55 12:05 13:05 17:00
qui: feriado
sex: 09:00 12:00 13:00 17:00`;

function SheetView() {
  const [text, setText] = useState(SHEET_SAMPLE);
  const [daily, setDaily] = useState('8:00');
  const expected = attempt(() => parseDuration(daily));
  const r = useMemo(() => (expected.value !== null ? timesheet(text, expected.value) : null), [text, expected.value]);
  return (
    <Panel title="Banco de horas">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div>
          <div className="mb-3 max-w-[12rem]">
            <TextField label="Jornada diária" value={daily} onChange={setDaily} />
          </div>
          <CodeArea label="Um dia por linha: entrada, saída, entrada, saída…" value={text} onChange={setText} rows={12} />
          <p className="mt-2 text-xs text-slate-500">
            Rótulo opcional antes de “:” (seg:, 03/12:). Escreva folga, feriado ou férias para não contar jornada, e falta para descontar o dia. Saída depois da meia-noite conta no mesmo turno.
          </p>
          <ErrorNote message={expected.error} />
        </div>
        {r && (
          <div>
            <StatGrid cols={3}>
              <StatCard label="Trabalhado" value={formatDuration(r.worked)} hint={`${num(minutesToDecimal(r.worked), 2)} h`} />
              <StatCard label="Esperado" value={formatDuration(r.expected)} />
              <StatCard label="Saldo" value={<span className={balanceClass(r.balance)}>{signed(r.balance)}</span>} highlight hint={r.balance >= 0 ? 'Horas a seu favor' : 'Horas devendo'} />
            </StatGrid>
            <div className="mt-4">
              <DataTable
                headers={['Dia', 'Marcações', 'Trabalhado', 'Saldo']}
                rows={r.days.map((d) => [d.label, d.error ? `⚠ ${d.error}` : d.punches.length ? d.punches.map(formatClockTime).join(' – ') : d.expected ? 'falta' : 'sem jornada', formatDuration(d.worked), d.error ? '—' : signed(d.balance)])}
              />
            </div>
          </div>
        )}
      </div>
    </Panel>
  );
}

function SumView() {
  const [text, setText] = useState('8:00\n7:45\n6h30\n-0:30  # atraso\n1,5');
  const r = useMemo(() => sumDurations(text), [text]);
  const bad = r.lines.filter((l) => l.error);
  return (
    <Panel title="Somar e subtrair horas">
      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <CodeArea label="Uma duração por linha (use - para subtrair)" value={text} onChange={setText} rows={12} />
          <p className="mt-2 text-xs text-slate-500">Aceita 7:30, 7h30, 7h, 45min, 1,5 (horas decimais) e 0:00:30. Tudo depois de # é comentário.</p>
        </div>
        <div>
          <StatGrid cols={2}>
            <StatCard label="Total" value={formatDuration(r.total)} highlight hint={`${r.lines.length - bad.length} linha(s) somada(s)`} />
            <StatCard label="Em horas decimais" value={num(minutesToDecimal(r.total), 4)} hint={`${num(r.total, 2)} minutos`} />
          </StatGrid>
          <div className="mt-3 flex gap-2">
            <CopyButton text={formatDuration(r.total)} label="Copiar total" />
          </div>
          {bad.length > 0 && <ErrorNote message={bad.map((l) => l.error).join(' ')} />}
        </div>
      </div>
    </Panel>
  );
}

function ExitView() {
  const [punches, setPunches] = useState('08:00 12:00 13:00');
  const [daily, setDaily] = useState('8:00');
  const [extra, setExtra] = useState('0:00');
  const r = attempt(() => {
    const list = punches.split(/[\s;,|–-]+/).filter(Boolean).map(parseClockTime);
    const goal = parseDuration(daily) + parseDuration(extra || '0');
    const at = exitTime(list, goal);
    if (at === null) throw new Error('Informe as marcações até a última entrada (número ímpar de horários).');
    return at;
  });
  return (
    <Panel title="Que horas posso sair?">
      <div className="grid max-w-2xl gap-3 sm:grid-cols-3">
        <TextField label="Marcações de hoje" value={punches} onChange={setPunches} />
        <TextField label="Jornada" value={daily} onChange={setDaily} />
        <TextField label="Compensar a mais (ou -0:30)" value={extra} onChange={setExtra} />
      </div>
      <ErrorNote message={r.error} />
      {r.value !== null && (
        <StatGrid cols={2}>
          <StatCard label="Saída" value={formatClockTime(r.value)} highlight />
        </StatGrid>
      )}
    </Panel>
  );
}

function ConvertView() {
  const [hhmm, setHhmm] = useState('7:45');
  const [dec, setDec] = useState('7,75');
  const a = attempt(() => parseDuration(hhmm));
  const b = attempt(() => parseDuration(dec.replace('.', ',')));
  return (
    <Panel title="Converter horas">
      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <TextField label="De h:mm" value={hhmm} onChange={setHhmm} />
          <ErrorNote message={a.error} />
          {a.value !== null && (
            <StatGrid cols={2}>
              <StatCard label="Horas decimais" value={num(minutesToDecimal(a.value), 4)} highlight />
              <StatCard label="Minutos" value={num(a.value, 2)} />
            </StatGrid>
          )}
        </div>
        <div>
          <TextField label="De horas decimais" value={dec} onChange={setDec} />
          <ErrorNote message={b.error} />
          {b.value !== null && (
            <StatGrid cols={2}>
              <StatCard label="h:mm:ss" value={formatDuration(b.value, true)} highlight />
              <StatCard label="Minutos" value={num(b.value, 2)} />
            </StatGrid>
          )}
        </div>
      </div>
      <p className="mt-3 text-xs text-slate-500">Útil para folha de pagamento e notas de horas: 7:45 são 7,75 h, não 7,45 h.</p>
    </Panel>
  );
}

export default function HoursCalculator() {
  const [view, setView] = useState<View>('sheet');
  return (
    <div className="space-y-4">
      <ChipGroup
        value={view}
        onChange={setView}
        options={[
          { id: 'sheet', label: 'Banco de horas' },
          { id: 'sum', label: 'Somar horas' },
          { id: 'exit', label: 'Hora de saída' },
          { id: 'convert', label: 'h:mm ↔ decimal' },
        ]}
      />
      {view === 'sheet' && <SheetView />}
      {view === 'sum' && <SumView />}
      {view === 'exit' && <ExitView />}
      {view === 'convert' && <ConvertView />}
    </div>
  );
}
