import { useMemo, useState } from 'react';
import { CheckboxField, ChipGroup, CopyButton, Panel, SelectField, TextField, downloadTextFile } from '../../components/ui';
import {
  OUTPUT_SEPARATORS,
  SEPARATORS,
  compareLists,
  countItems,
  filterList,
  joinList,
  numberStats,
  sortList,
  splitList,
  type FilterMode,
  type OutputSeparator,
  type Separator,
  type SortMode,
} from '../../utils/list-tools';
import { locale, pick } from '../../i18n';

type Mode = 'sort' | 'filter' | 'count' | 'compare' | 'sum';

const MODES: ReadonlyArray<{ id: Mode; label: string }> = [
  { id: 'sort', label: 'Ordenar' },
  { id: 'filter', label: 'Únicos & repetidos' },
  { id: 'count', label: 'Contar' },
  { id: 'compare', label: 'Comparar 2 listas' },
  { id: 'sum', label: 'Somar números' },
];
const SORTS: ReadonlyArray<{ id: SortMode; label: string }> = [
  { id: 'az', label: 'A → Z' },
  { id: 'za', label: 'Z → A' },
  { id: 'num-asc', label: 'Menor → maior' },
  { id: 'num-desc', label: 'Maior → menor' },
  { id: 'length', label: 'Por tamanho' },
  { id: 'reverse', label: 'Inverter ordem' },
  { id: 'shuffle', label: 'Embaralhar' },
];
const FILTERS: ReadonlyArray<{ id: FilterMode; label: string }> = [
  { id: 'unique', label: 'Remover repetidos' },
  { id: 'duplicates', label: 'Só os repetidos' },
  { id: 'singles', label: 'Só os que aparecem 1 vez' },
];
type CompareView = 'both' | 'onlyA' | 'onlyB' | 'union';

const areaClass =
  'nb-prose min-h-[180px] w-full rounded-lg border border-ink bg-white p-3 font-mono text-sm text-ink dark:bg-slate-900 dark:text-slate-100';
const fmt = (n: number) => n.toLocaleString(locale(), { maximumFractionDigits: 6 });

function Output({ items, sep, custom }: { items: string[]; sep: OutputSeparator; custom: string }) {
  const text = joinList(items, sep, custom);
  return (
    <div className="space-y-2">
      <textarea readOnly value={text} className={areaClass} aria-label="Resultado" />
      <div className="flex flex-wrap items-center gap-2">
        <CopyButton text={text} />
        <button type="button" onClick={() => downloadTextFile(text, 'lista.txt')} className="nb-btn rounded-lg bg-white px-2.5 py-1 text-xs text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink">
          Baixar .txt
        </button>
        <span className="text-xs text-slate-500 dark:text-slate-400">{items.length} item(ns)</span>
      </div>
    </div>
  );
}

export default function ListTools() {
  const [mode, setMode] = useState<Mode>('sort');
  const [text, setText] = useState(() => pick('banana\nmaçã\nAbacaxi\nbanana\nuva\nMaçã\nkiwi', 'banana\napple\nPineapple\nbanana\ngrape\nApple\nkiwi'));
  const [textB, setTextB] = useState(() => pick('maçã\nmelancia\nkiwi', 'apple\nwatermelon\nkiwi'));
  const [inSep, setInSep] = useState<Separator>('auto');
  const [inCustom, setInCustom] = useState('|');
  const [outSep, setOutSep] = useState<OutputSeparator>('newline');
  const [outCustom, setOutCustom] = useState(' | ');
  const [ignoreCase, setIgnoreCase] = useState(true);
  const [sort, setSort] = useState<SortMode>('az');
  const [shuffleKey, setShuffleKey] = useState(0);
  const [filter, setFilter] = useState<FilterMode>('unique');
  const [view, setView] = useState<CompareView>('both');

  const items = useMemo(() => splitList(text, inSep, inCustom), [text, inSep, inCustom]);
  const itemsB = useMemo(() => splitList(textB, inSep, inCustom), [textB, inSep, inCustom]);
  // shuffleKey força um novo embaralhamento.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sorted = useMemo(() => sortList(items, sort, ignoreCase), [items, sort, ignoreCase, shuffleKey]);
  const filtered = useMemo(() => filterList(items, filter, ignoreCase), [items, filter, ignoreCase]);
  const counts = useMemo(() => countItems(items, ignoreCase).sort((a, b) => b.count - a.count), [items, ignoreCase]);
  const compared = useMemo(() => compareLists(items, itemsB, ignoreCase), [items, itemsB, ignoreCase]);
  const stats = useMemo(() => numberStats(items), [items]);

  const showOutputSep = mode !== 'count' && mode !== 'sum';

  return (
    <div className="space-y-4">
      <ChipGroup value={mode} onChange={setMode} options={MODES} />

      <Panel title="Lista">
        <div className={`grid gap-4 ${mode === 'compare' ? 'md:grid-cols-2' : ''}`}>
          <label className="block space-y-1.5">
            <span className="nb-label block text-xs">{mode === 'compare' ? `Lista A (${items.length})` : `Itens (${items.length})`}</span>
            <textarea value={text} onChange={(e) => setText(e.target.value)} className={areaClass} />
          </label>
          {mode === 'compare' && (
            <label className="block space-y-1.5">
              <span className="nb-label block text-xs">Lista B ({itemsB.length})</span>
              <textarea value={textB} onChange={(e) => setTextB(e.target.value)} className={areaClass} />
            </label>
          )}
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SelectField label="Itens separados por" value={inSep} onChange={setInSep} options={SEPARATORS} />
          {inSep === 'custom' && <TextField label="Separador de entrada" value={inCustom} onChange={setInCustom} />}
          {showOutputSep && <SelectField label="Resultado separado por" value={outSep} onChange={setOutSep} options={OUTPUT_SEPARATORS} />}
          {showOutputSep && outSep === 'custom' && <TextField label="Separador de saída" value={outCustom} onChange={setOutCustom} />}
          {mode !== 'sum' && (
            <div className="flex items-end pb-1">
              <CheckboxField label="Ignorar maiúsculas e acentos" checked={ignoreCase} onChange={setIgnoreCase} />
            </div>
          )}
        </div>
      </Panel>

      {mode === 'sort' && (
        <Panel title="Ordenado">
          <ChipGroup value={sort} onChange={(v) => { setSort(v); if (v === 'shuffle') setShuffleKey((k) => k + 1); }} options={SORTS} />
          {sort === 'shuffle' && (
            <button type="button" onClick={() => setShuffleKey((k) => k + 1)} className="nb-btn mt-3 rounded-lg bg-white px-3 py-1.5 text-xs text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink">
              Embaralhar de novo
            </button>
          )}
          <div className="mt-4">
            <Output items={sorted} sep={outSep} custom={outCustom} />
          </div>
        </Panel>
      )}

      {mode === 'filter' && (
        <Panel title="Resultado">
          <ChipGroup value={filter} onChange={setFilter} options={FILTERS} />
          <div className="mt-4">
            <Output items={filtered} sep={outSep} custom={outCustom} />
          </div>
        </Panel>
      )}

      {mode === 'count' && (
        <Panel title={`${counts.length} item(ns) diferentes em ${items.length}`}>
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-1.5 pr-3">Item</th>
                  <th className="py-1.5 pr-3 text-right">Vezes</th>
                  <th className="py-1.5 text-right">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {counts.map((c) => (
                  <tr key={c.item}>
                    <td className="nb-prose py-1.5 pr-3 text-ink dark:text-slate-100">{c.item}</td>
                    <td className="py-1.5 pr-3 text-right font-semibold tabular-nums">{c.count}</td>
                    <td className="py-1.5 text-right tabular-nums text-slate-500">{fmt((c.count / items.length) * 100)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3">
            <CopyButton text={counts.map((c) => `${c.item}\t${c.count}`).join('\n')} label="Copiar tabela" />
          </div>
        </Panel>
      )}

      {mode === 'compare' && (
        <Panel title="Comparação">
          <ChipGroup
            value={view}
            onChange={setView}
            options={[
              { id: 'both', label: `Nas duas (${compared.both.length})` },
              { id: 'onlyA', label: `Só na A (${compared.onlyA.length})` },
              { id: 'onlyB', label: `Só na B (${compared.onlyB.length})` },
              { id: 'union', label: `Todas sem repetir (${compared.union.length})` },
            ]}
          />
          <div className="mt-4">
            <Output items={compared[view]} sep={outSep} custom={outCustom} />
          </div>
        </Panel>
      )}

      {mode === 'sum' && (
        <Panel title="Números">
          {stats ? (
            <>
              <dl className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  ['Soma', stats.sum],
                  ['Média', stats.mean],
                  ['Mediana', stats.median],
                  ['Menor', stats.min],
                  ['Maior', stats.max],
                  ['Quantidade', stats.count],
                ].map(([label, value]) => (
                  <div key={label} className="nb-card p-3">
                    <dt className="text-xs font-semibold text-slate-500 dark:text-slate-400">{label}</dt>
                    <dd className="mt-1 text-xl font-bold tabular-nums text-ink dark:text-slate-100">{fmt(value as number)}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <CopyButton text={String(stats.sum)} label="Copiar soma" />
                {stats.ignored > 0 && <span className="text-xs text-slate-500 dark:text-slate-400">{stats.ignored} item(ns) sem número foram ignorados.</span>}
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-600 dark:text-slate-400">Nenhum número na lista. Aceita 1.234,56, 1,234.56, R$ 10,50 e números negativos.</p>
          )}
        </Panel>
      )}
    </div>
  );
}
