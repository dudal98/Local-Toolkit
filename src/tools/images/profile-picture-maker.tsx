import { useEffect, useRef, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { CheckboxField, ChipGroup, ColorField, DownloadButton, ErrorNote, Panel, RangeField, SelectField, TextField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d, loadImageToCanvas, type LoadedImage } from '../../utils/canvas';
import { downloadBlob } from '../../utils/file';
import { PROFILE_PICTURE_SIZES, getInitials } from '../../utils/image-edit';
import { computeCoverContainGeometry } from '../../utils/social';
import { bestTextColor } from '../../utils/design';

type Shape = 'circle' | 'rounded' | 'square';
type SizeId = (typeof PROFILE_PICTURE_SIZES)[number]['id'];

interface AvatarOptions {
  shape: Shape;
  zoom: number;
  panX: number;
  panY: number;
  background: string;
  ring: boolean;
  ringColor: string;
  ringWidth: number;
  name: string;
}

function renderAvatar(image: LoadedImage | null, size: number, o: AvatarOptions): HTMLCanvasElement {
  const canvas = createCanvas(size, size);
  const ctx = get2d(canvas);
  ctx.save();
  ctx.beginPath();
  if (o.shape === 'circle') ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  else if (o.shape === 'rounded') ctx.roundRect(0, 0, size, size, size * 0.18);
  else ctx.rect(0, 0, size, size);
  ctx.clip();
  ctx.fillStyle = o.background;
  ctx.fillRect(0, 0, size, size);

  if (image) {
    const inner = size * o.zoom;
    const g = computeCoverContainGeometry(image.width, image.height, inner, inner, 'cover', o.panX, o.panY);
    const offset = (size - inner) / 2;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image.canvas, g.dx + offset, g.dy + offset, g.dw, g.dh);
  } else {
    const initials = getInitials(o.name) || '?';
    ctx.fillStyle = bestTextColor(o.background);
    ctx.font = `600 ${Math.round(size * 0.4)}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials, size / 2, size / 2 + size * 0.02);
  }
  ctx.restore();

  if (o.ring && o.ringWidth > 0) {
    const w = (o.ringWidth / 100) * size;
    ctx.strokeStyle = o.ringColor;
    ctx.lineWidth = w;
    ctx.beginPath();
    if (o.shape === 'circle') ctx.arc(size / 2, size / 2, size / 2 - w / 2, 0, Math.PI * 2);
    else ctx.roundRect(w / 2, w / 2, size - w, size - w, o.shape === 'rounded' ? size * 0.18 : 0);
    ctx.stroke();
  }
  return canvas;
}

export default function ProfilePictureMaker() {
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [sizeId, setSizeId] = useState<SizeId>('generic');
  const [o, setO] = useState<AvatarOptions>({
    shape: 'circle',
    zoom: 1,
    panX: 0,
    panY: 0,
    background: '#6366f1',
    ring: false,
    ringColor: '#ffffff',
    ringWidth: 4,
    name: 'Ana Souza',
  });
  const [error, setError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const set = <K extends keyof AvatarOptions>(k: K, v: AvatarOptions[K]) => setO((p) => ({ ...p, [k]: v }));
  const size = PROFILE_PICTURE_SIZES.find((s) => s.id === sizeId)?.size ?? 1024;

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
    if (!canvas) return;
    const out = renderAvatar(image, 320, o);
    canvas.width = out.width;
    canvas.height = out.height;
    const ctx = get2d(canvas);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(out, 0, 0);
  }, [image, o]);

  const download = async () => {
    try {
      const blob = await canvasToBlob(renderAvatar(image, size, o), 'image/png');
      downloadBlob(blob, `avatar-${sizeId}-${size}.png`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao exportar.');
    }
  };

  return (
    <div className="space-y-4">
      <DropZone accept="image/*" multiple={false} label="Arraste sua foto (ou use as iniciais abaixo)" onFiles={handleFiles} />
      <ErrorNote message={error} />

      <div className="grid gap-4 lg:grid-cols-[auto_minmax(0,1fr)]">
        <Panel title="Pré-visualização">
          <canvas ref={canvasRef} width={320} height={320} className="mx-auto block h-64 w-64" />
        </Panel>
        <Panel title="Ajustes">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-3">
              <ChipGroup
                value={o.shape}
                onChange={(v) => set('shape', v)}
                options={[
                  { id: 'circle', label: 'Círculo' },
                  { id: 'rounded', label: 'Arredondado' },
                  { id: 'square', label: 'Quadrado' },
                ]}
              />
              {image ? (
                <>
                  <RangeField label="Zoom" value={o.zoom} onChange={(v) => set('zoom', v)} min={1} max={3} step={0.05} unit="×" />
                  <RangeField label="Horizontal" value={o.panX} onChange={(v) => set('panX', v)} min={-1} max={1} step={0.05} />
                  <RangeField label="Vertical" value={o.panY} onChange={(v) => set('panY', v)} min={-1} max={1} step={0.05} />
                </>
              ) : (
                <TextField label="Nome (para iniciais)" value={o.name} onChange={(v) => set('name', v)} />
              )}
            </div>
            <div className="space-y-3">
              <ColorField label="Cor de fundo" value={o.background} onChange={(v) => set('background', v)} />
              <CheckboxField label="Anel / borda" checked={o.ring} onChange={(v) => set('ring', v)} />
              {o.ring && (
                <>
                  <ColorField label="Cor do anel" value={o.ringColor} onChange={(v) => set('ringColor', v)} />
                  <RangeField label="Espessura" value={o.ringWidth} onChange={(v) => set('ringWidth', v)} min={1} max={15} unit="%" />
                </>
              )}
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-end gap-3">
            <div className="w-48">
              <SelectField label="Tamanho" value={sizeId} onChange={setSizeId} options={PROFILE_PICTURE_SIZES.map((s) => ({ id: s.id, label: s.label }))} />
            </div>
            <DownloadButton onClick={download}>Baixar PNG {size}×{size}</DownloadButton>
          </div>
        </Panel>
      </div>
    </div>
  );
}
