// Calculadoras do dia a dia: saúde (IMC, calorias, idade, corrida) e custos (combustível, energia, conta).
import { dateDiff, toDayNumber, fromDayNumber, weekdayOf } from './dates';

// ---------------------------------------------------------------------------
// IMC e calorias

export interface BmiResult {
  bmi: number;
  category: string;
  /** Faixa de peso saudável (IMC 18,5–24,9) para a altura. */
  healthyMin: number;
  healthyMax: number;
}

export const BMI_CLASSES: ReadonlyArray<[number, string]> = [
  [18.5, 'Abaixo do peso'],
  [25, 'Peso normal'],
  [30, 'Sobrepeso'],
  [35, 'Obesidade grau I'],
  [40, 'Obesidade grau II'],
  [Infinity, 'Obesidade grau III'],
];

export function bmi(weightKg: number, heightCm: number): BmiResult {
  if (!(weightKg > 0) || !(heightCm > 0)) throw new Error('Informe peso e altura maiores que zero.');
  const h = heightCm / 100;
  const value = weightKg / (h * h);
  const category = BMI_CLASSES.find(([limit]) => value < limit)![1];
  return { bmi: value, category, healthyMin: 18.5 * h * h, healthyMax: 24.9 * h * h };
}

export type Sex = 'm' | 'f';

export const ACTIVITY_LEVELS: ReadonlyArray<{ id: string; label: string; factor: number }> = [
  { id: 'sedentary', label: 'Sedentário (pouco ou nenhum exercício)', factor: 1.2 },
  { id: 'light', label: 'Leve (1–3 dias por semana)', factor: 1.375 },
  { id: 'moderate', label: 'Moderado (3–5 dias por semana)', factor: 1.55 },
  { id: 'active', label: 'Intenso (6–7 dias por semana)', factor: 1.725 },
  { id: 'very', label: 'Muito intenso (treino 2× ao dia ou trabalho braçal)', factor: 1.9 },
];

/** Gasto em repouso (Mifflin–St Jeor) e gasto diário total pelo nível de atividade. */
export function calories(sex: Sex, weightKg: number, heightCm: number, age: number, activityFactor: number): { bmr: number; tdee: number; lose: number; gain: number; waterMl: number } {
  if (!(weightKg > 0) || !(heightCm > 0) || !(age > 0)) throw new Error('Informe peso, altura e idade.');
  const bmr = 10 * weightKg + 6.25 * heightCm - 5 * age + (sex === 'm' ? 5 : -161);
  const tdee = bmr * activityFactor;
  return { bmr, tdee, lose: tdee - 500, gain: tdee + 300, waterMl: weightKg * 35 };
}

// ---------------------------------------------------------------------------
// Macronutrientes

export type Goal = 'lose' | 'maintain' | 'gain';

/** Ajuste de calorias e proteína sugerida (g/kg) para cada objetivo. */
export const GOALS: ReadonlyArray<{ id: Goal; label: string; deltaKcal: number; proteinPerKg: number }> = [
  { id: 'lose', label: 'Perder gordura (−500 kcal)', deltaKcal: -500, proteinPerKg: 2 },
  { id: 'maintain', label: 'Manter o peso', deltaKcal: 0, proteinPerKg: 1.6 },
  { id: 'gain', label: 'Ganhar massa (+300 kcal)', deltaKcal: 300, proteinPerKg: 1.8 },
];

export const MACRO_STYLES: ReadonlyArray<{ id: string; label: string; fatPercent: number }> = [
  { id: 'balanced', label: 'Equilibrada', fatPercent: 25 },
  { id: 'lowfat', label: 'Menos gordura', fatPercent: 20 },
  { id: 'lowcarb', label: 'Menos carboidrato', fatPercent: 40 },
];

export interface MacroPart {
  grams: number;
  kcal: number;
  /** Percentual das calorias do dia. */
  percent: number;
}

export interface MacroPlan {
  kcal: number;
  protein: MacroPart;
  fat: MacroPart;
  carbs: MacroPart;
  /** Fibras sugeridas: 14 g a cada 1000 kcal. */
  fiberG: number;
  /** Verdadeiro quando proteína + gordura já passam das calorias e o carboidrato zerou. */
  overflow: boolean;
}

/**
 * Divide as calorias do dia: proteína por kg de peso, gordura como % das calorias
 * e o restante em carboidrato (4 kcal/g para proteína e carboidrato, 9 kcal/g para gordura).
 */
export function macroPlan(targetKcal: number, weightKg: number, proteinPerKg: number, fatPercent: number): MacroPlan {
  if (!(targetKcal > 0) || !(weightKg > 0)) throw new Error('Informe peso e calorias válidos.');
  if (!(proteinPerKg >= 0) || !(fatPercent >= 0) || fatPercent > 100) throw new Error('Proteína ou gordura fora do intervalo.');
  const proteinG = weightKg * proteinPerKg;
  const proteinKcal = proteinG * 4;
  const fatKcal = targetKcal * (fatPercent / 100);
  const rest = targetKcal - proteinKcal - fatKcal;
  const carbsKcal = Math.max(0, rest);
  const part = (grams: number, kcal: number): MacroPart => ({ grams, kcal, percent: (kcal / targetKcal) * 100 });
  return {
    kcal: targetKcal,
    protein: part(proteinG, proteinKcal),
    fat: part(fatKcal / 9, fatKcal),
    carbs: part(carbsKcal / 4, carbsKcal),
    fiberG: (targetKcal / 1000) * 14,
    overflow: rest < 0,
  };
}

// ---------------------------------------------------------------------------
// Idade

const WEEKDAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

export interface AgeResult {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  totalWeeks: number;
  totalMonths: number;
  bornWeekday: string;
  nextBirthday: string;
  daysToBirthday: number;
  nextAge: number;
}

export function ageOn(birthIso: string, refIso: string): AgeResult {
  const diff = dateDiff(birthIso, refIso);
  const birth = toDayNumber(birthIso);
  const ref = toDayNumber(refIso);
  if (!diff || birth === null || ref === null) throw new Error('Datas inválidas.');
  if (ref < birth) throw new Error('A data de nascimento é depois da data de referência.');
  const [by, bm, bd] = birthIso.split('-').map(Number);
  const [ry] = refIso.split('-').map(Number);
  // 29/02 faz aniversário em 28/02 nos anos que não são bissextos.
  const birthdayIn = (y: number) => {
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    const day = bm === 2 && bd === 29 && !leap ? 28 : bd;
    return `${y}-${String(bm).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  };
  let next = birthdayIn(ry);
  if (toDayNumber(next)! < ref) next = birthdayIn(ry + 1);
  const nextDay = toDayNumber(next)!;
  return {
    years: diff.years,
    months: diff.months,
    days: diff.days,
    totalDays: diff.totalDays,
    totalWeeks: Math.floor(diff.totalDays / 7),
    totalMonths: diff.years * 12 + diff.months,
    bornWeekday: WEEKDAYS[weekdayOf(birth)],
    nextBirthday: fromDayNumber(nextDay),
    daysToBirthday: nextDay - ref,
    nextAge: Number(next.slice(0, 4)) - by,
  };
}

// ---------------------------------------------------------------------------
// Corrida

/** Lê "45:30", "1:02:15", "5:30" (min:s) ou minutos decimais. */
export function parseClock(text: string): number {
  const t = text.trim().replace(',', '.');
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t) * 60;
  const parts = t.split(':');
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+(\.\d+)?$/.test(p))) throw new Error('Use mm:ss ou hh:mm:ss.');
  const nums = parts.map(Number);
  if (nums.slice(1).some((n) => n >= 60)) throw new Error('Minutos e segundos vão até 59.');
  return parts.length === 3 ? nums[0] * 3600 + nums[1] * 60 + nums[2] : nums[0] * 60 + nums[1];
}

export function formatClock(seconds: number): string {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0');
  return h ? `${h}:${mm}:${String(sec).padStart(2, '0')}` : `${mm}:${String(sec).padStart(2, '0')}`;
}

export const RACES: ReadonlyArray<[string, number]> = [
  ['5 km', 5],
  ['10 km', 10],
  ['15 km', 15],
  ['Meia maratona', 21.0975],
  ['Maratona', 42.195],
];

/** Previsão de Riegel: T2 = T1 × (D2/D1)^1,06. */
export function riegel(timeSeconds: number, distanceKm: number, targetKm: number): number {
  return timeSeconds * Math.pow(targetKm / distanceKm, 1.06);
}

export function paceFrom(timeSeconds: number, distanceKm: number): { paceSeconds: number; speedKmh: number } {
  if (!(timeSeconds > 0) || !(distanceKm > 0)) throw new Error('Informe tempo e distância maiores que zero.');
  return { paceSeconds: timeSeconds / distanceKm, speedKmh: distanceKm / (timeSeconds / 3600) };
}

// ---------------------------------------------------------------------------
// Custos

export function fuelTrip(distanceKm: number, kmPerLiter: number, pricePerLiter: number, roundTrip: boolean, people: number): { liters: number; cost: number; perPerson: number; costPerKm: number } {
  if (!(distanceKm > 0) || !(kmPerLiter > 0) || !(pricePerLiter >= 0)) throw new Error('Informe distância, consumo e preço.');
  const km = distanceKm * (roundTrip ? 2 : 1);
  const liters = km / kmPerLiter;
  const cost = liters * pricePerLiter;
  return { liters, cost, perPerson: cost / Math.max(1, Math.floor(people)), costPerKm: pricePerLiter / kmPerLiter };
}

/** Etanol compensa quando custa até ~70% da gasolina; com o consumo real do carro, compara o custo por km. */
export function ethanolOrGasoline(ethanolPrice: number, gasPrice: number, ethanolKmL?: number, gasKmL?: number): { ratio: number; threshold: number; best: 'etanol' | 'gasolina' | 'empate'; ethanolPerKm?: number; gasPerKm?: number } {
  if (!(ethanolPrice > 0) || !(gasPrice > 0)) throw new Error('Informe os dois preços.');
  const ratio = ethanolPrice / gasPrice;
  if (ethanolKmL && gasKmL && ethanolKmL > 0 && gasKmL > 0) {
    const e = ethanolPrice / ethanolKmL;
    const g = gasPrice / gasKmL;
    return { ratio, threshold: ethanolKmL / gasKmL, best: Math.abs(e - g) < 1e-9 ? 'empate' : e < g ? 'etanol' : 'gasolina', ethanolPerKm: e, gasPerKm: g };
  }
  return { ratio, threshold: 0.7, best: Math.abs(ratio - 0.7) < 1e-9 ? 'empate' : ratio < 0.7 ? 'etanol' : 'gasolina' };
}

export const APPLIANCES: ReadonlyArray<{ label: string; watts: number; hours: number }> = [
  { label: 'Chuveiro elétrico', watts: 5500, hours: 0.5 },
  { label: 'Ar-condicionado 9.000 BTU (inverter)', watts: 800, hours: 8 },
  { label: 'Geladeira (média)', watts: 150, hours: 10 },
  { label: 'Ferro de passar', watts: 1000, hours: 0.3 },
  { label: 'Micro-ondas', watts: 1200, hours: 0.25 },
  { label: 'Máquina de lavar', watts: 500, hours: 1 },
  { label: 'TV LED 50"', watts: 100, hours: 5 },
  { label: 'Computador gamer', watts: 400, hours: 4 },
  { label: 'Notebook', watts: 60, hours: 8 },
  { label: 'Lâmpada LED', watts: 9, hours: 6 },
  { label: 'Ventilador', watts: 80, hours: 8 },
  { label: 'Secador de cabelo', watts: 1900, hours: 0.2 },
];

export function energyCost(watts: number, hoursPerDay: number, daysPerMonth: number, tariffPerKwh: number, quantity = 1): { kwhMonth: number; costMonth: number; costYear: number; costHour: number } {
  if (!(watts >= 0) || !(hoursPerDay >= 0) || !(daysPerMonth >= 0) || !(tariffPerKwh >= 0)) throw new Error('Valores não podem ser negativos.');
  const kwhMonth = (watts * hoursPerDay * daysPerMonth * quantity) / 1000;
  return { kwhMonth, costMonth: kwhMonth * tariffPerKwh, costYear: kwhMonth * tariffPerKwh * 12, costHour: (watts * quantity * tariffPerKwh) / 1000 };
}

export interface BillSplit {
  subtotal: number;
  service: number;
  couvert: number;
  total: number;
  perPerson: number;
  /** Valor por pessoa arredondado para cima e quanto sobra no total. */
  perPersonRounded: number;
  leftover: number;
}

export function splitBill(subtotal: number, people: number, servicePercent: number, couvertPerPerson = 0, roundTo = 1): BillSplit {
  if (!(subtotal >= 0)) throw new Error('Informe o valor da conta.');
  const n = Math.floor(people);
  if (n < 1) throw new Error('Pelo menos 1 pessoa.');
  const service = (subtotal * Math.max(0, servicePercent)) / 100;
  const couvert = Math.max(0, couvertPerPerson) * n;
  const total = subtotal + service + couvert;
  const perPerson = total / n;
  const step = roundTo > 0 ? roundTo : 0.01;
  const perPersonRounded = Math.ceil(perPerson / step - 1e-9) * step;
  return { subtotal, service, couvert, total, perPerson, perPersonRounded, leftover: perPersonRounded * n - total };
}
