import { locale } from '../i18n';
/**
 * Interpreta o texto lido de um QR Code: link, Wi‑Fi, contato (vCard/MECARD), e-mail, telefone,
 * SMS, localização, evento, autenticador (OTP) e Pix (BR Code), com alertas para links suspeitos.
 */

export type QrKind = 'url' | 'wifi' | 'contact' | 'email' | 'tel' | 'sms' | 'geo' | 'event' | 'otp' | 'pix' | 'text';

export interface QrContent {
  kind: QrKind;
  label: string;
  fields: Array<[string, string]>;
  /** Link que pode ser aberto com segurança (http, https, mailto, tel, sms, geo). */
  action?: { label: string; href: string };
  warnings: string[];
}

const KIND_LABEL: Record<QrKind, string> = {
  url: 'Link',
  wifi: 'Rede Wi‑Fi',
  contact: 'Contato',
  email: 'E-mail',
  tel: 'Telefone',
  sms: 'SMS',
  geo: 'Localização',
  event: 'Evento',
  otp: 'Autenticador (2FA)',
  pix: 'Pix',
  text: 'Texto',
};

/** Divide "CHAVE:valor;CHAVE:valor;;" respeitando escapes (\; \: \, \\). */
export function splitEscaped(s: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\' && i + 1 < s.length) {
      cur += s[++i];
    } else if (c === sep) {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  out.push(cur);
  return out;
}

function keyValues(body: string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const part of splitEscaped(body, ';')) {
    const i = part.indexOf(':');
    if (i <= 0) continue;
    const k = part.slice(0, i).toUpperCase();
    map.set(k, [...(map.get(k) ?? []), part.slice(i + 1)]);
  }
  return map;
}

const SHORTENERS = ['bit.ly', 'tinyurl.com', 'goo.gl', 't.co', 'ow.ly', 'is.gd', 'buff.ly', 'cutt.ly', 'rb.gy', 'shorturl.at', 'encurtador.com.br'];

/** Alertas sobre um link: sem HTTPS, IP no lugar de domínio, punycode, encurtador, @ no endereço. */
export function urlWarnings(raw: string): string[] {
  const w: string[] = [];
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return ['Endereço malformado.'];
  }
  if (u.protocol === 'http:') w.push('Conexão sem HTTPS: os dados trafegam sem criptografia.');
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(u.hostname) || u.hostname.startsWith('[')) w.push('Usa um endereço IP em vez de um domínio, comum em golpes.');
  if (u.hostname.split('.').some((p) => p.startsWith('xn--'))) w.push('Domínio com caracteres especiais (punycode): pode imitar outro site.');
  if (SHORTENERS.includes(u.hostname.replace(/^www\./, ''))) w.push('Link encurtado: o destino real fica escondido.');
  if (u.username || raw.slice(0, raw.indexOf(u.hostname)).includes('@')) w.push('Tem “@” antes do domínio: o site real é o que vem depois dele.');
  return w;
}

// ============================================================================
// Pix (BR Code / EMV MPM)
// ============================================================================

export function parseTlv(s: string): Map<string, string> {
  const map = new Map<string, string>();
  let i = 0;
  while (i + 4 <= s.length) {
    const id = s.slice(i, i + 2);
    const len = Number(s.slice(i + 2, i + 4));
    if (!Number.isFinite(len) || i + 4 + len > s.length) break;
    map.set(id, s.slice(i + 4, i + 4 + len));
    i += 4 + len;
  }
  return map;
}

/** CRC16-CCITT (polinômio 0x1021, início 0xFFFF), usado no campo 63 do Pix. */
export function crc16Ccitt(s: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(s)) {
    crc ^= byte << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function parsePix(s: string): QrContent | null {
  if (!s.startsWith('000201')) return null;
  const tlv = parseTlv(s);
  const acc = tlv.get('26');
  if (!acc || !/br\.gov\.bcb\.pix/i.test(acc)) return null;
  const account = parseTlv(acc);
  const fields: Array<[string, string]> = [];
  const warnings: string[] = [];
  const name = tlv.get('59');
  if (name) fields.push(['Recebedor', name]);
  const city = tlv.get('60');
  if (city) fields.push(['Cidade', city]);
  const key = account.get('01');
  if (key) fields.push(['Chave Pix', key]);
  const url = account.get('25');
  if (url) fields.push(['Pix dinâmico (cobrança)', url]);
  const info = account.get('02');
  if (info) fields.push(['Mensagem', info]);
  const amount = tlv.get('54');
  fields.push(['Valor', amount ? Number(amount).toLocaleString(locale(), { style: 'currency', currency: 'BRL' }) : 'Livre (quem paga digita)']);
  const extra = tlv.get('62');
  const txid = extra ? parseTlv(extra).get('05') : undefined;
  if (txid && txid !== '***') fields.push(['Identificador (txid)', txid]);
  const crc = tlv.get('63');
  const idx = s.lastIndexOf('6304');
  if (crc && idx >= 0) {
    const ok = crc16Ccitt(s.slice(0, idx + 4)) === crc.toUpperCase();
    fields.push(['Código de verificação', ok ? `${crc} (válido)` : `${crc} (inválido)`]);
    if (!ok) warnings.push('O código de verificação não confere: o QR pode ter sido alterado.');
  }
  warnings.push('Confira o nome do recebedor no app do banco antes de pagar.');
  return { kind: 'pix', label: KIND_LABEL.pix, fields, warnings };
}

// ============================================================================
// vCard e eventos
// ============================================================================

function unfoldLines(s: string): string[] {
  return s.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/);
}

function vProps(s: string): Array<{ name: string; params: string; value: string }> {
  return unfoldLines(s)
    .map((line) => {
      const i = line.indexOf(':');
      if (i <= 0) return null;
      const [name, ...params] = line.slice(0, i).split(';');
      return { name: name.toUpperCase(), params: params.join(';').toUpperCase(), value: line.slice(i + 1).replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1') };
    })
    .filter((x): x is { name: string; params: string; value: string } => !!x);
}

/** 20261203T153000Z → texto legível. */
export function formatICalDate(v: string): string {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(v.trim());
  if (!m) return v;
  if (!m[4]) return `${m[3]}/${m[2]}/${m[1]}`;
  if (m[7]) {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0)));
    return d.toLocaleString(locale(), { dateStyle: 'short', timeStyle: 'short' });
  }
  return `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}`;
}

function parseVCard(s: string): QrContent {
  const fields: Array<[string, string]> = [];
  const labels: Record<string, string> = { FN: 'Nome', ORG: 'Empresa', TITLE: 'Cargo', TEL: 'Telefone', EMAIL: 'E-mail', URL: 'Site', ADR: 'Endereço', NOTE: 'Observação', BDAY: 'Aniversário' };
  const props = vProps(s);
  for (const p of props) {
    if (p.name === 'N' && !props.some((x) => x.name === 'FN')) {
      const [last, first] = p.value.split(';');
      fields.push(['Nome', [first, last].filter(Boolean).join(' ')]);
    } else if (labels[p.name] && p.value.trim()) {
      const value = p.name === 'ADR' || p.name === 'ORG' ? p.value.split(';').filter(Boolean).join(', ') : p.value;
      fields.push([labels[p.name], value]);
    }
  }
  const tel = props.find((p) => p.name === 'TEL')?.value;
  return { kind: 'contact', label: KIND_LABEL.contact, fields, warnings: [], action: tel ? { label: 'Ligar', href: `tel:${tel.replace(/[^\d+]/g, '')}` } : undefined };
}

function parseEvent(s: string): QrContent {
  const fields: Array<[string, string]> = [];
  const labels: Record<string, string> = { SUMMARY: 'Título', DTSTART: 'Início', DTEND: 'Fim', LOCATION: 'Local', DESCRIPTION: 'Descrição' };
  for (const p of vProps(s)) if (labels[p.name]) fields.push([labels[p.name], p.name.startsWith('DT') ? formatICalDate(p.value) : p.value]);
  return { kind: 'event', label: KIND_LABEL.event, fields, warnings: [] };
}

// ============================================================================
// Entrada principal
// ============================================================================

export function parseQrContent(raw: string): QrContent {
  const s = raw.trim();
  const upper = s.toUpperCase();
  const base = (kind: QrKind, fields: Array<[string, string]>, action?: QrContent['action'], warnings: string[] = []): QrContent => ({ kind, label: KIND_LABEL[kind], fields, action, warnings });

  const pix = parsePix(s);
  if (pix) return pix;

  if (/^https?:\/\//i.test(s)) {
    let host = '';
    try {
      host = new URL(s).hostname;
    } catch {
      /* sem host */
    }
    return base('url', [['Endereço', s], ...(host ? ([['Domínio', host]] as Array<[string, string]>) : [])], { label: 'Abrir link', href: s }, urlWarnings(s));
  }

  if (upper.startsWith('WIFI:')) {
    const kv = keyValues(s.slice(5));
    const auth = kv.get('T')?.[0] || 'nopass';
    const fields: Array<[string, string]> = [['Rede (SSID)', kv.get('S')?.[0] ?? '']];
    fields.push(['Segurança', auth.toLowerCase() === 'nopass' ? 'Aberta (sem senha)' : auth.toUpperCase()]);
    if (kv.get('P')?.[0]) fields.push(['Senha', kv.get('P')![0]]);
    if (kv.get('H')?.[0]?.toLowerCase() === 'true') fields.push(['Rede oculta', 'Sim']);
    return base('wifi', fields, undefined, auth.toLowerCase() === 'nopass' ? ['Rede aberta: evite acessar dados sensíveis nela.'] : auth.toUpperCase() === 'WEP' ? ['WEP é uma criptografia antiga e fácil de quebrar.'] : []);
  }

  if (upper.startsWith('BEGIN:VCARD')) return parseVCard(s);
  if (upper.startsWith('BEGIN:VEVENT') || upper.startsWith('BEGIN:VCALENDAR')) return parseEvent(s);

  if (upper.startsWith('MECARD:')) {
    const kv = keyValues(s.slice(7));
    const fields: Array<[string, string]> = [];
    const name = kv.get('N')?.[0];
    if (name) fields.push(['Nome', name.split(',').reverse().join(' ').trim()]);
    for (const t of kv.get('TEL') ?? []) fields.push(['Telefone', t]);
    for (const e of kv.get('EMAIL') ?? []) fields.push(['E-mail', e]);
    if (kv.get('URL')?.[0]) fields.push(['Site', kv.get('URL')![0]]);
    if (kv.get('ADR')?.[0]) fields.push(['Endereço', kv.get('ADR')![0]]);
    if (kv.get('NOTE')?.[0]) fields.push(['Observação', kv.get('NOTE')![0]]);
    return base('contact', fields);
  }

  if (upper.startsWith('MAILTO:')) {
    const [addr, query = ''] = s.slice(7).split('?');
    const q = new URLSearchParams(query);
    const fields: Array<[string, string]> = [['Para', decodeURIComponent(addr)]];
    if (q.get('subject')) fields.push(['Assunto', q.get('subject')!]);
    if (q.get('body')) fields.push(['Mensagem', q.get('body')!]);
    return base('email', fields, { label: 'Escrever e-mail', href: s });
  }
  if (upper.startsWith('MATMSG:')) {
    const kv = keyValues(s.slice(7));
    const to = kv.get('TO')?.[0] ?? '';
    const fields: Array<[string, string]> = [['Para', to]];
    if (kv.get('SUB')?.[0]) fields.push(['Assunto', kv.get('SUB')![0]]);
    if (kv.get('BODY')?.[0]) fields.push(['Mensagem', kv.get('BODY')![0]]);
    return base('email', fields, to ? { label: 'Escrever e-mail', href: `mailto:${to}?subject=${encodeURIComponent(kv.get('SUB')?.[0] ?? '')}&body=${encodeURIComponent(kv.get('BODY')?.[0] ?? '')}` } : undefined);
  }

  if (upper.startsWith('TEL:')) return base('tel', [['Número', s.slice(4)]], { label: 'Ligar', href: s });

  if (upper.startsWith('SMSTO:') || upper.startsWith('SMS:')) {
    const rest = s.slice(s.indexOf(':') + 1);
    let num: string;
    let msg = '';
    if (upper.startsWith('SMSTO:')) {
      const i = rest.indexOf(':');
      num = i >= 0 ? rest.slice(0, i) : rest;
      msg = i >= 0 ? rest.slice(i + 1) : '';
    } else {
      const [n, query = ''] = rest.split('?');
      num = n;
      msg = new URLSearchParams(query).get('body') ?? '';
    }
    const fields: Array<[string, string]> = [['Número', num]];
    if (msg) fields.push(['Mensagem', msg]);
    return base('sms', fields, { label: 'Enviar SMS', href: `sms:${num}${msg ? `?body=${encodeURIComponent(msg)}` : ''}` });
  }

  if (upper.startsWith('GEO:')) {
    const [coords] = s.slice(4).split('?');
    const [lat, lon, alt] = coords.split(',');
    const fields: Array<[string, string]> = [['Latitude', lat], ['Longitude', lon ?? '']];
    if (alt) fields.push(['Altitude', `${alt} m`]);
    return base('geo', fields, { label: 'Abrir no app de mapas', href: `geo:${lat},${lon}` });
  }

  if (upper.startsWith('OTPAUTH://')) {
    try {
      const u = new URL(s);
      const label = decodeURIComponent(u.pathname.replace(/^\//, ''));
      const secret = u.searchParams.get('secret') ?? '';
      const fields: Array<[string, string]> = [
        ['Tipo', u.hostname.toUpperCase()],
        ['Conta', label],
      ];
      if (u.searchParams.get('issuer')) fields.push(['Emissor', u.searchParams.get('issuer')!]);
      fields.push(['Segredo', secret ? `${secret.slice(0, 4)}… (${secret.length} caracteres)` : '—']);
      fields.push(['Dígitos', u.searchParams.get('digits') ?? '6'], ['Período', `${u.searchParams.get('period') ?? '30'} s`]);
      return base('otp', fields, undefined, ['Este QR dá acesso ao seu segundo fator: não compartilhe nem fotografe.']);
    } catch {
      /* cai para texto */
    }
  }

  return base('text', [['Conteúdo', s]]);
}
