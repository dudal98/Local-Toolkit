/** Desenha texto num canvas (com quebra de linha automática) para exportar como imagem. */
import { createCanvas, get2d } from './canvas';

export type Align = 'left' | 'center' | 'right';

export interface TextImageOptions {
  text: string;
  font: string; // família CSS
  size: number;
  bold: boolean;
  italic: boolean;
  lineHeight: number; // multiplicador
  color: string;
  background: string | null; // null = transparente
  padding: number;
  align: Align;
  maxWidth: number; // 0 = sem quebra automática
  outlineColor: string;
  outlineWidth: number;
  scale: number;
}

/**
 * Quebra cada parágrafo em linhas que cabem em `maxWidth`. Palavras maiores que a
 * largura são cortadas por letra. Linhas em branco são mantidas.
 */
export function wrapText(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  const out: string[] = [];
  for (const paragraph of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (maxWidth <= 0) {
      out.push(paragraph);
      continue;
    }
    let line = '';
    for (const token of paragraph.split(/(\s+)/).filter(Boolean)) {
      if (/^\s+$/.test(token)) {
        if (line !== '') line += token;
        continue;
      }
      if (measure(line + token) <= maxWidth) {
        line += token;
        continue;
      }
      if (line.trim() !== '') out.push(line.trimEnd());
      line = '';
      // Palavra maior que a largura: corta por caractere.
      for (const ch of token) {
        if (line !== '' && measure(line + ch) > maxWidth) {
          out.push(line);
          line = '';
        }
        line += ch;
      }
    }
    out.push(line.trimEnd());
  }
  return out;
}

export function cssFont(o: Pick<TextImageOptions, 'font' | 'size' | 'bold' | 'italic'>, scale = 1): string {
  return `${o.italic ? 'italic ' : ''}${o.bold ? '700' : '400'} ${o.size * scale}px ${o.font}`;
}

export function renderTextImage(o: TextImageOptions): HTMLCanvasElement {
  const s = o.scale;
  const measureCtx = get2d(createCanvas(1, 1));
  measureCtx.font = cssFont(o, s);
  const measure = (t: string) => measureCtx.measureText(t).width;
  const lines = wrapText(o.text || ' ', o.maxWidth * s, measure);
  const lineH = o.size * o.lineHeight * s;
  const outline = o.outlineWidth > 0 ? o.outlineWidth * s : 0;
  const textW = Math.max(1, ...lines.map(measure));
  const width = Math.ceil(textW + o.padding * 2 * s + outline * 2);
  const height = Math.ceil(lines.length * lineH + o.padding * 2 * s + outline * 2);

  const canvas = createCanvas(width, height);
  const ctx = get2d(canvas);
  if (o.background) {
    ctx.fillStyle = o.background;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.font = cssFont(o, s);
  ctx.textBaseline = 'middle';
  ctx.textAlign = o.align;
  ctx.lineJoin = 'round';
  const left = o.padding * s + outline;
  const x = o.align === 'left' ? left : o.align === 'right' ? width - left : width / 2;
  lines.forEach((line, i) => {
    const y = o.padding * s + outline + lineH * i + lineH / 2;
    if (outline > 0) {
      ctx.strokeStyle = o.outlineColor;
      ctx.lineWidth = outline * 2;
      ctx.strokeText(line, x, y);
    }
    ctx.fillStyle = o.color;
    ctx.fillText(line, x, y);
  });
  return canvas;
}
