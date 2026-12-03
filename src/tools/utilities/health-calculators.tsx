import { useEffect, useState } from 'react';
import { ChipGroup, ErrorNote, NumberField, Panel, SelectField, TextField } from '../../components/ui';
import { StatCard, StatGrid, num } from '../../components/calc-ui';
import { ACTIVITY_LEVELS, ageOn, BMI_CLASSES, bmi, calories, formatClock, paceFrom, parseClock, RACES, riegel, type Sex } from '../../utils/health-costs';
import { formatBr } from '../../utils/dates';

type View = 'bmi' | 'calories' | 'age' | 'pace';

function attempt<T>(fn: () => T): { value: T | null; error: string | null } {
  try {
    return { value: fn(), error: null };
  } catch (e) {
    return { value: null, error: e instanceof Error ? e.message : 'Valores inválidos.' };
  }
}

const kcal = (v: number) => `${Math.round(v).toLocaleString('pt-BR')} kcal`;

function BmiView() {
  const [weight, setWeight] = useState(70);
  const [height, setHeight] = useState(175);
  const r = attempt(() => bmi(weight, height));
  return (
    <Panel title="IMC (índice de massa corporal)">
      <div className="grid max-w-md gap-3 sm:grid-cols-2">
        <NumberField label="Peso (kg)" value={weight} min={1} step={0.1} onChange={setWeight} />
        <NumberField label="Altura (cm)" value={height} min={50} onChange={setHeight} />
      </div>
      <ErrorNote message={r.error} />
      {r.value && (
        <>
          <StatGrid>
            <StatCard label="IMC" value={num(r.value.bmi, 1)} highlight />
            <StatCard label="Classificação (OMS)" value={r.value.category} />
            <StatCard label="Peso saudável para a altura" value={`${num(r.value.healthyMin, 1)} a ${num(r.value.healthyMax, 1)} kg`} />
          </StatGrid>
          <div className="mt-4 grid grid-cols-6 overflow-hidden rounded-lg text-center text-[11px]">
            {BMI_CLASSES.map(([limit, label], i) => {
              const from = i === 0 ? 0 : BMI_CLASSES[i - 1][0];
              const active = r.value!.bmi >= from && r.value!.bmi < limit;
              const colors = ['bg-sky-200', 'bg-emerald-200', 'bg-amber-200', 'bg-orange-300', 'bg-rose-300', 'bg-rose-400'];
              return (
                <div key={label} className={`${colors[i]} px-1 py-2 text-slate-900 ${active ? 'font-bold ring-2 ring-inset ring-ink' : 'opacity-70'}`}>
                  <div>{label}</div>
                  <div>{i === 0 ? '< 18,5' : limit === Infinity ? '≥ 40' : `${num(from, 1)}–${num(limit - 0.1, 1)}`}</div>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-xs text-slate-500">O IMC não distingue músculo de gordura e não vale para crianças, gestantes e idosos sem ajuste. Use como referência, não como diagnóstico.</p>
        </>
      )}
    </Panel>
  );
}

function CaloriesView() {
  const [sex, setSex] = useState<Sex>('f');
  const [weight, setWeight] = useState(65);
  const [height, setHeight] = useState(165);
  const [age, setAge] = useState(30);
  const [activity, setActivity] = useState('light');
  const factor = ACTIVITY_LEVELS.find((a) => a.id === activity)?.factor ?? 1.2;
  const r = attempt(() => calories(sex, weight, height, age, factor));
  return (
    <Panel title="Gasto calórico diário">
      <div className="grid gap-3 sm:grid-cols-4">
        <SelectField label="Sexo biológico" value={sex} onChange={setSex} options={[{ id: 'f', label: 'Feminino' }, { id: 'm', label: 'Masculino' }]} />
        <NumberField label="Peso (kg)" value={weight} min={1} step={0.1} onChange={setWeight} />
        <NumberField label="Altura (cm)" value={height} min={50} onChange={setHeight} />
        <NumberField label="Idade" value={age} min={1} onChange={setAge} />
      </div>
      <div className="mt-3 max-w-md">
        <SelectField label="Nível de atividade" value={activity} onChange={setActivity} options={ACTIVITY_LEVELS.map((a) => ({ id: a.id, label: a.label }))} />
      </div>
      <ErrorNote message={r.error} />
      {r.value && (
        <>
          <StatGrid cols={4}>
            <StatCard label="Metabolismo basal (repouso)" value={kcal(r.value.bmr)} />
            <StatCard label="Gasto diário estimado" value={kcal(r.value.tdee)} highlight />
            <StatCard label="Para perder ~0,5 kg/semana" value={kcal(r.value.lose)} />
            <StatCard label="Para ganhar massa" value={kcal(r.value.gain)} />
          </StatGrid>
          <p className="mt-3 text-sm text-slate-700 dark:text-slate-300">Água sugerida: cerca de {num(r.value.waterMl / 1000, 1)} litros por dia (35 ml por kg).</p>
          <p className="mt-2 text-xs text-slate-500">Fórmula de Mifflin–St Jeor. É uma estimativa; para dietas, procure um nutricionista.</p>
        </>
      )}
    </Panel>
  );
}

function AgeView() {
  const [birth, setBirth] = useState('1990-05-20');
  const [ref, setRef] = useState('');
  useEffect(() => {
    const d = new Date();
    setRef(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  }, []);
  const r = ref ? attempt(() => ageOn(birth, ref)) : { value: null, error: null };
  const dateInput = (label: string, value: string, onChange: (v: string) => void) => (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">{label}</span>
      <input type="date" value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100" />
    </label>
  );
  return (
    <Panel title="Calculadora de idade">
      <div className="grid max-w-md gap-3 sm:grid-cols-2">
        {dateInput('Data de nascimento', birth, setBirth)}
        {dateInput('Na data (hoje por padrão)', ref, setRef)}
      </div>
      <ErrorNote message={r.error} />
      {r.value && (
        <>
          <StatGrid>
            <StatCard label="Idade" value={`${r.value.years} anos`} highlight hint={`${r.value.months} mês(es) e ${r.value.days} dia(s)`} />
            <StatCard label="Próximo aniversário" value={r.value.daysToBirthday === 0 ? 'Hoje! 🎉' : `em ${r.value.daysToBirthday} dia(s)`} hint={`${formatBr(r.value.nextBirthday)}, faz ${r.value.nextAge} anos`} />
            <StatCard label="Nasceu numa" value={r.value.bornWeekday} />
          </StatGrid>
          <StatGrid>
            <StatCard label="Meses vividos" value={r.value.totalMonths.toLocaleString('pt-BR')} />
            <StatCard label="Semanas vividas" value={r.value.totalWeeks.toLocaleString('pt-BR')} />
            <StatCard label="Dias vividos" value={r.value.totalDays.toLocaleString('pt-BR')} />
          </StatGrid>
        </>
      )}
    </Panel>
  );
}

function PaceView() {
  const [time, setTime] = useState('25:00');
  const [distance, setDistance] = useState(5);
  const [targetPace, setTargetPace] = useState('5:30');
  const r = attempt(() => {
    const secs = parseClock(time);
    return { ...paceFrom(secs, distance), secs };
  });
  const tp = attempt(() => parseClock(targetPace));
  return (
    <>
      <Panel title="Ritmo de corrida">
        <div className="grid max-w-md gap-3 sm:grid-cols-2">
          <TextField label="Tempo (mm:ss ou hh:mm:ss)" value={time} onChange={setTime} />
          <NumberField label="Distância (km)" value={distance} min={0.1} step={0.1} onChange={setDistance} />
        </div>
        <ErrorNote message={r.error} />
        {r.value && (
          <>
            <StatGrid>
              <StatCard label="Ritmo (pace)" value={`${formatClock(r.value.paceSeconds)} /km`} highlight />
              <StatCard label="Velocidade média" value={`${num(r.value.speedKmh, 2)} km/h`} />
              <StatCard label="Ritmo por milha" value={`${formatClock(r.value.paceSeconds * 1.609344)} /mi`} />
            </StatGrid>
            <p className="mb-2 mt-4 text-xs font-medium text-slate-500">Previsão para outras provas (fórmula de Riegel)</p>
            <div className="grid gap-2 sm:grid-cols-5">
              {RACES.map(([label, km]) => {
                const t = riegel(r.value!.secs, distance, km);
                return (
                  <div key={label} className="rounded-lg bg-slate-50 p-2 text-center dark:bg-slate-800">
                    <p className="text-xs text-slate-500">{label}</p>
                    <p className="font-mono text-sm font-semibold">{formatClock(t)}</p>
                    <p className="font-mono text-[11px] text-slate-500">{formatClock(t / km)}/km</p>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </Panel>
      <Panel title="Quanto tempo vou levar?">
        <div className="max-w-xs">
          <TextField label="Ritmo alvo (min:s por km)" value={targetPace} onChange={setTargetPace} />
        </div>
        <ErrorNote message={tp.error} />
        {tp.value !== null && (
          <div className="mt-3 grid gap-2 sm:grid-cols-5">
            {RACES.map(([label, km]) => (
              <div key={label} className="rounded-lg bg-slate-50 p-2 text-center dark:bg-slate-800">
                <p className="text-xs text-slate-500">{label}</p>
                <p className="font-mono text-sm font-semibold">{formatClock(tp.value! * km)}</p>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </>
  );
}

export default function HealthCalculators() {
  const [view, setView] = useState<View>('bmi');
  return (
    <div className="space-y-4">
      <ChipGroup
        value={view}
        onChange={setView}
        options={[
          { id: 'bmi', label: 'IMC' },
          { id: 'calories', label: 'Calorias' },
          { id: 'age', label: 'Idade' },
          { id: 'pace', label: 'Ritmo de corrida' },
        ]}
      />
      {view === 'bmi' && <BmiView />}
      {view === 'calories' && <CaloriesView />}
      {view === 'age' && <AgeView />}
      {view === 'pace' && <PaceView />}
    </div>
  );
}
