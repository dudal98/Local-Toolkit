import { describe, expect, it } from 'vitest';
import {
  buildChartSvg,
  chartSeries,
  csvToSqlInserts,
  escapeJsonString,
  filterRows,
  flattenJson,
  formatTable,
  jsonToSqlInserts,
  jsonToTypeScript,
  mergeColumns,
  splitColumn,
  unescapeJsonString,
  unflattenJson,
  validateCsv,
  type Table,
} from './data-extra';

describe('achatar e desachatar JSON', () => {
  const nested = { a: { b: [1, { c: true }], vazio: {}, lista: [] }, d: null, 'e.f': 'x' };

  it('achata com separador e índices', () => {
    expect(flattenJson(nested)).toEqual({ 'a.b.0': 1, 'a.b.1.c': true, 'a.vazio': {}, 'a.lista': [], d: null, 'e.f': 'x' });
    expect(flattenJson({ a: [1, 2] }, '/', true)).toEqual({ 'a[0]': 1, 'a[1]': 2 });
    expect(flattenJson(5)).toEqual({ $: 5 });
  });

  it('ida e volta preserva estrutura (sem chaves com o separador)', () => {
    const v = { a: { b: [1, { c: true }], vazio: {}, lista: [] }, d: null };
    expect(unflattenJson(flattenJson(v) as Record<string, unknown>)).toEqual(v);
    expect(unflattenJson({ 'x[0].y': 1, 'x[1].y': 2 })).toEqual({ x: [{ y: 1 }, { y: 2 }] });
    expect(unflattenJson({ '0': 'a', '1': 'b' })).toEqual(['a', 'b']);
  });

  it('bloqueia poluição de protótipo', () => {
    expect(() => unflattenJson({ '__proto__.polluted': true })).toThrow(/não permitida/);
    expect(() => unflattenJson({ 'a.constructor.prototype.x': 1 })).toThrow(/não permitida/);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe('escapar strings JSON', () => {
  it('ida e volta com aspas, barras e quebras', () => {
    const t = 'Linha 1\n"aspas" \\ barra\ttab ☕';
    const e = escapeJsonString(t);
    expect(e).toBe('Linha 1\\n\\"aspas\\" \\\\ barra\\ttab ☕');
    expect(unescapeJsonString(e)).toBe(t);
    expect(unescapeJsonString(`"${e}"`)).toBe(t);
    expect(unescapeJsonString('\\u00e1')).toBe('á');
  });
  it('erro claro em escape inválido', () => {
    expect(() => unescapeJsonString('abc\\q')).toThrow(/inválida/);
  });
});

describe('JSON → TypeScript', () => {
  it('interfaces aninhadas, opcionais, uniões e chaves inválidas', () => {
    const ts = jsonToTypeScript({
      id: 1,
      nome: 'Ana',
      tags: ['a'],
      usuarios: [
        { id: 1, email: 'a@x.com', admin: true },
        { id: 2, email: null },
      ],
      'chave-com-hifen': 1.5,
      vazio: [],
    });
    expect(ts).toContain('export interface Root {');
    expect(ts).toContain('  tags: string[];');
    expect(ts).toContain('  usuarios: Usuario[];');
    expect(ts).toContain('export interface Usuario {');
    expect(ts).toContain('  email: string | null;');
    expect(ts).toContain('  admin?: boolean;');
    expect(ts).toContain('  "chave-com-hifen": number;');
    expect(ts).toContain('  vazio: unknown[];');
    expect(ts.indexOf('interface Root')).toBeLessThan(ts.indexOf('interface Usuario'));
  });
  it('type, readonly e raiz não-objeto', () => {
    expect(jsonToTypeScript({ a: 1 }, { rootName: 'Cfg', useType: true, readonly: true })).toBe('export type Cfg = {\n  readonly a: number;\n};');
    expect(jsonToTypeScript([1, 'a'], { rootName: 'Lista', useType: false, readonly: false })).toBe('export type Lista = (string | number)[];'.replace('(string | number)', '(number | string)'));
  });
});

describe('SQL INSERT', () => {
  it('JSON com colunas variadas, aninhados e aspas', () => {
    const sql = jsonToSqlInserts(
      [
        { id: 1, nome: "D'Ávila", ativo: true },
        { id: 2, meta: { x: 1 }, 'nome completo': null },
      ],
      { table: 'pessoas', multiRow: false, createTable: false },
    );
    expect(sql.split('\n')).toEqual([
      `INSERT INTO pessoas (id, nome, ativo, meta, "nome completo") VALUES (1, 'D''Ávila', TRUE, NULL, NULL);`,
      `INSERT INTO pessoas (id, nome, ativo, meta, "nome completo") VALUES (2, NULL, NULL, '{"x":1}', NULL);`,
    ]);
    expect(() => jsonToSqlInserts([1, 2])).toThrow(/lista de objetos/);
  });

  it('CSV com números brasileiros, CEP como texto, NULL e CREATE TABLE', () => {
    const sql = csvToSqlInserts(
      ['nome', 'valor', 'cep'],
      [
        ['Ana', '1.234,56', '01310-100'],
        ['Bia', '', '04538133'],
      ],
      { table: 'itens', multiRow: true, createTable: true },
    );
    expect(sql).toContain('CREATE TABLE itens (\n  nome VARCHAR(16),\n  valor NUMERIC,\n  cep VARCHAR(16)\n);');
    expect(sql).toContain("INSERT INTO itens (nome, valor, cep) VALUES\n  ('Ana', 1234.56, '01310-100'),\n  ('Bia', NULL, '04538133');");
  });
});

describe('dividir, juntar e filtrar', () => {
  const t: Table = {
    headers: ['nome', 'cidade', 'idade'],
    rows: [
      ['Ana Maria Silva', 'São Paulo', '28'],
      ['Bruno Costa', 'Curitiba', '35'],
      ['Carla', '', '1.200'],
    ],
  };

  it('divide em colunas numeradas, com limite de partes', () => {
    const s = splitColumn(t, 0, ' ');
    expect(s.headers).toEqual(['nome_1', 'nome_2', 'nome_3', 'cidade', 'idade']);
    expect(s.rows[2]).toEqual(['Carla', '', '', '', '1.200']);
    expect(splitColumn(t, 0, ' ', 2).rows[0].slice(0, 2)).toEqual(['Ana', 'Maria Silva']);
  });

  it('junta colunas ignorando vazias e mantendo posição', () => {
    const m = mergeColumns(t, [1, 0], ' - ', 'resumo');
    expect(m.headers).toEqual(['resumo', 'idade']);
    expect(m.rows[0]).toEqual(['Ana Maria Silva - São Paulo', '28']);
    expect(m.rows[2]).toEqual(['Carla', '1.200']);
    expect(mergeColumns(t, [0, 1], ' ', 'x', true).headers).toEqual(['x', 'nome', 'cidade', 'idade']);
  });

  it('filtra por texto, número, vazio e regex', () => {
    expect(filterRows(t, 1, 'contains', 'são').table.rows).toHaveLength(1);
    expect(filterRows(t, 2, 'gt', '30').table.rows.map((r) => r[0])).toEqual(['Bruno Costa', 'Carla']);
    expect(filterRows(t, 1, 'empty', '').table.rows.map((r) => r[0])).toEqual(['Carla']);
    expect(filterRows(t, 0, 'regex', '^[ab]').table.rows).toHaveLength(2);
    expect(filterRows(t, 0, 'regex', '(').error).toMatch(/inválida/);
  });
});

describe('validação de CSV', () => {
  it('CSV correto, inclusive com quebra dentro de aspas', () => {
    const v = validateCsv('a,b\n1,"x\ny"\n2,3\n');
    expect(v).toEqual({ valid: true, rows: 2, columns: 2, issues: [] });
  });
  it('aponta linha física de colunas erradas, aspas abertas e cabeçalhos', () => {
    const v = validateCsv('id,nome,id\n1,"a\nb"\n2,c,d,e\n\n3,"x"y,z\n4,"aberta');
    expect(v.valid).toBe(false);
    const byLine = v.issues.map((i) => `${i.line}:${i.severity}:${i.message}`);
    expect(byLine).toContain('1:aviso:Cabeçalho repetido: "id".');
    expect(byLine).toContain('2:erro:Tem 2 coluna(s); o cabeçalho tem 3.');
    expect(byLine).toContain('4:erro:Tem 4 coluna(s); o cabeçalho tem 3.');
    expect(byLine).toContain('5:aviso:Linha vazia.');
    expect(byLine).toContain('6:erro:Texto depois de fechar as aspas de um campo.');
    expect(byLine).toContain('7:erro:Aspas abertas e nunca fechadas.');
  });
  it('arquivo vazio', () => {
    expect(validateCsv('').valid).toBe(false);
  });
});

describe('formatos de saída', () => {
  const t: Table = { headers: ['nome', 'obs'], rows: [['Ana', 'a|b'], ['Bruno Costa', 'linha\nquebrada']] };
  it('Markdown escapa barra vertical e alinha', () => {
    expect(formatTable(t, 'markdown')).toBe(
      ['| nome        | obs            |', '| ----------- | -------------- |', '| Ana         | a\\|b           |', '| Bruno Costa | linha quebrada |'].join('\n'),
    );
  });
  it('texto alinhado e CSV com todas as aspas', () => {
    expect(formatTable({ headers: ['a', 'bb'], rows: [['xyz', '1']] }, 'aligned')).toBe('a    bb\n---  --\nxyz  1');
    expect(formatTable({ headers: ['a'], rows: [['x"y']] }, 'quoteAll', ';')).toBe('"a"\n"x""y"');
  });
});

describe('gráfico', () => {
  const t: Table = {
    headers: ['cidade', 'vendas'],
    rows: [
      ['SP', '10'],
      ['RJ', '5,5'],
      ['SP', '20'],
      ['<b>', 'x'],
    ],
  };
  it('agrega por rótulo', () => {
    expect(chartSeries(t, 0, 1, 'sum')).toEqual([
      { label: 'SP', value: 30 },
      { label: 'RJ', value: 5.5 },
      { label: '<b>', value: 0 },
    ]);
    expect(chartSeries(t, 0, 1, 'count')[0]).toEqual({ label: 'SP', value: 2 });
    expect(chartSeries(t, 0, 1, 'avg')[0]).toEqual({ label: 'SP', value: 15 });
    expect(chartSeries(t, 0, 1, 'none')).toHaveLength(3);
  });
  it('SVG autônomo, sem script e com rótulos escapados', () => {
    const svg = buildChartSvg(chartSeries(t, 0, 1, 'sum'), 'bar', 'Vendas <2026>', '#B9FF66');
    expect(svg.startsWith('<svg xmlns=')).toBe(true);
    expect(svg).toContain('&lt;b&gt;');
    expect(svg).toContain('Vendas &lt;2026&gt;');
    expect(svg).not.toMatch(/<script|on\w+=|<b>/i);
    expect(buildChartSvg(chartSeries(t, 0, 1, 'sum'), 'line')).toContain('<polyline');
  });
});
