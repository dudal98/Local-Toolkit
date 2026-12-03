import { useEffect, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { CanvasView } from '../../components/CanvasView';
import { CheckboxField, ChipGroup, ColorField, DownloadButton, ErrorNote, Panel, RangeField, SelectField, TextField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d, loadImageToCanvas, type LoadedImage } from '../../utils/canvas';
import { downloadAsZip, downloadBlob, stripExtension } from '../../utils/file';
import { anchorPosition, tilePositions, type Anchor } from '../../utils/image-tools';

type Kind = 'text' | 'logo';
type Layout = 'single' | 'tile';

interface Settings {
  kind: Kind;
  text: string;
  color: string;
  font: string;
  bold: boolean;
  shadow: boolean;
  sizePct: number;
  opacity: number;
  rotation: number;
  layout: Layout;
  anchor: Anchor;
  marginPct: number;
  spacing: number;
}

const ANCHORS: Anchor[] = ['tl', 'tc', 'tr', 'ml', 'mc', 'mr', 'bl', 'bc', 'br'];
const FONTS = [
  { id: 'system-ui, sans-serif', label: 'Sem serifa' },
  { id: 'Georgia, serif', label: 'Com serifa' },
  { id: 'ui-monospace, monospace', label: 'Monoespaçada' },
  { id: '"Brush Script MT", cursive', label: 'Manuscrita' },
];

function render(img: LoadedImage, s: Settings, logo: LoadedImage | null): HTMLCanvasElement {
  const c = createCanvas(img.width, img.height);
  const ctx = get2d(c);
  ctx.drawImage(img.canvas, 0, 0);
  if (s.kind === 'logo' && !logo) return c;
  const base = Math.min(img.width, img.height);
  let itemW: number;
  let itemH: number;
  let draw: (x: number, y: number) => void;
  if (s.kind === 'logo' && logo) {
    itemW = (img.width * s.sizePct) / 100;
    itemH = (itemW * logo.height) / logo.width;
    draw = (x, y) => ctx.drawImage(logo.canvas, x, y, itemW, itemH);
  } else {
    const fontSize = Math.max(8, (base * s.sizePct) / 100 / 3);
    ctx.font = `${s.bold ? '700' : '400'} ${fontSize}px ${s.font}`;
    const text = s.text || ' ';
    itemW = ctx.measureText(text).width;
    itemH = fontSize * 1.2;
    draw = (x, y) => {
      ctx.font = `${s.bold ? '700' : '400'} ${fontSize}px ${s.font}`;
      ctx.textBaseline = 'middle';
      ctx.fillStyle = s.color;
      if (s.shadow) {
        ctx.shadowColor = 'rgba(0,0,0,0.5)';
        ctx.shadowBlur = fontSize / 8;
        ctx.shadowOffsetX = fontSize / 20;
        ctx.shadowOffsetY = fontSize / 20;
      }
      ctx.fillText(text, x, y + itemH / 2);
      ctx.shadowColor = 'transparent';
    };
  }
  ctx.globalAlpha = s.opacity;
  const rad = (s.rotation * Math.PI) / 180;
  if (s.layout === 'tile') {
    ctx.save();
    ctx.translate(img.width / 2, img.height / 2);
    ctx.rotate(rad);
    const stepX = itemW * (1 + s.spacing / 100);
    const stepY = itemH * (1.5 + (s.spacing / 100) * 2);
    for (const p of tilePositions(img.width, img.height, stepX, stepY)) draw(p.x - itemW / 2, p.y - itemH / 2);
    ctx.restore();
  } else {
    const margin = (base * s.marginPct) / 100;
    const p = anchorPosition(s.anchor, img.width, img.height, itemW, itemH, margin);
    ctx.save();
    ctx.translate(p.x + itemW / 2, p.y + itemH / 2);
    ctx.rotate(rad);
    draw(-itemW / 2, -itemH / 2);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  return c;
}

export default function ImageWatermark() {
  const [images, setImages] = useState<LoadedImage[]>([]);
  const [logo, setLogo] = useState<LoadedImage | null>(null);
  const [s, setS] = useState<Settings>({ kind: 'text', text: '© Seu Nome 2026', color: '#ffffff', font: FONTS[0].id, bold: true, shadow: true, sizePct: 12, opacity: 0.6, rotation: 0, layout: 'single', anchor: 'br', marginPct: 3, spacing: 60 });
  const [format, setFormat] = useState<'original' | 'png' | 'jpeg'>('original');
  const [preview, setPreview] = useState<HTMLCanvasElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((p) => ({ ...p, [k]: v }));

  const add = async (files: File[]) => {
    const loaded: LoadedImage[] = [];
    for (const f of files) {
      try {
        loaded.push(await loadImageToCanvas(f));
      } catch {
        setError(`Não foi possível abrir ${f.name}.`);
      }
    }
    setImages((p) => [...p, ...loaded]);
  };

  useEffect(() => {
    if (!images[0]) {
      setPreview(null);
      return;
    }
    try {
      setPreview(render(images[0], s, logo));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao desenhar.');
    }
  }, [images, s, logo]);

  const mimeFor = (name: string) => (format === 'png' ? 'image/png' : format === 'jpeg' ? 'image/jpeg' : /\.jpe?g$/i.test(name) ? 'image/jpeg' : /\.webp$/i.test(name) ? 'image/webp' : 'image/png');
  const extFor = (mime: string) => (mime === 'image/jpeg' ? 'jpg' : mime === 'image/webp' ? 'webp' : 'png');

  const download = async () => {
    setBusy(true);
    try {
      const items = [];
      for (const img of images) {
        const mime = mimeFor(img.name) as 'image/png' | 'image/jpeg' | 'image/webp';
        const blob = await canvasToBlob(render(img, s, logo), mime, 0.92);
        items.push({ name: `${stripExtension(img.name)}-marca.${extFor(mime)}`, data: blob });
      }
      if (items.length === 1) downloadBlob(items[0].data, items[0].name);
      else await downloadAsZip(items, 'imagens-com-marca-dagua.zip');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <DropZone accept="image/*" label="Arraste uma ou várias imagens" hint="A mesma marca é aplicada em todas e o lote sai em ZIP" onFiles={add} />
      <ErrorNote message={error} />
      {images.length > 0 && (
        <>
          <Panel title="Marca d’água">
            <ChipGroup value={s.kind} onChange={(v) => set('kind', v)} options={[{ id: 'text', label: 'Texto' }, { id: 'logo', label: 'Logo (imagem)' }]} />
            <div className="mt-3 grid gap-3 sm:grid-cols-4">
              {s.kind === 'text' ? (
                <>
                  <TextField label="Texto" value={s.text} onChange={(v) => set('text', v)} />
                  <ColorField label="Cor" value={s.color} onChange={(v) => set('color', v)} />
                  <SelectField label="Fonte" value={s.font} onChange={(v) => set('font', v)} options={FONTS} />
                  <div className="flex flex-col justify-end gap-2 pb-1">
                    <CheckboxField label="Negrito" checked={s.bold} onChange={(v) => set('bold', v)} />
                    <CheckboxField label="Sombra" checked={s.shadow} onChange={(v) => set('shadow', v)} />
                  </div>
                </>
              ) : (
                <div className="sm:col-span-4">
                  <DropZone accept="image/*" multiple={false} label={logo ? `Logo: ${logo.name}` : 'Arraste o logo (PNG com fundo transparente é o ideal)'} onFiles={async (f) => f[0] && setLogo(await loadImageToCanvas(f[0]))} />
                </div>
              )}
              <RangeField label="Tamanho" value={s.sizePct} min={2} max={80} unit="%" onChange={(v) => set('sizePct', v)} />
              <RangeField label="Opacidade" value={s.opacity} min={0.05} max={1} step={0.05} onChange={(v) => set('opacity', v)} />
              <RangeField label="Rotação" value={s.rotation} min={-90} max={90} unit="°" onChange={(v) => set('rotation', v)} />
              <SelectField label="Disposição" value={s.layout} onChange={(v) => set('layout', v)} options={[{ id: 'single', label: 'Uma vez' }, { id: 'tile', label: 'Repetida (mosaico)' }]} />
            </div>
            {s.layout === 'single' ? (
              <div className="mt-4 flex flex-wrap items-end gap-6">
                <div>
                  <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Posição</span>
                  <div className="grid w-28 grid-cols-3 gap-1">
                    {ANCHORS.map((a) => (
                      <button key={a} type="button" aria-label={`Posição ${a}`} onClick={() => set('anchor', a)} className={`h-8 rounded border ${s.anchor === a ? 'nb-btn bg-lime text-ink' : 'nb-btn bg-white text-ink hover:bg-lime dark:bg-slate-800 dark:text-slate-200 dark:hover:text-ink'}`} />
                    ))}
                  </div>
                </div>
                <div className="w-56">
                  <RangeField label="Margem" value={s.marginPct} min={0} max={20} unit="%" onChange={(v) => set('marginPct', v)} />
                </div>
              </div>
            ) : (
              <div className="mt-4 w-56">
                <RangeField label="Espaçamento" value={s.spacing} min={0} max={300} unit="%" onChange={(v) => set('spacing', v)} />
              </div>
            )}
          </Panel>
          {preview && (
            <Panel title={`Prévia (${images[0].name})${images.length > 1 ? ` · mais ${images.length - 1} no lote` : ''}`}>
              <CanvasView canvas={preview} label="Prévia com marca d’água" />
              <div className="mt-4 flex flex-wrap items-end gap-3">
                <div className="w-52">
                  <SelectField label="Formato de saída" value={format} onChange={setFormat} options={[{ id: 'original', label: 'Mesmo do original' }, { id: 'png', label: 'PNG' }, { id: 'jpeg', label: 'JPG' }]} />
                </div>
                <DownloadButton onClick={download} disabled={busy || (s.kind === 'logo' && !logo)}>
                  {busy ? 'Gerando…' : images.length > 1 ? `Baixar ${images.length} imagens (.zip)` : 'Baixar imagem'}
                </DownloadButton>
              </div>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}
