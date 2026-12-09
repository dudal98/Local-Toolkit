import { useEffect, useState } from 'react';
import { ChipGroup, ErrorNote, NumberField, Panel, RangeField, SelectField, TextField } from '../../components/ui';
import { StatCard, StatGrid, num } from '../../components/calc-ui';
import { ACTIVITY_LEVELS, ageOn, BMI_CLASSES, bmi, calories, formatClock, GOALS, MACRO_STYLES, macroPlan, paceFrom, parseClock, RACES, riegel, type Goal, type MacroPlan, type Sex } from '../../utils/health-costs';
import { formatBr } from '../../utils/dates';
import { locale, pick, tx } from '../../i18n';

type View = 'bmi' | 'calories' | 'age' | 'pace';

function attempt<T>(fn: () => T): { value: T | null; error: string | null } {
  try {
    return { value: fn(), error: null };
  } catch (e) {
    return { value: null, error: e instanceof Error ? e.message : 'Valores inválidos.' };
  }
}

const kcal = (v: number) => `${Math.round(v).toLocaleString(locale())} kcal`;

function BmiView() {
  const [weight, setWeight] = useState(70);
  const [height, setHeight] = useState(175);
  const r = attempt(() => bmi(weight, height));
  return (
    <Panel title="IMC (índice de massa corporal)">
      <div className="grid max-w-xl items-end gap-3 sm:grid-cols-2">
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
      {r.value && <MacrosPanel tdee={r.value.tdee} weight={weight} />}
    </Panel>
  );
}

const MACRO_COLORS = { protein: '#6366f1', carbs: '#f59e0b', fat: '#10b981' } as const;

function MacrosPanel({ tdee, weight }: { tdee: number; weight: number }) {
  const [goal, setGoal] = useState<Goal>('maintain');
  const [protein, setProtein] = useState(1.6);
  const [style, setStyle] = useState('balanced');
  const [fat, setFat] = useState(25);
  const [meals, setMeals] = useState(4);
  const g = GOALS.find((x) => x.id === goal)!;
  const pickGoal = (id: Goal) => {
    setGoal(id);
    setProtein(GOALS.find((x) => x.id === id)!.proteinPerKg);
  };
  const pickStyle = (id: string) => {
    setStyle(id);
    setFat(MACRO_STYLES.find((x) => x.id === id)!.fatPercent);
  };
  const m = attempt(() => macroPlan(Math.max(1, tdee + g.deltaKcal), weight, protein, fat));
  const rows: Array<{ key: keyof typeof MACRO_COLORS; label: string; part: MacroPlan['protein'] }> = m.value
    ? [
        { key: 'protein', label: 'Proteína', part: m.value.protein },
        { key: 'carbs', label: 'Carboidrato', part: m.value.carbs },
        { key: 'fat', label: 'Gordura', part: m.value.fat },
      ]
    : [];
  const perMeal = Math.max(1, Math.round(meals) || 1);
  return (
    <div className="mt-6 border-t border-slate-200 pt-4 dark:border-slate-700">
      <h3 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-100">Macronutrientes</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectField label="Objetivo" value={goal} onChange={pickGoal} options={GOALS.map((x) => ({ id: x.id, label: x.label }))} />
        <SelectField
          label="Distribuição"
          value={MACRO_STYLES.some((x) => x.id === style && x.fatPercent === fat) ? style : 'custom'}
          onChange={(id) => id !== 'custom' && pickStyle(id)}
          options={[...MACRO_STYLES.map((x) => ({ id: x.id, label: `${x.label} (${x.fatPercent}% de gordura)` })), { id: 'custom', label: 'Personalizada' }]}
        />
        <RangeField label="Proteína por kg de peso" value={protein} min={0.8} max={3} step={0.1} unit=" g/kg" onChange={setProtein} />
        <RangeField label="Gordura" value={fat} min={10} max={60} unit="% das calorias" onChange={setFat} />
        <NumberField label="Refeições por dia" value={meals} min={1} max={8} onChange={setMeals} />
      </div>
      <ErrorNote message={m.error} />
      {m.value && (
        <>
          <p className="mt-4 text-sm text-slate-700 dark:text-slate-300">
            Meta: <strong>{kcal(m.value.kcal)}</strong> por dia.
          </p>
          <div className="mt-2 flex h-3 overflow-hidden rounded-full" role="img" aria-label="Divisão das calorias entre os macronutrientes">
            {rows.map((r) => (
              <span key={r.key} style={{ width: `${r.part.percent}%`, background: MACRO_COLORS[r.key] }} />
            ))}
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate-500">
                <tr>
                  <th className="py-1 pr-3 font-medium">Macro</th>
                  <th className="py-1 pr-3 text-right font-medium">Gramas/dia</th>
                  <th className="py-1 pr-3 text-right font-medium">Calorias</th>
                  <th className="py-1 pr-3 text-right font-medium">% do dia</th>
                  <th className="py-1 text-right font-medium">Por refeição</th>
                </tr>
              </thead>
              <tbody className="tabular-nums text-slate-800 dark:text-slate-100">
                {rows.map((r) => (
                  <tr key={r.key} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="py-1.5 pr-3">
                      <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: MACRO_COLORS[r.key] }} />
                      {r.label}
                    </td>
                    <td className="py-1.5 pr-3 text-right font-semibold">{Math.round(r.part.grams)} g</td>
                    <td className="py-1.5 pr-3 text-right">{kcal(r.part.kcal)}</td>
                    <td className="py-1.5 pr-3 text-right">{Math.round(r.part.percent)}%</td>
                    <td className="py-1.5 text-right">{Math.round(r.part.grams / perMeal)} g</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {m.value.overflow && (
            <p className="mt-2 text-sm text-amber-700 dark:text-amber-400">Proteína e gordura já passam da meta de calorias: reduza uma delas para sobrar espaço para carboidrato.</p>
          )}
          <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">Fibras sugeridas: cerca de {Math.round(m.value.fiberG)} g por dia.</p>
          <p className="mt-1 text-xs text-slate-500">Proteína e carboidrato têm 4 kcal por grama; gordura, 9 kcal. Proteína definida por kg de peso, gordura como % das calorias e o restante vira carboidrato.</p>
        </>
      )}
    </div>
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
      <span className="nb-label mb-1 block">{label}</span>
      <input type="date" value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100" />
    </label>
  );
  return (
    <Panel title="Calculadora de idade">
      <div className="grid max-w-md gap-3 sm:grid-cols-2">
        {dateInput('Data de nascimento', birth, setBirth)}
        {dateInput('Calcular na data', ref, setRef)}
      </div>
      <ErrorNote message={r.error} />
      {r.value && (
        <>
          <StatGrid>
            <StatCard label="Idade" value={pick(`${r.value.years} anos`, `${r.value.years} years`)} highlight hint={`${r.value.months} mês(es) e ${r.value.days} dia(s)`} />
            <StatCard label="Próximo aniversário" value={r.value.daysToBirthday === 0 ? 'Hoje! 🎉' : `em ${r.value.daysToBirthday} dia(s)`} hint={pick(`${formatBr(r.value.nextBirthday)}, faz ${r.value.nextAge} anos`, `${new Date(`${r.value.nextBirthday}T12:00`).toLocaleDateString(locale())}, turns ${r.value.nextAge}`)} />
            <StatCard label="Nasceu numa" value={tx(r.value.bornWeekday)} />
          </StatGrid>
          <StatGrid>
            <StatCard label="Meses vividos" value={r.value.totalMonths.toLocaleString(locale())} />
            <StatCard label="Semanas vividas" value={r.value.totalWeeks.toLocaleString(locale())} />
            <StatCard label="Dias vividos" value={r.value.totalDays.toLocaleString(locale())} />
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
