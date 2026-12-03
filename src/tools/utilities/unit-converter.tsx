import { useMemo, useState } from 'react';
import { AlertCircle, ArrowLeftRight } from 'lucide-react';
import {
  UNIT_CATEGORIES,
  buildComparisonTable,
  convertUnit,
  formatUnitNumber,
  getUnitCategory,
  type UnitCategoryId,
} from '../../utils/utilities';

export default function UnitConverter() {
  const [categoryId, setCategoryId] = useState<UnitCategoryId>('length');
  const [rawValue, setRawValue] = useState('1');
  const [fromUnit, setFromUnit] = useState('km');
  const [toUnit, setToUnit] = useState('m');

  const category = useMemo(() => getUnitCategory(categoryId), [categoryId]);

  const handleSelectCategory = (nextId: UnitCategoryId) => {
    setCategoryId(nextId);
    const nextCat = getUnitCategory(nextId);
    setFromUnit(nextCat.units[0]?.id ?? '');
    setToUnit(nextCat.units[1]?.id ?? nextCat.units[0]?.id ?? '');
  };

  const numericValue = useMemo(() => {
    const normalized = rawValue.replace(',', '.').trim();
    if (!normalized) return NaN;
    return Number(normalized);
  }, [rawValue]);

  const conversion = useMemo(
    () => convertUnit(categoryId, numericValue, fromUnit, toUnit),
    [categoryId, fromUnit, numericValue, toUnit],
  );

  const comparison = useMemo(
    () => buildComparisonTable(categoryId, numericValue, fromUnit),
    [categoryId, fromUnit, numericValue],
  );

  const swapUnits = () => {
    setFromUnit(toUnit);
    setToUnit(fromUnit);
  };

  return (
    <div className="space-y-4">
      {/* Seletor das 8 categorias */}
      <div className="rounded-2xl border border-ink bg-white p-4 shadow-hard-sm dark:border-slate-700 dark:bg-slate-900 dark:shadow-none">
        <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Categoria de Unidade
        </h2>
        <div className="flex flex-wrap gap-2">
          {UNIT_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              aria-pressed={categoryId === cat.id}
              onClick={() => handleSelectCategory(cat.id)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                categoryId === cat.id
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Conversor direto */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid items-end gap-3 md:grid-cols-[1fr_1fr_auto_1fr]">
          <div>
            <label htmlFor="uc-val" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Valor
            </label>
            <input
              id="uc-val"
              type="text"
              inputMode="decimal"
              value={rawValue}
              onChange={(e) => setRawValue(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm tabular-nums text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="uc-from" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              De
            </label>
            <select
              id="uc-from"
              value={fromUnit}
              onChange={(e) => setFromUnit(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {category.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label} ({u.symbol})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={swapUnits}
            aria-label="Inverter unidades"
            className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <ArrowLeftRight className="h-4 w-4" />
          </button>

          <div>
            <label htmlFor="uc-to" className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Para
            </label>
            <select
              id="uc-to"
              value={toUnit}
              onChange={(e) => setToUnit(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {category.units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.label} ({u.symbol})
                </option>
              ))}
            </select>
          </div>
        </div>

        {!conversion.valid && conversion.error && (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{conversion.error}</span>
          </div>
        )}

        {conversion.valid && conversion.value !== undefined && (
          <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/60 p-4 dark:border-indigo-900/60 dark:bg-indigo-950/30">
            <p className="text-xs text-slate-600 dark:text-slate-300">Resultado</p>
            <p className="mt-0.5 text-2xl font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
              {formatUnitNumber(conversion.value)}{' '}
              <span className="text-base font-medium">
                {category.units.find((u) => u.id === toUnit)?.symbol}
              </span>
            </p>
          </div>
        )}
      </div>

      {/* Tabela comparativa de todas as unidades */}
      {comparison.valid && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
            Tabela Comparativa ({category.label})
          </h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {comparison.rows.map((row) => (
              <div
                key={row.unit.id}
                className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${
                  row.unit.id === toUnit
                    ? 'border-indigo-300 bg-indigo-50/70 dark:border-indigo-800 dark:bg-indigo-950/30'
                    : 'border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950'
                }`}
              >
                <div>
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {row.unit.label}
                  </span>
                  {row.unit.group && (
                    <span className="ml-1.5 rounded bg-slate-200 px-1 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {row.unit.group}
                    </span>
                  )}
                </div>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {row.formatted} {row.unit.symbol}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
