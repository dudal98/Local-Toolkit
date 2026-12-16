import { describe, expect, it } from 'vitest';
import { calcMeat, shoppingList } from './meat-calc';

describe('calculadora de churrasco', () => {
  it('soma 400 g por homem, 300 g por mulher e 150 g por criança', () => {
    const r = calcMeat({ men: 2, women: 2, kids: 2, appetite: 'normal', meats: [{ id: 'bovina', share: 1, pricePerKg: 0 }] });
    expect(r.people).toBe(6);
    expect(r.eatenKg).toBeCloseTo(1.7);
    expect(r.buyKg).toBe(1.7);
    expect(r.cost).toBeNull();
  });

  it('divide pelas partes e compra mais dos cortes com osso', () => {
    const r = calcMeat({
      men: 10, women: 0, kids: 0, appetite: 'normal',
      meats: [
        { id: 'bovina', share: 50, pricePerKg: 0 },
        { id: 'costela', share: 50, pricePerKg: 0 },
        { id: 'frango', share: 0, pricePerKg: 0 },
      ],
    });
    // 4 kg comidos: 2 kg de bovina, 2 kg de costela × 1,6 = 3,2 kg
    expect(r.lines.map((l) => [l.id, l.buyKg])).toEqual([['bovina', 2], ['costela', 3.2]]);
    expect(r.buyKg).toBe(5.2);
    expect(r.charcoalKg).toBe(6);
  });

  it('ajusta pelo apetite e arredonda para cima em 100 g', () => {
    const r = calcMeat({ men: 1, women: 0, kids: 0, appetite: 'alto', meats: [{ id: 'linguica', share: 1, pricePerKg: 30 }] });
    expect(r.buyKg).toBe(0.5);
    expect(r.cost).toBeCloseTo(15);
  });

  it('avisa quando só parte das carnes tem preço', () => {
    const r = calcMeat({ men: 4, women: 0, kids: 0, appetite: 'normal', meats: [{ id: 'bovina', share: 1, pricePerKg: 60 }, { id: 'linguica', share: 1, pricePerKg: 0 }] });
    expect(r.costPartial).toBe(true);
    expect(r.cost).toBeCloseTo(48);
  });

  it('recusa grupo vazio e nenhuma carne escolhida', () => {
    expect(() => calcMeat({ men: 0, women: 0, kids: 0, appetite: 'normal', meats: [{ id: 'bovina', share: 1, pricePerKg: 0 }] })).toThrow(/quantas pessoas/);
    expect(() => calcMeat({ men: 1, women: 0, kids: 0, appetite: 'normal', meats: [{ id: 'bovina', share: 0, pricePerKg: 0 }] })).toThrow(/tipo de carne/);
  });

  it('monta a lista de compras', () => {
    const r = calcMeat({ men: 2, women: 0, kids: 0, appetite: 'normal', meats: [{ id: 'bovina', share: 1, pricePerKg: 0 }] });
    expect(shoppingList(r)).toContain('- Carne bovina sem osso: 0,8 kg');
  });
});
