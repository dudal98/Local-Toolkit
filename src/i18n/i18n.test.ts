import { describe, expect, it } from 'vitest';
import { TOOLS, CATEGORIES } from '../registry/tools';
import { CATEGORIES_EN, TOOLS_EN } from './registry-en';
import dict from './en';
import { createTranslator } from './dom';
import { interpolate } from './index';

// Marcadores {n}; {{coluna}} é sintaxe mostrada ao usuário, não marcador.
const placeholders = (s: string) => [...s.matchAll(/(?<!\{)\{(\w+)\}(?!\})/g)].map((m) => m[1]).sort().join(',');

describe('dicionário inglês', () => {
  it('toda ferramenta e categoria tem nome e descrição em inglês', () => {
    const missing = TOOLS.filter((t) => !TOOLS_EN[t.id]?.[0] || !TOOLS_EN[t.id]?.[1]).map((t) => t.id);
    expect(missing).toEqual([]);
    for (const c of CATEGORIES) expect(CATEGORIES_EN[c.id]?.label, c.id).toBeTruthy();
  });

  it('as traduções mantêm os mesmos marcadores {n} do português', () => {
    const wrong = Object.entries(dict).filter(([pt, en]) => placeholders(pt) !== placeholders(en));
    expect(wrong).toEqual([]);
  });

  it('não há tradução vazia', () => {
    expect(Object.entries(dict).filter(([, en]) => !en.trim())).toEqual([]);
  });
});

describe('tradução da página', () => {
  const tr = createTranslator({
    Baixar: 'Download',
    '{0} arquivos': '{0} files',
    'Página {0} de {1}': 'Page {0} of {1}',
    'Formato: {0}': 'Format: {0}',
    Imagem: 'Image',
  });

  it('traduz texto exato e mantém os espaços das pontas', () => {
    expect(tr('Baixar')).toBe('Download');
    expect(tr('  Baixar ')).toBe('  Download ');
    expect(tr('Nada a ver')).toBeNull();
  });

  it('traduz textos com números no lugar dos marcadores', () => {
    expect(tr('12 arquivos')).toBe('12 files');
    expect(tr('Página 3 de 10')).toBe('Page 3 of 10');
  });

  it('traduz também o valor do marcador quando ele está no dicionário', () => {
    expect(tr('Formato: Imagem')).toBe('Format: Image');
  });

  it('não traduz pela metade um texto que só começa igual a um modelo', () => {
    const tr2 = createTranslator({ 'Dia {0}': 'Day {0}' });
    expect(tr2('Dia 12')).toBe('Day 12');
    expect(tr2('Dia do mês')).toBeNull();
    expect(tr2('Dia útil')).toBeNull();
  });

  it('ignora números e símbolos soltos', () => {
    expect(tr('42')).toBeNull();
    expect(tr('—')).toBeNull();
  });

  it('interpolate troca só os marcadores conhecidos', () => {
    expect(interpolate('{a} e {b}', { a: 1 })).toBe('1 e {b}');
  });
});
