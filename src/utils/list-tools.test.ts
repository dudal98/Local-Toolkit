import { describe, expect, it } from 'vitest';
import { compareLists, countItems, detectSeparator, filterList, joinList, numberStats, parseNumber, sortList, splitList } from './list-tools';

describe('separar e juntar listas', () => {
  it('detecta o separador', () => {
    expect(detectSeparator('a\nb')).toBe('newline');
    expect(detectSeparator('a;b,c')).toBe('semicolon');
    expect(detectSeparator('a, b')).toBe('comma');
    expect(detectSeparator('a b')).toBe('space');
  });
  it('separa limpando espaços e vazios', () => {
    expect(splitList(' maçã \r\n\nbanana\n', 'auto')).toEqual(['maçã', 'banana']);
    expect(splitList('a|b||c', 'custom', '|')).toEqual(['a', 'b', 'c']);
    expect(joinList(['a', 'b'], 'comma-space')).toBe('a, b');
  });
});

describe('ordenar', () => {
  const items = ['banana', 'Ábaco', 'item 10', 'item 2', 'abacate'];
  it('A→Z em português, com números naturais', () => {
    expect(sortList(items, 'az')).toEqual(['abacate', 'Ábaco', 'banana', 'item 2', 'item 10']);
    expect(sortList(['3', '10', 'x', '2,5'], 'num-asc')).toEqual(['2,5', '3', '10', 'x']);
    expect(sortList(['a', 'b', 'c'], 'reverse')).toEqual(['c', 'b', 'a']);
  });
  it('embaralhar mantém os itens', () => {
    expect(sortList(items, 'shuffle').sort()).toEqual([...items].sort());
  });
});

describe('únicos, repetidos e contagem', () => {
  const items = ['Ana', 'ana', 'Bia', 'Caio', 'Bia'];
  it('ignora maiúsculas e acentos quando pedido', () => {
    expect(filterList(items, 'unique')).toEqual(['Ana', 'Bia', 'Caio']);
    expect(filterList(items, 'duplicates')).toEqual(['Ana', 'Bia']);
    expect(filterList(items, 'singles')).toEqual(['Caio']);
    expect(filterList(items, 'unique', false)).toEqual(['Ana', 'ana', 'Bia', 'Caio']);
    expect(countItems(items)[0]).toEqual({ item: 'Ana', count: 2 });
  });
  it('compara duas listas', () => {
    const r = compareLists(['a', 'b', 'c'], ['B', 'd']);
    expect(r.both).toEqual(['b']);
    expect(r.onlyA).toEqual(['a', 'c']);
    expect(r.onlyB).toEqual(['d']);
    expect(r.union).toEqual(['a', 'b', 'c', 'd']);
  });
});

describe('números', () => {
  it('lê formatos brasileiro e americano', () => {
    expect(parseNumber('1.234,56')).toBe(1234.56);
    expect(parseNumber('1,234.56')).toBe(1234.56);
    expect(parseNumber('R$ 10,50')).toBe(10.5);
    expect(parseNumber('1.234')).toBe(1234);
    expect(parseNumber('0.5')).toBe(0.5);
    expect(parseNumber('(3)')).toBe(-3);
    expect(parseNumber('abc')).toBeNull();
  });
  it('soma, média e mediana', () => {
    const s = numberStats(['0,1', '0,2', 'x', '3'])!;
    expect(s.sum).toBe(3.3);
    expect(s.count).toBe(3);
    expect(s.ignored).toBe(1);
    expect(s.median).toBe(0.2);
    expect(s.max).toBe(3);
    expect(numberStats(['x'])).toBeNull();
  });
});
