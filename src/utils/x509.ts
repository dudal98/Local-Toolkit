/**
 * Leitor ASN.1 DER e inspetor de certificados X.509 e requisições CSR (PEM)
 * em TypeScript puro, sem dependências externas.
 */

export interface Asn1Node {
  tagClass: number;
  constructed: boolean;
  tag: number;
  headerLen: number;
  start: number;
  end: number;
  bytes: Uint8Array;
  children: Asn1Node[];
}

export interface ParsedCert {
  kind: 'CERTIFICATE' | 'CSR';
  version: number;
  serialHex?: string;
  signatureAlgorithm: string;
  issuer?: Record<string, string>;
  subject: Record<string, string>;
  notBefore?: Date;
  notAfter?: Date;
  publicKeyAlgorithm: string;
  publicKeyBits?: number;
  sans: string[];
  isCa?: boolean;
  sha256Fingerprint?: string;
}

const OID_NAMES: Record<string, string> = {
  '2.5.4.3': 'CN',
  '2.5.4.6': 'C',
  '2.5.4.7': 'L',
  '2.5.4.8': 'ST',
  '2.5.4.10': 'O',
  '2.5.4.11': 'OU',
  '1.2.840.113549.1.9.1': 'emailAddress',
  '1.2.840.113549.1.1.1': 'RSA',
  '1.2.840.113549.1.1.5': 'SHA1withRSA',
  '1.2.840.113549.1.1.11': 'SHA256withRSA',
  '1.2.840.113549.1.1.12': 'SHA384withRSA',
  '1.2.840.113549.1.1.13': 'SHA512withRSA',
  '1.2.840.113549.1.1.10': 'RSA-PSS',
  '1.2.840.10045.2.1': 'EC',
  '1.2.840.10045.3.1.7': 'P-256 (prime256v1)',
  '1.3.132.0.34': 'P-384 (secp384r1)',
  '1.3.132.0.35': 'P-521 (secp521r1)',
  '1.2.840.10045.4.3.2': 'ECDSA com SHA-256',
  '1.2.840.10045.4.3.3': 'ECDSA com SHA-384',
  '1.2.840.10045.4.3.4': 'ECDSA com SHA-512',
  '1.3.101.112': 'Ed25519',
  '1.3.101.113': 'Ed448',
  '2.5.29.17': 'SubjectAltName',
  '2.5.29.19': 'BasicConstraints',
  '1.2.840.113549.1.9.14': 'extensionRequest',
};

/** Decodifica um bloco ASN.1 DER em árvore de nós. */
export function parseAsn1(buf: Uint8Array, offset = 0, limit = buf.length): Asn1Node {
  if (offset >= limit) throw new Error('ASN.1 truncado.');
  const first = buf[offset];
  const tagClass = (first >> 6) & 0x03;
  const constructed = (first & 0x20) !== 0;
  let tag = first & 0x1f;
  let pos = offset + 1;

  if (tag === 0x1f) {
    tag = 0;
    while (pos < limit) {
      const b = buf[pos++];
      tag = (tag << 7) | (b & 0x7f);
      if ((b & 0x80) === 0) break;
    }
  }

  if (pos >= limit) throw new Error('Comprimento ASN.1 ausente.');
  let len = buf[pos++];
  if (len & 0x80) {
    const octets = len & 0x7f;
    if (octets === 0 || pos + octets > limit) throw new Error('Comprimento ASN.1 inválido.');
    len = 0;
    for (let i = 0; i < octets; i++) len = (len << 8) | buf[pos++];
  }

  const end = pos + len;
  if (end > limit) throw new Error('Nó ASN.1 ultrapassa o tamanho do bloco.');

  const children: Asn1Node[] = [];
  if (constructed) {
    let cur = pos;
    while (cur < end) {
      const child = parseAsn1(buf, cur, end);
      children.push(child);
      cur = child.end;
    }
  }

  return {
    tagClass,
    constructed,
    tag,
    headerLen: pos - offset,
    start: offset,
    end,
    bytes: buf.subarray(pos, end),
    children,
  };
}

export function decodeOid(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  const first = bytes[0];
  const out = [Math.floor(first / 40), first % 40];
  let val = 0;
  for (let i = 1; i < bytes.length; i++) {
    val = (val << 7) | (bytes[i] & 0x7f);
    if ((bytes[i] & 0x80) === 0) {
      out.push(val);
      val = 0;
    }
  }
  return out.join('.');
}

function decodeString(node: Asn1Node): string {
  return new TextDecoder('utf-8', { fatal: false }).decode(node.bytes);
}

function decodeIntHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(':');
}

function decodeTime(node: Asn1Node): Date | undefined {
  const s = decodeString(node);
  if (node.tag === 23) {
    // UTCTime: YYMMDDHHMMSSZ
    const m = /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/.exec(s);
    if (!m) return undefined;
    const yy = Number(m[1]);
    const year = yy >= 50 ? 1900 + yy : 2000 + yy;
    return new Date(Date.UTC(year, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6])));
  }
  if (node.tag === 24) {
    // GeneralizedTime: YYYYMMDDHHMMSSZ
    const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/.exec(s);
    if (!m) return undefined;
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6])));
  }
  return undefined;
}

function parseName(node: Asn1Node): Record<string, string> {
  const out: Record<string, string> = {};
  for (const rdn of node.children) {
    for (const atv of rdn.children) {
      if (atv.children.length < 2) continue;
      const oid = decodeOid(atv.children[0].bytes);
      const label = OID_NAMES[oid] ?? oid;
      const val = decodeString(atv.children[1]);
      out[label] = out[label] ? `${out[label]}, ${val}` : val;
    }
  }
  return out;
}

function parseSanExtension(extBytes: Uint8Array): string[] {
  const seq = parseAsn1(extBytes);
  const out: string[] = [];
  for (const gn of seq.children) {
    if (gn.tagClass !== 2) continue;
    if (gn.tag === 2) out.push(`DNS:${decodeString(gn)}`);
    else if (gn.tag === 1) out.push(`Email:${decodeString(gn)}`);
    else if (gn.tag === 6) out.push(`URI:${decodeString(gn)}`);
    else if (gn.tag === 7 && gn.bytes.length === 4) out.push(`IP:${Array.from(gn.bytes).join('.')}`);
    else if (gn.tag === 7 && gn.bytes.length === 16) {
      const hex = Array.from({ length: 8 }, (_, i) => ((gn.bytes[i * 2] << 8) | gn.bytes[i * 2 + 1]).toString(16)).join(':');
      out.push(`IP:${hex}`);
    }
  }
  return out;
}

function parsePublicKeyInfo(spki: Asn1Node): { algo: string; bits?: number } {
  const algSeq = spki.children[0];
  const oid = algSeq?.children[0] ? decodeOid(algSeq.children[0].bytes) : '';
  const algoName = OID_NAMES[oid] ?? oid;
  const bitStr = spki.children[1];

  if (oid === '1.2.840.113549.1.1.1' && bitStr && bitStr.bytes.length > 1) {
    try {
      const rsaPub = parseAsn1(bitStr.bytes.subarray(1));
      const mod = rsaPub.children[0]?.bytes;
      if (mod) {
        const cleanLen = mod[0] === 0 ? mod.length - 1 : mod.length;
        return { algo: algoName, bits: cleanLen * 8 };
      }
    } catch {
      // Ignora erro de sub-parse
    }
  }
  if (oid === '1.2.840.10045.2.1' && algSeq?.children[1]) {
    const curveOid = decodeOid(algSeq.children[1].bytes);
    const curve = OID_NAMES[curveOid] ?? curveOid;
    return { algo: `${algoName} (${curve})` };
  }
  return { algo: algoName };
}

function parseExtensions(extSeq: Asn1Node): { sans: string[]; isCa?: boolean } {
  const sans: string[] = [];
  let isCa: boolean | undefined;
  for (const ext of extSeq.children) {
    if (ext.children.length < 2) continue;
    const oid = decodeOid(ext.children[0].bytes);
    const valNode = ext.children[ext.children.length - 1];
    if (oid === '2.5.29.17') sans.push(...parseSanExtension(valNode.bytes));
    else if (oid === '2.5.29.19') {
      try {
        const bc = parseAsn1(valNode.bytes);
        isCa = bc.children[0]?.tag === 1 && bc.children[0].bytes[0] !== 0;
      } catch {
        // Ignora
      }
    }
  }
  return { sans, isCa };
}

/** Extrai blocos PEM de um texto (certificados ou CSRs). */
export function extractPemBlocks(text: string): Array<{ label: string; der: Uint8Array }> {
  const blocks: Array<{ label: string; der: Uint8Array }> = [];
  const re = /-----BEGIN ([A-Z0-9 ]+)-----([\s\S]*?)-----END \1-----/g;
  for (const m of text.matchAll(re)) {
    const label = m[1].trim();
    const b64 = m[2].replace(/\s+/g, '');
    const bin = atob(b64);
    const der = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) der[i] = bin.charCodeAt(i);
    blocks.push({ label, der });
  }
  return blocks;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes.slice());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0').toUpperCase()).join(':');
}

/** Analisa um bloco DER de certificado X.509 ou CSR PKCS#10. */
export async function parsePemBlock(label: string, der: Uint8Array): Promise<ParsedCert> {
  const root = parseAsn1(der);
  const sha256Fingerprint = await sha256Hex(der);

  if (label.includes('REQUEST')) {
    const cri = root.children[0];
    const sigAlgOid = root.children[1]?.children[0] ? decodeOid(root.children[1].children[0].bytes) : '';
    const version = (cri.children[0]?.bytes[0] ?? 0) + 1;
    const subject = parseName(cri.children[1]);
    const spki = parsePublicKeyInfo(cri.children[2]);
    const sans: string[] = [];
    const attrs = cri.children[3];
    if (attrs) {
      for (const attr of attrs.children) {
        if (attr.children[0] && decodeOid(attr.children[0].bytes) === '1.2.840.113549.1.9.14') {
          const extSet = attr.children[1]?.children[0];
          if (extSet) sans.push(...parseExtensions(extSet).sans);
        }
      }
    }
    return {
      kind: 'CSR',
      version,
      signatureAlgorithm: OID_NAMES[sigAlgOid] ?? sigAlgOid,
      subject,
      publicKeyAlgorithm: spki.algo,
      publicKeyBits: spki.bits,
      sans,
      sha256Fingerprint,
    };
  }

  // X.509 Certificate
  const tbs = root.children[0];
  const sigAlgOid = root.children[1]?.children[0] ? decodeOid(root.children[1].children[0].bytes) : '';
  let idx = 0;
  let version = 1;
  if (tbs.children[0]?.tagClass === 2 && tbs.children[0].tag === 0) {
    version = (tbs.children[0].children[0]?.bytes[0] ?? 0) + 1;
    idx = 1;
  }
  const serialHex = decodeIntHex(tbs.children[idx++].bytes);
  idx++; // signature algorithm inside TBS
  const issuer = parseName(tbs.children[idx++]);
  const validity = tbs.children[idx++];
  const notBefore = validity?.children[0] ? decodeTime(validity.children[0]) : undefined;
  const notAfter = validity?.children[1] ? decodeTime(validity.children[1]) : undefined;
  const subject = parseName(tbs.children[idx++]);
  const spki = parsePublicKeyInfo(tbs.children[idx++]);

  let sans: string[] = [];
  let isCa: boolean | undefined;
  for (let i = idx; i < tbs.children.length; i++) {
    const c = tbs.children[i];
    if (c.tagClass === 2 && c.tag === 3 && c.children[0]) {
      const extInfo = parseExtensions(c.children[0]);
      sans = extInfo.sans;
      isCa = extInfo.isCa;
    }
  }

  return {
    kind: 'CERTIFICATE',
    version,
    serialHex,
    signatureAlgorithm: OID_NAMES[sigAlgOid] ?? sigAlgOid,
    issuer,
    subject,
    notBefore,
    notAfter,
    publicKeyAlgorithm: spki.algo,
    publicKeyBits: spki.bits,
    sans,
    isCa,
    sha256Fingerprint,
  };
}
