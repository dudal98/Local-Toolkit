import { describe, expect, it } from 'vitest';
import { TOOLS } from '../registry/tools';
import { classifyText, clearPendingFiles, matchesAccept, setPendingFiles, takePendingFiles } from './drop-router';

describe('texto colado', () => {
  const cases: Array<[string, string]> = [
    ['eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc', 'Token JWT'],
    ['curl -X POST -d "a=1" exemplo', 'Comando cURL'],
    ['https:' + '//exemplo.com/a?b=1', 'Endereço (URL)'],
    ['{"a": [1, 2]}', 'JSON'],
    ['<svg viewBox="0 0 1 1"></svg>', 'Imagem SVG'],
    ['<div><p>Olá</p></div>', 'HTML'],
    ['#b9ff66', 'Cor'],
    ['*/5 * * * 1-5', 'Expressão cron'],
    ['select * from clientes', 'SQL'],
    ['nome;idade\nAna;30\nBia;25', 'Tabela (CSV)'],
    ['a\tb\n1\t2', 'Tabela (TSV)'],
    ['# Título\n\nTexto com [link](x.md)', 'Markdown'],
    ['SGVsbG8gbXVuZG8sIHRleHRvIGVtIGJhc2U2NA==', 'Base64 ou código'],
    ['Um texto qualquer, com vírgula e ponto.', 'Texto'],
  ];
  it.each(cases)('reconhece %s', (text, label) => {
    expect(classifyText(text).label).toBe(label);
  });

  it('só indica ferramentas que existem', () => {
    const ids = new Set(TOOLS.map((t) => t.id));
    for (const [text] of cases) for (const id of classifyText(text).toolIds) expect(ids.has(id), id).toBe(true);
    expect(classifyText('{"a":1}').fileName).toBe('colado.json');
  });
});

describe('entrega para a ferramenta', () => {
  const file = (name: string, type: string) => new File(['x'], name, { type });

  it('confere o accept', () => {
    expect(matchesAccept(file('a.PNG', 'image/png'), 'image/*')).toBe(true);
    expect(matchesAccept(file('a.pdf', 'application/pdf'), '.pdf,image/*')).toBe(true);
    expect(matchesAccept(file('a.pdf', 'application/pdf'), 'image/*')).toBe(false);
    expect(matchesAccept(file('a.csv', ''), undefined)).toBe(true);
  });

  it('entrega uma vez e só para campo compatível', () => {
    setPendingFiles([file('a.png', 'image/png'), file('b.png', 'image/png')]);
    expect(takePendingFiles('.pdf')).toBeNull();
    expect(takePendingFiles('image/*', false)).toHaveLength(1);
    expect(takePendingFiles('image/*')).toBeNull();
    setPendingFiles([file('a.png', 'image/png')]);
    clearPendingFiles();
    expect(takePendingFiles()).toBeNull();
  });
});
