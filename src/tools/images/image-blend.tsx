import { useEffect, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { CanvasView } from '../../components/CanvasView';
import { DownloadButton, ErrorNote, Panel, RangeField, SelectField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d, loadImageToCanvas, type LoadedImage } from '../../utils/canvas';
import { downloadBlob, stripExtension } from '../../utils/file';
import { fitInto } from '../../utils/image-tools';

type BlendMode = GlobalCompositeOperation;

const BLEND_MODES: ReadonlyArray<{ id: BlendMode; label: string }> = [
  { id: 'source-over', label: 'Normal' },
  { id: 'multiply', label: 'Multiplicação (Multiply)' },
  { id: 'screen', label: 'Divisão / Clarear (Screen)' },
  { id: 'overlay', label: 'Sobrepor (Overlay)' },
  { id: 'darken', label: 'Escurecer (Darken)' },
  { id: 'lighten', label: 'Clarear (Lighten)' },
  { id: 'color-dodge', label: 'Subexposição de cor (Color Dodge)' },
  { id: 'color-burn', label: 'Superexposição (Color Burn)' },
  { id: 'hard-light', label: 'Luz direta (Hard Light)' },
  { id: 'soft-light', label: 'Luz indireta (Soft Light)' },
  { id: 'difference', label: 'Diferença (Difference)' },
  { id: 'exclusion', label: 'Exclusão (Exclusion)' },
  { id: 'hue', label: 'Matiz (Hue)' },
  { id: 'saturation', label: 'Saturação (Saturation)' },
  { id: 'color', label: 'Cor (Color)' },
  { id: 'luminosity', label: 'Luminosidade (Luminosity)' },
];

export default function ImageBlend() {
  const [base, setBase] = useState<LoadedImage | null>(null);
  const [top, setTop] = useState<LoadedImage | null>(null);
  const [mode, setMode] = useState<BlendMode>('multiply');
  const [opacity, setOpacity] = useState(0.8);
  const [fit, setFit] = useState<'cover' | 'contain'>('cover');
  const [preview, setPreview] = useState<HTMLCanvasElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = (setter: (img: LoadedImage) => void) => async (files: File[]) => {
    setError(null);
    try {
      setter(await loadImageToCanvas(files[0]));
    } catch {
      setError('Não foi possível abrir a imagem.');
    }
  };

  useEffect(() => {
    if (!base) {
      setPreview(null);
      return;
    }
    const out = createCanvas(base.width, base.height);
    const ctx = get2d(out);
    ctx.drawImage(base.canvas, 0, 0);
    if (top) {
      const box = fitInto(top.width, top.height, { x: 0, y: 0, width: base.width, height: base.height }, fit);
      ctx.save();
      ctx.globalAlpha = opacity;
      ctx.globalCompositeOperation = mode;
      ctx.drawImage(top.canvas, box.dx, box.dy, box.dw, box.dh);
      ctx.restore();
    }
    setPreview(out);
  }, [base, top, mode, opacity, fit]);

  const download = async () => {
    if (!preview || !base) return;
    downloadBlob(await canvasToBlob(preview, 'image/png'), `${stripExtension(base.name)}-mesclada.png`);
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <DropZone accept="image/*" multiple={false} label={base ? `Base: ${base.name}` : '1. Arraste a imagem de fundo (base)'} onFiles={load(setBase)} />
        <DropZone accept="image/*" multiple={false} label={top ? `Superior: ${top.name}` : '2. Arraste a imagem superior (textura/dupla exposição)'} onFiles={load(setTop)} />
      </div>
      <ErrorNote message={error} />

      <Panel title="Mesclagem">
        <div className="grid gap-3 sm:grid-cols-3">
          <SelectField label="Modo de mesclagem" value={mode} onChange={setMode} options={BLEND_MODES} />
          <RangeField label="Opacidade" value={opacity} min={0} max={1} step={0.05} onChange={setOpacity} />
          <SelectField label="Ajuste da imagem superior" value={fit} onChange={setFit} options={[{ id: 'cover', label: 'Preencher (cover)' }, { id: 'contain', label: 'Conter inteira (contain)' }]} />
        </div>
      </Panel>

      {preview && (
        <Panel title="Resultado">
          <CanvasView canvas={preview} label="Prévia da mesclagem" />
          <div className="mt-4">
            <DownloadButton onClick={download}>Baixar PNG</DownloadButton>
          </div>
        </Panel>
      )}
    </div>
  );
}
