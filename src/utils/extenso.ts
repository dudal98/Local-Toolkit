// Números por extenso em português do Brasil, inclusive valores em reais.

const UNITS_M = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const TENS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const HUNDREDS_M = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
const SCALES: ReadonlyArray<[string, string]> = [
  ['', ''],
  ['mil', 'mil'],
  ['milhão', 'milhões'],
  ['bilhão', 'bilhões'],
  ['trilhão', 'trilhões'],
  ['quatrilhão', 'quatrilhões'],
];

export type Gender = 'm' | 'f';

function feminine(word: string): string {
  if (word === 'um') return 'uma';
  if (word === 'dois') return 'duas';
  return word.replace(/entos$/, 'entas');
}

/** 0–999 por extenso. */
function belowThousand(n: number, gender: Gender): string {
  if (n === 0) return '';
  if (n === 100) return 'cem';
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (h) parts.push(gender === 'f' ? feminine(HUNDREDS_M[h]) : HUNDREDS_M[h]);
  if (rest) {
    if (rest < 20) parts.push(gender === 'f' ? feminine(UNITS_M[rest]) : UNITS_M[rest]);
    else {
      const t = Math.floor(rest / 10);
      const u = rest % 10;
      parts.push(u ? `${TENS[t]} e ${gender === 'f' ? feminine(UNITS_M[u]) : UNITS_M[u]}` : TENS[t]);
    }
  }
  return parts.join(' e ');
}

/** Inteiro não negativo por extenso (até 999 quatrilhões). */
export function integerToWords(value: number | bigint, gender: Gender = 'm'): string {
  let n = typeof value === 'bigint' ? value : BigInt(Math.trunc(value));
  if (n < 0n) return `menos ${integerToWords(-n, gender)}`;
  if (n === 0n) return 'zero';
  if (n >= 10n ** 18n) throw new Error('O limite é 999 quatrilhões.');
  const groups: number[] = [];
  while (n > 0n) {
    groups.push(Number(n % 1000n));
    n /= 1000n;
  }
  const parts: Array<{ text: string; value: number }> = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    if (!g) continue;
    // Milhões e acima são masculinos ("duzentos milhões"); mil e unidades seguem o gênero pedido.
    const gGender: Gender = i >= 2 ? 'm' : gender;
    let text: string;
    if (i === 1 && g === 1) text = 'mil';
    else {
      const words = belowThousand(g, gGender);
      text = i === 0 ? words : `${words} ${g === 1 ? SCALES[i][0] : SCALES[i][1]}`;
    }
    parts.push({ text, value: g });
  }
  // "e" antes do último grupo quando ele é menor que 100 ou centena redonda (mil e cem, mil e vinte).
  return parts
    .map((p, idx) => {
      if (idx === 0) return p.text;
      const isLast = idx === parts.length - 1;
      return (isLast && (p.value < 100 || p.value % 100 === 0) ? ' e ' : ' ') + p.text;
    })
    .join('');
}

/** Lê "1.234,56", "1234.56", "R$ 10" e devolve centavos. */
export function parseMoneyToCents(text: string): bigint {
  let t = text.trim().replace(/^R\$\s*/i, '').replace(/\s/g, '');
  if (!t) throw new Error('Digite um valor.');
  const neg = t.startsWith('-');
  if (neg) t = t.slice(1);
  // Vírgula decimal (padrão brasileiro) ou ponto decimal quando não houver vírgula e houver só um ponto com 1–2 casas.
  let intPart: string;
  let decPart = '';
  if (t.includes(',')) {
    [intPart, decPart = ''] = t.split(',');
    intPart = intPart.replace(/\./g, '');
  } else if (/^\d+\.\d{1,2}$/.test(t)) {
    [intPart, decPart] = t.split('.');
  } else {
    intPart = t.replace(/\./g, '');
  }
  if (!/^\d+$/.test(intPart || '0') || !/^\d{0,2}$/.test(decPart)) throw new Error('Valor inválido. Exemplo: 1.234,56');
  const cents = BigInt(intPart || '0') * 100n + BigInt(decPart.padEnd(2, '0') || '0');
  return neg ? -cents : cents;
}

/** Valor em reais por extenso: "mil duzentos e trinta e quatro reais e cinquenta e seis centavos". */
export function moneyToWords(cents: bigint): string {
  if (cents < 0n) return `menos ${moneyToWords(-cents)}`;
  const reais = cents / 100n;
  const c = Number(cents % 100n);
  const parts: string[] = [];
  if (reais > 0n) {
    const words = integerToWords(reais);
    // "um milhão de reais": milhão/bilhão… redondo pede "de".
    const roundBig = reais >= 1_000_000n && reais % 1_000_000n === 0n;
    parts.push(`${words}${roundBig ? ' de' : ''} ${reais === 1n ? 'real' : 'reais'}`);
  }
  if (c > 0) parts.push(`${integerToWords(c)} ${c === 1 ? 'centavo' : 'centavos'}${reais === 0n ? ` de real` : ''}`);
  if (!parts.length) return 'zero real';
  return parts.join(' e ');
}

export function capitalize(text: string): string {
  return text ? text[0].toUpperCase() + text.slice(1) : text;
}

const ORD_UNITS = ['', 'primeiro', 'segundo', 'terceiro', 'quarto', 'quinto', 'sexto', 'sétimo', 'oitavo', 'nono'];
const ORD_TENS = ['', 'décimo', 'vigésimo', 'trigésimo', 'quadragésimo', 'quinquagésimo', 'sexagésimo', 'septuagésimo', 'octogésimo', 'nonagésimo'];
const ORD_HUNDREDS = ['', 'centésimo', 'ducentésimo', 'trecentésimo', 'quadringentésimo', 'quingentésimo', 'sexcentésimo', 'septingentésimo', 'octingentésimo', 'nongentésimo'];

/** Ordinal de 1 a 9999 (primeiro, vigésimo terceiro, milésimo…). */
export function ordinalToWords(n: number, gender: Gender = 'm'): string {
  if (!Number.isInteger(n) || n < 1 || n > 9999) throw new Error('Ordinais de 1 a 9999.');
  const parts: string[] = [];
  const th = Math.floor(n / 1000);
  if (th) parts.push(th === 1 ? 'milésimo' : `${integerToWords(th)} milésimo`);
  const h = Math.floor((n % 1000) / 100);
  const t = Math.floor((n % 100) / 10);
  const u = n % 10;
  if (h) parts.push(ORD_HUNDREDS[h]);
  if (t) parts.push(ORD_TENS[t]);
  if (u) parts.push(ORD_UNITS[u]);
  const text = parts.join(' ');
  return gender === 'f' ? text.replace(/o\b/g, 'a') : text;
}
