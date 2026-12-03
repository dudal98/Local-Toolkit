import { describe, expect, it } from 'vitest';
import { buildPixPayload, formatPixKey, validatePixInput } from './pix';
import { crc16Ccitt } from './qr-read';
import { itf25Svg, mod10Febraban, mod11Bancario, parseBoleto } from './boleto';
import {
  generateCnpj,
  generateCns,
  generateCpf,
  generateLuhnCard,
  generatePis,
  generatePlaca,
  generateRenavam,
  validateCnpj,
  validateCns,
  validateCpf,
  validateLuhn,
  validatePis,
  validatePlaca,
  validateRenavam,
} from './br-docs';
import { decodeOid, extractPemBlocks, parseAsn1, parsePemBlock } from './x509';
import { optimizeSvg, svgToDataUri } from './svg-optimize';

describe('pix', () => {
  it('gera payload Pix com CRC16-CCITT válido', () => {
    const payload = buildPixPayload({
      key: '(11) 98765-4321',
      keyType: 'phone',
      name: 'João da Silva',
      city: 'São Paulo',
      amount: 123.45,
      txid: 'PEDIDO01',
    });
    expect(payload.startsWith('000201')).toBe(true);
    expect(payload).toContain('br.gov.bcb.pix');
    expect(payload).toContain('+5511987654321');
    expect(payload).toContain('5406123.45');
    expect(payload).toContain('Joao da Silva');
    const body = payload.slice(0, -4);
    const crc = payload.slice(-4);
    expect(crc16Ccitt(body)).toBe(crc);
  });

  it('valida e formata chaves Pix', () => {
    expect(formatPixKey('123.456.789-01', 'cpf')).toBe('12345678901');
    expect(validatePixInput({ key: '123', keyType: 'cpf', name: 'A', city: 'B' })).toContain('11 dígitos');
    expect(validatePixInput({ key: 'a@b.com', keyType: 'email', name: 'A', city: 'B' })).toBeNull();
  });
});

describe('boleto', () => {
  it('valida boleto bancário de 47 dígitos e gera SVG ITF-25', () => {
    // Constrói um código de barras válido de 44 dígitos e deriva a linha digitável.
    const body43 = '0019' + '1356' + '0000015000' + '0000000000000000000000000';
    const dvGeral = mod11Bancario(body43);
    const barcode = body43.slice(0, 4) + String(dvGeral) + body43.slice(4);
    const parsed = parseBoleto(barcode);

    expect(parsed.valid).toBe(true);
    expect(parsed.kind).toBe('bancario');
    expect(parsed.valorCentavos).toBe(15000);
    expect(parsed.banco).toContain('Banco do Brasil');
    expect(itf25Svg(parsed.codigoBarras)).toContain('<svg');
  });

  it('detecta erro no dígito verificador', () => {
    const c1 = '001900000';
    expect(mod10Febraban(c1)).toBe(9);
    const bad = parseBoleto('00190.00001 02759.299004 00000.001170 1 13560000015000');
    expect(bad.valid).toBe(false);
    expect(bad.erros.length).toBeGreaterThan(0);
  });
});

describe('br-docs', () => {
  it('gera e valida CPF, CNPJ, PIS, CNS, RENAVAM, Placa e Luhn', () => {
    const cpf = generateCpf(true);
    expect(validateCpf(cpf).valid).toBe(true);
    expect(validateCpf('111.111.111-11').valid).toBe(false);

    const cnpj = generateCnpj(true);
    expect(validateCnpj(cnpj).valid).toBe(true);

    const pis = generatePis(true);
    expect(validatePis(pis).valid).toBe(true);

    const cns = generateCns(true);
    expect(validateCns(cns).valid).toBe(true);

    const renavam = generateRenavam();
    expect(validateRenavam(renavam).valid).toBe(true);

    const placaM = generatePlaca(true);
    expect(validatePlaca(placaM)).toMatchObject({ valid: true, kind: 'Mercosul' });

    const card = generateLuhnCard('4532', 16);
    expect(validateLuhn(card)).toMatchObject({ valid: true, brand: 'Visa' });
  });
});

describe('x509', () => {
  it('decodifica OID e árvore ASN.1 DER básica', () => {
    // OID 2.5.4.3 (CN): 55 04 03
    expect(decodeOid(new Uint8Array([0x55, 0x04, 0x03]))).toBe('2.5.4.3');
    // SEQUENCE { UTF8String "hi" }
    const der = new Uint8Array([0x30, 0x04, 0x0c, 0x02, 0x68, 0x69]);
    const node = parseAsn1(der);
    expect(node.constructed).toBe(true);
    expect(node.children).toHaveLength(1);
    expect(new TextDecoder().decode(node.children[0].bytes)).toBe('hi');
  });

  it('extrai bloco PEM e analisa certificado X.509 mínimo', async () => {
    // Certificado X.509 v3 mínimo válido em DER para teste unitário.
    const tlv = (tag: number, content: Uint8Array) => {
      const len = content.length;
      const head = len < 128 ? [tag, len] : [tag, 0x81, len];
      const out = new Uint8Array(head.length + len);
      out.set(head, 0);
      out.set(content, head.length);
      return out;
    };
    const concat = (...arrs: Uint8Array[]) => {
      const total = arrs.reduce((a, b) => a + b.length, 0);
      const out = new Uint8Array(total);
      let off = 0;
      for (const a of arrs) {
        out.set(a, off);
        off += a.length;
      }
      return out;
    };

    const oidSha256Rsa = tlv(0x06, new Uint8Array([0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x0b]));
    const algId = tlv(0x30, concat(oidSha256Rsa, tlv(0x05, new Uint8Array([]))));
    const cnAttr = tlv(0x30, concat(tlv(0x06, new Uint8Array([0x55, 0x04, 0x03])), tlv(0x0c, new TextEncoder().encode('teste.local'))));
    const name = tlv(0x30, tlv(0x31, cnAttr));
    const validity = tlv(0x30, concat(tlv(0x17, new TextEncoder().encode('250101000000Z')), tlv(0x17, new TextEncoder().encode('300101000000Z'))));
    const ecOid = tlv(0x06, new Uint8Array([0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01]));
    const p256Oid = tlv(0x06, new Uint8Array([0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07]));
    const spki = tlv(0x30, concat(tlv(0x30, concat(ecOid, p256Oid)), tlv(0x03, new Uint8Array([0x00, 0x04, 0x01, 0x02]))));
    const version = tlv(0xa0, tlv(0x02, new Uint8Array([0x02])));
    const serial = tlv(0x02, new Uint8Array([0x01, 0x02]));
    const tbs = tlv(0x30, concat(version, serial, algId, name, validity, name, spki));
    const certDer = tlv(0x30, concat(tbs, algId, tlv(0x03, new Uint8Array([0x00, 0xaa]))));
    const b64 = Buffer.from(certDer).toString('base64');
    const pem = `-----BEGIN CERTIFICATE-----\n${b64}\n-----END CERTIFICATE-----`;

    const blocks = extractPemBlocks(pem);
    expect(blocks).toHaveLength(1);
    const parsed = await parsePemBlock(blocks[0].label, blocks[0].der);
    expect(parsed.kind).toBe('CERTIFICATE');
    expect(parsed.version).toBe(3);
    expect(parsed.subject.CN).toBe('teste.local');
    expect(parsed.signatureAlgorithm).toBe('SHA256withRSA');
    expect(parsed.publicKeyAlgorithm).toContain('P-256');
    expect(parsed.sha256Fingerprint).toMatch(/^[0-9A-F:]+$/);
  });
});

describe('svg-optimize', () => {
  it('remove comentários, metadados, grupos vazios e arredonda decimais', () => {
    const raw = `<?xml version="1.0"?>\n<!-- c --><svg xmlns="http://www.w3.org/2000/svg" inkscape:version="1.0"><metadata>x</metadata><g></g><circle cx="10.1234" cy="20.000" r="5.500"/></svg>`;
    const res = optimizeSvg(raw);
    expect(res.svg).not.toContain('<!--');
    expect(res.svg).not.toContain('<metadata');
    expect(res.svg).not.toContain('<g>');
    expect(res.svg).not.toContain('inkscape:version');
    expect(res.svg).toContain('cx="10.12" cy="20" r="5.5"');
    expect(res.afterBytes).toBeLessThan(res.beforeBytes);
    expect(svgToDataUri(res.svg)).toContain('data:image/svg+xml;utf8,');
  });
});
