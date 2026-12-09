import { pick } from '../i18n';

/**
 * Documentos isolados para rodar código do usuário (editor web, console JavaScript e HTML → PDF).
 *
 * Duas camadas de proteção:
 * 1. o iframe usa `sandbox="allow-scripts allow-modals"` sem `allow-same-origin`: o código roda numa
 *    origem opaca e não alcança a página, os cookies nem o armazenamento do Local Toolkit;
 * 2. uma Content-Security-Policy no próprio documento bloqueia qualquer acesso à rede
 *    (`connect-src 'none'`, sem imagens, fontes ou scripts externos), mantendo a regra de zero
 *    chamadas externas mesmo que o código tente.
 */

export const SANDBOX_ATTR = 'allow-scripts allow-modals';

/** CSP do documento isolado; `nonce` restringe os scripts aos nossos (HTML → PDF sem scripts). */
export function sandboxCsp(o: { userScripts: boolean; nonce?: string }): string {
  const script = o.userScripts ? "'unsafe-inline' 'unsafe-eval' blob:" : `'nonce-${o.nonce ?? 'x'}'`;
  return [
    "default-src 'none'",
    `script-src ${script}`,
    "style-src 'unsafe-inline'",
    'img-src data: blob:',
    'font-src data:',
    'media-src data: blob:',
    "connect-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
    "frame-src 'none'",
  ].join('; ');
}

/** Evita que "</script>" dentro do código do usuário feche a tag antes da hora. */
export function escapeScriptClose(code: string): string {
  return code.replace(/<\/(script)/gi, '<\\/$1');
}

/** Tira o <!DOCTYPE> do usuário: o nosso vem primeiro para a CSP valer desde o início. */
export function stripDoctype(html: string): string {
  return html.replace(/^\s*<!doctype[^>]*>/i, '');
}

// ============================================================================
// Ponte do console (roda dentro do iframe)
// ============================================================================

/**
 * Converte um valor em texto legível para o console. Escrita em ES5, sem nada de fora, porque o
 * código-fonte dela é embutido no iframe via toString().
 */
export function formatConsoleValue(value: unknown, depth?: number, seen?: unknown[]): string {
  var d = depth === undefined ? 0 : depth;
  var s = seen || [];
  var v = value as any; // eslint-disable-line @typescript-eslint/no-explicit-any
  var t = typeof v;
  if (v === null) return 'null';
  if (t === 'undefined') return 'undefined';
  if (t === 'string') return d === 0 ? v : JSON.stringify(v);
  if (t === 'number' || t === 'boolean') return String(v);
  if (t === 'bigint') return String(v) + 'n';
  if (t === 'symbol') return v.toString();
  if (t === 'function') return 'ƒ ' + (v.name || 'anônima') + '()';
  if (v instanceof Error) return (v.name || 'Error') + ': ' + v.message;
  if (v instanceof Date) return isNaN(v.getTime()) ? 'Invalid Date' : v.toISOString();
  if (v instanceof RegExp) return String(v);
  if (typeof Node !== 'undefined' && v instanceof Node) {
    var el = v as unknown as Element;
    if (!el.tagName) return '#' + (v.nodeName || 'node').replace(/^#/, '');
    return '<' + el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : '') + '>';
  }
  if (s.indexOf(v) >= 0) return '[Circular]';
  if (d >= 3) return Array.isArray(v) ? '[Array(' + v.length + ')]' : '{…}';
  s.push(v);
  var out: string;
  var i: number;
  var parts: string[] = [];
  if (Array.isArray(v)) {
    for (i = 0; i < v.length && i < 50; i++) parts.push(formatConsoleValue(v[i], d + 1, s));
    if (v.length > 50) parts.push('… mais ' + (v.length - 50));
    out = '[' + parts.join(', ') + ']';
  } else if (v instanceof Map) {
    v.forEach(function (val: unknown, key: unknown) {
      if (parts.length < 50) parts.push(formatConsoleValue(key, d + 1, s) + ' => ' + formatConsoleValue(val, d + 1, s));
    });
    out = 'Map(' + v.size + ') {' + parts.join(', ') + '}';
  } else if (v instanceof Set) {
    v.forEach(function (val: unknown) {
      if (parts.length < 50) parts.push(formatConsoleValue(val, d + 1, s));
    });
    out = 'Set(' + v.size + ') {' + parts.join(', ') + '}';
  } else {
    var keys = Object.keys(v);
    for (i = 0; i < keys.length && i < 50; i++) parts.push((/^[A-Za-z_$][\w$]*$/.test(keys[i]) ? keys[i] : JSON.stringify(keys[i])) + ': ' + formatConsoleValue(v[keys[i]], d + 1, s));
    if (keys.length > 50) parts.push('… mais ' + (keys.length - 50));
    var name = v.constructor && v.constructor !== Object && v.constructor.name ? v.constructor.name + ' ' : '';
    out = name + '{' + (parts.length ? ' ' + parts.join(', ') + ' ' : '') + '}';
  }
  s.pop();
  return out.length > 5000 ? out.slice(0, 5000) + '…' : out;
}

export type ConsoleLevel = 'log' | 'info' | 'warn' | 'error' | 'debug' | 'result';

export interface ConsoleMessage {
  __lt: 1;
  level: ConsoleLevel;
  text: string;
  /** Instante (ms) desde o início da execução. */
  t: number;
}

/** Script injetado: repassa console, erros e promessas rejeitadas ao Local Toolkit e atende ao pedido de impressão. */
export function consoleBridge(lineOffset: number): string {
  return `(function(){
var fmt=${formatConsoleValue.toString()};
var T0=Date.now(),OFF=${lineOffset};
function send(level,args){try{parent.postMessage({__lt:1,level:level,text:args.map(function(a){return fmt(a)}).join(' '),t:Date.now()-T0},'*')}catch(e){}}
['log','info','warn','error','debug'].forEach(function(k){var o=console[k];console[k]=function(){send(k,[].slice.call(arguments));try{o&&o.apply(console,arguments)}catch(e){}}});
console.table=function(d){send('log',[d])};
window.addEventListener('error',function(e){var l=e.lineno?e.lineno-OFF:0;send('error',[(e.message||'Erro')+(l>0?' (linha '+l+')':'')])});
window.addEventListener('unhandledrejection',function(e){send('error',['Promise rejeitada: '+fmt(e.reason)])});
window.addEventListener('message',function(e){if(e.data==='__lt_print'){window.print()}});
})();`;
}

const lineOf = (s: string, index: number) => s.slice(0, index).split('\n').length;

/** Documento do editor web: CSS, HTML e JS do usuário com a ponte do console. */
export function buildPlaygroundDoc(o: { html: string; css: string; js: string; title?: string }): { doc: string; jsLineOffset: number } {
  const head = `<!DOCTYPE html>\n<html lang="pt-BR"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${sandboxCsp({ userScripts: true })}"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${(o.title ?? 'Prévia').replace(/</g, '&lt;')}</title>\n`;
  const style = `<style>\n${o.css.replace(/<\/(style)/gi, '<\\/$1')}\n</style>\n</head><body>\n${o.html}\n`;
  const marker = '<script>\n';
  // A ponte precisa saber em que linha o JS do usuário começa para apontar a linha certa do erro.
  const before = head + '<script>' + consoleBridge(0) + '</script>\n' + style + marker;
  const offset = lineOf(before, before.length) - 1;
  const doc = head + '<script>' + consoleBridge(offset) + '</script>\n' + style + marker + escapeScriptClose(o.js) + '\n</script>\n</body></html>';
  return { doc, jsLineOffset: offset };
}

/** Documento do console JavaScript: só o script, com `await` liberado no nível de cima. */
export function buildConsoleDoc(js: string): string {
  const head = `<!DOCTYPE html>\n<html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${sandboxCsp({ userScripts: true })}">\n`;
  const pre = '</head><body>\n<script>\n(async function(){\n';
  const offset = lineOf(head + '<script>' + consoleBridge(0) + '</script>\n' + pre, (head + '<script>' + consoleBridge(0) + '</script>\n' + pre).length) - 1;
  return head + '<script>' + consoleBridge(offset) + '</script>\n' + pre + escapeScriptClose(js) + '\n})().then(done,function(e){console.error(e);done()});\nfunction done(){parent.postMessage({__lt:1,level:"result",text:"",t:0},"*")}\n</script>\n</body></html>';
}

/** Versão para baixar: o código do usuário puro, sem ponte nem CSP. */
export function buildStandaloneHtml(o: { html: string; css: string; js: string; title: string }): string {
  return `<!DOCTYPE html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${o.title.replace(/</g, '&lt;')}</title>\n<style>\n${o.css}\n</style>\n</head>\n<body>\n${o.html}\n<script>\n${escapeScriptClose(o.js)}\n</script>\n</body>\n</html>\n`;
}

// ============================================================================
// Modelos do editor web
// ============================================================================

export interface PlaygroundTemplate {
  id: string;
  label: string;
  html: string;
  css: string;
  js: string;
}

export const PLAYGROUND_TEMPLATES: readonly PlaygroundTemplate[] = [
  {
    id: 'blank',
    label: 'Em branco',
    html: '',
    css: '',
    js: '',
  },
  {
    id: 'hello',
    label: 'Olá, mundo (contador)',
    html: '<main>\n  <h1>Olá, mundo!</h1>\n  <p>Cliques: <strong id="n">0</strong></p>\n  <button id="btn">Clique aqui</button>\n</main>',
    css: 'body {\n  font-family: system-ui, sans-serif;\n  display: grid;\n  place-items: center;\n  min-height: 100vh;\n  margin: 0;\n  background: #f4f4f5;\n}\nbutton {\n  font: inherit;\n  padding: .6rem 1.2rem;\n  border: 2px solid #111;\n  border-radius: 10px;\n  background: #b9ff66;\n  cursor: pointer;\n}',
    js: "let n = 0;\ndocument.getElementById('btn').addEventListener('click', () => {\n  n++;\n  document.getElementById('n').textContent = n;\n  console.log('clique', n);\n});",
  },
  {
    id: 'flexbox',
    label: 'Cartões com Flexbox',
    html: '<div class="cards">\n  <article>Um</article>\n  <article>Dois</article>\n  <article>Três</article>\n</div>',
    css: '.cards {\n  display: flex;\n  gap: 1rem;\n  flex-wrap: wrap;\n  padding: 1rem;\n  font-family: system-ui, sans-serif;\n}\narticle {\n  flex: 1 1 160px;\n  padding: 2rem;\n  border-radius: 14px;\n  background: linear-gradient(135deg, #6366f1, #ec4899);\n  color: white;\n  font-weight: 700;\n}',
    js: '',
  },
  {
    id: 'animation',
    label: 'Animação CSS',
    html: '<div class="ball"></div>',
    css: 'body { margin: 0; height: 100vh; display: grid; place-items: center; background: #0f172a; }\n.ball {\n  width: 60px; height: 60px; border-radius: 50%;\n  background: #b9ff66;\n  animation: bounce 1s infinite alternate cubic-bezier(.5,0,.5,1);\n}\n@keyframes bounce { to { transform: translateY(-120px); } }',
    js: '',
  },
  {
    id: 'canvas',
    label: 'Desenho em canvas',
    html: '<canvas id="c" width="400" height="300"></canvas>',
    css: 'body { margin: 0; display: grid; place-items: center; min-height: 100vh; background: #111; }\ncanvas { background: #fff; border-radius: 8px; }',
    js: "const ctx = document.getElementById('c').getContext('2d');\nfor (let i = 0; i < 40; i++) {\n  ctx.fillStyle = `hsl(${i * 9}, 80%, 55%)`;\n  ctx.beginPath();\n  ctx.arc(200 + Math.cos(i / 3) * i * 3, 150 + Math.sin(i / 3) * i * 3, 12, 0, Math.PI * 2);\n  ctx.fill();\n}",
  },
  {
    id: 'form',
    label: 'Formulário com validação',
    html: '<form id="f">\n  <label>E-mail <input type="email" required id="email"></label>\n  <button>Enviar</button>\n  <p id="out"></p>\n</form>',
    css: 'form { font-family: system-ui, sans-serif; max-width: 320px; margin: 2rem auto; display: grid; gap: .75rem; }\ninput { display: block; width: 100%; padding: .5rem; margin-top: .25rem; }\ninput:invalid { border-color: crimson; }',
    js: "document.getElementById('f').addEventListener('submit', (e) => {\n  e.preventDefault();\n  const email = document.getElementById('email').value;\n  document.getElementById('out').textContent = 'Recebido: ' + email;\n  console.info('Formulário validado', { email });\n});",
  },
];

export const CONSOLE_EXAMPLES: ReadonlyArray<{ id: string; label: string; code: string }> = [
  { id: 'basics', label: 'Básico', code: "const nomes = ['Ana', 'Bruno', 'Carla'];\nconsole.log(nomes.map((n) => n.toUpperCase()));\nconsole.log({ total: nomes.length, primeiro: nomes[0] });" },
  { id: 'async', label: 'Async/await', code: "const esperar = (ms) => new Promise((r) => setTimeout(r, ms));\nconsole.log('começou');\nawait esperar(500);\nconsole.log('meio segundo depois');" },
  { id: 'dates', label: 'Datas e Intl', code: "const agora = new Date();\nconsole.log(agora.toLocaleDateString('pt-BR', { dateStyle: 'full' }));\nconsole.log(new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(1234.5));" },
  { id: 'error', label: 'Erro proposital', code: "function dividir(a, b) {\n  if (b === 0) throw new Error('divisão por zero');\n  return a / b;\n}\nconsole.log(dividir(10, 2));\nconsole.log(dividir(1, 0));" },
];

/** Textos dos exemplos em inglês (o código é o mesmo). */
const PLAYGROUND_EN: Readonly<Record<string, Partial<PlaygroundTemplate>>> = {
  hello: {
    html: '<main>\n  <h1>Hello, world!</h1>\n  <p>Clicks: <strong id="n">0</strong></p>\n  <button id="btn">Click here</button>\n</main>',
    js: "let n = 0;\ndocument.getElementById('btn').addEventListener('click', () => {\n  n++;\n  document.getElementById('n').textContent = n;\n  console.log('click', n);\n});",
  },
  flexbox: { html: '<div class="cards">\n  <article>One</article>\n  <article>Two</article>\n  <article>Three</article>\n</div>' },
  form: {
    html: '<form id="f">\n  <label>Email <input type="email" required id="email"></label>\n  <button>Send</button>\n  <p id="out"></p>\n</form>',
    js: "document.getElementById('f').addEventListener('submit', (e) => {\n  e.preventDefault();\n  const email = document.getElementById('email').value;\n  document.getElementById('out').textContent = 'Received: ' + email;\n  console.info('Form validated', { email });\n});",
  },
};

const CONSOLE_EN: Readonly<Record<string, string>> = {
  basics: "const names = ['Ana', 'Bruno', 'Carla'];\nconsole.log(names.map((n) => n.toUpperCase()));\nconsole.log({ total: names.length, first: names[0] });",
  async: "const wait = (ms) => new Promise((r) => setTimeout(r, ms));\nconsole.log('started');\nawait wait(500);\nconsole.log('half a second later');",
  dates: "const now = new Date();\nconsole.log(now.toLocaleDateString('en-US', { dateStyle: 'full' }));\nconsole.log(new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(1234.5));",
  error: "function divide(a, b) {\n  if (b === 0) throw new Error('division by zero');\n  return a / b;\n}\nconsole.log(divide(10, 2));\nconsole.log(divide(1, 0));",
};

/** Modelos do editor web no idioma escolhido. */
export function playgroundTemplates(): readonly PlaygroundTemplate[] {
  return pick(PLAYGROUND_TEMPLATES, PLAYGROUND_TEMPLATES.map((t) => ({ ...t, ...PLAYGROUND_EN[t.id] })));
}

/** Exemplos do console no idioma escolhido. */
export function consoleExamples(): ReadonlyArray<{ id: string; label: string; code: string }> {
  return pick(CONSOLE_EXAMPLES, CONSOLE_EXAMPLES.map((e) => ({ ...e, code: CONSOLE_EN[e.id] ?? e.code })));
}

// ============================================================================
// HTML → PDF
// ============================================================================

export const PRINT_SIZES: ReadonlyArray<{ id: string; label: string; css: string; widthMm: number; heightMm: number }> = [
  { id: 'A4', label: 'A4', css: 'A4', widthMm: 210, heightMm: 297 },
  { id: 'letter', label: 'Carta (Letter)', css: 'letter', widthMm: 215.9, heightMm: 279.4 },
  { id: 'legal', label: 'Ofício (Legal)', css: 'legal', widthMm: 215.9, heightMm: 355.6 },
  { id: 'A3', label: 'A3', css: 'A3', widthMm: 297, heightMm: 420 },
  { id: 'A5', label: 'A5', css: 'A5', widthMm: 148, heightMm: 210 },
];

export interface PrintOptions {
  size: string;
  landscape: boolean;
  marginMm: number;
  background: boolean;
  runScripts: boolean;
  title: string;
}

/** Documento pronto para "Salvar como PDF": @page com tamanho e margens, prévia com a largura do papel. */
export function buildPrintDoc(html: string, o: PrintOptions, nonce: string): string {
  const size = PRINT_SIZES.find((s) => s.id === o.size) ?? PRINT_SIZES[0];
  const contentW = (o.landscape ? size.heightMm : size.widthMm) - o.marginMm * 2;
  const style = `<style>
@page { size: ${size.css} ${o.landscape ? 'landscape' : 'portrait'}; margin: ${o.marginMm}mm; }
${o.background ? 'html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }' : ''}
@media screen {
  html { background: #e5e7eb; }
  body { box-sizing: border-box; width: ${(contentW + o.marginMm * 2).toFixed(1)}mm; max-width: 100%; margin: 16px auto !important; padding: ${o.marginMm}mm; min-height: ${(o.landscape ? size.widthMm : size.heightMm).toFixed(0)}mm; background: #fff; box-shadow: 0 2px 12px rgba(0,0,0,.15); }
}
</style>`;
  return `<!DOCTYPE html>\n<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${sandboxCsp({ userScripts: o.runScripts, nonce })}"><title>${o.title.replace(/</g, '&lt;')}</title><script${o.runScripts ? '' : ` nonce="${nonce}"`}>${consoleBridge(0)}</script>${style}\n${stripDoctype(html)}`;
}

/** Referências relativas a arquivos (src, href, poster e url() do CSS), sem âncoras, data: ou endereços absolutos. */
const ATTR_RE = /(\s(?:src|href|poster)\s*=\s*)(["'])([^"']*)\2/gi;
const CSS_URL_RE = /url\(\s*(["']?)([^"')]+)\1\s*\)/gi;
const LINK_CSS_RE = /<link\b[^>]*\brel\s*=\s*(["'])stylesheet\1[^>]*>/gi;

export function basenameOf(ref: string): string {
  const clean = ref.split(/[?#]/)[0];
  try {
    return decodeURIComponent(clean.split('/').pop() ?? '').toLowerCase();
  } catch {
    return (clean.split('/').pop() ?? '').toLowerCase();
  }
}

function isExternal(ref: string): boolean {
  return /^(https?:)?\/\//i.test(ref.trim());
}
function isLocalRef(ref: string): boolean {
  const r = ref.trim();
  return !!r && !r.startsWith('#') && !/^(data|blob|mailto|tel|javascript|about):/i.test(r) && !isExternal(r);
}

export interface AssetFile {
  name: string;
  /** data: URL (imagens, fontes) */
  dataUrl?: string;
  /** conteúdo de texto (CSS) */
  text?: string;
}

/** Embute imagens, fontes e CSS enviados junto com o HTML, casando pelo nome do arquivo. */
export function inlineAssets(html: string, assets: readonly AssetFile[]): { html: string; used: string[]; missing: string[]; external: number } {
  const map = new Map(assets.map((a) => [a.name.toLowerCase(), a]));
  const used = new Set<string>();
  const missing = new Set<string>();
  let external = 0;

  // Dentro de style="…" o url() usa a aspa contrária à do atributo, para não quebrar o HTML.
  const resolveCss = (css: string, quote = '"'): string =>
    css.replace(CSS_URL_RE, (m, _q: string, ref: string) => {
      if (isExternal(ref)) {
        external++;
        return m;
      }
      if (!isLocalRef(ref)) return m;
      const a = map.get(basenameOf(ref));
      if (a?.dataUrl) {
        used.add(a.name);
        return `url(${quote}${a.dataUrl}${quote})`;
      }
      missing.add(basenameOf(ref));
      return m;
    });

  let out = html.replace(LINK_CSS_RE, (tag) => {
    const href = /\bhref\s*=\s*(["'])([^"']*)\1/i.exec(tag)?.[2] ?? '';
    if (isExternal(href)) {
      external++;
      return tag;
    }
    const a = map.get(basenameOf(href));
    if (a?.text !== undefined) {
      used.add(a.name);
      return `<style>\n${resolveCss(a.text)}\n</style>`;
    }
    if (href && isLocalRef(href)) missing.add(basenameOf(href));
    return tag;
  });

  out = out.replace(ATTR_RE, (m, pre: string, q: string, ref: string) => {
    if (isExternal(ref)) {
      external++;
      return m;
    }
    if (!isLocalRef(ref)) return m;
    const a = map.get(basenameOf(ref));
    if (a?.dataUrl) {
      used.add(a.name);
      return `${pre}${q}${a.dataUrl}${q}`;
    }
    // Links de navegação (<a href="pagina.html">) não precisam existir.
    if (!/\.(html?|php|aspx?)$/i.test(basenameOf(ref)) && basenameOf(ref)) missing.add(basenameOf(ref));
    return m;
  });

  out = out.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi, (_m, a: string, css: string, b: string) => a + resolveCss(css) + b);
  out = out.replace(/(\sstyle\s*=\s*)(?:"([^"]*)"|'([^']*)')/gi, (_m, pre: string, dq: string | undefined, sq: string | undefined) =>
    dq !== undefined ? `${pre}"${resolveCss(dq, "'")}"` : `${pre}'${resolveCss(sq ?? '', '"')}'`,
  );

  return { html: out, used: [...used], missing: [...missing].filter((n) => !used.has(n)), external };
}
