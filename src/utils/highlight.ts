// Realce de sintaxe leve, por expressões regulares, para gerar imagens de código.

export type TokenType = 'plain' | 'comment' | 'string' | 'number' | 'keyword' | 'literal' | 'function' | 'type' | 'tag' | 'attr' | 'property' | 'punctuation';

export interface Token {
  type: TokenType;
  text: string;
}

export type CodeLanguage = 'javascript' | 'typescript' | 'python' | 'css' | 'html' | 'json' | 'sql' | 'bash' | 'java' | 'csharp' | 'go' | 'rust' | 'php' | 'plain';

export const CODE_LANGUAGES: ReadonlyArray<{ id: CodeLanguage; label: string }> = [
  { id: 'javascript', label: 'JavaScript' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'python', label: 'Python' },
  { id: 'html', label: 'HTML' },
  { id: 'css', label: 'CSS' },
  { id: 'json', label: 'JSON' },
  { id: 'sql', label: 'SQL' },
  { id: 'bash', label: 'Shell' },
  { id: 'java', label: 'Java' },
  { id: 'csharp', label: 'C#' },
  { id: 'go', label: 'Go' },
  { id: 'rust', label: 'Rust' },
  { id: 'php', label: 'PHP' },
  { id: 'plain', label: 'Texto' },
];

const words = (s: string) => new Set(s.split(' '));

const KEYWORDS: Record<CodeLanguage, Set<string>> = {
  javascript: words('const let var function return if else for while do switch case break continue new class extends import from export default async await try catch finally throw typeof instanceof in of this super yield delete void static get set'),
  typescript: words('const let var function return if else for while do switch case break continue new class extends implements import from export default async await try catch finally throw typeof instanceof in of this super yield delete void static get set interface type enum namespace declare readonly private public protected abstract as keyof satisfies'),
  python: words('def return if elif else for while in not and or is class import from as with try except finally raise pass break continue lambda yield global nonlocal async await assert del match case'),
  css: words('@media @import @keyframes @font-face @supports @layer @container !important'),
  html: words(''),
  json: words(''),
  sql: words('select from where and or not insert into values update set delete create table alter drop index view join left right inner outer full on group by order having limit offset as distinct union all case when then else end primary key foreign references default null is in like between exists returning with begin commit rollback'),
  bash: words('if then else elif fi for while do done case esac in function return export local echo cd exit set unset source alias sudo'),
  java: words('public private protected class interface extends implements static final void return if else for while do switch case break continue new try catch finally throw throws import package this super abstract enum var record'),
  csharp: words('public private protected internal class interface struct static readonly void return if else for foreach while do switch case break continue new try catch finally throw using namespace this base var async await override virtual abstract sealed record get set'),
  go: words('package import func return if else for range switch case break continue go defer select chan map struct interface type var const fallthrough default'),
  rust: words('fn let mut pub use mod struct enum impl trait for in if else match loop while return break continue as where move ref self Self crate super async await dyn const static unsafe'),
  php: words('function return if else elseif foreach for while do switch case break continue new class extends implements public private protected static echo use namespace try catch throw fn match'),
  plain: words(''),
};

const LITERALS = words('true false null undefined None True False nil NaN Infinity NULL TRUE FALSE');

type Rule = [TokenType | 'ident', RegExp];

const C_COMMENTS: Rule[] = [
  ['comment', /\/\/[^\n]*/y],
  ['comment', /\/\*[\s\S]*?(?:\*\/|$)/y],
];
const STRINGS: Rule[] = [
  ['string', /"(?:[^"\\\n]|\\.)*"?/y],
  ['string', /'(?:[^'\\\n]|\\.)*'?/y],
];
const NUMBER: Rule = ['number', /\b(?:0x[\da-fA-F_]+|0b[01_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)[a-zA-Z]*\b/y];
const IDENT: Rule = ['ident', /[A-Za-z_$][\w$]*/y];
const PUNCT: Rule = ['punctuation', /[{}()[\];,.:<>=+\-*/%!&|^~?@]/y];

function rulesFor(lang: CodeLanguage): Rule[] {
  switch (lang) {
    case 'javascript':
    case 'typescript':
      return [...C_COMMENTS, ['string', /`(?:[^`\\]|\\.)*`?/y], ...STRINGS, NUMBER, IDENT, PUNCT];
    case 'python':
      return [['comment', /#[^\n]*/y], ['string', /[rbfu]{0,2}(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$))/iy], ['string', /[rbfu]{0,2}(?:"(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?)/iy], ['type', /@[\w.]+/y], NUMBER, IDENT, PUNCT];
    case 'bash':
      return [['comment', /#[^\n]*/y], ...STRINGS, ['property', /\$\{?[\w@#?$!*-]+\}?/y], ['attr', /(?<=\s)--?[\w-]+/y], NUMBER, IDENT, PUNCT];
    case 'sql':
      return [['comment', /--[^\n]*/y], ['comment', /\/\*[\s\S]*?(?:\*\/|$)/y], ...STRINGS, NUMBER, IDENT, PUNCT];
    case 'json':
      return [['property', /"(?:[^"\\\n]|\\.)*"(?=\s*:)/y], ['string', /"(?:[^"\\\n]|\\.)*"?/y], NUMBER, IDENT, PUNCT];
    case 'css':
      return [
        ['comment', /\/\*[\s\S]*?(?:\*\/|$)/y],
        ...STRINGS,
        ['keyword', /@[\w-]+|!important/y],
        ['property', /[\w-]+(?=\s*:[^{};]*[;}])/y],
        ['number', /#[\da-fA-F]{3,8}\b|-?\d*\.?\d+(?:px|em|rem|%|vh|vw|s|ms|deg|fr|ch)?/y],
        ['type', /[.#][\w-]+/y],
        ['function', /[\w-]+(?=\()/y],
        IDENT,
        PUNCT,
      ];
    case 'php':
      return [...C_COMMENTS, ['comment', /#[^\n]*/y], ...STRINGS, ['property', /\$\w+/y], NUMBER, IDENT, PUNCT];
    case 'java':
    case 'csharp':
    case 'go':
    case 'rust':
      return [...C_COMMENTS, ['string', /`[^`]*`?/y], ...STRINGS, ['type', /@\w+|#\[[^\]]*\]/y], NUMBER, IDENT, PUNCT];
    default:
      return [];
  }
}

function tokenizeHtml(code: string): Token[] {
  const out: Token[] = [];
  const re = /<!--[\s\S]*?(?:-->|$)|<!doctype[^>]*>|<\/?[\w:-]+[^>]*>?/giy;
  let i = 0;
  let text = '';
  while (i < code.length) {
    re.lastIndex = i;
    const m = re.exec(code);
    if (!m || m.index !== i) {
      text += code[i++];
      continue;
    }
    if (text) out.push({ type: 'plain', text });
    text = '';
    const tag = m[0];
    if (tag.startsWith('<!')) out.push({ type: 'comment', text: tag });
    else {
      const name = /^<\/?[\w:-]+/.exec(tag)![0];
      out.push({ type: 'tag', text: name });
      const attrRe = /(\s+)|([\w:@.#-]+)|(=)|("[^"]*"?|'[^']*'?)|(\/?>)|(.)/gy;
      let am: RegExpExecArray | null;
      const rest = tag.slice(name.length);
      while ((am = attrRe.exec(rest)) && am[0]) {
        const [t, ws, attr, eq, str, close] = am;
        out.push({ type: ws ? 'plain' : attr ? 'attr' : eq ? 'punctuation' : str ? 'string' : close ? 'tag' : 'plain', text: t });
      }
    }
    i += tag.length;
  }
  if (text) out.push({ type: 'plain', text });
  return out;
}

export function tokenize(code: string, lang: CodeLanguage): Token[] {
  if (lang === 'html') return tokenizeHtml(code);
  const rules = rulesFor(lang);
  const kw = KEYWORDS[lang];
  const out: Token[] = [];
  const push = (type: TokenType, text: string) => {
    const last = out[out.length - 1];
    if (last && last.type === type && type === 'plain') last.text += text;
    else out.push({ type, text });
  };
  let i = 0;
  outer: while (i < code.length) {
    for (const [type, re] of rules) {
      re.lastIndex = i;
      const m = re.exec(code);
      if (!m || !m[0]) continue;
      const text = m[0];
      if (type === 'ident') {
        const lower = lang === 'sql' ? text.toLowerCase() : text;
        if (kw.has(lower)) push('keyword', text);
        else if (LITERALS.has(text)) push('literal', text);
        else if (/^\s*\(/.test(code.slice(i + text.length, i + text.length + 8))) push('function', text);
        else if (/^[A-Z][a-z]/.test(text) && lang !== 'sql') push('type', text);
        else push('plain', text);
      } else push(type, text);
      i += text.length;
      continue outer;
    }
    push('plain', code[i]);
    i++;
  }
  return out;
}

/** Quebra os tokens em linhas (cada linha é uma lista de tokens). */
export function tokenLines(tokens: readonly Token[]): Token[][] {
  const lines: Token[][] = [[]];
  for (const t of tokens) {
    const parts = t.text.split('\n');
    parts.forEach((p, idx) => {
      if (idx > 0) lines.push([]);
      if (p) lines[lines.length - 1].push({ type: t.type, text: p });
    });
  }
  return lines;
}

export interface CodeTheme {
  id: string;
  label: string;
  background: string;
  window: string;
  colors: Record<TokenType, string>;
  lineNumber: string;
}

export const CODE_THEMES: readonly CodeTheme[] = [
  {
    id: 'noite',
    label: 'Noite',
    background: '#1e1e2e',
    window: '#181825',
    lineNumber: '#585b70',
    colors: { plain: '#cdd6f4', comment: '#6c7086', string: '#a6e3a1', number: '#fab387', keyword: '#cba6f7', literal: '#fab387', function: '#89b4fa', type: '#f9e2af', tag: '#f38ba8', attr: '#f9e2af', property: '#89dceb', punctuation: '#9399b2' },
  },
  {
    id: 'positivus',
    label: 'Limão',
    background: '#191a23',
    window: '#0f1016',
    lineNumber: '#4b4d5c',
    colors: { plain: '#f3f3f3', comment: '#7c7f92', string: '#b9ff66', number: '#ffd166', keyword: '#ff7ab6', literal: '#ffd166', function: '#7dd3fc', type: '#b9ff66', tag: '#ff7ab6', attr: '#ffd166', property: '#7dd3fc', punctuation: '#a3a6b8' },
  },
  {
    id: 'papel',
    label: 'Papel (claro)',
    background: '#fafafa',
    window: '#ececec',
    lineNumber: '#a8a8a8',
    colors: { plain: '#24292f', comment: '#6e7781', string: '#0a3069', number: '#0550ae', keyword: '#cf222e', literal: '#0550ae', function: '#8250df', type: '#953800', tag: '#116329', attr: '#0550ae', property: '#0550ae', punctuation: '#57606a' },
  },
  {
    id: 'oceano',
    label: 'Oceano',
    background: '#0b2942',
    window: '#071d30',
    lineNumber: '#4b6479',
    colors: { plain: '#d6deeb', comment: '#637777', string: '#ecc48d', number: '#f78c6c', keyword: '#c792ea', literal: '#ff5874', function: '#82aaff', type: '#ffcb8b', tag: '#7fdbca', attr: '#addb67', property: '#80cbc4', punctuation: '#7fdbca' },
  },
];
