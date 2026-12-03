import { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, CheckboxField, ChipGroup, ColorField, DownloadButton, ErrorNote, Panel, RangeField, SelectField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d, loadImageToCanvas, roundRectPath, type LoadedImage } from '../../utils/canvas';
import { downloadBlob, stripExtension } from '../../utils/file';
import { computeScreenshotLayout } from '../../utils/image-edit';
import { computeDeviceLayout, computeStitchLayout, type StitchAlign, type StitchDirection } from '../../utils/mockups';

type BackgroundKind = 'gradient' | 'solid' | 'transparent';
type FrameKind = 'macos' | 'windows' | 'none' | 'phone' | 'laptop';
type Mode = 'single' | 'stitch';

interface StudioOptions {
  padding: number;
  radius: number;
  shadow: number;
  frame: FrameKind;
  darkChrome: boolean;
  background: BackgroundKind;
  colorA: string;
  colorB: string;
}

interface StitchSettings {
  direction: StitchDirection;
  gap: number;
  align: StitchAlign;
  matchSize: boolean;
}

const GRADIENTS = [
  ['#B9FF66', '#191A23'],
  ['#6366f1', '#ec4899'],
  ['#0ea5e9', '#22c55e'],
  ['#f97316', '#facc15'],
  ['#0f172a', '#334155'],
  ['#a855f7', '#06b6d4'],
] as const;

const FRAMES: ReadonlyArray<{ id: FrameKind; label: string }> = [
  { id: 'macos', label: 'Janela macOS' },
  { id: 'windows', label: 'Janela Windows' },
  { id: 'none', label: 'Sem moldura' },
  { id: 'phone', label: 'Celular' },
  { id: 'laptop', label: 'Notebook' },
];

function paintBackground(ctx: CanvasRenderingContext2D, w: number, h: number, o: StudioOptions) {
  if (o.background === 'gradient') {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, o.colorA);
    g.addColorStop(1, o.colorB);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else if (o.background === 'solid') {
    ctx.fillStyle = o.colorA;
    ctx.fillRect(0, 0, w, h);
  }
}

function withShadow(ctx: CanvasRenderingContext2D, shadow: number, draw: () => void) {
  ctx.save();
  ctx.shadowColor = `rgba(0,0,0,${0.15 + shadow / 200})`;
  ctx.shadowBlur = shadow;
  ctx.shadowOffsetY = shadow / 3;
  draw();
  ctx.restore();
}

function drawWindowControls(ctx: CanvasRenderingContext2D, kind: 'macos' | 'windows', x: number, y: number, w: number, barH: number, dark: boolean) {
  if (kind === 'macos') {
    const dot = barH / 4.5;
    ['#ef4444', '#f59e0b', '#22c55e'].forEach((color, i) => {
      ctx.beginPath();
      ctx.fillStyle = color;
      ctx.arc(x + barH * 0.6 + i * dot * 3, y + barH / 2, dot, 0, Math.PI * 2);
      ctx.fill();
    });
    return;
  }
  // Windows: minimizar, maximizar e fechar à direita, em botões largos.
  const btnW = barH * 1.5;
  const s = barH * 0.22;
  const stroke = dark ? '#e2e8f0' : '#1e293b';
  ctx.lineWidth = Math.max(1, barH / 28);
  const centers = [x + w - btnW * 2.5, x + w - btnW * 1.5, x + w - btnW * 0.5];
  ctx.fillStyle = '#e81123';
  ctx.fillRect(x + w - btnW, y, btnW, barH);
  ctx.strokeStyle = stroke;
  ctx.beginPath();
  ctx.moveTo(centers[0] - s, y + barH / 2);
  ctx.lineTo(centers[0] + s, y + barH / 2);
  ctx.stroke();
  ctx.strokeRect(centers[1] - s, y + barH / 2 - s, s * 2, s * 2);
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(centers[2] - s, y + barH / 2 - s);
  ctx.lineTo(centers[2] + s, y + barH / 2 + s);
  ctx.moveTo(centers[2] + s, y + barH / 2 - s);
  ctx.lineTo(centers[2] - s, y + barH / 2 + s);
  ctx.stroke();
}

function renderWindow(image: LoadedImage, o: StudioOptions): HTMLCanvasElement {
  const chrome = o.frame === 'macos' || o.frame === 'windows';
  const layout = computeScreenshotLayout(image.width, image.height, {
    padding: o.padding,
    windowChrome: chrome,
    chromeHeight: Math.max(28, Math.round(image.width / 40)),
  });
  const canvas = createCanvas(layout.canvasWidth, layout.canvasHeight);
  const ctx = get2d(canvas);
  paintBackground(ctx, canvas.width, canvas.height, o);
  const { frame, image: imgBox } = layout;
  const radius = o.frame === 'windows' ? Math.min(o.radius, 8) : Math.min(o.radius, frame.width / 2, frame.height / 2);

  withShadow(ctx, o.shadow, () => {
    roundRectPath(ctx, frame.x, frame.y, frame.width, frame.height, radius);
    ctx.fillStyle = o.darkChrome ? '#1e293b' : '#ffffff';
    ctx.fill();
  });

  ctx.save();
  roundRectPath(ctx, frame.x, frame.y, frame.width, frame.height, radius);
  ctx.clip();
  if (chrome) {
    const barH = imgBox.y - frame.y;
    ctx.fillStyle = o.darkChrome ? '#1e293b' : o.frame === 'windows' ? '#ffffff' : '#f1f5f9';
    ctx.fillRect(frame.x, frame.y, frame.width, barH);
    drawWindowControls(ctx, o.frame as 'macos' | 'windows', frame.x, frame.y, frame.width, barH, o.darkChrome);
  }
  ctx.drawImage(image.canvas, imgBox.x, imgBox.y, imgBox.width, imgBox.height);
  ctx.restore();
  return canvas;
}

function renderDevice(image: LoadedImage, o: StudioOptions, kind: 'phone' | 'laptop'): HTMLCanvasElement {
  const d = computeDeviceLayout(kind, image.width, image.height);
  const pad = Math.max(0, Math.round(o.padding));
  const canvas = createCanvas(d.width + pad * 2, d.height + pad * 2);
  const ctx = get2d(canvas);
  paintBackground(ctx, canvas.width, canvas.height, o);
  ctx.translate(pad, pad);
  const bodyColor = o.darkChrome ? '#d4d4d8' : '#111114';

  withShadow(ctx, o.shadow, () => {
    roundRectPath(ctx, d.body.x, d.body.y, d.body.width, d.body.height, d.bodyRadius);
    ctx.fillStyle = bodyColor;
    ctx.fill();
    if (d.base) {
      const b = d.base;
      const inset = b.width * 0.02;
      ctx.beginPath();
      ctx.moveTo(b.x + inset, b.y);
      ctx.lineTo(b.x + b.width - inset, b.y);
      ctx.lineTo(b.x + b.width, b.y + b.height * 0.7);
      ctx.quadraticCurveTo(b.x + b.width, b.y + b.height, b.x + b.width - b.height, b.y + b.height);
      ctx.lineTo(b.x + b.height, b.y + b.height);
      ctx.quadraticCurveTo(b.x, b.y + b.height, b.x, b.y + b.height * 0.7);
      ctx.closePath();
      ctx.fillStyle = o.darkChrome ? '#e4e4e7' : '#9ca3af';
      ctx.fill();
    }
  });
  if (d.base) {
    const notchW = d.base.width * 0.14;
    ctx.fillStyle = o.darkChrome ? '#a1a1aa' : '#6b7280';
    roundRectPath(ctx, d.base.x + (d.base.width - notchW) / 2, d.base.y, notchW, d.base.height * 0.35, d.base.height * 0.2);
    ctx.fill();
  }

  ctx.save();
  roundRectPath(ctx, d.screen.x, d.screen.y, d.screen.width, d.screen.height, d.screenRadius);
  ctx.clip();
  ctx.drawImage(image.canvas, d.screen.x, d.screen.y, d.screen.width, d.screen.height);
  ctx.restore();

  if (d.notch) {
    roundRectPath(ctx, d.notch.x, d.notch.y, d.notch.width, d.notch.height, d.notch.height / 2);
    ctx.fillStyle = bodyColor;
    ctx.fill();
  }
  return canvas;
}

function renderSingle(image: LoadedImage, o: StudioOptions): HTMLCanvasElement {
  return o.frame === 'phone' || o.frame === 'laptop' ? renderDevice(image, o, o.frame) : renderWindow(image, o);
}

function renderStitch(images: LoadedImage[], o: StudioOptions, s: StitchSettings): HTMLCanvasElement {
  const layout = computeStitchLayout(images, { ...s, padding: o.padding });
  const canvas = createCanvas(layout.width, layout.height);
  const ctx = get2d(canvas);
  paintBackground(ctx, canvas.width, canvas.height, o);
  layout.rects.forEach((r, i) => {
    const radius = Math.min(o.radius, r.width / 2, r.height / 2);
    if (o.shadow > 0) {
      withShadow(ctx, o.shadow, () => {
        roundRectPath(ctx, r.x, r.y, r.width, r.height, radius);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      });
    }
    ctx.save();
    roundRectPath(ctx, r.x, r.y, r.width, r.height, radius);
    ctx.clip();
    ctx.drawImage(images[i].canvas, r.x, r.y, r.width, r.height);
    ctx.restore();
  });
  return canvas;
}

export default function ScreenshotStudio() {
  const [mode, setMode] = useState<Mode>('single');
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [images, setImages] = useState<LoadedImage[]>([]);
  const [o, setO] = useState<StudioOptions>({
    padding: 64,
    radius: 12,
    shadow: 40,
    frame: 'macos',
    darkChrome: false,
    background: 'gradient',
    colorA: GRADIENTS[0][0],
    colorB: GRADIENTS[0][1],
  });
  const [stitch, setStitch] = useState<StitchSettings>({ direction: 'vertical', gap: 24, align: 'center', matchSize: true });
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const set = <K extends keyof StudioOptions>(k: K, v: StudioOptions[K]) => setO((prev) => ({ ...prev, [k]: v }));

  const handleFiles = async (files: File[]) => {
    setError(null);
    try {
      if (mode === 'single') setImage(await loadImageToCanvas(files[0]));
      else {
        const loaded: LoadedImage[] = [];
        for (const f of files) loaded.push(await loadImageToCanvas(f));
        setImages((prev) => [...prev, ...loaded]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível abrir a imagem.');
    }
  };

  const hasContent = mode === 'single' ? image !== null : images.length > 0;
  const render = (): HTMLCanvasElement | null => {
    if (mode === 'single') return image ? renderSingle(image, o) : null;
    return images.length ? renderStitch(images, o, stitch) : null;
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const out = render();
      if (!out) return;
      setError(null);
      canvas.width = out.width;
      canvas.height = out.height;
      get2d(canvas).drawImage(out, 0, 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao renderizar.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, image, images, o, stitch]);

  const download = async () => {
    try {
      const out = render();
      if (!out) return;
      const base = mode === 'single' && image ? stripExtension(image.name) : 'capturas';
      downloadBlob(await canvasToBlob(out, 'image/png'), `${base}-${mode === 'single' ? o.frame : 'juntas'}.png`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao exportar.');
    }
  };

  const move = (i: number, delta: number) =>
    setImages((prev) => {
      const j = i + delta;
      if (j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  return (
    <div className="space-y-4">
      <ChipGroup
        value={mode}
        onChange={setMode}
        options={[
          { id: 'single', label: 'Moldura e mockup' },
          { id: 'stitch', label: 'Juntar capturas' },
        ]}
      />
      <DropZone
        key={mode}
        accept="image/*"
        multiple={mode === 'stitch'}
        label={mode === 'single' ? 'Arraste uma captura de tela' : 'Arraste duas ou mais capturas para juntar'}
        onFiles={handleFiles}
      />
      <ErrorNote message={error} />

      {mode === 'stitch' && images.length > 0 && (
        <Panel title={`${images.length} imagem(ns), na ordem em que serão juntadas`}>
          <ul className="space-y-2">
            {images.map((img, i) => (
              <li key={`${img.name}-${i}`} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="w-6 tabular-nums text-slate-500">{i + 1}.</span>
                <span className="min-w-0 flex-1 truncate">
                  {img.name} · {img.width}×{img.height}
                </span>
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className="rounded-lg border border-slate-300 px-2 py-0.5 disabled:opacity-40 dark:border-slate-600" aria-label="Mover para cima">
                  ↑
                </button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === images.length - 1} className="rounded-lg border border-slate-300 px-2 py-0.5 disabled:opacity-40 dark:border-slate-600" aria-label="Mover para baixo">
                  ↓
                </button>
                <button type="button" onClick={() => setImages((prev) => prev.filter((_, k) => k !== i))} className="rounded-lg border border-slate-300 p-1 dark:border-slate-600" aria-label={`Remover ${img.name}`}>
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-3">
            <ActionButton variant="secondary" onClick={() => setImages([])}>
              Limpar lista
            </ActionButton>
          </div>
        </Panel>
      )}

      <Panel title={mode === 'single' ? 'Fundo e moldura' : 'Fundo e disposição'}>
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
            {mode === 'single' ? (
              <>
                <SelectField label="Moldura" value={o.frame} onChange={(v) => set('frame', v)} options={FRAMES} />
                <CheckboxField label={o.frame === 'phone' || o.frame === 'laptop' ? 'Aparelho claro (prata)' : 'Moldura escura'} checked={o.darkChrome} onChange={(v) => set('darkChrome', v)} />
              </>
            ) : (
              <>
                <ChipGroup
                  value={stitch.direction}
                  onChange={(v) => setStitch((s) => ({ ...s, direction: v }))}
                  options={[
                    { id: 'vertical', label: 'Uma embaixo da outra' },
                    { id: 'horizontal', label: 'Lado a lado' },
                  ]}
                />
                <SelectField
                  label="Alinhamento"
                  value={stitch.align}
                  onChange={(v) => setStitch((s) => ({ ...s, align: v }))}
                  options={[
                    { id: 'start', label: stitch.direction === 'vertical' ? 'À esquerda' : 'No topo' },
                    { id: 'center', label: 'Centralizado' },
                    { id: 'end', label: stitch.direction === 'vertical' ? 'À direita' : 'Embaixo' },
                  ]}
                />
                <CheckboxField label={stitch.direction === 'vertical' ? 'Igualar larguras' : 'Igualar alturas'} checked={stitch.matchSize} onChange={(v) => setStitch((s) => ({ ...s, matchSize: v }))} />
                <RangeField label="Espaço entre imagens" value={stitch.gap} onChange={(v) => setStitch((s) => ({ ...s, gap: v }))} min={0} max={200} unit="px" />
              </>
            )}
            <RangeField label="Margem" value={o.padding} onChange={(v) => set('padding', v)} min={0} max={240} unit="px" />
            {!(mode === 'single' && (o.frame === 'phone' || o.frame === 'laptop')) && (
              <RangeField label="Cantos" value={o.radius} onChange={(v) => set('radius', v)} min={0} max={48} unit="px" />
            )}
            <RangeField label="Sombra" value={o.shadow} onChange={(v) => set('shadow', v)} min={0} max={120} unit="px" />
          </div>
        </div>
      </Panel>

      {hasContent && (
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
