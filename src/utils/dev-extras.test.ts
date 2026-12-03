import { describe, expect, it } from 'vitest';
import { GIT_RECIPES, alternation, escapeRegex, ipv4Formats, parseAnyIpv4, parseGithubUrl, searchGitRecipes, splitByRegex, DEFAULT_SPLIT } from './dev-extras';
import { EMPTY_DRAFT, draftToRequest, requestToCurl, requestToHttpie, shQuote } from './request-builder';
import { parseCurl } from './web-dev';

const API = 'https:' + '//api.exemplo.com';

describe('montar requisição', () => {
  it('gera cURL e HTTPie com JSON, autenticação e query', () => {
    const req = draftToRequest({
      ...EMPTY_DRAFT,
      method: 'POST',
      address: `${API}/pedidos`,
      query: [['página', '2']],
      auth: 'bearer',
      token: 'abc',
      bodyKind: 'json',
      body: '{"cliente": "Ana", "qtd": 2, "itens": ["x"]}',
    });
    expect(req.address).toBe(`${API}/pedidos?p%C3%A1gina=2`);
    const curl = requestToCurl(req);
    expect(curl).toBe(
      `curl '${API}/pedidos?p%C3%A1gina=2' \\\n  -H 'Authorization: Bearer abc' \\\n  -H 'Content-Type: application/json' \\\n  --data-raw '{"cliente":"Ana","qtd":2,"itens":["x"]}'`,
    );
    // O cURL gerado volta a ser lido pelo conversor sem perder nada.
    const back = parseCurl(curl);
    expect(back.method).toBe('POST');
    expect(back.headers).toEqual(req.headers);
    expect(back.body).toBe(req.body);
    expect(requestToHttpie(req)).toBe(`http POST '${API}/pedidos?p%C3%A1gina=2' 'Authorization:Bearer abc' cliente=Ana qtd:=2 'itens:=["x"]'`);
  });

  it('formulário, multipart, básica e corpo cru', () => {
    const form = draftToRequest({ ...EMPTY_DRAFT, method: 'POST', address: API, bodyKind: 'form', fields: [['nome', 'Ana Maria'], ['ok', '1']] });
    expect(form.body).toBe('nome=Ana%20Maria&ok=1');
    expect(requestToHttpie(form)).toBe(`http --form POST ${API} 'nome=Ana Maria' ok=1`);
    const multi = draftToRequest({ ...EMPTY_DRAFT, method: 'PUT', address: API, bodyKind: 'multipart', fields: [['foto', '@eu.jpg'], ['legenda', 'oi']] });
    expect(requestToCurl(multi, { multiline: false })).toBe(`curl -X PUT ${API} -F foto=@eu.jpg -F legenda=oi`);
    expect(requestToHttpie(multi)).toBe(`http --multipart PUT ${API} foto@eu.jpg legenda=oi`);
    const basic = draftToRequest({ ...EMPTY_DRAFT, address: API, auth: 'basic', user: 'ana', password: 'sênha' });
    expect(basic.headers[0][1]).toBe('Basic YW5hOnPDqm5oYQ==');
    const raw = draftToRequest({ ...EMPTY_DRAFT, method: 'DELETE', address: API, bodyKind: 'raw', body: "it's" });
    expect(requestToCurl(raw, { multiline: false })).toBe(`curl -X DELETE ${API} -H 'Content-Type: text/plain' --data-raw 'it'\\''s'`);
    expect(() => draftToRequest({ ...EMPTY_DRAFT, address: API, bodyKind: 'json', body: '{x' })).toThrow();
    expect(shQuote('')).toBe("''");
  });
});

describe('regex', () => {
  it('escapa em vários sabores', () => {
    expect(escapeRegex('R$ 1.000,00 (total)?')).toBe('R\\$ 1\\.000,00 \\(total\\)\\?');
    expect(new RegExp(escapeRegex('a.b*c')).test('a.b*c')).toBe(true);
    expect(new RegExp(escapeRegex('a.b*c')).test('axbbc')).toBe(false);
    expect(escapeRegex('a/b', 'literal')).toBe('a\\/b');
    expect(escapeRegex('a #b-c', 'pcre')).toBe('a\\ \\#b\\-c');
    expect(escapeRegex('a+b.c', 'posix')).toBe('a+b\\.c');
    expect(alternation(['gato', 'gatos', 'c++'], true)).toBe('\\b(?:gatos|gato|c\\+\\+)\\b');
  });
  it('divide por regex', () => {
    expect(splitByRegex('a, b;c  ;; d', '[,;]+')).toEqual(['a', 'b', 'c', 'd']);
    expect(splitByRegex('1. um 2. dois', '(\\d)\\.\\s')).toEqual(['um', 'dois']);
    expect(splitByRegex('a1b22c', '\\d+', { ...DEFAULT_SPLIT, keepSeparator: true })).toEqual(['a1', 'b22', 'c']);
    expect(splitByRegex('a,b,c,d', ',', { ...DEFAULT_SPLIT, limit: 2 })).toEqual(['a', 'b']);
    expect(splitByRegex('ABC', 'b', { ...DEFAULT_SPLIT, flags: 'i' })).toEqual(['A', 'C']);
    expect(() => splitByRegex('x', '(')).toThrow();
  });
});

describe('GitHub', () => {
  const GH = 'https:' + '//github.com';
  it('arquivo com linhas', () => {
    const g = parseGithubUrl(`${GH}/vitejs/vite/blob/main/packages/vite/src/node/config.ts#L10-L20`);
    expect(g).toMatchObject({ kind: 'arquivo', owner: 'vitejs', repo: 'vite', ref: 'main', path: 'packages/vite/src/node/config.ts', lines: [10, 20] });
    const links = Object.fromEntries(g.links.map((l) => [l.label, l.value]));
    expect(links['Arquivo bruto (raw)']).toBe('https:' + '//raw.githubusercontent.com/vitejs/vite/main/packages/vite/src/node/config.ts');
    expect(links['Clonar (SSH)']).toBe('git@github.com:vitejs/vite.git');
    expect(links['Autoria linha a linha (blame)']).toContain('#L10-L20');
  });
  it('outros formatos', () => {
    expect(parseGithubUrl('git@github.com:ana/site.git')).toMatchObject({ kind: 'clone', owner: 'ana', repo: 'site' });
    expect(parseGithubUrl('github.com/ana/site/pull/42')).toMatchObject({ kind: 'pull request', number: 42 });
    expect(parseGithubUrl(`${GH}/ana/site/issues/7`)).toMatchObject({ kind: 'issue', number: 7 });
    expect(parseGithubUrl(`${GH}/ana/site/releases/tag/v2.0`)).toMatchObject({ kind: 'release', tag: 'v2.0' });
    expect(parseGithubUrl(`${GH}/ana/site/tree/dev/docs`)).toMatchObject({ kind: 'pasta', ref: 'dev', path: 'docs' });
    expect(parseGithubUrl('https:' + '//raw.githubusercontent.com/ana/site/main/a/b.md')).toMatchObject({ kind: 'arquivo bruto', ref: 'main', path: 'a/b.md' });
    expect(parseGithubUrl(`${GH}/ana`)).toMatchObject({ kind: 'usuário', owner: 'ana' });
    expect(() => parseGithubUrl('https:' + '//gitlab.com/a/b')).toThrow();
  });
});

describe('IPv4', () => {
  it('lê e converte', () => {
    for (const t of ['192.168.0.1', '3232235521', '0xC0A80001', '11000000.10101000.00000000.00000001', '::ffff:192.168.0.1']) expect(parseAnyIpv4(t)).toBe(3232235521);
    const f = ipv4Formats(3232235521);
    expect(f).toMatchObject({ hex: '0xC0A80001', hexDotted: '0xC0.0xA8.0x00.0x01', octalDotted: '0300.0250.00.01', reverseDns: '1.0.168.192.in-addr.arpa', ipv6Mapped: '::ffff:192.168.0.1' });
    expect(f.binary).toBe('11000000.10101000.00000000.00000001');
    expect(() => parseAnyIpv4('4294967296')).toThrow();
    expect(() => parseAnyIpv4('abc')).toThrow();
  });
});

describe('comandos Git', () => {
  it('busca sem acento', () => {
    expect(searchGitRecipes('ultimo commit').length).toBeGreaterThanOrEqual(2);
    expect(searchGitRecipes('stash').every((r) => r.commands.includes('stash') || r.title.toLowerCase().includes('guard'))).toBe(true);
    expect(searchGitRecipes('').length).toBe(GIT_RECIPES.length);
  });
});
