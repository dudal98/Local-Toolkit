import { describe, expect, it } from 'vitest';
import {
  annualToMonthlyRate,
  applyDiscounts,
  cagr,
  inflationImpact,
  loanSchedule,
  marketingMetrics,
  monthlyToAnnualRate,
  parseWeightedPairs,
  percentile,
  percentileRank,
  realRate,
  savingsGoal,
  simpleInterest,
  taxCalc,
  weightedAverage,
} from './finance-extra';

const ok = <T,>(r: ({ valid: true } & T) | { valid: false; error: string }): T => {
  if (!r.valid) throw new Error(r.error);
  return r;
};

describe('estatística', () => {
  it('percentil com interpolação e posição de um valor', () => {
    expect(percentile([4, 1, 3, 2], 50)).toBe(2.5);
    expect(percentile([10, 20, 30], 0)).toBe(10);
    expect(percentile([10, 20, 30], 100)).toBe(30);
    expect(percentile([], 50)).toBeNull();
    expect(percentile([1], 101)).toBeNull();
    expect(percentileRank([1, 2, 3, 4], 3)).toBe(62.5);
  });
  it('média ponderada a partir de pares', () => {
    const pairs = parseWeightedPairs('8 2\n7,5 3\nlixo\n9;5');
    expect(pairs).toEqual([
      { value: 8, weight: 2 },
      { value: 7.5, weight: 3 },
      { value: 9, weight: 5 },
    ]);
    expect(ok(weightedAverage(pairs)).value).toBeCloseTo(8.35);
    expect(weightedAverage([{ value: 1, weight: 0 }]).valid).toBe(false);
    expect(weightedAverage([]).valid).toBe(false);
  });
});

describe('juros e crescimento', () => {
  it('CAGR e juros simples', () => {
    expect(ok(cagr(100, 121, 2)).percent).toBeCloseTo(10);
    expect(cagr(0, 10, 1).valid).toBe(false);
    expect(ok(simpleInterest(1000, 2, 10))).toMatchObject({ interest: 200, total: 1200 });
  });
  it('conversão de taxas mensal e anual', () => {
    expect(monthlyToAnnualRate(1)).toBeCloseTo(12.6825, 3);
    expect(annualToMonthlyRate(monthlyToAnnualRate(1.5))).toBeCloseTo(1.5);
  });
  it('Price: parcelas iguais e saldo zerado', () => {
    const r = ok(loanSchedule({ principal: 100000, monthlyRatePercent: 1, months: 12, system: 'price' }));
    expect(r.firstPayment).toBeCloseTo(8884.88, 2);
    expect(r.rows[11].balance).toBe(0);
    expect(Math.abs(r.lastPayment - r.firstPayment)).toBeLessThan(0.02);
    expect(r.totalInterest).toBeCloseTo(6618.55, 1);
  });
  it('SAC: amortização constante e juros menores', () => {
    const r = ok(loanSchedule({ principal: 100000, monthlyRatePercent: 1, months: 12, system: 'sac' }));
    expect(r.firstPayment).toBeCloseTo(9333.33, 2);
    expect(r.lastPayment).toBeCloseTo(8416.67, 2);
    expect(r.totalInterest).toBeCloseTo(6500, 1);
    expect(r.rows.every((row) => Math.abs(row.amortization - 8333.33) < 0.02)).toBe(true);
  });
  it('financiamento sem juros e entradas inválidas', () => {
    expect(ok(loanSchedule({ principal: 1200, monthlyRatePercent: 0, months: 12, system: 'price' })).firstPayment).toBe(100);
    expect(loanSchedule({ principal: 1000, monthlyRatePercent: 1, months: 0, system: 'sac' }).valid).toBe(false);
    expect(loanSchedule({ principal: 1000, monthlyRatePercent: 1, months: 1.5, system: 'sac' }).valid).toBe(false);
  });
});

describe('inflação, metas, descontos e impostos', () => {
  it('inflação e taxa real', () => {
    const r = ok(inflationImpact(1000, 10, 2));
    expect(r.futureCost).toBe(1210);
    expect(r.purchasingPower).toBeCloseTo(826.45, 2);
    expect(realRate(10, 10)).toBeCloseTo(0);
    expect(realRate(12, 4)).toBeCloseTo(7.6923, 3);
  });
  it('meta de poupança', () => {
    expect(ok(savingsGoal({ goal: 1200, initial: 0, annualRatePercent: 0, months: 12 })).monthlyDeposit).toBe(100);
    const withRate = ok(savingsGoal({ goal: 10000, initial: 0, annualRatePercent: 12, months: 24 }));
    expect(withRate.monthlyDeposit).toBeLessThan(10000 / 24);
    expect(withRate.interestEarned).toBeGreaterThan(0);
    expect(ok(savingsGoal({ goal: 100, initial: 200, annualRatePercent: 5, months: 6 })).monthlyDeposit).toBe(0);
  });
  it('descontos em sequência', () => {
    expect(ok(applyDiscounts(100, [10, 10]))).toMatchObject({ finalPrice: 81, saved: 19 });
    expect(ok(applyDiscounts(100, [10, 10])).effectivePercent).toBeCloseTo(19);
    expect(applyDiscounts(100, [110]).valid).toBe(false);
  });
  it('imposto por fora e por dentro, somando e tirando', () => {
    expect(ok(taxCalc(100, 18, 'outside', 'add'))).toMatchObject({ net: 100, tax: 18, gross: 118 });
    expect(ok(taxCalc(100, 18, 'inside', 'add'))).toMatchObject({ net: 100, gross: 121.95 });
    expect(ok(taxCalc(118, 18, 'outside', 'remove'))).toMatchObject({ net: 100, tax: 18 });
    expect(ok(taxCalc(100, 18, 'inside', 'remove'))).toMatchObject({ net: 82, tax: 18 });
    expect(taxCalc(100, 100, 'inside', 'add').valid).toBe(false);
  });
});

describe('marketing', () => {
  it('calcula as métricas e devolve null quando não há base', () => {
    const m = marketingMetrics({ spend: 100, impressions: 10000, clicks: 200, conversions: 10, revenue: 400 });
    expect(m.ctr).toBeCloseTo(2);
    expect(m.cpc).toBeCloseTo(0.5);
    expect(m.cpm).toBeCloseTo(10);
    expect(m.conversionRate).toBeCloseTo(5);
    expect(m.cpa).toBeCloseTo(10);
    expect(m.roas).toBeCloseTo(4);
    expect(m.roi).toBeCloseTo(300);
    const empty = marketingMetrics({ spend: 0, impressions: 0, clicks: 0, conversions: 0, revenue: 0 });
    expect(Object.values(empty).every((v) => v === null)).toBe(true);
  });
});
