import { locale } from '../i18n';
/**
 * Validador e decodificador de boletos (Febraban bancário 47 dígitos e
 * arrecadação/convênio 48 dígitos) + gerador de código de barras ITF-25 em SVG.
 */

export interface BoletoInfo {
  valid: boolean;
  kind: 'bancario' | 'arrecadacao';
  /** Linha digitável limpa (47 ou 48 dígitos) e formatada. */
  linhaDigitavel: string;
  linhaFormatada: string;
  /** Código de barras de 44 dígitos. */
  codigoBarras: string;
  banco?: string;
  moeda: string;
  valorCentavos: number | null;
  fatorVencimento?: number;
  vencimento?: string;
  vencimentoNota?: string;
  erros: string[];
}

const BANCOS: Record<string, string> = {
  '001': 'Banco do Brasil',
  '033': 'Santander',
  '077': 'Banco Inter',
  '104': 'Caixa Econômica Federal',
  '208': 'BTG Pactual',
  '212': 'Banco Original',
  '237': 'Bradesco',
  '260': 'Nu Pagamentos (Nubank)',
  '290': 'PagSeguro',
  '336': 'C6 Bank',
  '341': 'Itaú',
  '380': 'PicPay',
  '403': 'Cora',
  '422': 'Safra',
  '748': 'Sicredi',
  '756': 'Sicoob',
};

const SEGMENTOS_ARRECADACAO: Record<string, string> = {
  '1': 'Prefeituras',
  '2': 'Saneamento',
  '3': 'Energia elétrica e gás',
  '4': 'Telecomunicações',
  '5': 'Órgãos governamentais',
  '6': 'Carnês e assemelhados',
  '7': 'Multas de trânsito',
  '9': 'Uso exclusivo do banco',
};

export function mod10Febraban(digits: string): number {
  let sum = 0;
  let weight = 2;
  for (let i = digits.length - 1; i >= 0; i--) {
    let prod = Number(digits[i]) * weight;
    if (prod > 9) prod = Math.floor(prod / 10) + (prod % 10);
    sum += prod;
    weight = weight === 2 ? 1 : 2;
  }
  const rest = sum % 10;
  return rest === 0 ? 0 : 10 - rest;
}

export function mod11Bancario(digits: string): number {
  let sum = 0;
  let weight = 2;
  for (let i = digits.length - 1; i >= 0; i--) {
    sum += Number(digits[i]) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const dv = 11 - (sum % 11);
  return dv === 0 || dv === 10 || dv === 11 ? 1 : dv;
}

export function mod11Arrecadacao(digits: string): number {
  let sum = 0;
  let weight = 2;
  for (let i = digits.length - 1; i >= 0; i--) {
    sum += Number(digits[i]) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const rest = sum % 11;
  if (rest === 0 || rest === 1) return 0;
  if (rest === 10) return 1;
  return 11 - rest;
}

function addDaysUtc(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toLocaleDateString(locale(), { timeZone: 'UTC' });
}

export function decodeFatorVencimento(fator: number): { date?: string; note?: string } {
  if (!fator) return { note: 'Sem vencimento definido (fator 0000)' };
  if (fator < 1000) return { date: addDaysUtc('1997-10-07', fator) };
  // A partir de 22/02/2025 o fator reiniciou em 1000 (ciclo atual Febraban).
  if (fator <= 5500) {
    return {
      date: addDaysUtc('2025-02-22', fator - 1000),
      note: 'Ciclo atual (pós-22/02/2025)',
    };
  }
  return {
    date: addDaysUtc('1997-10-07', fator),
    note: 'Ciclo anterior (1997–2025)',
  };
}

export function formatLinhaBancaria(d: string): string {
  return `${d.slice(0, 5)}.${d.slice(5, 10)} ${d.slice(10, 15)}.${d.slice(15, 21)} ${d.slice(21, 26)}.${d.slice(26, 32)} ${d[32]} ${d.slice(33)}`;
}

export function formatLinhaArrecadacao(d: string): string {
  return `${d.slice(0, 11)}-${d[11]} ${d.slice(12, 23)}-${d[23]} ${d.slice(24, 35)}-${d[35]} ${d.slice(36, 47)}-${d[47]}`;
}

/** Valida e decodifica um boleto a partir da linha digitável (47/48 dígitos) ou código de barras (44). */
export function parseBoleto(raw: string): BoletoInfo {
  const d = raw.replace(/\D/g, '');
  if (d.length === 47) {
    const erros: string[] = [];
    if (mod10Febraban(d.slice(0, 9)) !== Number(d[9])) erros.push('Dígito verificador do 1º campo inválido.');
    if (mod10Febraban(d.slice(10, 20)) !== Number(d[20])) erros.push('Dígito verificador do 2º campo inválido.');
    if (mod10Febraban(d.slice(21, 31)) !== Number(d[31])) erros.push('Dígito verificador do 3º campo inválido.');

    const barcode = d.slice(0, 4) + d[32] + d.slice(33, 47) + d.slice(4, 9) + d.slice(10, 20) + d.slice(21, 31);
    const bodyForDv = barcode.slice(0, 4) + barcode.slice(5);
    if (mod11Bancario(bodyForDv) !== Number(d[32])) erros.push('Dígito verificador geral (campo 4) inválido.');

    const bankCode = d.slice(0, 3);
    const fator = Number(d.slice(33, 37));
    const valorCentavos = Number(d.slice(37, 47));
    const venc = decodeFatorVencimento(fator);

    return {
      valid: erros.length === 0,
      kind: 'bancario',
      linhaDigitavel: d,
      linhaFormatada: formatLinhaBancaria(d),
      codigoBarras: barcode,
      banco: BANCOS[bankCode] ? `${bankCode} — ${BANCOS[bankCode]}` : `Código ${bankCode}`,
      moeda: d[3] === '9' ? 'Real (BRL)' : `Código ${d[3]}`,
      valorCentavos,
      fatorVencimento: fator,
      vencimento: venc.date,
      vencimentoNota: venc.note,
      erros,
    };
  }

  if (d.length === 48) {
    const erros: string[] = [];
    const tipoValor = d[2];
    const useMod10 = tipoValor === '6' || tipoValor === '7';
    const check = useMod10 ? mod10Febraban : mod11Arrecadacao;

    for (let i = 0; i < 4; i++) {
      const block = d.slice(i * 12, i * 12 + 11);
      const dv = Number(d[i * 12 + 11]);
      if (check(block) !== dv) erros.push(`Dígito verificador do ${i + 1}º bloco inválido.`);
    }

    const barcode = d.slice(0, 11) + d.slice(12, 23) + d.slice(24, 35) + d.slice(36, 47);
    const dvGeral = Number(barcode[3]);
    const bodyForDv = barcode.slice(0, 3) + barcode.slice(4);
    if (check(bodyForDv) !== dvGeral) erros.push('Dígito verificador geral do código de barras inválido.');

    const seg = barcode[1];
    const hasEffectiveValue = tipoValor === '6' || tipoValor === '8';
    const valorCentavos = hasEffectiveValue ? Number(barcode.slice(4, 15)) : null;

    return {
      valid: erros.length === 0,
      kind: 'arrecadacao',
      linhaDigitavel: d,
      linhaFormatada: formatLinhaArrecadacao(d),
      codigoBarras: barcode,
      banco: SEGMENTOS_ARRECADACAO[seg] ? `Arrecadação — ${SEGMENTOS_ARRECADACAO[seg]}` : 'Arrecadação / Convênio',
      moeda: hasEffectiveValue ? 'Real (BRL)' : 'Valor referenciado / quantidade',
      valorCentavos,
      erros,
    };
  }

  if (d.length === 44 && d[0] !== '8') {
    // Código de barras bancário direto: converte para linha digitável e valida.
    const c1 = d.slice(0, 4) + d.slice(19, 24);
    const c2 = d.slice(24, 34);
    const c3 = d.slice(34, 44);
    const linha = `${c1}${mod10Febraban(c1)}${c2}${mod10Febraban(c2)}${c3}${mod10Febraban(c3)}${d[4]}${d.slice(5, 19)}`;
    return parseBoleto(linha);
  }

  return {
    valid: false,
    kind: 'bancario',
    linhaDigitavel: d,
    linhaFormatada: d,
    codigoBarras: '',
    moeda: 'Real (BRL)',
    valorCentavos: null,
    erros: [`Esperado 47 dígitos (boleto bancário), 48 (arrecadação) ou 44 (código de barras); recebido ${d.length}.`],
  };
}

// ============================================================================
// Código de barras ITF-25 (Interleaved 2 of 5)
// ============================================================================

const ITF_WEIGHTS = [
  '00110', // 0
  '10001', // 1
  '01001', // 2
  '11000', // 3
  '00101', // 4
  '10100', // 5
  '01100', // 6
  '00011', // 7
  '10010', // 8
  '01010', // 9
];

/** Gera SVG vetorial de um código de barras Interleaved 2 of 5 (padrão de boletos). */
export function itf25Svg(digits: string, height = 72): string {
  const clean = digits.replace(/\D/g, '');
  if (!clean || clean.length % 2 !== 0) return '';
  const narrow = 2;
  const wide = 5;
  const bars: Array<{ x: number; w: number }> = [];
  let x = 12;

  const push = (isBar: boolean, isWide: boolean) => {
    const w = isWide ? wide : narrow;
    if (isBar) bars.push({ x, w });
    x += w;
  };

  // Start: NNNN
  push(true, false);
  push(false, false);
  push(true, false);
  push(false, false);

  for (let i = 0; i < clean.length; i += 2) {
    const a = ITF_WEIGHTS[Number(clean[i])];
    const b = ITF_WEIGHTS[Number(clean[i + 1])];
    for (let j = 0; j < 5; j++) {
      push(true, a[j] === '1');
      push(false, b[j] === '1');
    }
  }

  // Stop: WNN
  push(true, true);
  push(false, false);
  push(true, false);

  const totalW = x + 12;
  const rects = bars.map((b) => `<rect x="${b.x}" y="6" width="${b.w}" height="${height}" fill="#0f172a"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${height + 12}" width="${totalW}" height="${height + 12}"><rect width="100%" height="100%" fill="#ffffff"/>${rects}</svg>`;
}
