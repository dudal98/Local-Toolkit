import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { CanvasView } from '../../components/CanvasView';
import { DropZone } from '../../components/DropZone';
import { CheckboxField, ColorField, DownloadButton, ErrorNote, Panel, RangeField } from '../../components/ui';
import { canvasToBlob, createCanvas, get2d, loadImageToCanvas, pixelsToCanvas, type LoadedImage } from '../../utils/canvas';
import { dominantColors, replaceColor, type Rgb } from '../../utils/color-replace';
import { rgbToHex } from '../../utils/dev';
import { downloadBlob, stripExtension } from '../../utils/file';
import { hexToRgb } from '../../utils/pixel-filters';
import { locale } from '../../i18n';

const MAX_SIDE = 4096;
const toHex = ([r, g, b]: Rgb) => rgbToHex({ r, g, b });

export default function ImageColorReplace() {
  const [img, setImg] = useState<LoadedImage | null>(null);
  const [preview, setPreview] = useState('');
  const [from, setFrom] = useState('#ff0000');
  const [to, setTo] = useState('#0057ff');
  const [tolerance, setTolerance] = useState(15);
  const [softness, setSoftness] = useState(10);
  const [keepShading, setKeepShading] = useState(true);
  const [result, setResult] = useState<{ canvas: HTMLCanvasElement; changed: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pixels = useMemo(() => (img ? get2d(img.canvas).getImageData(0, 0, img.width, img.height) : null), [img]);
  const suggestions = useMemo(() => (pixels ? dominantColors(pixels.data, 10) : []), [pixels]);

  useEffect(() => {
    if (!img || !pixels) return setResult(null);
    const t = window.setTimeout(() => {
      const out = replaceColor(pixels, { from: hexToRgb(from), to: hexToRgb(to), tolerance, softness, keepShading });
      setResult({ canvas: pixelsToCanvas(out.data, img.width, img.height), changed: out.changed });
    }, 60);
    return () => window.clearTimeout(t);
  }, [img, pixels, from, to, tolerance, softness, keepShading]);

  const load = async (f: File | undefined) => {
    if (!f) return;
    try {
      let loaded = await loadImageToCanvas(f);
      const scale = Math.min(1, MAX_SIDE / Math.max(loaded.width, loaded.height));
      if (scale < 1) {
        const c = createCanvas(loaded.width * scale, loaded.height * scale);
        get2d(c).drawImage(loaded.canvas, 0, 0, c.width, c.height);
        loaded = { ...loaded, canvas: c, width: c.width, height: c.height };
      }
      setImg(loaded);
      setPreview(loaded.canvas.toDataURL('image/png'));
      const top = dominantColors(get2d(loaded.canvas).getImageData(0, 0, loaded.width, loaded.height).data, 1)[0];
      if (top) setFrom(toHex(top));
      setError(null);
    } catch {
      setError('Não foi possível abrir a imagem.');
    }
  };

  const pick = (e: MouseEvent<HTMLImageElement>) => {
    if (!img) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(img.width - 1, Math.floor(((e.clientX - rect.left) / rect.width) * img.width));
    const y = Math.min(img.height - 1, Math.floor(((e.clientY - rect.top) / rect.height) * img.height));
    const d = get2d(img.canvas).getImageData(x, y, 1, 1).data;
    setFrom(rgbToHex({ r: d[0], g: d[1], b: d[2] }));
  };

  const download = async () => {
    if (!result || !img) return;
    downloadBlob(await canvasToBlob(result.canvas, 'image/png'), `${stripExtension(img.name)}-cor-trocada.png`);
  };

  const total = img ? img.width * img.height : 0;

  return (
    <div className="space-y-4">
      <DropZone accept="image/*" multiple={false} label={img ? `${img.name} · clique para trocar` : 'Arraste uma imagem (logo, ícone, foto, ilustração)'} onFiles={(f) => load(f[0])} />
      <ErrorNote message={error} />
      {img && (
        <>
          <Panel title="Cores">
            <div className="grid items-end gap-4 sm:grid-cols-[1fr_auto_1fr]">
              <ColorField label="Cor a trocar (ou clique na imagem)" value={from} onChange={setFrom} />
              <ArrowRight className="mb-2 hidden h-5 w-5 sm:block" aria-hidden />
              <ColorField label="Nova cor" value={to} onChange={setTo} />
            </div>
            <div className="mt-4">
              <span className="nb-label block text-xs">Cores da imagem</span>
              <div className="mt-2 flex flex-wrap gap-2">
                {suggestions.map((c) => {
                  const hex = toHex(c);
                  return (
                    <button
                      key={hex}
                      type="button"
                      title={hex}
                      aria-label={`Trocar a cor ${hex}`}
                      onClick={() => setFrom(hex)}
                      className={`h-8 w-8 rounded border border-ink ${from.toLowerCase() === hex.toLowerCase() ? 'outline outline-2 outline-offset-2 outline-ink dark:outline-slate-100' : ''}`}
                      style={{ backgroundColor: hex }}
                    />
                  );
                })}
              </div>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <RangeField label="Tolerância" value={tolerance} onChange={setTolerance} min={0} max={100} unit="%" />
              <RangeField label="Suavidade da borda" value={softness} onChange={setSoftness} min={0} max={50} unit="%" />
              <div className="flex items-end pb-1">
                <CheckboxField label="Manter luz e sombra" checked={keepShading} onChange={setKeepShading} />
              </div>
            </div>
          </Panel>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Original (clique para escolher a cor)">
              <img src={preview} alt="Imagem original" onClick={pick} className="mx-auto max-h-[480px] cursor-crosshair" />
            </Panel>
            <Panel title={result ? `Resultado · ${((result.changed / Math.max(1, total)) * 100).toLocaleString(locale(), { maximumFractionDigits: 1 })}% dos pixels mudaram` : 'Resultado'}>
              <CanvasView canvas={result?.canvas ?? null} maxHeight={480} label="Imagem com a cor trocada" />
              <div className="mt-4">
                <DownloadButton onClick={download} disabled={!result}>
                  Baixar PNG
                </DownloadButton>
              </div>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
