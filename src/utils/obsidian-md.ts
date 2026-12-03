/**
 * Conversor de sintaxe Obsidian ([[wikilinks]], ![[embeds]], callouts) para Markdown padrão
 * e extrator de links internos.
 */

export interface ObsidianConvertOptions {
  convertWikilinks: boolean;
  convertEmbeds: boolean;
  slugifyTargets: boolean;
}

function slugifyNote(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function obsidianToStandardMarkdown(md: string, opts: ObsidianConvertOptions = { convertWikilinks: true, convertEmbeds: true, slugifyTargets: true }): string {
  let out = md;

  if (opts.convertEmbeds) {
    out = out.replace(/!\[\[([^\]|]+?)(?:\|([^\]]+))?\]\]/g, (_m, target: string, alias?: string) => {
      const clean = target.trim();
      const alt = (alias ?? clean).trim();
      return `![${alt}](${encodeURI(clean)})`;
    });
  }

  if (opts.convertWikilinks) {
    out = out.replace(/\[\[([^\]|#]+?)(?:#([^\]|]+))?(?:\|([^\]]+))?\]\]/g, (_m, note: string, heading?: string, alias?: string) => {
      const cleanNote = note.trim();
      const label = (alias ?? (heading ? `${cleanNote} > ${heading.trim()}` : cleanNote)).trim();
      const file = opts.slugifyTargets ? `${slugifyNote(cleanNote)}.md` : `${encodeURI(cleanNote)}.md`;
      const anchor = heading ? `#${slugifyNote(heading)}` : '';
      return `[${label}](${file}${anchor})`;
    });
  }

  return out;
}

export function extractWikilinks(md: string): Array<{ raw: string; note: string; heading?: string; alias?: string; isEmbed: boolean }> {
  const out: Array<{ raw: string; note: string; heading?: string; alias?: string; isEmbed: boolean }> = [];
  const re = /(!?)\[\[([^\]|#]+?)(?:#([^\]|]+))?(?:\|([^\]]+))?\]\]/g;
  for (const m of md.matchAll(re)) {
    out.push({
      raw: m[0],
      note: m[2].trim(),
      heading: m[3]?.trim(),
      alias: m[4]?.trim(),
      isEmbed: m[1] === '!',
    });
  }
  return out;
}
