import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  calculateCommission,
  calculateMarginMarkupFromCostPrice,
  calculatePriceFromMargin,
  calculatePriceFromMarkup,
  calculateRevenueProjection,
  computeBusinessTotals,
  convertSalary,
  formatBusinessCurrency,
  generateBusinessPdf,
  normalizePdfWinAnsiText,
} from './business';

describe('business utils - PDF generator & WinAnsi normalization', () => {
  it('normalizes NFD accents and unsupported symbols for pdf-lib WinAnsi', () => {
    const nfd = 'Orçamento São João → R$ 100,00 ✓ 🚀'.normalize('NFD');
    const normalized = normalizePdfWinAnsiText(nfd);
    expect(normalized).toContain('Orçamento');
    expect(normalized).toContain('->');
    expect(normalized).toContain('[v]');
    expect(normalized).not.toContain('🚀');
  });

  it('computes totals clamping discounts and handling taxes', () => {
    const totals = computeBusinessTotals(
      [
        { description: 'Serviço A', quantity: 2, unitPrice: 150 },
        { description: 'Serviço B', quantity: 1, unitPrice: 200 },
      ],
      'percent',
      10,
      5,
    );
    expect(totals.subtotal).toBe(500);
    expect(totals.discountAmount).toBe(50);
    expect(totals.taxableBase).toBe(450);
    expect(totals.taxAmount).toBe(22.5);
    expect(totals.total).toBe(472.5);

    const clamped = computeBusinessTotals([{ description: 'X', quantity: 1, unitPrice: 50 }], 'fixed', 999, 0);
    expect(clamped.discountAmount).toBe(50);
    expect(clamped.total).toBe(0);
  });

  it('generates valid multi-page A4 PDF across templates without WinAnsi crashes', async () => {
    const manyItems = Array.from({ length: 45 }, (_, idx) => ({
      description: `Consultoria Técnica #${idx + 1} → Análise São Paulo ✓ 🚀`,
      quantity: 1,
      unitPrice: 100,
    }));

    const bytes = await generateBusinessPdf({
      template: 'invoice',
      currency: 'BRL',
      documentNumber: 'FAT-2026-001',
      issueDate: '02/12/2026',
      dueDate: '12/12/2026',
      issuerName: 'Estúdio Local Ltda',
      issuerDetails: 'Av. Paulista, 1000 · São Paulo/SP',
      clientName: 'Cliente Exemplo S.A.',
      clientDetails: 'Rua das Flores, 50',
      items: manyItems,
      discountMode: 'percent',
      discountValue: 5,
      taxPercent: 10,
      notes: 'Pagamento via PIX → chave local.',
    });

    const loaded = await PDFDocument.load(bytes);
    expect(loaded.getPageCount()).toBeGreaterThan(1);
    expect(formatBusinessCurrency(1234.5, 'BRL')).toContain('1.234,50');
  });
});

describe('business utils - margin, markup, commission, revenue & salary', () => {
  it('computes margin, markup, and target prices with zero-div guards', () => {
    const mm = calculateMarginMarkupFromCostPrice(100, 150);
    expect(mm.valid).toBe(true);
    expect(mm.profit).toBe(50);
    expect(mm.marginPercent).toBeCloseTo(33.33, 2);
    expect(mm.markupPercent).toBe(50);

    expect(calculateMarginMarkupFromCostPrice(0, 100).valid).toBe(false);
    expect(calculatePriceFromMargin(100, 100).valid).toBe(false);
    expect(calculatePriceFromMargin(100, 20).price).toBeCloseTo(125, 2);
    expect(calculatePriceFromMarkup(100, 50).price).toBeCloseTo(150, 2);
  });

  it('computes revenue projection, flat/tiered commissions, and salary conversion', () => {
    const proj = calculateRevenueProjection({
      initialMonthlyRevenue: 1000,
      monthlyGrowthPercent: 10,
      months: 3,
    });
    expect(proj.valid).toBe(true);
    expect(proj.rows[2]!.revenue).toBeCloseTo(1210, 2);

    const tiered = calculateCommission({
      salesAmount: 15_000,
      mode: 'tiered',
      tiers: [
        { upTo: 10_000, ratePercent: 5 },
        { upTo: null, ratePercent: 10 },
      ],
    });
    expect(tiered.valid).toBe(true);
    expect(tiered.commission).toBe(1000); // 500 + 500

    const sal = convertSalary({ amount: 50, period: 'hourly', hoursPerWeek: 40, daysPerWeek: 5, weeksPerYear: 52 });
    expect(sal.valid).toBe(true);
    expect(sal.annual).toBe(104_000);
    expect(sal.weekly).toBe(2000);
    expect(convertSalary({ amount: 50, period: 'hourly', hoursPerWeek: 0 }).valid).toBe(false);
  });
});
