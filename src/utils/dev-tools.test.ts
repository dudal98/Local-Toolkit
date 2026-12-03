import { describe, expect, it } from 'vitest';
import {
  analyzeJwtClaims,
  analyzeSvg,
  createHsJwt,
  decodeJwt,
  formatTimestamp,
  generateNanoId,
  isoWeekNumber,
  optimizeSvg,
  DEFAULT_SVG_OPTIMIZE,
  parseTimestampInput,
  signHmac,
  svgToJsx,
  uuidV7Timestamp,
  verifyHmac,
  verifyHsJwt,
} from './dev-tools';
import { generateUuidV7 } from './security';

describe('HMAC', () => {
  it('RFC 4231 caso 2', async () => {
    const r = await signHmac('SHA-256', 'Jefe', 'what do ya want for nothing?');
    expect(r.hex).toBe('5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');
    expect(await verifyHmac('SHA-256', 'Jefe', 'what do ya want for nothing?', r.base64)).toBe(true);
    expect(await verifyHmac('SHA-256', 'Jefe', 'outra', r.hex)).toBe(false);
  });
  it('RFC 4231 caso 1 com chave hex', async () => {
    const r = await signHmac('SHA-512', '0b'.repeat(20), 'Hi There', 'hex');
    expect(r.hex.startsWith('87aa7cdea5ef619d4ff0b4241a1d6cb02379f4e2ce4ec2787ad0b30545e17cde')).toBe(true);
  });
});

describe('JWT', () => {
  it('cria, decodifica e verifica', async () => {
    const t = await createHsJwt({ sub: '42', iat: 1_700_000_000, exp: 1_800_000_000 }, 'super-secret');
    expect(decodeJwt(t).payload.sub).toBe('42');
    expect((await verifyHsJwt(t, 'super-secret')).signatureValid).toBe(true);
    expect((await verifyHsJwt(t, 'errado')).signatureValid).toBe(false);
    expect((await verifyHsJwt(`Bearer ${t}`, 'super-secret')).signatureValid).toBe(true);
  });
  it('avisa sobre alg none e expiração', () => {
    const none = { header: { alg: 'none' }, payload: { exp: 1 }, signature: '', signingInput: '' };
    const { warnings, claims } = analyzeJwtClaims(none, 2000);
    expect(warnings.some((w) => /none/.test(w.message))).toBe(true);
    expect(warnings.some((w) => /expirado/.test(w.message))).toBe(true);
    expect(claims[0].value).toContain('1970-01-01T00:00:01.000Z');
  });
  it('rejeita token malformado', () => {
    expect(() => decodeJwt('abc')).toThrow(/3 partes/);
  });
});

describe('Timestamps', () => {
  it('detecta unidade pela magnitude', () => {
    expect(parseTimestampInput('1700000000')).toEqual({ ms: 1_700_000_000_000, detected: 's' });
    expect(parseTimestampInput('1700000000000')?.detected).toBe('ms');
    expect(parseTimestampInput('1700000000000000')?.detected).toBe('us');
    expect(parseTimestampInput('1700000000000000000')?.ms).toBe(1_700_000_000_000);
    expect(parseTimestampInput('2023-11-14T22:13:20Z')).toEqual({ ms: 1_700_000_000_000, detected: 'iso' });
    expect(parseTimestampInput('nada')).toBeNull();
  });
  it('formata', () => {
    const f = formatTimestamp(1_700_000_000_000, 'UTC', 1_700_000_060_000);
    expect(f.iso).toBe('2023-11-14T22:13:20.000Z');
    expect(f.seconds).toBe('1700000000');
    expect(f.relative).toBe('há 1 minuto');
    expect(isoWeekNumber(new Date(Date.UTC(2021, 0, 3)))).toBe(53);
  });
});

describe('IDs', () => {
  it('NanoID respeita tamanho e alfabeto', () => {
    const id = generateNanoId(30, 'abc');
    expect(id).toMatch(/^[abc]{30}$/);
    expect(generateNanoId()).toHaveLength(21);
  });
  it('extrai data do UUID v7', () => {
    expect(uuidV7Timestamp(generateUuidV7(1_700_000_000_123))).toBe(1_700_000_000_123);
  });
});

describe('SVG', () => {
  const svg = '<?xml version="1.0"?><!-- c --><svg xmlns:inkscape="x" inkscape:version="1" width="10" height="10" viewBox="0 0 10 10"><metadata>m</metadata><path d="M0.12345 1.98765L3 4" onclick="x()"/></svg>';
  it('analisa', () => {
    const s = analyzeSvg(svg);
    expect(s).toMatchObject({ viewBox: '0 0 10 10', width: '10', paths: 1, hasEventHandlers: true, hasScripts: false });
  });
  it('otimiza', () => {
    const o = optimizeSvg(svg, { ...DEFAULT_SVG_OPTIMIZE, removeDimensions: true });
    expect(o).toBe('<svg viewBox="0 0 10 10"><path d="M0.12 1.99L3 4" onclick="x()"/></svg>');
  });
  it('gera JSX', () => {
    expect(svgToJsx('<svg class="a" stroke-width="2" style="fill-opacity: .5"></svg>')).toContain('<svg {...props} className="a" strokeWidth="2" style={{ fillOpacity: \'.5\' }}></svg>');
  });
});
