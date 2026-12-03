import { useEffect, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { CheckboxField, CodeBlock, ColorField, DownloadButton, ErrorNote, Panel, RangeField, TextField } from '../../components/ui';
import { canvasToPngBytes, createCanvas, get2d, loadImageToCanvas, roundRectPath, type LoadedImage } from '../../utils/canvas';
import { downloadAsZip } from '../../utils/file';
import {
  FAVICON_HTML_SNIPPET,
  FAVICON_PNG_SIZES,
  ICO_EMBEDDED_SIZES,
  buildWebManifest,
  encodeIco,
} from '../../utils/image-edit';

interface IconStyle {
  transparent: boolean;
  background: string;
  paddingPct: number;
  radiusPct: number;
}

function renderIcon(source: HTMLCanvasElement, size: number, style: IconStyle): HTMLCanvasElement {
  const canvas = createCanvas(size, size);
  const ctx = get2d(canvas);
  const radius = (style.radiusPct / 100) * size;
  if (!style.transparent) {
    ctx.fillStyle = style.background;
    roundRectPath(ctx, 0, 0, size, size, radius);
    ctx.fill();
  }
  roundRectPath(ctx, 0, 0, size, size, radius);
  ctx.clip();
  const inner = size * (1 - (style.paddingPct / 100) * 2);
  const scale = Math.min(inner / source.width, inner / source.height);
  const w = source.width * scale;
  const h = source.height * scale;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, (size - w) / 2, (size - h) / 2, w, h);
  return canvas;
}

export default function FaviconGenerator() {
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [appName, setAppName] = useState('Meu Site');
  const [style, setStyle] = useState<IconStyle>({ transparent: true, background: '#6366f1', paddingPct: 8, radiusPct: 18 });
  const [previews, setPreviews] = useState<Array<{ size: number; url: string }>>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleFiles = async (files: File[]) => {
    setError(null);
    try {
      setImage(await loadImageToCanvas(files[0]));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível abrir a imagem.');
    }
  };

  useEffect(() => {
    if (!image) return;
    const urls = [16, 32, 48, 180].map((size) => ({ size, url: renderIcon(image.canvas, size, style).toDataURL('image/png') }));
    setPreviews(urls);
  }, [image, style]);

  const download = async () => {
    if (!image) return;
    setBusy(true);
    setError(null);
    try {
      const pngs = new Map<number, Uint8Array>();
      for (const size of new Set<number>([...FAVICON_PNG_SIZES, ...ICO_EMBEDDED_SIZES])) {
        pngs.set(size, await canvasToPngBytes(renderIcon(image.canvas, size, style)));
      }
      const ico = encodeIco(ICO_EMBEDDED_SIZES.map((s) => ({ width: s, height: s, png: pngs.get(s)! })));
      await downloadAsZip(
        [
          { name: 'favicon.ico', data: ico },
          { name: 'site.webmanifest', data: buildWebManifest(appName, style.transparent ? '#ffffff' : style.background) },
          ...FAVICON_PNG_SIZES.map((s) => ({ name: `icon-${s}.png`, data: pngs.get(s)! })),
        ],
        'favicons.zip',
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao gerar os ícones.');
    } finally {
      setBusy(false);
    }
  };

  const set = <K extends keyof IconStyle>(key: K, value: IconStyle[K]) => setStyle((s) => ({ ...s, [key]: value }));

  return (
    <div className="space-y-4">
      <DropZone accept="image/*" multiple={false} label="Arraste o logo (PNG, SVG, JPG — ideal quadrado, ≥ 512 px)" onFiles={handleFiles} />
      <ErrorNote message={error} />

      <Panel title="Estilo do ícone">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Nome do app (manifest)" value={appName} onChange={setAppName} />
          <div className="space-y-2">
            <CheckboxField label="Fundo transparente" checked={style.transparent} onChange={(v) => set('transparent', v)} />
            {!style.transparent && <ColorField label="Cor de fundo" value={style.background} onChange={(v) => set('background', v)} />}
          </div>
          <RangeField label="Margem interna" value={style.paddingPct} onChange={(v) => set('paddingPct', v)} min={0} max={30} unit="%" />
          <RangeField label="Arredondamento" value={style.radiusPct} onChange={(v) => set('radiusPct', v)} min={0} max={50} unit="%" />
        </div>
      </Panel>

      {image && (
        <Panel title="Pré-visualização">
          <div className="flex flex-wrap items-end gap-6">
            {previews.map((p) => (
              <figure key={p.size} className="text-center">
                <img src={p.url} width={Math.max(p.size, 32)} height={Math.max(p.size, 32)} alt={`Ícone ${p.size}px`} className="mx-auto [image-rendering:pixelated]" />
                <figcaption className="mt-1 text-xs text-slate-500">{p.size}px</figcaption>
              </figure>
            ))}
          </div>
          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
            O ZIP inclui favicon.ico (16/32/48), PNGs {FAVICON_PNG_SIZES.join(', ')} px e site.webmanifest.
          </p>
          <div className="mt-3">
            <DownloadButton onClick={download} disabled={busy}>
              {busy ? 'Gerando…' : 'Baixar pacote de favicons (.zip)'}
            </DownloadButton>
          </div>
        </Panel>
      )}

      <CodeBlock label="HTML para o <head>" code={FAVICON_HTML_SNIPPET} />
    </div>
  );
}
