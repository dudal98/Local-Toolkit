import { describe, expect, it } from 'vitest';
import { buildBranchName, buildCommitMessage, buildGitignore, EMPTY_COMMIT, lintCommitMessage, slugifyBranch, validateBranchName, wrapText } from './git-helpers';
import { formatCss, formatHtml, minifyCss, minifyHtml } from './code-format';
import { HTTP_HEADERS, HTTP_STATUS, MIME_TYPES, searchHeaders, searchMime, searchStatus } from './http-reference';
import { asciiRow, asciiTable, filterAscii } from './ascii';
import { parseUserAgent } from './user-agent';
import { tokenize, tokenLines } from './highlight';

describe('git', () => {
  it('.gitignore junta modelos sem repetir linhas', () => {
    const out = buildGitignore(['node', 'vite', 'macos'], 'segredos/\nnode_modules/');
    expect(out.startsWith('# Node.js\nnode_modules/')).toBe(true);
    expect(out.match(/^dist\/$/gm)).toHaveLength(1);
    expect(out).toContain('# macOS\n.DS_Store');
    expect(out).toContain('# Personalizado\nsegredos/');
    expect(out.match(/node_modules\//g)).toHaveLength(1);
    expect(buildGitignore([])).toBe('');
  });
  it('monta commit convencional com corpo quebrado e rodapés', () => {
    const msg = buildCommitMessage({
      ...EMPTY_COMMIT,
      type: 'feat',
      scope: 'api',
      description: 'aceita filtros por data',
      body: 'a '.repeat(50).trim(),
      breaking: true,
      breakingNote: 'o parâmetro "dia" foi removido',
      footers: 'Refs: #42',
    });
    const lines = msg.split('\n');
    expect(lines[0]).toBe('feat(api)!: aceita filtros por data');
    expect(lines[1]).toBe('');
    expect(Math.max(...lines.slice(2, 4).map((l) => l.length))).toBeLessThanOrEqual(72);
    expect(msg.endsWith('BREAKING CHANGE: o parâmetro "dia" foi removido\nRefs: #42')).toBe(true);
    expect(lintCommitMessage(msg)).toEqual([]);
  });
  it('aponta problemas no commit', () => {
    expect(lintCommitMessage('arrumei coisas')[0].level).toBe('erro');
    const issues = lintCommitMessage('Feat: Adiciona login.\ncorpo colado').map((i) => i.message);
    expect(issues.some((m) => m.includes('ponto final'))).toBe(true);
    expect(issues.some((m) => m.includes('minúscula'))).toBe(true);
    expect(issues.some((m) => m.includes('linha em branco'))).toBe(true);
    expect(lintCommitMessage('fix!: muda api').some((i) => i.message.includes('BREAKING'))).toBe(true);
  });
  it('quebra texto em 72 colunas', () => {
    expect(wrapText('um dois tres', 7)).toBe('um dois\ntres');
  });
  it('gera e valida nomes de branch', () => {
    expect(slugifyBranch('  Corrigir botão de "Pagamento" (iOS)!  ')).toBe('corrigir-botao-de-pagamento-ios');
    expect(buildBranchName({ prefix: 'feature', ticket: 'PROJ-123', title: 'Adicionar login com Google', separator: '-', maxLength: 0 })).toBe('feature/PROJ-123-adicionar-login-com-google');
    expect(buildBranchName({ prefix: 'fix', ticket: '#45', title: 'Erro ao salvar rascunho grande demais', separator: '_', maxLength: 30 })).toBe('fix/45_erro_ao_salvar_rascunho');
    expect(validateBranchName('feature/ok-1')).toEqual([]);
    expect(validateBranchName('a..b').length).toBeGreaterThan(0);
    expect(validateBranchName('x.lock').length).toBeGreaterThan(0);
    expect(validateBranchName('com espaco').length).toBeGreaterThan(0);
  });
});

describe('CSS', () => {
  const css = `/* tema */\n.a, .b > p{color : red;margin:0 auto}\n@media (min-width: 600px){.c{padding:calc(1px + 2%) ; content:"a ; b"}}\n/*! licença */`;
  it('minifica sem quebrar strings, calc e comentários especiais', () => {
    expect(minifyCss(css)).toBe('.a,.b>p{color:red;margin:0 auto}@media (min-width:600px){.c{padding:calc(1px + 2%);content:"a ; b"}}/*! licença */');
    expect(minifyCss('a :hover{x:1}')).toBe('a :hover{x:1}');
  });
  it('formata com recuo', () => {
    expect(formatCss(css)).toBe(
      ['/* tema */', '.a,', '.b > p {', '  color: red;', '  margin: 0 auto;', '}', '', '@media (min-width: 600px) {', '  .c {', '    padding: calc(1px + 2%);', '    content: "a ; b";', '  }', '}', '', '/*! licença */', ''].join('\n'),
    );
  });
});

describe('HTML', () => {
  const html = `<!DOCTYPE html><html><head><title>Oi</title><style>  .a { color: red; }  </style></head><body><div class="x"   id='y'><p>Olá <b>mundo</b></p><img src="a.png" alt="foto"><ul><li>um<li>dois</ul></div><pre>  manter\n   assim</pre><!-- nota --></body></html>`;
  it('formata com um bloco por linha e mantém pre', () => {
    const out = formatHtml(html);
    expect(out).toContain('<div class="x" id=\'y\'>');
    expect(out).toContain('      <p>Olá <b>mundo</b></p>');
    expect(out).toContain('      <img src="a.png" alt="foto">');
    expect(out).toContain('<pre>  manter\n   assim</pre>');
    expect(out).toContain('    <style>\n      .a {\n        color: red;\n      }\n    </style>');
    expect(out).toContain('        <li>um</li>');
  });
  it('minifica de forma conservadora', () => {
    const out = minifyHtml('<div>\n  <p>a   b</p>\n  <b>x</b> <i>y</i>\n  <!-- c -->\n</div><style> a { color : red } </style>');
    expect(out).toBe('<div><p>a b</p><b>x</b> <i>y</i></div><style>a{color:red}</style>');
    expect(minifyHtml('<p>a</p><!-- c -->', { removeComments: false, minifyStyles: false })).toBe('<p>a</p><!-- c -->');
  });
});

describe('referências', () => {
  it('status, cabeçalhos e MIME sem repetição', () => {
    expect(new Set(HTTP_STATUS.map((s) => s.code)).size).toBe(HTTP_STATUS.length);
    expect(new Set(HTTP_HEADERS.map((h) => h.name)).size).toBe(HTTP_HEADERS.length);
    expect(new Set(MIME_TYPES.map((m) => m.ext)).size).toBe(MIME_TYPES.length);
  });
  it('busca', () => {
    expect(searchStatus('4xx').every((s) => s.code >= 400 && s.code < 500)).toBe(true);
    expect(searchStatus('teapot')[0].code).toBe(418);
    expect(searchStatus('40').map((s) => s.code)).toContain(404);
    expect(searchMime('.webp')[0].mime).toBe('image/webp');
    expect(searchMime('json')[0].ext).toBe('json');
    expect(searchHeaders('cors').length).toBeGreaterThan(3);
  });
});

describe('ASCII', () => {
  it('linhas com controle, imprimível e Latin-1', () => {
    expect(asciiRow(10)).toMatchObject({ name: 'LF', hex: '0A', oct: '012', bin: '00001010', caret: '^J' });
    expect(asciiRow(65)).toMatchObject({ char: 'A', description: 'Letra maiúscula', html: '&#65;' });
    expect(asciiRow(60).html).toBe('&lt;');
    expect(asciiRow(233)).toMatchObject({ char: 'é', description: 'Letra minúscula acentuada' });
    expect(asciiTable(false)).toHaveLength(128);
    expect(asciiTable(true)).toHaveLength(256);
  });
  it('filtra por caractere, número, hex e nome', () => {
    const t = asciiTable(true);
    expect(filterAscii(t, 'A')[0].dec).toBe(65);
    expect(filterAscii(t, '0x41')[0].dec).toBe(65);
    expect(filterAscii(t, 'esc')[0].dec).toBe(27);
    expect(filterAscii(t, 'tabulação').map((r) => r.dec)).toEqual([9, 11]);
  });
});

describe('User-Agent', () => {
  it('reconhece navegadores e sistemas comuns', () => {
    expect(parseUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.70')).toEqual({
      browser: 'Microsoft Edge',
      browserVersion: '131.0.2903.70',
      engine: 'Blink',
      os: 'Windows',
      osVersion: '10 ou 11',
      device: 'Computador',
    });
    expect(parseUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1')).toMatchObject({ browser: 'Safari', os: 'iOS', osVersion: '17.4', device: 'Celular', engine: 'WebKit' });
    expect(parseUserAgent('Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0')).toMatchObject({ browser: 'Firefox', engine: 'Gecko', os: 'Linux' });
    expect(parseUserAgent('Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36')).toMatchObject({ os: 'Android', device: 'Tablet' });
    expect(parseUserAgent('Googlebot/2.1').device).toBe('Robô');
  });
});

describe('realce de sintaxe', () => {
  const types = (code: string, lang: Parameters<typeof tokenize>[1]) => tokenize(code, lang).filter((t) => t.type !== 'plain' && t.type !== 'punctuation').map((t) => `${t.type}:${t.text}`);
  it('JavaScript', () => {
    expect(types('const n = soma(1, "a") // fim', 'javascript')).toEqual(['keyword:const', 'function:soma', 'number:1', 'string:"a"', 'comment:// fim']);
  });
  it('Python, SQL e JSON', () => {
    expect(types('def f(x):\n    return None  # nada', 'python')).toEqual(['keyword:def', 'function:f', 'keyword:return', 'literal:None', 'comment:# nada']);
    expect(types("SELECT nome FROM t WHERE id = 3 -- x", 'sql')).toEqual(['keyword:SELECT', 'keyword:FROM', 'keyword:WHERE', 'number:3', 'comment:-- x']);
    expect(types('{"a": true, "b": "c"}', 'json')).toEqual(['property:"a"', 'literal:true', 'property:"b"', 'string:"c"']);
  });
  it('HTML e linhas', () => {
    expect(types('<a href="x">oi</a>', 'html')).toEqual(['tag:<a', 'attr:href', 'string:"x"', 'tag:>', 'tag:</a', 'tag:>']);
    const lines = tokenLines(tokenize('/* a\nb */\nx', 'javascript'));
    expect(lines).toHaveLength(3);
    expect(lines[1][0]).toEqual({ type: 'comment', text: 'b */' });
  });
});
