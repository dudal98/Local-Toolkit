import { describe, expect, it } from 'vitest';
import {
  comparePrices,
  compoundRuleOfThree,
  exitTime,
  formatClockTime,
  formatDuration,
  formatQuadratic,
  freelanceRate,
  minutesToDecimal,
  parseClockTime,
  parseDuration,
  parseRatio,
  ratiosEqual,
  ruleOfThree,
  scaleRatio,
  simplifyRatio,
  solveQuadratic,
  splitByRatio,
  sumDurations,
  timesheet,
} from './everyday-math';

describe('razões', () => {
  it('simplifica, lê, escala, divide e compara', () => {
    expect(simplifyRatio([1920, 1080])).toEqual([16, 9]);
    expect(simplifyRatio([1.5, 2.25])).toEqual([2, 3]);
    expect(simplifyRatio([6, 9, 12])).toEqual([2, 3, 4]);
    expect(parseRatio('1,5 : 2')).toEqual([1.5, 2]);
    expect(parseRatio('3/4')).toEqual([3, 4]);
    expect(parseRatio('4x3')).toEqual([4, 3]);
    expect(scaleRatio([16, 9], 0, 1280)).toEqual([1280, 720]);
    expect(splitByRatio(1000, [2, 3])).toEqual([400, 600]);
    expect(ratiosEqual([2, 3], [10, 15])).toBe(true);
    expect(ratiosEqual([2, 3], [3, 2])).toBe(false);
    expect(() => simplifyRatio([0, 0])).toThrow();
    expect(() => parseRatio('abc')).toThrow();
  });
});

describe('regra de três', () => {
  it('simples direta e inversa', () => {
    // 3 kg custam R$ 15; 5 kg custam?
    expect(ruleOfThree(3, 15, 5)).toBe(25);
    // 4 pedreiros levam 6 dias; 8 pedreiros levam?
    expect(ruleOfThree(4, 6, 8, true)).toBe(3);
    expect(() => ruleOfThree(0, 1, 2)).toThrow();
  });
  it('composta', () => {
    // 5 máquinas produzem 400 peças em 8 h; 8 máquinas em 6 h produzem?
    const r = compoundRuleOfThree(400, [
      { name: 'máquinas', from: 5, to: 8, inverse: false },
      { name: 'horas', from: 8, to: 6, inverse: false },
    ]);
    expect(r.result).toBe(480);
    // 6 operários fazem o muro em 10 dias trabalhando 8 h; 4 operários trabalhando 6 h levam?
    const d = compoundRuleOfThree(10, [
      { name: 'operários', from: 6, to: 4, inverse: true },
      { name: 'horas/dia', from: 8, to: 6, inverse: true },
    ]);
    expect(d.result).toBe(20);
    expect(d.factors.map((f) => f.factor)).toEqual([1.5, 1.3333333333]);
  });
});

describe('2º grau', () => {
  it('duas raízes, uma, complexas e linear', () => {
    const r = solveQuadratic(1, -5, 6);
    expect(r.kind).toBe('two');
    expect(r.delta).toBe(1);
    expect(r.roots).toEqual([2, 3]);
    expect(r.vertex).toEqual({ x: 2.5, y: -0.25 });
    expect([r.sum, r.product]).toEqual([5, 6]);
    expect(solveQuadratic(1, 2, 1)).toMatchObject({ kind: 'one', roots: [-1] });
    expect(solveQuadratic(1, 0, 4)).toMatchObject({ kind: 'complex', complex: { re: 0, im: 2 } });
    expect(solveQuadratic(0, 2, -4)).toMatchObject({ kind: 'linear', roots: [2] });
    expect(solveQuadratic(0, 0, 3).kind).toBe('none');
    expect(formatQuadratic(1, -5, 6)).toBe('x² − 5x + 6 = 0');
    expect(formatQuadratic(-2, 0, 1)).toBe('−2x² + 1 = 0');
  });
});

describe('preço por unidade', () => {
  it('compara embalagens na mesma grandeza', () => {
    const r = comparePrices([
      { label: 'Pequeno', price: 4.5, amount: 500, unit: 'g', packs: 1 },
      { label: 'Grande', price: 8, amount: 1, unit: 'kg', packs: 1 },
      { label: 'Leve 3 pague 2', price: 9, amount: 500, unit: 'g', packs: 3 },
    ]);
    expect(r.map((x) => x.perBase)).toEqual([9, 8, 6]);
    expect(r[2].best).toBe(true);
    expect(r[0].overBest).toBe(50);
    expect(() => comparePrices([{ label: 'a', price: 1, amount: 1, unit: 'kg', packs: 1 }, { label: 'b', price: 1, amount: 1, unit: 'l', packs: 1 }])).toThrow();
  });
});

describe('valor da hora', () => {
  it('considera custos, impostos, folgas e tempo cobrável', () => {
    const r = freelanceRate({
      desiredMonthly: 6000,
      monthlyCosts: 1000,
      taxPercent: 20,
      marginPercent: 0,
      hoursPerDay: 8,
      daysPerWeek: 5,
      vacationWeeks: 4,
      holidays: 10,
      billablePercent: 75,
      includeBenefits: false,
    });
    // (6000×12 + 1000×12) / 0,8 = 105.000; dias = 48×5 − 10 = 230; horas = 230×8×0,75 = 1380.
    expect(r.annualRevenue).toBe(105000);
    expect(r.workDaysYear).toBe(230);
    expect(r.billableHoursYear).toBe(1380);
    expect(r.hourly).toBeCloseTo(76.087, 3);
    expect(r.monthlyRevenue).toBe(8750);
  });
});

describe('horas', () => {
  it('lê e formata durações', () => {
    expect(parseDuration('7:30')).toBe(450);
    expect(parseDuration('7h30')).toBe(450);
    expect(parseDuration('7h')).toBe(420);
    expect(parseDuration('45min')).toBe(45);
    expect(parseDuration('1,5')).toBe(90);
    expect(parseDuration('-1:15')).toBe(-75);
    expect(parseDuration('0:00:30')).toBe(0.5);
    expect(() => parseDuration('7:75')).toThrow();
    expect(formatDuration(1530)).toBe('25:30');
    expect(formatDuration(-75)).toBe('−1:15');
    expect(formatDuration(0.5, true)).toBe('0:00:30');
    expect(minutesToDecimal(450)).toBe(7.5);
  });

  it('soma linhas e aponta erros', () => {
    const r = sumDurations('8:00\n7:45 # segunda\n-0:30\n\nabc');
    expect(r.total).toBe(915);
    expect(r.lines.filter((l) => l.error)).toHaveLength(1);
  });

  it('banco de horas com pares de marcação, virada de dia, folga e falta', () => {
    expect(parseClockTime('8')).toBe(480);
    expect(parseClockTime('08h05')).toBe(485);
    const r = timesheet('seg: 08:00 12:00 13:00 17:30\n03/12: 8 12 13 18\nqua: 22:00 06:00\nqui: folga\nsex: falta\n08:00 12:00 13:00', 480);
    expect(r.days.map((d) => d.balance)).toEqual([30, 60, 0, 0, -480, 0]);
    expect(r.days[1].label).toBe('03/12');
    expect(r.days[5].error).toMatch(/ímpar/);
    expect(r.worked).toBe(510 + 540 + 480);
    expect(r.balance).toBe(30 + 60 - 480);
  });

  it('calcula a hora de saída', () => {
    expect(exitTime([480, 720, 780], 480)).toBe(1020);
    expect(formatClockTime(1020)).toBe('17:00');
    expect(exitTime([480, 720], 480)).toBeNull();
  });
});
