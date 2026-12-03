// Formatação e minificação de CSS e HTML em TypeScript puro.

// ---------------------------------------------------------------------------
// CSS

interface CssToken {
  kind: 'comment' | 'string' | 'text';
  value: string;
}

function tokenizeCss(css: string): CssToken[] {
  const out: CssToken[] = [];
  let i = 0;
  let text = '';
  const flush = () => {
    if (text) out.push({ kind: 'text', value: text });
    text = '';
  };
  while (i < css.length) {
    const ch = css[i];
    if (ch === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      const stop = end < 0 ? css.length : end + 2;
      flush();
      out.push({ kind: 'comment', value: css.slice(i, stop) });
      i = stop;
    } else if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < css.length && css[j] !== ch) {
        if (css[j] === '\\') j++;
        if (css[j] === '\n') break;
        j++;
      }
      flush();
      out.push({ kind: 'string', value: css.slice(i, Math.min(css.length, j + 1)) });
      i = j + 1;
    } else {
      text += ch;
      i++;
    }
  }
  flush();
  return out;
}

/** Minifica CSS: tira comentários (menos /*! … *\/), espaços e o último ";" de cada bloco. */
export function minifyCss(css: string): string {
  let out = '';
  for (const t of tokenizeCss(css)) {
    if (t.kind === 'comment') {
      if (t.value.startsWith('/*!')) out += t.value;
      continue;
    }
    if (t.kind === 'string') {
      out += t.value;
      continue;
    }
    out += t.value
      .replace(/\s+/g, ' ')
      .replace(/\s*([{};,>~])\s*/g, '$1')
      // Só tira o espaço depois de ":"; antes dele pode ser seletor ("a :hover" ≠ "a:hover").
      .replace(/:\s+/g, ':');
  }
  return out
    .replace(/;}/g, '}')
    // Espaço antes de ":" só some quando é nome de propriedade logo após "{" ou ";".
    .replace(/([{;][\w-]+)\s+:/g, '$1:')
    .replace(/\s*!important/g, '!important')
    .trim();
}

/** Formata CSS com recuo, uma declaração por linha e uma linha em branco entre regras. */
export function formatCss(css: string, indentSize = 2): string {
  const pad = (n: number) => ' '.repeat(indentSize * Math.max(0, n));
  let depth = 0;
  let parens = 0;
  let line = '';
  const lines: string[] = [];
  const push = () => {
    const t = line.trim();
    if (t) lines.push(pad(depth) + t);
    line = '';
  };
  for (const t of tokenizeCss(css)) {
    if (t.kind === 'comment') {
      push();
      lines.push(pad(depth) + t.value.trim());
      continue;
    }
    if (t.kind === 'string') {
      line += t.value;
      continue;
    }
    for (const ch of t.value) {
      if (ch === '(') parens++;
      if (ch === ')') parens = Math.max(0, parens - 1);
      if (parens > 0) {
        line += ch;
        continue;
      }
      if (ch === '{') {
        line = `${line.trim().replace(/\s*,\s*/g, `,\n${pad(depth)}`).replace(/\s+/g, (m) => (m.includes('\n') ? m : ' '))} {`;
        push();
        depth++;
      } else if (ch === '}') {
        // Última declaração sem ";" ganha o ";" e o espaço depois de ":".
        if (line.trim()) line = `${line.trim().replace(/\s*:\s*/, ': ').replace(/\s+/g, ' ')};`;
        push();
        depth = Math.max(0, depth - 1);
        lines.push(`${pad(depth)}}`);
        if (depth === 0) lines.push('');
      } else if (ch === ';') {
        line = `${line.trim().replace(/\s*:\s*/, ': ').replace(/\s+/g, ' ')};`;
        push();
      } else if (ch === '\n' || ch === '\r' || ch === '\t') {
        line += ' ';
      } else {
        line += ch;
      }
    }
  }
  push();
  return lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .concat('\n');
}

// ---------------------------------------------------------------------------
// HTML

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style', 'pre', 'textarea']);
const INLINE = new Set(['a', 'abbr', 'b', 'bdi', 'bdo', 'br', 'cite', 'code', 'data', 'dfn', 'em', 'i', 'img', 'kbd', 'label', 'mark', 'q', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'var', 'wbr', 'button', 'input', 'select', 'textarea']);

const AUTO_CLOSE: Record<string, Set<string>> = {
  li: new Set(['li']),
  p: new Set(['p']),
  dt: new Set(['dt', 'dd']),
  dd: new Set(['dt', 'dd']),
  tr: new Set(['tr', 'td', 'th']),
  td: new Set(['td', 'th']),
  th: new Set(['td', 'th']),
  option: new Set(['option']),
};
const BLOCK = new Set(['address', 'article', 'aside', 'blockquote', 'div', 'dl', 'fieldset', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'main', 'nav', 'ol', 'pre', 'section', 'table', 'ul']);

type HtmlNode =
  | { type: 'element'; name: string; open: string; children: HtmlNode[]; raw?: string; closed: boolean }
  | { type: 'text'; value: string }
  | { type: 'comment'; value: string }
  | { type: 'doctype'; value: string };

function parseHtml(html: string): HtmlNode[] {
  const root: HtmlNode = { type: 'element', name: '#root', open: '', children: [], closed: true };
  const stack: Array<Extract<HtmlNode, { type: 'element' }>> = [root];
  const top = () => stack[stack.length - 1];
  let i = 0;
  while (i < html.length) {
    if (html.startsWith('<!--', i)) {
      const end = html.indexOf('-->', i + 4);
      const stop = end < 0 ? html.length : end + 3;
      top().children.push({ type: 'comment', value: html.slice(i, stop) });
      i = stop;
    } else if (/^<!doctype/i.test(html.slice(i, i + 9))) {
      const end = html.indexOf('>', i);
      const stop = end < 0 ? html.length : end + 1;
      top().children.push({ type: 'doctype', value: html.slice(i, stop) });
      i = stop;
    } else if (html[i] === '<' && html[i + 1] === '/') {
      const end = html.indexOf('>', i);
      const name = html
        .slice(i + 2, end < 0 ? html.length : end)
        .trim()
        .toLowerCase();
      i = end < 0 ? html.length : end + 1;
      const idx = stack.map((n) => n.name).lastIndexOf(name);
      if (idx > 0) stack.length = idx; // fecha também os filhos que ficaram abertos
    } else if (html[i] === '<' && /[a-zA-Z]/.test(html[i + 1] ?? '')) {
      // Procura o ">" que fecha a tag, respeitando aspas nos atributos.
      let j = i + 1;
      let quote = '';
      while (j < html.length) {
        const c = html[j];
        if (quote) {
          if (c === quote) quote = '';
        } else if (c === '"' || c === "'") quote = c;
        else if (c === '>') break;
        j++;
      }
      const open = html.slice(i, j + 1);
      const name = /^<([a-zA-Z][\w:-]*)/.exec(open)![1].toLowerCase();
      i = j + 1;
      // Fechamentos implícitos do HTML: <li> fecha o <li> anterior, um bloco fecha o <p> aberto etc.
      const closes = AUTO_CLOSE[name];
      if (closes && closes.has(top().name) && stack.length > 1) stack.pop();
      else if (BLOCK.has(name) && top().name === 'p' && stack.length > 1) stack.pop();
      const el: Extract<HtmlNode, { type: 'element' }> = { type: 'element', name, open: normalizeTag(open), children: [], closed: true };
      top().children.push(el);
      if (VOID.has(name) || open.endsWith('/>')) continue;
      if (RAW.has(name)) {
        const close = html.toLowerCase().indexOf(`</${name}`, i);
        const stop = close < 0 ? html.length : close;
        el.raw = html.slice(i, stop);
        const gt = close < 0 ? html.length : html.indexOf('>', close);
        i = gt < 0 ? html.length : gt + 1;
        continue;
      }
      stack.push(el);
    } else {
      const next = html.indexOf('<', i + 1);
      const stop = next < 0 ? html.length : next;
      top().children.push({ type: 'text', value: html.slice(i, stop) });
      i = stop;
    }
  }
  return root.children;
}

/** Normaliza espaços dentro da tag sem mexer no conteúdo entre aspas. */
function normalizeTag(tag: string): string {
  let out = '';
  let quote = '';
  for (const c of tag) {
    if (quote) {
      out += c;
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") {
      quote = c;
      out += c;
    } else if (/\s/.test(c)) {
      if (!out.endsWith(' ')) out += ' ';
    } else out += c;
  }
  return out.replace(/\s+(\/?>)$/, '$1').replace(/\s*=\s*/g, '=');
}

const isInlineNode = (n: HtmlNode) => n.type === 'text' || (n.type === 'element' && INLINE.has(n.name) && n.children.every(isInlineNode));

function inlineText(nodes: HtmlNode[]): string {
  return nodes
    .map((n) => {
      if (n.type === 'text') return n.value.replace(/\s+/g, ' ');
      if (n.type === 'element') return VOID.has(n.name) ? n.open : `${n.open}${n.raw ?? inlineText(n.children)}</${n.name}>`;
      return n.value;
    })
    .join('');
}

/** Formata HTML: um bloco por linha, recuo por nível; trechos só com texto e elementos inline ficam numa linha. */
export function formatHtml(html: string, indentSize = 2, maxInline = 100): string {
  const pad = (n: number) => ' '.repeat(indentSize * n);
  const lines: string[] = [];
  const walk = (nodes: HtmlNode[], depth: number) => {
    for (const n of nodes) {
      if (n.type === 'text') {
        const t = n.value.replace(/\s+/g, ' ').trim();
        if (t) lines.push(pad(depth) + t);
      } else if (n.type === 'comment' || n.type === 'doctype') {
        lines.push(pad(depth) + n.value.trim());
      } else if (VOID.has(n.name)) {
        lines.push(pad(depth) + n.open);
      } else if (n.raw !== undefined) {
        if (n.name === 'pre' || n.name === 'textarea') {
          lines.push(`${pad(depth)}${n.open}${n.raw}</${n.name}>`);
        } else {
          const body = n.name === 'style' && n.raw.trim() ? formatCss(n.raw, indentSize).trimEnd() : n.raw.replace(/^\s*\n|\s+$/g, '');
          if (!body.trim()) lines.push(`${pad(depth)}${n.open}</${n.name}>`);
          else {
            const rawLines = body.split('\n');
            const minIndent = Math.min(...rawLines.filter((l) => l.trim()).map((l) => /^\s*/.exec(l)![0].length));
            lines.push(pad(depth) + n.open);
            for (const l of rawLines) lines.push(l.trim() ? pad(depth + 1) + l.slice(minIndent).trimEnd() : '');
            lines.push(`${pad(depth)}</${n.name}>`);
          }
        }
      } else {
        const inner = inlineText(n.children).trim();
        if (n.children.every(isInlineNode) && `${pad(depth)}${n.open}${inner}</${n.name}>`.length <= maxInline) {
          lines.push(`${pad(depth)}${n.open}${inner}</${n.name}>`);
        } else {
          lines.push(pad(depth) + n.open);
          walk(n.children, depth + 1);
          lines.push(`${pad(depth)}</${n.name}>`);
        }
      }
    }
  };
  walk(parseHtml(html), 0);
  return `${lines.join('\n')}\n`;
}

export interface HtmlMinifyOptions {
  removeComments: boolean;
  /** Também minifica o CSS dentro de <style>. */
  minifyStyles: boolean;
}

/** Minifica HTML de forma conservadora: preserva pre/textarea/script e um espaço entre elementos inline. */
export function minifyHtml(html: string, o: HtmlMinifyOptions = { removeComments: true, minifyStyles: true }): string {
  const out: string[] = [];
  const walk = (nodes: HtmlNode[], parentInline: boolean) => {
    nodes.forEach((n, idx) => {
      if (n.type === 'text') {
        const collapsed = n.value.replace(/\s+/g, ' ');
        if (collapsed.trim()) out.push(collapsed);
        else {
          // Espaço só entre dois vizinhos inline (ex.: <b>a</b> <i>b</i>).
          const prev = nodes[idx - 1];
          const next = nodes[idx + 1];
          if ((parentInline || (prev && isInlineNode(prev))) && next && isInlineNode(next)) out.push(' ');
        }
      } else if (n.type === 'comment') {
        if (!o.removeComments || /^<!--\[if/i.test(n.value)) out.push(n.value);
      } else if (n.type === 'doctype') {
        out.push(n.value.replace(/\s+/g, ' '));
      } else if (VOID.has(n.name)) {
        out.push(n.open);
      } else if (n.raw !== undefined) {
        const raw = n.name === 'style' && o.minifyStyles ? minifyCss(n.raw) : n.name === 'script' ? n.raw.trim() : n.raw;
        out.push(`${n.open}${raw}</${n.name}>`);
      } else {
        out.push(n.open);
        walk(n.children, INLINE.has(n.name));
        out.push(`</${n.name}>`);
      }
    });
  };
  walk(parseHtml(html), false);
  return out
    .join('')
    .replace(/>\s+$/g, '>')
    .trim();
}
