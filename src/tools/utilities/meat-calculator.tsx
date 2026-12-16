import { useState } from 'react';
import { ChipGroup, CopyButton, DataTable, ErrorNote, NumberField, Panel } from '../../components/ui';
import { StatCard, StatGrid, brl, num } from '../../components/calc-ui';
import { APPETITE_FACTOR, GRAMS_PER_PERSON, MEATS, calcMeat, shoppingList, type Appetite, type MeatChoice, type MeatId } from '../../utils/meat-calc';

const APPETITES: ReadonlyArray<{ id: Appetite; label: string }> = [
  { id: 'leve', label: 'Comem pouco' },
  { id: 'normal', label: 'Normal' },
  { id: 'alto', label: 'Comem muito' },
];

const DEFAULT_SHARES: Partial<Record<MeatId, number>> = { bovina: 50, linguica: 20, frango: 15, suina: 15 };

function attempt<T>(fn: () => T): { value: T | null; error: string | null } {
  try {
    return { value: fn(), error: null };
  } catch (e) {
    return { value: null, error: e instanceof Error ? e.message : 'Valores inválidos.' };
  }
}

export default function MeatCalculator() {
  const [men, setMen] = useState(6);
  const [women, setWomen] = useState(6);
  const [kids, setKids] = useState(3);
  const [appetite, setAppetite] = useState<Appetite>('normal');
  const [meats, setMeats] = useState<MeatChoice[]>(() => MEATS.map((m) => ({ id: m.id, share: DEFAULT_SHARES[m.id] ?? 0, pricePerKg: 0 })));

  const update = (id: MeatId, patch: Partial<MeatChoice>) => setMeats((list) => list.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  const r = attempt(() => calcMeat({ men, women, kids, appetite, meats }));
  const totalShare = meats.reduce((s, m) => s + (m.share > 0 ? m.share : 0), 0);

  return (
    <>
      <Panel title="Quem vai comer">
        <div className="grid gap-3 sm:grid-cols-3">
          <NumberField label="Homens" value={men} min={0} onChange={setMen} />
          <NumberField label="Mulheres" value={women} min={0} onChange={setWomen} />
          <NumberField label="Crianças" value={kids} min={0} onChange={setKids} />
        </div>
        <div className="mt-4">
          <span className="nb-label mb-1 block">Apetite do grupo</span>
          <ChipGroup value={appetite} onChange={setAppetite} options={APPETITES} />
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Base por pessoa: {GRAMS_PER_PERSON.men} g por homem, {GRAMS_PER_PERSON.women} g por mulher e {GRAMS_PER_PERSON.kids} g por criança
          {APPETITE_FACTOR[appetite] !== 1 ? ` (× ${num(APPETITE_FACTOR[appetite], 2)} pelo apetite)` : ''}. Se tiver muitos acompanhamentos, escolha “Comem pouco”.
        </p>
      </Panel>

      <Panel title="Tipos de carne">
        <p className="mb-3 text-xs text-slate-500">
          Dê uma parte (em %) para cada carne que vai ter; deixe 0 nas que não vão. As partes não precisam somar 100: a conta usa a proporção. O preço do kg é opcional e serve para estimar o gasto.
        </p>
        <div className="space-y-2">
          {MEATS.map((type) => {
            const m = meats.find((x) => x.id === type.id)!;
            const pct = totalShare > 0 && m.share > 0 ? Math.round((m.share / totalShare) * 100) : 0;
            return (
              <div key={type.id} className={`grid items-end gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)] ${m.share > 0 ? 'border-slate-400 dark:border-slate-500' : 'border-slate-200 opacity-70 dark:border-slate-700'}`}>
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{type.label}</p>
                  <p className="text-xs text-slate-500">
                    {type.hint}
                    {type.buyFactor > 1 ? `${type.hint ? ' · ' : ''}compra ${num((type.buyFactor - 1) * 100, 0)}% a mais pelo osso e pela perda no fogo` : ''}
                    {pct > 0 ? ` · ${pct}% da carne` : ''}
                  </p>
                </div>
                <NumberField label="Parte (%)" value={m.share} min={0} onChange={(v) => update(type.id, { share: v })} />
                <NumberField label="Preço do kg (R$)" value={m.pricePerKg} min={0} step={0.01} onChange={(v) => update(type.id, { pricePerKg: v })} />
              </div>
            );
          })}
        </div>
      </Panel>

      <Panel title="Quanto comprar">
        <ErrorNote message={r.error} />
        {r.value && (
          <>
            <StatGrid cols={4}>
              <StatCard label="Carne crua a comprar" value={`${num(r.value.buyKg, 1)} kg`} highlight hint={`${r.value.people} pessoa(s)`} />
              <StatCard label="Por pessoa" value={`${num((r.value.buyKg / r.value.people) * 1000, 0)} g`} hint={`${num(r.value.eatenKg, 1)} kg de carne pronta no total`} />
              <StatCard label="Carvão" value={`${r.value.charcoalKg} kg`} hint="Cerca de 1 kg por kg de carne" />
              <StatCard
                label="Gasto estimado"
                value={r.value.cost !== null ? brl(r.value.cost) : '—'}
                hint={r.value.cost === null ? 'Informe o preço do kg' : r.value.costPartial ? 'Faltam preços de algumas carnes' : `${brl(r.value.cost / r.value.people)} por pessoa`}
              />
            </StatGrid>
            <div className="mt-4">
              <DataTable
                headers={['Carne', 'Parte', 'Comprar', 'Gasto']}
                rows={r.value.lines.map((l) => [l.label, `${num(l.fraction * 100, 0)}%`, `${num(l.buyKg, 1)} kg`, l.cost !== null ? brl(l.cost) : '—'])}
              />
            </div>
            <div className="mt-3 flex gap-2">
              <CopyButton text={shoppingList(r.value)} label="Copiar lista de compras" />
            </div>
          </>
        )}
      </Panel>
    </>
  );
}
