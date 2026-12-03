import { useEffect, useRef, useState } from 'react';
import { FlipHorizontal, FlipVertical, RotateCcw, RotateCw } from 'lucide-react';
import { DropZone } from '../../components/DropZone';
import { ActionButton, CheckboxField, ChipGroup, ColorField, DownloadButton, ErrorNote, Panel, RangeField, SelectField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d, loadImageToCanvas, type LoadedImage } from '../../utils/canvas';
import { downloadBlob, stripExtension } from '../../utils/file';
import { getTargetExtension, type ImageOutputMime } from '../../utils/image';
import {
  DEFAULT_PHOTO_ADJUSTMENTS,
  PHOTO_FILTER_PRESETS,
  buildPhotoFilter,
  rotatedSize,
  type PhotoAdjustments,
} from '../../utils/image-edit';
import { DEFAULT_PIXEL_EFFECTS, applyPixelEffects, hasPixelEffects, type PixelEffects, type Stylize } from '../../utils/pixel-filters';

const STYLIZE: ReadonlyArray<{ id: Stylize; label: string }> = [
  { id: 'none', label: 'Nenhuma' },
  { id: 'emboss', label: 'Relevo' },
  { id: 'edges', label: 'Bordas' },
  { id: 'sketch', label: 'Esboço a lápis' },
  { id: 'halftone', label: 'Retícula' },
];

interface Transform {
  rotation: number;
  flipX: boolean;
  flipY: boolean;
}

const SLIDERS: ReadonlyArray<{ key: keyof PhotoAdjustments; label: string; min: number; max: number; unit: string }> = [
  { key: 'brightness', label: 'Brilho', min: 0, max: 200, unit: '%' },
  { key: 'contrast', label: 'Contraste', min: 0, max: 200, unit: '%' },
  { key: 'saturation', label: 'Saturação', min: 0, max: 300, unit: '%' },
  { key: 'hue', label: 'Matiz', min: -180, max: 180, unit: '°' },
  { key: 'blur', label: 'Desfoque', min: 0, max: 20, unit: 'px' },
  { key: 'grayscale', label: 'Escala de cinza', min: 0, max: 100, unit: '%' },
  { key: 'sepia', label: 'Sépia', min: 0, max: 100, unit: '%' },
  { key: 'invert', label: 'Inverter', min: 0, max: 100, unit: '%' },
];

const FORMATS: ReadonlyArray<{ id: ImageOutputMime; label: string }> = [
  { id: 'image/jpeg', label: 'JPG' },
  { id: 'image/png', label: 'PNG' },
  { id: 'image/webp', label: 'WebP' },
];

function renderEdited(image: LoadedImage, adj: PhotoAdjustments, t: Transform, fx: PixelEffects, maxSide?: number): HTMLCanvasElement {
  const size = rotatedSize(image.width, image.height, t.rotation);
  const scale = maxSide ? Math.min(1, maxSide / Math.max(size.width, size.height)) : 1;
  const out = createCanvas(size.width * scale, size.height * scale);
  const ctx = get2d(out);
  ctx.filter = buildPhotoFilter(adj);
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((t.rotation * Math.PI) / 180);
  ctx.scale((t.flipX ? -1 : 1) * scale, (t.flipY ? -1 : 1) * scale);
  ctx.drawImage(image.canvas, -image.width / 2, -image.height / 2);
  if (hasPixelEffects(fx)) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.filter = 'none';
    const src = ctx.getImageData(0, 0, out.width, out.height);
    const result = applyPixelEffects({ data: src.data, width: src.width, height: src.height }, fx, 7);
    src.data.set(result.data);
    ctx.putImageData(src, 0, 0);
  }
  return out;
}

export default function ImagePhotoEditor() {
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [adj, setAdj] = useState<PhotoAdjustments>(DEFAULT_PHOTO_ADJUSTMENTS);
  const [preset, setPreset] = useState('none');
  const [fx, setFx] = useState<PixelEffects>(DEFAULT_PIXEL_EFFECTS);
  const setEffect = <K extends keyof PixelEffects>(k: K, v: PixelEffects[K]) => setFx((prev) => ({ ...prev, [k]: v }));
  const [transform, setTransform] = useState<Transform>({ rotation: 0, flipX: false, flipY: false });
  const [format, setFormat] = useState<ImageOutputMime>('image/jpeg');
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const handleFiles = async (files: File[]) => {
    setError(null);
    try {
      setImage(await loadImageToCanvas(files[0]));
      setAdj(DEFAULT_PHOTO_ADJUSTMENTS);
      setPreset('none');
      setFx(DEFAULT_PIXEL_EFFECTS);
      setTransform({ rotation: 0, flipX: false, flipY: false });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível abrir a imagem.');
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;
    const preview = renderEdited(image, adj, transform, fx, 1200);
    canvas.width = preview.width;
    canvas.height = preview.height;
    get2d(canvas).drawImage(preview, 0, 0);
  }, [image, adj, transform, fx]);

  const applyPreset = (id: string) => {
    setPreset(id);
    const p = PHOTO_FILTER_PRESETS.find((x) => x.id === id);
    setAdj({ ...DEFAULT_PHOTO_ADJUSTMENTS, ...(p?.values ?? {}) });
  };

  const download = async () => {
    if (!image) return;
    try {
      const out = renderEdited(image, adj, transform, fx);
      if (format === 'image/jpeg') {
        const ctx = get2d(out);
        ctx.globalCompositeOperation = 'destination-over';
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, out.width, out.height);
      }
      downloadBlob(await canvasToBlob(out, format), `${stripExtension(image.name)}-editada.${getTargetExtension(format)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao exportar.');
    }
  };

  const rotate = (delta: number) => setTransform((t) => ({ ...t, rotation: (t.rotation + delta + 360) % 360 }));

  return (
    <div className="space-y-4">
      <DropZone accept="image/*" multiple={false} label="Arraste uma foto para editar" onFiles={handleFiles} />
      <ErrorNote message={error} />

      {image && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <Panel>
            <canvas ref={canvasRef} className="mx-auto block max-h-[65vh] max-w-full rounded" />
            <div className="mt-4 flex flex-wrap gap-2">
              <ActionButton variant="secondary" icon={<RotateCcw className="h-4 w-4" />} onClick={() => rotate(-90)}>
                Girar
              </ActionButton>
              <ActionButton variant="secondary" icon={<RotateCw className="h-4 w-4" />} onClick={() => rotate(90)}>
                Girar
              </ActionButton>
              <ActionButton variant="secondary" icon={<FlipHorizontal className="h-4 w-4" />} onClick={() => setTransform((t) => ({ ...t, flipX: !t.flipX }))}>
                Espelhar
              </ActionButton>
              <ActionButton variant="secondary" icon={<FlipVertical className="h-4 w-4" />} onClick={() => setTransform((t) => ({ ...t, flipY: !t.flipY }))}>
                Inverter
              </ActionButton>
            </div>
          </Panel>

          <div className="space-y-4">
            <Panel title="Filtros prontos">
              <ChipGroup value={preset} onChange={applyPreset} options={PHOTO_FILTER_PRESETS} />
            </Panel>
            <Panel title="Efeitos">
              <div className="space-y-3">
                <div>
                  <span className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Estilização</span>
                  <ChipGroup value={fx.stylize} onChange={(v) => setEffect('stylize', v)} options={STYLIZE} />
                </div>
                <RangeField label="Nitidez" value={fx.sharpen} min={0} max={100} unit="%" onChange={(v) => setEffect('sharpen', v)} />
                <RangeField label="Gama" value={Math.round(fx.gamma * 100)} min={20} max={300} unit="%" onChange={(v) => setEffect('gamma', v / 100)} />
                <RangeField label="Vinheta" value={fx.vignette} min={0} max={100} unit="%" onChange={(v) => setEffect('vignette', v)} />
                <RangeField label="Granulação de filme" value={fx.grain} min={0} max={100} unit="%" onChange={(v) => setEffect('grain', v)} />
                <RangeField label="Posterizar (níveis, 0 = desligado)" value={fx.posterize} min={0} max={16} onChange={(v) => setEffect('posterize', v === 1 ? 2 : v)} />
                <CheckboxField label="Limiar (preto e branco puro)" checked={fx.threshold >= 0} onChange={(on) => setEffect('threshold', on ? 128 : -1)} />
                {fx.threshold >= 0 && <RangeField label="Ponto de corte" value={fx.threshold} min={0} max={255} onChange={(v) => setEffect('threshold', v)} />}
                <CheckboxField label="Solarizar" checked={fx.solarize} onChange={(v) => setEffect('solarize', v)} />
                <CheckboxField label="Duotone (duas cores)" checked={fx.duotone} onChange={(v) => setEffect('duotone', v)} />
                {fx.duotone && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <ColorField label="Sombras" value={fx.duotoneDark} onChange={(v) => setEffect('duotoneDark', v)} />
                    <ColorField label="Luzes" value={fx.duotoneLight} onChange={(v) => setEffect('duotoneLight', v)} />
                  </div>
                )}
              </div>
            </Panel>
            <Panel title="Ajustes">
              <div className="space-y-3">
                {SLIDERS.map((s) => (
                  <RangeField
                    key={s.key}
                    label={s.label}
                    value={adj[s.key]}
                    min={s.min}
                    max={s.max}
                    unit={s.unit}
                    onChange={(v) => {
                      setPreset('custom');
                      setAdj((a) => ({ ...a, [s.key]: v }));
                    }}
                  />
                ))}
              </div>
              <div className="mt-4 flex flex-wrap items-end gap-3">
                <div className="w-32">
                  <SelectField label="Formato" value={format} onChange={setFormat} options={FORMATS} />
                </div>
                <ActionButton
                  variant="secondary"
                  onClick={() => {
                    applyPreset('none');
                    setFx(DEFAULT_PIXEL_EFFECTS);
                  }}
                >
                  Redefinir
                </ActionButton>
                <DownloadButton onClick={download}>Baixar</DownloadButton>
              </div>
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
