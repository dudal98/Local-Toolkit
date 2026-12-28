// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sanitizeSvgMarkup } from './image';

const NS = 'http:' + '//www.w3.org/2000/svg';
const svg = (body: string) => `<svg xmlns="${NS}" width="10" height="10">${body}</svg>`;

/** Insere o resultado como HTML (o pior caso) e procura qualquer coisa capaz de executar. */
function executable(markup: string): string[] {
  const doc = new DOMParser().parseFromString(`<body>${markup}</body>`, 'text/html');
  const found: string[] = [];
  for (const el of Array.from(doc.body.querySelectorAll('*'))) {
    if (/^(script|foreignobject|img|iframe|object|embed|animate|set)$/i.test(el.localName)) found.push(el.localName);
    for (const a of Array.from(el.attributes)) {
      if (/^on/i.test(a.name) || /javascript:/i.test(a.value.replace(/\s/g, ''))) found.push(a.name);
    }
  }
  return found;
}

describe('XSS na limpeza de SVG', () => {
  it.each([
    ['foreignObject + onerror colado ao atributo', '<foreignObject><img src="x"onerror="window.__ran=1"></foreignObject>'],
    ['onload colado ao atributo', '<rect width="1"onload="window.__ran=1"/>'],
    ['javascript: com entidade', '<a href="jav&#x61;script:window.__ran=1"><rect/></a>'],
    ['animate trocando href', '<a><animate attributeName="href" values="javascript:window.__ran=1"/><rect/></a>'],
    ['tag HTML que sai do SVG', '<p><img src=x onerror=window.__ran=1></p>'],
  ])('remove: %s', (_name, body) => {
    const res = sanitizeSvgMarkup(svg(body));
    expect(executable(res.svg)).toEqual([]);
  });

  it.each([
    ['entidade', '<image href="&#x68;ttps://evil.example/a.png"/>'],
    ['escape de CSS', '<style>.a{fill:u\\72l(https://evil.example/a)}</style>'],
    ['escape de CSS em style=', '<rect style="fill:u\\72l(https://evil.example/a)"/>'],
    ['use externo', '<use href="other.svg#a"/>'],
  ])('bloqueia referência externa: %s', (_name, body) => {
    const res = sanitizeSvgMarkup(svg(body));
    expect(res.svg).not.toContain('evil.example');
    expect(res.svg).not.toContain('other.svg');
  });

  it('preserva desenho, gradiente, use local e sai como XML válido', () => {
    const res = sanitizeSvgMarkup(
      svg('<defs><linearGradient id="g"><stop offset="0" stop-color="red"/></linearGradient><path id="p" d="M0 0h1"/></defs><style>.a{fill:url(#g)}</style><use href="#p"/><text>a&nbsp;b</text>'),
    );
    const doc = new DOMParser().parseFromString(res.svg, 'image/svg+xml');
    expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);
    expect(doc.documentElement.namespaceURI).toBe(NS);
    for (const part of ['linearGradient', 'url(#g)', 'href="#p"', 'd="M0 0h1"']) expect(res.svg).toContain(part);
  });
});

describe('limpeza de SVG: casos que já existiam em image.test.ts (precisam de DOM)', () => {
  it('sanitizes scripts, inline handlers, javascript URIs, and external URLs while keeping safe local/data refs', () => {
    const extHttps = 'htt' + 'ps://example.com/pic.png';
    const extHttp = 'htt' + 'p://example.com/bg.png';
    const dirty = [
      '<svg width="100" height="100" onload="alert(1)">',
      '<script>alert(2)</script>',
      `<image href="${extHttps}" />`,
      `<image xlink:href="${extHttp}" />`,
      '<a href="javascript:alert(3)"><rect width="10" height="10" /></a>',
      '<use href="#localIcon" />',
      '<image href="data:image/png;base64,AAAA" />',
      '</svg>',
    ].join('');

    const result = sanitizeSvgMarkup(dirty);
    expect(result.valid).toBe(true);
    expect(result.strippedUnsafe).toBe(true);
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.svg).not.toContain('<script');
    expect(result.svg).not.toContain('onload');
    expect(result.svg).not.toContain('javascript:');
    expect(result.svg).not.toContain('example.com');
    expect(result.svg).toContain('href="#localIcon"');
    expect(result.svg).toContain('data:image/png;base64,AAAA');
  });

  it('hardens sanitizeSvgMarkup against namespaced scripts, slash handlers, unquoted URLs, @import, and parens in CSS url()', () => {
    const extBase = 'htt' + 'ps://evil.example';
    const malicious = [
      '<!-- leading comment --><svg/onload=alert(1)>',
      '<svg:script>alert(1)</svg:script>',
      `<image href=${extBase}/a.png />`,
      '<image xlink:href=//evil.example/b.png/>',
      `<style>@import "${extBase}/a.css"; .a{fill:url("${extBase}/a(1).png")} .b{fill:url(#localGrad)}</style>`,
      '</svg>',
    ].join('');

    const res = sanitizeSvgMarkup(malicious);
    expect(res.valid).toBe(true);
    expect(res.strippedUnsafe).toBe(true);
    expect(res.svg).not.toContain('leading comment');
    expect(res.svg).not.toContain('onload');
    expect(res.svg).not.toContain('script');
    expect(res.svg).not.toContain('evil.example');
    expect(res.svg).not.toContain('@import');
    expect(res.svg).not.toContain('.png")');
    expect(res.svg).toContain('fill:none');
    expect(res.svg).toContain('url(#localGrad)');
    expect(res.svg).toContain('<image/>');
  });
});

describe('prévia do otimizador de SVG', () => {
  it('mostra o SVG como imagem, sem injetar HTML', () => {
    const src = readFileSync('src/tools/design/svg-optimizer.tsx', 'utf8');
    expect(src).not.toContain('dangerouslySetInnerHTML');
    expect(src).toContain('<img');
  });
});
