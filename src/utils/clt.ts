/**
 * Cálculos trabalhistas CLT (Brasil): INSS progressivo, IRRF (com escolha automática
 * do desconto simplificado quando mais vantajoso), Salário Líquido, Férias e 13º.
 */

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Faixas progressivas do INSS (referência 2025/2026). */
const INSS_BRACKETS: ReadonlyArray<{ upTo: number; rate: number }> = [
  { upTo: 1518.0, rate: 0.075 },
  { upTo: 2793.88, rate: 0.09 },
  { upTo: 4190.83, rate: 0.12 },
  { upTo: 8157.41, rate: 0.14 },
];

export function calcInss(gross: number): number {
  if (gross <= 0) return 0;
  let tax = 0;
  let prev = 0;
  for (const b of INSS_BRACKETS) {
    if (gross <= prev) break;
    const slice = Math.min(gross, b.upTo) - prev;
    if (slice > 0) tax += slice * b.rate;
    prev = b.upTo;
  }
  return round2(tax);
}

const IRRF_BRACKETS: ReadonlyArray<{ upTo: number; rate: number; deduction: number }> = [
  { upTo: 2259.2, rate: 0, deduction: 0 },
  { upTo: 2826.65, rate: 0.075, deduction: 169.44 },
  { upTo: 3751.05, rate: 0.15, deduction: 381.44 },
  { upTo: 4664.68, rate: 0.225, deduction: 662.77 },
  { upTo: Infinity, rate: 0.275, deduction: 896.0 },
];

const DEPENDENT_DEDUCTION = 189.59;
const SIMPLIFIED_DISCOUNT = 564.8;

export function calcIrrf(gross: number, inss: number, dependents = 0, alimony = 0): { tax: number; base: number; usedSimplified: boolean } {
  if (gross <= 0) return { tax: 0, base: 0, usedSimplified: false };
  const legalDeduction = inss + Math.max(0, dependents) * DEPENDENT_DEDUCTION + Math.max(0, alimony);
  const usedSimplified = SIMPLIFIED_DISCOUNT > legalDeduction;
  const base = Math.max(0, gross - (usedSimplified ? SIMPLIFIED_DISCOUNT : legalDeduction));

  const bracket = IRRF_BRACKETS.find((b) => base <= b.upTo) ?? IRRF_BRACKETS[IRRF_BRACKETS.length - 1];
  const tax = Math.max(0, round2(base * bracket.rate - bracket.deduction));
  return { tax, base: round2(base), usedSimplified };
}

export interface NetSalaryInput {
  gross: number;
  dependents: number;
  alimony: number;
  useVt: boolean;
  otherDiscounts: number;
}

export interface NetSalaryResult {
  gross: number;
  inss: number;
  irrf: number;
  irrfSimplified: boolean;
  vt: number;
  otherDiscounts: number;
  totalDiscounts: number;
  net: number;
  fgts: number;
}

export function calcNetSalary(i: NetSalaryInput): NetSalaryResult {
  const gross = Math.max(0, i.gross);
  const inss = calcInss(gross);
  const { tax: irrf, usedSimplified: irrfSimplified } = calcIrrf(gross, inss, i.dependents, i.alimony);
  const vt = i.useVt ? round2(gross * 0.06) : 0;
  const otherDiscounts = Math.max(0, i.otherDiscounts);
  const totalDiscounts = round2(inss + irrf + vt + otherDiscounts);
  const net = round2(Math.max(0, gross - totalDiscounts));
  const fgts = round2(gross * 0.08);
  return { gross, inss, irrf, irrfSimplified, vt, otherDiscounts, totalDiscounts, net, fgts };
}

export interface VacationInput {
  gross: number;
  days: number;
  sellOneThird: boolean;
  advance13th: boolean;
  dependents: number;
}

export interface VacationResult {
  basePay: number;
  oneThird: number;
  abono: number;
  abonoOneThird: number;
  advance13th: number;
  grossTotal: number;
  inss: number;
  irrf: number;
  net: number;
}

export function calcVacation(i: VacationInput): VacationResult {
  const days = Math.max(10, Math.min(30, Math.round(i.days)));
  const sellDays = i.sellOneThird ? 10 : 0;
  const basePay = round2((i.gross / 30) * days);
  const oneThird = round2(basePay / 3);
  const abono = sellDays ? round2((i.gross / 30) * sellDays) : 0;
  const abonoOneThird = sellDays ? round2(abono / 3) : 0;
  const advance13th = i.advance13th ? round2(i.gross / 2) : 0;

  // Abono pecuniário e adiantamento de 13º não sofrem INSS/IRRF nas férias.
  const taxable = round2(basePay + oneThird);
  const inss = calcInss(taxable);
  const { tax: irrf } = calcIrrf(taxable, inss, i.dependents);
  const grossTotal = round2(basePay + oneThird + abono + abonoOneThird + advance13th);
  const net = round2(Math.max(0, grossTotal - inss - irrf));

  return { basePay, oneThird, abono, abonoOneThird, advance13th, grossTotal, inss, irrf, net };
}

export interface ThirteenthResult {
  grossProportional: number;
  firstInstallment: number;
  inss: number;
  irrf: number;
  secondInstallment: number;
  totalNet: number;
}

export function calcThirteenth(gross: number, months: number, dependents = 0): ThirteenthResult {
  const m = Math.max(1, Math.min(12, Math.round(months)));
  const grossProportional = round2((gross / 12) * m);
  const firstInstallment = round2(grossProportional / 2);
  const inss = calcInss(grossProportional);
  const { tax: irrf } = calcIrrf(grossProportional, inss, dependents);
  const secondInstallment = round2(Math.max(0, grossProportional - firstInstallment - inss - irrf));
  const totalNet = round2(firstInstallment + secondInstallment);
  return { grossProportional, firstInstallment, inss, irrf, secondInstallment, totalNet };
}
