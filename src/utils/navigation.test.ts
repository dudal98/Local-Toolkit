import { describe, expect, it } from 'vitest';
import { matchesSearch, normalizeSearch } from './search';
import { hashForTool, toolIdFromHash } from './tool-route';
import { pushRecent, toggleInList } from './tool-prefs';

describe('busca sem acento', () => {
  const tool = { name: 'Cortador de Áudio', description: 'Conversão e corte', keywords: ['mp3'] };
  it('normaliza acentos, caixa e espaços', () => {
    expect(normalizeSearch('  ÁUDIO   Conversão ')).toBe('audio conversao');
  });
  it('encontra sem acento e com várias palavras', () => {
    expect(matchesSearch(tool, 'audio')).toBe(true);
    expect(matchesSearch(tool, 'conversao mp3')).toBe(true);
    expect(matchesSearch(tool, 'video')).toBe(false);
    expect(matchesSearch(tool, '')).toBe(true);
  });
});

describe('endereço por ferramenta', () => {
  const ids = new Set(['email-list-cleaner', 'pdf-merge']);
  it('lê o id do hash só se a ferramenta existir', () => {
    expect(toolIdFromHash('#/email-list-cleaner', ids)).toBe('email-list-cleaner');
    expect(toolIdFromHash('#pdf-merge', ids)).toBe('pdf-merge');
    expect(toolIdFromHash('#/nao-existe', ids)).toBeNull();
    expect(toolIdFromHash('', ids)).toBeNull();
  });
  it('monta o hash', () => {
    expect(hashForTool('pdf-merge')).toBe('#/pdf-merge');
    expect(hashForTool(null)).toBe('');
  });
});

describe('favoritas e recentes', () => {
  it('recentes: mais nova no topo, sem repetir, com limite', () => {
    expect(pushRecent(['a', 'b', 'c'], 'b', 3)).toEqual(['b', 'a', 'c']);
    expect(pushRecent(['a', 'b', 'c'], 'd', 3)).toEqual(['d', 'a', 'b']);
  });
  it('favoritas: alterna', () => {
    expect(toggleInList(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggleInList(['a', 'b'], 'a')).toEqual(['b']);
  });
});
