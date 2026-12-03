import { useEffect, useRef, useState } from 'react';
import { ColorField, DownloadButton, ErrorNote, Panel, RangeField, TextField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d, loadImageToCanvas, type LoadedImage } from '../../utils/canvas';
import { downloadBlob } from '../../utils/file';
import { wrapTextLines } from '../../utils/image-edit';

const MEME_FONT = "Impact, 'Arial Black', 'Helvetica Neue', sans-serif";

interface MemeOptions {
  top: string;
  bottom: string;
  fontScale: number; // % da largura
  fill: string;
  stroke: string;
  uppercase: boolean;
}

/** Modelo próprio (sem imagem): fundo liso para usar sem upload. */
function blankTemplate(): HTMLCanvasElement {
  const c = createCanvas(800, 800);
  const ctx = get2d(c);
  const g = ctx.createLinearGradient(0, 0, 800, 800);
  g.addColorStop(0, '#334155');
  g.addColorStop(1, '#0f172a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 800, 800);
  return c;
}

function drawCaption(ctx: CanvasRenderingContext2D, text: string, width: number, y: number, size: number, fromBottom: boolean) {
  if (!text.trim()) return;
  const lines = wrapTextLines(text, width * 0.92, (s) => ctx.measureText(s).width);
  const lineH = size * 1.1;
  let cursor = fromBottom ? y - lines.length * lineH : y;
  for (const line of lines) {
    ctx.strokeText(line, width / 2, cursor);
    ctx.fillText(line, width / 2, cursor);
    cursor += lineH;
  }
}

function renderMeme(base: HTMLCanvasElement, o: MemeOptions): HTMLCanvasElement {
  const out = createCanvas(base.width, base.height);
  const ctx = get2d(out);
  ctx.drawImage(base, 0, 0);
  const size = Math.round((o.fontScale / 100) * base.width);
  ctx.font = `bold ${size}px ${MEME_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2, size / 8);
  ctx.strokeStyle = o.stroke;
  ctx.fillStyle = o.fill;
  const fmt = (s: string) => (o.uppercase ? s.toLocaleUpperCase('pt-BR') : s);
  const margin = base.height * 0.03;
  drawCaption(ctx, fmt(o.top), base.width, margin, size, false);
  drawCaption(ctx, fmt(o.bottom), base.width, base.height - margin, size, true);
  return out;
}

export default function MemeGenerator() {
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [o, setO] = useState<MemeOptions>({
    top: 'quando o arquivo nunca sai do navegador',
    bottom: 'privacidade de verdade',
    fontScale: 9,
    fill: '#ffffff',
    stroke: '#000000',
    uppercase: true,
  });
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const set = <K extends keyof MemeOptions>(k: K, v: MemeOptions[K]) => setO((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const out = renderMeme(image?.canvas ?? blankTemplate(), o);
    canvas.width = out.width;
    canvas.height = out.height;
    get2d(canvas).drawImage(out, 0, 0);
  }, [image, o]);

  const onFile = async (file: File | undefined) => {
    setError(null);
    if (!file) return;
    try {
      setImage(await loadImageToCanvas(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível abrir a imagem.');
    }
  };

  const download = async () => {
    try {
      downloadBlob(await canvasToBlob(renderMeme(image?.canvas ?? blankTemplate(), o), 'image/jpeg', 0.9), 'meme.jpg');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao exportar.');
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <Panel title="Pré-visualização">
        <canvas ref={canvasRef} className="mx-auto block max-h-[65vh] max-w-full rounded" />
      </Panel>
      <div className="space-y-4">
        <ErrorNote message={error} />
        <Panel title="Imagem e textos">
          <div className="space-y-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Sua imagem</span>
              <input type="file" accept="image/*" onChange={(e) => onFile(e.target.files?.[0])} className="block w-full text-xs text-slate-600 dark:text-slate-300" />
            </label>
            <TextField label="Texto superior" value={o.top} onChange={(v) => set('top', v)} multiline rows={2} />
            <TextField label="Texto inferior" value={o.bottom} onChange={(v) => set('bottom', v)} multiline rows={2} />
            <RangeField label="Tamanho do texto" value={o.fontScale} onChange={(v) => set('fontScale', v)} min={4} max={16} unit="%" />
            <div className="grid grid-cols-2 gap-3">
              <ColorField label="Preenchimento" value={o.fill} onChange={(v) => set('fill', v)} />
              <ColorField label="Contorno" value={o.stroke} onChange={(v) => set('stroke', v)} />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
              <input type="checkbox" checked={o.uppercase} onChange={(e) => set('uppercase', e.target.checked)} className="accent-indigo-600" />
              CAIXA ALTA
            </label>
            <DownloadButton onClick={download}>Baixar JPG</DownloadButton>
          </div>
        </Panel>
      </div>
    </div>
  );
}
