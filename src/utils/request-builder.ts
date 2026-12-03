/**
 * Monta requisições HTTP como texto (cURL e HTTPie) a partir de um formulário.
 * Nada é enviado: só gera o comando para o usuário copiar.
 */
import type { CurlRequest, FormField } from './web-dev';

export type BodyKind = 'none' | 'json' | 'form' | 'multipart' | 'raw';
export type AuthKind = 'none' | 'bearer' | 'basic';

export interface RequestDraft {
  method: string;
  address: string;
  headers: Array<[string, string]>;
  /** Parâmetros extras da query string (somados aos que já estiverem no endereço). */
  query: Array<[string, string]>;
  auth: AuthKind;
  token: string;
  user: string;
  password: string;
  bodyKind: BodyKind;
  /** Texto do corpo em JSON ou cru. */
  body: string;
  /** Campos de formulário (form e multipart); valor começando com @ é arquivo. */
  fields: Array<[string, string]>;
  rawType: string;
}

export const EMPTY_DRAFT: RequestDraft = {
  method: 'GET',
  address: '',
  headers: [],
  query: [],
  auth: 'none',
  token: '',
  user: '',
  password: '',
  bodyKind: 'none',
  body: '',
  fields: [],
  rawType: 'text/plain',
};

function base64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function withQuery(address: string, query: ReadonlyArray<[string, string]>): string {
  const extra = query.filter(([k]) => k.trim());
  if (!extra.length) return address;
  const qs = extra.map(([k, v]) => `${encodeURIComponent(k.trim())}=${encodeURIComponent(v)}`).join('&');
  const [base, hash] = address.split('#');
  return `${base}${base.includes('?') ? (base.endsWith('?') || base.endsWith('&') ? '' : '&') : '?'}${qs}${hash !== undefined ? `#${hash}` : ''}`;
}

/** Converte o formulário na mesma estrutura usada pelo conversor de cURL. */
export function draftToRequest(d: RequestDraft): CurlRequest {
  if (!d.address.trim()) throw new Error('Informe o endereço da requisição.');
  const headers: Array<[string, string]> = d.headers.filter(([k]) => k.trim()).map(([k, v]) => [k.trim(), v]);
  const has = (name: string) => headers.some(([k]) => k.toLowerCase() === name.toLowerCase());
  if (d.auth === 'bearer' && d.token.trim()) headers.push(['Authorization', `Bearer ${d.token.trim()}`]);
  if (d.auth === 'basic' && (d.user || d.password)) headers.push(['Authorization', `Basic ${base64Utf8(`${d.user}:${d.password}`)}`]);
  let body: string | null = null;
  let form: FormField[] = [];
  const fields = d.fields.filter(([k]) => k.trim());
  if (d.bodyKind === 'json') {
    const text = d.body.trim();
    if (text) {
      try {
        body = JSON.stringify(JSON.parse(text));
      } catch {
        throw new Error('O corpo JSON tem um erro de sintaxe.');
      }
      if (!has('content-type')) headers.push(['Content-Type', 'application/json']);
    }
  } else if (d.bodyKind === 'form') {
    body = fields.map(([k, v]) => `${encodeURIComponent(k.trim())}=${encodeURIComponent(v)}`).join('&');
    if (!has('content-type')) headers.push(['Content-Type', 'application/x-www-form-urlencoded']);
  } else if (d.bodyKind === 'multipart') {
    form = fields.map(([k, v]) => ({ name: k.trim(), value: v.startsWith('@') ? v.slice(1) : v, file: v.startsWith('@') }));
  } else if (d.bodyKind === 'raw' && d.body) {
    body = d.body;
    if (!has('content-type') && d.rawType) headers.push(['Content-Type', d.rawType]);
  }
  return { address: withQuery(d.address.trim(), d.query), method: d.method.toUpperCase(), headers, body, form, notes: [] };
}

/** Aspas simples do shell (bash/zsh): ' vira '\''. */
export function shQuote(s: string): string {
  if (s !== '' && /^[\w@%+=:,./-]+$/.test(s)) return s;
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

export interface CurlStyle {
  multiline: boolean;
}

export function requestToCurl(req: CurlRequest, style: CurlStyle = { multiline: true }): string {
  const implicit = (req.method === 'GET' && req.body === null && !req.form.length) || (req.method === 'POST' && (req.body !== null || req.form.length > 0));
  const head = ['curl', ...(implicit ? [] : [req.method === 'HEAD' ? '--head' : `-X ${req.method}`]), shQuote(req.address)].join(' ');
  const parts: string[] = [head];
  for (const [k, v] of req.headers) parts.push(`-H ${shQuote(`${k}: ${v}`)}`);
  for (const f of req.form) parts.push(`-F ${shQuote(`${f.name}=${f.file ? '@' : ''}${f.value}`)}`);
  if (req.body !== null) parts.push(`--data-raw ${shQuote(req.body)}`);
  return style.multiline ? parts.join(' \\\n  ') : parts.join(' ');
}

/** Comando HTTPie (http): cabeçalhos como Nome:valor, JSON como campo=valor e campo:=json. */
export function requestToHttpie(req: CurlRequest): string {
  const parts: string[] = ['http'];
  const ct = req.headers.find(([k]) => k.toLowerCase() === 'content-type')?.[1] ?? '';
  let items: string[] = [];
  let skipCt = false;
  let raw: string | null = null;
  if (req.form.length) {
    parts.push('--multipart');
    items = req.form.map((f) => shQuote(f.file ? `${f.name}@${f.value}` : `${f.name}=${f.value}`));
  } else if (req.body !== null && /json/i.test(ct)) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(req.body);
    } catch {
      parsed = undefined;
    }
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      skipCt = true;
      items = Object.entries(parsed as Record<string, unknown>).map(([k, v]) => shQuote(typeof v === 'string' ? `${k}=${v}` : `${k}:=${JSON.stringify(v)}`));
    } else raw = req.body;
  } else if (req.body !== null && /x-www-form-urlencoded/i.test(ct)) {
    parts.push('--form');
    skipCt = true;
    items = req.body
      .split('&')
      .filter(Boolean)
      .map((pair) => {
        const [k, v = ''] = pair.split('=');
        const dec = (s: string) => {
          try {
            return decodeURIComponent(s.replace(/\+/g, ' '));
          } catch {
            return s;
          }
        };
        return shQuote(`${dec(k)}=${dec(v)}`);
      });
  } else if (req.body !== null) raw = req.body;
  if (raw !== null) parts.push(`--raw ${shQuote(raw)}`);
  parts.push(req.method, shQuote(req.address));
  for (const [k, v] of req.headers) {
    if (skipCt && k.toLowerCase() === 'content-type') continue;
    parts.push(shQuote(`${k}:${v}`));
  }
  parts.push(...items);
  return parts.join(' ');
}
