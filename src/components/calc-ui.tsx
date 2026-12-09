import type { ReactNode } from 'react';
import { CopyButton } from './ui';
import { locale, tx } from '../i18n';

/** Cartão de resultado usado pelas calculadoras. */
export function StatCard({ label, value, highlight = false, hint }: { label: string; value: ReactNode; highlight?: boolean; hint?: string }) {
  return (
    <div
      className={`rounded-lg border p-3 ${
        highlight
          ? 'border-indigo-200 bg-indigo-50/70 dark:border-indigo-900/60 dark:bg-indigo-950/30'
          : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950'
      }`}
    >
      <p className="text-xs text-slate-600 dark:text-slate-300">{tx(label)}</p>
      <p className={`mt-0.5 text-lg font-bold tabular-nums ${highlight ? 'text-indigo-700 dark:text-indigo-300' : 'text-slate-900 dark:text-slate-100'}`}>{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{tx(hint)}</p>}
    </div>
  );
}

export function StatGrid({ children, cols = 3 }: { children: ReactNode; cols?: 2 | 3 | 4 }) {
  const c = cols === 2 ? 'sm:grid-cols-2' : cols === 4 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3';
  return <div className={`mt-4 grid gap-3 ${c}`}>{children}</div>;
}

export const brl = (v: number) => v.toLocaleString(locale(), { style: 'currency', currency: 'BRL', maximumFractionDigits: 2 });

export const num = (v: number, digits = 2) => v.toLocaleString(locale(), { maximumFractionDigits: digits });

/** Mostra "—" quando o valor não pode ser calculado. */
export const orDash = (v: number | null, fmt: (n: number) => string) => (v === null || !Number.isFinite(v) ? '—' : fmt(v));

/** Lista de rótulo + valor em fonte mono, cada um com botão de copiar. */
export function ValueRows({ rows, labelWidth = 'w-44' }: { rows: ReadonlyArray<readonly [string, string]>; labelWidth?: string }) {
  return (
    <div className="space-y-2">
      {rows.map(([label, value]) => (
        <div key={label} className="flex items-center gap-2">
          <span className={`${labelWidth} shrink-0 text-xs font-medium text-slate-500`}>{tx(label)}</span>
          <code className="min-w-0 flex-1 break-all font-mono text-xs text-slate-800 dark:text-slate-200">{tx(value) || '—'}</code>
          {value && <CopyButton text={tx(value)} />}
        </div>
      ))}
    </div>
  );
}
