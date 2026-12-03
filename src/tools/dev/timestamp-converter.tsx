import { useEffect, useMemo, useState } from 'react';
import { Clock } from 'lucide-react';
import { ActionButton, ChipGroup, CopyButton, ErrorNote, Panel, SelectField, TextField } from '../../components/ui';
import { AddDaysPanel, BusinessDaysPanel, DateDiffPanel, DurationPanel, WorldClockPanel } from './date-calculators';
import { COMMON_TIME_ZONES, formatTimestamp, parseTimestampInput, type TimestampUnit } from '../../utils/dev-tools';

type UnitChoice = 'auto' | TimestampUnit;

const UNIT_LABEL: Record<string, string> = {
  s: 'segundos',
  ms: 'milissegundos',
  us: 'microssegundos',
  ns: 'nanossegundos',
  iso: 'data ISO 8601',
  date: 'data',
};

function TimestampView() {
  const [input, setInput] = useState('1700000000');
  const [unit, setUnit] = useState<UnitChoice>('auto');
  const [zone, setZone] = useState('America/Sao_Paulo');
  const [now, setNow] = useState<number | null>(null);
  const [local, setLocal] = useState('');

  // Relógio ao vivo só no cliente.
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const parsed = useMemo(() => parseTimestampInput(input, unit === 'auto' ? undefined : unit), [input, unit]);
  const formats = useMemo(() => {
    if (!parsed) return null;
    try {
      return formatTimestamp(parsed.ms, zone, now ?? parsed.ms);
    } catch {
      return null;
    }
  }, [parsed, zone, now]);

  const fromLocal = useMemo(() => {
    if (!local) return null;
    const t = new Date(local).getTime();
    return Number.isNaN(t) ? null : t;
  }, [local]);

  const rows: Array<[string, string]> = formats
    ? [
        ['Unix (segundos)', formats.seconds],
        ['Unix (milissegundos)', formats.milliseconds],
        ['ISO 8601 (UTC)', formats.iso],
        [`Fuso ${zone}`, formats.local],
        ['RFC 2822', formats.rfc2822],
        ['Relativo', formats.relative],
        ['Dia do ano / semana ISO', `${formats.dayOfYear} / ${formats.isoWeek}`],
      ]
    : [];

  return (
    <div className="space-y-4">
      <Panel title="Agora">
        <div className="flex flex-wrap items-center gap-3">
          <Clock className="h-5 w-5 text-indigo-500" />
          <code className="font-mono text-lg text-slate-900 dark:text-slate-100">{now !== null ? Math.floor(now / 1000) : '—'}</code>
          <span className="text-xs text-slate-500">{now !== null ? new Date(now).toISOString() : ''}</span>
          <ActionButton variant="secondary" onClick={() => now !== null && setInput(String(Math.floor(now / 1000)))}>
            Usar agora
          </ActionButton>
        </div>
      </Panel>

      <Panel title="Converter">
        <div className="grid gap-3 sm:grid-cols-[1fr_180px_220px]">
          <TextField label="Timestamp ou data (1700000000, 1700000000000, 2026-01-15T10:00:00Z, 15/01/2026 10:00)" value={input} onChange={setInput} />
          <SelectField
            label="Unidade"
            value={unit}
            onChange={setUnit}
            options={[
              { id: 'auto', label: 'Detectar' },
              { id: 's', label: 'Segundos' },
              { id: 'ms', label: 'Milissegundos' },
              { id: 'us', label: 'Microssegundos' },
              { id: 'ns', label: 'Nanossegundos' },
            ]}
          />
          <SelectField label="Fuso horário" value={zone} onChange={setZone} options={COMMON_TIME_ZONES.map((z) => ({ id: z, label: z }))} />
        </div>
        {parsed && <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Interpretado como {UNIT_LABEL[parsed.detected]}.</p>}
      </Panel>
      {input.trim() && !parsed && <ErrorNote message="Não reconheci esse valor como timestamp ou data." />}

      {formats && (
        <Panel title="Resultado">
          <div className="space-y-2">
            {rows.map(([label, value]) => (
              <div key={label} className="flex items-center gap-2">
                <span className="w-48 shrink-0 text-xs font-medium text-slate-500">{label}</span>
                <code className="flex-1 break-all font-mono text-xs text-slate-800 dark:text-slate-200">{value}</code>
                <CopyButton text={value} />
              </div>
            ))}
          </div>
        </Panel>
      )}

      <Panel title="Data e hora local → Unix">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Escolha uma data (no fuso deste computador)</span>
          <input
            type="datetime-local"
            step={1}
            value={local}
            onChange={(e) => setLocal(e.target.value)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </label>
        {fromLocal !== null && (
          <div className="mt-2 flex items-center gap-2 text-sm">
            <code className="font-mono">{Math.floor(fromLocal / 1000)}</code>
            <CopyButton text={String(Math.floor(fromLocal / 1000))} />
            <span className="text-xs text-slate-500">({fromLocal} ms)</span>
          </div>
        )}
      </Panel>
    </div>
  );
}

type View = 'timestamp' | 'diff' | 'add' | 'business' | 'world' | 'duration';

export default function TimestampConverter() {
  const [view, setView] = useState<View>('timestamp');
  return (
    <div className="space-y-4">
      <ChipGroup
        value={view}
        onChange={setView}
        options={[
          { id: 'timestamp', label: 'Timestamp Unix' },
          { id: 'diff', label: 'Diferença entre datas' },
          { id: 'add', label: 'Somar dias' },
          { id: 'business', label: 'Dias úteis e feriados' },
          { id: 'world', label: 'Relógio mundial' },
          { id: 'duration', label: 'Duração' },
        ]}
      />
      {view === 'timestamp' && <TimestampView />}
      {view === 'diff' && <DateDiffPanel />}
      {view === 'add' && <AddDaysPanel />}
      {view === 'business' && <BusinessDaysPanel />}
      {view === 'world' && <WorldClockPanel />}
      {view === 'duration' && <DurationPanel />}
    </div>
  );
}
