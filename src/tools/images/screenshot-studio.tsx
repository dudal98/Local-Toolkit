import { useEffect, useRef, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { CheckboxField, ChipGroup, ColorField, DownloadButton, ErrorNote, Panel, RangeField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d, loadImageToCanvas, roundRectPath, type LoadedImage } from '../../utils/canvas';
import { downloadBlob, stripExtension } from '../../utils/file';
import { computeScreenshotLayout } from '../../utils/image-edit';

type BackgroundKind = 'gradient' | 'solid' | 'transparent';

interface StudioOptions {
  padding: number;
  radius: number;
  shadow: number;
  windowChrome: boolean;
  darkChrome: boolean;
  background: BackgroundKind;
  colorA: string;
  colorB: string;
}

const GRADIENTS = [
  ['#6366f1', '#ec4899'],
  ['#0ea5e9', '#22c55e'],
  ['#f97316', '#facc15'],
  ['#0f172a', '#334155'],
  ['#a855f7', '#06b6d4'],
] as const;

function renderStudio(image: LoadedImage, o: StudioOptions): HTMLCanvasElement {
  const layout = computeScreenshotLayout(image.width, image.height, {
    padding: o.padding,
    windowChrome: o.windowChrome,
    chromeHeight: Math.max(28, Math.round(image.width / 40)),
  });
  const canvas = createCanvas(layout.canvasWidth, layout.canvasHeight);
  const ctx = get2d(canvas);

  if (o.background === 'gradient') {
    const g = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    g.addColorStop(0, o.colorA);
    g.addColorStop(1, o.colorB);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  } else if (o.background === 'solid') {
    ctx.fillStyle = o.colorA;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const { frame, image: imgBox } = layout;
  const radius = Math.min(o.radius, frame.width / 2, frame.height / 2);

  // Sombra projetada pela moldura.
  ctx.save();
  ctx.shadowColor = `rgba(0,0,0,${0.15 + o.shadow / 200})`;
  ctx.shadowBlur = o.shadow;
  ctx.shadowOffsetY = o.shadow / 3;
  roundRectPath(ctx, frame.x, frame.y, frame.width, frame.height, radius);
  ctx.fillStyle = o.darkChrome ? '#1e293b' : '#ffffff';
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, frame.x, frame.y, frame.width, frame.height, radius);
  ctx.clip();
  if (o.windowChrome) {
    const barH = imgBox.y - frame.y;
    ctx.fillStyle = o.darkChrome ? '#1e293b' : '#f1f5f9';
    ctx.fillRect(frame.x, frame.y, frame.width, barH);
    const dot = barH / 4.5;
    ['#ef4444', '#f59e0b', '#22c55e'].forEach((color, i) => {
      ctx.beginPath();
      ctx.fillStyle = color;
      ctx.arc(frame.x + barH * 0.6 + i * dot * 3, frame.y + barH / 2, dot, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  ctx.drawImage(image.canvas, imgBox.x, imgBox.y, imgBox.width, imgBox.height);
  ctx.restore();
  return canvas;
}

export default function ScreenshotStudio() {
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [o, setO] = useState<StudioOptions>({
    padding: 64,
    radius: 12,
    shadow: 40,
    windowChrome: true,
    darkChrome: false,
    background: 'gradient',
    colorA: GRADIENTS[0][0],
    colorB: GRADIENTS[0][1],
  });
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const set = <K extends keyof StudioOptions>(k: K, v: StudioOptions[K]) => setO((prev) => ({ ...prev, [k]: v }));

  const handleFiles = async (files: File[]) => {
    setError(null);
    try {
      setImage(await loadImageToCanvas(files[0]));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível abrir a imagem.');
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;
    try {
      const out = renderStudio(image, o);
      canvas.width = out.width;
      canvas.height = out.height;
      get2d(canvas).drawImage(out, 0, 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao renderizar.');
    }
  }, [image, o]);

  const download = async () => {
    if (!image) return;
    try {
      downloadBlob(await canvasToBlob(renderStudio(image, o), 'image/png'), `${stripExtension(image.name)}-studio.png`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao exportar.');
    }
  };

  return (
    <div className="space-y-4">
      <DropZone accept="image/*" multiple={false} label="Arraste uma captura de tela" onFiles={handleFiles} />
      <ErrorNote message={error} />

      <Panel title="Fundo e moldura">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-3">
            <ChipGroup
              value={o.background}
              onChange={(v) => set('background', v)}
              options={[
                { id: 'gradient', label: 'Degradê' },
                { id: 'solid', label: 'Sólido' },
                { id: 'transparent', label: 'Transparente' },
              ]}
            />
            {o.background === 'gradient' && (
              <div className="flex flex-wrap gap-2">
                {GRADIENTS.map(([a, b]) => (
                  <button
                    key={a + b}
                    type="button"
                    aria-label={`Degradê ${a} → ${b}`}
                    onClick={() => setO((prev) => ({ ...prev, colorA: a, colorB: b }))}
                    className="h-8 w-8 rounded-full border-2 border-white shadow ring-1 ring-slate-300"
                    style={{ background: `linear-gradient(135deg, ${a}, ${b})` }}
                  />
                ))}
              </div>
            )}
            {o.background !== 'transparent' && <ColorField label="Cor 1" value={o.colorA} onChange={(v) => set('colorA', v)} />}
            {o.background === 'gradient' && <ColorField label="Cor 2" value={o.colorB} onChange={(v) => set('colorB', v)} />}
          </div>
          <div className="space-y-3">
            <RangeField label="Margem" value={o.padding} onChange={(v) => set('padding', v)} min={0} max={240} unit="px" />
            <RangeField label="Cantos" value={o.radius} onChange={(v) => set('radius', v)} min={0} max={48} unit="px" />
            <RangeField label="Sombra" value={o.shadow} onChange={(v) => set('shadow', v)} min={0} max={120} unit="px" />
            <CheckboxField label="Barra de janela (macOS)" checked={o.windowChrome} onChange={(v) => set('windowChrome', v)} />
            <CheckboxField label="Moldura escura" checked={o.darkChrome} onChange={(v) => set('darkChrome', v)} />
          </div>
        </div>
      </Panel>

      {image && (
        <Panel title="Resultado">
          <canvas ref={canvasRef} className="mx-auto block max-h-[60vh] max-w-full" />
          <div className="mt-4">
            <DownloadButton onClick={download}>Baixar PNG</DownloadButton>
          </div>
        </Panel>
      )}
    </div>
  );
}
