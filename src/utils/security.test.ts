import { describe, expect, it } from 'vitest';
import {
  OFFLINE_WORDLIST,
  applyPiiRedactions,
  base32Decode,
  base32Encode,
  buildOtpAuthUri,
  calculatePoolEntropyBits,
  calculateShannonEntropyBits,
  decryptBytes,
  decryptText,
  detectPii,
  encryptBytes,
  encryptText,
  estimateCrackTime,
  generateKeyPair,
  generatePassphrase,
  generatePassword,
  generateSecretToken,
  generateTotp,
  generateUuidV4,
  generateUuidV7,
  inspectEncryptedHeader,
  isValidCnpj,
  isValidCpf,
  isValidLuhn,
  randomInt,
  verifyTotp,
} from './security';

describe('security utils - password & passphrase', () => {
  it('randomInt returns values within [0, maxExclusive) without bias', () => {
    for (let i = 0; i < 100; i++) {
      const val = randomInt(7);
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThan(7);
    }
    expect(randomInt(1)).toBe(0);
    expect(() => randomInt(0)).toThrow();
  });

  it('generates passwords respecting classes, length, and exclusions', () => {
    const res = generatePassword({
      length: 24,
      uppercase: true,
      lowercase: true,
      numbers: true,
      symbols: true,
      excludeAmbiguous: true,
      excludedChars: '@#',
    });
    expect(res.password).toHaveLength(24);
    expect(res.password).not.toMatch(/[0Ool1I|@#]/);
    expect(res.entropyBits).toBeGreaterThan(100);
    expect(res.shannonEntropyBits).toBeGreaterThan(50);
    expect(res.crackTime.strength).toBe('muito-forte');
  });

  it('throws on empty charset or full exclusion', () => {
    expect(() =>
      generatePassword({
        length: 12,
        uppercase: false,
        lowercase: false,
        numbers: false,
        symbols: false,
      }),
    ).toThrow();
    expect(() =>
      generatePassword({
        length: 8,
        uppercase: false,
        lowercase: false,
        numbers: true,
        symbols: false,
        excludedChars: '0123456789',
      }),
    ).toThrow();
  });

  it('generates passphrases using >= 256 unique offline words', () => {
    expect(new Set(OFFLINE_WORDLIST).size).toBeGreaterThanOrEqual(256);
    const res = generatePassphrase({
      wordCount: 5,
      separator: '-',
      capitalize: true,
      includeNumber: true,
    });
    expect(res.words).toHaveLength(5);
    expect(res.passphrase.split('-')).toHaveLength(5);
    expect(res.passphrase).toMatch(/\d/);
    expect(res.entropyBits).toBeGreaterThan(40);
  });

  it('computes Shannon, pool entropy, and crack time edge cases safely', () => {
    expect(calculateShannonEntropyBits('')).toBe(0);
    expect(calculateShannonEntropyBits('aaaa')).toBe(0);
    expect(calculatePoolEntropyBits(0, 26)).toBe(0);
    expect(calculatePoolEntropyBits(10, 1)).toBe(0);
    expect(estimateCrackTime(0).label).toBe('Instantâneo');
    expect(estimateCrackTime(256).label).toContain('10^');
  });
});

describe('security utils - PII redactor', () => {
  it('validates Luhn, CPF, and CNPJ check digits', () => {
    expect(isValidLuhn('4532015112830366')).toBe(true);
    expect(isValidLuhn('4532015112830367')).toBe(false);
    expect(isValidLuhn('0000000000000000')).toBe(false);

    expect(isValidCpf('52998224725')).toBe(true);
    expect(isValidCpf('529.982.247-25')).toBe(true);
    expect(isValidCpf('111.111.111-11')).toBe(false);
    expect(isValidCpf('529.982.247-26')).toBe(false);

    expect(isValidCnpj('11.222.333/0001-81')).toBe(true);
    expect(isValidCnpj('11.222.333/0001-82')).toBe(false);
    expect(isValidCnpj('00.000.000/0000-00')).toBe(false);
  });

  it('detects mixed PII and applies deterministic tokens/masks/partial redactions', () => {
    const sample =
      'Contato: maria@exemplo.com.br, CPF 529.982.247-25, CNPJ 11.222.333/0001-81, IP 192.168.1.10, Tel (11) 98765-4321, Cartão 4532 0151 1283 0366, Repetido maria@exemplo.com.br';
    const detected = detectPii(sample, {
      categories: {
        email: true,
        phone: true,
        'credit-card': true,
        ipv4: true,
        ipv6: true,
        cpf: true,
        cnpj: true,
      },
      customTerms: ['SEGREDO-INTERNO'],
    });

    expect(detected.customRegexError).toBeNull();
    expect(detected.matches.map((m) => m.category)).toEqual([
      'email',
      'cpf',
      'cnpj',
      'ipv4',
      'phone',
      'credit-card',
      'email',
    ]);

    const active = new Set(detected.matches.map((m) => m.id));
    const tokenized = applyPiiRedactions(sample, detected.matches, active, 'token');
    expect(tokenized).toContain('[EMAIL_1]');
    expect(tokenized).not.toContain('[EMAIL_2]');
    expect(tokenized).toContain('[CPF_1]');
    expect(tokenized).toContain('[CARTAO_1]');

    const partial = applyPiiRedactions(sample, detected.matches, active, 'partial');
    expect(partial).toContain('m***@exemplo.com.br');
    expect(partial).toContain('****-****-****-0366');
  });

  it('guards invalid custom regex and zero-length regex loops', () => {
    const bad = detectPii('abc', {
      categories: {
        email: false,
        phone: false,
        'credit-card': false,
        ipv4: false,
        ipv6: false,
        cpf: false,
        cnpj: false,
      },
      customRegex: '[unclosed',
    });
    expect(bad.customRegexError).toBeTruthy();

    const zeroLen = detectPii('abc', {
      categories: {
        email: false,
        phone: false,
        'credit-card': false,
        ipv4: false,
        ipv6: false,
        cpf: false,
        cnpj: false,
      },
      customRegex: '^|$',
    });
    expect(zeroLen.customRegexError).toBeNull();
    expect(zeroLen.matches).toHaveLength(0);
  });
});

describe('security utils - PBKDF2 + AES-256-GCM encryption', () => {
  it('encrypts and decrypts bytes and UTF-8 text round-trip', async () => {
    const plain = new TextEncoder().encode('Dados confidenciais 🚀');
    const encrypted = await encryptBytes(plain, 'SenhaForte!2026', 10_000);
    const info = inspectEncryptedHeader(encrypted);
    expect(info).toEqual({ valid: true, version: 1, algorithm: 1, iterations: 10_000 });

    const decrypted = await decryptBytes(encrypted, 'SenhaForte!2026');
    expect(new TextDecoder().decode(decrypted)).toBe('Dados confidenciais 🚀');

    const cipherB64 = await encryptText('Olá Mundo!', 'abc123', 10_000);
    expect(await decryptText(cipherB64, 'abc123')).toBe('Olá Mundo!');
  });

  it('rejects wrong password or tampered header/ciphertext', async () => {
    const encrypted = await encryptBytes(new Uint8Array([1, 2, 3, 4]), 'correta', 10_000);
    await expect(decryptBytes(encrypted, 'errada')).rejects.toThrow(/Senha incorreta/i);

    const tampered = encrypted.slice();
    tampered[tampered.length - 1] ^= 0xff;
    await expect(decryptBytes(tampered, 'correta')).rejects.toThrow(/adulterado/i);

    const badMagic = encrypted.slice();
    badMagic[0] = 0x00;
    expect(inspectEncryptedHeader(badMagic).valid).toBe(false);
  });
});

describe('security utils - secrets, key pairs & TOTP', () => {
  it('generates tokens, UUID v4/v7, and encodes/decodes Base32', () => {
    const token = generateSecretToken({ encoding: 'base64url', byteLength: 32, prefix: 'sk_live_' });
    expect(token.startsWith('sk_live_')).toBe(true);
    expect(token.length).toBeGreaterThan(40);

    const v4 = generateUuidV4();
    expect(v4).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);

    const v7 = generateUuidV7(1700000000000);
    expect(v7).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);

    const encoded = base32Encode(new TextEncoder().encode('12345678901234567890'));
    expect(encoded).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(new TextDecoder().decode(base32Decode(encoded))).toBe('12345678901234567890');
  });

  it('generates PEM and JWK key pairs for ECDSA and Ed25519', async () => {
    const ec = await generateKeyPair('ECDSA-P256');
    expect(ec.publicKeyPem).toContain('-----BEGIN PUBLIC KEY-----');
    expect(ec.privateKeyPem).toContain('-----BEGIN PRIVATE KEY-----');
    expect(JSON.parse(ec.publicKeyJwk).kty).toBe('EC');

    const ed = await generateKeyPair('Ed25519');
    expect(JSON.parse(ed.publicKeyJwk).kty).toBe('OKP');
  });

  it('matches RFC 6238 SHA-1 test vector and builds otpauth URI', async () => {
    // RFC 6238 test secret "12345678901234567890" -> GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ
    // At t = 59s (59_000 ms), 8-digit SHA-1 TOTP = 94287082
    const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    const totp = await generateTotp(secret, {
      timestampMs: 59_000,
      period: 30,
      digits: 8,
      algorithm: 'SHA-1',
    });
    expect(totp.code).toBe('94287082');

    const verified = await verifyTotp(secret, '94287082', {
      timestampMs: 59_000,
      period: 30,
      digits: 8,
      algorithm: 'SHA-1',
    });
    expect(verified).toEqual({ valid: true, delta: 0 });

    const uri = buildOtpAuthUri({
      secretBase32: secret,
      accountName: 'ana@empresa.local',
      issuer: 'LocalToolkit',
    });
    expect(uri.startsWith('otpauth://totp/')).toBe(true);
  });
});
