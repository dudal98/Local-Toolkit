import { useEffect, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { CodeBlock, CopyButton, ErrorNote, Panel, RangeField } from '../../components/ui';
import { get2d, loadImageToCanvas, type LoadedImage } from '../../utils/canvas';
import { extractPalette, paletteToCss, type PaletteColor } from '../../utils/image-edit';
import { bestTextColor } from '../../utils/design';

export default function ImagePalette() {
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [count, setCount] = useState(6);
  const [palette, setPalette] = useState<PaletteColor[]>([]);
  const [error, setError] = useState<string | null>(null);

  const handleFiles = async (files: File[]) => {
    setError(null);
    try {
      const loaded = await loadImageToCanvas(files[0]);
      setImage(loaded);
      setPreviewUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(files[0]);
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível abrir a imagem.');
    }
  };

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  useEffect(() => {
    if (!image) return;
    const data = get2d(image.canvas).getImageData(0, 0, image.width, image.height);
    setPalette(extractPalette(data, count));
  }, [image, count]);

  return (
    <div className="space-y-4">
      <DropZone accept="image/*" multiple={false} label="Arraste uma imagem para extrair a paleta" onFiles={handleFiles} />
      <ErrorNote message={error} />
      <Panel>
        <RangeField label="Quantidade de cores" value={count} onChange={setCount} min={2} max={12} />
      </Panel>

      {image && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <Panel title="Imagem">
            {previewUrl && <img src={previewUrl} alt="Imagem enviada" className="mx-auto max-h-80 rounded" />}
          </Panel>
          <Panel title="Cores dominantes">
            <div className="flex h-14 overflow-hidden rounded-lg">
              {palette.map((c) => (
                <div key={c.hex} style={{ background: c.hex, flexGrow: c.share }} title={c.hex} />
              ))}
            </div>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {palette.map((c) => (
                <li key={c.hex} className="flex items-center gap-3 rounded-lg border border-slate-200 p-2 dark:border-slate-800">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded text-[10px] font-bold"
                    style={{ background: c.hex, color: bestTextColor(c.hex) }}
                  >
                    {Math.round(c.share * 100)}%
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono text-sm text-slate-900 dark:text-slate-100">{c.hex}</span>
                    <span className="block font-mono text-xs text-slate-500">rgb({c.r}, {c.g}, {c.b})</span>
                  </span>
                  <CopyButton text={c.hex} label="HEX" />
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}

      {palette.length > 0 && <CodeBlock label="Variáveis CSS" code={paletteToCss(palette)} />}
    </div>
  );
}
