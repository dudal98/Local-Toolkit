// Calculadora de expressões, frações, primos, MDC/MMC, fatorial e números romanos.

// ---------------------------------------------------------------------------
// Expressões

type Tok =
  | { t: 'num'; v: number }
  | { t: 'id'; v: string }
  | { t: 'op'; v: string };

function lex(src: string): Tok[] {
  const s = src.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/π/g, 'pi').replace(/√/g, ' sqrt ');
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const num = /^(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?/i.exec(s.slice(i));
    if (num) {
      out.push({ t: 'num', v: Number(num[0].replace(',', '.')) });
      i += num[0].length;
      continue;
    }
    const id = /^[a-z_][a-z0-9_]*/i.exec(s.slice(i));
    if (id) {
      out.push({ t: 'id', v: id[0].toLowerCase() });
      i += id[0].length;
      continue;
    }
    if ('+-*/^()!%;'.includes(c)) {
      out.push({ t: 'op', v: c });
      i++;
      continue;
    }
    throw new Error(`Símbolo não reconhecido: "${c}".`);
  }
  return out;
}

export type AngleMode = 'deg' | 'rad';

function factorialNumber(n: number): number {
  if (n < 0 || !Number.isInteger(n)) throw new Error('Fatorial só de inteiros não negativos.');
  if (n > 170) return Infinity;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

function combinations(n: number, k: number): number {
  if (!Number.isInteger(n) || !Number.isInteger(k) || k < 0 || n < 0 || k > n) throw new Error('Use inteiros com 0 ≤ k ≤ n.');
  let r = 1;
  for (let i = 1; i <= Math.min(k, n - k); i++) r = (r * (n - i + 1)) / i;
  return Math.round(r);
}

/** Avalia uma expressão matemática com segurança (sem eval). */
export function evaluateExpression(src: string, angle: AngleMode = 'deg', ans = 0): number {
  const toks = lex(src);
  if (!toks.length) throw new Error('Digite uma expressão.');
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => peek()?.t === 'op' && peek()!.v === v;
  const expect = (v: string) => {
    if (!isOp(v)) throw new Error(`Esperava "${v}".`);
    p++;
  };
  const toRad = (x: number) => (angle === 'deg' ? (x * Math.PI) / 180 : x);
  const fromRad = (x: number) => (angle === 'deg' ? (x * 180) / Math.PI : x);
  const round = (x: number) => (Math.abs(x) < 1e-12 ? 0 : x);
  const FN1: Record<string, (x: number) => number> = {
    sin: (x) => round(Math.sin(toRad(x))),
    sen: (x) => round(Math.sin(toRad(x))),
    cos: (x) => round(Math.cos(toRad(x))),
    tan: (x) => {
      if (angle === 'deg' && ((x % 180) + 180) % 180 === 90) throw new Error('Tangente indefinida em 90°.');
      return round(Math.tan(toRad(x)));
    },
    tg: (x) => round(Math.tan(toRad(x))),
    asin: (x) => fromRad(Math.asin(x)),
    acos: (x) => fromRad(Math.acos(x)),
    atan: (x) => fromRad(Math.atan(x)),
    sinh: Math.sinh,
    cosh: Math.cosh,
    tanh: Math.tanh,
    sqrt: (x) => {
      if (x < 0) throw new Error('Raiz quadrada de número negativo.');
      return Math.sqrt(x);
    },
    cbrt: Math.cbrt,
    ln: (x) => {
      if (x <= 0) throw new Error('Logaritmo só de números positivos.');
      return Math.log(x);
    },
    log: (x) => {
      if (x <= 0) throw new Error('Logaritmo só de números positivos.');
      return Math.log10(x);
    },
    log2: Math.log2,
    exp: Math.exp,
    abs: Math.abs,
    round: Math.round,
    floor: Math.floor,
    ceil: Math.ceil,
    fact: factorialNumber,
  };
  const FNN: Record<string, (a: number[]) => number> = {
    root: ([x, n]) => {
      if (n === undefined) throw new Error('root precisa de dois argumentos: root(x; n).');
      return x < 0 && n % 2 === 1 ? -Math.pow(-x, 1 / n) : Math.pow(x, 1 / n);
    },
    max: (a) => Math.max(...a),
    min: (a) => Math.min(...a),
    pow: ([a, b]) => Math.pow(a, b),
    ncr: ([n, k]) => combinations(n, k),
    npr: ([n, k]) => combinations(n, k) * factorialNumber(k),
    logb: ([x, b]) => Math.log(x) / Math.log(b),
  };
  const CONST: Record<string, number> = { pi: Math.PI, e: Math.E, tau: Math.PI * 2, phi: (1 + Math.sqrt(5)) / 2, ans };

  const startsPrimary = () => {
    const k = peek();
    return !!k && (k.t === 'num' || k.t === 'id' || (k.t === 'op' && k.v === '('));
  };

  function primary(): number {
    const k = peek();
    if (!k) throw new Error('Expressão incompleta.');
    if (k.t === 'num') {
      p++;
      return k.v;
    }
    if (k.t === 'op' && k.v === '(') {
      p++;
      const v = expr();
      expect(')');
      return v;
    }
    if (k.t === 'id') {
      p++;
      if (k.v in FN1 || k.v in FNN) {
        if (!isOp('(')) {
          // sin 30 → sin(30)
          const arg = unary();
          if (k.v in FN1) return FN1[k.v](arg);
          throw new Error(`Use parênteses: ${k.v}(…).`);
        }
        p++;
        const args = [expr()];
        while (isOp(';')) {
          p++;
          args.push(expr());
        }
        expect(')');
        if (k.v in FN1) {
          if (args.length !== 1) throw new Error(`${k.v} recebe um argumento.`);
          return FN1[k.v](args[0]);
        }
        return FNN[k.v](args);
      }
      if (k.v in CONST) return CONST[k.v];
      throw new Error(`Nome desconhecido: "${k.v}".`);
    }
    throw new Error(`Símbolo inesperado: "${k.v}".`);
  }
  function postfix(): number {
    let v = primary();
    while (isOp('!') || isOp('%')) {
      v = peek()!.v === '!' ? factorialNumber(v) : v / 100;
      p++;
    }
    return v;
  }
  function power(): number {
    const base = postfix();
    if (isOp('^')) {
      p++;
      return Math.pow(base, unary());
    }
    return base;
  }
  function unary(): number {
    if (isOp('-')) {
      p++;
      return -unary();
    }
    if (isOp('+')) {
      p++;
      return unary();
    }
    return power();
  }
  function term(): number {
    let v = unary();
    for (;;) {
      if (isOp('*') || isOp('/')) {
        const op = peek()!.v;
        p++;
        const r = unary();
        if (op === '/' && r === 0) throw new Error('Divisão por zero.');
        v = op === '*' ? v * r : v / r;
      } else if (peek()?.t === 'id' && peek()!.v === 'mod') {
        p++;
        const r = unary();
        if (r === 0) throw new Error('Divisão por zero.');
        v = ((v % r) + r) % r;
      } else if (startsPrimary()) {
        v *= unary(); // multiplicação implícita: 2pi, 3(4+1)
      } else return v;
    }
  }
  function expr(): number {
    let v = term();
    while (isOp('+') || isOp('-')) {
      const op = peek()!.v;
      p++;
      const r = term();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }
  const result = expr();
  if (p < toks.length) throw new Error(`Sobrou "${(toks[p] as { v: unknown }).v}" no fim da expressão.`);
  if (Number.isNaN(result)) throw new Error('Resultado indefinido.');
  return result;
}

/** Mostra até 12 algarismos significativos, sem zeros sobrando. */
export function formatCalcNumber(v: number): string {
  if (!Number.isFinite(v)) return v > 0 ? '∞' : v < 0 ? '-∞' : 'indefinido';
  if (v === 0) return '0';
  const abs = Math.abs(v);
  if (abs >= 1e15 || abs < 1e-9) return v.toExponential(10).replace(/\.?0+e/, 'e');
  return String(Number(v.toPrecision(12)));
}

// ---------------------------------------------------------------------------
// Frações

export interface Fraction {
  num: number;
  den: number;
}

export function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

export function simplify(f: Fraction): Fraction {
  if (f.den === 0) throw new Error('Denominador zero.');
  const g = gcd(f.num, f.den) || 1;
  const sign = f.den < 0 ? -1 : 1;
  return { num: (sign * f.num) / g, den: (sign * f.den) / g };
}

/** Converte decimal em fração por frações contínuas. */
export function decimalToFraction(x: number, maxDen = 1_000_000): Fraction {
  if (!Number.isFinite(x)) throw new Error('Número inválido.');
  const sign = x < 0 ? -1 : 1;
  let v = Math.abs(x);
  let [h1, h0, k1, k0] = [1, 0, 0, 1];
  for (let i = 0; i < 64; i++) {
    const a = Math.floor(v);
    const h2 = a * h1 + h0;
    const k2 = a * k1 + k0;
    if (k2 > maxDen) break;
    [h0, h1, k0, k1] = [h1, h2, k1, k2];
    if (Math.abs(v - a) < 1e-12 || Math.abs(Math.abs(x) - h1 / k1) < 1e-12) break;
    v = 1 / (v - a);
  }
  return simplify({ num: sign * h1, den: k1 });
}

/** Lê "3/4", "-1 1/2", "2" ou "0,75". */
export function parseFraction(text: string): Fraction {
  const t = text.trim().replace(',', '.');
  const mixed = /^(-?)(\d+)\s+(\d+)\/(\d+)$/.exec(t);
  if (mixed) {
    const sign = mixed[1] ? -1 : 1;
    const den = Number(mixed[4]);
    return simplify({ num: sign * (Number(mixed[2]) * den + Number(mixed[3])), den });
  }
  const frac = /^(-?\d+)\s*\/\s*(-?\d+)$/.exec(t);
  if (frac) return simplify({ num: Number(frac[1]), den: Number(frac[2]) });
  if (/^-?\d*\.?\d+$/.test(t)) return decimalToFraction(Number(t));
  throw new Error(`Fração inválida: "${text}". Use 3/4, 1 1/2 ou 0,75.`);
}

export type FractionOp = '+' | '-' | '×' | '÷';

export function fractionOp(a: Fraction, b: Fraction, op: FractionOp): Fraction {
  switch (op) {
    case '+':
      return simplify({ num: a.num * b.den + b.num * a.den, den: a.den * b.den });
    case '-':
      return simplify({ num: a.num * b.den - b.num * a.den, den: a.den * b.den });
    case '×':
      return simplify({ num: a.num * b.num, den: a.den * b.den });
    case '÷':
      if (b.num === 0) throw new Error('Divisão por zero.');
      return simplify({ num: a.num * b.den, den: a.den * b.num });
  }
}

export function formatFraction(f: Fraction): string {
  return f.den === 1 ? String(f.num) : `${f.num}/${f.den}`;
}

export function formatMixed(f: Fraction): string {
  if (f.den === 1 || Math.abs(f.num) < f.den) return formatFraction(f);
  const whole = Math.trunc(f.num / f.den);
  const rest = Math.abs(f.num % f.den);
  return rest ? `${whole} ${rest}/${f.den}` : String(whole);
}

// ---------------------------------------------------------------------------
// Primos, MDC/MMC, fatorial

export function isPrime(n: number): boolean {
  if (!Number.isSafeInteger(n) || n < 2) return false;
  if (n < 4) return true;
  if (n % 2 === 0 || n % 3 === 0) return false;
  for (let i = 5; i * i <= n; i += 6) if (n % i === 0 || n % (i + 2) === 0) return false;
  return true;
}

/** Fatoração em primos: [[primo, expoente], …]. */
export function primeFactors(n: number): Array<[number, number]> {
  if (!Number.isSafeInteger(n) || n < 2) return [];
  const out: Array<[number, number]> = [];
  const take = (p: number) => {
    let e = 0;
    while (n % p === 0) {
      n /= p;
      e++;
    }
    if (e) out.push([p, e]);
  };
  take(2);
  take(3);
  for (let i = 5; i * i <= n; i += 6) {
    take(i);
    take(i + 2);
  }
  if (n > 1) out.push([n, 1]);
  return out;
}

export function formatFactors(f: Array<[number, number]>): string {
  const sup = (e: number) => String(e).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);
  return f.map(([p, e]) => (e > 1 ? `${p}${sup(e)}` : String(p))).join(' × ');
}

export function divisors(n: number): number[] {
  if (!Number.isSafeInteger(n) || n < 1 || n > 1e12) return [];
  const small: number[] = [];
  const large: number[] = [];
  for (let i = 1; i * i <= n; i++) {
    if (n % i === 0) {
      small.push(i);
      if (i !== n / i) large.unshift(n / i);
    }
  }
  return [...small, ...large];
}

/** Crivo de Eratóstenes até `limit` (máx. 10 milhões). */
export function primesUpTo(limit: number): number[] {
  const n = Math.min(Math.floor(limit), 10_000_000);
  if (n < 2) return [];
  const sieve = new Uint8Array(n + 1);
  const out: number[] = [];
  for (let i = 2; i <= n; i++) {
    if (sieve[i]) continue;
    out.push(i);
    for (let j = i * i; j <= n; j += i) sieve[j] = 1;
  }
  return out;
}

export function nextPrime(n: number): number {
  let k = Math.max(2, Math.floor(n) + 1);
  while (!isPrime(k)) k++;
  return k;
}

function gcdBig(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) [a, b] = [b, a % b];
  return a;
}

/** MDC e MMC de uma lista de inteiros (MMC em BigInt para não estourar). */
export function gcdLcm(values: readonly number[]): { gcd: bigint; lcm: bigint } {
  const ints = values.filter((v) => Number.isInteger(v) && v !== 0).map((v) => BigInt(Math.abs(v)));
  if (ints.length === 0) throw new Error('Informe inteiros diferentes de zero.');
  let g = ints[0];
  let l = ints[0];
  for (const v of ints.slice(1)) {
    g = gcdBig(g, v);
    l = (l / gcdBig(l, v)) * v;
  }
  return { gcd: g, lcm: l };
}

export function factorialBig(n: number): bigint {
  if (!Number.isInteger(n) || n < 0) throw new Error('Fatorial só de inteiros não negativos.');
  if (n > 5000) throw new Error('Limite de 5000! para não travar o navegador.');
  let r = 1n;
  for (let i = 2n; i <= BigInt(n); i++) r *= i;
  return r;
}

export function combinationsBig(n: number, k: number, ordered = false): bigint {
  if (!Number.isInteger(n) || !Number.isInteger(k) || n < 0 || k < 0 || k > n) throw new Error('Use inteiros com 0 ≤ k ≤ n.');
  if (n > 100000) throw new Error('n muito grande.');
  let r = 1n;
  if (ordered) {
    for (let i = 0; i < k; i++) r *= BigInt(n - i);
    return r;
  }
  const kk = Math.min(k, n - k);
  for (let i = 1; i <= kk; i++) r = (r * BigInt(n - kk + i)) / BigInt(i);
  return r;
}

// ---------------------------------------------------------------------------
// Números romanos

const ROMAN: ReadonlyArray<[number, string]> = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

export function toRoman(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 3999) throw new Error('Números romanos vão de 1 a 3999.');
  let out = '';
  for (const [v, s] of ROMAN) {
    while (n >= v) {
      out += s;
      n -= v;
    }
  }
  return out;
}

export function fromRoman(text: string): number {
  const s = text.trim().toUpperCase();
  if (!s || !/^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/.test(s)) throw new Error(`"${text}" não é um número romano válido (forma padrão, 1 a 3999).`);
  let total = 0;
  let i = 0;
  for (const [v, sym] of ROMAN) {
    while (s.startsWith(sym, i)) {
      total += v;
      i += sym.length;
    }
  }
  return total;
}
