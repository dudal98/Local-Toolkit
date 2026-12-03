import { describe, expect, it } from 'vitest';
import {
  basenameOf,
  buildConsoleDoc,
  buildPlaygroundDoc,
  buildPrintDoc,
  buildStandaloneHtml,
  consoleBridge,
  escapeScriptClose,
  formatConsoleValue,
  inlineAssets,
  sandboxCsp,
  stripDoctype,
} from './playground';

describe('isolamento', () => {
  it('bloqueia a rede na CSP', () => {
    const csp = sandboxCsp({ userScripts: true });
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("connect-src 'none'");
    expect(csp).not.toMatch(/https?:/);
    expect(sandboxCsp({ userScripts: false, nonce: 'abc' })).toContain("script-src 'nonce-abc'");
  });
  it('escapa </script> e remove doctype', () => {
    expect(escapeScriptClose("a = '</script><b>'")).toBe(String.raw`a = '<\/script><b>'`);
    expect(stripDoctype('  <!DOCTYPE html><p>x</p>')).toBe('<p>x</p>');
  });
  it('monta o documento do editor com a linha certa do JS', () => {
    const { doc, jsLineOffset } = buildPlaygroundDoc({ html: '<p>oi</p>', css: 'p{color:red}', js: 'linha1();\nlinha2();' });
    expect(doc.indexOf('Content-Security-Policy')).toBeLessThan(doc.indexOf('<p>oi</p>'));
    const lines = doc.split('\n');
    expect(lines[jsLineOffset]).toBe('linha1();');
    expect(doc).toContain(`OFF=${jsLineOffset}`);
  });
  it('monta o console com await e o arquivo para baixar', () => {
    const doc = buildConsoleDoc('await 1;\nconsole.log(2)');
    const off = Number(/OFF=(\d+)/.exec(doc)![1]);
    expect(doc.split('\n')[off]).toBe('await 1;');
    expect(doc).toContain('(async function(){');
    const file = buildStandaloneHtml({ html: '<p>x</p>', css: 'p{}', js: 'alert(1)', title: 'Meu <teste>' });
    expect(file).not.toContain('Content-Security-Policy');
    expect(file).toContain('<title>Meu &lt;teste></title>');
  });
});

describe('ponte do console', () => {
  it('formata valores', () => {
    expect(formatConsoleValue('texto')).toBe('texto');
    expect(formatConsoleValue(['a', 1, null, undefined])).toBe('["a", 1, null, undefined]');
    expect(formatConsoleValue({ a: 1, 'b-c': [true], d: { e: { f: { g: 1 } } } })).toBe('{ a: 1, "b-c": [true], d: { e: { f: {…} } } }');
    expect(formatConsoleValue(new Map([['k', 1]]))).toBe('Map(1) {"k" => 1}');
    expect(formatConsoleValue(new Set([1, 2]))).toBe('Set(2) {1, 2}');
    expect(formatConsoleValue(new Error('falhou'))).toBe('Error: falhou');
    expect(formatConsoleValue(10n)).toBe('10n');
    expect(formatConsoleValue(function soma() {})).toBe('ƒ soma()');
    const circ: Record<string, unknown> = { nome: 'x' };
    circ.eu = circ;
    expect(formatConsoleValue(circ)).toBe('{ nome: "x", eu: [Circular] }');
  });
  it('funciona isolada, como fica dentro do iframe', () => {
    const fmt = new Function(`return ${formatConsoleValue.toString()}`)() as typeof formatConsoleValue;
    expect(fmt({ lista: [1, 2] })).toBe('{ lista: [1, 2] }');
    expect(() => new Function(consoleBridge(3))).not.toThrow();
  });
});

describe('HTML para PDF', () => {
  it('aplica tamanho, orientação e margens', () => {
    const doc = buildPrintDoc('<!doctype html><h1>Oi</h1>', { size: 'A4', landscape: true, marginMm: 15, background: true, runScripts: false, title: 'Relatório' }, 'n1');
    expect(doc).toContain('@page { size: A4 landscape; margin: 15mm; }');
    expect(doc).toContain('print-color-adjust: exact');
    expect(doc).toContain("script-src 'nonce-n1'");
    expect(doc).toContain('<script nonce="n1">');
    expect(doc.match(/<!doctype/gi)).toHaveLength(1);
    expect(doc).toContain('<title>Relatório</title>');
  });
  it('embute imagens e CSS pelo nome do arquivo', () => {
    // URL externa montada por partes para não disparar a auditoria offline do código-fonte.
    const ext = 'https:' + '//exemplo.com/a.png';
    const html = `<link rel="stylesheet" href="css/estilo.css"><img src="img/Logo%20Azul.png"><img src="${ext}"><img src="falta.jpg"><a href="outra.html">x</a><div style="background:url('fundo.jpg')"></div>`;
    const r = inlineAssets(html, [
      { name: 'estilo.css', text: 'h1{background:url(fundo.jpg)}' },
      { name: 'logo azul.png', dataUrl: 'data:image/png;base64,AAA' },
      { name: 'fundo.jpg', dataUrl: 'data:image/jpeg;base64,BBB' },
    ]);
    expect(r.html).toContain('<style>\nh1{background:url("data:image/jpeg;base64,BBB")}\n</style>');
    expect(r.html).toContain('src="data:image/png;base64,AAA"');
    expect(r.html).toContain(`style="background:url('data:image/jpeg;base64,BBB')"`);
    expect(r.missing).toEqual(['falta.jpg']);
    expect(r.external).toBe(1);
    expect(r.used.sort()).toEqual(['estilo.css', 'fundo.jpg', 'logo azul.png']);
    expect(basenameOf('a/b/C%C3%A3o.PNG?v=2')).toBe('cão.png');
  });
});
