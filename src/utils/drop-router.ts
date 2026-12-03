/**
 * "Solte qualquer coisa": reconhece texto colado e entrega o arquivo solto na página
 * inicial para a ferramenta que for aberta em seguida (tudo em memória, nada sai do aparelho).
 */

export interface TextGuess {
  /** Rótulo curto do que parece ser. */
  label: string;
  /** Ferramentas indicadas, da melhor para a pior. */
  toolIds: string[];
  /** Nome e tipo para transformar o texto em arquivo e entregar à ferramenta. */
  fileName: string;
  mime: string;
}

function looksLikeCsv(lines: string[]): string | null {
  if (lines.length < 2) return null;
  for (const d of ['\t', ';', ',', '|']) {
    const counts = lines.slice(0, 20).map((l) => l.split(d).length - 1);
    if (counts[0] > 0 && counts.every((c) => c === counts[0])) return d;
  }
  return null;
}

/** Adivinha o tipo de um texto colado e indica ferramentas. */
export function classifyText(raw: string): TextGuess {
  const text = raw.trim();
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const single = lines.length === 1;
  const txt = (label: string, toolIds: string[], ext = 'txt', mime = 'text/plain'): TextGuess => ({ label, toolIds, fileName: `colado.${ext}`, mime });

  if (!text) return txt('Texto vazio', ['text-analyzer']);
  if (single && /^eyJ[\w-]+\.[\w-]+\.[\w-]*$/.test(text)) return txt('Token JWT', ['jwt-decoder']);
  if (/^curl\s/i.test(text)) return txt('Comando cURL', ['curl-converter']);
  if (single && /^https?:\/\/\S+$/i.test(text)) return txt('Endereço (URL)', ['url-analyzer', 'qr-generator', 'base64-url-tool']);
  if (/^[[{]/.test(text)) {
    try {
      JSON.parse(text);
      return txt('JSON', ['json-yaml-formatter', 'json-studio', 'csv-json-converter'], 'json', 'application/json');
    } catch {
      /* não é JSON válido */
    }
  }
  if (/^(<\?xml[^>]*>\s*)?<svg[\s>]/i.test(text)) return txt('Imagem SVG', ['svg-inspector', 'svg-to-image'], 'svg', 'image/svg+xml');
  if (/^<\?xml/i.test(text)) return txt('XML', ['xml-formatter'], 'xml', 'application/xml');
  if (/<(!doctype html|html|body|head|div|p|h[1-6]|table|ul|ol|span|a)\b[^>]*>/i.test(text)) {
    return txt('HTML', ['markdown-tools', 'html-to-pdf', 'code-formatter', 'web-playground'], 'html', 'text/html');
  }
  if (single && /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.test(text) && /[a-f]|#/i.test(text)) return txt('Cor', ['color-converter', 'palette-generator']);
  if (single && /^(\S+\s+){4}\S+$/.test(text) && /^[\d*/,\-?LW#\sA-Z]+$/i.test(text) && /\*|\//.test(text)) return txt('Expressão cron', ['cron-helper']);
  if (/^\s*(select|insert\s+into|update|delete\s+from|create\s+table|with)\b/i.test(text)) return txt('SQL', ['sql-formatter'], 'sql', 'application/sql');
  const delim = looksLikeCsv(lines);
  if (delim) return txt(delim === '\t' ? 'Tabela (TSV)' : 'Tabela (CSV)', ['csv-studio', 'csv-json-converter', 'tsv-csv-converter'], delim === '\t' ? 'tsv' : 'csv', 'text/csv');
  if (/^(#{1,6}\s|[-*+]\s|\d+\.\s|>\s|```)/m.test(text) || /\[[^\]]+\]\([^)]+\)/.test(text)) {
    return txt('Markdown', ['markdown-editor', 'markdown-tools', 'markdown-to-pdf'], 'md', 'text/markdown');
  }
  if (single && text.length >= 24 && /^[A-Za-z0-9+/_-]+={0,2}$/.test(text)) return txt('Base64 ou código', ['base64-url-tool', 'encoders', 'hash-generator']);
  return txt('Texto', ['text-analyzer', 'text-transforms', 'text-redactor']);
}

// ---------------------------------------------------------------------------
// Entrega para a próxima ferramenta

let pending: { files: File[]; at: number } | null = null;
const MAX_AGE_MS = 60_000;

/** Guarda os arquivos para a ferramenta que for aberta em seguida. */
export function setPendingFiles(files: File[]): void {
  pending = files.length ? { files, at: Date.now() } : null;
}

export function hasPendingFiles(): boolean {
  return pending !== null && Date.now() - pending.at < MAX_AGE_MS;
}

/** O arquivo combina com o atributo accept de um input? ("image/*,.pdf"). */
export function matchesAccept(file: { name: string; type: string }, accept?: string): boolean {
  if (!accept || !accept.trim()) return true;
  const name = file.name.toLowerCase();
  const type = (file.type || '').toLowerCase();
  return accept
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .some((a) => {
      if (a.startsWith('.')) return name.endsWith(a);
      if (a.endsWith('/*')) return type.startsWith(a.slice(0, -1));
      return type === a;
    });
}

/**
 * Entrega os arquivos guardados, se ainda forem recentes e compatíveis com o campo.
 * Só entrega uma vez: depois disso a fila fica vazia.
 */
export function takePendingFiles(accept?: string, multiple = true): File[] | null {
  if (!pending) return null;
  if (Date.now() - pending.at >= MAX_AGE_MS) {
    pending = null;
    return null;
  }
  const ok = pending.files.filter((f) => matchesAccept(f, accept));
  if (!ok.length) return null;
  pending = null;
  return multiple ? ok : ok.slice(0, 1);
}

/** Nomes dos arquivos guardados, sem consumir (para a ferramenta escolher a aba certa). */
export function peekPendingNames(): string[] {
  return hasPendingFiles() ? pending!.files.map((f) => f.name) : [];
}

/** Descarta o que ficou guardado (ex.: ao voltar para a página inicial). */
export function clearPendingFiles(): void {
  pending = null;
}
