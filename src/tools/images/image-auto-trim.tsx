import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { CanvasView } from '../../components/CanvasView';
import { ActionButton, ChipGroup, ColorField, DownloadButton, ErrorNote, NumberField, Panel, RangeField, SelectField } from '../../components/ui';
import { canvasToBlob, cropCanvas, get2d, loadImageToCanvas, type LoadedImage } from '../../utils/canvas';
import { downloadAsZip, downloadBlob, stripExtension } from '../../utils/file';
import { computeTrimRect, type TrimMode } from '../../utils/image-auto-trim';

interface TrimmedItem {
  img: LoadedImage;
  rect: { x: number; y: number; width: number; height: number };
  out: HTMLCanvasElement;
}

export default function ImageAutoTrim() {
  const [images, setImages] = useState<LoadedImage[]>([]);
  const [mode, setMode] = useState<TrimMode>('corners');
  const [tolerance, setTolerance] = useState(12);
  const [color, setColor] = useState('#ffffff');
  const [padding, setPadding] = useState(0);
  const [format, setFormat] = useState<'png' | 'webp' | 'jpeg'>('png');
  const [preview, setPreview] = useState<TrimmedItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const add = async (files: File[]) => {
    setError(null);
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
    const first = images[0];
    if (!first) {
      setPreview(null);
      return;
    }
    try {
      const ctx = get2d(first.canvas);
      const data = ctx.getImageData(0, 0, first.width, first.height);
      const rect = computeTrimRect(data, { mode, tolerance, color, padding });
      const out = cropCanvas(first.canvas, rect);
      setPreview({ img: first, rect, out });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao analisar margens.');
    }
  }, [images, mode, tolerance, color, padding]);

  const download = async () => {
    if (images.length === 0) return;
    setBusy(true);
    try {
      const mime = `image/${format}` as 'image/png' | 'image/webp' | 'image/jpeg';
      const ext = format === 'jpeg' ? 'jpg' : format;
      const items: Array<{ name: string; data: Blob }> = [];
      for (const img of images) {
        const data = get2d(img.canvas).getImageData(0, 0, img.width, img.height);
        const rect = computeTrimRect(data, { mode, tolerance, color, padding });
        const out = cropCanvas(img.canvas, rect);
        if (mime === 'image/jpeg') {
          const octx = get2d(out);
          octx.globalCompositeOperation = 'destination-over';
          octx.fillStyle = '#ffffff';
          octx.fillRect(0, 0, out.width, out.height);
        }
        items.push({ name: `${stripExtension(img.name)}-trim.${ext}`, data: await canvasToBlob(out, mime, 0.92) });
        out.width = 0;
      }
      if (items.length === 1) downloadBlob(items[0].data, items[0].name);
      else await downloadAsZip(items, 'imagens-recortadas.zip');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <DropZone accept="image/*" label="Arraste uma ou várias imagens para remover bordas sobrando" hint="Detecta margens transparentes, brancas ou da cor dos cantos" onFiles={add} />
      <ErrorNote message={error} />

      <Panel title="Detecção de margem">
        <div className="space-y-4">
          <ChipGroup
            value={mode}
            onChange={setMode}
            options={[
              { id: 'corners', label: 'Cor dos cantos (automático)' },
              { id: 'transparent', label: 'Fundo transparente' },
              { id: 'color', label: 'Cor específica' },
            ]}
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <RangeField label="Tolerância" value={tolerance} min={0} max={60} unit="%" onChange={setTolerance} />
            <NumberField label="Margem extra (px)" value={padding} min={0} max={200} onChange={(v) => setPadding(Math.max(0, v))} />
            {mode === 'color' && <ColorField label="Cor da borda" value={color} onChange={setColor} />}
          </div>
        </div>
      </Panel>

      {preview && (
        <Panel title={`Prévia (${preview.img.name}): ${preview.img.width}×${preview.img.height} → ${preview.rect.width}×${preview.rect.height} px`}>
          <CanvasView canvas={preview.out} label="Prévia após recorte automático" />
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <div className="w-40">
              <SelectField label="Formato" value={format} onChange={setFormat} options={[{ id: 'png', label: 'PNG' }, { id: 'webp', label: 'WebP' }, { id: 'jpeg', label: 'JPG' }]} />
            </div>
            <DownloadButton onClick={download} disabled={busy}>
              {busy ? 'Processando…' : images.length > 1 ? `Baixar ${images.length} imagens (.zip)` : 'Baixar imagem'}
            </DownloadButton>
            <ActionButton variant="secondary" onClick={() => setImages([])} icon={<Trash2 className="h-4 w-4" />}>
              Limpar
            </ActionButton>
          </div>
        </Panel>
      )}
    </div>
  );
}
