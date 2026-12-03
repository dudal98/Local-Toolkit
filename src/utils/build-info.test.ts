import { describe, expect, it } from 'vitest';
import { BUILD_INFO, makeVersion, parseGitLog } from './build-info';

describe('versão e novidades', () => {
  it('monta a versão pelo número de commits', () => {
    expect(makeVersion('1.0.0', 14)).toBe('v1.14');
    expect(makeVersion('2.3.1', 7)).toBe('v2.7');
  });
  it('lê o git log, junta parágrafos e tira a coautoria', () => {
    const raw =
      'abc1234\x1f2026-12-03T08:00:00-03:00\x1fOnda 3B-6: PDF\x1f10 ferramentas novas,\nleitor e inspetor.\n\nOutro parágrafo.\n\nCo-Authored-By: Fulano <x@y>\n\x1e\n' +
      'def5678\x1f2026-12-02T10:00:00-03:00\x1fCommit sem corpo\x1f\x1e\n';
    const log = parseGitLog(raw);
    expect(log).toEqual([
      { hash: 'abc1234', date: '2026-12-03T08:00:00-03:00', title: 'Onda 3B-6: PDF', details: ['10 ferramentas novas, leitor e inspetor.', 'Outro parágrafo.'] },
      { hash: 'def5678', date: '2026-12-02T10:00:00-03:00', title: 'Commit sem corpo', details: [] },
    ]);
  });
  it('tem valor neutro fora do build do Vite', () => {
    expect(typeof BUILD_INFO.version).toBe('string');
  });
});
