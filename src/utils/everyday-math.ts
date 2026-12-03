/**
 * Cálculos do dia a dia: razões, regra de três, equação do 2º grau, preço por unidade,
 * valor da hora de freelancer e soma de horas / banco de horas. Tudo puro, sem DOM.
 */

const EPS = 1e-9;

/** Arredonda para evitar ruído de ponto flutuante (0.1 + 0.2). */
export const clean = (v: number, digits = 10) => (Number.isFinite(v) ? Number(v.toFixed(digits)) : v);

function gcdInt(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

// ---------------------------------------------------------------------------
// Razões

/** Simplifica uma razão (aceita decimais): 1.5 : 2.25 → 2 : 3. */
export function simplifyRatio(values: readonly number[]): number[] {
  if (values.length < 2 || values.some((v) => !Number.isFinite(v) || v < 0)) throw new Error('Informe ao menos dois números não negativos.');
  if (values.every((v) => v === 0)) throw new Error('A razão não pode ser toda zero.');
  const decimals = Math.min(8, Math.max(...values.map((v) => (String(clean(v)).split('.')[1] ?? '').length)));
  const scale = 10 ** decimals;
  const ints = values.map((v) => Math.round(v * scale));
  const g = ints.reduce((acc, v) => gcdInt(acc, v), 0) || 1;
  return ints.map((v) => v / g);
}

/** Lê "16:9", "1,5 : 2", "3/4" ou "2 3 5". */
export function parseRatio(text: string): number[] {
  const parts = text
    .trim()
    .split(/\s*[:/x×]\s*|\s+/i)
    .filter(Boolean)
    .map((p) => Number(p.replace(',', '.')));
  if (parts.length < 2 || parts.some((n) => !Number.isFinite(n))) throw new Error('Use o formato 16:9 (ou 3:4:5).');
  return parts;
}

/** Divide um total na proporção dada (ex.: R$ 1000 em 2:3 → 400 e 600). */
export function splitByRatio(total: number, ratio: readonly number[]): number[] {
  const sum = ratio.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) throw new Error('A soma das partes precisa ser maior que zero.');
  return ratio.map((r) => clean((total * r) / sum));
}

/** Escala a razão para que a parte de índice `index` valha `value`. */
export function scaleRatio(ratio: readonly number[], index: number, value: number): number[] {
  const base = ratio[index];
  if (!base) throw new Error('A parte de referência não pode ser zero.');
  return ratio.map((r) => clean((r * value) / base));
}

export function ratiosEqual(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  const sa = simplifyRatio(a);
  const sb = simplifyRatio(b);
  return sa.every((v, i) => v === sb[i]);
}

// ---------------------------------------------------------------------------
// Regra de três

/** a está para b assim como c está para x. Inversa: a·b = c·x. */
export function ruleOfThree(a: number, b: number, c: number, inverse = false): number {
  if (![a, b, c].every(Number.isFinite)) throw new Error('Preencha os três valores.');
  if (inverse) {
    if (c === 0) throw new Error('O terceiro valor não pode ser zero na regra inversa.');
    return clean((a * b) / c);
  }
  if (a === 0) throw new Error('O primeiro valor não pode ser zero.');
  return clean((b * c) / a);
}

export interface Magnitude {
  name: string;
  /** Valor na situação conhecida. */
  from: number;
  /** Valor na nova situação. */
  to: number;
  /** Inversamente proporcional à grandeza procurada. */
  inverse: boolean;
}

/**
 * Regra de três composta: a grandeza procurada vale `known` na situação conhecida;
 * cada outra grandeza muda de `from` para `to`. Direta multiplica por to/from; inversa, por from/to.
 */
export function compoundRuleOfThree(known: number, magnitudes: readonly Magnitude[]): { result: number; factors: Array<{ name: string; factor: number }> } {
  if (!Number.isFinite(known)) throw new Error('Informe o valor conhecido.');
  if (!magnitudes.length) throw new Error('Adicione ao menos uma grandeza.');
  let result = known;
  const factors = magnitudes.map((m) => {
    if (!(m.from > 0) || !(m.to > 0)) throw new Error(`Os valores de “${m.name || 'grandeza'}” precisam ser maiores que zero.`);
    const factor = m.inverse ? m.from / m.to : m.to / m.from;
    result *= factor;
    return { name: m.name, factor: clean(factor) };
  });
  return { result: clean(result), factors };
}

// ---------------------------------------------------------------------------
// Equação do 2º grau

export interface QuadraticResult {
  kind: 'two' | 'one' | 'complex' | 'linear' | 'none' | 'all';
  delta: number;
  roots: number[];
  /** Para raízes complexas: parte real e imaginária. */
  complex?: { re: number; im: number };
  vertex?: { x: number; y: number };
  /** Concavidade: para cima quando a > 0. */
  opensUp?: boolean;
  sum?: number;
  product?: number;
}

export function solveQuadratic(a: number, b: number, c: number): QuadraticResult {
  if (![a, b, c].every(Number.isFinite)) throw new Error('Informe a, b e c.');
  if (Math.abs(a) < EPS) {
    if (Math.abs(b) < EPS) return { kind: Math.abs(c) < EPS ? 'all' : 'none', delta: NaN, roots: [] };
    return { kind: 'linear', delta: NaN, roots: [clean(-c / b)] };
  }
  const delta = clean(b * b - 4 * a * c);
  const vertex = { x: clean(-b / (2 * a)), y: clean(-delta / (4 * a)) };
  const base = { delta, vertex, opensUp: a > 0, sum: clean(-b / a), product: clean(c / a) };
  if (delta > 0) {
    const s = Math.sqrt(delta);
    const r = [(-b - s) / (2 * a), (-b + s) / (2 * a)].map((v) => clean(v)).sort((x, y) => x - y);
    return { kind: 'two', roots: r, ...base };
  }
  if (delta === 0) return { kind: 'one', roots: [clean(-b / (2 * a))], ...base };
  return { kind: 'complex', roots: [], complex: { re: clean(-b / (2 * a)), im: clean(Math.sqrt(-delta) / Math.abs(2 * a)) }, ...base };
}

/** Escreve ax² + bx + c com sinais limpos. */
export function formatQuadratic(a: number, b: number, c: number, fmt: (n: number) => string = String): string {
  const terms: string[] = [];
  const add = (coef: number, sym: string) => {
    if (coef === 0) return;
    const abs = Math.abs(coef);
    const body = sym && abs === 1 ? sym : `${fmt(abs)}${sym}`;
    terms.push(terms.length === 0 ? (coef < 0 ? `−${body}` : body) : `${coef < 0 ? '−' : '+'} ${body}`);
  };
  add(a, 'x²');
  add(b, 'x');
  add(c, '');
  return `${terms.join(' ') || '0'} = 0`;
}

// ---------------------------------------------------------------------------
// Preço por unidade

export type UnitId = 'g' | 'kg' | 'ml' | 'l' | 'un' | 'm' | 'cm' | 'folha';

export const UNITS: ReadonlyArray<{ id: UnitId; label: string; base: 'kg' | 'l' | 'un' | 'm' | 'folha'; factor: number }> = [
  { id: 'g', label: 'g', base: 'kg', factor: 0.001 },
  { id: 'kg', label: 'kg', base: 'kg', factor: 1 },
  { id: 'ml', label: 'ml', base: 'l', factor: 0.001 },
  { id: 'l', label: 'litro', base: 'l', factor: 1 },
  { id: 'un', label: 'unidade', base: 'un', factor: 1 },
  { id: 'cm', label: 'cm', base: 'm', factor: 0.01 },
  { id: 'm', label: 'metro', base: 'm', factor: 1 },
  { id: 'folha', label: 'folha/rolo', base: 'folha', factor: 1 },
];

export interface PackOption {
  label: string;
  price: number;
  /** Quantidade por embalagem (ex.: 500 para 500 g). */
  amount: number;
  unit: UnitId;
  /** Quantas embalagens (leve 3 pague 2: packs 3, preço total). */
  packs: number;
}

export interface PackResult extends PackOption {
  /** Preço por unidade base (kg, litro, unidade, metro). */
  perBase: number;
  base: string;
  /** Quanto mais caro que a melhor opção, em %. */
  overBest: number;
  best: boolean;
}

export function comparePrices(options: readonly PackOption[]): PackResult[] {
  const valid = options.filter((o) => o.price > 0 && o.amount > 0 && o.packs > 0);
  if (valid.length === 0) throw new Error('Informe preço e quantidade de ao menos uma opção.');
  const bases = new Set(valid.map((o) => UNITS.find((u) => u.id === o.unit)!.base));
  if (bases.size > 1) throw new Error('Compare só opções da mesma grandeza (peso com peso, volume com volume).');
  const rows = valid.map((o) => {
    const u = UNITS.find((x) => x.id === o.unit)!;
    return { ...o, base: u.base, perBase: o.price / (o.amount * u.factor * o.packs), overBest: 0, best: false };
  });
  const min = Math.min(...rows.map((r) => r.perBase));
  return rows.map((r) => ({ ...r, perBase: clean(r.perBase, 6), overBest: clean(((r.perBase - min) / min) * 100, 4), best: Math.abs(r.perBase - min) < 1e-12 }));
}

// ---------------------------------------------------------------------------
// Valor da hora de freelancer

export interface FreelanceInput {
  /** Quanto quer receber por mês, líquido. */
  desiredMonthly: number;
  /** Custos mensais do trabalho (equipamento, softwares, internet, contador…). */
  monthlyCosts: number;
  /** Impostos sobre o faturamento, em %. */
  taxPercent: number;
  /** Margem de segurança/lucro sobre o necessário, em %. */
  marginPercent: number;
  hoursPerDay: number;
  daysPerWeek: number;
  /** Semanas de folga por ano (férias). */
  vacationWeeks: number;
  /** Feriados e dias parados por ano. */
  holidays: number;
  /** Parte do tempo realmente cobrável (o resto é prospecção, administração…), em %. */
  billablePercent: number;
  /** Reserva o equivalente a 13º e 1/3 de férias. */
  includeBenefits: boolean;
}

export interface FreelanceResult {
  hourly: number;
  daily: number;
  /** Faturamento mensal médio necessário. */
  monthlyRevenue: number;
  annualRevenue: number;
  billableHoursYear: number;
  billableHoursMonth: number;
  workDaysYear: number;
}

export function freelanceRate(i: FreelanceInput): FreelanceResult {
  if (!(i.desiredMonthly >= 0) || !(i.monthlyCosts >= 0)) throw new Error('Informe a renda desejada e os custos.');
  if (!(i.hoursPerDay > 0) || !(i.daysPerWeek > 0) || i.daysPerWeek > 7) throw new Error('Informe horas por dia e dias por semana.');
  if (!(i.taxPercent >= 0 && i.taxPercent < 100)) throw new Error('Imposto deve ficar entre 0% e 99%.');
  if (!(i.billablePercent > 0 && i.billablePercent <= 100)) throw new Error('O tempo cobrável deve ficar entre 1% e 100%.');
  const salaryMonths = i.includeBenefits ? 12 + 1 + 1 / 3 : 12;
  const net = i.desiredMonthly * salaryMonths + i.monthlyCosts * 12;
  const withMargin = net * (1 + Math.max(0, i.marginPercent) / 100);
  const annualRevenue = withMargin / (1 - i.taxPercent / 100);
  const workDaysYear = Math.max(0, (52 - Math.max(0, i.vacationWeeks)) * i.daysPerWeek - Math.max(0, i.holidays));
  const billableHoursYear = workDaysYear * i.hoursPerDay * (i.billablePercent / 100);
  if (!(billableHoursYear > 0)) throw new Error('Sobraram zero horas cobráveis no ano.');
  const hourly = annualRevenue / billableHoursYear;
  return {
    hourly: clean(hourly, 6),
    daily: clean(hourly * i.hoursPerDay * (i.billablePercent / 100), 6),
    monthlyRevenue: clean(annualRevenue / 12, 6),
    annualRevenue: clean(annualRevenue, 6),
    billableHoursYear: clean(billableHoursYear, 4),
    billableHoursMonth: clean(billableHoursYear / 12, 4),
    workDaysYear,
  };
}

// ---------------------------------------------------------------------------
// Horas

/**
 * Lê uma duração em minutos: "7:30", "07:30:15", "7h30", "7h", "45min", "1,5" (horas decimais), "-1:15".
 */
export function parseDuration(text: string): number {
  let s = text.trim().toLowerCase().replace(/\s+/g, '');
  if (!s) throw new Error('Duração vazia.');
  let sign = 1;
  if (s.startsWith('-') || s.startsWith('−')) {
    sign = -1;
    s = s.slice(1);
  } else if (s.startsWith('+')) s = s.slice(1);
  let m: RegExpExecArray | null;
  if ((m = /^(\d+):([0-5]?\d)(?::([0-5]?\d))?$/.exec(s))) return sign * (Number(m[1]) * 60 + Number(m[2]) + (m[3] ? Number(m[3]) / 60 : 0));
  if ((m = /^(?:(\d+(?:[.,]\d+)?)h)?(?:(\d+(?:[.,]\d+)?)(?:min|m))?$/.exec(s)) && (m[1] || m[2])) {
    return sign * (Number((m[1] ?? '0').replace(',', '.')) * 60 + Number((m[2] ?? '0').replace(',', '.')));
  }
  if ((m = /^(\d+)h(\d{1,2})$/.exec(s))) return sign * (Number(m[1]) * 60 + Number(m[2]));
  if ((m = /^\d+(?:[.,]\d+)?$/.exec(s))) return sign * Number(s.replace(',', '.')) * 60;
  throw new Error(`Não entendi “${text.trim()}”. Use 7:30, 7h30 ou 7,5.`);
}

/** Formata minutos como h:mm (com sinal e horas acima de 24). */
export function formatDuration(minutes: number, withSeconds = false): string {
  const sign = minutes < 0 ? '−' : '';
  const totalSec = Math.round(Math.abs(minutes) * 60);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${sign}${h}:${String(m).padStart(2, '0')}${withSeconds ? `:${String(s).padStart(2, '0')}` : ''}`;
}

/** Horas decimais com vírgula (7:30 → "7,5"). */
export const minutesToDecimal = (minutes: number) => clean(minutes / 60, 4);

export interface SumLine {
  text: string;
  minutes: number | null;
  error?: string;
}

/** Soma uma lista de durações, uma por linha (linhas com "-" subtraem; "#" começa comentário). */
export function sumDurations(text: string): { lines: SumLine[]; total: number } {
  const lines: SumLine[] = [];
  let total = 0;
  for (const raw of text.split('\n')) {
    const body = raw.replace(/#.*$/, '').trim();
    if (!body) continue;
    try {
      const minutes = parseDuration(body);
      total += minutes;
      lines.push({ text: body, minutes });
    } catch (e) {
      lines.push({ text: body, minutes: null, error: e instanceof Error ? e.message : 'inválido' });
    }
  }
  return { lines, total };
}

/** Lê um horário do dia ("8", "8:05", "08h05", "18.30") em minutos desde 00:00. */
export function parseClockTime(text: string): number {
  const m = /^(\d{1,2})(?:[:h.,](\d{2}))?h?$/i.exec(text.trim());
  if (!m) throw new Error(`Horário inválido: “${text.trim()}”.`);
  const h = Number(m[1]);
  const min = Number(m[2] ?? '0');
  if (h > 24 || min > 59 || (h === 24 && min > 0)) throw new Error(`Horário inválido: “${text.trim()}”.`);
  return h * 60 + min;
}

export interface PunchDay {
  label: string;
  punches: number[];
  worked: number;
  expected: number;
  balance: number;
  error?: string;
}

/**
 * Banco de horas: cada linha é um dia, com as marcações em pares (entrada saída entrada saída…).
 * Pode começar com um rótulo terminado em ":" ("seg:", "03/12:"). Saída menor que a entrada vira o dia seguinte.
 * Uma linha "folga", "feriado" ou "falta" conta 0 trabalhadas (folga/feriado também zeram a jornada esperada).
 */
export function timesheet(text: string, expectedMinutes: number): { days: PunchDay[]; worked: number; expected: number; balance: number } {
  const days: PunchDay[] = [];
  for (const raw of text.split('\n')) {
    let line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    let label = '';
    const lab = /^([^:\d][^:]*|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\s*:\s*(.*)$/.exec(line);
    if (lab) {
      label = lab[1].trim();
      line = lab[2].trim();
    }
    if (!label) label = `Dia ${days.length + 1}`;
    const word = line.toLowerCase();
    if (/^(folga|feriado|f[ée]rias|dsr)$/.test(word)) {
      days.push({ label, punches: [], worked: 0, expected: 0, balance: 0 });
      continue;
    }
    if (/^falta$/.test(word)) {
      days.push({ label, punches: [], worked: 0, expected: expectedMinutes, balance: -expectedMinutes });
      continue;
    }
    try {
      const punches = line.split(/[\s;,|–-]+/).filter(Boolean).map(parseClockTime);
      if (punches.length % 2 === 1) throw new Error('Número ímpar de marcações: falta uma saída.');
      let worked = 0;
      for (let i = 0; i < punches.length; i += 2) {
        let span = punches[i + 1] - punches[i];
        if (span < 0) span += 24 * 60;
        worked += span;
      }
      days.push({ label, punches, worked, expected: expectedMinutes, balance: worked - expectedMinutes });
    } catch (e) {
      days.push({ label, punches: [], worked: 0, expected: 0, balance: 0, error: e instanceof Error ? e.message : 'Linha inválida.' });
    }
  }
  const ok = days.filter((d) => !d.error);
  const worked = ok.reduce((a, d) => a + d.worked, 0);
  const expected = ok.reduce((a, d) => a + d.expected, 0);
  return { days, worked, expected, balance: worked - expected };
}

/** Horário em que a jornada fecha, dado o que já foi marcado (útil para saber "que horas posso sair"). */
export function exitTime(punches: readonly number[], expectedMinutes: number): number | null {
  if (punches.length % 2 === 0) return null;
  let worked = 0;
  for (let i = 0; i + 1 < punches.length; i += 2) {
    let span = punches[i + 1] - punches[i];
    if (span < 0) span += 24 * 60;
    worked += span;
  }
  return (punches[punches.length - 1] + Math.max(0, expectedMinutes - worked)) % (24 * 60);
}

export const formatClockTime = (minutes: number) => {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
