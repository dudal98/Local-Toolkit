// Cálculos de calendário puros. As datas viajam como "AAAA-MM-DD" e são tratadas
// em UTC para que horário de verão e fuso não mudem a contagem de dias.

const DAY_MS = 86_400_000;

/** Converte "AAAA-MM-DD" em número de dias desde 1970-01-01 (ou null se inválida). */
export function toDayNumber(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
  return Math.round(t / DAY_MS);
}

export function fromDayNumber(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** 0 = domingo ... 6 = sábado. */
export function weekdayOf(day: number): number {
  return (((day + 4) % 7) + 7) % 7; // 1970-01-01 foi quinta-feira
}

export const WEEKDAY_NAMES = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'] as const;

/** "AAAA-MM-DD" → "DD/MM/AAAA". */
export function formatBr(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export interface DateDiff {
  /** Negativo quando o fim vem antes do início. */
  totalDays: number;
  weeks: number;
  weekRemainder: number;
  years: number;
  months: number;
  days: number;
}

/** Diferença entre duas datas em dias corridos e em anos, meses e dias de calendário. */
export function dateDiff(startIso: string, endIso: string): DateDiff | null {
  const a = toDayNumber(startIso);
  const b = toDayNumber(endIso);
  if (a === null || b === null) return null;
  const sign = b >= a ? 1 : -1;
  const [from, to] = sign === 1 ? [startIso, endIso] : [endIso, startIso];
  const [y1, m1] = from.split('-').map(Number);
  const [y2, m2] = to.split('-').map(Number);
  const toDay = toDayNumber(to)!;
  // Meses inteiros que cabem no intervalo; o resto vira dias.
  let totalMonths = (y2 - y1) * 12 + (m2 - m1);
  let anchor = toDayNumber(addMonths(from, totalMonths)!)!;
  if (anchor > toDay) {
    totalMonths -= 1;
    anchor = toDayNumber(addMonths(from, totalMonths)!)!;
  }
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  const days = toDay - anchor;
  const totalDays = b - a;
  const abs = Math.abs(totalDays);
  return { totalDays, weeks: Math.floor(abs / 7), weekRemainder: abs % 7, years: years * sign, months: months * sign, days: days * sign };
}

export function addCalendarDays(iso: string, n: number): string | null {
  const d = toDayNumber(iso);
  return d === null || !Number.isInteger(n) ? null : fromDayNumber(d + n);
}

/** Soma meses mantendo o dia, ou usando o último dia do mês quando ele não existe (31/01 + 1 mês = 28/02). */
export function addMonths(iso: string, n: number): string | null {
  if (toDayNumber(iso) === null || !Number.isInteger(n)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = total - ny * 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return fromDayNumber(Math.round(Date.UTC(ny, nm, Math.min(d, last)) / DAY_MS));
}

// ---------------------------------------------------------------- feriados

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher, calendário gregoriano). */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export interface Holiday {
  date: string;
  name: string;
  /** Ponto facultativo (Carnaval, Corpus Christi), não feriado nacional por lei. */
  optional: boolean;
}

/** Feriados nacionais do Brasil e, opcionalmente, os pontos facultativos mais comuns. */
export function brazilHolidays(year: number, includeOptional = false): Holiday[] {
  const easter = toDayNumber(easterSunday(year))!;
  const fixed = (md: string, name: string): Holiday => ({ date: `${year}-${md}`, name, optional: false });
  const moving = (offset: number, name: string, optional: boolean): Holiday => ({ date: fromDayNumber(easter + offset), name, optional });
  const list: Holiday[] = [
    fixed('01-01', 'Confraternização Universal'),
    moving(-2, 'Sexta-feira Santa', false),
    fixed('04-21', 'Tiradentes'),
    fixed('05-01', 'Dia do Trabalho'),
    fixed('09-07', 'Independência do Brasil'),
    fixed('10-12', 'Nossa Senhora Aparecida'),
    fixed('11-02', 'Finados'),
    fixed('11-15', 'Proclamação da República'),
    fixed('12-25', 'Natal'),
  ];
  // Lei 14.759/2023: Dia Nacional de Zumbi e da Consciência Negra, feriado a partir de 2024.
  if (year >= 2024) list.push(fixed('11-20', 'Consciência Negra'));
  if (includeOptional) {
    list.push(moving(-48, 'Carnaval (segunda-feira)', true), moving(-47, 'Carnaval (terça-feira)', true), moving(60, 'Corpus Christi', true));
  }
  return list.sort((x, y) => x.date.localeCompare(y.date));
}

export interface BusinessDayOptions {
  /** Considera feriados nacionais (padrão: sim). */
  holidays?: boolean;
  /** Também pula Carnaval e Corpus Christi. */
  includeOptional?: boolean;
  /** Datas extras a pular (feriados locais), em "AAAA-MM-DD". */
  extra?: readonly string[];
}

function holidayChecker(opts: BusinessDayOptions) {
  const cache = new Map<number, Set<string>>();
  const extra = new Set(opts.extra ?? []);
  return (day: number) => {
    const iso = fromDayNumber(day);
    if (extra.has(iso)) return true;
    if (opts.holidays === false) return false;
    const year = Number(iso.slice(0, 4));
    let set = cache.get(year);
    if (!set) {
      set = new Set(brazilHolidays(year, opts.includeOptional).map((h) => h.date));
      cache.set(year, set);
    }
    return set.has(iso);
  };
}

export function isBusinessDay(iso: string, opts: BusinessDayOptions = {}): boolean {
  const day = toDayNumber(iso);
  if (day === null) return false;
  const wd = weekdayOf(day);
  return wd !== 0 && wd !== 6 && !holidayChecker(opts)(day);
}

/**
 * Dias úteis entre as datas, como em prazos: não conta o dia inicial e conta o final.
 * Retorna também os feriados que caíram em dia de semana no intervalo.
 */
export function businessDaysBetween(startIso: string, endIso: string, opts: BusinessDayOptions = {}): { count: number; holidaysSkipped: string[] } | null {
  const a = toDayNumber(startIso);
  const b = toDayNumber(endIso);
  if (a === null || b === null) return null;
  if (Math.abs(b - a) > 366 * 200) return null;
  const isHoliday = holidayChecker(opts);
  const step = b >= a ? 1 : -1;
  let count = 0;
  const holidaysSkipped: string[] = [];
  for (let d = a + step; step === 1 ? d <= b : d >= b; d += step) {
    const wd = weekdayOf(d);
    if (wd === 0 || wd === 6) continue;
    if (isHoliday(d)) {
      holidaysSkipped.push(fromDayNumber(d));
      continue;
    }
    count++;
  }
  return { count: count * step, holidaysSkipped };
}

/** Avança (ou recua, se negativo) `n` dias úteis a partir da data. */
export function addBusinessDays(iso: string, n: number, opts: BusinessDayOptions = {}): string | null {
  let day = toDayNumber(iso);
  if (day === null || !Number.isInteger(n) || Math.abs(n) > 100_000) return null;
  const isHoliday = holidayChecker(opts);
  const step = n >= 0 ? 1 : -1;
  let left = Math.abs(n);
  while (left > 0) {
    day += step;
    const wd = weekdayOf(day);
    if (wd !== 0 && wd !== 6 && !isHoliday(day)) left--;
  }
  return fromDayNumber(day);
}

// ---------------------------------------------------------------- duração

/**
 * Lê durações como "1h 30m", "2d 4h", "90min", "1:30:15", "45:10" (min:seg) ou só
 * segundos ("3600"). Retorna segundos.
 */
export function parseDuration(text: string): number | null {
  const s = text.trim().toLowerCase().replace(',', '.');
  if (!s) return null;
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s);
  const clock = /^(\d+):(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/.exec(s);
  if (clock) {
    const [a, b, c] = [Number(clock[1]), Number(clock[2]), clock[3] !== undefined ? Number(clock[3]) : null];
    if (b >= 60 || (c !== null && c >= 60)) return null;
    return c === null ? a * 60 + b : a * 3600 + b * 60 + c;
  }
  const units: Record<string, number> = { d: 86400, dia: 86400, dias: 86400, h: 3600, hr: 3600, hora: 3600, horas: 3600, m: 60, min: 60, mins: 60, minuto: 60, minutos: 60, s: 1, seg: 1, segundo: 1, segundos: 1 };
  const re = /(\d+(?:\.\d+)?)\s*([a-z]+)/g;
  let total = 0;
  let found = false;
  for (const m of s.matchAll(re)) {
    const unit = units[m[2]];
    if (unit === undefined) return null;
    total += Number(m[1]) * unit;
    found = true;
  }
  // Sobrou algo além das partes reconhecidas e de conectores ("1h e 30min")?
  const leftover = s.replace(re, ' ').replace(/\be\b/g, ' ').trim();
  return found && leftover === '' ? total : null;
}

export interface DurationParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export function splitDuration(totalSeconds: number): DurationParts {
  let rest = Math.round(Math.abs(totalSeconds));
  const days = Math.floor(rest / 86400);
  rest -= days * 86400;
  const hours = Math.floor(rest / 3600);
  rest -= hours * 3600;
  const minutes = Math.floor(rest / 60);
  return { days, hours, minutes, seconds: rest - minutes * 60 };
}

export function formatDuration(totalSeconds: number): string {
  const p = splitDuration(totalSeconds);
  const parts = [p.days && `${p.days} d`, p.hours && `${p.hours} h`, p.minutes && `${p.minutes} min`, p.seconds && `${p.seconds} s`].filter(Boolean);
  return (totalSeconds < 0 ? '-' : '') + (parts.length ? parts.join(' ') : '0 s');
}

/** "HH:MM:SS" (horas podem passar de 24). */
export function formatClockDuration(totalSeconds: number): string {
  const abs = Math.round(Math.abs(totalSeconds));
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;
  return `${totalSeconds < 0 ? '-' : ''}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// ---------------------------------------------------------------- relógio mundial

export interface ZoneTime {
  zone: string;
  time: string;
  date: string;
  /** Diferença para UTC, ex: "UTC-03:00". */
  offset: string;
  offsetMinutes: number;
}

export function zoneTime(ms: number, zone: string): ZoneTime {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(ms));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'));
  const offsetMinutes = Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60000);
  const sign = offsetMinutes < 0 ? '-' : '+';
  const abs = Math.abs(offsetMinutes);
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    zone,
    time: `${pad(get('hour') % 24)}:${pad(get('minute'))}`,
    date: `${pad(get('day'))}/${pad(get('month'))}/${get('year')}`,
    offset: `UTC${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`,
    offsetMinutes,
  };
}
