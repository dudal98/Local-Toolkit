import { useEffect, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { CanvasView } from '../../components/CanvasView';
import { CheckboxField, ColorField, DownloadButton, ErrorNote, Panel, RangeField, SelectField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d, loadImageToCanvas, roundRectPath, type LoadedImage } from '../../utils/canvas';
import { downloadAsZip, downloadBlob, stripExtension } from '../../utils/file';

interface Frame {
  radiusPct: number;
  border: number;
  borderColor: string;
  padding: number;
  background: string;
  transparentBg: boolean;
  shadow: number;
  shadowColor: string;
  circle: boolean;
}

const PRESETS: ReadonlyArray<{ id: string; label: string; f: Partial<Frame> }> = [
  { id: 'rounded', label: 'Cantos arredondados', f: { radiusPct: 8, border: 0, padding: 0, shadow: 0, transparentBg: true, circle: false } },
  { id: 'polaroid', label: 'Polaroid', f: { radiusPct: 0, border: 0, padding: 40, background: '#ffffff', transparentBg: false, shadow: 0, circle: false } },
  { id: 'card', label: 'Cartão com sombra', f: { radiusPct: 4, border: 0, padding: 60, background: '#f1f5f9', transparentBg: false, shadow: 40, circle: false } },
  { id: 'frame', label: 'Moldura', f: { radiusPct: 0, border: 24, borderColor: '#1f2937', padding: 0, shadow: 0, transparentBg: true, circle: false } },
  { id: 'circle', label: 'Círculo', f: { circle: true, border: 8, borderColor: '#ffffff', padding: 0, shadow: 0, transparentBg: true } },
];

function renderFrame(img: LoadedImage, f: Frame): HTMLCanvasElement {
  const iw = img.width;
  const ih = img.height;
  const side = f.circle ? Math.min(iw, ih) : 0;
  const w = f.circle ? side : iw;
  const h = f.circle ? side : ih;
  const blurPad = f.shadow ? Math.round(f.shadow * 1.5) : 0;
  const outer = f.padding + blurPad;
  const cw = w + f.border * 2 + outer * 2;
  const ch = h + f.border * 2 + outer * 2;
  const c = createCanvas(cw, ch);
  const ctx = get2d(c);
  if (!f.transparentBg) {
    ctx.fillStyle = f.background;
    ctx.fillRect(0, 0, cw, ch);
  }
  const x = outer;
  const y = outer;
  const bw = w + f.border * 2;
  const bh = h + f.border * 2;
  const r = f.circle ? bw / 2 : (Math.min(bw, bh) * f.radiusPct) / 100;
  // Sombra + borda: um retângulo arredondado sólido atrás da foto.
  ctx.save();
  if (f.shadow) {
    ctx.shadowColor = f.shadowColor;
    ctx.shadowBlur = f.shadow;
    ctx.shadowOffsetY = f.shadow / 4;
  }
  roundRectPath(ctx, x, y, bw, bh, r);
  // Sem borda a foto cobre este fundo; ele só existe para projetar a sombra.
  ctx.fillStyle = f.border ? f.borderColor : '#000000';
  if (f.border || f.shadow) ctx.fill();
  ctx.restore();
  ctx.save();
  const innerR = Math.max(0, r - f.border);
  roundRectPath(ctx, x + f.border, y + f.border, w, h, f.circle ? w / 2 : innerR);
  ctx.clip();
  ctx.imageSmoothingQuality = 'high';
  if (f.circle) ctx.drawImage(img.canvas, (iw - side) / 2, (ih - side) / 2, side, side, x + f.border, y + f.border, w, h);
  else ctx.drawImage(img.canvas, x + f.border, y + f.border);
  ctx.restore();
  return c;
}

export default function ImageBorder() {
  const [images, setImages] = useState<LoadedImage[]>([]);
  const [f, setF] = useState<Frame>({ radiusPct: 8, border: 0, borderColor: '#ffffff', padding: 0, background: '#ffffff', transparentBg: true, shadow: 0, shadowColor: 'rgba(0,0,0,0.35)', circle: false });
  const [preview, setPreview] = useState<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Frame>(k: K, v: Frame[K]) => setF((p) => ({ ...p, [k]: v }));

  const add = async (files: File[]) => {
    const loaded: LoadedImage[] = [];
    for (const file of files) {
      try {
        loaded.push(await loadImageToCanvas(file));
      } catch {
        setError(`Não foi possível abrir ${file.name}.`);
      }
    }
    setImages((p) => [...p, ...loaded]);
  };

  useEffect(() => {
    if (!images[0]) return setPreview(null);
    try {
      setPreview(renderFrame(images[0], f));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao desenhar.');
    }
  }, [images, f]);

  // Cantos transparentes só existem em PNG.
  const needsPng = f.transparentBg && (f.radiusPct > 0 || f.circle || f.shadow > 0);

  const download = async () => {
    setBusy(true);
    try {
      const items = [];
      for (const img of images) {
        const mime = needsPng || !/\.jpe?g$/i.test(img.name) ? 'image/png' : 'image/jpeg';
        items.push({ name: `${stripExtension(img.name)}-borda.${mime === 'image/png' ? 'png' : 'jpg'}`, data: await canvasToBlob(renderFrame(img, f), mime, 0.92) });
      }
      if (items.length === 1) downloadBlob(items[0].data, items[0].name);
      else await downloadAsZip(items, 'imagens-com-borda.zip');
    } finally {
      setBusy(false);
    }
  };

  const max = images[0] ? Math.round(Math.min(images[0].width, images[0].height) / 4) : 200;

  return (
    <div className="space-y-4">
      <DropZone accept="image/*" label="Arraste uma ou várias imagens" onFiles={add} />
      <ErrorNote message={error} />
      {images.length > 0 && (
        <>
          <Panel title="Estilo">
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <button key={p.id} type="button" onClick={() => setF((x) => ({ ...x, ...p.f }))} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs hover:bg-lime hover:text-ink dark:border-slate-600">
                  {p.label}
                </button>
              ))}
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              {!f.circle && <RangeField label="Arredondamento" value={f.radiusPct} min={0} max={50} unit="%" onChange={(v) => set('radiusPct', v)} />}
              <RangeField label="Borda" value={f.border} min={0} max={max} unit="px" onChange={(v) => set('border', v)} />
              <ColorField label="Cor da borda" value={f.borderColor} onChange={(v) => set('borderColor', v)} />
              <RangeField label="Margem externa" value={f.padding} min={0} max={max} unit="px" onChange={(v) => set('padding', v)} />
              <ColorField label="Cor do fundo" value={f.background} onChange={(v) => set('background', v)} />
              <RangeField label="Sombra" value={f.shadow} min={0} max={120} unit="px" onChange={(v) => set('shadow', v)} />
              <SelectField label="Cor da sombra" value={f.shadowColor} onChange={(v) => set('shadowColor', v)} options={[{ id: 'rgba(0,0,0,0.35)', label: 'Preta suave' }, { id: 'rgba(0,0,0,0.7)', label: 'Preta forte' }, { id: 'rgba(255,255,255,0.6)', label: 'Branca (brilho)' }]} />
              <div className="flex flex-col justify-end gap-2 pb-1">
                <CheckboxField label="Fundo transparente" checked={f.transparentBg} onChange={(v) => set('transparentBg', v)} />
                <CheckboxField label="Recortar em círculo" checked={f.circle} onChange={(v) => set('circle', v)} />
              </div>
            </div>
          </Panel>
          {preview && (
            <Panel title={`Prévia · ${preview.width} × ${preview.height} px`}>
              <CanvasView canvas={preview} label="Prévia com borda" />
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <DownloadButton onClick={download} disabled={busy}>
                  {busy ? 'Gerando…' : images.length > 1 ? `Baixar ${images.length} imagens (.zip)` : 'Baixar imagem'}
                </DownloadButton>
                {needsPng && <span className="text-xs text-slate-500">Sai em PNG para manter os cantos transparentes.</span>}
              </div>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
