import { describe, expect, it } from 'vitest';
import { isValidCnpj, isValidCpf } from './security';
import {
  analyzeColumns,
  buildInClause,
  cleanCsv,
  diffJson,
  formatSql,
  formatXml,
  generateMockRows,
  inferJsonSchema,
  minifySql,
  minifyXml,
  parseLooseNumber,
  queryJsonPath,
  rowsToSqlInserts,
  serializeCsv,
  validateXml,
} from './data-studio';

describe('CSV', () => {
  it('serializa com aspas quando necessário', () => {
    expect(serializeCsv([['Silva, Ana', '28'], ['x"y', '']], ',')).toBe('"Silva, Ana",28\n"x""y",');
    expect(serializeCsv([['a\tb', 'c']], '\t')).toBe('"a\tb"\tc');
  });
  it('interpreta números BR e internacionais', () => {
    expect(parseLooseNumber('1.234,56')).toBe(1234.56);
    expect(parseLooseNumber('1234.5')).toBe(1234.5);
    expect(parseLooseNumber('R$ 10,00')).toBe(10);
    expect(parseLooseNumber('abc')).toBeNull();
  });
  it('analisa colunas', () => {
    const stats = analyzeColumns(['n', 'v', 'e'], [['a', '1', 'x@y.com'], ['b', '3', ''], ['a', '2', 'z@w.org']]);
    expect(stats[0]).toMatchObject({ type: 'texto', unique: 2 });
    expect(stats[1]).toMatchObject({ type: 'inteiro', min: 1, max: 3, mean: 2 });
    expect(stats[2]).toMatchObject({ type: 'e-mail', empty: 1 });
  });
  it('limpa, deduplica e ordena', () => {
    const r = cleanCsv(['n', 'v'], [[' b ', '10'], ['a', '9'], ['', ''], ['b', '10']], { trimCells: true, removeEmptyRows: true, dedupe: true, sortColumn: 1, sortDirection: 'asc' });
    expect(r.rows).toEqual([['a', '9'], ['b', '10']]);
    expect(r.removedEmpty).toBe(1);
    expect(r.removedDuplicates).toBe(1);
  });
});

describe('JSON', () => {
  it('infere schema com formatos e required', () => {
    const s = inferJsonSchema({ id: 1, name: 'Local', active: true, tags: ['offline'], when: '2026-01-02', items: [{ a: 1, b: 2 }, { a: 1.5 }] });
    expect(s.type).toBe('object');
    expect(s.properties!.id.type).toBe('integer');
    expect(s.properties!.tags).toMatchObject({ type: 'array', items: { type: 'string' } });
    expect(s.properties!.when.format).toBe('date');
    expect(s.properties!.items.items).toMatchObject({ type: 'object', required: ['a'] });
    expect(s.properties!.items.items!.properties!.a.type).toBe('number');
  });
  it('compara estruturas', () => {
    const d = diffJson({ a: 1, b: { c: [1, 2] }, x: 1 }, { a: 2, b: { c: [1] }, y: true });
    expect(d).toEqual([
      { path: '$.a', kind: 'changed', before: 1, after: 2 },
      { path: '$.b.c[1]', kind: 'removed', before: 2 },
      { path: '$.x', kind: 'removed', before: 1 },
      { path: '$.y', kind: 'added', after: true },
    ]);
  });
  it('consulta caminhos', () => {
    const v = { u: [{ id: 1 }, { id: 2 }] };
    expect(queryJsonPath(v, '$.u[*].id')).toEqual([1, 2]);
    expect(queryJsonPath(v, 'u[1].id')).toEqual([2]);
  });
});

describe('XML', () => {
  it('valida boa formação', () => {
    expect(validateXml('<root><item id="1">ok</item></root>')).toMatchObject({ valid: true, elements: 2, maxDepth: 2 });
    expect(validateXml('<root><a></b></root>').valid).toBe(false);
    expect(validateXml('<a/><b/>').error).toMatch(/raiz/);
    expect(validateXml('<root>').error).toMatch(/não fechada/);
    expect(validateXml('<?xml version="1.0"?>\n<!-- c --><r a=\'1\'/>').valid).toBe(true);
  });
  it('formata e minifica', () => {
    expect(formatXml('<root><item id="1">ok</item><e/></root>')).toBe('<root>\n  <item id="1">ok</item>\n  <e/>\n</root>');
    expect(minifyXml('<root>\n  <!-- x -->\n  <a> b </a>\n</root>')).toBe('<root><a>b</a></root>');
  });
});

describe('SQL', () => {
  it('gera IN escapando aspas', () => {
    expect(buildInClause("Ana\nO'Reilly\nBob", { quote: 'auto', dedupe: true })).toBe("IN ('Ana', 'O''Reilly', 'Bob')");
    expect(buildInClause('1,2,2,3', { quote: 'auto', dedupe: true, column: 'id' })).toBe('id IN (1, 2, 3)');
    expect(buildInClause('1,2,3', { quote: 'none', dedupe: false, column: 'id', chunkSize: 2 })).toBe('(id IN (1, 2)\n  OR id IN (3))');
  });
  it('formata e minifica', () => {
    const f = formatSql("select id, nome from usuarios u left join pedidos p on p.uid = u.id where u.ativo = 1 and nome like 'a%' order by nome");
    expect(f).toContain('SELECT\n  id,\n  nome\nFROM usuarios u\nLEFT JOIN pedidos p ON p.uid = u.id\nWHERE u.ativo = 1\n  AND nome LIKE \'a%\'\nORDER BY nome');
    expect(minifySql("SELECT  a ,\n b -- c\nFROM t WHERE x = 'a  b'")).toBe("SELECT a,b FROM t WHERE x='a  b'");
  });
});

describe('Dados fictícios', () => {
  it('é determinístico e gera documentos válidos', () => {
    const fields = [
      { name: 'id', type: 'id' as const },
      { name: 'cpf', type: 'cpf' as const },
      { name: 'cnpj', type: 'cnpj' as const },
      { name: 'nome', type: 'nome' as const },
      { name: 'n', type: 'inteiro' as const, min: 5, max: 7 },
    ];
    const a = generateMockRows(fields, 50, 7);
    expect(generateMockRows(fields, 50, 7)).toEqual(a);
    for (const r of a) {
      expect(isValidCpf(String(r.cpf))).toBe(true);
      expect(isValidCnpj(String(r.cnpj))).toBe(true);
      expect(Number(r.n)).toBeGreaterThanOrEqual(5);
      expect(Number(r.n)).toBeLessThanOrEqual(7);
    }
    expect(a[49].id).toBe(50);
  });
  it('gera INSERTs escapados', () => {
    expect(rowsToSqlInserts('t', [{ id: 1, nome: "O'Reilly", ok: true }])).toBe("INSERT INTO t (id, nome, ok) VALUES (1, 'O''Reilly', TRUE);");
  });
});
