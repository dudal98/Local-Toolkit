import { describe, expect, it } from 'vitest';
import { generateHexCodes } from './hex-gen';
import { vectorizePixels } from './vectorize';
import { extractWikilinks, obsidianToStandardMarkdown } from './obsidian-md';

describe('hex-gen', () => {
  it('gera códigos hexadecimais com tamanho, prefixo e separador corretos', () => {
    const list = generateHexCodes({ bytes: 8, count: 5, uppercase: true, prefix0x: true, separator: '' });
    expect(list).toHaveLength(5);
    expect(list[0]).toMatch(/^0x[0-9A-F]{16}$/);

    const mac = generateHexCodes({ bytes: 6, count: 1, uppercase: false, prefix0x: false, separator: ':' });
    expect(mac[0]).toMatch(/^[0-9a-f]{2}(:[0-9a-f]{2}){5}$/);
  });
});

describe('vectorize', () => {
  it('vetoriza imagem bitmap em paths SVG fechados', () => {
    const w = 4;
    const h = 4;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 1; y <= 2; y++) {
      for (let x = 1; x <= 2; x++) {
        const i = (y * w + x) * 4;
        data[i] = 10;
        data[i + 1] = 20;
        data[i + 2] = 30;
        data[i + 3] = 255;
      }
    }
    const res = vectorizePixels({ data, width: w, height: h }, {
      mode: 'mono',
      colors: 2,
      threshold: 128,
      simplify: 0,
      ignoreWhite: true,
      monoColor: '#0f172a',
    });
    expect(res.colorCount).toBe(1);
    expect(res.pathCount).toBe(1);
    expect(res.svg).toContain('<path d="M1 1');
    expect(res.svg).toContain('fill="#0f172a"');
  });
});

describe('obsidian-md', () => {
  it('extrai e converte wikilinks e embeds para Markdown padrão', () => {
    const src = 'Veja [[Nota Legal#Seção|Apelido]] e ![[foto.png|Capa]]';
    const links = extractWikilinks(src);
    expect(links).toHaveLength(2);
    expect(links[0]).toMatchObject({ note: 'Nota Legal', heading: 'Seção', alias: 'Apelido', isEmbed: false });
    expect(links[1].isEmbed).toBe(true);

    const out = obsidianToStandardMarkdown(src);
    expect(out).toBe('Veja [Apelido](nota-legal.md#secao) e ![Capa](foto.png)');
  });
});
