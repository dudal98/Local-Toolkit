/**
 * Gerador e validador de documentos brasileiros e números de teste (CPF, CNPJ,
 * PIS/PASEP, CNS, RENAVAM, Placa e Luhn) para desenvolvimento e QA.
 */

function randomDigits(count: number): number[] {
  const buf = new Uint8Array(count);
  crypto.getRandomValues(buf);
  return Array.from(buf, (b) => b % 10);
}

function allEqual(d: string): boolean {
  return /^(\d)\1+$/.test(d);
}

// ============================================================================
// CPF
// ============================================================================

export function cpfCheckDigits(nine: readonly number[]): [number, number] {
  let s1 = 0;
  for (let i = 0; i < 9; i++) s1 += nine[i] * (10 - i);
  const d1 = s1 % 11 < 2 ? 0 : 11 - (s1 % 11);

  let s2 = 0;
  for (let i = 0; i < 9; i++) s2 += nine[i] * (11 - i);
  s2 += d1 * 2;
  const d2 = s2 % 11 < 2 ? 0 : 11 - (s2 % 11);
  return [d1, d2];
}

export function validateCpf(raw: string): { valid: boolean; formatted: string; region?: string } {
  const d = raw.replace(/\D/g, '');
  if (d.length !== 11 || allEqual(d)) return { valid: false, formatted: d };
  const nums = d.split('').map(Number);
  const [d1, d2] = cpfCheckDigits(nums.slice(0, 9));
  const valid = nums[9] === d1 && nums[10] === d2;
  const REGIONS: Record<string, string> = {
    '0': 'RS',
    '1': 'DF, GO, MS, MT, TO',
    '2': 'AC, AM, AP, PA, RO, RR',
    '3': 'CE, MA, PI',
    '4': 'AL, PB, PE, RN',
    '5': 'BA, SE',
    '6': 'MG',
    '7': 'ES, RJ',
    '8': 'SP',
    '9': 'PR, SC',
  };
  return {
    valid,
    formatted: `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`,
    region: valid ? REGIONS[d[8]] : undefined,
  };
}

export function generateCpf(formatted = true, regionDigit?: number): string {
  const base = randomDigits(9);
  if (regionDigit !== undefined && regionDigit >= 0 && regionDigit <= 9) base[8] = regionDigit;
  if (base.every((x) => x === base[0])) base[0] = (base[0] + 1) % 10;
  const [d1, d2] = cpfCheckDigits(base);
  const s = [...base, d1, d2].join('');
  return formatted ? `${s.slice(0, 3)}.${s.slice(3, 6)}.${s.slice(6, 9)}-${s.slice(9)}` : s;
}

// ============================================================================
// CNPJ
// ============================================================================

export function cnpjCheckDigits(twelve: readonly number[]): [number, number] {
  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const s1 = twelve.reduce((acc, v, i) => acc + v * w1[i], 0);
  const d1 = s1 % 11 < 2 ? 0 : 11 - (s1 % 11);
  const thirteen = [...twelve, d1];
  const s2 = thirteen.reduce((acc, v, i) => acc + v * w2[i], 0);
  const d2 = s2 % 11 < 2 ? 0 : 11 - (s2 % 11);
  return [d1, d2];
}

export function validateCnpj(raw: string): { valid: boolean; formatted: string } {
  const d = raw.replace(/\D/g, '');
  if (d.length !== 14 || allEqual(d)) return { valid: false, formatted: d };
  const nums = d.split('').map(Number);
  const [d1, d2] = cnpjCheckDigits(nums.slice(0, 12));
  const valid = nums[12] === d1 && nums[13] === d2;
  return {
    valid,
    formatted: `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`,
  };
}

export function generateCnpj(formatted = true): string {
  const base = [...randomDigits(8), 0, 0, 0, 1];
  const [d1, d2] = cnpjCheckDigits(base);
  const s = [...base, d1, d2].join('');
  return formatted ? `${s.slice(0, 2)}.${s.slice(2, 5)}.${s.slice(5, 8)}/${s.slice(8, 12)}-${s.slice(12)}` : s;
}

// ============================================================================
// PIS / PASEP / NIT
// ============================================================================

export function validatePis(raw: string): { valid: boolean; formatted: string } {
  const d = raw.replace(/\D/g, '');
  if (d.length !== 11 || allEqual(d)) return { valid: false, formatted: d };
  const w = [3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const sum = w.reduce((acc, wi, i) => acc + Number(d[i]) * wi, 0);
  const dv = 11 - (sum % 11);
  const expected = dv === 10 || dv === 11 ? 0 : dv;
  return {
    valid: expected === Number(d[10]),
    formatted: `${d.slice(0, 3)}.${d.slice(3, 8)}.${d.slice(8, 10)}-${d[10]}`,
  };
}

export function generatePis(formatted = true): string {
  const base = randomDigits(10);
  const w = [3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const sum = w.reduce((acc, wi, i) => acc + base[i] * wi, 0);
  const dv = 11 - (sum % 11);
  const expected = dv === 10 || dv === 11 ? 0 : dv;
  const s = [...base, expected].join('');
  return formatted ? `${s.slice(0, 3)}.${s.slice(3, 8)}.${s.slice(8, 10)}-${s[10]}` : s;
}

// ============================================================================
// CNS (Cartão Nacional de Saúde)
// ============================================================================

export function validateCns(raw: string): { valid: boolean; formatted: string } {
  const d = raw.replace(/\D/g, '');
  if (d.length !== 15) return { valid: false, formatted: d };
  let sum = 0;
  for (let i = 0; i < 15; i++) sum += Number(d[i]) * (15 - i);
  const valid = sum % 11 === 0 && /^[12789]/.test(d);
  return { valid, formatted: `${d.slice(0, 3)} ${d.slice(3, 7)} ${d.slice(7, 11)} ${d.slice(11)}` };
}

export function generateCns(formatted = true): string {
  const first = [1, 2][randomDigits(1)[0] % 2];
  const rest = randomDigits(10);
  const eleven = [first, ...rest].join('');
  let sum = 0;
  for (let i = 0; i < 11; i++) sum += Number(eleven[i]) * (15 - i);
  let dv = 11 - (sum % 11);
  if (dv === 11) dv = 0;
  let s: string;
  if (dv === 10) {
    sum += 2;
    dv = 11 - (sum % 11);
    s = `${eleven}001${dv}`;
  } else {
    s = `${eleven}000${dv}`;
  }
  return formatted ? `${s.slice(0, 3)} ${s.slice(3, 7)} ${s.slice(7, 11)} ${s.slice(11)}` : s;
}

// ============================================================================
// RENAVAM (11 dígitos)
// ============================================================================

export function validateRenavam(raw: string): { valid: boolean; formatted: string } {
  const d = raw.replace(/\D/g, '').padStart(11, '0');
  if (d.length !== 11 || allEqual(d)) return { valid: false, formatted: d };
  const w = [3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const sum = w.reduce((acc, wi, i) => acc + Number(d[i]) * wi, 0);
  const dv = (sum * 10) % 11;
  const expected = dv >= 10 ? 0 : dv;
  return { valid: expected === Number(d[10]), formatted: d };
}

export function generateRenavam(): string {
  const base = randomDigits(10);
  const w = [3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const sum = w.reduce((acc, wi, i) => acc + base[i] * wi, 0);
  const dv = (sum * 10) % 11;
  return [...base, dv >= 10 ? 0 : dv].join('');
}

// ============================================================================
// Placa (Mercosul e antiga)
// ============================================================================

export function validatePlaca(raw: string): { valid: boolean; formatted: string; kind?: 'Mercosul' | 'Antiga' } {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^[A-Z]{3}\d[A-Z]\d{2}$/.test(clean)) return { valid: true, formatted: clean, kind: 'Mercosul' };
  if (/^[A-Z]{3}\d{4}$/.test(clean)) return { valid: true, formatted: `${clean.slice(0, 3)}-${clean.slice(3)}`, kind: 'Antiga' };
  return { valid: false, formatted: clean };
}

export function generatePlaca(mercosul = true): string {
  const buf = new Uint8Array(7);
  crypto.getRandomValues(buf);
  const L = (i: number) => String.fromCharCode(65 + (buf[i] % 26));
  const D = (i: number) => String(buf[i] % 10);
  return mercosul
    ? `${L(0)}${L(1)}${L(2)}${D(3)}${L(4)}${D(5)}${D(6)}`
    : `${L(0)}${L(1)}${L(2)}-${D(3)}${D(4)}${D(5)}${D(6)}`;
}

// ============================================================================
// Cartão de Teste (Luhn)
// ============================================================================

export function validateLuhn(raw: string): { valid: boolean; brand: string; formatted: string } {
  const d = raw.replace(/\D/g, '');
  if (d.length < 13 || d.length > 19) return { valid: false, brand: 'Desconhecida', formatted: d };
  let sum = 0;
  let alt = false;
  for (let i = d.length - 1; i >= 0; i--) {
    let n = Number(d[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  const brand = /^4/.test(d)
    ? 'Visa'
    : /^(5[1-5]|2[2-7])/.test(d)
      ? 'Mastercard'
      : /^3[47]/.test(d)
        ? 'Amex'
        : /^(606282|3841)/.test(d)
          ? 'Hipercard'
          : 'Outra';
  return { valid: sum % 10 === 0, brand, formatted: d.replace(/(.{4})/g, '$1 ').trim() };
}

export function generateLuhnCard(prefix = '4532', length = 16): string {
  const digits = prefix.replace(/\D/g, '').split('').map(Number);
  while (digits.length < length - 1) digits.push(randomDigits(1)[0]);
  let sum = 0;
  let alt = true;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits[i];
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  const check = (10 - (sum % 10)) % 10;
  return [...digits, check].join('').replace(/(.{4})/g, '$1 ').trim();
}
