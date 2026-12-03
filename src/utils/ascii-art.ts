/**
 * Letreiros em ASCII art com FIGlet. As fontes vêm do pacote `figlet` (empacotadas
 * no site e carregadas só quando escolhidas): nada é buscado na internet.
 */
import figlet from 'figlet';

export type Layout = 'default' | 'full' | 'fitted';

export const ASCII_FONTS: ReadonlyArray<{ id: string; label: string; load: () => Promise<{ default: string }> }> = [
  { id: 'Standard', label: 'Padrão', load: () => import('figlet/importable-fonts/Standard.js') },
  { id: 'ANSI Shadow', label: 'Blocos com sombra', load: () => import('figlet/importable-fonts/ANSI Shadow.js') },
  { id: 'Big', label: 'Grande', load: () => import('figlet/importable-fonts/Big.js') },
  { id: 'Slant', label: 'Inclinada', load: () => import('figlet/importable-fonts/Slant.js') },
  { id: 'Small', label: 'Pequena', load: () => import('figlet/importable-fonts/Small.js') },
  { id: 'Mini', label: 'Mini', load: () => import('figlet/importable-fonts/Mini.js') },
  { id: 'Banner3', label: 'Faixa (#)', load: () => import('figlet/importable-fonts/Banner3.js') },
  { id: 'Block', label: 'Bloco', load: () => import('figlet/importable-fonts/Block.js') },
  { id: 'Shadow', label: 'Sombra', load: () => import('figlet/importable-fonts/Shadow.js') },
  { id: 'Doom', label: 'Doom', load: () => import('figlet/importable-fonts/Doom.js') },
  { id: 'Graffiti', label: 'Grafite', load: () => import('figlet/importable-fonts/Graffiti.js') },
  { id: 'Ghost', label: 'Fantasma', load: () => import('figlet/importable-fonts/Ghost.js') },
  { id: '3-D', label: '3D', load: () => import('figlet/importable-fonts/3-D.js') },
  { id: 'Larry 3D', label: '3D com perspectiva', load: () => import('figlet/importable-fonts/Larry 3D.js') },
  { id: 'Isometric1', label: 'Isométrica', load: () => import('figlet/importable-fonts/Isometric1.js') },
  { id: 'Colossal', label: 'Colossal', load: () => import('figlet/importable-fonts/Colossal.js') },
  { id: 'Big Money-ne', label: 'Cifrão ($)', load: () => import('figlet/importable-fonts/Big Money-ne.js') },
  { id: 'Bloody', label: 'Sangrenta', load: () => import('figlet/importable-fonts/Bloody.js') },
  { id: 'Electronic', label: 'Eletrônica', load: () => import('figlet/importable-fonts/Electronic.js') },
  { id: 'Speed', label: 'Velocidade', load: () => import('figlet/importable-fonts/Speed.js') },
  { id: 'Star Wars', label: 'Espacial', load: () => import('figlet/importable-fonts/Star Wars.js') },
  { id: 'Lean', label: 'Fina inclinada', load: () => import('figlet/importable-fonts/Lean.js') },
  { id: 'Script', label: 'Cursiva', load: () => import('figlet/importable-fonts/Script.js') },
];

const loaded = new Set<string>();

/** As fontes FIGlet só têm ASCII: tira acentos (ação → acao) para nenhuma letra sumir. */
export function asciiSafe(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/[^\x20-\x7e\n]/g, '?');
}

export async function loadAsciiFont(id: string): Promise<void> {
  if (loaded.has(id)) return;
  const font = ASCII_FONTS.find((f) => f.id === id);
  if (!font) throw new Error(`Fonte desconhecida: ${id}`);
  const { default: data } = await font.load();
  figlet.parseFont(id as Parameters<typeof figlet.parseFont>[0], data);
  loaded.add(id);
}

export interface AsciiOptions {
  layout: Layout;
  width: number; // 0 = sem limite
}

/** Desenha cada linha do texto separadamente e tira espaços sobrando à direita. */
export function renderAscii(text: string, fontId: string, o: AsciiOptions): string {
  return asciiSafe(text)
    .split('\n')
    .map((line) =>
      figlet.textSync(line || ' ', {
        font: fontId as Parameters<typeof figlet.parseFont>[0],
        horizontalLayout: o.layout,
        width: o.width > 0 ? o.width : undefined,
        whitespaceBreak: o.width > 0,
      }),
    )
    .join('\n')
    .split('\n')
    .map((l) => l.trimEnd())
    .join('\n')
    .replace(/^\n+|\n+$/g, '');
}

/** Moldura em volta do letreiro (para comentários de código, README etc.). */
export function frameAscii(art: string, style: 'none' | 'box' | 'comment-js' | 'comment-hash'): string {
  const lines = art.split('\n');
  if (style === 'comment-js') return ['/*', ...lines.map((l) => ` * ${l}`.trimEnd()), ' */'].join('\n');
  if (style === 'comment-hash') return lines.map((l) => `# ${l}`.trimEnd()).join('\n');
  if (style === 'box') {
    const w = Math.max(0, ...lines.map((l) => l.length));
    return [`+${'-'.repeat(w + 2)}+`, ...lines.map((l) => `| ${l.padEnd(w)} |`), `+${'-'.repeat(w + 2)}+`].join('\n');
  }
  return art;
}
