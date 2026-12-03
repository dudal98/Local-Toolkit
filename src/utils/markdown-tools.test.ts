// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FORMAT,
  DEFAULT_HTML_TO_MD,
  DEFAULT_TOC,
  buildToc,
  classifyUrl,
  extractHeadings,
  extractLinks,
  formatMarkdown,
  htmlToMarkdown,
  insertToc,
  linksToCsv,
  slugify,
} from './markdown-tools';

describe('HTML para Markdown', () => {
  it('converte títulos, ênfase, links, imagens e código', () => {
    const md = htmlToMarkdown(
      '<h1>Título</h1><p>Texto com <strong>negrito</strong>, <em>itálico</em>, <del>riscado</del> e <code>a`b</code>.</p>' +
        '<p><a href="/docs" title="Docs">documentação</a> e <img src="logo.png" alt="Logo"></p>' +
        '<pre><code class="language-js">const a = 1;\nconsole.log(a);</code></pre>',
    );
    expect(md).toBe(
      '# Título\n\nTexto com **negrito**, _itálico_, ~~riscado~~ e ``a`b``.\n\n[documentação](/docs "Docs") e ![Logo](logo.png)\n\n```js\nconst a = 1;\nconsole.log(a);\n```\n',
    );
  });

  it('listas aninhadas, tarefas, citações e tabelas', () => {
    const md = htmlToMarkdown(
      '<ul><li>Um<ul><li>Dois</li></ul></li><li><input type="checkbox" checked> Feito</li></ul>' +
        '<ol start="3"><li>Três</li><li>Quatro</li></ol>' +
        '<blockquote><p>Citação</p></blockquote>' +
        '<table><tr><th>Nome</th><th>Valor</th></tr><tr><td>a|b</td><td>2</td></tr></table>',
    );
    expect(md).toContain('- Um\n  - Dois\n- [x] Feito');
    expect(md).toContain('3. Três\n4. Quatro');
    expect(md).toContain('> Citação');
    expect(md).toContain('| Nome | Valor |\n| --- | --- |\n| a\\|b | 2 |');
  });

  it('ignora scripts, estilos e links javascript e escapa marcação', () => {
    const md = htmlToMarkdown('<script>alert(1)</script><style>p{}</style><p><a href="javascript:alert(1)">clique</a> *não* é ênfase</p><p>1. não é lista</p>');
    expect(md).not.toContain('alert');
    expect(md).toContain('clique \\*não\\* é ênfase');
    expect(md).toContain('1\\. não é lista');
    expect(htmlToMarkdown('<p>a<br>b</p>')).toBe('a  \nb\n');
    expect(htmlToMarkdown('<img src="x.png">', { ...DEFAULT_HTML_TO_MD, images: false })).toBe('\n');
  });
});

describe('sumário', () => {
  const doc = '# Projeto\n\nIntro\n\n## Instalação\n\n### No Windows\n\n## Uso & dicas\n\n```\n## não é título\n```\n\n## Instalação\n';

  it('gera âncoras no estilo do GitHub, sem títulos dentro de código', () => {
    expect(slugify('Uso & dicas')).toBe('uso--dicas');
    expect(slugify('Ação é rápida!')).toBe('ação-é-rápida');
    expect(extractHeadings(doc).map((h) => h.slug)).toEqual(['projeto', 'instalação', 'no-windows', 'uso--dicas', 'instalação-1']);
  });

  it('monta a lista e insere no documento', () => {
    const toc = buildToc(extractHeadings(doc), DEFAULT_TOC);
    expect(toc).toBe('- [Instalação](#instalação)\n   - [No Windows](#no-windows)\n- [Uso & dicas](#uso--dicas)\n- [Instalação](#instalação-1)');
    expect(buildToc(extractHeadings(doc), { ...DEFAULT_TOC, ordered: true, maxLevel: 2, links: false })).toBe('1. Instalação\n2. Uso & dicas\n3. Instalação');
    const inserted = insertToc(doc, toc);
    expect(inserted.startsWith('# Projeto\n\n<!-- toc -->\n\n- [Instalação]')).toBe(true);
    // Rodar de novo troca o sumário antigo em vez de duplicar.
    const again = insertToc(inserted, '- novo');
    expect(again.match(/<!-- toc -->/g)).toHaveLength(1);
    expect(again).toContain('<!-- toc -->\n\n- novo\n\n<!-- tocstop -->');
  });
});

describe('links', () => {
  it('lista links, imagens, automáticos e referências, e confere âncoras', () => {
    const ext = 'https:' + '//exemplo.com';
    const md = `# Guia\n\nVeja [o site](${ext} "Site") e ![foto](img/a.png).\n\n- [Guia](#guia) e [quebrado](#nao-existe)\n- <${ext}/x>\n\n| a |\n|---|\n| [cel](mailto:a@b.c) |\n\n[ref]: ${ext}/ref\n`;
    const links = extractLinks(md);
    expect(links.map((l) => [l.kind, l.target, l.url])).toEqual([
      ['link', 'externo', ext],
      ['imagem', 'relativo', 'img/a.png'],
      ['link', 'âncora', '#guia'],
      ['link', 'âncora', '#nao-existe'],
      ['automático', 'externo', `${ext}/x`],
      ['link', 'e-mail', 'mailto:a@b.c'],
      ['referência', 'externo', `${ext}/ref`],
    ]);
    expect(links[0].title).toBe('Site');
    expect(links[2].anchorOk).toBe(true);
    expect(links[3].anchorOk).toBe(false);
    expect(linksToCsv(links.slice(0, 1))).toBe(`tipo,texto,url,titulo,destino\nlink,o site,${ext},Site,externo`);
    expect(classifyUrl('ftp://x')).toBe('outro');
  });
});

describe('formatador', () => {
  it('padroniza títulos, listas, ênfase e espaços', () => {
    const md = 'Título\n======\nTexto   \n\n\n\n##   Seção ##\n* um\n* dois\n    + sub\n1. a\n1. b\n7. c\n\n__forte__ e *leve* e `__código__`\n***\n';
    expect(formatMarkdown(md, DEFAULT_FORMAT)).toBe(
      '# Título\n\nTexto\n\n## Seção\n\n- um\n- dois\n  - sub\n1. a\n2. b\n3. c\n\n**forte** e _leve_ e `__código__`\n\n---\n',
    );
  });

  it('alinha tabelas e não mexe em blocos de código', () => {
    const md = '| Nome | Qtd |\n|:-|-:|\n| maçã | 10 |\n| uva | 2 |\n\n```\n*  manter   \n```\n';
    expect(formatMarkdown(md)).toBe('| Nome | Qtd |\n| :--- | --: |\n| maçã |  10 |\n| uva  |   2 |\n\n```\n*  manter\n```\n');
  });

  it('mantém quebra de linha dura e é idempotente', () => {
    const md = 'linha um  \nlinha dois\n';
    expect(formatMarkdown(md)).toBe(md);
    const messy = '# A\ntexto\n* x\n* y\n';
    const once = formatMarkdown(messy);
    expect(formatMarkdown(once)).toBe(once);
  });
});
