/**
 * Gerador de payload Pix estático (BR Code / EMV MPM) 100% offline.
 */
import { crc16Ccitt } from './qr-read';

export type PixKeyType = 'cpf' | 'cnpj' | 'email' | 'phone' | 'evp';

export interface PixOptions {
  key: string;
  keyType: PixKeyType;
  name: string;
  city: string;
  amount?: number;
  txid?: string;
  description?: string;
}

function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

/** Remove acentos e limita o tamanho para compatibilidade estrita com o padrão EMV/BR Code. */
export function normalizeEmvText(text: string, maxLen: number, fallback = ''): string {
  const clean = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, '')
    .trim();
  const out = (clean || fallback).slice(0, maxLen);
  return out;
}

/** Formata a chave Pix conforme o tipo selecionado. */
export function formatPixKey(key: string, type: PixKeyType): string {
  const trimmed = key.trim();
  if (type === 'cpf' || type === 'cnpj') return trimmed.replace(/\D/g, '');
  if (type === 'phone') {
    const digits = trimmed.replace(/\D/g, '');
    if (!digits) return '';
    return digits.startsWith('55') && digits.length >= 12 ? `+${digits}` : `+55${digits}`;
  }
  if (type === 'email') return trimmed.toLowerCase();
  return trimmed;
}

export function validatePixInput(o: PixOptions): string | null {
  const key = formatPixKey(o.key, o.keyType);
  if (!key) return 'Informe a chave Pix.';
  if (o.keyType === 'cpf' && key.length !== 11) return 'CPF deve ter 11 dígitos.';
  if (o.keyType === 'cnpj' && key.length !== 14) return 'CNPJ deve ter 14 dígitos.';
  if (o.keyType === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(key)) return 'E-mail inválido.';
  if (o.keyType === 'phone' && !/^\+55\d{10,11}$/.test(key)) return 'Telefone deve ter DDD + número (10 ou 11 dígitos).';
  if (o.keyType === 'evp' && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key)) {
    return 'Chave aleatória (EVP) deve ser um UUID válido.';
  }
  if (!o.name.trim()) return 'Informe o nome do recebedor.';
  if (!o.city.trim()) return 'Informe a cidade do recebedor.';
  if (o.amount !== undefined && (!Number.isFinite(o.amount) || o.amount < 0)) return 'Valor inválido.';
  return null;
}

/** Gera a string Pix Copia e Cola (BR Code) com CRC16-CCITT calculado no campo 63. */
export function buildPixPayload(o: PixOptions): string {
  const key = formatPixKey(o.key, o.keyType);
  const name = normalizeEmvText(o.name, 25, 'RECEBEDOR');
  const city = normalizeEmvText(o.city, 15, 'BRASIL');
  const txid = normalizeEmvText(o.txid ?? '', 25, '***').replace(/[^a-zA-Z0-9*]/g, '') || '***';
  const desc = o.description ? normalizeEmvText(o.description, 40) : '';

  const maiParts = [tlv('00', 'br.gov.bcb.pix'), tlv('01', key)];
  if (desc) maiParts.push(tlv('02', desc));

  const parts = [
    tlv('00', '01'),
    tlv('26', maiParts.join('')),
    tlv('52', '0000'),
    tlv('53', '986'),
  ];

  if (o.amount !== undefined && Number.isFinite(o.amount) && o.amount > 0) {
    parts.push(tlv('54', o.amount.toFixed(2)));
  }

  parts.push(
    tlv('58', 'BR'),
    tlv('59', name),
    tlv('60', city),
    tlv('62', tlv('05', txid)),
  );

  const withoutCrc = `${parts.join('')}6304`;
  return `${withoutCrc}${crc16Ccitt(withoutCrc)}`;
}
