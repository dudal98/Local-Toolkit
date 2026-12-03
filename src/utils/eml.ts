/**
 * Parser offline de arquivos .eml (RFC 5322 / MIME) e analisador de cabeçalhos
 * de e-mail (SPF, DKIM, DMARC, saltos Received e anexos).
 */

export interface EmlAttachment {
  filename: string;
  contentType: string;
  bytes: Uint8Array;
}

export interface EmlAuthSummary {
  spf?: string;
  dkim?: string;
  dmarc?: string;
}

export interface ParsedEml {
  subject: string;
  from: string;
  to: string;
  replyTo: string;
  date: string;
  replyToMismatch: boolean;
  auth: EmlAuthSummary;
  receivedHops: string[];
  headers: Array<{ name: string; value: string }>;
  textBody: string;
  htmlBody: string;
  attachments: EmlAttachment[];
}

function unfoldHeaders(raw: string): Array<{ name: string; value: string }> {
  const unfolded = raw.replace(/\r?\n[ \t]+/g, ' ');
  const out: Array<{ name: string; value: string }> = [];
  for (const line of unfolded.split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx <= 0) continue;
    out.push({ name: line.slice(0, idx).trim(), value: line.slice(idx + 1).trim() });
  }
  return out;
}

export function decodeMimeWords(input: string): string {
  return input.replace(/=\?([^?]+)\?([BQ])\?([^?]*)\?=/gi, (_m, charset, enc, data) => {
    try {
      let bytes: Uint8Array;
      if (enc.toUpperCase() === 'B') {
        const bin = atob(data);
        bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      } else {
        bytes = decodeQuotedPrintableBytes(data.replace(/_/g, ' '));
      }
      return new TextDecoder(charset.toLowerCase(), { fatal: false }).decode(bytes);
    } catch {
      return _m;
    }
  });
}

function decodeQuotedPrintableBytes(text: string): Uint8Array {
  const cleaned = text.replace(/=\r?\n/g, '');
  const out: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    if (cleaned[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(cleaned.slice(i + 1, i + 3))) {
      out.push(parseInt(cleaned.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      out.push(cleaned.charCodeAt(i) & 0xff);
    }
  }
  return new Uint8Array(out);
}

function decodeBodyBytes(rawBody: string, encoding: string): Uint8Array {
  const enc = encoding.trim().toLowerCase();
  if (enc === 'base64') {
    const b64 = rawBody.replace(/\s+/g, '');
    try {
      const bin = atob(b64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    } catch {
      return new TextEncoder().encode(rawBody);
    }
  }
  if (enc === 'quoted-printable') {
    return decodeQuotedPrintableBytes(rawBody);
  }
  return new TextEncoder().encode(rawBody);
}

function extractAddress(val: string): string {
  const m = /<([^>]+)>/.exec(val);
  return (m ? m[1] : val).trim().toLowerCase();
}

function parseParam(headerVal: string, param: string): string | undefined {
  const re = new RegExp(`${param}\\s*=\\s*(?:"([^"]+)"|([^;\\s]+))`, 'i');
  return re.exec(headerVal)?.[1] ?? re.exec(headerVal)?.[2];
}

export function parseEml(raw: string): ParsedEml {
  const split = raw.split(/\r?\n\r?\n/);
  const headText = split[0] ?? '';
  const bodyText = split.slice(1).join('\n\n');
  const headers = unfoldHeaders(headText);

  const getHeader = (name: string) => {
    const found = headers.find((h) => h.name.toLowerCase() === name.toLowerCase());
    return found ? decodeMimeWords(found.value) : '';
  };

  const subject = getHeader('Subject') || '(sem assunto)';
  const from = getHeader('From');
  const to = getHeader('To');
  const replyTo = getHeader('Reply-To');
  const date = getHeader('Date');
  const replyToMismatch = Boolean(replyTo && from && extractAddress(replyTo) !== extractAddress(from));

  const authHeader = headers
    .filter((h) => h.name.toLowerCase() === 'authentication-results')
    .map((h) => h.value)
    .join(' ');
  const auth: EmlAuthSummary = {
    spf: /\bspf=([a-z0-9_-]+)/i.exec(authHeader)?.[1],
    dkim: /\bdkim=([a-z0-9_-]+)/i.exec(authHeader)?.[1],
    dmarc: /\bdmarc=([a-z0-9_-]+)/i.exec(authHeader)?.[1],
  };

  const receivedHops = headers.filter((h) => h.name.toLowerCase() === 'received').map((h) => h.value);

  let textBody = '';
  let htmlBody = '';
  const attachments: EmlAttachment[] = [];

  const processPart = (partHeaders: Array<{ name: string; value: string }>, partBody: string) => {
    const ph = (n: string) => partHeaders.find((h) => h.name.toLowerCase() === n.toLowerCase())?.value ?? '';
    const ct = ph('Content-Type') || 'text/plain; charset=utf-8';
    const mime = ct.split(';')[0].trim().toLowerCase();
    const cte = ph('Content-Transfer-Encoding');
    const disp = ph('Content-Disposition');

    if (mime.startsWith('multipart/')) {
      const boundary = parseParam(ct, 'boundary');
      if (boundary) {
        const escaped = boundary.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const parts = partBody.split(new RegExp(`--${escaped}(?:--)?\\r?\\n?`));
        for (const p of parts.slice(1)) {
          const trimmed = p.trim();
          if (!trimmed || trimmed === '--') continue;
          const subSplit = p.split(/\r?\n\r?\n/);
          if (subSplit.length >= 2) {
            processPart(unfoldHeaders(subSplit[0]), subSplit.slice(1).join('\n\n'));
          }
        }
        return;
      }
    }

    const bytes = decodeBodyBytes(partBody, cte);
    const isAttachment = /attachment/i.test(disp) || Boolean(parseParam(disp, 'filename'));
    if (isAttachment || (!mime.startsWith('text/') && mime !== '')) {
      const fname = decodeMimeWords(parseParam(disp, 'filename') || parseParam(ct, 'name') || `anexo-${attachments.length + 1}`);
      attachments.push({ filename: fname, contentType: mime || 'application/octet-stream', bytes });
      return;
    }

    const charset = (parseParam(ct, 'charset') || 'utf-8').toLowerCase();
    let decodedText = '';
    try {
      decodedText = new TextDecoder(charset, { fatal: false }).decode(bytes);
    } catch {
      decodedText = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
    }
    if (mime === 'text/html') htmlBody = htmlBody || decodedText;
    else textBody = textBody || decodedText;
  };

  processPart(headers, bodyText);

  return {
    subject,
    from,
    to,
    replyTo,
    date,
    replyToMismatch,
    auth,
    receivedHops,
    headers,
    textBody,
    htmlBody,
    attachments,
  };
}
