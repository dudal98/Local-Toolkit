import { describe, expect, it } from 'vitest';
import {
  analyzeAspectRatio,
  buildComparisonTable,
  calculateBreakEven,
  calculateCompoundInterest,
  calculateDescriptiveStats,
  calculateRuleOf72,
  convertUnit,
  gcd,
  parseNumberSeries,
  percentDelta,
  scaleByAspectRatio,
  whatPercentOf,
} from './utilities';

describe('utilities utils - unit converter', () => {
  it('converts length, mass, speed, time, area, volume', () => {
    expect(convertUnit('length', 1, 'km', 'm').value).toBeCloseTo(1000, 6);
    expect(convertUnit('mass', 1, 'lb', 'kg').value).toBeCloseTo(0.45359237, 6);
    expect(convertUnit('speed', 36, 'kmh', 'mps').value).toBeCloseTo(10, 6);
    expect(convertUnit('time', 2, 'h', 'min').value).toBeCloseTo(120, 6);
    expect(convertUnit('area', 1, 'ha', 'm2').value).toBeCloseTo(10_000, 6);
    expect(convertUnit('volume', 1, 'm3', 'l').value).toBeCloseTo(1000, 6);
  });

  it('guards temperature below absolute zero (0 K)', () => {
    expect(convertUnit('temperature', 0, 'C', 'F').value).toBeCloseTo(32, 6);
    expect(convertUnit('temperature', -273.15, 'C', 'K').value).toBeCloseTo(0, 6);
    const impossible = convertUnit('temperature', -300, 'C', 'K');
    expect(impossible.valid).toBe(false);
    expect(impossible.error).toContain('zero absoluto');
  });

  it('compares SI vs IEC digital storage units in the same category', () => {
    const table = buildComparisonTable('data', 1, 'GiB');
    expect(table.valid).toBe(true);
    const gb = table.rows.find((r) => r.unit.id === 'GB');
    const mib = table.rows.find((r) => r.unit.id === 'MiB');
    expect(gb?.value).toBeCloseTo(1.073741824, 6);
    expect(mib?.value).toBeCloseTo(1024, 6);
  });
});

describe('utilities utils - aspect ratio', () => {
  it('simplifies ratio via GCD, computes MP and CSS snippet, and scales dimensions', () => {
    expect(gcd(1920, 1080)).toBe(120);
    const analysis = analyzeAspectRatio(1920, 1080);
    expect(analysis.valid).toBe(true);
    expect(analysis.simplifiedRatio).toBe('16:9');
    expect(analysis.megapixels).toBe(2.07);
    expect(analysis.orientation).toBe('paisagem');
    expect(analysis.cssAspectRatio).toBe('aspect-ratio: 16 / 9;');

    const scaled = scaleByAspectRatio(1280, 'width', 16, 9);
    expect(scaled).toEqual({ valid: true, width: 1280, height: 720 });
  });
});

describe('utilities utils - financial & descriptive math', () => {
  it('computes compound interest including 0% rate cleanly', () => {
    const zeroRate = calculateCompoundInterest({
      principal: 1000,
      monthlyContribution: 100,
      annualRatePercent: 0,
      years: 2,
    });
    expect(zeroRate.valid).toBe(true);
    expect(zeroRate.finalBalance).toBe(3400);
    expect(zeroRate.totalInterest).toBe(0);

    const grown = calculateCompoundInterest({
      principal: 1000,
      monthlyContribution: 0,
      annualRatePercent: 12,
      years: 1,
      compounding: 'annual',
    });
    expect(grown.finalBalance).toBe(1120);
  });

  it('computes Rule of 72, percentages, break-even, and descriptive stats', () => {
    const r72 = calculateRuleOf72(8);
    expect(r72.valid).toBe(true);
    expect(r72.yearsRule72).toBe(9);
    expect(calculateRuleOf72(0).valid).toBe(false);

    expect(whatPercentOf(25, 200).value).toBe(12.5);
    expect(whatPercentOf(1, 0).valid).toBe(false);
    expect(percentDelta(100, 150).percent).toBe(50);

    const nums = parseNumberSeries('10, 20, 20, 40, 50');
    const stats = calculateDescriptiveStats(nums);
    expect(stats.count).toBe(5);
    expect(stats.mean).toBe(28);
    expect(stats.median).toBe(20);
    expect(stats.mode).toEqual([20]);
    expect(stats.q1).toBe(15);
    expect(stats.q3).toBe(45);
    expect(stats.iqr).toBe(30);

    const be = calculateBreakEven(5000, 100, 60);
    expect(be.valid).toBe(true);
    expect(be.breakEvenUnits).toBe(125);
    expect(calculateBreakEven(5000, 50, 60).valid).toBe(false);
  });
});
