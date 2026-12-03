import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { ActionButton, CheckboxField, ChipGroup, ErrorNote, NumberField, Panel, SelectField, TextField } from '../../components/ui';
import { StatCard, StatGrid, brl, num } from '../../components/calc-ui';
import { APPLIANCES, energyCost, ethanolOrGasoline, fuelTrip, splitBill } from '../../utils/health-costs';
import { UNITS, comparePrices, type PackOption, type UnitId } from '../../utils/everyday-math';

type View = 'fuel' | 'energy' | 'bill' | 'unit';

function attempt<T>(fn: () => T): { value: T | null; error: string | null } {
  try {
    return { value: fn(), error: null };
  } catch (e) {
    return { value: null, error: e instanceof Error ? e.message : 'Valores inválidos.' };
  }
}

function FuelView() {
  const [distance, setDistance] = useState(430);
  const [kmL, setKmL] = useState(12);
  const [price, setPrice] = useState(6.19);
  const [roundTrip, setRoundTrip] = useState(true);
  const [people, setPeople] = useState(1);
  const [ethanol, setEthanol] = useState(4.29);
  const [gas, setGas] = useState(6.19);
  const [ethKmL, setEthKmL] = useState(0);
  const [gasKmL, setGasKmL] = useState(0);
  const trip = attempt(() => fuelTrip(distance, kmL, price, roundTrip, people));
  const cmp = attempt(() => ethanolOrGasoline(ethanol, gas, ethKmL || undefined, gasKmL || undefined));
  return (
    <>
      <Panel title="Custo da viagem">
        <div className="grid gap-3 sm:grid-cols-4">
          <NumberField label="Distância (km, só ida)" value={distance} min={0} onChange={setDistance} />
          <NumberField label="Consumo (km/l)" value={kmL} min={0.1} step={0.1} onChange={setKmL} />
          <NumberField label="Preço do litro (R$)" value={price} min={0} step={0.01} onChange={setPrice} />
          <NumberField label="Pessoas dividindo" value={people} min={1} onChange={setPeople} />
        </div>
        <div className="mt-3">
          <CheckboxField label="Ida e volta" checked={roundTrip} onChange={setRoundTrip} />
        </div>
        <ErrorNote message={trip.error} />
        {trip.value && (
          <StatGrid cols={4}>
            <StatCard label="Combustível" value={`${num(trip.value.liters, 1)} L`} />
            <StatCard label="Custo total" value={brl(trip.value.cost)} highlight />
            <StatCard label="Por pessoa" value={brl(trip.value.perPerson)} />
            <StatCard label="Custo por km" value={brl(trip.value.costPerKm)} />
          </StatGrid>
        )}
      </Panel>
      <Panel title="Etanol ou gasolina?">
        <div className="grid gap-3 sm:grid-cols-4">
          <NumberField label="Etanol (R$/l)" value={ethanol} min={0} step={0.01} onChange={setEthanol} />
          <NumberField label="Gasolina (R$/l)" value={gas} min={0} step={0.01} onChange={setGas} />
          <NumberField label="Consumo com etanol (opcional)" value={ethKmL} min={0} step={0.1} onChange={setEthKmL} />
          <NumberField label="Consumo com gasolina (opcional)" value={gasKmL} min={0} step={0.1} onChange={setGasKmL} />
        </div>
        <ErrorNote message={cmp.error} />
        {cmp.value && (
          <div className="mt-4 rounded-lg border border-slate-200 p-4 dark:border-slate-700">
            <p className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {cmp.value.best === 'empate' ? 'Tanto faz: o custo é o mesmo.' : `Abasteça com ${cmp.value.best}.`}
            </p>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              O etanol custa {num(cmp.value.ratio * 100, 1)}% da gasolina; compensa até {num(cmp.value.threshold * 100, 1)}%
              {cmp.value.ethanolPerKm !== undefined ? ` (pelo consumo do seu carro: etanol ${brl(cmp.value.ethanolPerKm)}/km, gasolina ${brl(cmp.value.gasPerKm!)}/km).` : ' (regra geral dos 70%).'}
            </p>
          </div>
        )}
      </Panel>
    </>
  );
}

interface Device {
  id: number;
  label: string;
  watts: number;
  hours: number;
  qty: number;
}

function EnergyView() {
  const [tariff, setTariff] = useState(0.95);
  const [days, setDays] = useState(30);
  const [devices, setDevices] = useState<Device[]>([
    { id: 1, label: 'Chuveiro elétrico', watts: 5500, hours: 0.5, qty: 1 },
    { id: 2, label: 'Geladeira (média)', watts: 150, hours: 10, qty: 1 },
  ]);
  const [preset, setPreset] = useState(APPLIANCES[1].label);
  const update = (id: number, patch: Partial<Device>) => setDevices((d) => d.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const add = () => {
    const a = APPLIANCES.find((x) => x.label === preset) ?? APPLIANCES[0];
    setDevices((d) => [...d, { id: Date.now(), label: a.label, watts: a.watts, hours: a.hours, qty: 1 }]);
  };
  const rows = devices.map((d) => ({ d, r: attempt(() => energyCost(d.watts, d.hours, days, tariff, d.qty)) }));
  const totalKwh = rows.reduce((s, x) => s + (x.r.value?.kwhMonth ?? 0), 0);
  const totalCost = rows.reduce((s, x) => s + (x.r.value?.costMonth ?? 0), 0);
  return (
    <Panel title="Consumo de energia">
      <div className="grid max-w-md gap-3 sm:grid-cols-2">
        <NumberField label="Tarifa (R$ por kWh, com impostos)" value={tariff} min={0} step={0.01} onChange={setTariff} />
        <NumberField label="Dias de uso no mês" value={days} min={1} max={31} onChange={setDays} />
      </div>
      <div className="mt-4 space-y-2">
        {rows.map(({ d, r }) => (
          <div key={d.id} className="grid items-end gap-2 sm:grid-cols-[1fr_100px_90px_70px_120px_auto]">
            <TextField label="Aparelho" value={d.label} onChange={(v) => update(d.id, { label: v })} />
            <NumberField label="Potência (W)" value={d.watts} min={0} onChange={(v) => update(d.id, { watts: v })} />
            <NumberField label="Horas/dia" value={d.hours} min={0} max={24} step={0.1} onChange={(v) => update(d.id, { hours: v })} />
            <NumberField label="Qtd." value={d.qty} min={1} onChange={(v) => update(d.id, { qty: v })} />
            <div className="pb-2 text-right text-sm">
              <span className="block font-semibold tabular-nums">{r.value ? brl(r.value.costMonth) : '—'}</span>
              <span className="text-xs text-slate-500">{r.value ? `${num(r.value.kwhMonth, 1)} kWh/mês` : ''}</span>
            </div>
            <button type="button" aria-label={`Remover ${d.label}`} onClick={() => setDevices((x) => x.filter((y) => y.id !== d.id))} className="mb-2 rounded p-1.5 text-slate-500 hover:text-rose-600">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <div className="w-72">
          <SelectField label="Adicionar aparelho comum" value={preset} onChange={setPreset} options={APPLIANCES.map((a) => ({ id: a.label, label: `${a.label} (${a.watts} W)` }))} />
        </div>
        <ActionButton variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={add}>
          Adicionar
        </ActionButton>
      </div>
      <StatGrid>
        <StatCard label="Consumo no mês" value={`${num(totalKwh, 1)} kWh`} />
        <StatCard label="Custo no mês" value={brl(totalCost)} highlight />
        <StatCard label="Custo no ano" value={brl(totalCost * 12)} />
      </StatGrid>
      <p className="mt-3 text-xs text-slate-500">A potência vem na etiqueta do aparelho. Os valores pré-preenchidos são médias; bandeiras tarifárias mudam a tarifa ao longo do ano.</p>
    </Panel>
  );
}

function BillView() {
  const [total, setTotal] = useState(286.4);
  const [people, setPeople] = useState(4);
  const [service, setService] = useState(10);
  const [couvert, setCouvert] = useState(0);
  const [roundTo, setRoundTo] = useState<'0.01' | '1' | '5'>('1');
  const r = attempt(() => splitBill(total, people, service, couvert, Number(roundTo)));
  return (
    <Panel title="Dividir a conta">
      <div className="grid gap-3 sm:grid-cols-4">
        <NumberField label="Valor consumido (R$)" value={total} min={0} step={0.01} onChange={setTotal} />
        <NumberField label="Pessoas" value={people} min={1} onChange={setPeople} />
        <NumberField label="Serviço / gorjeta (%)" value={service} min={0} max={100} onChange={setService} />
        <NumberField label="Couvert por pessoa (R$)" value={couvert} min={0} step={0.5} onChange={setCouvert} />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {[0, 10, 12, 15, 20].map((p) => (
          <button key={p} type="button" onClick={() => setService(p)} className={`rounded-lg border px-2.5 py-1 text-xs ${service === p ? 'border-ink bg-ink text-white dark:border-lime dark:bg-lime dark:text-ink' : 'border-slate-300 hover:bg-lime hover:text-ink dark:border-slate-600'}`}>
            {p}%
          </button>
        ))}
        <div className="ml-auto w-52">
          <SelectField label="Arredondar por pessoa" value={roundTo} onChange={setRoundTo} options={[{ id: '0.01', label: 'Centavos exatos' }, { id: '1', label: 'Real inteiro acima' }, { id: '5', label: 'Múltiplo de R$ 5' }]} />
        </div>
      </div>
      <ErrorNote message={r.error} />
      {r.value && (
        <>
          <StatGrid cols={4}>
            <StatCard label="Serviço" value={brl(r.value.service)} />
            <StatCard label="Total com serviço" value={brl(r.value.total)} />
            <StatCard label="Por pessoa (exato)" value={brl(r.value.perPerson)} />
            <StatCard label="Cada um paga" value={brl(r.value.perPersonRounded)} highlight hint={r.value.leftover > 0.004 ? `sobra ${brl(r.value.leftover)} (gorjeta extra)` : undefined} />
          </StatGrid>
        </>
      )}
    </Panel>
  );
}

let packId = 0;
type PackRow = PackOption & { id: number };
const pack = (label: string, price: number, amount: number, unit: UnitId, packs = 1): PackRow => ({ id: ++packId, label, price, amount, unit, packs });

const BASE_LABEL: Record<string, string> = { kg: 'kg', l: 'litro', un: 'unidade', m: 'metro', folha: 'folha/rolo' };

function UnitPriceView() {
  const [rows, setRows] = useState<PackRow[]>(() => [pack('Embalagem pequena', 7.49, 500, 'g'), pack('Embalagem grande', 12.9, 1, 'kg'), pack('Leve 3 pague 2', 14.98, 500, 'g', 3)]);
  const update = (id: number, patch: Partial<PackRow>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const r = attempt(() => comparePrices(rows));
  const byId = new Map(r.value?.map((x, i) => [rows.filter((o) => o.price > 0 && o.amount > 0 && o.packs > 0)[i]?.id, x]) ?? []);
  const best = r.value?.find((x) => x.best);
  return (
    <Panel title="Qual embalagem compensa?">
      <div className="space-y-2">
        {rows.map((o) => {
          const res = byId.get(o.id);
          return (
            <div key={o.id} className={`grid items-end gap-2 rounded-lg p-2 sm:grid-cols-[1fr_7rem_6rem_8rem_5rem_9rem_auto] ${res?.best ? 'bg-lime/40 dark:bg-lime/10' : ''}`}>
              <TextField label="Produto" value={o.label} onChange={(v) => update(o.id, { label: v })} />
              <NumberField label="Preço (R$)" value={o.price} min={0} step={0.01} onChange={(v) => update(o.id, { price: v })} />
              <NumberField label="Quantidade" value={o.amount} min={0} step={0.1} onChange={(v) => update(o.id, { amount: v })} />
              <SelectField label="Unidade" value={o.unit} onChange={(v) => update(o.id, { unit: v })} options={UNITS.map((u) => ({ id: u.id, label: u.label }))} />
              <NumberField label="Embalagens" value={o.packs} min={1} onChange={(v) => update(o.id, { packs: v })} />
              <div className="pb-2 text-sm tabular-nums">
                {res ? (
                  <>
                    <strong>{brl(res.perBase)}</strong>/{BASE_LABEL[res.base]}
                    <span className="block text-xs text-slate-500">{res.best ? 'mais barato' : `+${num(res.overBest, 1)}%`}</span>
                  </>
                ) : (
                  '—'
                )}
              </div>
              <button type="button" aria-label={`Remover ${o.label}`} onClick={() => setRows((rs) => rs.filter((x) => x.id !== o.id))} className="mb-1 rounded p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
      <div className="mt-3">
        <ActionButton variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => setRows((rs) => [...rs, pack(`Opção ${rs.length + 1}`, 0, 1, rs[0]?.unit ?? 'un')])}>
          Adicionar opção
        </ActionButton>
      </div>
      <ErrorNote message={r.error} />
      {best && r.value && r.value.length > 1 && (
        <p className="mt-4 text-lg font-bold text-slate-900 dark:text-slate-100">
          Compensa: {best.label} ({brl(best.perBase)} por {BASE_LABEL[best.base]}).
        </p>
      )}
      <p className="mt-1 text-xs text-slate-500">Em promoções do tipo leve 3 pague 2, informe o preço total pago e o número de embalagens.</p>
    </Panel>
  );
}

export default function EverydayCosts() {
  const [view, setView] = useState<View>('fuel');
  return (
    <div className="space-y-4">
      <ChipGroup
        value={view}
        onChange={setView}
        options={[
          { id: 'fuel', label: 'Combustível' },
          { id: 'energy', label: 'Energia elétrica' },
          { id: 'bill', label: 'Dividir conta' },
          { id: 'unit', label: 'Preço por unidade' },
        ]}
      />
      {view === 'fuel' && <FuelView />}
      {view === 'energy' && <EnergyView />}
      {view === 'bill' && <BillView />}
      {view === 'unit' && <UnitPriceView />}
    </div>
  );
}
