import { useEffect, useState } from 'react';
import { DropZone } from '../../components/DropZone';
import { CheckboxField, Checkerboard, ChipGroup, CodeBlock, ColorField, CopyButton, DownloadButton, ErrorNote, Panel, RangeField, downloadTextFile } from '../../components/ui';
import { createCanvas, get2d, loadImageToCanvas, type LoadedImage } from '../../utils/canvas';
import { formatBytes, stripExtension } from '../../utils/file';
import { vectorizePixels } from '../../utils/vectorize';

export default function ImageVectorizer() {
  const [img, setImg] = useState<LoadedImage | null>(null);
  const [mode, setMode] = useState<'color' | 'mono'>('color');
  const [colors, setColors] = useState(6);
  const [threshold, setThreshold] = useState(140);
  const [monoColor, setMonoColor] = useState('#0f172a');
  const [ignoreWhite, setIgnoreWhite] = useState(true);
  const [simplify, setSimplify] = useState(0.8);
  const [maxSide, setMaxSide] = useState(220);
  const [result, setResult] = useState<{ svg: string; pathCount: number; colorCount: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFiles = async (files: File[]) => {
    setError(null);
    try {
      setImg(await loadImageToCanvas(files[0]));
    } catch {
      setError('Não foi possível abrir a imagem.');
    }
  };

  useEffect(() => {
    if (!img) {
      setResult(null);
      return;
    }
    const t = window.setTimeout(() => {
      try {
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const c = createCanvas(w, h);
        const ctx = get2d(c);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img.canvas, 0, 0, w, h);
        const px = ctx.getImageData(0, 0, w, h);
        setResult(vectorizePixels(px, { mode, colors, threshold, simplify, ignoreWhite, monoColor }));
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Falha ao vetorizar.');
      }
    }, 80);
    return () => window.clearTimeout(t);
  }, [img, mode, colors, threshold, monoColor, ignoreWhite, simplify, maxSide]);

  return (
    <div className="space-y-4">
      <DropZone accept="image/*" multiple={false} label="Arraste uma imagem (logo, ícone, ilustração) para converter em SVG vetorial" onFiles={handleFiles} />
      <ErrorNote message={error} />

      <Panel title="Vetorização">
        <div className="space-y-4">
          <ChipGroup
            value={mode}
            onChange={setMode}
            options={[
              { id: 'color', label: 'Colorido (paleta)' },
              { id: 'mono', label: 'Preto e branco (silhueta)' },
            ]}
          />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {mode === 'color' ? (
              <RangeField label="Quantidade de cores" value={colors} min={2} max={16} onChange={setColors} />
            ) : (
              <>
                <RangeField label="Limiar de corte" value={threshold} min={10} max={245} onChange={setThreshold} />
                <ColorField label="Cor do vetor" value={monoColor} onChange={setMonoColor} />
              </>
            )}
            <RangeField label="Suavização (simplificar)" value={simplify} min={0} max={3} step={0.2} onChange={setSimplify} />
            <RangeField label="Detalhe (lado máx.)" value={maxSide} min={64} max={360} step={16} unit=" px" onChange={setMaxSide} />
          </div>
          {mode === 'color' && <CheckboxField label="Ignorar fundo branco" checked={ignoreWhite} onChange={setIgnoreWhite} />}
        </div>
      </Panel>

      {result && img && (
        <Panel title={`SVG vetorial (${result.colorCount} camadas · ${formatBytes(new Blob([result.svg]).size)})`}>
          <div className="space-y-4">
            <Checkerboard>
              <div className="flex max-h-80 w-full items-center justify-center [&>svg]:max-h-72 [&>svg]:max-w-full" dangerouslySetInnerHTML={{ __html: result.svg }} />
            </Checkerboard>
            <div className="flex flex-wrap gap-2">
              <DownloadButton onClick={() => downloadTextFile(result.svg, `${stripExtension(img.name)}.svg`, 'image/svg+xml')}>Baixar SVG</DownloadButton>
              <CopyButton text={result.svg} label="Copiar código SVG" />
            </div>
            <CodeBlock code={result.svg} label="SVG" />
          </div>
        </Panel>
      )}
    </div>
  );
}
