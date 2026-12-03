/**
 * Chaves SSH geradas com a Web Crypto do navegador e escritas no formato do OpenSSH:
 * pública "ssh-ed25519 AAAA… comentário" e privada "openssh-key-v1" (sem senha).
 */

export type SshKeyType = 'ed25519' | 'rsa-3072' | 'rsa-4096';

export interface SshKeyPair {
  type: SshKeyType;
  publicKey: string;
  privateKey: string;
  /** SHA256:… como o ssh-keygen -l mostra. */
  fingerprint: string;
  comment: string;
}

const enc = new TextEncoder();

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

const u32 = (n: number) => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);

/** string do protocolo SSH: tamanho (uint32) + bytes. */
export const sshString = (data: Uint8Array | string) => {
  const b = typeof data === 'string' ? enc.encode(data) : data;
  return concat([u32(b.length), b]);
};

/** mpint do SSH: inteiro positivo big-endian, com 0x00 na frente se o bit alto estiver ligado. */
export function sshMpint(bytes: Uint8Array): Uint8Array {
  let i = 0;
  while (i < bytes.length - 1 && bytes[i] === 0) i++;
  let b = bytes.subarray(i);
  if (b.length && b[0] & 0x80) b = concat([new Uint8Array([0]), b]);
  return sshString(b);
}

export function base64Encode(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function base64UrlDecode(text: string): Uint8Array {
  const b64 = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=');
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** Blob da chave pública (o que vai em base64 depois do tipo). */
export function ed25519PublicBlob(pub: Uint8Array): Uint8Array {
  return concat([sshString('ssh-ed25519'), sshString(pub)]);
}

export function rsaPublicBlob(n: Uint8Array, e: Uint8Array): Uint8Array {
  return concat([sshString('ssh-rsa'), sshMpint(e), sshMpint(n)]);
}

function wrap(text: string, width = 70): string {
  return text.match(new RegExp(`.{1,${width}}`, 'g'))?.join('\n') ?? '';
}

/**
 * Monta o arquivo de chave privada "openssh-key-v1" sem criptografia.
 * `privatePart` é a parte específica do algoritmo (tipo + campos), sem o comentário.
 */
export function buildOpensshPrivateKey(publicBlob: Uint8Array, privatePart: Uint8Array, comment: string, checkInt: number): string {
  const check = u32(checkInt);
  let inner = concat([check, check, privatePart, sshString(comment)]);
  // Preenchimento 1, 2, 3… até múltiplo de 8 (tamanho de bloco sem cifra).
  const pad = (8 - (inner.length % 8)) % 8;
  inner = concat([inner, Uint8Array.from({ length: pad }, (_, i) => i + 1)]);
  const body = concat([enc.encode('openssh-key-v1\0'), sshString('none'), sshString('none'), sshString(''), u32(1), sshString(publicBlob), sshString(inner)]);
  return `-----BEGIN OPENSSH PRIVATE KEY-----\n${wrap(base64Encode(body))}\n-----END OPENSSH PRIVATE KEY-----\n`;
}

export async function sshFingerprint(publicBlob: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', publicBlob as Uint8Array<ArrayBuffer>));
  return `SHA256:${base64Encode(digest).replace(/=+$/, '')}`;
}

/** O navegador gera chaves Ed25519? (Chrome 137+, Firefox 129+, Safari 17+). */
export async function supportsEd25519(): Promise<boolean> {
  try {
    await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
    return true;
  } catch {
    return false;
  }
}

function randomCheck(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

export async function generateSshKey(type: SshKeyType, comment: string): Promise<SshKeyPair> {
  const subtle = crypto.subtle;
  if (type === 'ed25519') {
    const kp = (await subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    const jwk = await subtle.exportKey('jwk', kp.privateKey);
    const pub = base64UrlDecode(jwk.x!);
    const seed = base64UrlDecode(jwk.d!);
    const blob = ed25519PublicBlob(pub);
    const priv = concat([sshString('ssh-ed25519'), sshString(pub), sshString(concat([seed, pub]))]);
    return {
      type,
      comment,
      publicKey: `ssh-ed25519 ${base64Encode(blob)}${comment ? ` ${comment}` : ''}\n`,
      privateKey: buildOpensshPrivateKey(blob, priv, comment, randomCheck()),
      fingerprint: await sshFingerprint(blob),
    };
  }
  const bits = type === 'rsa-4096' ? 4096 : 3072;
  const kp = (await subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: bits, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const jwk = await subtle.exportKey('jwk', kp.privateKey);
  const [n, e, d, p, q, qi] = [jwk.n!, jwk.e!, jwk.d!, jwk.p!, jwk.q!, jwk.qi!].map(base64UrlDecode);
  const blob = rsaPublicBlob(n, e);
  // Ordem do OpenSSH para RSA: n, e, d, iqmp, p, q.
  const priv = concat([sshString('ssh-rsa'), sshMpint(n), sshMpint(e), sshMpint(d), sshMpint(qi), sshMpint(p), sshMpint(q)]);
  return {
    type,
    comment,
    publicKey: `ssh-rsa ${base64Encode(blob)}${comment ? ` ${comment}` : ''}\n`,
    privateKey: buildOpensshPrivateKey(blob, priv, comment, randomCheck()),
    fingerprint: await sshFingerprint(blob),
  };
}

/** Nome de arquivo padrão do ssh-keygen. */
export const defaultKeyFile = (type: SshKeyType) => (type === 'ed25519' ? 'id_ed25519' : 'id_rsa');

// ---------------------------------------------------------------------------
// Leitura (usada nos testes e para conferir uma chave colada)

export interface ParsedPrivateKey {
  keyType: string;
  publicBlob: Uint8Array;
  comment: string;
  checkOk: boolean;
  paddingOk: boolean;
}

class Reader {
  o = 0;
  constructor(private b: Uint8Array) {}
  u32(): number {
    const v = ((this.b[this.o] << 24) | (this.b[this.o + 1] << 16) | (this.b[this.o + 2] << 8) | this.b[this.o + 3]) >>> 0;
    this.o += 4;
    return v;
  }
  bytes(): Uint8Array {
    const n = this.u32();
    const v = this.b.subarray(this.o, this.o + n);
    this.o += n;
    return v;
  }
  str(): string {
    return new TextDecoder().decode(this.bytes());
  }
  rest(): Uint8Array {
    return this.b.subarray(this.o);
  }
}

export function parseOpensshPrivateKey(pem: string): ParsedPrivateKey {
  const b64 = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const raw = base64UrlDecode(b64.replace(/\+/g, '-').replace(/\//g, '_'));
  const magic = 'openssh-key-v1\0';
  if (new TextDecoder().decode(raw.subarray(0, magic.length)) !== magic) throw new Error('Não é uma chave openssh-key-v1.');
  const r = new Reader(raw.subarray(magic.length));
  if (r.str() !== 'none' || r.str() !== 'none') throw new Error('Chave protegida por senha.');
  r.bytes();
  if (r.u32() !== 1) throw new Error('Mais de uma chave no arquivo.');
  const publicBlob = r.bytes();
  const inner = new Reader(r.bytes());
  const c1 = inner.u32();
  const c2 = inner.u32();
  const keyType = inner.str();
  if (keyType === 'ssh-ed25519') {
    inner.bytes();
    inner.bytes();
  } else if (keyType === 'ssh-rsa') {
    for (let i = 0; i < 6; i++) inner.bytes();
  } else throw new Error(`Tipo não suportado: ${keyType}`);
  const comment = inner.str();
  const pad = inner.rest();
  return { keyType, publicBlob, comment, checkOk: c1 === c2, paddingOk: pad.every((v, i) => v === i + 1) };
}
