/**
 * Lógica das ferramentas de Dev da Fase 2 (M4): HMAC, JWT, timestamps, NanoID e SVG.
 * Tudo roda localmente com WebCrypto; nenhum segredo sai do navegador.
 */
import { getRandomBytes } from './security';
import { getLang, locale } from '../i18n';

const enc = new TextEncoder();

// ============================================================================
// Codificações
// ============================================================================

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.replace(/\s+/g, '').replace(/^0x/i, '');
  if (clean.length % 2 || /[^0-9a-f]/i.test(clean)) throw new Error('Hexadecimal inválido.');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const norm = b64.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = norm + '='.repeat((4 - (norm.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlDecodeText(segment: string): string {
  return new TextDecoder().decode(base64ToBytes(segment));
}

// ============================================================================
// HMAC
// ============================================================================

export type HmacAlgorithm = 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512';
export type KeyEncoding = 'utf8' | 'hex' | 'base64';

export interface HmacResult {
  hex: string;
  base64: string;
  base64url: string;
}

export function decodeKey(key: string, encoding: KeyEncoding): Uint8Array<ArrayBuffer> {
  if (encoding === 'hex') return hexToBytes(key);
  if (encoding === 'base64') return base64ToBytes(key);
  return enc.encode(key);
}

export async function signHmacBytes(algorithm: HmacAlgorithm, key: Uint8Array<ArrayBuffer>, message: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  // Chave vazia não é aceita pelo importKey; HMAC com chave vazia equivale a chave de zeros.
  const keyBytes = key.length ? key : new Uint8Array(1);
  const cryptoKey = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: algorithm }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, message));
}

export async function signHmac(algorithm: HmacAlgorithm, key: string, message: string, keyEncoding: KeyEncoding = 'utf8'): Promise<HmacResult> {
  const sig = await signHmacBytes(algorithm, decodeKey(key, keyEncoding), enc.encode(message));
  return { hex: bytesToHex(sig), base64: bytesToBase64(sig), base64url: bytesToBase64Url(sig) };
}

/** Comparação em tempo constante para evitar vazamento por tempo ao conferir assinaturas. */
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function verifyHmac(algorithm: HmacAlgorithm, key: string, message: string, expected: string, keyEncoding: KeyEncoding = 'utf8'): Promise<boolean> {
  const sig = await signHmacBytes(algorithm, decodeKey(key, keyEncoding), enc.encode(message));
  const e = expected.trim();
  let expectedBytes: Uint8Array;
  try {
    expectedBytes = /^[0-9a-f]+$/i.test(e) && e.length === sig.length * 2 ? hexToBytes(e) : base64ToBytes(e);
  } catch {
    return false;
  }
  return timingSafeEqual(sig, expectedBytes);
}

// ============================================================================
// JWT
// ============================================================================

export interface DecodedJwt {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signature: string;
  signingInput: string;
}

export function decodeJwt(token: string): DecodedJwt {
  const parts = token.trim().replace(/^Bearer\s+/i, '').split('.');
  if (parts.length !== 3) throw new Error('Um JWT deve ter 3 partes separadas por ponto (header.payload.assinatura).');
  const parse = (seg: string, label: string) => {
    try {
      const v = JSON.parse(base64UrlDecodeText(seg));
      if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error();
      return v as Record<string, unknown>;
    } catch {
      throw new Error(`O ${label} não é um JSON Base64URL válido.`);
    }
  };
  return { header: parse(parts[0], 'header'), payload: parse(parts[1], 'payload'), signature: parts[2], signingInput: `${parts[0]}.${parts[1]}` };
}

const JWT_HS: Record<string, HmacAlgorithm> = { HS256: 'SHA-256', HS384: 'SHA-384', HS512: 'SHA-512' };

export async function createHsJwt(payload: Record<string, unknown>, secret: string, alg: 'HS256' | 'HS384' | 'HS512' = 'HS256', keyEncoding: KeyEncoding = 'utf8'): Promise<string> {
  const header = bytesToBase64Url(enc.encode(JSON.stringify({ alg, typ: 'JWT' })));
  const body = bytesToBase64Url(enc.encode(JSON.stringify(payload)));
  const sig = await signHmacBytes(JWT_HS[alg], decodeKey(secret, keyEncoding), enc.encode(`${header}.${body}`));
  return `${header}.${body}.${bytesToBase64Url(sig)}`;
}

export const createHs256Jwt = (payload: Record<string, unknown>, secret: string) => createHsJwt(payload, secret, 'HS256');

export interface VerifiedJwt extends DecodedJwt {
  /** null quando o algoritmo não é HMAC (RS/ES/none) e não pode ser verificado com segredo. */
  signatureValid: boolean | null;
}

export async function verifyHsJwt(token: string, secret: string, keyEncoding: KeyEncoding = 'utf8'): Promise<VerifiedJwt> {
  const decoded = decodeJwt(token);
  const hash = JWT_HS[String(decoded.header.alg)];
  if (!hash) return { ...decoded, signatureValid: null };
  let given: Uint8Array;
  try {
    given = base64ToBytes(decoded.signature);
  } catch {
    return { ...decoded, signatureValid: false };
  }
  const sig = await signHmacBytes(hash, decodeKey(secret, keyEncoding), enc.encode(decoded.signingInput));
  return { ...decoded, signatureValid: timingSafeEqual(sig, given) };
}

export const decodeAndVerifyHs256Jwt = (token: string, secret: string) => verifyHsJwt(token, secret);

export interface JwtClaimInfo {
  key: string;
  label: string;
  value: string;
}

export interface JwtWarning {
  level: 'error' | 'warn' | 'info';
  message: string;
}

const CLAIM_LABELS: Record<string, string> = {
  iss: 'Emissor',
  sub: 'Assunto',
  aud: 'Audiência',
  exp: 'Expira em',
  nbf: 'Válido a partir de',
  iat: 'Emitido em',
  jti: 'ID do token',
  scope: 'Escopos',
  name: 'Nome',
  email: 'E-mail',
  roles: 'Papéis',
};

const TIME_CLAIMS = new Set(['exp', 'nbf', 'iat', 'auth_time']);

export function analyzeJwtClaims(decoded: DecodedJwt, nowMs = Date.now()): { claims: JwtClaimInfo[]; warnings: JwtWarning[] } {
  const claims: JwtClaimInfo[] = [];
  const warnings: JwtWarning[] = [];
  for (const [key, raw] of Object.entries(decoded.payload)) {
    let value = typeof raw === 'string' ? raw : JSON.stringify(raw);
    if (TIME_CLAIMS.has(key) && typeof raw === 'number') value = `${new Date(raw * 1000).toISOString()} (${formatRelative(raw * 1000 - nowMs)})`;
    claims.push({ key, label: CLAIM_LABELS[key] ?? key, value });
  }
  const alg = String(decoded.header.alg ?? '');
  if (!alg || alg.toLowerCase() === 'none') warnings.push({ level: 'error', message: 'alg "none": o token não tem assinatura e não deve ser aceito.' });
  const { exp, nbf, iat } = decoded.payload as { exp?: unknown; nbf?: unknown; iat?: unknown };
  if (typeof exp === 'number') {
    if (exp * 1000 < nowMs) warnings.push({ level: 'error', message: `Token expirado ${formatRelative(exp * 1000 - nowMs)}.` });
  } else warnings.push({ level: 'warn', message: 'Sem claim "exp": o token não expira.' });
  if (typeof nbf === 'number' && nbf * 1000 > nowMs) warnings.push({ level: 'warn', message: `Ainda não é válido (nbf ${formatRelative(nbf * 1000 - nowMs)}).` });
  if (typeof iat === 'number' && iat * 1000 > nowMs + 60_000) warnings.push({ level: 'warn', message: 'iat está no futuro: verifique o relógio do emissor.' });
  if (typeof exp === 'number' && typeof iat === 'number' && exp - iat > 60 * 60 * 24 * 30) warnings.push({ level: 'info', message: 'Validade longa (mais de 30 dias).' });
  return { claims, warnings };
}

const EN_UNITS: Record<string, string> = { ano: 'year', mês: 'month', dia: 'day', hora: 'hour', minuto: 'minute', segundo: 'second' };

export function formatRelative(deltaMs: number): string {
  const abs = Math.abs(deltaMs);
  const units: Array<[number, string, string]> = [
    [365 * 864e5, 'ano', 'anos'],
    [30 * 864e5, 'mês', 'meses'],
    [864e5, 'dia', 'dias'],
    [36e5, 'hora', 'horas'],
    [6e4, 'minuto', 'minutos'],
    [1e3, 'segundo', 'segundos'],
  ];
  for (const [ms, one, many] of units) {
    if (abs >= ms) {
      const n = Math.floor(abs / ms);
      if (getLang() === 'en') {
        const word = EN_UNITS[one] + (n === 1 ? '' : 's');
        return deltaMs >= 0 ? `in ${n} ${word}` : `${n} ${word} ago`;
      }
      const label = `${n} ${n === 1 ? one : many}`;
      return deltaMs >= 0 ? `em ${label}` : `há ${label}`;
    }
  }
  return getLang() === 'en' ? 'now' : 'agora';
}

// ============================================================================
// Timestamps
// ============================================================================

export type TimestampUnit = 's' | 'ms' | 'us' | 'ns';

export interface ParsedTimestamp {
  ms: number;
  detected: TimestampUnit | 'iso' | 'date';
}

/** Interpreta epoch (s/ms/µs/ns, detectados pela magnitude) ou datas ISO/BR. */
export function parseTimestampInput(raw: string, forceUnit?: TimestampUnit): ParsedTimestamp | null {
  const v = raw.trim();
  if (!v) return null;
  if (/^-?\d+(\.\d+)?$/.test(v)) {
    const n = Number(v);
    const digits = v.replace(/^-/, '').split('.')[0].length;
    const unit: TimestampUnit = forceUnit ?? (digits <= 11 ? 's' : digits <= 14 ? 'ms' : digits <= 17 ? 'us' : 'ns');
    const factor = { s: 1000, ms: 1, us: 1e-3, ns: 1e-6 }[unit];
    const ms = n * factor;
    return Number.isFinite(ms) && Math.abs(ms) <= 8.64e15 ? { ms, detected: unit } : null;
  }
  const br = /^(\d{2})\/(\d{2})\/(\d{4})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(v);
  if (br) {
    const [, d, m, y, hh = '0', mm = '0', ss = '0'] = br;
    const date = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss));
    return Number.isNaN(date.getTime()) ? null : { ms: date.getTime(), detected: 'date' };
  }
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : { ms: t, detected: /^\d{4}-\d{2}-\d{2}/.test(v) ? 'iso' : 'date' };
}

export interface TimestampFormats {
  seconds: string;
  milliseconds: string;
  iso: string;
  utc: string;
  local: string;
  relative: string;
  rfc2822: string;
  dayOfYear: number;
  isoWeek: number;
}

export function isoWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  return Math.ceil(((d.getTime() - yearStart) / 864e5 + 1) / 7);
}

export function formatTimestamp(ms: number, timeZone?: string, nowMs = Date.now()): TimestampFormats {
  const date = new Date(ms);
  const tz = timeZone || undefined;
  const local = new Intl.DateTimeFormat(locale(), { dateStyle: 'full', timeStyle: 'long', timeZone: tz }).format(date);
  const start = Date.UTC(date.getUTCFullYear(), 0, 1);
  return {
    seconds: String(Math.floor(ms / 1000)),
    milliseconds: String(Math.round(ms)),
    iso: date.toISOString(),
    utc: date.toUTCString(),
    local,
    relative: formatRelative(ms - nowMs),
    rfc2822: date.toUTCString().replace('GMT', '+0000'),
    dayOfYear: Math.floor((ms - start) / 864e5) + 1,
    isoWeek: isoWeekNumber(date),
  };
}

export const COMMON_TIME_ZONES = ['UTC', 'America/Sao_Paulo', 'America/Manaus', 'America/Noronha', 'America/New_York', 'Europe/Lisbon', 'Europe/London', 'Asia/Tokyo'];

// ============================================================================
// NanoID
// ============================================================================

export const NANOID_ALPHABET = 'useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict';

/** NanoID com rejeição de viés (máscara + descarte), igual ao algoritmo de referência. */
export function generateNanoId(size = 21, alphabet = NANOID_ALPHABET): string {
  const chars = [...new Set([...alphabet])];
  if (chars.length < 2 || chars.length > 256) throw new Error('O alfabeto deve ter entre 2 e 256 caracteres distintos.');
  const mask = (2 << Math.floor(Math.log2(chars.length - 1))) - 1;
  const step = Math.ceil((1.6 * mask * size) / chars.length);
  let id = '';
  while (id.length < size) {
    const bytes = getRandomBytes(step);
    for (let i = 0; i < step && id.length < size; i++) {
      const idx = bytes[i] & mask;
      if (idx < chars.length) id += chars[idx];
    }
  }
  return id;
}

/** Lê a data embutida em um UUID v7 (48 bits iniciais = ms desde a época Unix). */
export function uuidV7Timestamp(uuid: string): number | null {
  const m = /^([0-9a-f]{8})-([0-9a-f]{4})-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.exec(uuid.trim());
  return m ? parseInt(m[1] + m[2], 16) : null;
}

export function uuidVersion(uuid: string): number | null {
  const m = /^[0-9a-f]{8}-[0-9a-f]{4}-([0-9a-f])[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/i.exec(uuid.trim());
  return m ? parseInt(m[1], 16) : null;
}

// ============================================================================
// SVG
// ============================================================================

export interface SvgStats {
  bytes: number;
  elements: number;
  paths: number;
  width: string | null;
  height: string | null;
  viewBox: string | null;
  hasScripts: boolean;
  hasEventHandlers: boolean;
  hasExternalRefs: boolean;
  tagCounts: Array<{ tag: string; count: number }>;
}

export function analyzeSvg(svg: string): SvgStats {
  const root = /<svg\b[^>]*>/i.exec(svg)?.[0] ?? '';
  const attr = (name: string) => new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(root)?.[1] ?? null;
  const tags = [...svg.matchAll(/<([a-zA-Z][\w:-]*)\b/g)].map((m) => m[1].toLowerCase());
  const counts = new Map<string, number>();
  for (const t of tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return {
    bytes: enc.encode(svg).length,
    elements: tags.length,
    paths: counts.get('path') ?? 0,
    width: attr('width'),
    height: attr('height'),
    viewBox: attr('viewBox'),
    hasScripts: /<script\b/i.test(svg) || /<foreignObject\b/i.test(svg),
    hasEventHandlers: /\son[a-z]+\s*=/i.test(svg),
    hasExternalRefs: /(href|src)\s*=\s*["']\s*(https?:|\/\/|javascript:)/i.test(svg),
    tagCounts: [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([tag, count]) => ({ tag, count })),
  };
}

export interface SvgOptimizeOptions {
  removeComments: boolean;
  removeMetadata: boolean;
  removeEditorData: boolean;
  collapseWhitespace: boolean;
  roundDecimals: number | null;
  removeDimensions: boolean;
}

export const DEFAULT_SVG_OPTIMIZE: SvgOptimizeOptions = {
  removeComments: true,
  removeMetadata: true,
  removeEditorData: true,
  collapseWhitespace: true,
  roundDecimals: 2,
  removeDimensions: false,
};

/** Otimização conservadora por texto (sem reescrever geometria). */
export function optimizeSvg(svg: string, o: SvgOptimizeOptions): string {
  let s = svg.replace(/^\uFEFF/, '');
  s = s.replace(/<\?xml[\s\S]*?\?>/g, '').replace(/<!DOCTYPE[\s\S]*?>/gi, '');
  if (o.removeComments) s = s.replace(/<!--[\s\S]*?-->/g, '');
  if (o.removeMetadata) s = s.replace(/<(metadata|title|desc)\b[\s\S]*?<\/\1>/gi, '');
  if (o.removeEditorData) {
    s = s
      .replace(/<(sodipodi|inkscape):[\w-]+\b[^>]*\/>/g, '')
      .replace(/<(sodipodi|inkscape):([\w-]+)\b[\s\S]*?<\/\1:\2>/g, '')
      .replace(/\s(sodipodi|inkscape|sketch|serif|data-name)(:[\w-]+)?\s*=\s*("[^"]*"|'[^']*')/g, '')
      .replace(/\sxmlns:(sodipodi|inkscape|sketch|serif|dc|cc|rdf)\s*=\s*("[^"]*"|'[^']*')/g, '');
  }
  if (o.roundDecimals !== null) {
    const p = Math.max(0, Math.min(6, o.roundDecimals));
    s = s.replace(/(\s(?:d|points|x|y|x1|x2|y1|y2|cx|cy|r|rx|ry|width|height|transform|viewBox|stroke-width)\s*=\s*")([^"]*)"/g, (_, pre: string, val: string) =>
      `${pre}${val.replace(/-?\d*\.\d+(?:e-?\d+)?/gi, (n) => String(Number(Number(n).toFixed(p))))}"`,
    );
  }
  if (o.removeDimensions && /<svg\b[^>]*\sviewBox=/i.test(s)) {
    s = s.replace(/<svg\b[^>]*>/i, (tag) => tag.replace(/\s(width|height)\s*=\s*("[^"]*"|'[^']*')/g, ''));
  }
  if (o.collapseWhitespace) s = s.replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').trim();
  return s;
}

export function svgToDataUriBase64(svg: string): string {
  return `data:image/svg+xml;base64,${bytesToBase64(enc.encode(svg))}`;
}

/** Converte o SVG para um componente JSX básico (atributos com hífen viram camelCase). */
export function svgToJsx(svg: string, componentName = 'Icon'): string {
  const body = svg
    .replace(/<\?xml[\s\S]*?\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\sclass=/g, ' className=')
    .replace(/\s([a-z]+(?:-[a-z]+)+)=/g, (_, name: string) => ` ${name.replace(/-([a-z])/g, (__, c: string) => c.toUpperCase())}=`)
    .replace(/\sxlink:href=/g, ' href=')
    .replace(/\sstyle="([^"]*)"/g, (_, css: string) => {
      const obj = css
        .split(';')
        .map((d) => d.trim())
        .filter(Boolean)
        .map((d) => {
          const [k, ...v] = d.split(':');
          return `${k.trim().replace(/-([a-z])/g, (__, c: string) => c.toUpperCase())}: '${v.join(':').trim().replace(/'/g, "\\'")}'`;
        })
        .join(', ');
      return ` style={{ ${obj} }}`;
    })
    .replace(/<svg\b/, '<svg {...props}')
    .trim();
  return `export function ${componentName}(props) {\n  return (\n    ${body}\n  );\n}\n`;
}
