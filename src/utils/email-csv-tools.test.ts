import { describe, expect, it } from 'vitest';
import { decodeMimeWords, parseEml } from './eml';
import { cleanEmailList } from './email-list';
import {
  diffCsvTables,
  joinCsvTables,
  mergeCsvTables,
  parseCsvTable,
  pivotCsvTable,
  renderTemplate,
  splitCsvByColumn,
  splitCsvByRows,
} from './csv-ops';

describe('eml', () => {
  it('decodifica EML multipart, cabeçalhos de autenticação e alerta de Reply-To diferente', () => {
    const raw = [
      'From: "Suporte" <suporte@empresa.com>',
      'To: cliente@exemplo.com',
      'Reply-To: golpista@outro.com',
      'Subject: =?UTF-8?B?T2zDoSBtdW5kbw==?=',
      'Authentication-Results: mx.google.com; spf=pass; dkim=pass; dmarc=pass',
      'Content-Type: multipart/alternative; boundary="b1"',
      '',
      '--b1',
      'Content-Type: text/plain; charset=utf-8',
      '',
      'Texto puro',
      '--b1',
      'Content-Type: text/html; charset=utf-8',
      '',
      '<p>Olá</p>',
      '--b1--',
    ].join('\r\n');

    const parsed = parseEml(raw);
    expect(parsed.subject).toBe('Olá mundo');
    expect(parsed.replyToMismatch).toBe(true);
    expect(parsed.auth).toEqual({ spf: 'pass', dkim: 'pass', dmarc: 'pass' });
    expect(parsed.textBody.trim()).toBe('Texto puro');
    expect(parsed.htmlBody.trim()).toBe('<p>Olá</p>');
    expect(decodeMimeWords('=?UTF-8?Q?Teste_123?=')).toBe('Teste 123');
  });
});

describe('email-list', () => {
  it('limpa duplicados, corrige erros comuns e separa corporativos', () => {
    const rep = cleanEmailList('Ana@gmial.com, ana@gmail.com, joao@empresa.com.br, invalido@', true);
    expect(rep.uniqueValid).toEqual(['ana@gmail.com', 'joao@empresa.com.br']);
    expect(rep.typos).toHaveLength(1);
    expect(rep.invalid).toEqual(['invalido@']);
    expect(rep.freeCount).toBe(1);
    expect(rep.corpCount).toBe(1);

    const filtered = cleanEmailList('123456@cpf.com, teste@cpf.com, real@empresa.com', {
      excludeText: '@cpf.com',
    });
    expect(filtered.uniqueValid).toEqual(['real@empresa.com']);
    expect(filtered.excludedCount).toBe(2);

    const noDigits = cleanEmailList('123456@dominio.com, ana@dominio.com', { excludeNumericLocal: true });
    expect(noDigits.uniqueValid).toEqual(['ana@dominio.com']);
  });
});

describe('csv-ops', () => {
  it('faz mala direta, diff, PROCV/join, merge, split e pivot', () => {
    const a = parseCsvTable('id;nome;valor\n1;Ana;100\n2;Bruno;200');
    const b = parseCsvTable('id;nome;valor;uf\n1;Ana;150;SP\n3;Carla;300;RJ');

    expect(renderTemplate('Olá {{nome}}: {{valor}}', a.headers, a.rows[0])).toBe('Olá Ana: 100');

    const diff = diffCsvTables(a, b, 'id');
    expect(diff.added).toHaveLength(1);
    expect(diff.removed).toHaveLength(1);
    expect(diff.changed[0].diffs[0]).toEqual({ col: 'valor', before: '100', after: '150' });

    const joined = joinCsvTables(a, b, 'id', 'id', 'left');
    expect(joined.headers).toContain('uf');
    expect(joined.rows[0][joined.headers.indexOf('uf')]).toBe('SP');

    const merged = mergeCsvTables([
      { name: 'a.csv', table: a },
      { name: 'b.csv', table: b },
    ], true);
    expect(merged.headers[0]).toBe('_arquivo');
    expect(merged.rows).toHaveLength(4);

    expect(splitCsvByRows(a, 1)).toHaveLength(2);
    expect(splitCsvByColumn(a, 'nome')).toHaveLength(2);

    const sales = parseCsvTable('cat,val\nA,10\nA,20\nB,5');
    const piv = pivotCsvTable(sales, 'cat', 'val', 'sum');
    expect(piv.rows).toEqual([
      ['A', '2', '30'],
      ['B', '1', '5'],
    ]);
  });
});
