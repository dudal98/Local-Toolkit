import { createPublicKey } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { base64Encode, generateSshKey, parseOpensshPrivateKey, sshMpint, sshString } from './ssh-keys';

describe('formato SSH', () => {
  it('string e mpint', () => {
    expect(Array.from(sshString('ab'))).toEqual([0, 0, 0, 2, 97, 98]);
    // Bit alto ligado ganha um 0x00 na frente; zeros à esquerda saem.
    expect(Array.from(sshMpint(new Uint8Array([0x80, 1])))).toEqual([0, 0, 0, 3, 0, 0x80, 1]);
    expect(Array.from(sshMpint(new Uint8Array([0, 0, 0x7f])))).toEqual([0, 0, 0, 1, 0x7f]);
  });
});

describe('geração', () => {
  it('Ed25519: pública, privada e impressão digital coerentes', async () => {
    const k = await generateSshKey('ed25519', 'ana@notebook');
    expect(k.publicKey).toMatch(/^ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI[A-Za-z0-9+/]+=* ana@notebook\n$/);
    expect(k.fingerprint).toMatch(/^SHA256:[A-Za-z0-9+/]{43}$/);
    expect(k.privateKey.startsWith('-----BEGIN OPENSSH PRIVATE KEY-----\n')).toBe(true);
    const p = parseOpensshPrivateKey(k.privateKey);
    expect(p.keyType).toBe('ssh-ed25519');
    expect(p.comment).toBe('ana@notebook');
    expect(p.checkOk && p.paddingOk).toBe(true);
    // A pública dentro da privada é a mesma do arquivo .pub.
    expect(base64Encode(p.publicBlob)).toBe(k.publicKey.split(' ')[1]);
    // O Node lê a pública no formato JWK equivalente (confere o tamanho de 32 bytes).
    const raw = p.publicBlob.subarray(p.publicBlob.length - 32);
    const key = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: Buffer.from(raw).toString('base64url') }, format: 'jwk' });
    expect(key.asymmetricKeyType).toBe('ed25519');
  });

  it('RSA 3072', async () => {
    const k = await generateSshKey('rsa-3072', '');
    expect(k.publicKey).toMatch(/^ssh-rsa AAAAB3NzaC1yc2EAAAADAQAB[A-Za-z0-9+/]+=*\n$/);
    const p = parseOpensshPrivateKey(k.privateKey);
    expect(p.keyType).toBe('ssh-rsa');
    expect(p.checkOk && p.paddingOk).toBe(true);
  }, 30000);
});
