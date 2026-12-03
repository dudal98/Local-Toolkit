/**
 * Ferramentas de Markdown: HTML → Markdown, sumário (TOC), extração de links e formatação.
 * O HTML é lido com DOMParser (não é renderizado nem executado); o resto é texto puro.
 */
import { marked, type Token, type Tokens } from 'marked';

// ---------------------------------------------------------------------------
// HTML → Markdown

export interface HtmlToMdOptions {
  /** '-' ou '*' para listas não ordenadas. */
  bullet: '-' | '*';
  /** Mantém tabelas como tabelas GFM (senão vira texto). */
  tables: boolean;
  /** Mantém imagens. */
  images: boolean;
}

export const DEFAULT_HTML_TO_MD: HtmlToMdOptions = { bullet: '-', tables: true, images: true };

const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'IFRAME', 'OBJECT', 'EMBED', 'HEAD', 'SVG', 'CANVAS', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'FORM']);
const BLOCK = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'MAIN', 'HEADER', 'FOOTER', 'NAV', 'ASIDE', 'FIGURE', 'FIGCAPTION', 'ADDRESS', 'DETAILS', 'SUMMARY', 'DL', 'DT', 'DD', 'CENTER']);

const ELEMENT = 1;
const TEXT = 3;

/** Escapa caracteres que mudariam o sentido do texto em Markdown. */
function escapeText(t: string): string {
  return t.replace(/([\\`*_[\]<>|])/g, '\\$1').replace(/^(\s*)([#>+-])(\s)/gm, '$1\\$2$3').replace(/^(\s*)(\d+)\.(\s)/gm, '$1$2\\.$3');
}

function collapse(t: string): string {
  return t.replace(/[ \t\r\n\f]+/g, ' ');
}

function wrapInline(inner: string, mark: string): string {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(inner)!;
  if (!m[2]) return inner;
  return `${m[1]}${mark}${m[2]}${mark}${m[3]}`;
}

function codeSpan(text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((s) => s.length));
  const fence = '`'.repeat(longest + 1);
  const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
  return `${fence}${pad}${text}${pad}${fence}`;
}

function attr(el: Element, name: string): string {
  return (el.getAttribute(name) ?? '').trim();
}

function linkTarget(href: string, title: string): string {
  const url = /[\s()]/.test(href) ? `<${href}>` : href;
  return title ? `${url} "${title.replace(/"/g, '\\"')}"` : url;
}

/** Converte um nó DOM (já parseado) em Markdown. */
export function domToMarkdown(root: Node, o: HtmlToMdOptions = DEFAULT_HTML_TO_MD): string {
  const inline = (node: Node): string => {
    let out = '';
    node.childNodes.forEach((c) => {
      out += convert(c, 0);
    });
    return out;
  };

  const blockChildren = (node: Node, depth: number): string => {
    let out = '';
    node.childNodes.forEach((c) => {
      out += convert(c, depth);
    });
    return out;
  };

  const list = (el: Element, depth: number): string => {
    const ordered = el.tagName === 'OL';
    let n = Number(el.getAttribute('start') ?? '1') || 1;
    const items: string[] = [];
    for (const li of Array.from(el.children)) {
      if (li.tagName !== 'LI') continue;
      const marker = ordered ? `${n++}.` : o.bullet;
      const box = li.querySelector(':scope > input[type="checkbox"]');
      const task = box ? (box.hasAttribute('checked') ? '[x] ' : '[ ] ') : '';
      // Item "apertado" (sem <p>) não ganha linhas em branco antes de sublistas.
      const loose = Array.from(li.children).some((c) => c.tagName === 'P');
      const body = blockChildren(li, depth + 1)
        .replace(/^\n+|\n+$/g, '')
        .replace(loose ? /\n{3,}/g : /\n{2,}/g, loose ? '\n\n' : '\n');
      const indent = ' '.repeat(marker.length + 1);
      const lines = body.split('\n').map((l, i) => (i === 0 ? l : l ? indent + l : l));
      const text = lines.join('\n');
      items.push(`${marker} ${task}${task ? text.trimStart() : text}`.trimEnd());
    }
    return `\n\n${items.join('\n')}\n\n`;
  };

  const table = (el: Element): string => {
    const rows = Array.from(el.querySelectorAll('tr'));
    if (!rows.length) return '';
    const cells = rows.map((r) => Array.from(r.children).map((c) => collapse(inline(c)).trim() || ' '));
    const width = Math.max(...cells.map((r) => r.length));
    const norm = cells.map((r) => [...r, ...Array(width - r.length).fill(' ')]);
    const head = norm[0];
    const body = norm.slice(1);
    const line = (r: string[]) => `| ${r.join(' | ')} |`;
    return `\n\n${[line(head), line(head.map(() => '---')), ...body.map(line)].join('\n')}\n\n`;
  };

  const convert = (node: Node, depth: number): string => {
    if (node.nodeType === TEXT) {
      const parentPre = (node.parentElement?.closest('pre') ?? null) !== null;
      if (parentPre) return node.textContent ?? '';
      return escapeText(collapse(node.textContent ?? ''));
    }
    if (node.nodeType !== ELEMENT) return '';
    const el = node as Element;
    const tag = el.tagName.toUpperCase();
    if (SKIP.has(tag)) return '';
    if ((el as HTMLElement).hidden || attr(el, 'aria-hidden') === 'true') return '';

    switch (tag) {
      case 'H1':
      case 'H2':
      case 'H3':
      case 'H4':
      case 'H5':
      case 'H6': {
        const text = collapse(inline(el)).trim();
        return text ? `\n\n${'#'.repeat(Number(tag[1]))} ${text}\n\n` : '';
      }
      case 'BR':
        return '  \n';
      case 'HR':
        return '\n\n---\n\n';
      case 'STRONG':
      case 'B':
        return wrapInline(inline(el), '**');
      case 'EM':
      case 'I':
        return wrapInline(inline(el), '_');
      case 'DEL':
      case 'S':
      case 'STRIKE':
        return wrapInline(inline(el), '~~');
      case 'CODE':
        return codeSpan(el.textContent ?? '');
      case 'PRE': {
        const code = el.querySelector('code');
        const cls = (code ?? el).getAttribute('class') ?? '';
        const lang = /(?:lang|language)-([\w+#-]+)/.exec(cls)?.[1] ?? '';
        const text = (el.textContent ?? '').replace(/\n$/, '');
        const longest = Math.max(2, ...(text.match(/`{3,}/g) ?? []).map((s) => s.length));
        const fence = '`'.repeat(longest + 1);
        return `\n\n${fence}${lang}\n${text}\n${fence}\n\n`;
      }
      case 'A': {
        const href = attr(el, 'href');
        const text = inline(el).trim();
        if (!href || href.toLowerCase().startsWith('javascript:')) return text;
        if (!text) return '';
        if (text === href && /^https?:\/\//i.test(href)) return `<${href}>`;
        return `[${text}](${linkTarget(href, attr(el, 'title'))})`;
      }
      case 'IMG': {
        if (!o.images) return '';
        const src = attr(el, 'src');
        if (!src) return '';
        return `![${attr(el, 'alt').replace(/[[\]]/g, '')}](${linkTarget(src, attr(el, 'title'))})`;
      }
      case 'UL':
      case 'OL':
        return list(el, depth);
      case 'BLOCKQUOTE': {
        const body = blockChildren(el, depth).trim().replace(/\n{3,}/g, '\n\n');
        return `\n\n${body
          .split('\n')
          .map((l) => (l ? `> ${l}` : '>'))
          .join('\n')}\n\n`;
      }
      case 'TABLE':
        return o.tables ? table(el) : `\n\n${blockChildren(el, depth)}\n\n`;
      case 'TR':
        return `${blockChildren(el, depth)}\n`;
      case 'TD':
      case 'TH':
        return `${inline(el)} `;
      default:
        if (BLOCK.has(tag)) return `\n\n${blockChildren(el, depth)}\n\n`;
        return blockChildren(el, depth);
    }
  };

  return tidyMarkdown(convert(root, 0));
}

/** Limpa a saída: espaços nas pontas das linhas e linhas em branco repetidas, fora de blocos de código. */
function tidyMarkdown(md: string): string {
  const lines = md.split('\n');
  const out: string[] = [];
  let fence: string | null = null;
  for (const raw of lines) {
    const f = /^\s*(`{3,}|~{3,})/.exec(raw);
    if (fence) {
      out.push(raw);
      if (f && f[1][0] === fence[0] && f[1].length >= fence.length && raw.trim() === f[1]) fence = null;
      continue;
    }
    if (f) fence = f[1];
    // Mantém a quebra dura ("  " no fim) só quando há texto antes.
    const hard = / {2}$/.test(raw) && raw.trim() !== '';
    let line = raw.replace(/^[ \t]+(?=\S)/, (m) => (/^\s*([-*+]|\d+\.)\s|^\s*>/.test(raw) || m.length >= 2 ? m : '')).trimEnd();
    if (hard) line += '  ';
    if (line.trim() === '' && (out.length === 0 || out[out.length - 1] === '')) continue;
    out.push(line.trim() === '' ? '' : line);
  }
  while (out.length && out[out.length - 1] === '') out.pop();
  return out.join('\n') + '\n';
}

/** Atalho para o navegador: recebe o texto HTML e usa DOMParser. */
export function htmlToMarkdown(html: string, o: HtmlToMdOptions = DEFAULT_HTML_TO_MD, parser?: DOMParser): string {
  const p = parser ?? new DOMParser();
  const doc = p.parseFromString(html, 'text/html');
  return domToMarkdown(doc.body, o);
}

// ---------------------------------------------------------------------------
// Títulos, âncoras e sumário

export interface Heading {
  depth: number;
  text: string;
  slug: string;
}

/** Texto visível de um título (sem marcação de ênfase, links e código). */
function plainInline(tokens: Token[] | undefined, fallback: string): string {
  if (!tokens) return fallback;
  return tokens
    .map((t) => {
      if ('tokens' in t && t.tokens) return plainInline(t.tokens, (t as Tokens.Generic).text ?? '');
      if (t.type === 'codespan') return (t as Tokens.Codespan).text;
      if (t.type === 'image') return (t as Tokens.Image).text;
      if (t.type === 'escape') return (t as Tokens.Escape).text;
      if (t.type === 'html') return '';
      return (t as Tokens.Generic).text ?? t.raw;
    })
    .join('');
}

/** Âncora no estilo do GitHub: minúsculas, sem pontuação, espaços viram hífen; repetidas ganham -1, -2… */
export function slugify(text: string, used?: Map<string, number>): string {
  const base = text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, '')
    .replace(/\s/g, '-');
  if (!used) return base;
  const n = used.get(base);
  if (n === undefined) {
    used.set(base, 0);
    return base;
  }
  let next = n + 1;
  while (used.has(`${base}-${next}`)) next++;
  used.set(base, next);
  used.set(`${base}-${next}`, 0);
  return `${base}-${next}`;
}

export function extractHeadings(md: string): Heading[] {
  const used = new Map<string, number>();
  const out: Heading[] = [];
  for (const t of marked.lexer(md, { gfm: true })) {
    if (t.type !== 'heading') continue;
    const h = t as Tokens.Heading;
    const text = plainInline(h.tokens, h.text).trim();
    out.push({ depth: h.depth, text, slug: slugify(text, used) });
  }
  return out;
}

export interface TocOptions {
  minLevel: number;
  maxLevel: number;
  ordered: boolean;
  links: boolean;
  /** Ignora o primeiro H1 (normalmente o título do documento). */
  skipTitle: boolean;
}

export const DEFAULT_TOC: TocOptions = { minLevel: 2, maxLevel: 3, ordered: false, links: true, skipTitle: true };

export const TOC_START = '<!-- toc -->';
export const TOC_END = '<!-- tocstop -->';

export function buildToc(headings: readonly Heading[], o: TocOptions = DEFAULT_TOC): string {
  let list = headings.filter((h) => h.depth >= o.minLevel && h.depth <= o.maxLevel);
  if (o.skipTitle && list[0]?.depth === 1 && headings.filter((h) => h.depth === 1).length === 1) list = list.slice(1);
  if (!list.length) return '';
  const top = Math.min(...list.map((h) => h.depth));
  const counters: number[] = [];
  return list
    .map((h) => {
      const level = h.depth - top;
      counters.length = level + 1;
      counters[level] = (counters[level] ?? 0) + 1;
      const marker = o.ordered ? `${counters[level]}.` : '-';
      const label = h.text.replace(/([[\]])/g, '\\$1');
      return `${'   '.repeat(level)}${marker} ${o.links ? `[${label}](#${h.slug})` : label}`;
    })
    .join('\n');
}

/**
 * Coloca o sumário no documento: troca o que estiver entre os marcadores &lt;!-- toc --&gt;,
 * ou insere depois do primeiro H1 (ou no topo).
 */
export function insertToc(md: string, toc: string): string {
  const block = `${TOC_START}\n\n${toc}\n\n${TOC_END}`;
  const start = md.indexOf(TOC_START);
  if (start >= 0) {
    const end = md.indexOf(TOC_END, start);
    if (end >= 0) return md.slice(0, start) + block + md.slice(end + TOC_END.length);
    return md.slice(0, start) + block + md.slice(start + TOC_START.length);
  }
  const lines = md.split('\n');
  let fence = false;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*(`{3,}|~{3,})/.test(lines[i])) fence = !fence;
    if (!fence && /^#\s/.test(lines[i])) {
      return [...lines.slice(0, i + 1), '', block, '', ...lines.slice(i + 1).join('\n').replace(/^\n+/, '').split('\n')].join('\n');
    }
  }
  return `${block}\n\n${md}`;
}

// ---------------------------------------------------------------------------
// Links e imagens

export type LinkKind = 'link' | 'imagem' | 'referência' | 'automático';
export type LinkTarget = 'externo' | 'âncora' | 'relativo' | 'e-mail' | 'outro';

export interface MdLink {
  kind: LinkKind;
  text: string;
  url: string;
  title: string;
  target: LinkTarget;
  /** Para âncoras (#…): se existe um título com essa âncora. */
  anchorOk?: boolean;
}

export function classifyUrl(url: string): LinkTarget {
  if (url.startsWith('#')) return 'âncora';
  if (/^mailto:/i.test(url)) return 'e-mail';
  if (/^(https?:)?\/\//i.test(url)) return 'externo';
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return 'outro';
  return 'relativo';
}

export function extractLinks(md: string): MdLink[] {
  const tokens = marked.lexer(md, { gfm: true });
  const slugs = new Set(extractHeadings(md).map((h) => h.slug));
  const out: MdLink[] = [];
  const push = (kind: LinkKind, text: string, url: string, title: string) => {
    const target = classifyUrl(url);
    let anchorOk: boolean | undefined;
    if (target === 'âncora') {
      let frag = url.slice(1);
      try {
        frag = decodeURIComponent(frag);
      } catch {
        /* mantém como está */
      }
      anchorOk = slugs.has(frag.toLowerCase());
    }
    out.push({ kind, text, url, title, target, anchorOk });
  };
  const walk = (list: Token[] | undefined) => {
    for (const t of list ?? []) {
      if (t.type === 'link') {
        const l = t as Tokens.Link;
        const isAuto = l.raw === l.href || l.raw === `<${l.href}>` || /^https?:\/\/\S+$/.test(l.raw) || /^<.*>$/.test(l.raw);
        push(isAuto ? 'automático' : 'link', plainInline(l.tokens, l.text).trim(), l.href, l.title ?? '');
        continue;
      }
      if (t.type === 'image') {
        const i = t as Tokens.Image;
        push('imagem', i.text, i.href, i.title ?? '');
        continue;
      }
      const g = t as Tokens.Generic;
      if (g.tokens) walk(g.tokens);
      if (t.type === 'list') walk((t as Tokens.List).items as unknown as Token[]);
      if (t.type === 'table') {
        const tb = t as Tokens.Table;
        for (const cell of tb.header) walk(cell.tokens);
        for (const row of tb.rows) for (const cell of row) walk(cell.tokens);
      }
    }
  };
  walk(tokens);
  // Definições de referência ([id]: url) que não foram usadas também aparecem.
  const used = new Set(out.map((l) => l.url));
  for (const [id, def] of Object.entries(tokens.links ?? {})) {
    if (!used.has(def.href)) push('referência', id, def.href, def.title ?? '');
  }
  return out;
}

export function linksToCsv(links: readonly MdLink[]): string {
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return ['tipo,texto,url,titulo,destino', ...links.map((l) => [l.kind, l.text, l.url, l.title, l.target].map(esc).join(','))].join('\n');
}

// ---------------------------------------------------------------------------
// Formatador

export interface FormatOptions {
  /** Converte títulos sublinhados (=== e ---) em títulos com #. */
  atxHeadings: boolean;
  bullet: '-' | '*' | '+';
  /** Renumera listas ordenadas a partir do primeiro número. */
  renumber: boolean;
  /** Troca __negrito__ por **negrito** e *itálico* por _itálico_. */
  emphasis: boolean;
  /** Alinha as colunas das tabelas. */
  alignTables: boolean;
  /** Tamanho da indentação das listas aninhadas (2 ou 4). */
  listIndent: 2 | 4;
}

export const DEFAULT_FORMAT: FormatOptions = { atxHeadings: true, bullet: '-', renumber: true, emphasis: true, alignTables: true, listIndent: 2 };

/** Largura visual aproximada (acentos combinantes não contam). */
const visualWidth = (s: string) => [...s.normalize('NFC')].length;

function splitRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells: string[] = [];
  let cur = '';
  let code = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\\' && s[i + 1] === '|') {
      cur += '\\|';
      i++;
      continue;
    }
    if (ch === '`') code = !code;
    if (ch === '|' && !code) {
      cells.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

const isDelimiterRow = (line: string) => /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/.test(line) && line.includes('-');

export function formatTable(lines: readonly string[]): string[] {
  const rows = lines.map(splitRow);
  const width = Math.max(...rows.map((r) => r.length));
  const align = rows[1].map((c) => (c.startsWith(':') && c.endsWith(':') ? 'c' : c.endsWith(':') ? 'r' : c.startsWith(':') ? 'l' : ''));
  const data = rows.map((r) => [...r, ...Array(width - r.length).fill('')]);
  const colW = Array.from({ length: width }, (_, c) => Math.max(3, ...data.filter((_, i) => i !== 1).map((r) => visualWidth(r[c]))));
  return data.map((r, i) => {
    if (i === 1) {
      return `| ${colW
        .map((w, c) => {
          const a = align[c] ?? '';
          const dashes = '-'.repeat(Math.max(1, w - (a === 'c' ? 2 : a ? 1 : 0)));
          return a === 'c' ? `:${dashes}:` : a === 'r' ? `${dashes}:` : a === 'l' ? `:${dashes}` : dashes;
        })
        .join(' | ')} |`;
    }
    return `| ${r
      .map((cell, c) => {
        const pad = colW[c] - visualWidth(cell);
        const a = align[c];
        if (a === 'r') return ' '.repeat(pad) + cell;
        if (a === 'c') return ' '.repeat(Math.floor(pad / 2)) + cell + ' '.repeat(Math.ceil(pad / 2));
        return cell + ' '.repeat(pad);
      })
      .join(' | ')} |`;
  });
}

function fixEmphasis(line: string): string {
  // Protege trechos de código em linha antes de mexer na ênfase.
  const codes: string[] = [];
  let s = line.replace(/(`+)[\s\S]*?\1/g, (m) => {
    codes.push(m);
    return `\u0000${codes.length - 1}\u0000`;
  });
  s = s.replace(/(^|[^\w_\\])__(?=\S)([^_\n]*?\S)__(?![\w_])/g, '$1**$2**');
  s = s.replace(/(^|[^\w*\\])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![\w*])/g, '$1_$2_');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => codes[Number(i)]);
}

export function formatMarkdown(md: string, o: FormatOptions = DEFAULT_FORMAT): string {
  const src = md.replace(/\r\n?/g, '\n').replace(/\t/g, '    ').split('\n');
  const out: string[] = [];
  let fence: string | null = null;
  // Contadores de listas ordenadas por indentação.
  const ordered = new Map<number, number>();
  // Indentação original → nível, para normalizar listas aninhadas.
  let listStack: number[] = [];

  const blankBefore = () => {
    if (out.length && out[out.length - 1] !== '') out.push('');
  };

  for (let i = 0; i < src.length; i++) {
    const raw = src[i];
    // Quebra dura ("  " no fim) só faz sentido se a próxima linha tiver texto.
    const keepHard = raw.trim() !== '' && (src[i + 1] ?? '').trim() !== '';
    const line = raw.replace(/\s+$/, (m) => (/^ {2,}$/.test(m) && keepHard ? '  ' : ''));

    if (fence) {
      out.push(raw.replace(/\s+$/, ''));
      const f = /^\s*(`{3,}|~{3,})\s*$/.exec(raw);
      if (f && f[1][0] === fence[0] && f[1].length >= fence.length) {
        fence = null;
        out.push('');
      }
      continue;
    }
    const open = /^(\s*)(`{3,}|~{3,})(.*)$/.exec(line);
    if (open) {
      blankBefore();
      fence = open[2];
      out.push(`${open[1]}${open[2]}${open[3].trim()}`);
      continue;
    }

    if (line.trim() === '') {
      if (out.length && out[out.length - 1] !== '') out.push('');
      ordered.clear();
      listStack = [];
      continue;
    }

    // Títulos sublinhados (setext).
    const next = src[i + 1] ?? '';
    const startsBlock = out.length === 0 || out[out.length - 1] === '';
    if (o.atxHeadings && startsBlock && !/^\s*([-*+>#]|\d+[.)])/.test(line) && !line.includes('|') && /^\s{0,3}(=+|-+)\s*$/.test(next)) {
      out.push(`${next.trim().startsWith('=') ? '#' : '##'} ${line.trim()}`);
      out.push('');
      i++;
      continue;
    }

    // Títulos ATX: um espaço depois de #, sem # no fim.
    const atx = /^\s{0,3}(#{1,6})(?:\s+(.*?))?(?:\s+#+)?\s*$/.exec(line);
    if (atx) {
      blankBefore();
      out.push(`${atx[1]} ${(atx[2] ?? '').trim()}`.trimEnd());
      out.push('');
      continue;
    }

    // Tabelas: cabeçalho + linha de alinhamento + linhas seguintes.
    if (o.alignTables && line.includes('|') && isDelimiterRow(next)) {
      const block = [line, next];
      let j = i + 2;
      while (j < src.length && src[j].trim() && src[j].includes('|')) block.push(src[j++]);
      blankBefore();
      out.push(...formatTable(block));
      out.push('');
      i = j - 1;
      continue;
    }

    // Linhas horizontais.
    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) {
      blankBefore();
      out.push('---');
      out.push('');
      continue;
    }

    // Itens de lista.
    const item = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (item) {
      const indent = item[1].length;
      while (listStack.length && listStack[listStack.length - 1] > indent) listStack.pop();
      if (!listStack.length || listStack[listStack.length - 1] < indent) listStack.push(indent);
      const level = listStack.length - 1;
      for (const k of [...ordered.keys()]) if (k > level) ordered.delete(k);
      let marker = item[2];
      if (/\d/.test(marker)) {
        const start = Number.parseInt(marker, 10);
        const n = o.renumber ? (ordered.has(level) ? ordered.get(level)! + 1 : start) : start;
        ordered.set(level, n);
        marker = `${n}${marker.endsWith(')') ? ')' : '.'}`;
      } else {
        marker = o.bullet;
        ordered.delete(level);
      }
      const text = o.emphasis ? fixEmphasis(item[3]) : item[3];
      out.push(`${' '.repeat(level * o.listIndent)}${marker} ${text}`);
      continue;
    }

    const body = o.emphasis && !line.trimStart().startsWith('<') ? fixEmphasis(line) : line;
    // Parágrafos e citações: tira indentação acidental de até 3 espaços.
    out.push(listStack.length ? body : body.replace(/^ {1,3}(?=\S)/, ''));
  }
  while (out.length && out[out.length - 1] === '') out.pop();
  return out.join('\n') + '\n';
}
