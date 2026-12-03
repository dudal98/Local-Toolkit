import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { DropZone } from '../../components/DropZone';
import { ChipGroup, DownloadButton, ErrorNote, NumberField, Panel, SelectField } from '../../components/ui';
import { canvasToBlob, cropCanvas, get2d, loadImageToCanvas, pointerToCanvas, type LoadedImage } from '../../utils/canvas';
import { downloadBlob, stripExtension } from '../../utils/file';
import { getTargetExtension, type ImageOutputMime } from '../../utils/image';
import { CROP_ASPECT_PRESETS, clampRect, computeAspectCrop, rectFromPoints, type Rect } from '../../utils/image-edit';

const FORMAT_OPTIONS: ReadonlyArray<{ id: ImageOutputMime; label: string }> = [
  { id: 'image/png', label: 'PNG' },
  { id: 'image/jpeg', label: 'JPG' },
  { id: 'image/webp', label: 'WebP' },
];

export default function ImageCrop() {
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [rect, setRect] = useState<Rect>({ x: 0, y: 0, width: 0, height: 0 });
  const [aspect, setAspect] = useState('free');
  const [format, setFormat] = useState<ImageOutputMime>('image/png');
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dragStart = useRef<{ x: number; y: number } | null>(null);

  const preset = CROP_ASPECT_PRESETS.find((p) => p.id === aspect) ?? CROP_ASPECT_PRESETS[0];

  const handleFiles = async (files: File[]) => {
    setError(null);
    try {
      const loaded = await loadImageToCanvas(files[0]);
      setImage(loaded);
      setRect(computeAspectCrop(loaded.width, loaded.height, preset.ratioW, preset.ratioH));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível abrir a imagem.');
    }
  };

  const applyAspect = (id: string) => {
    setAspect(id);
    const p = CROP_ASPECT_PRESETS.find((x) => x.id === id);
    if (image && p) setRect(computeAspectCrop(image.width, image.height, p.ratioW, p.ratioH));
  };

  // Desenha a imagem com a área fora do recorte escurecida.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = get2d(canvas);
    ctx.drawImage(image.canvas, 0, 0);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.fillRect(0, 0, image.width, image.height);
    if (rect.width > 0 && rect.height > 0) {
      ctx.drawImage(image.canvas, rect.x, rect.y, rect.width, rect.height, rect.x, rect.y, rect.width, rect.height);
      ctx.strokeStyle = '#6366f1';
      ctx.lineWidth = Math.max(2, image.width / 400);
      ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);
    }
  }, [image, rect]);

  const constrain = (r: Rect): Rect => {
    if (!image) return r;
    if (preset.ratioW > 0) {
      const ratio = preset.ratioW / preset.ratioH;
      const height = Math.round(r.width / ratio);
      r = { ...r, height };
    }
    return clampRect(r, image.width, image.height);
  };

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current) return;
    canvasRef.current.setPointerCapture(e.pointerId);
    dragStart.current = pointerToCanvas(canvasRef.current, e.clientX, e.clientY);
  };
  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!dragStart.current || !canvasRef.current) return;
    const p = pointerToCanvas(canvasRef.current, e.clientX, e.clientY);
    const r = rectFromPoints(dragStart.current.x, dragStart.current.y, p.x, p.y);
    if (r.width > 4 && r.height > 4) setRect(constrain(r));
  };
  const onPointerUp = () => {
    dragStart.current = null;
  };

  const updateField = (key: keyof Rect, value: number) => {
    if (!image || !Number.isFinite(value)) return;
    setRect(constrain({ ...rect, [key]: value }));
  };

  const download = async () => {
    if (!image) return;
    try {
      const out = cropCanvas(image.canvas, rect);
      if (format === 'image/jpeg') {
        const ctx = get2d(out);
        ctx.globalCompositeOperation = 'destination-over';
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, out.width, out.height);
      }
      const blob = await canvasToBlob(out, format);
      downloadBlob(blob, `${stripExtension(image.name)}-recorte.${getTargetExtension(format)}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao recortar.');
    }
  };

  return (
    <div className="space-y-4">
      <DropZone accept="image/*" multiple={false} label="Arraste uma imagem ou clique para escolher" onFiles={handleFiles} />
      <ErrorNote message={error} />

      <Panel title="Proporção">
        <ChipGroup value={aspect} onChange={applyAspect} options={CROP_ASPECT_PRESETS.map((p) => ({ id: p.id, label: p.label }))} />
      </Panel>

      {image && (
        <>
          <Panel title="Arraste sobre a imagem para selecionar">
            <canvas
              ref={canvasRef}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              className="mx-auto block max-h-[60vh] max-w-full cursor-crosshair touch-none rounded"
            />
          </Panel>
          <Panel title="Área (px)">
            <div className="grid gap-3 sm:grid-cols-4">
              <NumberField label="X" value={rect.x} min={0} onChange={(v) => updateField('x', v)} />
              <NumberField label="Y" value={rect.y} min={0} onChange={(v) => updateField('y', v)} />
              <NumberField label="Largura" value={rect.width} min={1} onChange={(v) => updateField('width', v)} />
              <NumberField label="Altura" value={rect.height} min={1} onChange={(v) => updateField('height', v)} />
            </div>
            <div className="mt-4 flex flex-wrap items-end gap-3">
              <div className="w-40">
                <SelectField label="Formato" value={format} onChange={setFormat} options={FORMAT_OPTIONS} />
              </div>
              <DownloadButton onClick={download} disabled={rect.width < 1 || rect.height < 1}>
                Baixar recorte ({rect.width}×{rect.height})
              </DownloadButton>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
