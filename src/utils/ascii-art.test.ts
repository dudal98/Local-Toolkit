import { describe, expect, it } from 'vitest';
import { ASCII_FONTS, asciiSafe, frameAscii, loadAsciiFont, renderAscii } from './ascii-art';

describe('ASCII art', () => {
  it('troca acentos e símbolos fora do ASCII', () => {
    expect(asciiSafe('Ação “ok” — já')).toBe('Acao "ok" - ja');
  });
  it('desenha com a fonte padrão', async () => {
    await loadAsciiFont('Standard');
    const art = renderAscii('Hi', 'Standard', { layout: 'default', width: 0 });
    expect(art.split('\n').length).toBeGreaterThanOrEqual(4);
    expect(art).toContain('_');
    expect(art.split('\n').every((l) => l === l.trimEnd())).toBe(true);
  });
  it('todas as fontes carregam e desenham', async () => {
    for (const f of ASCII_FONTS) {
      await loadAsciiFont(f.id);
      expect(renderAscii('Ok', f.id, { layout: 'default', width: 0 }).trim().length, f.id).toBeGreaterThan(0);
    }
  });
  it('molduras', () => {
    expect(frameAscii('ab\nc', 'box')).toBe('+----+\n| ab |\n| c  |\n+----+');
    expect(frameAscii('ab', 'comment-hash')).toBe('# ab');
    expect(frameAscii('ab', 'comment-js')).toBe('/*\n * ab\n */');
  });
});
