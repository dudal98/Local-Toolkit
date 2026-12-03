import { describe, expect, it } from 'vitest';
import {
  combinationsBig,
  decimalToFraction,
  divisors,
  evaluateExpression,
  factorialBig,
  formatCalcNumber,
  formatFactors,
  formatMixed,
  fractionOp,
  fromRoman,
  gcdLcm,
  isPrime,
  nextPrime,
  parseFraction,
  primeFactors,
  primesUpTo,
  toRoman,
} from './math-tools';
import { integerToWords, moneyToWords, ordinalToWords, parseMoneyToCents } from './extenso';
import { drawNumbers, parseList, pickItems, rollDice, shuffle, splitTeams } from './random-tools';
import { ageOn, bmi, calories, energyCost, ethanolOrGasoline, formatClock, fuelTrip, macroPlan, paceFrom, parseClock, riegel, splitBill } from './health-costs';

describe('calculadora', () => {
  const ev = (s: string, mode: 'deg' | 'rad' = 'deg') => evaluateExpression(s, mode);
  it('precedência, potência e unário', () => {
    expect(ev('2 + 3 * 4')).toBe(14);
    expect(ev('(2 + 3) * 4')).toBe(20);
    expect(ev('-2^2')).toBe(-4);
    expect(ev('2^3^2')).toBe(512);
    expect(ev('2^-1')).toBe(0.5);
    expect(ev('10 mod 3')).toBe(1);
    expect(ev('-7 mod 3')).toBe(2);
    expect(ev('50%')).toBe(0.5);
    expect(ev('200 * 15%')).toBe(30);
  });
  it('vírgula decimal, multiplicação implícita, funções e constantes', () => {
    expect(ev('2,5 × 2')).toBe(5);
    expect(ev('2pi')).toBeCloseTo(2 * Math.PI);
    expect(ev('3(4+1)')).toBe(15);
    expect(ev('sin(30)')).toBeCloseTo(0.5);
    expect(ev('cos 90')).toBe(0);
    expect(ev('sin(pi/2)', 'rad')).toBe(1);
    expect(ev('sqrt(16) + √9')).toBe(7);
    expect(ev('log(1000) + ln(e)')).toBe(4);
    expect(ev('5!')).toBe(120);
    expect(ev('root(27; 3)')).toBeCloseTo(3);
    expect(ev('max(1; 9; 4)')).toBe(9);
    expect(ev('ncr(5; 2)')).toBe(10);
    expect(evaluateExpression('ans * 2', 'deg', 21)).toBe(42);
  });
  it('erros claros', () => {
    expect(() => ev('1/0')).toThrow(/zero/);
    expect(() => ev('sqrt(-1)')).toThrow(/negativo/);
    expect(() => ev('2 +')).toThrow();
    expect(() => ev('(2')).toThrow(/\)/);
    expect(() => ev('foo(2)')).toThrow(/desconhecido/);
    expect(() => ev('tan(90)')).toThrow(/indefinida/);
  });
  it('formata sem lixo de ponto flutuante', () => {
    expect(formatCalcNumber(0.1 + 0.2)).toBe('0.3');
    expect(formatCalcNumber(1e20)).toBe('1e+20');
    expect(formatCalcNumber(1 / 0)).toBe('∞');
  });
});

describe('frações', () => {
  it('lê, opera e simplifica', () => {
    expect(parseFraction('6/8')).toEqual({ num: 3, den: 4 });
    expect(parseFraction('1 1/2')).toEqual({ num: 3, den: 2 });
    expect(parseFraction('-2 1/4')).toEqual({ num: -9, den: 4 });
    expect(parseFraction('0,75')).toEqual({ num: 3, den: 4 });
    expect(fractionOp({ num: 1, den: 2 }, { num: 1, den: 3 }, '+')).toEqual({ num: 5, den: 6 });
    expect(fractionOp({ num: 3, den: 4 }, { num: 2, den: 3 }, '÷')).toEqual({ num: 9, den: 8 });
    expect(formatMixed({ num: 9, den: 8 })).toBe('1 1/8');
    expect(formatMixed({ num: -9, den: 4 })).toBe('-2 1/4');
    expect(decimalToFraction(0.333333333333)).toEqual({ num: 1, den: 3 });
    expect(decimalToFraction(Math.PI, 1000)).toEqual({ num: 355, den: 113 });
    expect(() => parseFraction('1/0')).toThrow();
  });
});

describe('números', () => {
  it('primos e fatoração', () => {
    expect(isPrime(97)).toBe(true);
    expect(isPrime(1)).toBe(false);
    expect(isPrime(2147483647)).toBe(true);
    expect(primeFactors(360)).toEqual([
      [2, 3],
      [3, 2],
      [5, 1],
    ]);
    expect(formatFactors(primeFactors(360))).toBe('2³ × 3² × 5');
    expect(primesUpTo(30)).toEqual([2, 3, 5, 7, 11, 13, 17, 19, 23, 29]);
    expect(nextPrime(90)).toBe(97);
    expect(divisors(28)).toEqual([1, 2, 4, 7, 14, 28]);
  });
  it('MDC, MMC, fatorial e combinações', () => {
    expect(gcdLcm([12, 18, 30])).toEqual({ gcd: 6n, lcm: 180n });
    expect(gcdLcm(Array.from({ length: 30 }, (_, i) => i + 1)).lcm).toBe(2329089562800n);
    expect(factorialBig(25)).toBe(15511210043330985984000000n);
    expect(combinationsBig(60, 6)).toBe(50063860n);
    expect(combinationsBig(10, 3, true)).toBe(720n);
  });
  it('romanos', () => {
    expect(toRoman(1994)).toBe('MCMXCIV');
    expect(toRoman(3999)).toBe('MMMCMXCIX');
    expect(fromRoman('mmxxvi')).toBe(2026);
    expect(() => fromRoman('IIII')).toThrow();
    expect(() => toRoman(0)).toThrow();
  });
});

describe('por extenso', () => {
  it('inteiros com as regras do "e"', () => {
    expect(integerToWords(0)).toBe('zero');
    expect(integerToWords(100)).toBe('cem');
    expect(integerToWords(101)).toBe('cento e um');
    expect(integerToWords(1000)).toBe('mil');
    expect(integerToWords(1001)).toBe('mil e um');
    expect(integerToWords(1100)).toBe('mil e cem');
    expect(integerToWords(1234)).toBe('mil duzentos e trinta e quatro');
    expect(integerToWords(2_500_000)).toBe('dois milhões e quinhentos mil');
    expect(integerToWords(1_000_001)).toBe('um milhão e um');
    expect(integerToWords(1_200_300)).toBe('um milhão duzentos mil e trezentos');
    expect(integerToWords(-15)).toBe('menos quinze');
  });
  it('feminino', () => {
    expect(integerToWords(2201, 'f')).toBe('duas mil duzentas e uma');
    expect(integerToWords(2_000_000, 'f')).toBe('dois milhões');
  });
  it('reais e centavos', () => {
    expect(moneyToWords(parseMoneyToCents('1.234,56'))).toBe('mil duzentos e trinta e quatro reais e cinquenta e seis centavos');
    expect(moneyToWords(parseMoneyToCents('R$ 1,00'))).toBe('um real');
    expect(moneyToWords(parseMoneyToCents('0,01'))).toBe('um centavo de real');
    expect(moneyToWords(parseMoneyToCents('1000000'))).toBe('um milhão de reais');
    expect(moneyToWords(parseMoneyToCents('2.000.000,50'))).toBe('dois milhões de reais e cinquenta centavos');
    expect(moneyToWords(parseMoneyToCents('10.5'))).toBe('dez reais e cinquenta centavos');
    expect(() => parseMoneyToCents('12,345')).toThrow();
  });
  it('ordinais', () => {
    expect(ordinalToWords(23)).toBe('vigésimo terceiro');
    expect(ordinalToWords(1001, 'f')).toBe('milésima primeira');
  });
});

describe('sorteios', () => {
  it('números sem repetição dentro do intervalo', () => {
    const n = drawNumbers(1, 60, 6, true);
    expect(new Set(n).size).toBe(6);
    expect(n.every((x) => x >= 1 && x <= 60)).toBe(true);
    expect(drawNumbers(5, 5, 3, false)).toEqual([5, 5, 5]);
    expect(() => drawNumbers(1, 3, 4, true)).toThrow();
  });
  it('listas, grupos e dados', () => {
    expect(parseList('Ana, Bia; Caio')).toEqual(['Ana', 'Bia', 'Caio']);
    expect(parseList('Ana\n\n Bia \n')).toEqual(['Ana', 'Bia']);
    expect(shuffle([1, 2, 3, 4]).sort()).toEqual([1, 2, 3, 4]);
    expect(pickItems(['a', 'b', 'c'], 2)).toHaveLength(2);
    const teams = splitTeams([1, 2, 3, 4, 5], 2);
    expect(teams.map((t) => t.length).sort()).toEqual([2, 3]);
    const d = rollDice('3d6+2');
    expect(d.rolls).toHaveLength(3);
    expect(d.total).toBe(d.rolls.reduce((a, b) => a + b, 0) + 2);
    expect(rollDice('d20').notation).toBe('1d20');
    expect(() => rollDice('2x6')).toThrow();
  });
});

describe('saúde', () => {
  it('IMC e calorias', () => {
    const r = bmi(70, 175);
    expect(r.bmi).toBeCloseTo(22.86, 2);
    expect(r.category).toBe('Peso normal');
    expect(r.healthyMin).toBeCloseTo(56.66, 1);
    expect(bmi(95, 170).category).toBe('Obesidade grau I');
    const c = calories('m', 70, 175, 30, 1.55);
    expect(c.bmr).toBeCloseTo(1648.75);
    expect(c.tdee).toBeCloseTo(2555.56, 1);
    expect(calories('f', 60, 165, 40, 1.2).bmr).toBeCloseTo(1270.25);
  });
  it('macros: proteína por kg, gordura em % e resto em carboidrato', () => {
    const m = macroPlan(2000, 70, 2, 25);
    expect(m.protein.grams).toBe(140);
    expect(m.protein.kcal).toBe(560);
    expect(m.fat.kcal).toBe(500);
    expect(m.fat.grams).toBeCloseTo(55.56, 2);
    expect(m.carbs.kcal).toBe(940);
    expect(m.carbs.grams).toBe(235);
    expect(m.protein.percent + m.fat.percent + m.carbs.percent).toBeCloseTo(100);
    expect(m.fiberG).toBe(28);
    expect(m.overflow).toBe(false);
    const tight = macroPlan(1200, 100, 2.5, 40);
    expect(tight.overflow).toBe(true);
    expect(tight.carbs.grams).toBe(0);
    expect(() => macroPlan(0, 70, 2, 25)).toThrow();
  });
  it('idade e próximo aniversário (inclusive 29/02)', () => {
    const a = ageOn('1990-05-20', '2026-12-02');
    expect([a.years, a.months, a.days]).toEqual([36, 6, 12]);
    expect(a.nextBirthday).toBe('2027-05-20');
    expect(a.nextAge).toBe(37);
    expect(a.bornWeekday).toBe('domingo');
    const leap = ageOn('2000-02-29', '2027-02-01');
    expect(leap.nextBirthday).toBe('2027-02-28');
    expect(leap.daysToBirthday).toBe(27);
    expect(() => ageOn('2030-01-01', '2026-01-01')).toThrow();
  });
  it('ritmo de corrida', () => {
    expect(parseClock('25:00')).toBe(1500);
    expect(parseClock('1:02:30')).toBe(3750);
    expect(() => parseClock('5:75')).toThrow();
    const p = paceFrom(1500, 5);
    expect(formatClock(p.paceSeconds)).toBe('5:00');
    expect(p.speedKmh).toBe(12);
    expect(formatClock(riegel(1500, 5, 10))).toBe('52:07');
    expect(formatClock(3750)).toBe('1:02:30');
  });
});

describe('custos', () => {
  it('viagem e etanol x gasolina', () => {
    const t = fuelTrip(200, 12.5, 6, true, 4);
    expect(t.liters).toBe(32);
    expect(t.cost).toBe(192);
    expect(t.perPerson).toBe(48);
    expect(ethanolOrGasoline(4.2, 6).best).toBe('empate');
    expect(ethanolOrGasoline(3.99, 6).best).toBe('etanol');
    expect(ethanolOrGasoline(4.5, 6).best).toBe('gasolina');
    const real = ethanolOrGasoline(4.5, 6, 9, 12);
    expect(real.threshold).toBe(0.75);
    expect(real.best).toBe('empate');
  });
  it('energia e divisão da conta', () => {
    const e = energyCost(5500, 0.5, 30, 0.9);
    expect(e.kwhMonth).toBe(82.5);
    expect(e.costMonth).toBeCloseTo(74.25);
    const b = splitBill(300, 4, 10, 5);
    expect(b.total).toBe(350);
    expect(b.perPerson).toBe(87.5);
    expect(b.perPersonRounded).toBe(88);
    expect(b.leftover).toBe(2);
    expect(splitBill(100, 3, 0, 0, 0).perPersonRounded).toBeCloseTo(33.34);
  });
});
