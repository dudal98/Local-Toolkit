/**
 * Legenda embutida no vídeo: cada legenda vira uma imagem PNG transparente do tamanho
 * do vídeo, desenhada no canvas (o mesmo desenho da prévia), e o FFmpeg sobrepõe as
 * imagens no tempo certo usando uma lista do concat.
 */
import type { Segment } from './transcribe';

export interface SubtitleStyle {
  /** Tamanho da letra em % da menor dimensão do vídeo. */
  size: number;
  color: string;
  /** Contorno preto (estilo TV) ou tarja atrás do texto. */
  look: 'outline' | 'box' | 'shadow';
  position: 'bottom' | 'middle' | 'top';
  uppercase: boolean;
  bold: boolean;
  /** Máximo de caracteres por linha. */
  lineChars: number;
}

export const DEFAULT_STYLE: SubtitleStyle = {
  size: 5.5,
  color: '#ffffff',
  look: 'outline',
  position: 'bottom',
  uppercase: false,
  bold: true,
  lineChars: 32,
};

const STAMP = /(\d+):(\d{2})(?::(\d{2}))?[.,](\d{1,3})/;

function parseStamp(text: string): number | null {
  const m = STAMP.exec(text.trim());
  if (!m) return null;
  const [h, mi, s] = m[3] === undefined ? [0, Number(m[1]), Number(m[2])] : [Number(m[1]), Number(m[2]), Number(m[3])];
  return h * 3600 + mi * 60 + s + Number(m[4].padEnd(3, '0')) / 1000;
}

/** Lê legendas SRT ou VTT. */
export function parseSubtitles(text: string): Segment[] {
  const blocks = text.replace(/\r/g, '').replace(/^\uFEFF/, '').split(/\n\s*\n/);
  const out: Segment[] = [];
  for (const block of blocks) {
    const lines = block.split('\n').filter((l) => l.trim());
    const i = lines.findIndex((l) => l.includes('-->'));
    if (i < 0) continue;
    const [a, b] = lines[i].split('-->');
    const start = parseStamp(a);
    const end = parseStamp(b);
    const body = lines
      .slice(i + 1)
      .join('\n')
      .replace(/<[^>]+>/g, '')
      .trim();
    if (start === null || end === null || !body || end <= start) continue;
    out.push({ start, end, text: body });
  }
  return out.sort((x, y) => x.start - y.start);
}

/** Quebra o texto em linhas de até `max` caracteres, sem cortar palavras. */
export function wrapCaption(text: string, max: number): string[] {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      if (line && (line + ' ' + word).length > max) {
        lines.push(line);
        line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    if (line) lines.push(line);
  }
  return lines;
}

/**
 * Divide segmentos longos em legendas curtas (no máximo `maxLines` linhas), repartindo
 * o tempo pela quantidade de caracteres. Fica no ritmo de Reels e TikTok.
 */
export function splitForCaptions(segments: readonly Segment[], lineChars: number, maxLines = 2): Segment[] {
  const out: Segment[] = [];
  for (const s of segments) {
    const lines = wrapCaption(s.text.replace(/\n/g, ' '), lineChars);
    if (lines.length <= maxLines) {
      out.push({ ...s, text: lines.join('\n') });
      continue;
    }
    const groups: string[][] = [];
    for (let i = 0; i < lines.length; i += maxLines) groups.push(lines.slice(i, i + maxLines));
    const total = groups.reduce((n, g) => n + g.join(' ').length, 0);
    let t = s.start;
    groups.forEach((g, i) => {
      const end = i === groups.length - 1 ? s.end : t + ((s.end - s.start) * g.join(' ').length) / total;
      out.push({ start: t, end, text: g.join('\n') });
      t = end;
    });
  }
  return out;
}

/** Desenha a legenda num contexto já limpo, do tamanho do vídeo. */
export function drawCaption(ctx: CanvasRenderingContext2D, width: number, height: number, text: string, style: SubtitleStyle): void {
  const lines = wrapCaption(style.uppercase ? text.toLocaleUpperCase('pt-BR') : text, style.lineChars);
  if (!lines.length) return;
  const font = Math.max(10, Math.round((Math.min(width, height) * style.size) / 100));
  const lineH = Math.round(font * 1.22);
  ctx.save();
  ctx.font = `${style.bold ? 800 : 500} ${font}px "Space Grotesk", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const blockH = lineH * lines.length;
  const margin = Math.round(height * 0.07);
  const top = style.position === 'top' ? margin : style.position === 'middle' ? (height - blockH) / 2 : height - margin - blockH;
  lines.forEach((line, i) => {
    const y = top + lineH * i + lineH / 2;
    if (style.look === 'box') {
      const w = ctx.measureText(line).width + font * 0.6;
      ctx.fillStyle = 'rgba(0,0,0,0.72)';
      ctx.fillRect(width / 2 - w / 2, y - lineH / 2, w, lineH);
    } else if (style.look === 'outline') {
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = Math.max(2, font * 0.16);
      ctx.strokeText(line, width / 2, y);
    } else {
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = font * 0.25;
      ctx.shadowOffsetY = font * 0.06;
    }
    ctx.fillStyle = style.color;
    ctx.fillText(line, width / 2, y);
    ctx.shadowColor = 'transparent';
  });
  ctx.restore();
}

/** Legenda ativa num instante (ou null). */
export function captionAt(segments: readonly Segment[], t: number): Segment | null {
  return segments.find((s) => t >= s.start && t < s.end) ?? null;
}

/**
 * Lista do concat do FFmpeg: alterna a imagem vazia com as imagens das legendas,
 * cada uma com a duração certa. A última entrada se repete (exigência do concat).
 */
export function buildConcatList(segments: readonly Segment[], duration: number, blank = 'vazio.png', name = (i: number) => `leg${i}.png`): string {
  const lines = ['ffconcat version 1.0'];
  const push = (file: string, seconds: number) => {
    if (seconds <= 0.001) return;
    lines.push(`file ${file}`, `duration ${seconds.toFixed(3)}`);
  };
  let t = 0;
  segments.forEach((s, i) => {
    const start = Math.max(t, s.start);
    const end = Math.min(duration, s.end);
    if (end <= start) return;
    push(blank, start - t);
    push(name(i), end - start);
    t = end;
  });
  push(blank, Math.max(0.04, duration - t));
  lines.push(`file ${blank}`);
  return `${lines.join('\n')}\n`;
}
