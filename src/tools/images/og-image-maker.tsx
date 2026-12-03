import { useEffect, useRef, useState } from 'react';
import { ChipGroup, ColorField, DownloadButton, ErrorNote, Panel, RangeField, TextField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d, loadImageToCanvas, type LoadedImage } from '../../utils/canvas';
import { downloadBlob } from '../../utils/file';
import { fitFontSize } from '../../utils/image-edit';
import { computeCoverContainGeometry } from '../../utils/social';
import { bestTextColor } from '../../utils/design';

const OG_WIDTH = 1200;
const OG_HEIGHT = 630;
const FONT_STACK = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

type Layout = 'left' | 'center' | 'split';

interface OgOptions {
  title: string;
  subtitle: string;
  site: string;
  layout: Layout;
  colorA: string;
  colorB: string;
  overlay: number;
}

function renderOg(o: OgOptions, background: LoadedImage | null): HTMLCanvasElement {
  const canvas = createCanvas(OG_WIDTH, OG_HEIGHT);
  const ctx = get2d(canvas);
  const g = ctx.createLinearGradient(0, 0, OG_WIDTH, OG_HEIGHT);
  g.addColorStop(0, o.colorA);
  g.addColorStop(1, o.colorB);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, OG_WIDTH, OG_HEIGHT);

  const textArea = o.layout === 'split' ? { x: 72, w: OG_WIDTH / 2 - 108 } : { x: 80, w: OG_WIDTH - 160 };

  if (background) {
    const target = o.layout === 'split' ? { x: OG_WIDTH / 2, w: OG_WIDTH / 2 } : { x: 0, w: OG_WIDTH };
    const geo = computeCoverContainGeometry(background.width, background.height, target.w, OG_HEIGHT, 'cover');
    ctx.save();
    ctx.beginPath();
    ctx.rect(target.x, 0, target.w, OG_HEIGHT);
    ctx.clip();
    ctx.drawImage(background.canvas, target.x + geo.dx, geo.dy, geo.dw, geo.dh);
    ctx.restore();
    if (o.layout !== 'split') {
      ctx.fillStyle = `rgba(15, 23, 42, ${o.overlay / 100})`;
      ctx.fillRect(0, 0, OG_WIDTH, OG_HEIGHT);
    }
  }

  const textColor = background && o.layout !== 'split' ? '#ffffff' : bestTextColor(o.colorA);
  ctx.fillStyle = textColor;
  ctx.textBaseline = 'top';
  ctx.textAlign = o.layout === 'center' ? 'center' : 'left';
  const anchorX = o.layout === 'center' ? OG_WIDTH / 2 : textArea.x;

  const measureAt = (s: string, size: number) => {
    ctx.font = `800 ${size}px ${FONT_STACK}`;
    return ctx.measureText(s).width;
  };
  const title = fitFontSize(o.title || 'Título', { width: textArea.w, height: 300 }, measureAt, 36, 88);
  const subtitleSize = Math.round(Math.max(24, title.fontSize * 0.4));
  ctx.font = `400 ${subtitleSize}px ${FONT_STACK}`;
  const subtitleLines = o.subtitle ? fitFontSize(o.subtitle, { width: textArea.w, height: subtitleSize * 3.6 }, (s, size) => {
    ctx.font = `400 ${size}px ${FONT_STACK}`;
    return ctx.measureText(s).width;
  }, 20, subtitleSize) : { fontSize: subtitleSize, lines: [] as string[] };

  const titleH = title.lines.length * title.fontSize * 1.1;
  const subH = subtitleLines.lines.length * subtitleLines.fontSize * 1.3;
  let y = (OG_HEIGHT - titleH - (subH ? subH + 28 : 0)) / 2;

  ctx.font = `800 ${title.fontSize}px ${FONT_STACK}`;
  for (const line of title.lines) {
    ctx.fillText(line, anchorX, y);
    y += title.fontSize * 1.1;
  }
  if (subH) {
    y += 28;
    ctx.globalAlpha = 0.85;
    ctx.font = `400 ${subtitleLines.fontSize}px ${FONT_STACK}`;
    for (const line of subtitleLines.lines) {
      ctx.fillText(line, anchorX, y);
      y += subtitleLines.fontSize * 1.3;
    }
    ctx.globalAlpha = 1;
  }
  if (o.site) {
    ctx.font = `600 26px ${FONT_STACK}`;
    ctx.globalAlpha = 0.9;
    ctx.fillText(o.site, anchorX, OG_HEIGHT - 72);
    ctx.globalAlpha = 1;
  }
  return canvas;
}

export default function OgImageMaker() {
  const [o, setO] = useState<OgOptions>({
    title: 'Ferramentas que rodam 100% no seu navegador',
    subtitle: 'Sem upload, sem cadastro, sem rastreamento.',
    site: 'meusite.com.br',
    layout: 'left',
    colorA: '#4f46e5',
    colorB: '#0f172a',
    overlay: 55,
  });
  const [background, setBackground] = useState<LoadedImage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const set = <K extends keyof OgOptions>(k: K, v: OgOptions[K]) => setO((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = OG_WIDTH;
    canvas.height = OG_HEIGHT;
    get2d(canvas).drawImage(renderOg(o, background), 0, 0);
  }, [o, background]);

  const onBackground = async (file: File | undefined) => {
    setError(null);
    if (!file) return;
    try {
      setBackground(await loadImageToCanvas(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível abrir a imagem.');
    }
  };

  const download = async () => {
    try {
      downloadBlob(await canvasToBlob(renderOg(o, background), 'image/png'), 'og-image-1200x630.png');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao exportar.');
    }
  };

  return (
    <div className="space-y-4">
      <Panel title="Pré-visualização 1200×630">
        <canvas ref={canvasRef} width={OG_WIDTH} height={OG_HEIGHT} className="block h-auto w-full rounded-lg shadow" />
      </Panel>
      <ErrorNote message={error} />
      <Panel title="Conteúdo">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-3">
            <TextField label="Título" value={o.title} onChange={(v) => set('title', v)} multiline rows={2} />
            <TextField label="Subtítulo" value={o.subtitle} onChange={(v) => set('subtitle', v)} multiline rows={2} />
            <TextField label="Site / marca" value={o.site} onChange={(v) => set('site', v)} />
          </div>
          <div className="space-y-3">
            <ChipGroup
              value={o.layout}
              onChange={(v) => set('layout', v)}
              options={[
                { id: 'left', label: 'Alinhado à esquerda' },
                { id: 'center', label: 'Centralizado' },
                { id: 'split', label: 'Texto + imagem' },
              ]}
            />
            <ColorField label="Cor 1" value={o.colorA} onChange={(v) => set('colorA', v)} />
            <ColorField label="Cor 2" value={o.colorB} onChange={(v) => set('colorB', v)} />
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Imagem de fundo (opcional)</span>
              <input type="file" accept="image/*" onChange={(e) => onBackground(e.target.files?.[0])} className="block w-full text-xs text-slate-600 dark:text-slate-300" />
            </label>
            {background && o.layout !== 'split' && (
              <RangeField label="Escurecer fundo" value={o.overlay} onChange={(v) => set('overlay', v)} min={0} max={90} unit="%" />
            )}
          </div>
        </div>
        <div className="mt-4">
          <DownloadButton onClick={download}>Baixar PNG 1200×630</DownloadButton>
        </div>
      </Panel>
    </div>
  );
}
