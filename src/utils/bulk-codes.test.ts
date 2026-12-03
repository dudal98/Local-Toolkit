import { describe, expect, it } from 'vitest';
import { generateBulkCodes, maskToSegments } from './bulk-codes';

describe('bulk-codes', () => {
  it('gera códigos por blocos (ex.: 2 letras + 6 números) únicos', () => {
    const res = generateBulkCodes(
      [
        { id: 1, kind: 'upper', count: 2, value: '' },
        { id: 2, kind: 'digit', count: 6, value: '' },
      ],
      { quantity: 50, unique: true, avoidAmbiguous: false, prefix: 'BR-', suffix: '' },
    );
    expect(res.truncated).toBe(false);
    expect(res.codes).toHaveLength(50);
    expect(new Set(res.codes).size).toBe(50);
    for (const c of res.codes) expect(c).toMatch(/^BR-[A-Z]{2}\d{6}$/);
  });

  it('converte máscara textual e suporta sequência', () => {
    const segs = maskToSegments('{VIP}-AA####');
    const res = generateBulkCodes(segs, { quantity: 5, unique: true, avoidAmbiguous: true, prefix: '', suffix: '' });
    for (const c of res.codes) {
      expect(c).toMatch(/^VIP-[A-Z]{2}\d{4}$/);
      expect(c.slice(4)).not.toMatch(/[01OIl]/);
    }

    const seq = generateBulkCodes(
      [{ id: 1, kind: 'seq', count: 3, value: '', start: 10 }],
      { quantity: 3, unique: true, avoidAmbiguous: false, prefix: 'ID-', suffix: '' },
    );
    expect(seq.codes).toEqual(['ID-010', 'ID-011', 'ID-012']);
  });
});
