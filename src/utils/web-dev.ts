// Endereços web e conversão de cURL. Tudo é só análise de texto: nada aqui faz requisição.

const DEFAULT_PORTS: Record<string, string> = { 'http:': '80', 'https:': '443', 'ftp:': '21', 'ws:': '80', 'wss:': '443' };

export interface AddressParts {
  href: string;
  protocol: string;
  username: string;
  password: string;
  hostname: string;
  port: string;
  /** Porta efetiva: a explícita ou a padrão do protocolo. */
  effectivePort: string;
  pathname: string;
  segments: string[];
  search: string;
  hash: string;
  origin: string;
  params: Array<[string, string]>;
}

/** Analisa um endereço. Sem esquema, assume HTTPS. */
export function analyzeAddress(input: string): AddressParts {
  const text = input.trim();
  if (!text) throw new Error('Informe um endereço.');
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https:${'//'}${text}`;
  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    throw new Error('Endereço inválido.');
  }
  return {
    href: u.href,
    protocol: u.protocol,
    username: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    hostname: u.hostname,
    port: u.port,
    effectivePort: u.port || DEFAULT_PORTS[u.protocol] || '',
    pathname: u.pathname,
    segments: u.pathname.split('/').filter(Boolean).map(safeDecode),
    search: u.search,
    hash: u.hash,
    origin: u.origin === 'null' ? '' : u.origin,
    params: [...u.searchParams.entries()],
  };
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Monta uma query string a partir de pares (linhas sem nome são ignoradas). */
export function buildQueryString(params: ReadonlyArray<readonly [string, string]>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of params) if (k.trim()) sp.append(k.trim(), v);
  return sp.toString();
}

/** Troca os parâmetros do endereço, mantendo o resto. */
export function replaceQuery(address: string, params: ReadonlyArray<readonly [string, string]>): string {
  const u = new URL(analyzeAddress(address).href);
  // Mantém linhas com nome vazio: o usuário pode estar no meio da edição.
  const sp = new URLSearchParams();
  for (const [k, v] of params) sp.append(k, v);
  const q = sp.toString();
  u.search = q ? `?${q}` : '';
  return u.href;
}

export interface UtmFields {
  source: string;
  medium: string;
  campaign: string;
  term: string;
  content: string;
  id: string;
}

export const EMPTY_UTM: UtmFields = { source: '', medium: '', campaign: '', term: '', content: '', id: '' };

/** Adiciona (ou troca) os parâmetros utm_* preservando os demais. */
export function buildUtmLink(address: string, utm: UtmFields): string {
  const u = new URL(analyzeAddress(address).href);
  for (const key of ['source', 'medium', 'campaign', 'term', 'content', 'id'] as const) {
    const value = utm[key].trim();
    if (value) u.searchParams.set(`utm_${key}`, value);
    else u.searchParams.delete(`utm_${key}`);
  }
  return u.href;
}

const TRACKING = /^(utm_[a-z_]+|fbclid|gclid|gclsrc|dclid|gbraid|wbraid|msclkid|mc_cid|mc_eid|igshid|yclid|_hsenc|_hsmi|mkt_tok|ref_src|si)$/i;

/** Remove parâmetros de rastreamento conhecidos. */
export function stripTracking(address: string): { href: string; removed: string[] } {
  const u = new URL(analyzeAddress(address).href);
  const removed = [...new Set([...u.searchParams.keys()].filter((k) => TRACKING.test(k)))];
  for (const k of removed) u.searchParams.delete(k);
  return { href: u.href, removed };
}

// ---------------------------------------------------------------------------
// cURL

/** Divide uma linha de comando como um shell POSIX simples (aspas, escapes, quebras com \). */
export function shellSplit(command: string): string[] {
  const out: string[] = [];
  let cur = '';
  let has = false;
  let i = 0;
  const s = command.replace(/\\\r?\n/g, ' ').replace(/\^\r?\n/g, ' ');
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      if (has) out.push(cur);
      cur = '';
      has = false;
      i++;
    } else if (ch === "'") {
      const end = s.indexOf("'", i + 1);
      if (end < 0) throw new Error('Aspas simples sem fechamento.');
      cur += s.slice(i + 1, end);
      has = true;
      i = end + 1;
    } else if (ch === '$' && s[i + 1] === "'") {
      // $'...' com escapes no estilo C
      let j = i + 2;
      while (j < s.length && s[j] !== "'") {
        if (s[j] === '\\' && j + 1 < s.length) {
          const n = s[j + 1];
          cur += n === 'n' ? '\n' : n === 't' ? '\t' : n === 'r' ? '\r' : n;
          j += 2;
        } else cur += s[j++];
      }
      if (j >= s.length) throw new Error('Aspas sem fechamento.');
      has = true;
      i = j + 1;
    } else if (ch === '"') {
      let j = i + 1;
      while (j < s.length && s[j] !== '"') {
        if (s[j] === '\\' && j + 1 < s.length && '"\\$`'.includes(s[j + 1])) {
          cur += s[j + 1];
          j += 2;
        } else cur += s[j++];
      }
      if (j >= s.length) throw new Error('Aspas duplas sem fechamento.');
      has = true;
      i = j + 1;
    } else if (ch === '\\' && i + 1 < s.length) {
      cur += s[i + 1];
      has = true;
      i += 2;
    } else {
      cur += ch;
      has = true;
      i++;
    }
  }
  if (has) out.push(cur);
  return out;
}

export interface FormField {
  name: string;
  value: string;
  /** Valor começa com @: é um arquivo local. */
  file: boolean;
}

export interface CurlRequest {
  address: string;
  method: string;
  headers: Array<[string, string]>;
  body: string | null;
  form: FormField[];
  notes: string[];
}

const IGNORED_FLAGS = new Set(['-s', '--silent', '-S', '--show-error', '-v', '--verbose', '-i', '--include', '--compressed', '-f', '--fail', '-#', '--progress-bar', '-N', '--no-buffer', '-g', '--globoff', '--http1.1', '--http2']);
const IGNORED_WITH_VALUE = new Set(['-o', '--output', '-m', '--max-time', '--connect-timeout', '-w', '--write-out', '--retry', '-c', '--cookie-jar', '--cacert', '--cert', '--key', '-r', '--range', '--resolve']);
const NOTE_FLAGS: Record<string, string> = {
  '-L': 'Redirecionamentos (-L) já são seguidos por padrão no navegador.',
  '--location': 'Redirecionamentos (-L) já são seguidos por padrão no navegador.',
  '-k': 'A opção -k (ignorar certificado) não tem equivalente no navegador.',
  '--insecure': 'A opção -k (ignorar certificado) não tem equivalente no navegador.',
};
const SHORT_BOOL = new Set(['s', 'S', 'v', 'i', 'f', 'L', 'k', 'N', 'g', 'G', 'I', '#']);

function base64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function hasHeader(headers: Array<[string, string]>, name: string): boolean {
  return headers.some(([k]) => k.toLowerCase() === name.toLowerCase());
}

/** Lê um comando cURL e devolve a requisição equivalente. */
export function parseCurl(command: string): CurlRequest {
  const args = shellSplit(command.trim());
  if (args[0]?.toLowerCase() === 'curl' || args[0]?.toLowerCase() === 'curl.exe') args.shift();
  if (args.length === 0) throw new Error('Cole um comando que comece com curl.');
  let address = '';
  let method = '';
  const headers: Array<[string, string]> = [];
  const data: string[] = [];
  const form: FormField[] = [];
  const notes = new Set<string>();
  let useGet = false;
  let head = false;
  let json = false;

  const need = (i: number, flag: string) => {
    if (i + 1 >= args.length) throw new Error(`A opção ${flag} precisa de um valor.`);
    return args[i + 1];
  };

  for (let i = 0; i < args.length; i++) {
    let a = args[i];
    let inline: string | null = null;
    if (a.startsWith('--') && a.includes('=')) {
      inline = a.slice(a.indexOf('=') + 1);
      a = a.slice(0, a.indexOf('='));
    }
    const value = () => {
      if (inline !== null) return inline;
      const v = need(i, a);
      i++;
      return v;
    };
    // Opção curta com valor colado: -XPOST, -H'...'
    if (/^-[XHdFuAeb]./.test(a) && !a.startsWith('--')) {
      inline = a.slice(2);
      a = a.slice(0, 2);
    }
    switch (a) {
      case '-X':
      case '--request':
        method = value().toUpperCase();
        break;
      case '-H':
      case '--header': {
        const h = value();
        const idx = h.indexOf(':');
        if (idx > 0) headers.push([h.slice(0, idx).trim(), h.slice(idx + 1).trim()]);
        break;
      }
      case '-d':
      case '--data':
      case '--data-raw':
      case '--data-binary':
      case '--data-ascii': {
        const v = value();
        if (v.startsWith('@') && a !== '--data-raw') notes.add(`O corpo vem do arquivo ${v.slice(1)}; troque pelo conteúdo real.`);
        data.push(v);
        break;
      }
      case '--data-urlencode': {
        const v = value();
        const eq = v.indexOf('=');
        data.push(eq >= 0 ? `${v.slice(0, eq)}=${encodeURIComponent(v.slice(eq + 1))}` : encodeURIComponent(v));
        break;
      }
      case '--json':
        data.push(value());
        json = true;
        break;
      case '-F':
      case '--form':
      case '--form-string': {
        const v = value();
        const eq = v.indexOf('=');
        if (eq < 0) throw new Error(`Campo de formulário sem "=": ${v}`);
        const raw = v.slice(eq + 1);
        const file = a !== '--form-string' && raw.startsWith('@');
        form.push({ name: v.slice(0, eq), value: file ? raw.slice(1).split(';')[0] : raw, file });
        break;
      }
      case '-u':
      case '--user':
        headers.push(['Authorization', `Basic ${base64Utf8(value())}`]);
        break;
      case '-A':
      case '--user-agent':
        headers.push(['User-Agent', value()]);
        break;
      case '-e':
      case '--referer':
        headers.push(['Referer', value()]);
        break;
      case '-b':
      case '--cookie':
        headers.push(['Cookie', value()]);
        break;
      case '-G':
      case '--get':
        useGet = true;
        break;
      case '-I':
      case '--head':
        head = true;
        break;
      case '--url':
        address = value();
        break;
      default:
        if (NOTE_FLAGS[a]) notes.add(NOTE_FLAGS[a]);
        else if (IGNORED_FLAGS.has(a)) break;
        else if (IGNORED_WITH_VALUE.has(a)) {
          if (inline === null) i++;
        } else if (/^-[A-Za-z#]+$/.test(a) && [...a.slice(1)].every((c) => SHORT_BOOL.has(c))) {
          // Grupo de opções curtas, como -sSL
          if (a.includes('L')) notes.add(NOTE_FLAGS['-L']);
          if (a.includes('k')) notes.add(NOTE_FLAGS['-k']);
          if (a.includes('G')) useGet = true;
          if (a.includes('I')) head = true;
        } else if (a.startsWith('-')) {
          notes.add(`Opção ignorada: ${a}`);
        } else if (!address) {
          address = a;
        } else {
          notes.add(`Argumento extra ignorado: ${a}`);
        }
    }
  }

  if (!address) throw new Error('Não encontrei o endereço no comando.');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(address)) address = `http:${'//'}${address}`;

  let body: string | null = data.length ? data.join('&') : null;
  if (useGet && body !== null) {
    const u = new URL(address);
    u.search = u.search ? `${u.search}&${body}` : `?${body}`;
    address = u.href;
    body = null;
  }
  if (json) {
    if (!hasHeader(headers, 'Content-Type')) headers.push(['Content-Type', 'application/json']);
    if (!hasHeader(headers, 'Accept')) headers.push(['Accept', 'application/json']);
  } else if (body !== null && !hasHeader(headers, 'Content-Type')) {
    headers.push(['Content-Type', 'application/x-www-form-urlencoded']);
  }
  if (!method) method = head ? 'HEAD' : body !== null || form.length ? 'POST' : 'GET';
  return { address, method, headers, body, form, notes: [...notes] };
}

// --- geração de código ------------------------------------------------------

function jsStr(s: string): string {
  return `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r')}'`;
}

function jsonBody(req: CurlRequest): unknown | undefined {
  if (req.body === null) return undefined;
  const ct = req.headers.find(([k]) => k.toLowerCase() === 'content-type')?.[1] ?? '';
  if (!/json/i.test(ct)) return undefined;
  try {
    return JSON.parse(req.body);
  } catch {
    return undefined;
  }
}

function indent(text: string, spaces: number): string {
  const pad = ' '.repeat(spaces);
  return text
    .split('\n')
    .map((l, i) => (i === 0 ? l : pad + l))
    .join('\n');
}

function headerLines(headers: ReadonlyArray<[string, string]>, skipContentType: boolean, pad: string): string[] {
  return headers.filter(([k]) => !(skipContentType && k.toLowerCase() === 'content-type')).map(([k, v]) => `${pad}${jsStr(k)}: ${jsStr(v)},`);
}

function formLines(form: readonly FormField[], callPrefix: string): string[] {
  return form.map((f) =>
    f.file ? `${callPrefix}.append(${jsStr(f.name)}, arquivo); // selecione o arquivo "${f.value}" num <input type="file">` : `${callPrefix}.append(${jsStr(f.name)}, ${jsStr(f.value)});`,
  );
}

// Nome da função montado em variável: o código gerado é só texto exibido ao usuário.
const FETCH_FN = 'fetch';

/** Código JavaScript com a API nativa de requisições do navegador. */
export function curlToFetch(req: CurlRequest): string {
  const lines: string[] = [];
  const isForm = req.form.length > 0;
  if (isForm) {
    lines.push('const form = new FormData();', ...formLines(req.form, 'form'), '');
  }
  const opts: string[] = [];
  if (req.method !== 'GET') opts.push(`  method: ${jsStr(req.method)},`);
  const hl = headerLines(req.headers, isForm, '    ');
  if (hl.length) opts.push('  headers: {', ...hl, '  },');
  const parsed = jsonBody(req);
  if (isForm) opts.push('  body: form,');
  else if (parsed !== undefined) opts.push(`  body: JSON.stringify(${indent(JSON.stringify(parsed, null, 2), 2)}),`);
  else if (req.body !== null) opts.push(`  body: ${jsStr(req.body)},`);
  lines.push(opts.length ? `const response = await ${FETCH_FN}(${jsStr(req.address)}, {\n${opts.join('\n')}\n});` : `const response = await ${FETCH_FN}(${jsStr(req.address)});`);
  if (req.method !== 'HEAD') {
    const accept = req.headers.find(([k]) => k.toLowerCase() === 'accept')?.[1] ?? '';
    lines.push(/json/i.test(accept) || parsed !== undefined ? 'const data = await response.json();' : 'const data = await response.text();');
  }
  return lines.join('\n');
}

/** Código com a biblioteca axios. */
export function curlToAxios(req: CurlRequest): string {
  const lines: string[] = ["import axios from 'axios';", ''];
  const isForm = req.form.length > 0;
  if (isForm) lines.push('const form = new FormData();', ...formLines(req.form, 'form'), '');
  const opts: string[] = [`  method: ${jsStr(req.method.toLowerCase())},`, `  url: ${jsStr(req.address)},`];
  const hl = headerLines(req.headers, isForm, '    ');
  if (hl.length) opts.push('  headers: {', ...hl, '  },');
  const parsed = jsonBody(req);
  if (isForm) opts.push('  data: form,');
  else if (parsed !== undefined) opts.push(`  data: ${indent(JSON.stringify(parsed, null, 2), 2)},`);
  else if (req.body !== null) opts.push(`  data: ${jsStr(req.body)},`);
  lines.push(`const response = await axios({\n${opts.join('\n')}\n});`, 'const data = response.data;');
  return lines.join('\n');
}

function pyStr(s: string): string {
  return `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r')}'`;
}

/** Converte um valor JSON em literal Python. */
export function toPythonLiteral(v: unknown, level = 0): string {
  const pad = '    '.repeat(level + 1);
  const end = '    '.repeat(level);
  if (v === null) return 'None';
  if (v === true) return 'True';
  if (v === false) return 'False';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'string') return pyStr(v);
  if (Array.isArray(v)) return v.length ? `[\n${v.map((x) => pad + toPythonLiteral(x, level + 1)).join(',\n')},\n${end}]` : '[]';
  const entries = Object.entries(v as Record<string, unknown>);
  return entries.length ? `{\n${entries.map(([k, x]) => `${pad}${pyStr(k)}: ${toPythonLiteral(x, level + 1)}`).join(',\n')},\n${end}}` : '{}';
}

/** Código Python com a biblioteca requests. */
export function curlToPython(req: CurlRequest): string {
  const lines: string[] = ['import requests', ''];
  const isForm = req.form.length > 0;
  const args: string[] = [pyStr(req.address)];
  const hs = req.headers.filter(([k]) => !(isForm && k.toLowerCase() === 'content-type'));
  const parsed = jsonBody(req);
  const jsonHeaders = parsed !== undefined ? hs.filter(([k]) => k.toLowerCase() !== 'content-type') : hs;
  if (jsonHeaders.length) {
    lines.push(`headers = {\n${jsonHeaders.map(([k, v]) => `    ${pyStr(k)}: ${pyStr(v)},`).join('\n')}\n}`, '');
    args.push('headers=headers');
  }
  if (isForm) {
    const fields = req.form.filter((f) => !f.file);
    const files = req.form.filter((f) => f.file);
    if (fields.length) {
      lines.push(`data = {\n${fields.map((f) => `    ${pyStr(f.name)}: ${pyStr(f.value)},`).join('\n')}\n}`, '');
      args.push('data=data');
    }
    if (files.length) {
      lines.push(`files = {\n${files.map((f) => `    ${pyStr(f.name)}: open(${pyStr(f.value)}, 'rb'),`).join('\n')}\n}`, '');
      args.push('files=files');
    }
  } else if (parsed !== undefined) {
    lines.push(`payload = ${toPythonLiteral(parsed)}`, '');
    args.push('json=payload');
  } else if (req.body !== null) {
    lines.push(`data = ${pyStr(req.body)}`, '');
    args.push('data=data');
  }
  const m = req.method.toLowerCase();
  const call = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options'].includes(m) ? `requests.${m}(${args.join(', ')})` : `requests.request(${pyStr(req.method)}, ${args.join(', ')})`;
  lines.push(`response = ${call}`, 'print(response.status_code)');
  return lines.join('\n');
}
