import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { barcodeSvg, code128Values, encodeCode128, encodeEan13, encodeUpcA, gtinCheckDigit } from './barcode';
import { buildVCard, buildWifiPayload, EMPTY_VCARD } from './qr-payloads';
import { businessTemplateLabels, generateBusinessPdf, type BusinessTemplateId } from './business';

const pattern = (modules: boolean[]) => modules.map((m) => (m ? '1' : '0')).join('');

describe('EAN-13 e UPC-A', () => {
  it('calcula o dígito verificador', () => {
    expect(gtinCheckDigit('400638133393')).toBe(1);
    expect(gtinCheckDigit('03600029145')).toBe(2);
  });
  it('gera 95 módulos com as guardas e confere o verificador', () => {
    const r = encodeEan13('400638133393');
    if (!r.valid) throw new Error(r.error);
    expect(r.text).toBe('4006381333931');
    const p = pattern(r.modules);
    expect(p).toHaveLength(95);
    expect(p.startsWith('101')).toBe(true);
    expect(p.slice(45, 50)).toBe('01010');
    expect(p.endsWith('101')).toBe(true);
    // Primeiro dígito 4 => paridade LGLLGG; segundo dígito 0 em L = 0001101.
    expect(p.slice(3, 10)).toBe('0001101');
    expect(encodeEan13('4006381333932')).toMatchObject({ valid: false });
    expect(encodeEan13('12ab')).toMatchObject({ valid: false });
  });
  it('UPC-A é o EAN-13 com zero na frente', () => {
    const upc = encodeUpcA('03600029145');
    const ean = encodeEan13('0036000291452');
    if (!upc.valid || !ean.valid) throw new Error('inválido');
    expect(upc.text).toBe('036000291452');
    expect(pattern(upc.modules)).toBe(pattern(ean.modules));
  });
});

describe('Code 128', () => {
  it('usa o conjunto C para pares de dígitos', () => {
    expect(code128Values('1234')).toEqual([105, 12, 34, (105 + 12 + 34 * 2) % 103, 106]);
  });
  it('troca de B para C em sequência longa de dígitos, com dígito ímpar em B', () => {
    const v = code128Values('A12345')!;
    expect(v.slice(0, 6)).toEqual([104, 33, 17, 99, 23, 45]);
  });
  it('volta para B depois dos dígitos', () => {
    expect(code128Values('1234AB')!.slice(0, 6)).toEqual([105, 12, 34, 100, 33, 34]);
  });
  it('tabela de padrões consistente e tamanho total', () => {
    const r = encodeCode128('PJJ123C');
    if (!r.valid) throw new Error(r.error);
    const n = code128Values('PJJ123C')!.length;
    expect(r.modules).toHaveLength(11 * (n - 1) + 13);
    expect(r.modules[0]).toBe(true);
    expect(r.modules.at(-1)).toBe(true);
  });
  it('recusa caracteres fora do ASCII visível', () => {
    expect(encodeCode128('ação')).toMatchObject({ valid: false });
    expect(encodeCode128('')).toMatchObject({ valid: false });
  });
  it('SVG com zona de silêncio e texto escapado', () => {
    const r = encodeCode128('A<B');
    if (!r.valid) throw new Error(r.error);
    const svg = barcodeSvg(r, { moduleWidth: 1, quiet: 10 });
    expect(svg).toContain(`width="${r.modules.length + 20}"`);
    expect(svg).toContain('A&lt;B');
    expect(barcodeSvg(r, { showText: false })).not.toContain('<text');
  });
});

describe('Code 128: tabela', () => {
  it('cada símbolo tem 11 módulos, barras em número par e é único', async () => {
    // Lê a tabela pela própria codificação: valor isolado → padrão de módulos.
    const seen = new Set<string>();
    for (let v = 0; v < 103; v++) {
      const text = String.fromCharCode(v + 32);
      const r = encodeCode128(text.length === 1 && v <= 94 ? text : 'A');
      if (!r.valid) throw new Error(r.error);
      if (v > 94) continue;
      const sym = pattern(r.modules.slice(11, 22));
      expect(sym).toHaveLength(11);
      expect(sym.startsWith('1') && sym.endsWith('0')).toBe(true);
      const bars = sym.match(/1+/g)!.reduce((s, b) => s + b.length, 0);
      expect(bars % 2).toBe(0);
      seen.add(sym);
    }
    expect(seen.size).toBe(95);
  });
  it('símbolos de início, parada e troca de conjunto batem com a especificação', () => {
    const r = encodeCode128('A1234B');
    if (!r.valid) throw new Error(r.error);
    const p = pattern(r.modules);
    expect(p.slice(0, 11)).toBe('11010010000'); // Start B
    expect(p.slice(22, 33)).toBe('10111011110'); // Code C
    expect(p.slice(55, 66)).toBe('10111101110'); // Code B
    expect(p.slice(-13)).toBe('1100011101011'); // Stop
    const c = encodeCode128('1234');
    if (!c.valid) throw new Error(c.error);
    expect(pattern(c.modules).slice(0, 11)).toBe('11010011100'); // Start C
  });
});

describe('conteúdo de QR Code', () => {
  it('Wi-Fi com escape de caracteres especiais', () => {
    expect(buildWifiPayload({ ssid: 'Casa;1', password: 'a:b\\c', auth: 'WPA', hidden: false })).toBe('WIFI:T:WPA;S:Casa\\;1;P:a\\:b\\\\c;;');
    expect(buildWifiPayload({ ssid: 'Livre', password: 'x', auth: 'nopass', hidden: true })).toBe('WIFI:T:nopass;S:Livre;H:true;;');
  });
  it('vCard 3.0 com campos opcionais', () => {
    const v = buildVCard({ ...EMPTY_VCARD, firstName: 'Ana', lastName: 'Silva', organization: 'Loja, Ltda', phone: '+55 (11) 99999-0000', city: 'São Paulo' });
    const lines = v.split('\r\n');
    expect(lines[0]).toBe('BEGIN:VCARD');
    expect(lines).toContain('N:Silva;Ana;;;');
    expect(lines).toContain('FN:Ana Silva');
    expect(lines).toContain('ORG:Loja\\, Ltda');
    expect(lines).toContain('TEL;TYPE=CELL:+55 (11) 99999-0000');
    expect(lines).toContain('ADR;TYPE=WORK:;;;São Paulo;;;');
    expect(lines.at(-1)).toBe('END:VCARD');
    expect(v).not.toContain('EMAIL');
  });
});

describe('novos modelos de documento', () => {
  it('rótulos por modelo', () => {
    expect(businessTemplateLabels('hourly-invoice')).toMatchObject({ qtyLabel: 'HORAS', unitLabel: 'VALOR/HORA' });
    expect(businessTemplateLabels('purchase-order')).toMatchObject({ partyLabel: 'FORNECEDOR', dueLabel: 'Entrega até' });
    expect(businessTemplateLabels('proforma').legalNote).toMatch(/sem valor fiscal/);
    expect(businessTemplateLabels('invoice').legalNote).toBeUndefined();
  });
  it('gera PDF para cada modelo novo', async () => {
    const ids: BusinessTemplateId[] = ['purchase-order', 'proforma', 'credit-note', 'hourly-invoice'];
    for (const template of ids) {
      const bytes = await generateBusinessPdf({
        template,
        currency: 'BRL',
        documentNumber: '7',
        issueDate: '02/12/2026',
        dueDate: '10/12/2026',
        issuerName: 'Empresa',
        clientName: 'Cliente',
        items: [{ description: 'Consultoria', quantity: 3.5, unitPrice: 200 }],
        discountMode: 'percent',
        discountValue: 0,
        taxPercent: 0,
        notes: 'Obrigado',
      });
      expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
    }
  });
});
