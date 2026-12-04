import { locale } from '../i18n';
// Calculadoras de sub-rede IPv4/IPv6 em TypeScript puro (IPv6 com BigInt).

// ---------------------------------------------------------------------------
// IPv4

export function parseIPv4(text: string): number {
  const parts = text.trim().split('.');
  if (parts.length !== 4) throw new Error(`Endereço IPv4 inválido: "${text}".`);
  let n = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p) || Number(p) > 255) throw new Error(`Endereço IPv4 inválido: "${text}".`);
    n = n * 256 + Number(p);
  }
  return n;
}

export function ipv4ToString(n: number): string {
  return [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
}

export function prefixToMask(prefix: number): number {
  return prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
}

/** Converte máscara (255.255.255.0) em prefixo; recusa máscaras não contíguas. */
export function maskToPrefix(mask: string): number {
  const n = parseIPv4(mask);
  const inverted = ~n >>> 0;
  if ((inverted & (inverted + 1)) !== 0) throw new Error(`Máscara não contígua: ${mask}.`);
  let bits = 0;
  for (let v = n; v; v = (v << 1) >>> 0) bits++;
  return bits;
}

/** Lê "10.0.0.1/24", "10.0.0.1 255.255.255.0" ou só o IP (assume /32). */
export function parseCidr4(text: string): { ip: number; prefix: number } {
  const t = text.trim();
  const slash = /^([\d.]+)\s*\/\s*(\d{1,2})$/.exec(t);
  if (slash) {
    const prefix = Number(slash[2]);
    if (prefix > 32) throw new Error('O prefixo IPv4 vai de 0 a 32.');
    return { ip: parseIPv4(slash[1]), prefix };
  }
  const withMask = /^([\d.]+)\s+([\d.]+)$/.exec(t);
  if (withMask) return { ip: parseIPv4(withMask[1]), prefix: maskToPrefix(withMask[2]) };
  return { ip: parseIPv4(t), prefix: 32 };
}

const inRange = (ip: number, base: string, prefix: number) => ((ip & prefixToMask(prefix)) >>> 0) === parseIPv4(base);

export function ipv4Kind(ip: number): string {
  if (inRange(ip, '0.0.0.0', 8)) return '"Esta rede" (0.0.0.0/8)';
  if (inRange(ip, '10.0.0.0', 8) || inRange(ip, '172.16.0.0', 12) || inRange(ip, '192.168.0.0', 16)) return 'Privado (RFC 1918)';
  if (inRange(ip, '100.64.0.0', 10)) return 'CGNAT compartilhado (RFC 6598)';
  if (inRange(ip, '127.0.0.0', 8)) return 'Loopback';
  if (inRange(ip, '169.254.0.0', 16)) return 'Link-local (APIPA)';
  if (inRange(ip, '192.0.2.0', 24) || inRange(ip, '198.51.100.0', 24) || inRange(ip, '203.0.113.0', 24)) return 'Documentação (exemplos)';
  if (inRange(ip, '198.18.0.0', 15)) return 'Testes de desempenho (RFC 2544)';
  if (inRange(ip, '224.0.0.0', 4)) return 'Multicast';
  if (ip === 0xffffffff) return 'Broadcast limitado';
  if (inRange(ip, '240.0.0.0', 4)) return 'Reservado';
  return 'Público';
}

function ipv4Class(ip: number): string {
  const first = ip >>> 24;
  if (first < 128) return 'A';
  if (first < 192) return 'B';
  if (first < 224) return 'C';
  if (first < 240) return 'D (multicast)';
  return 'E (reservada)';
}

const toBinary = (n: number) =>
  [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].map((o) => o.toString(2).padStart(8, '0')).join('.');

export interface Subnet4 {
  address: string;
  prefix: number;
  network: string;
  broadcast: string;
  mask: string;
  wildcard: string;
  firstHost: string;
  lastHost: string;
  totalAddresses: number;
  usableHosts: number;
  ipClass: string;
  kind: string;
  binaryAddress: string;
  binaryMask: string;
  reverseZone: string;
}

export function subnet4(ip: number, prefix: number): Subnet4 {
  const mask = prefixToMask(prefix);
  const network = (ip & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  const total = 2 ** (32 - prefix);
  let first = network;
  let last = broadcast;
  let usable = total;
  if (prefix <= 30) {
    first = network + 1;
    last = broadcast - 1;
    usable = total - 2;
  }
  // /31 (RFC 3021) e /32 usam todos os endereços.
  const octets = Math.ceil(prefix / 8) || 1;
  const rev = ipv4ToString(network).split('.').slice(0, octets).reverse().join('.');
  return {
    address: ipv4ToString(ip),
    prefix,
    network: ipv4ToString(network),
    broadcast: ipv4ToString(broadcast),
    mask: ipv4ToString(mask),
    wildcard: ipv4ToString(~mask >>> 0),
    firstHost: ipv4ToString(first),
    lastHost: ipv4ToString(last),
    totalAddresses: total,
    usableHosts: usable,
    ipClass: ipv4Class(ip),
    kind: ipv4Kind(ip),
    binaryAddress: toBinary(ip),
    binaryMask: toBinary(mask),
    reverseZone: `${rev}.in-addr.arpa`,
  };
}

/** Divide uma rede em sub-redes de prefixo maior. Limita a quantidade listada. */
export function splitSubnet4(ip: number, prefix: number, newPrefix: number, limit = 256): { count: number; subnets: string[] } {
  if (newPrefix < prefix || newPrefix > 32) throw new Error(`O novo prefixo deve ficar entre /${prefix} e /32.`);
  const network = (ip & prefixToMask(prefix)) >>> 0;
  const count = 2 ** (newPrefix - prefix);
  const size = 2 ** (32 - newPrefix);
  const subnets: string[] = [];
  for (let i = 0; i < Math.min(count, limit); i++) subnets.push(`${ipv4ToString(network + i * size)}/${newPrefix}`);
  return { count, subnets };
}

/** Menor lista de blocos CIDR que cobre exatamente o intervalo. */
export function rangeToCidrs(startText: string, endText: string): string[] {
  let start = parseIPv4(startText);
  const end = parseIPv4(endText);
  if (start > end) throw new Error('O endereço inicial é maior que o final.');
  const out: string[] = [];
  while (start <= end) {
    let size = 32;
    while (size > 0) {
      const mask = prefixToMask(size - 1);
      const block = 2 ** (32 - (size - 1));
      if (((start & mask) >>> 0) !== start || start + block - 1 > end) break;
      size--;
    }
    out.push(`${ipv4ToString(start)}/${size}`);
    start += 2 ** (32 - size);
  }
  return out;
}

export function ipv4InCidr(ipText: string, cidr: string): boolean {
  const { ip, prefix } = parseCidr4(cidr);
  const mask = prefixToMask(prefix);
  return ((parseIPv4(ipText) & mask) >>> 0) === ((ip & mask) >>> 0);
}

// ---------------------------------------------------------------------------
// IPv6

const MAX128 = (1n << 128n) - 1n;

export function parseIPv6(text: string): bigint {
  let t = text.trim().replace(/^\[|\]$/g, '');
  const zone = t.indexOf('%');
  if (zone >= 0) t = t.slice(0, zone);
  if (!t) throw new Error('Informe um endereço IPv6.');
  // Final em IPv4 (ex.: ::ffff:192.0.2.1)
  const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(t);
  if (v4) {
    const n = parseIPv4(v4[1]);
    t = `${t.slice(0, v4.index)}${(n >>> 16).toString(16)}:${(n & 0xffff).toString(16)}`;
  }
  const halves = t.split('::');
  if (halves.length > 2) throw new Error('Só pode haver um "::" no endereço.');
  const parse = (s: string) => (s ? s.split(':') : []);
  const head = parse(halves[0]);
  const tail = halves.length === 2 ? parse(halves[1]) : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? head.length !== 8 : missing < 1) throw new Error(`Endereço IPv6 inválido: "${text}".`);
  const groups = halves.length === 2 ? [...head, ...Array(missing).fill('0'), ...tail] : head;
  let n = 0n;
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/i.test(g)) throw new Error(`Grupo inválido "${g}" em "${text}".`);
    n = (n << 16n) | BigInt(parseInt(g, 16));
  }
  return n;
}

function groups6(n: bigint): number[] {
  const out: number[] = [];
  for (let i = 7; i >= 0; i--) out.push(Number((n >> BigInt(i * 16)) & 0xffffn));
  return out;
}

export function expandIPv6(n: bigint): string {
  return groups6(n)
    .map((g) => g.toString(16).padStart(4, '0'))
    .join(':');
}

/** Forma curta conforme a RFC 5952. */
export function compressIPv6(n: bigint): string {
  const g = groups6(n);
  let bestStart = -1;
  let bestLen = 0;
  for (let i = 0; i < 8; ) {
    if (g[i] !== 0) {
      i++;
      continue;
    }
    let j = i;
    while (j < 8 && g[j] === 0) j++;
    if (j - i > bestLen) {
      bestStart = i;
      bestLen = j - i;
    }
    i = j;
  }
  const hex = g.map((x) => x.toString(16));
  if (bestLen < 2) return hex.join(':');
  return `${hex.slice(0, bestStart).join(':')}::${hex.slice(bestStart + bestLen).join(':')}`;
}

const prefixMask6 = (prefix: number) => (prefix === 0 ? 0n : (MAX128 >> BigInt(128 - prefix)) << BigInt(128 - prefix));

export function ipv6Kind(n: bigint): string {
  const within = (base: string, prefix: number) => (n & prefixMask6(prefix)) === parseIPv6(base);
  if (n === 0n) return 'Não especificado (::)';
  if (n === 1n) return 'Loopback (::1)';
  if (within('::ffff:0:0', 96)) return 'IPv4 mapeado';
  if (within('64:ff9b::', 96)) return 'Tradução NAT64';
  if (within('2001:db8::', 32)) return 'Documentação (exemplos)';
  if (within('2001::', 32)) return 'Teredo';
  if (within('2002::', 16)) return '6to4';
  if (within('fe80::', 10)) return 'Link-local';
  if (within('fc00::', 7)) return 'Local único (ULA, privado)';
  if (within('ff00::', 8)) return 'Multicast';
  if (within('2000::', 3)) return 'Unicast global (público)';
  return 'Reservado';
}

export interface Subnet6 {
  compressed: string;
  expanded: string;
  prefix: number;
  network: string;
  lastAddress: string;
  rangeStartExpanded: string;
  rangeEndExpanded: string;
  /** Total de endereços em texto (pode passar de 2^64). */
  totalAddresses: string;
  totalPower: string;
  kind: string;
  reverseZone: string;
}

export function parseCidr6(text: string): { ip: bigint; prefix: number } {
  const [addr, p] = text.trim().split('/');
  const prefix = p === undefined ? 128 : Number(p);
  if (!/^\d{1,3}$/.test(String(prefix)) || prefix > 128) throw new Error('O prefixo IPv6 vai de 0 a 128.');
  return { ip: parseIPv6(addr), prefix };
}

export function subnet6(ip: bigint, prefix: number): Subnet6 {
  const mask = prefixMask6(prefix);
  const network = ip & mask;
  const last = network | (MAX128 ^ mask);
  const nibbles = Math.ceil(prefix / 4);
  const rev = expandIPv6(network).replace(/:/g, '').slice(0, nibbles).split('').reverse().join('.');
  return {
    compressed: compressIPv6(ip),
    expanded: expandIPv6(ip),
    prefix,
    network: `${compressIPv6(network)}/${prefix}`,
    lastAddress: compressIPv6(last),
    rangeStartExpanded: expandIPv6(network),
    rangeEndExpanded: expandIPv6(last),
    totalAddresses: (1n << BigInt(128 - prefix)).toLocaleString(locale()),
    totalPower: `2^${128 - prefix}`,
    kind: ipv6Kind(ip),
    reverseZone: `${rev ? `${rev}.` : ''}ip6.arpa`,
  };
}

/** Detecta a versão e devolve a análise correspondente. */
export function detectIpVersion(text: string): 4 | 6 {
  return text.includes(':') ? 6 : 4;
}
