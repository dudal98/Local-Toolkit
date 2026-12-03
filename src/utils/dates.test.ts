import { describe, expect, it } from 'vitest';
import {
  addBusinessDays,
  addCalendarDays,
  addMonths,
  brazilHolidays,
  businessDaysBetween,
  dateDiff,
  easterSunday,
  formatClockDuration,
  formatDuration,
  isBusinessDay,
  parseDuration,
  toDayNumber,
  weekdayOf,
  zoneTime,
} from './dates';

describe('calendário', () => {
  it('valida datas e calcula o dia da semana', () => {
    expect(toDayNumber('2026-02-30')).toBeNull();
    expect(toDayNumber('ontem')).toBeNull();
    expect(weekdayOf(toDayNumber('2026-12-02')!)).toBe(3);
    expect(weekdayOf(toDayNumber('1970-01-01')!)).toBe(4);
    expect(weekdayOf(toDayNumber('1969-12-28')!)).toBe(0);
  });
  it('diferença em dias e em anos, meses e dias', () => {
    expect(dateDiff('2024-01-31', '2024-03-01')).toMatchObject({ totalDays: 30, years: 0, months: 1, days: 1 });
    expect(dateDiff('2020-05-10', '2026-12-02')).toMatchObject({ years: 6, months: 6, days: 22 });
    expect(dateDiff('2026-01-10', '2026-01-01')).toMatchObject({ totalDays: -9, days: -9 });
    expect(dateDiff('2026-01-01', '2026-01-18')).toMatchObject({ weeks: 2, weekRemainder: 3 });
    expect(dateDiff('x', '2026-01-01')).toBeNull();
  });
  it('soma dias e meses', () => {
    expect(addCalendarDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29');
    expect(addMonths('2026-03-15', -3)).toBe('2025-12-15');
  });
});

describe('feriados e dias úteis', () => {
  it('Páscoa e feriados móveis', () => {
    expect(easterSunday(2024)).toBe('2024-03-31');
    expect(easterSunday(2025)).toBe('2025-04-20');
    expect(easterSunday(2026)).toBe('2026-04-05');
    const h2026 = brazilHolidays(2026).map((h) => h.date);
    expect(h2026).toContain('2026-04-03');
    expect(h2026).toContain('2026-11-20');
    expect(h2026).not.toContain('2026-02-16');
    expect(brazilHolidays(2023).map((h) => h.date)).not.toContain('2023-11-20');
    const optional = brazilHolidays(2026, true).filter((h) => h.optional).map((h) => h.date);
    expect(optional).toEqual(['2026-02-16', '2026-02-17', '2026-06-04']);
  });
  it('conta dias úteis como prazo (sem o dia inicial, com o final)', () => {
    expect(businessDaysBetween('2026-11-13', '2026-11-23')).toEqual({ count: 5, holidaysSkipped: ['2026-11-20'] });
    expect(businessDaysBetween('2026-11-13', '2026-11-23', { holidays: false })!.count).toBe(6);
    expect(businessDaysBetween('2026-11-23', '2026-11-13')!.count).toBe(-5);
    expect(businessDaysBetween('2026-02-13', '2026-02-18', { includeOptional: true })!.count).toBe(1);
    expect(businessDaysBetween('2026-03-02', '2026-03-03', { extra: ['2026-03-03'] })!.count).toBe(0);
  });
  it('avança e recua dias úteis', () => {
    expect(addBusinessDays('2026-11-19', 1)).toBe('2026-11-23');
    expect(addBusinessDays('2026-11-19', 1, { holidays: false })).toBe('2026-11-20');
    expect(addBusinessDays('2026-11-23', -1)).toBe('2026-11-19');
    expect(addBusinessDays('2026-11-19', 0)).toBe('2026-11-19');
    expect(isBusinessDay('2026-12-25')).toBe(false);
    expect(isBusinessDay('2026-12-24')).toBe(true);
  });
});

describe('duração e fusos', () => {
  it('lê vários formatos de duração', () => {
    expect(parseDuration('1h 30min')).toBe(5400);
    expect(parseDuration('1h e 30 minutos')).toBe(5400);
    expect(parseDuration('2d 4h')).toBe(187200);
    expect(parseDuration('1:30:15')).toBe(5415);
    expect(parseDuration('45:10')).toBe(2710);
    expect(parseDuration('90')).toBe(90);
    expect(parseDuration('1,5h')).toBe(5400);
    expect(parseDuration('1:75')).toBeNull();
    expect(parseDuration('abc')).toBeNull();
    expect(parseDuration('2 semanas')).toBeNull();
  });
  it('formata duração', () => {
    expect(formatDuration(3725)).toBe('1 h 2 min 5 s');
    expect(formatDuration(0)).toBe('0 s');
    expect(formatDuration(-90)).toBe('-1 min 30 s');
    expect(formatClockDuration(90000)).toBe('25:00:00');
  });
  it('hora em outros fusos', () => {
    const ms = Date.UTC(2026, 0, 15, 12, 0, 0);
    expect(zoneTime(ms, 'America/Sao_Paulo')).toMatchObject({ time: '09:00', date: '15/01/2026', offset: 'UTC-03:00' });
    expect(zoneTime(ms, 'Asia/Tokyo')).toMatchObject({ time: '21:00', offsetMinutes: 540 });
    expect(zoneTime(ms, 'UTC').offset).toBe('UTC+00:00');
  });
});
