import { getLang } from '../i18n';

// Cron (5 campos) e permissões chmod, em TypeScript puro.

// ---------------------------------------------------------------------------
// Cron

const MONTH_NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DOW_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTHS_PT = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const DOW_PT = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const DOW_PLURAL = ['domingos', 'segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados'];

export const CRON_MACROS: Record<string, string> = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *',
};

interface FieldSpec {
  name: string;
  min: number;
  max: number;
  names?: string[];
  namesOffset?: number;
}

const FIELDS: FieldSpec[] = [
  { name: 'minuto', min: 0, max: 59 },
  { name: 'hora', min: 0, max: 23 },
  { name: 'dia do mês', min: 1, max: 31 },
  { name: 'mês', min: 1, max: 12, names: MONTH_NAMES, namesOffset: 1 },
  { name: 'dia da semana', min: 0, max: 7, names: DOW_NAMES, namesOffset: 0 },
];

export interface CronSchedule {
  fields: string[];
  minutes: number[];
  hours: number[];
  days: number[];
  months: number[];
  weekdays: number[];
  /** Campo de dia do mês começa com * (sem restrição). */
  daysAny: boolean;
  weekdaysAny: boolean;
}

function parseValue(token: string, spec: FieldSpec): number {
  const up = token.toUpperCase();
  if (spec.names) {
    const idx = spec.names.indexOf(up);
    if (idx >= 0) return idx + (spec.namesOffset ?? 0);
  }
  if (!/^\d+$/.test(token)) throw new Error(`Valor inválido no campo ${spec.name}: "${token}".`);
  const n = Number(token);
  if (n < spec.min || n > spec.max) throw new Error(`O campo ${spec.name} aceita de ${spec.min} a ${spec.max} (recebeu ${n}).`);
  return n;
}

function parseField(field: string, spec: FieldSpec): number[] {
  const values = new Set<number>();
  for (const part of field.split(',')) {
    if (!part) throw new Error(`Lista vazia no campo ${spec.name}.`);
    const [rangePart, stepPart, extra] = part.split('/');
    if (extra !== undefined) throw new Error(`Passo inválido no campo ${spec.name}.`);
    let step = 1;
    if (stepPart !== undefined) {
      if (!/^\d+$/.test(stepPart) || Number(stepPart) === 0) throw new Error(`Passo inválido no campo ${spec.name}: "${stepPart}".`);
      step = Number(stepPart);
    }
    let lo: number;
    let hi: number;
    if (rangePart === '*' || rangePart === '?') {
      lo = spec.min;
      hi = spec.name === 'dia da semana' ? 6 : spec.max;
    } else if (rangePart.includes('-')) {
      const [a, b] = rangePart.split('-');
      lo = parseValue(a, spec);
      hi = parseValue(b, spec);
      if (lo > hi) throw new Error(`Intervalo invertido no campo ${spec.name}: ${rangePart}.`);
    } else {
      lo = parseValue(rangePart, spec);
      hi = stepPart !== undefined ? (spec.name === 'dia da semana' ? 6 : spec.max) : lo;
    }
    for (let v = lo; v <= hi; v += step) values.add(spec.name === 'dia da semana' && v === 7 ? 0 : v);
  }
  return [...values].sort((x, y) => x - y);
}

export function parseCron(expression: string): CronSchedule {
  let expr = expression.trim();
  if (!expr) throw new Error('Informe uma expressão cron.');
  if (expr.startsWith('@')) {
    const m = CRON_MACROS[expr.toLowerCase()];
    if (!m) throw new Error(expr.toLowerCase() === '@reboot' ? '@reboot roda só na inicialização e não tem horários.' : `Atalho desconhecido: ${expr}.`);
    expr = m;
  }
  const fields = expr.split(/\s+/);
  if (fields.length !== 5) throw new Error(`Use 5 campos (minuto hora dia mês dia-da-semana); recebi ${fields.length}.`);
  const [minutes, hours, days, months, weekdays] = fields.map((f, i) => parseField(f, FIELDS[i]));
  return { fields, minutes, hours, days, months, weekdays, daysAny: fields[2].startsWith('*') || fields[2] === '?', weekdaysAny: fields[4].startsWith('*') || fields[4] === '?' };
}

function joinPt(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} e ${items.at(-1)}`;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Descreve um campo pelo texto original (mantém "a cada 15" em vez de listar tudo). */
function describeField(field: string, spec: FieldSpec, fmt: (n: number) => string, unitPlural: string): string | null {
  if (field === '*' || field === '?') return null;
  const step = /^\*\/(\d+)$/.exec(field);
  if (step) return `a cada ${step[1]} ${unitPlural}`;
  const parts = field.split(',').map((p) => {
    const [range, st] = p.split('/');
    if (range.includes('-')) {
      const [a, b] = range.split('-').map((x) => parseValue(x, spec));
      return `${st ? `a cada ${st} ${unitPlural} ` : ''}de ${fmt(a)} a ${fmt(b)}`;
    }
    if (range === '*') return `a cada ${st} ${unitPlural}`;
    const v = parseValue(range, spec);
    return st ? `a cada ${st} ${unitPlural} a partir de ${fmt(v)}` : fmt(v);
  });
  return joinPt(parts);
}

const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DOW_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function joinEn(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

/** Igual a describeField, em inglês. */
function describeFieldEn(field: string, spec: FieldSpec, fmt: (n: number) => string, unitPlural: string): string | null {
  if (field === '*' || field === '?') return null;
  const step = /^\*\/(\d+)$/.exec(field);
  if (step) return `every ${step[1]} ${unitPlural}`;
  const parts = field.split(',').map((p) => {
    const [range, st] = p.split('/');
    if (range.includes('-')) {
      const [a, b] = range.split('-').map((x) => parseValue(x, spec));
      return `${st ? `every ${st} ${unitPlural} ` : ''}from ${fmt(a)} through ${fmt(b)}`;
    }
    if (range === '*') return `every ${st} ${unitPlural}`;
    const v = parseValue(range, spec);
    return st ? `every ${st} ${unitPlural} starting at ${fmt(v)}` : fmt(v);
  });
  return joinEn(parts);
}

/** Descrição em inglês de uma expressão cron. */
function describeCronEn(expression: string): string {
  const s = parseCron(expression);
  const [mF, hF, dF, moF, wF] = s.fields;
  let time: string;
  const simpleMinute = /^\d+$/.test(mF);
  const hourList = /^\d+(,\d+)*$/.test(hF);
  if (simpleMinute && hourList) {
    time = `At ${joinEn(s.hours.map((h) => `${pad2(h)}:${pad2(s.minutes[0])}`))}`;
  } else {
    const min = mF === '*' ? 'Every minute' : /^\*\/\d+$/.test(mF) ? `E${describeFieldEn(mF, FIELDS[0], String, 'minutes')!.slice(1)}` : `At minute${s.minutes.length > 1 ? 's' : ''} ${describeFieldEn(mF, FIELDS[0], String, 'minutes')}`;
    const hr = hF === '*' ? (simpleMinute ? ' past every hour' : '') : /^\*\/\d+$/.test(hF) ? `, ${describeFieldEn(hF, FIELDS[1], String, 'hours')}` : `, ${hF.includes('-') && !hF.includes(',') ? `from ${pad2(s.hours[0])}:00 to ${pad2(s.hours.at(-1)!)}:59` : `during hours ${describeFieldEn(hF, FIELDS[1], String, 'hours')}`}`;
    time = min + hr;
  }
  const dayText = describeFieldEn(dF, FIELDS[2], String, 'days');
  const dowText = /^[^-/*]+(,[^-/*]+)*$/.test(wF)
    ? `on ${joinEn([...new Set(wF.split(',').map((x) => parseValue(x, FIELDS[4]) % 7))].map((n) => `${DOW_EN[n]}s`))}`
    : describeFieldEn(wF, FIELDS[4], (n) => DOW_EN[n % 7], 'days');
  const monthText = describeFieldEn(moF, FIELDS[3], (n) => MONTHS_EN[n - 1], 'months');
  const when: string[] = [];
  const dayPart = dayText ? (/^every/.test(dayText) ? dayText : `on day ${dayText}`) : null;
  const dowPart = dowText ? (/^every/.test(dowText) ? `${dowText} of the week` : wF === '1-5' ? 'Monday through Friday' : /^on /.test(dowText) ? dowText : `on ${dowText}`) : null;
  if (dayPart && dowPart) when.push(`${dayPart} or ${dowPart}`);
  else if (dayPart) when.push(dayPart);
  else if (dowPart) when.push(dowPart);
  if (monthText) when.push(/^every/.test(monthText) ? monthText : `in ${monthText}`);
  return `${time}${when.length ? `, ${when.join(', ')}` : ''}.`;
}

/** Descrição de uma expressão cron no idioma escolhido. */
export function describeCron(expression: string): string {
  if (getLang() === 'en') return describeCronEn(expression);
  const s = parseCron(expression);
  const [mF, hF, dF, moF, wF] = s.fields;
  let time: string;
  const simpleMinute = /^\d+$/.test(mF);
  const hourList = /^\d+(,\d+)*$/.test(hF);
  if (simpleMinute && hourList) {
    time = `Às ${joinPt(s.hours.map((h) => `${pad2(h)}:${pad2(s.minutes[0])}`))}`;
  } else {
    const min = mF === '*' ? 'A cada minuto' : /^\*\/\d+$/.test(mF) ? `A${describeField(mF, FIELDS[0], String, 'minutos')!.slice(1)}` : `No${s.minutes.length > 1 ? 's minutos' : ' minuto'} ${describeField(mF, FIELDS[0], String, 'minutos')}`;
    const hr = hF === '*' ? (simpleMinute ? ' de cada hora' : '') : /^\*\/\d+$/.test(hF) ? `, ${describeField(hF, FIELDS[1], String, 'horas')}` : `, ${hF.includes('-') && !hF.includes(',') ? `das ${pad2(s.hours[0])}:00 às ${pad2(s.hours.at(-1)!)}:59` : `nas horas ${describeField(hF, FIELDS[1], (n) => `${n}h`, 'horas')}`}`;
    time = min + hr;
  }
  const dayText = describeField(dF, FIELDS[2], String, 'dias');
  // Lista simples de dias vira plural com artigo ("às segundas e quartas"); intervalos usam o singular.
  const dowText = /^[^-/*]+(,[^-/*]+)*$/.test(wF)
    ? joinPt([...new Set(wF.split(',').map((x) => parseValue(x, FIELDS[4]) % 7))].map((n) => `${n === 0 || n === 6 ? 'aos' : 'às'} ${DOW_PLURAL[n]}`))
    : describeField(wF, FIELDS[4], (n) => DOW_PT[n % 7], 'dias');
  const monthText = describeField(moF, FIELDS[3], (n) => MONTHS_PT[n - 1], 'meses');
  const when: string[] = [];
  const dayPart = dayText ? (/^a cada/.test(dayText) ? dayText : `no dia ${dayText}`) : null;
  const dowPart = dowText ? (/^a cada/.test(dowText) ? `${dowText} da semana` : wF === '1-5' ? 'de segunda a sexta' : dowText) : null;
  if (dayPart && dowPart) when.push(`${dayPart} ou ${dowPart}`);
  else if (dayPart) when.push(dayPart);
  else if (dowPart) when.push(dowPart);
  if (monthText) when.push(/^a cada/.test(monthText) ? monthText : `em ${monthText}`);
  return `${time}${when.length ? `, ${when.join(', ')}` : ''}.`;
}

/** Próximas execuções no horário local, a partir do minuto seguinte a `from`. */
export function nextCronRuns(expression: string, from: Date, count = 5): Date[] {
  const s = parseCron(expression);
  const minutes = new Set(s.minutes);
  const hours = new Set(s.hours);
  const days = new Set(s.days);
  const months = new Set(s.months);
  const weekdays = new Set(s.weekdays);
  const dayMatches = (d: Date) => {
    const dom = days.has(d.getDate());
    const dow = weekdays.has(d.getDay());
    if (s.daysAny && s.weekdaysAny) return true;
    if (s.daysAny) return dow;
    if (s.weekdaysAny) return dom;
    return dom || dow;
  };
  const d = new Date(from.getTime());
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() + 1);
  const out: Date[] = [];
  const limit = from.getTime() + 5 * 366 * 86400000;
  while (out.length < count && d.getTime() <= limit) {
    if (!months.has(d.getMonth() + 1)) {
      d.setMonth(d.getMonth() + 1, 1);
      d.setHours(0, 0, 0, 0);
    } else if (!dayMatches(d)) {
      d.setDate(d.getDate() + 1);
      d.setHours(0, 0, 0, 0);
    } else if (!hours.has(d.getHours())) {
      d.setHours(d.getHours() + 1, 0, 0, 0);
    } else if (!minutes.has(d.getMinutes())) {
      d.setMinutes(d.getMinutes() + 1, 0, 0);
    } else {
      out.push(new Date(d.getTime()));
      d.setMinutes(d.getMinutes() + 1, 0, 0);
    }
  }
  return out;
}

export const CRON_PRESETS: ReadonlyArray<{ label: string; expr: string }> = [
  { label: 'A cada minuto', expr: '* * * * *' },
  { label: 'A cada 5 minutos', expr: '*/5 * * * *' },
  { label: 'A cada hora', expr: '0 * * * *' },
  { label: 'Todo dia à meia-noite', expr: '0 0 * * *' },
  { label: 'Dias úteis às 9h', expr: '0 9 * * 1-5' },
  { label: 'Toda segunda às 8h', expr: '0 8 * * 1' },
  { label: 'Dia 1 de cada mês', expr: '0 0 1 * *' },
  { label: 'Horário comercial, a cada 30 min', expr: '*/30 9-17 * * 1-5' },
];

// ---------------------------------------------------------------------------
// chmod

export type PermTriplet = [boolean, boolean, boolean];

export interface ChmodState {
  /** Dono, grupo e outros: [leitura, escrita, execução]. */
  perms: [PermTriplet, PermTriplet, PermTriplet];
  setuid: boolean;
  setgid: boolean;
  sticky: boolean;
}

export const EMPTY_CHMOD: ChmodState = {
  perms: [
    [false, false, false],
    [false, false, false],
    [false, false, false],
  ],
  setuid: false,
  setgid: false,
  sticky: false,
};

/** Aceita octal (755, 0644, 4755) ou simbólico (rwxr-xr-x, -rw-r--r--, rwsr-sr-t). */
export function parseChmod(input: string): ChmodState {
  const t = input.trim();
  if (/^[0-7]{3,4}$/.test(t)) {
    const digits = t.padStart(4, '0').split('').map(Number);
    const tri = (d: number): PermTriplet => [!!(d & 4), !!(d & 2), !!(d & 1)];
    return { perms: [tri(digits[1]), tri(digits[2]), tri(digits[3])], setuid: !!(digits[0] & 4), setgid: !!(digits[0] & 2), sticky: !!(digits[0] & 1) };
  }
  const sym = t.length === 10 ? t.slice(1) : t;
  if (!/^[r-][w-][xsS-][r-][w-][xsS-][r-][w-][xtT-]$/.test(sym)) throw new Error('Use octal (ex.: 755) ou simbólico (ex.: rwxr-xr-x).');
  const tri = (i: number): PermTriplet => [sym[i] === 'r', sym[i + 1] === 'w', /[xst]/.test(sym[i + 2])];
  return { perms: [tri(0), tri(3), tri(6)], setuid: /[sS]/.test(sym[2]), setgid: /[sS]/.test(sym[5]), sticky: /[tT]/.test(sym[8]) };
}

export function chmodToOctal(s: ChmodState): string {
  const d = (p: PermTriplet) => (p[0] ? 4 : 0) + (p[1] ? 2 : 0) + (p[2] ? 1 : 0);
  const special = (s.setuid ? 4 : 0) + (s.setgid ? 2 : 0) + (s.sticky ? 1 : 0);
  const base = `${d(s.perms[0])}${d(s.perms[1])}${d(s.perms[2])}`;
  return special ? `${special}${base}` : base;
}

export function chmodToSymbolic(s: ChmodState): string {
  const part = (p: PermTriplet, special: boolean, ch: string) => `${p[0] ? 'r' : '-'}${p[1] ? 'w' : '-'}${special ? (p[2] ? ch : ch.toUpperCase()) : p[2] ? 'x' : '-'}`;
  return part(s.perms[0], s.setuid, 's') + part(s.perms[1], s.setgid, 's') + part(s.perms[2], s.sticky, 't');
}

/** Forma u=,g=,o= para o comando chmod. */
export function chmodToAssignment(s: ChmodState): string {
  const who = ['u', 'g', 'o'];
  return s.perms.map((p, i) => `${who[i]}=${p[0] ? 'r' : ''}${p[1] ? 'w' : ''}${p[2] ? 'x' : ''}`).join(',');
}

/** Aplica um modo simbólico (ex.: "u+x,go-w", "a=r") sobre um estado. */
export function applySymbolicMode(state: ChmodState, mode: string): ChmodState {
  const next: ChmodState = { perms: state.perms.map((p) => [...p] as PermTriplet) as ChmodState['perms'], setuid: state.setuid, setgid: state.setgid, sticky: state.sticky };
  for (const clause of mode.split(',')) {
    const m = /^([ugoa]*)([+=-])([rwxst]*)$/.exec(clause.trim());
    if (!m) throw new Error(`Modo inválido: "${clause}". Exemplo: u+x,go-w`);
    const whoChars = m[1] === '' || m[1].includes('a') ? 'ugo' : m[1];
    const targets = [...new Set(whoChars)].map((c) => 'ugo'.indexOf(c));
    const bits = m[3];
    for (const t of targets) {
      const p = next.perms[t];
      const set = (i: number, v: boolean) => (p[i] = v);
      if (m[2] === '=') {
        set(0, false);
        set(1, false);
        set(2, false);
        if (t === 0) next.setuid = false;
        if (t === 1) next.setgid = false;
        if (t === 2) next.sticky = false;
      }
      const v = m[2] !== '-';
      if (bits.includes('r')) set(0, v);
      if (bits.includes('w')) set(1, v);
      if (bits.includes('x')) set(2, v);
      if (bits.includes('s') && t === 0) next.setuid = v;
      if (bits.includes('s') && t === 1) next.setgid = v;
      if (bits.includes('t') && t === 2) next.sticky = v;
    }
  }
  return next;
}
