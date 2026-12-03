// Cálculos financeiros e estatísticos puros (sem DOM), usados pelas calculadoras.

export type Result<T> = ({ valid: true } & T) | { valid: false; error: string };

const finite = (...values: number[]) => values.every((v) => Number.isFinite(v));
const round = (v: number, digits = 2) => {
  const f = 10 ** digits;
  return Math.round((v + Number.EPSILON) * f) / f;
};

// ---------------------------------------------------------------- estatística

/** Percentil com interpolação linear (igual ao PERCENTIL.INC do Excel). `p` de 0 a 100. */
export function percentile(values: readonly number[], p: number): number | null {
  const nums = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (nums.length === 0 || !Number.isFinite(p) || p < 0 || p > 100) return null;
  const pos = (p / 100) * (nums.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return nums[lo] + (nums[hi] - nums[lo]) * (pos - lo);
}

/** Percentual de valores da série que ficam abaixo de `x` (empates contam metade). */
export function percentileRank(values: readonly number[], x: number): number | null {
  const nums = values.filter((v) => Number.isFinite(v));
  if (nums.length === 0 || !Number.isFinite(x)) return null;
  const below = nums.filter((v) => v < x).length;
  const equal = nums.filter((v) => v === x).length;
  return ((below + equal / 2) / nums.length) * 100;
}

/** Lê pares "valor peso" ou "valor;peso", um por linha. */
export function parseWeightedPairs(text: string): Array<{ value: number; weight: number }> {
  const out: Array<{ value: number; weight: number }> = [];
  for (const line of text.split(/\r?\n/)) {
    const parts = line.trim().split(/[\s;:\t]+/).filter(Boolean).map((p) => Number(p.replace(',', '.')));
    if (parts.length >= 2 && finite(parts[0], parts[1])) out.push({ value: parts[0], weight: parts[1] });
  }
  return out;
}

export function weightedAverage(pairs: ReadonlyArray<{ value: number; weight: number }>): Result<{ value: number; totalWeight: number }> {
  if (pairs.length === 0) return { valid: false, error: 'Informe ao menos um par de valor e peso.' };
  if (pairs.some((p) => p.weight < 0)) return { valid: false, error: 'Os pesos não podem ser negativos.' };
  const totalWeight = pairs.reduce((s, p) => s + p.weight, 0);
  if (totalWeight === 0) return { valid: false, error: 'A soma dos pesos não pode ser zero.' };
  return { valid: true, value: pairs.reduce((s, p) => s + p.value * p.weight, 0) / totalWeight, totalWeight };
}

// ---------------------------------------------------------------- juros e crescimento

/** Taxa de crescimento anual composta, em %. */
export function cagr(initial: number, final: number, years: number): Result<{ percent: number }> {
  if (!finite(initial, final, years)) return { valid: false, error: 'Preencha todos os campos.' };
  if (initial <= 0 || final < 0) return { valid: false, error: 'O valor inicial deve ser maior que zero e o final não pode ser negativo.' };
  if (years <= 0) return { valid: false, error: 'O período deve ser maior que zero.' };
  return { valid: true, percent: ((final / initial) ** (1 / years) - 1) * 100 };
}

export function simpleInterest(principal: number, ratePercent: number, periods: number): Result<{ interest: number; total: number }> {
  if (!finite(principal, ratePercent, periods)) return { valid: false, error: 'Preencha todos os campos.' };
  if (principal < 0 || periods < 0) return { valid: false, error: 'Capital e prazo não podem ser negativos.' };
  const interest = principal * (ratePercent / 100) * periods;
  return { valid: true, interest: round(interest), total: round(principal + interest) };
}

/** Converte taxa anual efetiva em taxa mensal equivalente (ambas em %). */
export function annualToMonthlyRate(annualPercent: number): number {
  return ((1 + annualPercent / 100) ** (1 / 12) - 1) * 100;
}

export function monthlyToAnnualRate(monthlyPercent: number): number {
  return ((1 + monthlyPercent / 100) ** 12 - 1) * 100;
}

export type LoanSystem = 'price' | 'sac';

export interface LoanRow {
  month: number;
  payment: number;
  interest: number;
  amortization: number;
  balance: number;
}

/**
 * Tabela de financiamento. Price: parcelas iguais. SAC: amortização constante e
 * parcelas decrescentes. `monthlyRatePercent` é a taxa mensal.
 */
export function loanSchedule(input: { principal: number; monthlyRatePercent: number; months: number; system: LoanSystem }): Result<{
  rows: LoanRow[];
  totalPaid: number;
  totalInterest: number;
  firstPayment: number;
  lastPayment: number;
}> {
  const { principal, monthlyRatePercent, months, system } = input;
  if (!finite(principal, monthlyRatePercent, months)) return { valid: false, error: 'Preencha todos os campos.' };
  if (principal <= 0) return { valid: false, error: 'O valor financiado deve ser maior que zero.' };
  if (monthlyRatePercent < 0) return { valid: false, error: 'A taxa não pode ser negativa.' };
  if (!Number.isInteger(months) || months < 1 || months > 600) return { valid: false, error: 'O prazo deve ser de 1 a 600 meses.' };

  const r = monthlyRatePercent / 100;
  const rows: LoanRow[] = [];
  let balance = principal;
  const pricePayment = r === 0 ? principal / months : (principal * r) / (1 - (1 + r) ** -months);
  const sacAmortization = principal / months;
  for (let m = 1; m <= months; m++) {
    const interest = balance * r;
    let amortization = system === 'price' ? pricePayment - interest : sacAmortization;
    if (m === months) amortization = balance; // fecha o saldo sem resíduo de arredondamento
    const payment = amortization + interest;
    balance = Math.max(0, balance - amortization);
    rows.push({ month: m, payment: round(payment), interest: round(interest), amortization: round(amortization), balance: round(balance) });
  }
  const totalPaid = round(rows.reduce((s, row) => s + row.payment, 0));
  return {
    valid: true,
    rows,
    totalPaid,
    totalInterest: round(totalPaid - principal),
    firstPayment: rows[0].payment,
    lastPayment: rows[rows.length - 1].payment,
  };
}

// ---------------------------------------------------------------- inflação e metas

export function inflationImpact(amount: number, annualInflationPercent: number, years: number): Result<{
  futureCost: number;
  purchasingPower: number;
  lossPercent: number;
}> {
  if (!finite(amount, annualInflationPercent, years)) return { valid: false, error: 'Preencha todos os campos.' };
  if (amount < 0 || years < 0) return { valid: false, error: 'Valor e prazo não podem ser negativos.' };
  if (annualInflationPercent <= -100) return { valid: false, error: 'Inflação inválida.' };
  const factor = (1 + annualInflationPercent / 100) ** years;
  return {
    valid: true,
    futureCost: round(amount * factor),
    purchasingPower: round(amount / factor),
    lossPercent: (1 - 1 / factor) * 100,
  };
}

/** Taxa real (descontada a inflação) pela fórmula de Fisher, em %. */
export function realRate(nominalPercent: number, inflationPercent: number): number {
  return ((1 + nominalPercent / 100) / (1 + inflationPercent / 100) - 1) * 100;
}

/** Aporte mensal necessário para chegar à meta, com rendimento anual efetivo. */
export function savingsGoal(input: { goal: number; initial: number; annualRatePercent: number; months: number }): Result<{
  monthlyDeposit: number;
  totalDeposited: number;
  interestEarned: number;
}> {
  const { goal, initial, annualRatePercent, months } = input;
  if (!finite(goal, initial, annualRatePercent, months)) return { valid: false, error: 'Preencha todos os campos.' };
  if (goal <= 0 || initial < 0) return { valid: false, error: 'A meta deve ser maior que zero e o valor inicial não pode ser negativo.' };
  if (!Number.isInteger(months) || months < 1) return { valid: false, error: 'O prazo deve ser de pelo menos 1 mês.' };
  const r = annualToMonthlyRate(annualRatePercent) / 100;
  const growth = (1 + r) ** months;
  const fromInitial = initial * growth;
  const annuity = r === 0 ? months : (growth - 1) / r;
  const monthlyDeposit = Math.max(0, (goal - fromInitial) / annuity);
  const totalDeposited = initial + monthlyDeposit * months;
  return {
    valid: true,
    monthlyDeposit: round(monthlyDeposit),
    totalDeposited: round(totalDeposited),
    interestEarned: round(Math.max(goal, fromInitial) - totalDeposited),
  };
}

// ---------------------------------------------------------------- descontos e impostos

/** Aplica descontos em sequência (ex: 10% e depois 5%). */
export function applyDiscounts(price: number, percents: readonly number[]): Result<{ finalPrice: number; saved: number; effectivePercent: number }> {
  if (!finite(price, ...percents)) return { valid: false, error: 'Preencha todos os campos.' };
  if (price < 0) return { valid: false, error: 'O preço não pode ser negativo.' };
  if (percents.some((p) => p < 0 || p > 100)) return { valid: false, error: 'Cada desconto deve ficar entre 0% e 100%.' };
  const finalPrice = percents.reduce((acc, p) => acc * (1 - p / 100), price);
  return {
    valid: true,
    finalPrice: round(finalPrice),
    saved: round(price - finalPrice),
    effectivePercent: price === 0 ? 0 : (1 - finalPrice / price) * 100,
  };
}

/**
 * Imposto "por fora" soma a alíquota sobre o valor líquido; "por dentro" (como o ICMS)
 * faz o imposto ser uma fração do preço final.
 * `direction: 'add'` parte do valor sem imposto; `'remove'` parte do valor com imposto.
 */
export function taxCalc(amount: number, ratePercent: number, method: 'outside' | 'inside', direction: 'add' | 'remove'): Result<{
  net: number;
  tax: number;
  gross: number;
}> {
  if (!finite(amount, ratePercent)) return { valid: false, error: 'Preencha todos os campos.' };
  if (amount < 0 || ratePercent < 0) return { valid: false, error: 'Valor e alíquota não podem ser negativos.' };
  if (method === 'inside' && ratePercent >= 100) return { valid: false, error: 'Imposto por dentro precisa de alíquota menor que 100%.' };
  const r = ratePercent / 100;
  let net: number;
  let gross: number;
  if (direction === 'add') {
    net = amount;
    gross = method === 'outside' ? amount * (1 + r) : amount / (1 - r);
  } else {
    gross = amount;
    net = method === 'outside' ? amount / (1 + r) : amount * (1 - r);
  }
  return { valid: true, net: round(net), tax: round(gross - net), gross: round(gross) };
}

// ---------------------------------------------------------------- marketing

export interface MarketingInput {
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
  revenue: number;
}

export interface MarketingMetrics {
  /** Taxa de cliques, %. */
  ctr: number | null;
  /** Custo por clique. */
  cpc: number | null;
  /** Custo por mil impressões. */
  cpm: number | null;
  /** Conversões por clique, %. */
  conversionRate: number | null;
  /** Custo por aquisição (conversão). */
  cpa: number | null;
  /** Receita dividida pelo investimento (ex: 4 = 4x). */
  roas: number | null;
  /** Lucro sobre o investimento, %. */
  roi: number | null;
}

const ratio = (a: number, b: number) => (Number.isFinite(a) && Number.isFinite(b) && b > 0 ? a / b : null);

export function marketingMetrics(m: MarketingInput): MarketingMetrics {
  const pct = (v: number | null) => (v === null ? null : v * 100);
  return {
    ctr: pct(ratio(m.clicks, m.impressions)),
    cpc: ratio(m.spend, m.clicks),
    cpm: ratio(m.spend * 1000, m.impressions),
    conversionRate: pct(ratio(m.conversions, m.clicks)),
    cpa: ratio(m.spend, m.conversions),
    roas: ratio(m.revenue, m.spend),
    roi: pct(ratio(m.revenue - m.spend, m.spend)),
  };
}
