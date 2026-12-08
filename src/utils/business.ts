import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';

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

export interface BusinessTemplateLabels {
  /** Rótulo da segunda data (vencimento, validade, entrega...). */
  dueLabel: string;
  /** Título do bloco da outra parte. */
  partyLabel: string;
  qtyLabel: string;
  unitLabel: string;
  totalLabel: string;
  /** Frase fixa impressa antes das observações, quando houver. */
  legalNote?: string;
}

/** Textos que mudam conforme o modelo, usados no PDF e na tela. */
export function businessTemplateLabels(id: BusinessTemplateId): BusinessTemplateLabels {
  const base: BusinessTemplateLabels = { dueLabel: 'Vencimento', partyLabel: 'DESTINATÁRIO / CLIENTE', qtyLabel: 'QTD.', unitLabel: 'UNITÁRIO', totalLabel: 'TOTAL:' };
  switch (id) {
    case 'quote':
      return { ...base, dueLabel: 'Validade' };
    case 'expense-report':
      return { ...base, partyLabel: 'COLABORADOR / CENTRO DE CUSTO' };
    case 'purchase-order':
      return { ...base, dueLabel: 'Entrega até', partyLabel: 'FORNECEDOR', totalLabel: 'TOTAL DO PEDIDO:' };
    case 'proforma':
      return { ...base, dueLabel: 'Validade', legalNote: 'Documento proforma, sem valor fiscal. A cobrança definitiva será emitida após a confirmação.' };
    case 'credit-note':
      return { ...base, dueLabel: 'Fatura de origem', partyLabel: 'CREDITADO A', totalLabel: 'TOTAL CREDITADO:' };
    case 'hourly-invoice':
      return { ...base, qtyLabel: 'HORAS', unitLabel: 'VALOR/HORA' };
    default:
      return base;
  }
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
  const labels = businessTemplateLabels(input.template);
  const totals = computeBusinessTotals(
    input.items,
    input.discountMode,
    input.discountValue,
    input.taxPercent,
  );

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

  drawText(input.issuerName || 'Minha Empresa', headerLeftX, cursorY, 15, fontBold, ink);
  let issuerY = cursorY - 15;
  for (const line of wrapPdfLines(input.issuerDetails || '', 230, fontRegular, 9)) {
    if (!line) continue;
    drawText(line, headerLeftX, issuerY, 9, fontRegular, muted);
    issuerY -= 12;
  }

  drawRightText(templateMeta.pdfHeading, pageWidth - marginX, cursorY, 16, fontBold, primary);
  drawRightText(
    `Nº ${input.documentNumber || '0001'}`,
    pageWidth - marginX,
    cursorY - 17,
    10,
    fontBold,
    ink,
  );
  drawRightText(
    `Emissão: ${input.issueDate || '-'}`,
    pageWidth - marginX,
    cursorY - 31,
    9,
    fontRegular,
    muted,
  );
  if (input.dueDate) {
    drawRightText(
      `${labels.dueLabel}: ${input.dueDate}`,
      pageWidth - marginX,
      cursorY - 43,
      9,
      fontRegular,
      muted,
    );
  }

  cursorY = Math.min(issuerY, cursorY - 56) - 10;
  page.drawLine({
    start: { x: marginX, y: cursorY },
    end: { x: pageWidth - marginX, y: cursorY },
    thickness: 1,
    color: border,
  });
  cursorY -= 18;

  // Recipient block
  drawText(
    labels.partyLabel,
    marginX,
    cursorY,
    8,
    fontBold,
    muted,
  );
  cursorY -= 13;
  drawText(input.clientName || 'Cliente', marginX, cursorY, 11, fontBold, ink);
  cursorY -= 13;
  for (const line of wrapPdfLines(input.clientDetails || '', contentWidth, fontRegular, 9)) {
    if (!line) continue;
    drawText(line, marginX, cursorY, 9, fontRegular, muted);
    cursorY -= 12;
  }

  cursorY -= 10;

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
    drawText('DESCRIÇÃO', marginX + 8, textY, 8.5, fontBold, muted);
    if (isPackingSlip) {
      drawRightText(labels.qtyLabel, pageWidth - marginX - 8, textY, 8.5, fontBold, muted);
    } else {
      drawRightText(labels.qtyLabel, marginX + contentWidth - 190, textY, 8.5, fontBold, muted);
      drawRightText(labels.unitLabel, marginX + contentWidth - 95, textY, 8.5, fontBold, muted);
      drawRightText('SUBTOTAL', pageWidth - marginX - 8, textY, 8.5, fontBold, muted);
    }
    cursorY -= 26;
  };

  const ensureSpace = (neededHeight: number, redrawTableHeader = false) => {
    if (cursorY - neededHeight >= bottomLimit) return;
    page = doc.addPage([pageWidth, pageHeight]);
    cursorY = pageHeight - 48;
    if (redrawTableHeader) {
      drawTableHeader();
    }
  };

  drawTableHeader();

  const descMaxWidth = isPackingSlip ? contentWidth - 90 : contentWidth - 255;
  const items = input.items.length > 0 ? input.items : [{ description: 'Item', quantity: 1, unitPrice: 0 }];

  for (const item of items) {
    const descLines = wrapPdfLines(item.description || 'Item', descMaxWidth, fontRegular, 9.5);
    const rowHeight = Math.max(22, descLines.length * 13 + 8);
    ensureSpace(rowHeight + 10, true);

    let lineY = cursorY - 4;
    for (const l of descLines) {
      drawText(l, marginX + 8, lineY, 9.5, fontRegular, ink);
      lineY -= 13;
    }

    const qtyText = String(Number.isFinite(item.quantity) ? item.quantity : 0);
    if (isPackingSlip) {
      drawRightText(qtyText, pageWidth - marginX - 8, cursorY - 4, 9.5, fontBold, ink);
    } else {
      const lineTotal =
        (Number.isFinite(item.quantity) ? item.quantity : 0) *
        (Number.isFinite(item.unitPrice) ? item.unitPrice : 0);
      drawRightText(qtyText, marginX + contentWidth - 190, cursorY - 4, 9.5, fontRegular, ink);
      drawRightText(
        formatBusinessCurrency(item.unitPrice, input.currency),
        marginX + contentWidth - 95,
        cursorY - 4,
        9.5,
        fontRegular,
        ink,
      );
      drawRightText(
        formatBusinessCurrency(lineTotal, input.currency),
        pageWidth - marginX - 8,
        cursorY - 4,
        9.5,
        fontBold,
        ink,
      );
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

  // Totals block
  if (!isPackingSlip) {
    ensureSpace(96, false);
    cursorY -= 8;
    const labelX = pageWidth - marginX - 200;
    const valX = pageWidth - marginX - 8;

    drawText('Subtotal:', labelX, cursorY, 9.5, fontRegular, muted);
    drawRightText(formatBusinessCurrency(totals.subtotal, input.currency), valX, cursorY, 9.5, fontRegular, ink);
    cursorY -= 15;

    if (totals.discountAmount > 0) {
      drawText('Desconto:', labelX, cursorY, 9.5, fontRegular, muted);
      drawRightText(
        `- ${formatBusinessCurrency(totals.discountAmount, input.currency)}`,
        valX,
        cursorY,
        9.5,
        fontRegular,
        ink,
      );
      cursorY -= 15;
    }

    if (totals.taxAmount > 0) {
      drawText(`Impostos (${input.taxPercent}%):`, labelX, cursorY, 9.5, fontRegular, muted);
      drawRightText(
        formatBusinessCurrency(totals.taxAmount, input.currency),
        valX,
        cursorY,
        9.5,
        fontRegular,
        ink,
      );
      cursorY -= 15;
    }

    // Espaço extra: o quadro do total começa 18 pt acima da linha base e cobria o subtotal.
    cursorY -= 10;
    page.drawRectangle({
      x: labelX - 8,
      y: cursorY - 6,
      width: 208,
      height: 24,
      color: softBg,
      borderColor: primary,
      borderWidth: 0.8,
    });
    drawText(labels.totalLabel, labelX, cursorY + 2, 10.5, fontBold, primary);
    drawRightText(formatBusinessCurrency(totals.total, input.currency), valX, cursorY + 2, 11, fontBold, primary);
    cursorY -= 26;
  }

  // Notes
  const notesText = [labels.legalNote, input.notes?.trim()].filter(Boolean).join('\n');
  if (notesText.length > 0) {
    const noteLines = wrapPdfLines(notesText, contentWidth - 16, fontRegular, 9);
    ensureSpace(noteLines.length * 12 + 30, false);
    cursorY -= 8;
    drawText('OBSERVAÇÕES', marginX, cursorY, 8.5, fontBold, muted);
    cursorY -= 13;
    for (const nl of noteLines) {
      ensureSpace(16, false);
      drawText(nl, marginX, cursorY, 9, fontRegular, ink);
      cursorY -= 12;
    }
  }

  // Page numbers
  const pages = doc.getPages();
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i]!;
    const footer = normalizePdfWinAnsiText(
      `Página ${i + 1} de ${pages.length}`,
    );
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
