import { describe, expect, it } from 'vitest';
import { PAYMENT_ERRORS, filterPaymentErrors } from './payment-errors';

describe('payment-errors', () => {
  it('contém códigos de Mercado Pago e PagBank e filtra corretamente', () => {
    expect(PAYMENT_ERRORS.some((e) => e.provider === 'mercado-pago')).toBe(true);
    expect(PAYMENT_ERRORS.some((e) => e.provider === 'pagbank')).toBe(true);

    const mp = filterPaymentErrors('insufficient', 'mercado-pago', 'all');
    expect(mp).toHaveLength(1);
    expect(mp[0].code).toBe('cc_rejected_insufficient_amount');

    const pb = filterPaymentErrors('20001', 'pagbank', 'recusa');
    expect(pb).toHaveLength(1);
    expect(pb[0].code).toBe('20001');
  });
});
