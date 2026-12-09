import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import { getLang, t } from '../i18n';
import { moneyToWords } from './extenso';

// ============================================================================
// Business PDF Generator (5 Templates, BRL/USD/EUR, WinAnsi Safe, A4 Pagination)
// ============================================================================

export type BusinessTemplateId =
  | 'invoice'
  | 'receipt'
  | 'quote'
  | 'packing-slip'
  | 'expense-report'
  | 'purchase-order'
  | 'proforma'
  | 'credit-note'
  | 'hourly-invoice';

export type BusinessCurrency = 'BRL' | 'USD' | 'EUR';
export type DiscountMode = 'percent' | 'fixed';

export interface BusinessLineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  category?: string;
  /** Data da despesa (relatório de despesas). */
  date?: string;
}

export interface BusinessPdfInput {
  template: BusinessTemplateId;
  currency: BusinessCurrency;
  documentNumber: string;
  issueDate: string;
  dueDate?: string;
  issuerName: string;
  issuerDetails?: string;
  clientName: string;
  clientDetails?: string;
  items: readonly BusinessLineItem[];
  discountMode: DiscountMode;
  discountValue: number;
  taxPercent: number;
  notes?: string;
  logoBytes?: Uint8Array | null;
  /** Campos específicos do modelo (referência, forma de pagamento, endereço de entrega...). */
  extra?: Partial<Record<BusinessExtraField, string>>;
  /** Adiantamento já recebido (relatório de despesas). */
  advance?: number;
}

export interface BusinessTotals {
  subtotal: number;
  discountAmount: number;
  taxableBase: number;
  taxAmount: number;
  total: number;
}

export const BUSINESS_TEMPLATES: ReadonlyArray<{
  id: BusinessTemplateId;
  title: string;
  pdfHeading: string;
  description: string;
}> = [
  { id: 'invoice', title: 'Fatura (Invoice)', pdfHeading: 'FATURA', description: 'Cobrança formal com vencimento, itens, desconto e impostos.' },
  { id: 'receipt', title: 'Recibo', pdfHeading: 'RECIBO DE PAGAMENTO', description: 'Comprovante de pagamento recebido com discriminação de itens.' },
  { id: 'quote', title: 'Orçamento', pdfHeading: 'ORÇAMENTO', description: 'Proposta comercial com validade e valores detalhados.' },
  { id: 'packing-slip', title: 'Romaneio (Packing Slip)', pdfHeading: 'ROMANEIO DE ENVIO', description: 'Lista de conferência de volumes e quantidades expedidas.' },
  { id: 'expense-report', title: 'Relatório de Despesas', pdfHeading: 'RELATÓRIO DE DESPESAS', description: 'Prestação de contas e reembolsos corporativos.' },
  { id: 'purchase-order', title: 'Pedido de Compra', pdfHeading: 'PEDIDO DE COMPRA', description: 'Pedido formal a um fornecedor, com itens, valores e prazo de entrega.' },
  { id: 'proforma', title: 'Fatura Proforma', pdfHeading: 'FATURA PROFORMA', description: 'Prévia da cobrança antes da venda, sem valor fiscal.' },
  { id: 'credit-note', title: 'Nota de Crédito', pdfHeading: 'NOTA DE CRÉDITO', description: 'Crédito ou devolução de valores já cobrados ao cliente.' },
  { id: 'hourly-invoice', title: 'Fatura por Horas', pdfHeading: 'FATURA DE SERVIÇOS', description: 'Cobrança de serviços por horas trabalhadas e valor da hora.' },
];

/** Campos extras que cada modelo pode pedir (todos opcionais). */
export type BusinessExtraField =
  | 'reference'
  | 'paidWith'
  | 'payment'
  | 'paymentInfo'
  | 'deliveryTime'
  | 'shipTo'
  | 'carrier'
  | 'volumes'
  | 'reason';

export interface BusinessTemplateLabels {
  /** Rótulo da segunda data (vencimento, validade, entrega...). Vazio quando o modelo não usa. */
  dueLabel: string;
  /** Título do bloco da outra parte. */
  partyLabel: string;
  qtyLabel: string;
  unitLabel: string;
  totalLabel: string;
  /** Frase fixa impressa antes das observações, quando houver. */
  legalNote?: string;
  /** Campos extras deste modelo, na ordem em que aparecem. */
  fields: readonly BusinessExtraField[];
  /** Nome de cada campo extra (o de referência muda conforme o modelo). */
  fieldLabels: Readonly<Record<BusinessExtraField, string>>;
  /** Linhas de assinatura no fim do documento. */
  signatures: readonly string[];
  /** Mostra desconto e impostos. */
  discountAndTax: boolean;
}

const FIELD_LABELS: Record<BusinessExtraField, string> = {
  reference: 'Referência',
  paidWith: 'Forma de pagamento',
  payment: 'Condições de pagamento',
  paymentInfo: 'Dados para pagamento (PIX, banco)',
  deliveryTime: 'Prazo de entrega / execução',
  shipTo: 'Endereço de entrega',
  carrier: 'Transportadora / rastreio',
  volumes: 'Volumes / peso',
  reason: 'Motivo',
};

/** Textos e campos que mudam conforme o modelo, usados no PDF e na tela. */
export function businessTemplateLabels(id: BusinessTemplateId): BusinessTemplateLabels {
  const base: BusinessTemplateLabels = {
    dueLabel: 'Vencimento',
    partyLabel: 'DESTINATÁRIO / CLIENTE',
    qtyLabel: 'QTD.',
    unitLabel: 'UNITÁRIO',
    totalLabel: 'TOTAL:',
    fields: ['payment', 'paymentInfo'],
    fieldLabels: FIELD_LABELS,
    signatures: [],
    discountAndTax: true,
  };
  const ref = (label: string) => ({ ...FIELD_LABELS, reference: label });
  switch (id) {
    case 'receipt':
      return {
        ...base,
        dueLabel: 'Data do pagamento',
        partyLabel: 'RECEBIDO DE',
        totalLabel: 'VALOR RECEBIDO:',
        fields: ['reference', 'paidWith'],
        fieldLabels: ref('Referente a'),
        signatures: ['Assinatura de quem recebeu'],
      };
    case 'quote':
      return {
        ...base,
        dueLabel: 'Validade',
        fields: ['deliveryTime', 'payment'],
        signatures: ['De acordo (cliente)'],
      };
    case 'packing-slip':
      return {
        ...base,
        dueLabel: 'Data de envio',
        partyLabel: 'DESTINATÁRIO',
        fields: ['reference', 'shipTo', 'carrier', 'volumes'],
        fieldLabels: ref('Pedido / nota fiscal'),
        signatures: ['Conferido por', 'Recebido por (nome e data)'],
        discountAndTax: false,
      };
    case 'expense-report':
      return {
        ...base,
        dueLabel: '',
        partyLabel: 'COLABORADOR / CENTRO DE CUSTO',
        unitLabel: 'VALOR',
        totalLabel: 'A REEMBOLSAR:',
        fields: ['reference'],
        fieldLabels: ref('Período / projeto'),
        signatures: ['Colaborador', 'Aprovado por'],
        discountAndTax: false,
      };
    case 'purchase-order':
      return {
        ...base,
        dueLabel: 'Entrega até',
        partyLabel: 'FORNECEDOR',
        totalLabel: 'TOTAL DO PEDIDO:',
        fields: ['reference', 'shipTo', 'payment'],
        fieldLabels: ref('Cotação / referência'),
        signatures: ['Autorizado por'],
      };
    case 'proforma':
      return {
        ...base,
        dueLabel: 'Validade',
        legalNote: 'Documento proforma, sem valor fiscal. A cobrança definitiva será emitida após a confirmação.',
      };
    case 'credit-note':
      return {
        ...base,
        dueLabel: '',
        partyLabel: 'CREDITADO A',
        totalLabel: 'TOTAL CREDITADO:',
        fields: ['reference', 'reason'],
        fieldLabels: ref('Fatura de origem'),
      };
    case 'hourly-invoice':
      return {
        ...base,
        qtyLabel: 'HORAS',
        unitLabel: 'VALOR/HORA',
        fields: ['reference', 'paymentInfo'],
        fieldLabels: ref('Período / projeto'),
      };
    default:
      return base;
  }
}

/** No relatório de despesas cada linha é um valor só (quantidade 1). */
export function effectiveBusinessItems(template: BusinessTemplateId, items: readonly BusinessLineItem[]): BusinessLineItem[] {
  return template === 'expense-report' ? items.map((i) => ({ ...i, quantity: 1 })) : [...items];
}

export function formatBusinessCurrency(amount: number, currency: BusinessCurrency): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const locale = currency === 'BRL' ? 'pt-BR' : currency === 'EUR' ? 'pt-PT' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

const WINANSI_EXTRA_CHARS = new Set([
  '€', '‚', 'ƒ', '„', '…', '†', '‡', 'ˆ', '‰', 'Š', '‹', 'Œ', 'Ž',
  '‘', '’', '“', '”', '•', '–', '—', '˜', '™', 'š', '›', 'œ', 'ž', 'Ÿ',
]);

const WINANSI_SYMBOL_MAP: Record<string, string> = {
  '→': '->',
  '←': '<-',
  '↔': '<->',
  '⇒': '=>',
  '✓': '[v]',
  '✔': '[v]',
  '✗': '[x]',
  '✘': '[x]',
  '×': 'x',
  '÷': '/',
  '≥': '>=',
  '≤': '<=',
  '≠': '!=',
  '≈': '~=',
  '•': '*',
  '◦': '-',
  '▪': '-',
  '\u00A0': ' ',
  '\t': '  ',
};

/**
 * Normaliza texto para codificação segura em WinAnsi (StandardFonts do pdf-lib):
 * aplica NFC, mapeia setas/símbolos comuns e remove caracteres fora de WinAnsi.
 */
export function normalizePdfWinAnsiText(text: string): string {
  if (!text) return '';
  const nfc = text.normalize('NFC');
  let out = '';
  for (const ch of nfc) {
    if (ch === '\n') {
      out += '\n';
      continue;
    }
    if (ch === '\r') continue;
    const mapped = WINANSI_SYMBOL_MAP[ch];
    if (mapped !== undefined) {
      out += mapped;
      continue;
    }
    const code = ch.codePointAt(0) ?? 0;
    if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || WINANSI_EXTRA_CHARS.has(ch)) {
      out += ch;
    } else if (code >= 0x2000 && code <= 0x200b) {
      out += ' ';
    } else {
      out += '?';
    }
  }
  return out;
}

export function wrapPdfLines(
  text: string,
  maxWidthPt: number,
  font: PDFFont,
  fontSize: number,
): string[] {
  const safeText = normalizePdfWinAnsiText(text);
  if (!safeText) return [''];
  const paragraphs = safeText.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (para.trim().length === 0) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidthPt) {
        current = candidate;
      } else {
        if (current) {
          lines.push(current);
          current = '';
        }
        // Quebra token único muito longo
        if (font.widthOfTextAtSize(word, fontSize) > maxWidthPt) {
          let chunk = '';
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, fontSize) > maxWidthPt && chunk.length > 0) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          current = chunk;
        } else {
          current = word;
        }
      }
    }
    if (current) lines.push(current);
  }

  return lines.length > 0 ? lines : [''];
}

export function computeBusinessTotals(
  items: readonly BusinessLineItem[],
  discountMode: DiscountMode,
  discountValue: number,
  taxPercent: number,
): BusinessTotals {
  let subtotal = 0;
  for (const item of items) {
    const qty = Number.isFinite(item.quantity) && item.quantity > 0 ? item.quantity : 0;
    const price = Number.isFinite(item.unitPrice) && item.unitPrice >= 0 ? item.unitPrice : 0;
    subtotal += qty * price;
  }

  const safeDiscountVal = Number.isFinite(discountValue) && discountValue > 0 ? discountValue : 0;
  const rawDiscount =
    discountMode === 'percent' ? subtotal * (Math.min(100, safeDiscountVal) / 100) : safeDiscountVal;
  const discountAmount = Math.min(subtotal, Math.max(0, rawDiscount));
  const taxableBase = Math.max(0, subtotal - discountAmount);
  const safeTaxPct = Number.isFinite(taxPercent) && taxPercent > 0 ? taxPercent : 0;
  const taxAmount = taxableBase * (safeTaxPct / 100);
  const total = taxableBase + taxAmount;

  return {
    subtotal: Number(subtotal.toFixed(2)),
    discountAmount: Number(discountAmount.toFixed(2)),
    taxableBase: Number(taxableBase.toFixed(2)),
    taxAmount: Number(taxAmount.toFixed(2)),
    total: Number(total.toFixed(2)),
  };
}

function detectLogoFormat(bytes: Uint8Array): 'png' | 'jpg' | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return 'png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'jpg';
  }
  return null;
}

export async function generateBusinessPdf(input: BusinessPdfInput): Promise<Uint8Array<ArrayBuffer>> {
  const doc = await PDFDocument.create();
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28; // A4
  const pageHeight = 841.89;
  const marginX = 44;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = 56;

  const templateMeta =
    BUSINESS_TEMPLATES.find((t) => t.id === input.template) ?? BUSINESS_TEMPLATES[0]!;
  const isPackingSlip = input.template === 'packing-slip';
  const isExpense = input.template === 'expense-report';
  const labels = businessTemplateLabels(input.template);
  const items = effectiveBusinessItems(input.template, input.items);
  const totals = computeBusinessTotals(
    items,
    labels.discountAndTax ? input.discountMode : 'fixed',
    labels.discountAndTax ? input.discountValue : 0,
    labels.discountAndTax ? input.taxPercent : 0,
  );
  const advance = isExpense && Number.isFinite(input.advance) && (input.advance ?? 0) > 0 ? Number(input.advance) : 0;
  const money = (v: number) => formatBusinessCurrency(v, input.currency);

  let embeddedLogo: PDFImage | null = null;
  if (input.logoBytes && input.logoBytes.byteLength > 0) {
    const fmt = detectLogoFormat(input.logoBytes);
    if (fmt === 'png') {
      embeddedLogo = await doc.embedPng(input.logoBytes.slice());
    } else if (fmt === 'jpg') {
      embeddedLogo = await doc.embedJpg(input.logoBytes.slice());
    }
  }

  const primary = rgb(0.18, 0.25, 0.62);
  const ink = rgb(0.12, 0.14, 0.18);
  const muted = rgb(0.42, 0.46, 0.54);
  const border = rgb(0.84, 0.87, 0.91);
  const softBg = rgb(0.96, 0.97, 0.99);

  let page: PDFPage = doc.addPage([pageWidth, pageHeight]);
  let cursorY = pageHeight - 46;

  const drawText = (
    text: string,
    x: number,
    y: number,
    size: number,
    font: PDFFont = fontRegular,
    color = ink,
  ) => {
    page.drawText(normalizePdfWinAnsiText(text), { x, y, size, font, color });
  };

  const drawRightText = (
    text: string,
    rightX: number,
    y: number,
    size: number,
    font: PDFFont = fontRegular,
    color = ink,
  ) => {
    const safe = normalizePdfWinAnsiText(text);
    const w = font.widthOfTextAtSize(safe, size);
    page.drawText(safe, { x: rightX - w, y, size, font, color });
  };

  const ensureSpace = (neededHeight: number, onNewPage?: () => void) => {
    if (cursorY - neededHeight >= bottomLimit) return;
    page = doc.addPage([pageWidth, pageHeight]);
    cursorY = pageHeight - 48;
    onNewPage?.();
  };

  // Header
  let headerLeftX = marginX;
  if (embeddedLogo) {
    const maxW = 90;
    const maxH = 44;
    const scale = Math.min(maxW / embeddedLogo.width, maxH / embeddedLogo.height, 1);
    const w = embeddedLogo.width * scale;
    const h = embeddedLogo.height * scale;
    page.drawImage(embeddedLogo, { x: marginX, y: cursorY - h + 10, width: w, height: h });
    headerLeftX = marginX + w + 14;
  }

  drawText(input.issuerName || t('Minha Empresa'), headerLeftX, cursorY, 15, fontBold, ink);
  let issuerY = cursorY - 15;
  for (const line of wrapPdfLines(input.issuerDetails || '', 230, fontRegular, 9)) {
    if (!line) continue;
    drawText(line, headerLeftX, issuerY, 9, fontRegular, muted);
    issuerY -= 12;
  }

  drawRightText(t(templateMeta.pdfHeading), pageWidth - marginX, cursorY, 16, fontBold, primary);
  drawRightText(t('Nº {0}', { 0: input.documentNumber || '0001' }), pageWidth - marginX, cursorY - 17, 10, fontBold, ink);
  drawRightText(t('Emissão: {0}', { 0: input.issueDate || '-' }), pageWidth - marginX, cursorY - 31, 9, fontRegular, muted);
  if (input.dueDate && labels.dueLabel) {
    drawRightText(`${t(labels.dueLabel)}: ${input.dueDate}`, pageWidth - marginX, cursorY - 43, 9, fontRegular, muted);
  }

  cursorY = Math.min(issuerY, cursorY - 56) - 10;
  page.drawLine({
    start: { x: marginX, y: cursorY },
    end: { x: pageWidth - marginX, y: cursorY },
    thickness: 1,
    color: border,
  });
  cursorY -= 18;

  // Bloco da outra parte
  drawText(t(labels.partyLabel), marginX, cursorY, 8, fontBold, muted);
  cursorY -= 13;
  drawText(input.clientName || t('Cliente'), marginX, cursorY, 11, fontBold, ink);
  cursorY -= 13;
  for (const line of wrapPdfLines(input.clientDetails || '', contentWidth, fontRegular, 9)) {
    if (!line) continue;
    drawText(line, marginX, cursorY, 9, fontRegular, muted);
    cursorY -= 12;
  }

  // Campos específicos do modelo (só os preenchidos)
  // No recibo, a referência já entra na frase de recebimento.
  const filled = labels.fields
    .filter((f) => !(input.template === 'receipt' && f === 'reference'))
    .map((f) => [t(labels.fieldLabels[f]), input.extra?.[f]?.trim() ?? ''] as const)
    .filter(([, v]) => v.length > 0);
  if (filled.length > 0) {
    cursorY -= 6;
    for (const [label, value] of filled) {
      const head = `${label}: `;
      const headW = fontBold.widthOfTextAtSize(normalizePdfWinAnsiText(head), 9);
      const lines = wrapPdfLines(value, contentWidth - headW, fontRegular, 9).filter((l) => l.length > 0);
      ensureSpace(lines.length * 12 + 4);
      drawText(head, marginX, cursorY, 9, fontBold, ink);
      lines.forEach((l, i) => {
        drawText(l, marginX + headW, cursorY, 9, fontRegular, ink);
        if (i < lines.length - 1) cursorY -= 12;
      });
      cursorY -= 13;
    }
  }

  // Recibo: declaração de recebimento com o valor (por extenso em reais)
  if (input.template === 'receipt') {
    const cents = BigInt(Math.round(totals.total * 100));
    const words = input.currency === 'BRL' && getLang() === 'pt' ? ` (${moneyToWords(cents)})` : '';
    const reference = input.extra?.reference?.trim();
    const statement = t('Recebi(emos) de {0} a importância de {1}{2}, referente a {3}.', {
      0: input.clientName || t('Cliente'),
      1: money(totals.total),
      2: words,
      3: reference || t('itens discriminados abaixo'),
    });
    const lines = wrapPdfLines(statement, contentWidth - 20, fontRegular, 10).filter((l) => l.length > 0);
    const boxH = lines.length * 14 + 14;
    cursorY -= 6;
    page.drawRectangle({ x: marginX, y: cursorY - boxH + 10, width: contentWidth, height: boxH, color: softBg, borderColor: border, borderWidth: 0.75 });
    let y = cursorY - 4;
    for (const l of lines) {
      drawText(l, marginX + 10, y, 10, fontRegular, ink);
      y -= 14;
    }
    cursorY -= boxH + 4;
  }

  cursorY -= 10;

  // Colunas da tabela (direita de cada coluna numérica)
  const colQty = marginX + contentWidth - 190;
  const colUnit = marginX + contentWidth - 95;
  const colEnd = pageWidth - marginX - 8;
  const colDateX = marginX + 8;
  const descX = isExpense ? marginX + 74 : marginX + 8;
  const colCategoryX = marginX + contentWidth - 205;

  const drawTableHeader = () => {
    page.drawRectangle({
      x: marginX,
      y: cursorY - 18,
      width: contentWidth,
      height: 22,
      color: softBg,
      borderColor: border,
      borderWidth: 0.75,
    });
    const textY = cursorY - 10;
    if (isExpense) {
      drawText(t('DATA'), colDateX, textY, 8.5, fontBold, muted);
      drawText(t('DESCRIÇÃO'), descX, textY, 8.5, fontBold, muted);
      drawText(t('CATEGORIA'), colCategoryX, textY, 8.5, fontBold, muted);
      drawRightText(t(labels.unitLabel), colEnd, textY, 8.5, fontBold, muted);
    } else if (isPackingSlip) {
      drawText(t('DESCRIÇÃO'), descX, textY, 8.5, fontBold, muted);
      drawRightText(t(labels.qtyLabel), colEnd - 60, textY, 8.5, fontBold, muted);
      drawRightText(t('CONFERIDO'), colEnd, textY, 8.5, fontBold, muted);
    } else {
      drawText(t('DESCRIÇÃO'), descX, textY, 8.5, fontBold, muted);
      drawRightText(t(labels.qtyLabel), colQty, textY, 8.5, fontBold, muted);
      drawRightText(t(labels.unitLabel), colUnit, textY, 8.5, fontBold, muted);
      drawRightText('SUBTOTAL', colEnd, textY, 8.5, fontBold, muted);
    }
    cursorY -= 26;
  };

  drawTableHeader();

  const descMaxWidth = isExpense ? colCategoryX - descX - 10 : isPackingSlip ? contentWidth - 150 : contentWidth - 255;
  const rows = items.length > 0 ? items : [{ description: 'Item', quantity: 1, unitPrice: 0 }];

  for (const item of rows) {
    const descLines = wrapPdfLines(item.description || 'Item', descMaxWidth, fontRegular, 9.5);
    const rowHeight = Math.max(22, descLines.length * 13 + 8);
    ensureSpace(rowHeight + 10, drawTableHeader);

    let lineY = cursorY - 4;
    for (const l of descLines) {
      drawText(l, descX, lineY, 9.5, fontRegular, ink);
      lineY -= 13;
    }

    const qty = Number.isFinite(item.quantity) ? item.quantity : 0;
    const unit = Number.isFinite(item.unitPrice) ? item.unitPrice : 0;
    if (isExpense) {
      drawText(item.date || '-', colDateX, cursorY - 4, 9, fontRegular, ink);
      const cat = wrapPdfLines(item.category || '-', 120, fontRegular, 9)[0] ?? '-';
      drawText(cat, colCategoryX, cursorY - 4, 9, fontRegular, muted);
      drawRightText(money(unit), colEnd, cursorY - 4, 9.5, fontBold, ink);
    } else if (isPackingSlip) {
      drawRightText(String(qty), colEnd - 60, cursorY - 4, 9.5, fontBold, ink);
      page.drawRectangle({ x: colEnd - 30, y: cursorY - 7, width: 10, height: 10, borderColor: muted, borderWidth: 0.8 });
    } else {
      drawRightText(String(qty), colQty, cursorY - 4, 9.5, fontRegular, ink);
      drawRightText(money(item.unitPrice), colUnit, cursorY - 4, 9.5, fontRegular, ink);
      drawRightText(money(qty * unit), colEnd, cursorY - 4, 9.5, fontBold, ink);
    }

    cursorY -= rowHeight;
    page.drawLine({
      start: { x: marginX, y: cursorY + 2 },
      end: { x: pageWidth - marginX, y: cursorY + 2 },
      thickness: 0.5,
      color: border,
    });
    cursorY -= 4;
  }

  // Totais
  const labelX = pageWidth - marginX - 200;
  const valX = pageWidth - marginX - 8;
  const totalLine = (label: string, value: string) => {
    drawText(label, labelX, cursorY, 9.5, fontRegular, muted);
    drawRightText(value, valX, cursorY, 9.5, fontRegular, ink);
    cursorY -= 15;
  };
  const totalBox = (label: string, value: string) => {
    // Espaço extra: o quadro do total começa 18 pt acima da linha base e cobria a linha de cima.
    cursorY -= 10;
    page.drawRectangle({ x: labelX - 8, y: cursorY - 6, width: 208, height: 24, color: softBg, borderColor: primary, borderWidth: 0.8 });
    drawText(label, labelX, cursorY + 2, 10.5, fontBold, primary);
    drawRightText(value, valX, cursorY + 2, 11, fontBold, primary);
    cursorY -= 26;
  };

  if (isPackingSlip) {
    ensureSpace(30);
    cursorY -= 8;
    const units = rows.reduce((s, i) => s + (Number.isFinite(i.quantity) ? i.quantity : 0), 0);
    totalLine(t('Itens:'), String(rows.length));
    totalLine(t('Unidades:'), String(units));
  } else if (isExpense) {
    ensureSpace(80);
    cursorY -= 8;
    totalLine(t('Total de despesas:'), money(totals.total));
    if (advance > 0) totalLine(t('Adiantamento recebido:'), `- ${money(advance)}`);
    const balance = totals.total - advance;
    totalBox(t(balance < 0 ? 'A DEVOLVER:' : labels.totalLabel), money(Math.abs(balance)));
  } else {
    ensureSpace(96);
    cursorY -= 8;
    totalLine(t('Subtotal:'), money(totals.subtotal));
    if (totals.discountAmount > 0) totalLine(t('Desconto:'), `- ${money(totals.discountAmount)}`);
    if (totals.taxAmount > 0) totalLine(t('Impostos ({0}%):', { 0: input.taxPercent }), money(totals.taxAmount));
    totalBox(t(labels.totalLabel), money(totals.total));
  }

  // Observações
  const notesText = [labels.legalNote && t(labels.legalNote), input.notes?.trim()].filter(Boolean).join('\n');
  if (notesText.length > 0) {
    const noteLines = wrapPdfLines(notesText, contentWidth - 16, fontRegular, 9);
    ensureSpace(noteLines.length * 12 + 30);
    cursorY -= 8;
    drawText(t('OBSERVAÇÕES'), marginX, cursorY, 8.5, fontBold, muted);
    cursorY -= 13;
    for (const nl of noteLines) {
      ensureSpace(16);
      drawText(nl, marginX, cursorY, 9, fontRegular, ink);
      cursorY -= 12;
    }
  }

  // Assinaturas
  if (labels.signatures.length > 0) {
    ensureSpace(80);
    cursorY -= 46;
    const gap = 30;
    const w = labels.signatures.length > 1 ? (contentWidth - gap) / 2 : contentWidth / 2;
    labels.signatures.forEach((label, i) => {
      const x = marginX + (i % 2) * (w + gap);
      page.drawLine({ start: { x, y: cursorY }, end: { x: x + w, y: cursorY }, thickness: 0.8, color: ink });
      const safe = normalizePdfWinAnsiText(t(label));
      const tw = fontRegular.widthOfTextAtSize(safe, 8.5);
      page.drawText(safe, { x: x + (w - tw) / 2, y: cursorY - 12, size: 8.5, font: fontRegular, color: muted });
    });
    cursorY -= 20;
  }

  // Numeração das páginas
  const pages = doc.getPages();
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i]!;
    const footer = normalizePdfWinAnsiText(t('Página {0} de {1}', { 0: i + 1, 1: pages.length }));
    p.drawText(footer, {
      x: marginX,
      y: 24,
      size: 8,
      font: fontRegular,
      color: muted,
    });
  }

  const saved = await doc.save();
  return new Uint8Array(saved);
}

// ============================================================================
// Margin, Markup, Break-Even, Revenue Projection, Commission & Salary
// ============================================================================

export interface MarginMarkupResult {
  valid: boolean;
  cost: number;
  price: number;
  profit: number;
  marginPercent: number;
  markupPercent: number;
  error?: string;
}

export function calculateMarginMarkupFromCostPrice(
  cost: number,
  price: number,
): MarginMarkupResult {
  if (!Number.isFinite(cost) || !Number.isFinite(price) || cost <= 0 || price <= 0) {
    return {
      valid: false,
      cost: 0,
      price: 0,
      profit: 0,
      marginPercent: 0,
      markupPercent: 0,
      error: 'Custo e preço de venda devem ser maiores que zero.',
    };
  }
  const profit = price - cost;
  const marginPercent = (profit / price) * 100;
  const markupPercent = (profit / cost) * 100;
  return {
    valid: true,
    cost: Number(cost.toFixed(2)),
    price: Number(price.toFixed(2)),
    profit: Number(profit.toFixed(2)),
    marginPercent: Number(marginPercent.toFixed(2)),
    markupPercent: Number(markupPercent.toFixed(2)),
  };
}

export function calculatePriceFromMargin(
  cost: number,
  marginPercent: number,
): MarginMarkupResult {
  if (!Number.isFinite(cost) || !Number.isFinite(marginPercent) || cost <= 0) {
    return {
      valid: false,
      cost: 0,
      price: 0,
      profit: 0,
      marginPercent: 0,
      markupPercent: 0,
      error: 'O custo deve ser maior que zero.',
    };
  }
  if (marginPercent < 0 || marginPercent >= 100) {
    return {
      valid: false,
      cost,
      price: 0,
      profit: 0,
      marginPercent,
      markupPercent: 0,
      error: 'A margem de lucro deve estar entre 0% e 99,99% (100% implicaria custo zero).',
    };
  }
  const price = cost / (1 - marginPercent / 100);
  return calculateMarginMarkupFromCostPrice(cost, price);
}

export function calculatePriceFromMarkup(
  cost: number,
  markupPercent: number,
): MarginMarkupResult {
  if (!Number.isFinite(cost) || !Number.isFinite(markupPercent) || cost <= 0 || markupPercent < 0) {
    return {
      valid: false,
      cost: 0,
      price: 0,
      profit: 0,
      marginPercent: 0,
      markupPercent: 0,
      error: 'Informe custo positivo e markup não negativo.',
    };
  }
  const price = cost * (1 + markupPercent / 100);
  return calculateMarginMarkupFromCostPrice(cost, price);
}

export interface RevenueProjectionMonth {
  month: number;
  revenue: number;
  cumulativeRevenue: number;
}

export function calculateRevenueProjection(input: {
  initialMonthlyRevenue: number;
  monthlyGrowthPercent: number;
  months: number;
}): {
  valid: boolean;
  rows: RevenueProjectionMonth[];
  totalRevenue: number;
  finalMonthlyRevenue: number;
  error?: string;
} {
  const { initialMonthlyRevenue, monthlyGrowthPercent, months } = input;
  if (
    !Number.isFinite(initialMonthlyRevenue) ||
    !Number.isFinite(monthlyGrowthPercent) ||
    !Number.isFinite(months) ||
    initialMonthlyRevenue < 0 ||
    months <= 0 ||
    months > 120
  ) {
    return {
      valid: false,
      rows: [],
      totalRevenue: 0,
      finalMonthlyRevenue: 0,
      error: 'Informe receita inicial não negativa e horizonte entre 1 e 120 meses.',
    };
  }

  const count = Math.round(months);
  const growth = monthlyGrowthPercent / 100;
  const rows: RevenueProjectionMonth[] = [];
  let cumulative = 0;

  for (let m = 1; m <= count; m++) {
    const rev = Math.max(0, initialMonthlyRevenue * Math.pow(1 + growth, m - 1));
    cumulative += rev;
    rows.push({
      month: m,
      revenue: Number(rev.toFixed(2)),
      cumulativeRevenue: Number(cumulative.toFixed(2)),
    });
  }

  return {
    valid: true,
    rows,
    totalRevenue: Number(cumulative.toFixed(2)),
    finalMonthlyRevenue: rows[rows.length - 1]?.revenue ?? 0,
  };
}

export interface CommissionTier {
  upTo: number | null; // null = sem teto
  ratePercent: number;
}

export function calculateCommission(input: {
  salesAmount: number;
  mode: 'flat' | 'tiered';
  flatRatePercent?: number;
  tiers?: readonly CommissionTier[];
}): {
  valid: boolean;
  commission: number;
  effectiveRatePercent: number;
  netAfterCommission: number;
  breakdown: Array<{ label: string; base: number; ratePercent: number; amount: number }>;
  error?: string;
} {
  const { salesAmount, mode, flatRatePercent = 0, tiers = [] } = input;
  if (!Number.isFinite(salesAmount) || salesAmount < 0) {
    return {
      valid: false,
      commission: 0,
      effectiveRatePercent: 0,
      netAfterCommission: 0,
      breakdown: [],
      error: 'O valor de vendas não pode ser negativo.',
    };
  }

  if (mode === 'flat') {
    if (!Number.isFinite(flatRatePercent) || flatRatePercent < 0 || flatRatePercent > 100) {
      return {
        valid: false,
        commission: 0,
        effectiveRatePercent: 0,
        netAfterCommission: 0,
        breakdown: [],
        error: 'A taxa fixa deve estar entre 0% e 100%.',
      };
    }
    const commission = salesAmount * (flatRatePercent / 100);
    return {
      valid: true,
      commission: Number(commission.toFixed(2)),
      effectiveRatePercent: Number(flatRatePercent.toFixed(2)),
      netAfterCommission: Number((salesAmount - commission).toFixed(2)),
      breakdown: [
        {
          label: 'Taxa fixa',
          base: Number(salesAmount.toFixed(2)),
          ratePercent: flatRatePercent,
          amount: Number(commission.toFixed(2)),
        },
      ],
    };
  }

  if (tiers.length === 0) {
    return {
      valid: false,
      commission: 0,
      effectiveRatePercent: 0,
      netAfterCommission: 0,
      breakdown: [],
      error: 'Configure pelo menos uma faixa de comissão.',
    };
  }

  const sortedTiers = tiers
    .slice()
    .sort((a, b) => (a.upTo ?? Infinity) - (b.upTo ?? Infinity));

  let prevCap = 0;
  let totalCommission = 0;
  const breakdown: Array<{ label: string; base: number; ratePercent: number; amount: number }> = [];

  for (const tier of sortedTiers) {
    const cap = tier.upTo === null ? Infinity : Math.max(prevCap, tier.upTo);
    if (salesAmount <= prevCap) break;
    const sliceBase = Math.min(salesAmount, cap) - prevCap;
    const rate = Math.max(0, Math.min(100, tier.ratePercent));
    const amount = sliceBase * (rate / 100);
    totalCommission += amount;
    breakdown.push({
      label: tier.upTo === null ? `Acima de ${prevCap}` : `${prevCap} até ${cap}`,
      base: Number(sliceBase.toFixed(2)),
      ratePercent: rate,
      amount: Number(amount.toFixed(2)),
    });
    prevCap = cap;
  }

  const effectiveRatePercent = salesAmount > 0 ? (totalCommission / salesAmount) * 100 : 0;
  return {
    valid: true,
    commission: Number(totalCommission.toFixed(2)),
    effectiveRatePercent: Number(effectiveRatePercent.toFixed(2)),
    netAfterCommission: Number((salesAmount - totalCommission).toFixed(2)),
    breakdown,
  };
}

export type SalaryPeriod = 'hourly' | 'daily' | 'weekly' | 'monthly' | 'annual';

export interface SalaryConversionResult {
  valid: boolean;
  hourly: number;
  daily: number;
  weekly: number;
  monthly: number;
  annual: number;
  error?: string;
}

export function convertSalary(input: {
  amount: number;
  period: SalaryPeriod;
  hoursPerWeek?: number;
  daysPerWeek?: number;
  weeksPerYear?: number;
}): SalaryConversionResult {
  const {
    amount,
    period,
    hoursPerWeek = 40,
    daysPerWeek = 5,
    weeksPerYear = 52,
  } = input;

  if (
    !Number.isFinite(amount) ||
    amount < 0 ||
    !Number.isFinite(hoursPerWeek) ||
    hoursPerWeek <= 0 ||
    !Number.isFinite(daysPerWeek) ||
    daysPerWeek <= 0 ||
    !Number.isFinite(weeksPerYear) ||
    weeksPerYear <= 0
  ) {
    return {
      valid: false,
      hourly: 0,
      daily: 0,
      weekly: 0,
      monthly: 0,
      annual: 0,
      error: 'Informe valor não negativo e jornada (horas/dias/semanas) maior que zero.',
    };
  }

  const hoursPerYear = hoursPerWeek * weeksPerYear;
  const daysPerYear = daysPerWeek * weeksPerYear;

  let annual = 0;
  if (period === 'hourly') annual = amount * hoursPerYear;
  else if (period === 'daily') annual = amount * daysPerYear;
  else if (period === 'weekly') annual = amount * weeksPerYear;
  else if (period === 'monthly') annual = amount * 12;
  else annual = amount;

  return {
    valid: true,
    hourly: Number((annual / hoursPerYear).toFixed(2)),
    daily: Number((annual / daysPerYear).toFixed(2)),
    weekly: Number((annual / weeksPerYear).toFixed(2)),
    monthly: Number((annual / 12).toFixed(2)),
    annual: Number(annual.toFixed(2)),
  };
}
